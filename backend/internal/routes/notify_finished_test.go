package routes_test

import (
	"net/http"
	"testing"
	"time"

	"go.mongodb.org/mongo-driver/bson"

	"github.com/bhada/dubstudio/backend/internal/models"
)

// The worker writes a job's outcome straight to Mongo and never calls the API,
// so without this sweep a finished job is known only to whoever happens to
// refresh the page.

func (e *env) notifications(t *testing.T, c credentials) []models.Notification {
	t.Helper()
	res := e.get("/api/notifications", c.Token)
	assertStatus(t, res, http.StatusOK)
	var body struct {
		Notifications []models.Notification `json:"notifications"`
	}
	res.decode(t, &body)
	return body.Notifications
}

func TestNotifyOnFinish(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.subscribe(t, c, 20)

	t.Run("a job still running tells nobody anything", func(t *testing.T) {
		job := e.createJob(t, c)
		mustUpdateJob(t, e, job.ID, bson.M{"status": models.JobRunning})

		sent, err := e.app.Services.Jobs.NotifyFinished(e.ctx)
		if err != nil {
			t.Fatalf("notify: %v", err)
		}
		if sent != 0 {
			t.Fatalf("sent %d notifications for a running job", sent)
		}
	})

	t.Run("a completed job tells its owner", func(t *testing.T) {
		job := e.createJob(t, c)
		mustUpdateJob(t, e, job.ID, bson.M{
			"status": models.JobComplete, "finishedAt": time.Now().UTC(),
		})

		sent, err := e.app.Services.Jobs.NotifyFinished(e.ctx)
		if err != nil {
			t.Fatalf("notify: %v", err)
		}
		if sent != 1 {
			t.Fatalf("sent = %d, want 1", sent)
		}

		found := false
		for _, n := range e.notifications(t, c) {
			if containsString(n.Link, job.ID.Hex()) {
				found = true
				if n.Type != "success" {
					t.Errorf("type = %q, want success", n.Type)
				}
				// Worded from the listener's side, naming their upload.
				if !containsString(n.Message, "Episode One") {
					t.Errorf("message doesn't name the job: %q", n.Message)
				}
				if !containsString(n.Message, "ES") {
					t.Errorf("message doesn't name the language: %q", n.Message)
				}
			}
		}
		if !found {
			t.Fatal("no notification links to the finished job")
		}

		if !mustLoadJob(t, e, job.ID).Notified {
			t.Fatal("job was not marked as notified")
		}
	})

	t.Run("nobody is told twice", func(t *testing.T) {
		before := len(e.notifications(t, c))

		sent, err := e.app.Services.Jobs.NotifyFinished(e.ctx)
		if err != nil {
			t.Fatalf("notify: %v", err)
		}
		if sent != 0 {
			t.Fatalf("re-notified %d jobs", sent)
		}
		if after := len(e.notifications(t, c)); after != before {
			t.Fatalf("notification count went %d -> %d", before, after)
		}
	})

	t.Run("a failed job says what went wrong", func(t *testing.T) {
		job := e.createJob(t, c)
		mustUpdateJob(t, e, job.ID, bson.M{
			"status":       models.JobFailed,
			"errorMessage": "demucs ran out of memory",
			"finishedAt":   time.Now().UTC(),
		})

		if _, err := e.app.Services.Jobs.NotifyFinished(e.ctx); err != nil {
			t.Fatalf("notify: %v", err)
		}

		found := false
		for _, n := range e.notifications(t, c) {
			if containsString(n.Link, job.ID.Hex()) {
				found = true
				if n.Type != "error" {
					t.Errorf("type = %q, want error", n.Type)
				}
				// Not just "it failed" — the reason, so it is actionable.
				if !containsString(n.Message, "demucs ran out of memory") {
					t.Errorf("message doesn't carry the reason: %q", n.Message)
				}
			}
		}
		if !found {
			t.Fatal("no notification for the failed job")
		}
	})

	t.Run("the recovery sweep carries the notifications", func(t *testing.T) {
		job := e.createJob(t, c)
		mustUpdateJob(t, e, job.ID, bson.M{
			"status": models.JobComplete, "finishedAt": time.Now().UTC(),
		})

		// Reap is what actually runs on a timer; notification rides with it
		// rather than needing a second sweep of its own.
		if _, _, err := e.app.Services.Jobs.Reap(e.ctx); err != nil {
			t.Fatalf("reap: %v", err)
		}

		if !mustLoadJob(t, e, job.ID).Notified {
			t.Fatal("the recovery sweep did not notify")
		}
	})
}
