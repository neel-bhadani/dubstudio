package routes_test

import (
	"bytes"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"go.mongodb.org/mongo-driver/bson"

	"github.com/bhada/dubstudio/backend/internal/models"
)

// uploadAudio posts to the audio module. Languages are sent as repeated form
// values, which is the shape the browser's FormData produces for a multi-select.
func (e *env) uploadAudio(token, filename string, languages []string, fields map[string]string) response {
	e.t.Helper()

	var buf bytes.Buffer
	form := multipart.NewWriter(&buf)
	for k, v := range fields {
		if err := form.WriteField(k, v); err != nil {
			e.t.Fatalf("write field %s: %v", k, err)
		}
	}
	for _, lang := range languages {
		if err := form.WriteField("languages", lang); err != nil {
			e.t.Fatalf("write language %s: %v", lang, err)
		}
	}
	part, err := form.CreateFormFile("file", filename)
	if err != nil {
		e.t.Fatalf("create form file: %v", err)
	}
	if _, err := part.Write([]byte("ID3 not really an mp3, but it is bytes")); err != nil {
		e.t.Fatalf("write file part: %v", err)
	}
	if err := form.Close(); err != nil {
		e.t.Fatalf("close form: %v", err)
	}

	req := httptest.NewRequest(http.MethodPost, "/api/dub/audio", &buf)
	req.Header.Set("Content-Type", form.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+token)

	rec := httptest.NewRecorder()
	e.app.Handler.ServeHTTP(rec, req)
	return response{Code: rec.Code, Body: rec.Body.Bytes()}
}

type dubBatch struct {
	Dubs []struct {
		Job           *models.Job `json:"job"`
		QueuePosition int64       `json:"queuePosition"`
	} `json:"dubs"`
}

func (e *env) seedDubLanguages(t *testing.T) {
	t.Helper()
	for code, name := range map[string]string{
		"ES": "Spanish", "FR": "French", "DE": "German", "IT": "Italian", "JA": "Japanese",
	} {
		e.seedLanguage(t, code, name)
	}
}

// creditsUsed reads the ledger directly, because the assertions here are about
// what a rejected batch did *not* spend.
func creditsUsed(t *testing.T, e *env, c credentials) int {
	t.Helper()
	sub, err := e.app.Repos.Subscriptions.ByUser(e.ctx, c.ID)
	if err != nil {
		t.Fatalf("load subscription: %v", err)
	}
	return sub.CreditsUsedThisCycle
}

func countJobs(t *testing.T, e *env, c credentials) int64 {
	t.Helper()
	n, err := e.app.DB.Jobs().CountDocuments(e.ctx, bson.M{"userId": c.ID})
	if err != nil {
		t.Fatalf("count jobs: %v", err)
	}
	return n
}

func TestCreateAudioDub(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.seedDubLanguages(t)
	e.subscribe(t, c, 6)

	t.Run("queues one job per language from a single upload", func(t *testing.T) {
		res := e.uploadAudio(c.Token, "interview.mp3", []string{"ES", "FR", "DE"},
			map[string]string{"title": "Episode One"})
		assertStatus(t, res, http.StatusCreated)

		var body dubBatch
		res.decode(t, &body)
		if len(body.Dubs) != 3 {
			t.Fatalf("got %d jobs, want 3", len(body.Dubs))
		}

		paths := map[string]bool{}
		for _, d := range body.Dubs {
			if d.Job.Status != models.JobQueued {
				t.Fatalf("status = %q, want %q", d.Job.Status, models.JobQueued)
			}
			if d.Job.Title != "Episode One" {
				t.Fatalf("title = %q, want Episode One", d.Job.Title)
			}
			// Each job owns its own copy of the upload: deleting one must not
			// take the input out from under the other two.
			if paths[d.Job.SourcePath] {
				t.Fatalf("two jobs share source path %s", d.Job.SourcePath)
			}
			paths[d.Job.SourcePath] = true

			info, err := os.Stat(d.Job.SourcePath)
			if err != nil {
				t.Fatalf("source file %s: %v", d.Job.SourcePath, err)
			}
			if info.Size() == 0 {
				// The multipart stream is consumed by the first job; the rest
				// are copied from what it wrote. A zero-length file here means
				// that copy read an already-drained reader.
				t.Fatalf("source file %s is empty", d.Job.SourcePath)
			}
		}

		if used := creditsUsed(t, e, c); used != 3 {
			t.Fatalf("credits used = %d, want 3", used)
		}
	})

	t.Run("de-duplicates and normalises the language list", func(t *testing.T) {
		res := e.uploadAudio(c.Token, "clip.mp3", []string{"es,ES", " fr "}, nil)
		assertStatus(t, res, http.StatusCreated)

		var body dubBatch
		res.decode(t, &body)
		if len(body.Dubs) != 2 {
			t.Fatalf("got %d jobs, want 2", len(body.Dubs))
		}
		for _, d := range body.Dubs {
			if d.Job.Language != "ES" && d.Job.Language != "FR" {
				t.Fatalf("unexpected language %q", d.Job.Language)
			}
		}
	})

	t.Run("falls back to the filename when no title is given", func(t *testing.T) {
		res := e.uploadAudio(c.Token, "no-title-here.mp3", []string{"ES"}, nil)
		assertStatus(t, res, http.StatusCreated)

		var body dubBatch
		res.decode(t, &body)
		if body.Dubs[0].Job.Title != "no-title-here" {
			t.Fatalf("title = %q, want no-title-here", body.Dubs[0].Job.Title)
		}
	})
}

func TestCreateAudioDubRejections(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.seedDubLanguages(t)
	e.subscribe(t, c, 3)

	before := countJobs(t, e, c)

	t.Run("refuses a video file", func(t *testing.T) {
		res := e.uploadAudio(c.Token, "episode.mp4", []string{"ES"}, nil)
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("refuses an empty language list", func(t *testing.T) {
		res := e.uploadAudio(c.Token, "clip.mp3", nil, nil)
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("refuses a language that isn't active", func(t *testing.T) {
		res := e.uploadAudio(c.Token, "clip.mp3", []string{"ES", "XX"}, nil)
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("prices the whole batch before queueing any of it", func(t *testing.T) {
		// Three credits, five languages. Claiming one at a time would leave
		// three jobs queued for a request that was refused.
		res := e.uploadAudio(c.Token, "clip.mp3", []string{"ES", "FR", "DE", "IT", "JA"}, nil)
		assertStatus(t, res, http.StatusPaymentRequired)
	})

	// Every rejection above must have cost nothing, in the ledger or on disk.
	if n := countJobs(t, e, c); n != before {
		t.Fatalf("%d jobs written by rejected uploads", n-before)
	}
	if used := creditsUsed(t, e, c); used != 0 {
		t.Fatalf("credits used = %d, want 0", used)
	}
}

func TestDubStatus(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.seedDubLanguages(t)
	e.subscribe(t, c, 3)

	res := e.uploadAudio(c.Token, "interview.mp3", []string{"ES"}, map[string]string{"title": "Episode One"})
	assertStatus(t, res, http.StatusCreated)
	var batch dubBatch
	res.decode(t, &batch)
	job := batch.Dubs[0].Job

	t.Run("a queued job reports no download", func(t *testing.T) {
		res := e.get("/api/dub/status/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Status      string `json:"status"`
			StageCount  int    `json:"stageCount"`
			StagesDone  int    `json:"stagesDone"`
			DownloadURL string `json:"downloadUrl"`
		}
		res.decode(t, &body)

		if body.Status != models.JobQueued {
			t.Fatalf("status = %q, want %q", body.Status, models.JobQueued)
		}
		if body.StageCount != len(models.Stages) {
			t.Fatalf("stageCount = %d, want %d", body.StageCount, len(models.Stages))
		}
		if body.StagesDone != 0 {
			t.Fatalf("stagesDone = %d, want 0", body.StagesDone)
		}
		if body.DownloadURL != "" {
			t.Fatalf("downloadUrl = %q on a queued job", body.DownloadURL)
		}
	})

	t.Run("counts checkpoints rather than trusting progress", func(t *testing.T) {
		mustUpdateJob(t, e, job.ID, bson.M{
			"status":            models.JobRunning,
			"stage":             "translate",
			"progress":          0.4,
			"stages.separate":   models.StageState{Status: "complete"},
			"stages.transcribe": models.StageState{Status: "complete"},
			"stages.synthesize": models.StageState{Status: "failed"},
		})

		res := e.get("/api/dub/status/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Stage      string `json:"stage"`
			StagesDone int    `json:"stagesDone"`
		}
		res.decode(t, &body)
		if body.Stage != "translate" {
			t.Fatalf("stage = %q, want translate", body.Stage)
		}
		if body.StagesDone != 2 {
			t.Fatalf("stagesDone = %d, want 2", body.StagesDone)
		}
	})

	t.Run("reports what synthesis measured about the dub", func(t *testing.T) {
		// Written by the worker, never by the API. 7 of 42 lines needed more
		// stretch than the ceiling allows and so overran into the next line.
		mustUpdateJob(t, e, job.ID, bson.M{
			"stages.synthesize": bson.M{
				"status":  "complete",
				"metrics": bson.M{"segmentsPlaced": 42, "overruns": 7},
			},
		})

		res := e.get("/api/dub/status/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Quality *struct {
				SegmentsPlaced int     `json:"segmentsPlaced"`
				Overruns       int     `json:"overruns"`
				OverrunRate    float64 `json:"overrunRate"`
			} `json:"quality"`
		}
		res.decode(t, &body)

		if body.Quality == nil {
			t.Fatalf("no quality reported: %s", res.Body)
		}
		if body.Quality.SegmentsPlaced != 42 || body.Quality.Overruns != 7 {
			t.Fatalf("quality = %+v", *body.Quality)
		}
		if body.Quality.OverrunRate != 0.167 {
			t.Fatalf("overrunRate = %v, want 0.167", body.Quality.OverrunRate)
		}
	})

	t.Run("a job dubbed before metrics existed reports no quality", func(t *testing.T) {
		mustUpdateJob(t, e, job.ID, bson.M{
			"stages.synthesize": bson.M{"status": "complete"},
		})

		res := e.get("/api/dub/status/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Quality any `json:"quality"`
		}
		res.decode(t, &body)
		if body.Quality != nil {
			t.Fatalf("quality = %v on a job with no metrics", body.Quality)
		}
	})

	t.Run("a stranger's job is a 404, not a 403", func(t *testing.T) {
		other := e.register(t)
		res := e.get("/api/dub/status/"+job.ID.Hex(), other.Token)
		assertStatus(t, res, http.StatusNotFound)
	})
}

func TestDubDownload(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.seedDubLanguages(t)
	e.subscribe(t, c, 3)

	res := e.uploadAudio(c.Token, "interview.mp3", []string{"ES"}, map[string]string{"title": "Episode One!"})
	assertStatus(t, res, http.StatusCreated)
	var batch dubBatch
	res.decode(t, &batch)
	job := batch.Dubs[0].Job

	t.Run("refuses to download a job that hasn't finished", func(t *testing.T) {
		res := e.get("/api/dub/download/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusConflict)
	})

	t.Run("explains a failure instead of 404ing", func(t *testing.T) {
		mustUpdateJob(t, e, job.ID, bson.M{
			"status": models.JobFailed, "errorMessage": "demucs ran out of memory",
		})
		res := e.get("/api/dub/download/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusConflict)
		if !containsString(res.message(t), "demucs ran out of memory") {
			t.Fatalf("message doesn't name the failure: %s", res.Body)
		}
	})

	t.Run("serves the finished dub as an attachment", func(t *testing.T) {
		output := filepath.Join(filepath.Dir(job.SourcePath), "dubbed.mp3")
		if err := os.WriteFile(output, []byte("dubbed audio bytes"), 0o644); err != nil {
			t.Fatalf("write output: %v", err)
		}
		mustUpdateJob(t, e, job.ID, bson.M{
			"status": models.JobComplete, "outputPath": output, "errorMessage": "",
		})

		req := httptest.NewRequest(http.MethodGet, "/api/dub/download/"+job.ID.Hex(), nil)
		req.Header.Set("Authorization", "Bearer "+c.Token)
		rec := httptest.NewRecorder()
		e.app.Handler.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("got %d, want 200\nbody: %s", rec.Code, rec.Body)
		}
		// The title carries punctuation the header cannot; the name is a slug.
		if got := rec.Header().Get("Content-Disposition"); got != `attachment; filename="episode-one-es.mp3"` {
			t.Fatalf("Content-Disposition = %q", got)
		}
		if got := rec.Header().Get("Content-Type"); got != "audio/mpeg" {
			t.Fatalf("Content-Type = %q, want audio/mpeg", got)
		}
		if rec.Body.String() != "dubbed audio bytes" {
			t.Fatalf("body = %q", rec.Body.String())
		}
	})

	t.Run("a complete job whose file is gone is a 404", func(t *testing.T) {
		mustUpdateJob(t, e, job.ID, bson.M{
			"outputPath": filepath.Join(filepath.Dir(job.SourcePath), "nothing-here.mp3"),
		})
		res := e.get("/api/dub/download/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusNotFound)
	})

	t.Run("status advertises the download once it exists", func(t *testing.T) {
		output := filepath.Join(filepath.Dir(job.SourcePath), "dubbed.mp3")
		mustUpdateJob(t, e, job.ID, bson.M{"outputPath": output})

		res := e.get("/api/dub/status/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			DownloadURL string `json:"downloadUrl"`
		}
		res.decode(t, &body)
		if body.DownloadURL != "/api/dub/download/"+job.ID.Hex() {
			t.Fatalf("downloadUrl = %q", body.DownloadURL)
		}
	})
}
