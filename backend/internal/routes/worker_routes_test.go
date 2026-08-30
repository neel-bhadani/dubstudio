package routes_test

import (
	"net/http"
	"testing"
	"time"

	"go.mongodb.org/mongo-driver/bson"

	"github.com/bhada/dubstudio/backend/internal/models"
)

// seedWorker writes a presence record the way the Python worker does. The API
// never writes these, so a test has to stand in for the worker.
func (e *env) seedWorker(t *testing.T, id, status string, lastSeen time.Time) {
	t.Helper()
	_, err := e.app.DB.Workers().InsertOne(e.ctx, bson.M{
		"_id": id, "status": status, "stage": "", "jobId": "",
		"startedAt": lastSeen, "lastSeenAt": lastSeen,
	})
	if err != nil {
		t.Fatalf("seed worker: %v", err)
	}
}

type healthBody struct {
	Status  string `json:"status"`
	Workers struct {
		Online      int    `json:"online"`
		Busy        int    `json:"busy"`
		Known       int    `json:"known"`
		Unavailable bool   `json:"unavailable"`
		LastSeenAt  string `json:"lastSeenAt"`
	} `json:"workers"`
}

func TestHealthReportsWorkers(t *testing.T) {
	e := newEnv(t)

	t.Run("with no worker at all, nothing is online", func(t *testing.T) {
		res := e.get("/api/health", "")
		assertStatus(t, res, http.StatusOK)

		var body healthBody
		res.decode(t, &body)
		if body.Status != "OK" {
			t.Fatalf("status = %q", body.Status)
		}
		// The whole point: a stack with no worker must not look healthy in
		// the one respect that matters for getting a dub out.
		if body.Workers.Online != 0 || body.Workers.Known != 0 {
			t.Fatalf("workers = %+v, want none", body.Workers)
		}
		if body.Workers.Unavailable {
			t.Fatal("worker presence reported as unavailable")
		}
	})

	t.Run("a recently heard worker is online", func(t *testing.T) {
		e.seedWorker(t, "host:1", models.WorkerBusy, time.Now().UTC().Add(-5*time.Second))

		res := e.get("/api/health", "")
		var body healthBody
		res.decode(t, &body)

		if body.Workers.Online != 1 || body.Workers.Busy != 1 {
			t.Fatalf("workers = %+v, want 1 online and busy", body.Workers)
		}
		if body.Workers.LastSeenAt == "" {
			t.Fatal("no lastSeenAt reported")
		}
	})

	t.Run("a worker past the staleness window is known but not online", func(t *testing.T) {
		// It crashed rather than shutting down cleanly, so its record is
		// still there. Counting it as online is the bug this guards.
		e.seedWorker(t, "host:2", models.WorkerBusy,
			time.Now().UTC().Add(-models.WorkerStaleAfter-time.Second))

		res := e.get("/api/health", "")
		var body healthBody
		res.decode(t, &body)

		if body.Workers.Known != 2 {
			t.Fatalf("known = %d, want 2", body.Workers.Known)
		}
		if body.Workers.Online != 1 {
			t.Fatalf("online = %d, want 1 — the stale worker was counted", body.Workers.Online)
		}
	})
}

func TestQueuedJobReportsWhetherAnythingCanRunIt(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.seedDubLanguages(t)
	e.subscribe(t, c, 3)

	res := e.uploadAudio(c.Token, "interview.mp3", []string{"ES"}, nil)
	assertStatus(t, res, http.StatusCreated)
	var batch dubBatch
	res.decode(t, &batch)
	job := batch.Dubs[0].Job

	workerOnline := func(t *testing.T) *bool {
		t.Helper()
		res := e.get("/api/dub/status/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusOK)
		var body struct {
			WorkerOnline *bool `json:"workerOnline"`
		}
		res.decode(t, &body)
		return body.WorkerOnline
	}

	t.Run("queued with nothing running says so", func(t *testing.T) {
		got := workerOnline(t)
		if got == nil {
			t.Fatal("queued job did not report worker presence")
		}
		if *got {
			t.Fatal("reported a worker online when none exists")
		}
	})

	t.Run("queued with a live worker reports it", func(t *testing.T) {
		e.seedWorker(t, "host:live", models.WorkerIdle, time.Now().UTC())
		got := workerOnline(t)
		if got == nil || !*got {
			t.Fatalf("workerOnline = %v, want true", got)
		}
	})

	t.Run("once running, presence is no longer reported", func(t *testing.T) {
		// It is only actionable while the job is waiting. On a job already
		// being worked, it is noise.
		mustUpdateJob(t, e, job.ID, bson.M{"status": models.JobRunning})
		if got := workerOnline(t); got != nil {
			t.Fatalf("workerOnline = %v on a running job, want absent", *got)
		}
	})
}
