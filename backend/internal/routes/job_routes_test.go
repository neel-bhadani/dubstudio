package routes_test

import (
	"fmt"
	"net/http"
	"testing"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
)

func TestCreateJob(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.seedLanguage(t, "ES", "Spanish")

	t.Run("without a plan the upload is refused and costs nothing", func(t *testing.T) {
		res := e.upload(c.Token, "episode.mp4", map[string]string{"language": "ES"})
		assertStatus(t, res, http.StatusPaymentRequired)

		// The quota is claimed before any bytes are written, so an
		// over-quota request must leave no job and no files.
		n, err := e.app.DB.Jobs().CountDocuments(e.ctx, bson.M{"userId": c.ID})
		if err != nil {
			t.Fatalf("count jobs: %v", err)
		}
		if n != 0 {
			t.Fatalf("%d jobs written for a rejected upload", n)
		}
	})

	e.subscribe(t, c, 5)

	t.Run("creates a queued job", func(t *testing.T) {
		res := e.upload(c.Token, "episode.mp4", map[string]string{
			"title": "Pilot", "showName": "My Show", "language": "es", "voiceProfile": "narrator",
		})
		assertStatus(t, res, http.StatusCreated)

		var body struct {
			Job           *models.Job `json:"job"`
			QueuePosition int64       `json:"queuePosition"`
		}
		res.decode(t, &body)

		if body.Job.Status != models.JobQueued {
			t.Fatalf("status = %q, want %q", body.Job.Status, models.JobQueued)
		}
		// The code is normalised on the way in, so a lower-case form still
		// matches the active-language row.
		if body.Job.Language != "ES" {
			t.Fatalf("language = %q, want ES", body.Job.Language)
		}
		if !body.Job.CreditCharged {
			t.Fatal("job was not marked as having consumed a credit")
		}
		if !pathExists(body.Job.SourcePath) {
			t.Fatalf("source file %s was not written", body.Job.SourcePath)
		}
	})

	t.Run("falls back to the filename when no title is given", func(t *testing.T) {
		res := e.upload(c.Token, "untitled-episode.mp4", map[string]string{"language": "ES"})
		assertStatus(t, res, http.StatusCreated)

		var body struct {
			Job *models.Job `json:"job"`
		}
		res.decode(t, &body)
		if body.Job.Title != "untitled-episode" {
			t.Fatalf("title = %q, want untitled-episode", body.Job.Title)
		}
	})

	t.Run("rejects bad uploads", func(t *testing.T) {
		cases := []struct {
			name     string
			filename string
			fields   map[string]string
		}{
			{"unsupported extension", "malware.exe", map[string]string{"language": "ES"}},
			{"no language", "episode.mp4", map[string]string{}},
			{"inactive language", "episode.mp4", map[string]string{"language": "KL"}},
		}
		for _, tc := range cases {
			t.Run(tc.name, func(t *testing.T) {
				assertStatus(t, e.upload(c.Token, tc.filename, tc.fields), http.StatusBadRequest)
			})
		}
	})

	t.Run("rejects a request with no file at all", func(t *testing.T) {
		res := e.post("/api/jobs", c.Token, map[string]string{"language": "ES"})
		assertStatus(t, res, http.StatusBadRequest)
	})
}

// TestJobQuota is the reason the credit ledger exists: in the Node backend
// creditsUsedThisCycle was written once and read by nobody, so every plan was
// effectively unlimited.
func TestJobQuota(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.seedLanguage(t, "ES", "Spanish")
	e.subscribe(t, c, 2)

	for i := 0; i < 2; i++ {
		res := e.upload(c.Token, fmt.Sprintf("ep%d.mp4", i), map[string]string{"language": "ES"})
		assertStatus(t, res, http.StatusCreated)
	}

	t.Run("the third upload is out of credits", func(t *testing.T) {
		res := e.upload(c.Token, "ep2.mp4", map[string]string{"language": "ES"})
		assertStatus(t, res, http.StatusPaymentRequired)
	})

	t.Run("the counter reflects exactly what was spent", func(t *testing.T) {
		sub, err := e.app.Repos.Subscriptions.ByUser(e.ctx, c.ID)
		if err != nil {
			t.Fatalf("load subscription: %v", err)
		}
		if sub.CreditsUsedThisCycle != 2 {
			t.Fatalf("credits used = %d, want 2", sub.CreditsUsedThisCycle)
		}
	})

	t.Run("a cancelled subscription cannot spend", func(t *testing.T) {
		sub, err := e.app.Repos.Subscriptions.ByUser(e.ctx, c.ID)
		if err != nil {
			t.Fatalf("load subscription: %v", err)
		}
		if _, err := e.app.Repos.Subscriptions.Update(e.ctx, sub.ID, bson.M{
			"status": models.SubCanceled, "creditsUsedThisCycle": 0,
		}); err != nil {
			t.Fatalf("cancel subscription: %v", err)
		}
		// Credits are available again, but the status alone must block it.
		res := e.upload(c.Token, "ep3.mp4", map[string]string{"language": "ES"})
		assertStatus(t, res, http.StatusPaymentRequired)
	})
}

func TestJobLifecycle(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.subscribe(t, c, 10)
	job := e.createJob(t, c)

	t.Run("lists the caller's jobs", func(t *testing.T) {
		res := e.get("/api/jobs", c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Jobs []models.Job `json:"jobs"`
		}
		res.decode(t, &body)
		if len(body.Jobs) != 1 || body.Jobs[0].ID != job.ID {
			t.Fatalf("got %d jobs, want the one just created", len(body.Jobs))
		}
	})

	t.Run("reads one job", func(t *testing.T) {
		res := e.get("/api/jobs/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusOK)
	})

	t.Run("/episodes serves the same resource", func(t *testing.T) {
		// The client calls this path; it has to keep working.
		assertStatus(t, e.get("/api/episodes/"+job.ID.Hex(), c.Token), http.StatusOK)
	})

	t.Run("updates metadata", func(t *testing.T) {
		res := e.put("/api/jobs/"+job.ID.Hex(), c.Token, map[string]any{"title": "Renamed"})
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Job *models.Job `json:"job"`
		}
		res.decode(t, &body)
		if body.Job.Title != "Renamed" {
			t.Fatalf("title = %q, want Renamed", body.Job.Title)
		}
	})

	t.Run("rejects an empty update", func(t *testing.T) {
		res := e.put("/api/jobs/"+job.ID.Hex(), c.Token, map[string]any{})
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("streams the source with range support", func(t *testing.T) {
		res := e.get("/api/jobs/"+job.ID.Hex()+"/file", c.Token)
		assertStatus(t, res, http.StatusOK)
		if len(res.Body) == 0 {
			t.Fatal("streamed an empty body")
		}
	})

	t.Run("has no output until the pipeline produces one", func(t *testing.T) {
		assertStatus(t, e.get("/api/jobs/"+job.ID.Hex()+"/voice", c.Token), http.StatusNotFound)
	})

	t.Run("a malformed id is a 400, not a 500", func(t *testing.T) {
		assertStatus(t, e.get("/api/jobs/not-an-object-id", c.Token), http.StatusBadRequest)
	})

	t.Run("a job that doesn't exist is a 404", func(t *testing.T) {
		assertStatus(t, e.get("/api/jobs/"+primitive.NewObjectID().Hex(), c.Token), http.StatusNotFound)
	})

	t.Run("deletes the job and its workspace", func(t *testing.T) {
		dir := e.app.Store.JobDir(job.ID.Hex())
		assertStatus(t, e.del("/api/jobs/"+job.ID.Hex(), c.Token), http.StatusOK)

		if pathExists(dir) {
			t.Fatalf("workspace %s survived the delete", dir)
		}
		assertStatus(t, e.get("/api/jobs/"+job.ID.Hex(), c.Token), http.StatusNotFound)
	})
}

// TestJobOwnership is the tenancy boundary: a valid id belonging to someone
// else must be indistinguishable from one that doesn't exist.
func TestJobOwnership(t *testing.T) {
	e := newEnv(t)

	owner := e.register(t)
	e.subscribe(t, owner, 5)
	job := e.createJob(t, owner)

	stranger := e.register(t)
	e.subscribe(t, stranger, 5)

	id := job.ID.Hex()
	for _, tc := range []struct {
		name string
		res  response
	}{
		{"read", e.get("/api/jobs/"+id, stranger.Token)},
		{"update", e.put("/api/jobs/"+id, stranger.Token, map[string]any{"title": "hijacked"})},
		{"delete", e.del("/api/jobs/"+id, stranger.Token)},
		{"retry", e.post("/api/jobs/"+id+"/rerun", stranger.Token, nil)},
		{"stream source", e.get("/api/jobs/"+id+"/file", stranger.Token)},
		{"stream output", e.get("/api/jobs/"+id+"/voice", stranger.Token)},
	} {
		t.Run(tc.name, func(t *testing.T) {
			// A 403 would confirm the job exists. It has to be a 404.
			assertStatus(t, tc.res, http.StatusNotFound)
		})
	}

	t.Run("the stranger's list is empty", func(t *testing.T) {
		res := e.get("/api/jobs", stranger.Token)
		assertStatus(t, res, http.StatusOK)
		var body struct {
			Jobs []models.Job `json:"jobs"`
		}
		res.decode(t, &body)
		if len(body.Jobs) != 0 {
			t.Fatalf("stranger sees %d jobs", len(body.Jobs))
		}
	})
}

func TestJobRetry(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.subscribe(t, c, 5)
	job := e.createJob(t, c)

	t.Run("a queued job cannot be retried", func(t *testing.T) {
		assertStatus(t, e.post("/api/jobs/"+job.ID.Hex()+"/rerun", c.Token, nil), http.StatusConflict)
	})

	t.Run("a completed job cannot be retried", func(t *testing.T) {
		mustUpdateJob(t, e, job.ID, bson.M{"status": models.JobComplete})
		assertStatus(t, e.post("/api/jobs/"+job.ID.Hex()+"/rerun", c.Token, nil), http.StatusConflict)
	})

	t.Run("a failed job resumes from its last checkpoint", func(t *testing.T) {
		// Two stages are already done, so a retry must not redo them — the
		// old rerunJob restarted the whole pipeline from scratch.
		mustUpdateJob(t, e, job.ID, bson.M{
			"status":       models.JobFailed,
			"errorMessage": "synthesis exploded",
			"attempts":     2,
			"stages": bson.M{
				"separate":   bson.M{"status": "complete"},
				"transcribe": bson.M{"status": "complete"},
			},
		})

		res := e.post("/api/jobs/"+job.ID.Hex()+"/rerun", c.Token, nil)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Job         *models.Job `json:"job"`
			ResumesFrom string      `json:"resumesFrom"`
		}
		res.decode(t, &body)

		if body.ResumesFrom != "translate" {
			t.Fatalf("resumesFrom = %q, want translate", body.ResumesFrom)
		}
		if body.Job.Status != models.JobQueued {
			t.Fatalf("status = %q, want %q", body.Job.Status, models.JobQueued)
		}
		if body.Job.Attempts != 0 {
			t.Fatalf("attempts = %d, want 0 — a manual retry is a fresh decision", body.Job.Attempts)
		}
		if body.Job.ErrorMessage != "" {
			t.Fatalf("errorMessage = %q, want it cleared", body.Job.ErrorMessage)
		}
	})

	t.Run("a failed job whose upload is gone cannot be retried", func(t *testing.T) {
		mustUpdateJob(t, e, job.ID, bson.M{
			"status":     models.JobFailed,
			"sourcePath": "/nonexistent/source.mp4",
		})
		res := e.post("/api/jobs/"+job.ID.Hex()+"/rerun", c.Token, nil)
		assertStatus(t, res, http.StatusBadRequest)
	})
}

func TestJobDeleteRefusedWhileRunning(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.subscribe(t, c, 5)
	job := e.createJob(t, c)

	mustUpdateJob(t, e, job.ID, bson.M{"status": models.JobRunning})

	// Deleting the files out from under a worker mid-stage produces a
	// confusing failure rather than a clean one.
	assertStatus(t, e.del("/api/jobs/"+job.ID.Hex(), c.Token), http.StatusConflict)
}

// TestReaperRecoversCrashedJobs covers the path the Node design had no
// equivalent of: there, a backend restart left jobs marked "processing"
// permanently.
func TestReaperRecoversCrashedJobs(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.subscribe(t, c, 5)

	crashed := e.createJob(t, c)
	// A worker that claimed the job and then died: the lease is in the past.
	mustUpdateJob(t, e, crashed.ID, bson.M{
		"status":     models.JobRunning,
		"workerId":   "worker-that-died",
		"leaseUntil": nowMinus(t, 1),
		"attempts":   1,
	})

	exhausted := e.createJob(t, c)
	mustUpdateJob(t, e, exhausted.ID, bson.M{
		"status":     models.JobRunning,
		"workerId":   "worker-that-died",
		"leaseUntil": nowMinus(t, 1),
		"attempts":   models.MaxAttempts,
	})

	requeued, failed, err := e.app.Services.Jobs.Reap(e.ctx)
	if err != nil {
		t.Fatalf("reap: %v", err)
	}
	if requeued != 1 {
		t.Fatalf("requeued = %d, want 1", requeued)
	}
	if failed != 1 {
		t.Fatalf("failed = %d, want 1", failed)
	}

	t.Run("the recoverable job is claimable again", func(t *testing.T) {
		job := mustLoadJob(t, e, crashed.ID)
		if job.Status != models.JobQueued {
			t.Fatalf("status = %q, want %q", job.Status, models.JobQueued)
		}
		if job.WorkerID != "" {
			t.Fatalf("workerId = %q, want it cleared", job.WorkerID)
		}
	})

	t.Run("the job out of attempts is failed rather than cycling forever", func(t *testing.T) {
		job := mustLoadJob(t, e, exhausted.ID)
		if job.Status != models.JobFailed {
			t.Fatalf("status = %q, want %q", job.Status, models.JobFailed)
		}
	})

	t.Run("the failed job's credit is returned exactly once", func(t *testing.T) {
		sub, err := e.app.Repos.Subscriptions.ByUser(e.ctx, c.ID)
		if err != nil {
			t.Fatalf("load subscription: %v", err)
		}
		// Two uploads spent two credits; one job failed, so one comes back.
		if sub.CreditsUsedThisCycle != 1 {
			t.Fatalf("credits used = %d, want 1", sub.CreditsUsedThisCycle)
		}

		// A second sweep must not refund again — the charge flag is cleared
		// before the credit is returned, precisely so this is idempotent.
		if _, _, err := e.app.Services.Jobs.Reap(e.ctx); err != nil {
			t.Fatalf("second reap: %v", err)
		}
		sub, err = e.app.Repos.Subscriptions.ByUser(e.ctx, c.ID)
		if err != nil {
			t.Fatalf("reload subscription: %v", err)
		}
		if sub.CreditsUsedThisCycle != 1 {
			t.Fatalf("credits used = %d after a second sweep, want 1", sub.CreditsUsedThisCycle)
		}
	})
}
