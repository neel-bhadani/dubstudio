package services

import (
	"context"
	"io"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/platform/storage"
	"github.com/bhada/dubstudio/backend/internal/repositories"
)

// JobsListLimit bounds the user's job list. The dashboard renders all of it,
// so an unbounded query is a page that gets slower forever.
const JobsListLimit = 200

// AllowedUploadExt is the set the pipeline can actually decode. Checking here
// means a bad file is rejected in milliseconds rather than an hour into
// processing.
var AllowedUploadExt = map[string]bool{
	".mp4": true, ".webm": true, ".mov": true, ".mkv": true,
	".mp3": true, ".wav": true, ".m4a": true,
}

type JobService struct {
	repos         *repositories.Set
	quota         *QuotaService
	store         *storage.Store
	notifications *NotificationService
}

func NewJobService(r *repositories.Set, q *QuotaService, s *storage.Store,
	n *NotificationService) *JobService {
	return &JobService{repos: r, quota: q, store: s, notifications: n}
}

// CreateInput is what the controller has after parsing the multipart request.
type CreateInput struct {
	UserID       primitive.ObjectID
	Title        string
	ShowName     string
	Language     string
	VoiceProfile string
	Filename     string
	// Source is the uploaded stream. It is copied straight to disk, so the
	// bytes are never held in memory in their entirety.
	Source io.Reader
}

// Created is a job plus the queue depth ahead of it.
type Created struct {
	Job           *models.Job `json:"job"`
	QueuePosition int64       `json:"queuePosition"`
}

// Create validates the upload, charges a credit, writes the file, and queues
// the job.
//
// Order matters. The quota is claimed before any bytes are written, so an
// over-quota request costs nothing; and if any later step fails the credit is
// returned and the partial directory removed, so a failed upload leaves
// nothing behind in either the ledger or the filesystem.
func (s *JobService) Create(ctx context.Context, in CreateInput) (*Created, error) {
	ext := strings.ToLower(filepath.Ext(in.Filename))
	if !AllowedUploadExt[ext] {
		return nil, apierr.BadRequest("Unsupported file type. Use MP4, WebM, MOV, MKV, MP3, WAV, or M4A.")
	}

	language := strings.ToUpper(strings.TrimSpace(in.Language))
	if language == "" {
		return nil, apierr.BadRequest("Choose a target language.")
	}
	active, err := s.repos.Languages.IsActive(ctx, language)
	if err != nil {
		return nil, internalErr("Could not check the language.", err)
	}
	if !active {
		return nil, apierr.BadRequest("That language isn't available for dubbing.")
	}

	title := strings.TrimSpace(in.Title)
	if title == "" {
		title = strings.TrimSuffix(in.Filename, filepath.Ext(in.Filename))
	}

	if err := s.quota.Claim(ctx, in.UserID); err != nil {
		return nil, err
	}

	id := primitive.NewObjectID()
	sourcePath, _, err := s.store.SaveJobSource(id.Hex(), ext, in.Source)
	if err != nil {
		s.rollback(ctx, id, in.UserID)
		return nil, internalErr("Could not save the uploaded file.", err)
	}

	now := time.Now().UTC()
	job := &models.Job{
		ID:               id,
		UserID:           in.UserID,
		Title:            title,
		ShowName:         strings.TrimSpace(in.ShowName),
		OriginalFilename: in.Filename,
		SourcePath:       sourcePath,
		Language:         language,
		VoiceProfile:     strings.TrimSpace(in.VoiceProfile),
		Status:           models.JobQueued,
		Stages:           map[string]models.StageState{},
		// The zero time is in the past, so a freshly queued job is
		// immediately claimable by the worker's leaseUntil check.
		LeaseUntil:    time.Time{},
		CreditCharged: true,
		CreatedAt:     now,
		UpdatedAt:     now,
	}
	if err := s.repos.Jobs.Insert(ctx, job); err != nil {
		s.rollback(ctx, id, in.UserID)
		return nil, internalErr("Could not queue the job.", err)
	}

	position, _ := s.repos.Jobs.QueuedAhead(ctx, job.CreatedAt)
	return &Created{Job: job, QueuePosition: position}, nil
}

// rollback undoes a half-finished create. Both steps are best-effort by
// design: the request is already failing, and a failure to clean up must not
// mask the original error.
func (s *JobService) rollback(ctx context.Context, jobID, userID primitive.ObjectID) {
	if err := s.store.RemoveJobDir(jobID.Hex()); err != nil {
		log.Printf("job %s: workspace cleanup failed: %v", jobID.Hex(), err)
	}
	s.quota.Refund(ctx, userID)
}

func (s *JobService) List(ctx context.Context, userID primitive.ObjectID) ([]models.Job, error) {
	jobs, err := s.repos.Jobs.ListForUser(ctx, userID, JobsListLimit)
	return jobs, internalErr("Could not load your jobs.", err)
}

// Get returns a job the caller owns, with its queue position.
func (s *JobService) Get(ctx context.Context, id, userID primitive.ObjectID) (*Created, error) {
	job, err := s.repos.Jobs.Owned(ctx, id, userID)
	if err != nil {
		return nil, wrap(err, "Job not found.")
	}
	position := int64(0)
	if job.Status == models.JobQueued {
		position, _ = s.repos.Jobs.QueuedAhead(ctx, job.CreatedAt)
	}
	return &Created{Job: job, QueuePosition: position}, nil
}

// UpdateInput is the editable surface of a job.
type UpdateInput struct {
	Title    *string
	ShowName *string
}

// Update only touches metadata. Language and voice are inputs the pipeline has
// already consumed, so changing them on a running job would make the record
// disagree with the artifacts on disk.
func (s *JobService) Update(ctx context.Context, id, userID primitive.ObjectID, in UpdateInput) (*models.Job, error) {
	if _, err := s.repos.Jobs.Owned(ctx, id, userID); err != nil {
		return nil, wrap(err, "Job not found.")
	}

	set := bson.M{}
	if in.Title != nil {
		title := strings.TrimSpace(*in.Title)
		if title == "" {
			return nil, apierr.BadRequest("Title cannot be empty.")
		}
		set["title"] = title
	}
	if in.ShowName != nil {
		set["showName"] = strings.TrimSpace(*in.ShowName)
	}
	if len(set) == 0 {
		return nil, apierr.BadRequest("No fields to update.")
	}

	job, err := s.repos.Jobs.Update(ctx, id, set)
	return job, wrap(err, "Job not found.")
}

// Delete removes a job and its entire workspace. A running job is refused:
// deleting the files out from under a worker mid-stage produces a confusing
// failure rather than a clean one.
func (s *JobService) Delete(ctx context.Context, id, userID primitive.ObjectID) error {
	job, err := s.repos.Jobs.Owned(ctx, id, userID)
	if err != nil {
		return wrap(err, "Job not found.")
	}
	if job.Status == models.JobRunning {
		return apierr.Conflict("That job is still running. Wait for it to finish or fail.")
	}
	if err := s.repos.Jobs.Delete(ctx, id); err != nil {
		return wrap(err, "Job not found.")
	}
	// One directory holds everything this job produced, so cleanup is a
	// single removal with nothing stranded elsewhere.
	if err := s.store.RemoveJobDir(id.Hex()); err != nil {
		log.Printf("job %s: workspace cleanup failed: %v", id.Hex(), err)
	}
	return nil
}

// Retried reports where a requeued job will pick up.
type Retried struct {
	Job         *models.Job `json:"job"`
	ResumesFrom string      `json:"resumesFrom"`
}

// Retry puts a failed job back on the queue. Completed stages keep their
// checkpoints, so work resumes rather than restarting — unlike the old
// rerunJob, which redid everything from scratch.
func (s *JobService) Retry(ctx context.Context, id, userID primitive.ObjectID) (*Retried, error) {
	job, err := s.repos.Jobs.Owned(ctx, id, userID)
	if err != nil {
		return nil, wrap(err, "Job not found.")
	}
	if job.InFlight() {
		return nil, apierr.Conflict("That job is already in the queue.")
	}
	if job.Status == models.JobComplete {
		return nil, apierr.Conflict("That job already finished.")
	}
	if !fileExists(job.SourcePath) {
		return nil, apierr.BadRequest("The original upload is no longer on disk.")
	}

	updated, err := s.repos.Jobs.Requeue(ctx, id)
	if err != nil {
		// The filter required status=failed. Losing the race means someone
		// else requeued it first, which is a conflict rather than a 404.
		return nil, wrap(err, "That job is no longer retryable.")
	}
	resume, _ := updated.NextStage()
	return &Retried{Job: updated, ResumesFrom: resume}, nil
}

// SourceFile and OutputFile resolve the two streamable artifacts, checking
// ownership first.
func (s *JobService) SourceFile(ctx context.Context, id, userID primitive.ObjectID) (string, error) {
	job, err := s.repos.Jobs.Owned(ctx, id, userID)
	if err != nil {
		return "", wrap(err, "Job not found.")
	}
	if job.SourcePath == "" {
		return "", apierr.NotFound("File not found.")
	}
	return job.SourcePath, nil
}

func (s *JobService) OutputFile(ctx context.Context, id, userID primitive.ObjectID) (string, error) {
	job, err := s.repos.Jobs.Owned(ctx, id, userID)
	if err != nil {
		return "", wrap(err, "Job not found.")
	}
	if job.OutputPath == "" {
		return "", apierr.NotFound("This job hasn't produced a dub yet.")
	}
	return job.OutputPath, nil
}

// StageArtifacts names every intermediate the pipeline leaves in a job's
// directory, keyed by the name a client asks for.
//
// Requests name a key here, never a path. The `artifact` recorded on the job
// document is written by the worker, so serving it verbatim would make the
// API's file access exactly as trustworthy as whatever last wrote to Mongo —
// and a path is reconstructed from the job's own directory instead.
var StageArtifacts = map[string]string{
	"vocals":        "vocals.wav",
	"background":    "background.wav",
	"transcript":    "transcript.json",
	"translation":   "translation.json",
	"dubbed-vocals": "dubbed_vocals.wav",
	"mixed":         "mixed.wav",
}

// StageArtifact resolves one intermediate for a job the caller owns.
//
// A stage that has not run yet is a 404 rather than an error: the UI polls
// this while the pipeline is still working, and a missing file simply means
// "not produced yet".
func (s *JobService) StageArtifact(
	ctx context.Context, id, userID primitive.ObjectID, name string,
) (string, error) {
	file, ok := StageArtifacts[name]
	if !ok {
		return "", apierr.NotFound("No such artifact.")
	}
	if _, err := s.repos.Jobs.Owned(ctx, id, userID); err != nil {
		return "", wrap(err, "Job not found.")
	}
	job, err := s.repos.Jobs.ByID(ctx, id)
	if err != nil {
		return "", wrap(err, "Job not found.")
	}

	path := filepath.Join(s.store.JobDir(id.Hex()), file)
	if stat, statErr := os.Stat(path); statErr != nil || stat.IsDir() {
		// "Not produced yet" is wrong for a job that finished last month and
		// had its working files reclaimed — the UI polls this and would show
		// a finished job as perpetually mid-stage.
		if job.ArtifactsPruned {
			return "", apierr.NotFound("That working file was cleaned up after the job finished.")
		}
		return "", apierr.NotFound("That stage hasn't produced this yet.")
	}
	return path, nil
}

// PurgeUser removes every job and workspace belonging to a deleted account.
func (s *JobService) PurgeUser(ctx context.Context, userID primitive.ObjectID) {
	jobs, err := s.repos.Jobs.ListForUser(ctx, userID, 0)
	if err != nil {
		log.Printf("purge user %s: listing jobs failed: %v", userID.Hex(), err)
		return
	}
	for _, job := range jobs {
		if err := s.store.RemoveJobDir(job.ID.Hex()); err != nil {
			log.Printf("purge job %s: %v", job.ID.Hex(), err)
		}
	}
	if err := s.repos.Jobs.DeleteForUser(ctx, userID); err != nil {
		log.Printf("purge user %s: deleting jobs failed: %v", userID.Hex(), err)
	}
}

// Reap recovers jobs whose worker died and refunds credits for failures.
//
// This is the recovery path the Node design had no equivalent of: there, a
// backend restart left jobs marked "processing" permanently.
func (s *JobService) Reap(ctx context.Context) (requeued, failed int64, err error) {
	requeued, failed, err = s.repos.Jobs.ReapExpired(ctx)
	if err != nil {
		return requeued, failed, err
	}
	if err := s.refundFailed(ctx); err != nil {
		return requeued, failed, err
	}
	// Rides along with the sweep that already runs every 30 seconds rather
	// than adding a second timer against the same collection.
	_, err = s.NotifyFinished(ctx)
	return requeued, failed, err
}

// refundFailed returns credits for jobs that failed and still hold a charge.
// It runs alongside the reaper so a refund can't be missed because the process
// restarted between the failure and the refund.
func (s *JobService) refundFailed(ctx context.Context) error {
	jobs, err := s.repos.Jobs.FailedUnrefunded(ctx)
	if err != nil {
		return err
	}
	for _, job := range jobs {
		// Clear the flag first. If the refund then fails we log and lose one
		// credit; refunding first and crashing before clearing would refund
		// the same job again on the next pass.
		cleared, err := s.repos.Jobs.ClearCharge(ctx, job.ID)
		if err != nil || !cleared {
			continue
		}
		s.quota.Refund(ctx, job.UserID)
	}
	return nil
}

// NotifyBatch bounds one notification sweep.
const NotifyBatch = 100

// NotifyFinished tells owners about jobs that have finished since the last
// sweep.
//
// This runs on the API side because the worker writes the outcome straight to
// Mongo and never calls anything — so without this, a job that finished an
// hour ago is known only to whoever happens to refresh the page.
func (s *JobService) NotifyFinished(ctx context.Context) (sent int, err error) {
	if s.notifications == nil {
		return 0, nil
	}

	jobs, err := s.repos.Jobs.UnnotifiedFinished(ctx, NotifyBatch)
	if err != nil {
		return 0, err
	}

	for i := range jobs {
		job := &jobs[i]
		// Claim first. A lost notification is a smaller problem than telling
		// someone twice, and this matches how refunds are claimed above.
		claimed, markErr := s.repos.Jobs.MarkNotified(ctx, job.ID)
		if markErr != nil || !claimed {
			continue
		}

		kind, title, message := notificationFor(job)
		if err := s.notifications.Push(ctx, job.UserID, kind, title, message,
			"/job/"+job.ID.Hex()); err != nil {
			log.Printf("job %s: notification failed: %v", job.ID.Hex(), err)
			continue
		}
		sent++
	}
	return sent, nil
}

// notificationFor words the message from the listener's side: what happened to
// the thing they uploaded, not what the pipeline did.
func notificationFor(job *models.Job) (kind, title, message string) {
	name := job.Title
	if name == "" {
		name = "Your dub"
	}
	if job.Status == models.JobComplete {
		return "success", "Your dub is ready",
			name + " in " + job.Language + " has finished and is ready to play."
	}
	reason := job.ErrorMessage
	if reason == "" {
		reason = "Something went wrong during processing."
	}
	return "error", "Your dub failed", name + " in " + job.Language + " didn't finish. " + reason
}

// PruneBatch bounds one sweep, so a backlog is worked through over several
// passes rather than in one long blocking walk of the disk.
const PruneBatch = 100

// PruneArtifacts reclaims the intermediates of jobs finished longer ago than
// `retention`. Zero disables it.
//
// The delivered dub and the original upload are kept: the point is to stop the
// stems and per-line clips accumulating forever, not to make a finished job
// unplayable.
func (s *JobService) PruneArtifacts(ctx context.Context, retention time.Duration) (pruned int, freed int64, err error) {
	if retention <= 0 {
		return 0, 0, nil
	}

	cutoff := time.Now().UTC().Add(-retention)
	jobs, err := s.repos.Jobs.PrunableBefore(ctx, cutoff, PruneBatch)
	if err != nil {
		return 0, 0, err
	}

	for i := range jobs {
		job := &jobs[i]
		// Files first, flag second. The removal is idempotent, so a crash
		// between the two costs a repeated no-op sweep — whereas flagging
		// first would leave the files behind and nothing to notice them.
		bytes, pruneErr := s.store.PruneJobIntermediates(job.ID.Hex())
		if pruneErr != nil {
			log.Printf("job %s: pruning intermediates failed: %v", job.ID.Hex(), pruneErr)
			continue
		}
		marked, markErr := s.repos.Jobs.MarkPruned(ctx, job.ID)
		if markErr != nil {
			log.Printf("job %s: marking pruned failed: %v", job.ID.Hex(), markErr)
			continue
		}
		if marked {
			pruned++
			freed += bytes
		}
	}
	return pruned, freed, nil
}

// StartPruner runs the retention sweep until ctx is cancelled.
func (s *JobService) StartPruner(ctx context.Context, every, retention time.Duration) {
	if retention <= 0 {
		log.Printf("artifact retention disabled; intermediates are kept indefinitely")
		return
	}
	ticker := time.NewTicker(every)
	go func() {
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				pruned, freed, err := s.PruneArtifacts(ctx, retention)
				if err != nil {
					log.Printf("artifact pruner: %v", err)
					continue
				}
				if pruned > 0 {
					log.Printf("artifact pruner: %d job(s), %.1f MB reclaimed",
						pruned, float64(freed)/(1<<20))
				}
			}
		}
	}()
}

// StartReaper runs the recovery sweep until ctx is cancelled.
func (s *JobService) StartReaper(ctx context.Context, every time.Duration) {
	ticker := time.NewTicker(every)
	go func() {
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				requeued, failed, err := s.Reap(ctx)
				if err != nil {
					log.Printf("lease reaper: %v", err)
					continue
				}
				if requeued > 0 || failed > 0 {
					log.Printf("lease reaper: requeued %d, failed %d", requeued, failed)
				}
			}
		}
	}()
}

func fileExists(path string) bool {
	if path == "" {
		return false
	}
	_, err := os.Stat(path)
	return err == nil
}
