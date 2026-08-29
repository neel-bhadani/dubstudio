package controllers

import (
	"context"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/go-chi/chi/v5"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/middleware"
	"github.com/bhada/dubstudio/backend/internal/services"
)

// MaxUpload caps a single upload. The Node backend allowed 4GB, which on a
// 12GB machine is a denial of service against yourself.
const MaxUpload = 2 << 30 // 2 GiB

// multipartMemory is how much of a form is buffered before the rest spools to
// a temp file. The media itself is streamed, so this only has to cover the
// text fields.
const multipartMemory = 8 << 20 // 8 MiB

var mimeByExt = map[string]string{
	".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
	".mkv": "video/x-matroska", ".mp3": "audio/mpeg", ".wav": "audio/wav",
	".m4a": "audio/mp4",
	// The transcript and translation stages write JSON, which the inspector
	// fetches rather than streams.
	".json": "application/json",
}

type JobController struct{ jobs *services.JobService }

func (c *JobController) Routes(r chi.Router) {
	r.Post("/", c.create)
	r.Get("/", c.list)
	r.Get("/{id}", c.get)
	// PUT is what the client sends; PATCH is accepted too because the
	// semantics are a partial update either way.
	r.Put("/{id}", c.update)
	r.Patch("/{id}", c.update)
	r.Delete("/{id}", c.remove)
	// Both spellings are live: the client calls /rerun, and /retry reads
	// better next to the resume-from-checkpoint behaviour it triggers.
	r.Post("/{id}/rerun", c.retry)
	r.Post("/{id}/retry", c.retry)
	// /file and /source are the same artifact under the two names the client
	// and the API have each used.
	r.Get("/{id}/file", c.streamSource)
	r.Get("/{id}/source", c.streamSource)
	r.Get("/{id}/voice", c.streamOutput)
	r.Get("/{id}/output", c.streamOutput)
	// Every intermediate the pipeline leaves behind, so the UI can show what
	// each stage actually produced rather than only the two endpoints.
	r.Get("/{id}/artifacts/{name}", c.streamArtifact)
}

func (c *JobController) create(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, MaxUpload)
	if err := r.ParseMultipartForm(multipartMemory); err != nil {
		fail(w, apierr.BadRequest("Upload was too large or malformed."))
		return
	}
	defer r.MultipartForm.RemoveAll()

	file, header, err := r.FormFile("file")
	if err != nil {
		fail(w, apierr.BadRequest("No file was uploaded."))
		return
	}
	defer file.Close()

	result, err := c.jobs.Create(r.Context(), services.CreateInput{
		UserID:       middleware.UserID(r.Context()),
		Title:        r.FormValue("title"),
		ShowName:     r.FormValue("showName"),
		Language:     r.FormValue("language"),
		VoiceProfile: r.FormValue("voiceProfile"),
		Filename:     header.Filename,
		Source:       file,
	})
	if err != nil {
		fail(w, err)
		return
	}
	created(w, result)
}

func (c *JobController) list(w http.ResponseWriter, r *http.Request) {
	jobs, err := c.jobs.List(r.Context(), middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"jobs": jobs})
}

func (c *JobController) get(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	result, err := c.jobs.Get(r.Context(), id, middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, result)
}

func (c *JobController) update(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	var body struct {
		Title    *string `json:"title"`
		ShowName *string `json:"showName"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	job, err := c.jobs.Update(r.Context(), id, middleware.UserID(r.Context()),
		services.UpdateInput{Title: body.Title, ShowName: body.ShowName})
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"message": "Job updated.", "job": job})
}

func (c *JobController) remove(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	if err := c.jobs.Delete(r.Context(), id, middleware.UserID(r.Context())); err != nil {
		fail(w, err)
		return
	}
	message(w, "Job deleted.")
}

func (c *JobController) retry(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	result, err := c.jobs.Retry(r.Context(), id, middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, result)
}

func (c *JobController) streamSource(w http.ResponseWriter, r *http.Request) {
	c.stream(w, r, c.jobs.SourceFile)
}

func (c *JobController) streamOutput(w http.ResponseWriter, r *http.Request) {
	c.stream(w, r, c.jobs.OutputFile)
}

// streamArtifact serves one named intermediate. It does not share the
// fileResolver shape the other two use because it takes the artifact name as
// well as the ids.
func (c *JobController) streamArtifact(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	path, err := c.jobs.StageArtifact(
		r.Context(), id, middleware.UserID(r.Context()), chi.URLParam(r, "name"),
	)
	if err != nil {
		fail(w, err)
		return
	}
	serveFile(w, r, path)
}

func (c *JobController) stream(w http.ResponseWriter, r *http.Request, resolve fileResolver) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	path, err := resolve(r.Context(), id, middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	serveFile(w, r, path)
}

// serveFile streams a file with Range support.
//
// http.ServeContent handles ranges, conditional requests and the 206
// bookkeeping that a <video> element depends on for seeking — the Node
// version hand-rolled all of it in streamRange.js.
func serveFile(w http.ResponseWriter, r *http.Request, path string) {
	f, err := os.Open(path)
	if err != nil {
		fail(w, apierr.NotFound("That file is no longer on disk."))
		return
	}
	defer f.Close()

	stat, err := f.Stat()
	if err != nil || stat.IsDir() {
		fail(w, apierr.NotFound("That file is no longer on disk."))
		return
	}

	if ct, found := mimeByExt[strings.ToLower(filepath.Ext(path))]; found {
		w.Header().Set("Content-Type", ct)
	}
	w.Header().Set("Accept-Ranges", "bytes")
	http.ServeContent(w, r, filepath.Base(path), stat.ModTime(), f)
}

// fileResolver is the shared shape of the two artifact lookups, so one stream
// handler serves both.
type fileResolver func(ctx context.Context, id, userID primitive.ObjectID) (string, error)
