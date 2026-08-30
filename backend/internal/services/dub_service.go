package services

import (
	"context"
	"fmt"
	"io"
	"log"
	"math"
	"os"
	"path/filepath"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/models"
)

// The audio dubbing module. It is the same queue, the same worker and the same
// five stages as a video job — the only differences are the accepted formats,
// the ability to fan one upload out across several target languages, and a
// status shape narrow enough for a browser to poll every couple of seconds.
//
// It deliberately does not introduce a second job type. A dub is a dub; what
// comes out is decided by what went in, in the composite stage.

// AudioUploadExt is the audio subset of AllowedUploadExt. A video file sent
// here is a mistake worth naming rather than silently accepting, because the
// caller would get an MP4 back from an endpoint that promises an MP3.
var AudioUploadExt = map[string]bool{".mp3": true, ".wav": true, ".m4a": true}

// MaxDubLanguages caps one request. Each language is a separate job and a
// separate credit, and the worker runs one at a time — fanning a single upload
// out to more than the catalogue holds is a typo, not an intent.
const MaxDubLanguages = 12

// AudioDubInput is what the controller has after parsing the multipart form.
type AudioDubInput struct {
	UserID       primitive.ObjectID
	Title        string
	VoiceProfile string
	// Languages arrives as the caller wrote it: repeated form values, comma
	// separated values, or both.
	Languages []string
	Filename  string
	Source    io.Reader
}

// CreateAudioDub queues one job per target language from a single upload.
//
// All-or-nothing, in both the ledger and the filesystem: the whole batch is
// priced before any bytes are written, and if any job in it fails to queue,
// every job already created is deleted and its credit returned. A caller who
// asked for five languages and got a 402 has five languages still to spend.
func (s *JobService) CreateAudioDub(ctx context.Context, in AudioDubInput) ([]Created, error) {
	ext := strings.ToLower(filepath.Ext(in.Filename))
	if !AudioUploadExt[ext] {
		return nil, apierr.BadRequest("Audio dubbing takes MP3, WAV, or M4A files.")
	}

	languages, err := s.dubLanguages(ctx, in.Languages)
	if err != nil {
		return nil, err
	}

	// Priced up front. Claiming one credit at a time and discovering on the
	// fourth that the plan is exhausted would leave three jobs queued against
	// an upload the user asked to be dubbed five ways.
	if err := s.quota.CheckAvailable(ctx, in.UserID, len(languages)); err != nil {
		return nil, err
	}

	created := make([]Created, 0, len(languages))
	sourcePath := ""

	for _, language := range languages {
		// The multipart stream can only be read once, so the first job takes
		// it and the rest are copied from the file that job wrote. Each job
		// owns its own copy: they are deleted independently, and one job's
		// cleanup must not remove another's input.
		source := in.Source
		var reopened *os.File
		if sourcePath != "" {
			reopened, err = os.Open(sourcePath)
			if err != nil {
				s.rollbackBatch(ctx, created)
				return nil, internalErr("Could not read the uploaded file.", err)
			}
			source = reopened
		}

		one, err := s.Create(ctx, CreateInput{
			UserID:       in.UserID,
			Title:        in.Title,
			Language:     language,
			VoiceProfile: in.VoiceProfile,
			Filename:     in.Filename,
			Source:       source,
		})
		if reopened != nil {
			reopened.Close()
		}
		if err != nil {
			s.rollbackBatch(ctx, created)
			return nil, err
		}

		if sourcePath == "" {
			sourcePath = one.Job.SourcePath
		}
		created = append(created, *one)
	}

	return created, nil
}

// dubLanguages normalises, de-duplicates and validates the requested targets.
//
// Every code is checked before the first byte is written, so an unavailable
// language costs the caller nothing and no half-queued batch has to be undone
// for something a lookup could have caught.
func (s *JobService) dubLanguages(ctx context.Context, raw []string) ([]string, error) {
	seen := map[string]bool{}
	codes := make([]string, 0, len(raw))

	for _, entry := range raw {
		for _, part := range strings.Split(entry, ",") {
			code := strings.ToUpper(strings.TrimSpace(part))
			if code == "" || seen[code] {
				continue
			}
			seen[code] = true
			codes = append(codes, code)
		}
	}

	if len(codes) == 0 {
		return nil, apierr.BadRequest("Choose at least one target language.")
	}
	if len(codes) > MaxDubLanguages {
		return nil, apierr.BadRequest(fmt.Sprintf(
			"You can dub into at most %d languages at once.", MaxDubLanguages))
	}

	for _, code := range codes {
		active, err := s.repos.Languages.IsActive(ctx, code)
		if err != nil {
			return nil, internalErr("Could not check the language.", err)
		}
		if !active {
			return nil, apierr.BadRequest(code + " isn't available for dubbing.")
		}
	}
	return codes, nil
}

// rollbackBatch undoes every job queued so far. Best-effort, like the
// single-job rollback it delegates to: the request is already failing and a
// cleanup error must not replace the error the caller needs to see.
func (s *JobService) rollbackBatch(ctx context.Context, created []Created) {
	for _, c := range created {
		if err := s.repos.Jobs.Delete(ctx, c.Job.ID); err != nil {
			log.Printf("job %s: rollback delete failed: %v", c.Job.ID.Hex(), err)
		}
		// Removes the workspace and returns the credit.
		s.rollback(ctx, c.Job.ID, c.Job.UserID)
	}
}

// DubStatus is the polling shape: everything a progress bar needs and nothing
// it doesn't. The full job document is still available from /api/jobs/{id}.
type DubStatus struct {
	JobID      string  `json:"jobId"`
	Title      string  `json:"title"`
	Language   string  `json:"language"`
	Status     string  `json:"status"`
	Stage      string  `json:"stage,omitempty"`
	StagesDone int     `json:"stagesDone"`
	StageCount int     `json:"stageCount"`
	Progress   float64 `json:"progress"`
	// QueuePosition is how many jobs are ahead of this one, and is only
	// meaningful while it is still queued.
	QueuePosition   int64   `json:"queuePosition"`
	DurationSeconds float64 `json:"durationSeconds,omitempty"`
	Error           string  `json:"error,omitempty"`
	// Quality is synthesis' report on the dub, present once that stage has run.
	Quality *DubQuality `json:"quality,omitempty"`
	// WorkerOnline is reported only while a job is queued, because that is the
	// only time the answer changes what the caller should be told: a queued
	// job with no worker is not "next up", it is not going to happen.
	WorkerOnline *bool `json:"workerOnline,omitempty"`
	// DownloadURL is set once, when the dub exists and can be fetched.
	DownloadURL string `json:"downloadUrl,omitempty"`
}

// DubQuality is the pipeline's own measure of how well the dub fitted the
// original timing.
//
// A translated line rarely takes as long to say as the line it came from. One
// that needs more stretch than the ceiling allows is left to overrun into the
// next line rather than be sped up past intelligibility, so a high overrun
// rate is a dub that will sound rushed and run together. It is the only
// quality signal available without listening to the whole thing.
type DubQuality struct {
	SegmentsPlaced int     `json:"segmentsPlaced"`
	Overruns       int     `json:"overruns"`
	OverrunRate    float64 `json:"overrunRate"`
}

// DubStatus reports one job's progress for a caller who owns it.
func (s *JobService) DubStatus(ctx context.Context, id, userID primitive.ObjectID) (*DubStatus, error) {
	job, err := s.repos.Jobs.Owned(ctx, id, userID)
	if err != nil {
		return nil, wrap(err, "Job not found.")
	}

	status := &DubStatus{
		JobID:           job.ID.Hex(),
		Title:           job.Title,
		Language:        job.Language,
		Status:          job.Status,
		Stage:           job.Stage,
		StagesDone:      completedStages(job),
		StageCount:      len(models.Stages),
		Progress:        job.Progress,
		DurationSeconds: job.DurationSeconds,
		Error:           job.ErrorMessage,
	}
	if job.Status == models.JobQueued {
		status.QueuePosition, _ = s.repos.Jobs.QueuedAhead(ctx, job.CreatedAt)
		online, err := s.repos.Workers.CountOnline(
			ctx, time.Now().UTC().Add(-models.WorkerStaleAfter))
		if err == nil {
			any := online > 0
			status.WorkerOnline = &any
		}
	}
	if job.Status == models.JobComplete && job.OutputPath != "" {
		status.DownloadURL = "/api/dub/download/" + job.ID.Hex()
	}
	status.Quality = dubQuality(job)
	return status, nil
}

// dubQuality reads the synthesis stage's metrics off the job.
//
// Absent metrics are not an error: the stage may not have run yet, and a job
// dubbed before the worker started recording them has none at all.
func dubQuality(job *models.Job) *DubQuality {
	state, ok := job.Stages["synthesize"]
	if !ok || state.Metrics == nil {
		return nil
	}
	placed, okPlaced := metricInt(state.Metrics["segmentsPlaced"])
	overruns, okOverruns := metricInt(state.Metrics["overruns"])
	if !okPlaced || !okOverruns {
		return nil
	}

	quality := &DubQuality{SegmentsPlaced: placed, Overruns: overruns}
	if placed > 0 {
		quality.OverrunRate = math.Round(float64(overruns)/float64(placed)*1000) / 1000
	}
	return quality
}

// metricInt widens whatever the driver produced for a number the Python worker
// wrote. BSON stores an int as 32- or 64-bit depending on its size, so
// asserting to a single type would work until a count crossed the boundary.
func metricInt(v any) (int, bool) {
	switch n := v.(type) {
	case int32:
		return int(n), true
	case int64:
		return int(n), true
	case int:
		return n, true
	case float64:
		return int(n), true
	default:
		return 0, false
	}
}

// completedStages counts checkpoints rather than trusting `progress`, which
// the worker writes at the start of a stage as well as the end.
func completedStages(job *models.Job) int {
	done := 0
	for _, stage := range models.Stages {
		if state, ok := job.Stages[stage]; ok && state.Status == "complete" {
			done++
		}
	}
	return done
}

// DubDownload resolves the finished dub and the name to hand the browser.
//
// A job that hasn't finished is a 409 that says why, not a 404: the file is
// missing for a reason the caller can act on, and "not found" would read as a
// bad id.
func (s *JobService) DubDownload(ctx context.Context, id, userID primitive.ObjectID) (path, filename string, err error) {
	job, err := s.repos.Jobs.Owned(ctx, id, userID)
	if err != nil {
		return "", "", wrap(err, "Job not found.")
	}

	switch job.Status {
	case models.JobQueued:
		return "", "", apierr.Conflict("That dub is still waiting in the queue.")
	case models.JobRunning:
		return "", "", apierr.Conflict("That dub is still being processed.")
	case models.JobFailed:
		msg := "That dub failed."
		if job.ErrorMessage != "" {
			msg = "That dub failed: " + job.ErrorMessage
		}
		return "", "", apierr.Conflict(msg)
	}

	if job.OutputPath == "" {
		return "", "", apierr.NotFound("This job hasn't produced a dub yet.")
	}
	if !fileExists(job.OutputPath) {
		return "", "", apierr.NotFound("That file is no longer on disk.")
	}
	return job.OutputPath, downloadName(job), nil
}

// downloadName builds the filename the browser saves under. It is ASCII and
// slug-shaped on purpose: a Content-Disposition carrying the user's raw title
// needs RFC 5987 encoding to survive a quote or a non-Latin character.
func downloadName(job *models.Job) string {
	base := slug(job.Title)
	if base == "" {
		base = "dub"
	}
	return fmt.Sprintf("%s-%s%s", base, strings.ToLower(job.Language), filepath.Ext(job.OutputPath))
}

// maxSlug keeps a long title from producing a filename some filesystems refuse.
const maxSlug = 80

func slug(s string) string {
	var b strings.Builder
	dashed := false
	for _, r := range strings.ToLower(s) {
		switch {
		case (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9'):
			b.WriteRune(r)
			dashed = false
		case b.Len() > 0 && b.Len() < maxSlug && !dashed:
			b.WriteByte('-')
			dashed = true
		}
		if b.Len() >= maxSlug {
			break
		}
	}
	return strings.Trim(b.String(), "-")
}
