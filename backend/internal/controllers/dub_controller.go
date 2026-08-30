package controllers

import (
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/middleware"
	"github.com/bhada/dubstudio/backend/internal/services"
)

// DubController is the audio dubbing module's three endpoints: upload, poll,
// download. They sit on the same jobs and the same queue as /api/jobs — this
// is a narrower door into it, shaped for a browser that uploads one MP3, ticks
// a few languages and then watches a progress bar.
type DubController struct{ jobs *services.JobService }

func (c *DubController) Routes(r chi.Router) {
	r.Post("/audio", c.createAudio)
	r.Get("/status/{id}", c.status)
	r.Get("/download/{id}", c.download)
}

func (c *DubController) createAudio(w http.ResponseWriter, r *http.Request) {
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

	dubs, err := c.jobs.CreateAudioDub(r.Context(), services.AudioDubInput{
		UserID:       middleware.UserID(r.Context()),
		Title:        r.FormValue("title"),
		VoiceProfile: r.FormValue("voiceProfile"),
		Languages:    formLanguages(r),
		Filename:     header.Filename,
		Source:       file,
	})
	if err != nil {
		fail(w, err)
		return
	}
	created(w, map[string]any{"dubs": dubs})
}

// formLanguages collects the target languages however the client sent them:
// repeated `languages` fields, one comma-separated `languages`, or the
// singular `language` that /api/jobs takes. The service normalises and
// de-duplicates whatever comes out.
func formLanguages(r *http.Request) []string {
	values := append([]string{}, r.MultipartForm.Value["languages"]...)
	values = append(values, r.MultipartForm.Value["language"]...)
	return values
}

func (c *DubController) status(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	status, err := c.jobs.DubStatus(r.Context(), id, middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, status)
}

func (c *DubController) download(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	path, filename, err := c.jobs.DubDownload(r.Context(), id, middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	// The only difference from streaming the same file at /api/jobs/{id}/output:
	// this one is meant to land in the downloads folder under a name that says
	// what it is, rather than play in a tab.
	w.Header().Set("Content-Disposition", "attachment; filename="+strconv.Quote(filename))
	serveFile(w, r, path)
}
