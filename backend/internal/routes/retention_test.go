package routes_test

import (
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
)

// layDownArtifacts fills a job's workspace the way a finished pipeline leaves
// it: the upload, the working files, and the delivered dub.
func (e *env) layDownArtifacts(t *testing.T, id primitive.ObjectID) string {
	t.Helper()
	dir := e.app.Store.JobDir(id.Hex())

	for _, name := range []string{
		"source.mp3", "source.wav", "vocals.wav", "background.wav",
		"dubbed_vocals.wav", "mixed.wav", "dubbed.mp3",
		"transcript.json", "translation.json",
	} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte("some bytes here"), 0o644); err != nil {
			t.Fatalf("write %s: %v", name, err)
		}
	}
	for _, sub := range []string{"separated", "clips"} {
		path := filepath.Join(dir, sub)
		if err := os.MkdirAll(path, 0o755); err != nil {
			t.Fatalf("mkdir %s: %v", sub, err)
		}
		if err := os.WriteFile(filepath.Join(path, "0000.wav"), []byte("clip bytes"), 0o644); err != nil {
			t.Fatalf("write %s clip: %v", sub, err)
		}
	}
	return dir
}

func exists(dir, name string) bool {
	_, err := os.Stat(filepath.Join(dir, name))
	return err == nil
}

// finishedJob is a complete job whose files are on disk, finished `ago` in the
// past.
func (e *env) finishedJob(t *testing.T, c credentials, ago time.Duration) (*models.Job, string) {
	t.Helper()
	job := e.createJob(t, c)
	dir := e.layDownArtifacts(t, job.ID)
	mustUpdateJob(t, e, job.ID, bson.M{
		"status":     models.JobComplete,
		"outputPath": filepath.Join(dir, "dubbed.mp3"),
		"finishedAt": time.Now().UTC().Add(-ago),
	})
	return job, dir
}

func TestArtifactRetention(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.subscribe(t, c, 20)

	t.Run("a job that finished recently keeps everything", func(t *testing.T) {
		_, dir := e.finishedJob(t, c, time.Hour)

		pruned, _, err := e.app.Services.Jobs.PruneArtifacts(e.ctx, 7*24*time.Hour)
		if err != nil {
			t.Fatalf("prune: %v", err)
		}
		if pruned != 0 {
			t.Fatalf("pruned %d recent jobs", pruned)
		}
		if !exists(dir, "vocals.wav") {
			t.Fatal("a recent job lost its stems")
		}
	})

	t.Run("an old job gives up its working files but keeps what is served", func(t *testing.T) {
		job, dir := e.finishedJob(t, c, 30*24*time.Hour)

		pruned, freed, err := e.app.Services.Jobs.PruneArtifacts(e.ctx, 7*24*time.Hour)
		if err != nil {
			t.Fatalf("prune: %v", err)
		}
		if pruned != 1 {
			t.Fatalf("pruned = %d, want 1", pruned)
		}
		if freed <= 0 {
			t.Fatalf("freed = %d bytes", freed)
		}

		// Gone: reproducible from the upload, and the bulk of the footprint.
		for _, name := range []string{
			"source.wav", "vocals.wav", "background.wav",
			"dubbed_vocals.wav", "mixed.wav", "separated", "clips",
		} {
			if exists(dir, name) {
				t.Errorf("%s survived the sweep", name)
			}
		}
		// Kept: everything the UI still serves.
		for _, name := range []string{
			"source.mp3", "dubbed.mp3", "transcript.json", "translation.json",
		} {
			if !exists(dir, name) {
				t.Errorf("%s was removed but is still served", name)
			}
		}

		if !mustLoadJob(t, e, job.ID).ArtifactsPruned {
			t.Fatal("job was not marked as pruned")
		}
	})

	t.Run("the delivered dub is still downloadable afterwards", func(t *testing.T) {
		job, _ := e.finishedJob(t, c, 30*24*time.Hour)
		if _, _, err := e.app.Services.Jobs.PruneArtifacts(e.ctx, 7*24*time.Hour); err != nil {
			t.Fatalf("prune: %v", err)
		}

		res := e.get("/api/dub/download/"+job.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusOK)
	})

	t.Run("a reclaimed working file says so rather than 'not produced yet'", func(t *testing.T) {
		job, _ := e.finishedJob(t, c, 30*24*time.Hour)
		if _, _, err := e.app.Services.Jobs.PruneArtifacts(e.ctx, 7*24*time.Hour); err != nil {
			t.Fatalf("prune: %v", err)
		}

		res := e.get("/api/jobs/"+job.ID.Hex()+"/artifacts/vocals", c.Token)
		assertStatus(t, res, http.StatusNotFound)
		// The UI polls this while a job runs; "not produced yet" on a job that
		// finished last month reads as perpetually mid-stage.
		if !containsString(res.message(t), "cleaned up") {
			t.Fatalf("message = %q", res.message(t))
		}
	})

	t.Run("sweeping twice is a no-op", func(t *testing.T) {
		e.finishedJob(t, c, 30*24*time.Hour)
		if _, _, err := e.app.Services.Jobs.PruneArtifacts(e.ctx, 7*24*time.Hour); err != nil {
			t.Fatalf("first prune: %v", err)
		}

		pruned, freed, err := e.app.Services.Jobs.PruneArtifacts(e.ctx, 7*24*time.Hour)
		if err != nil {
			t.Fatalf("second prune: %v", err)
		}
		if pruned != 0 || freed != 0 {
			t.Fatalf("second sweep reclaimed %d jobs / %d bytes", pruned, freed)
		}
	})

	t.Run("a failed job keeps its files, because it can still be retried", func(t *testing.T) {
		job := e.createJob(t, c)
		dir := e.layDownArtifacts(t, job.ID)
		mustUpdateJob(t, e, job.ID, bson.M{
			"status":     models.JobFailed,
			"finishedAt": time.Now().UTC().Add(-30 * 24 * time.Hour),
			"stages":     bson.M{"separate": bson.M{"status": "complete"}},
		})

		if _, _, err := e.app.Services.Jobs.PruneArtifacts(e.ctx, 7*24*time.Hour); err != nil {
			t.Fatalf("prune: %v", err)
		}

		// Its checkpoints are worthless without the artifacts they name.
		if !exists(dir, "vocals.wav") {
			t.Fatal("a retryable job lost the stems its checkpoint refers to")
		}
	})

	t.Run("retention of zero disables the sweep", func(t *testing.T) {
		_, dir := e.finishedJob(t, c, 365*24*time.Hour)

		pruned, _, err := e.app.Services.Jobs.PruneArtifacts(e.ctx, 0)
		if err != nil {
			t.Fatalf("prune: %v", err)
		}
		if pruned != 0 {
			t.Fatal("swept with retention disabled")
		}
		if !exists(dir, "vocals.wav") {
			t.Fatal("files removed with retention disabled")
		}
	})
}
