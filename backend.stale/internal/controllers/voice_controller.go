package controllers

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/bhada/dubstudio/backend/internal/middleware"
	"github.com/bhada/dubstudio/backend/internal/services"
)

type VoiceController struct{ voices *services.VoiceService }

func (c *VoiceController) Routes(r chi.Router) {
	r.Get("/", c.list)
	r.Post("/", c.create)
	r.Put("/{id}/rename", c.rename)
	r.Delete("/{id}", c.remove)
}

func (c *VoiceController) list(w http.ResponseWriter, r *http.Request) {
	voices, err := c.voices.List(r.Context(), middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"voices": voices})
}

func (c *VoiceController) create(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name            string `json:"name"`
		Meta            string `json:"meta"`
		Provider        string `json:"provider"`
		ProviderVoiceID string `json:"providerVoiceId"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	voice, err := c.voices.Create(r.Context(), middleware.UserID(r.Context()), services.VoiceInput{
		Name: body.Name, Meta: body.Meta,
		Provider: body.Provider, ProviderVoiceID: body.ProviderVoiceID,
	})
	if err != nil {
		fail(w, err)
		return
	}
	created(w, map[string]any{"voice": voice})
}

func (c *VoiceController) rename(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	var body struct {
		Name string `json:"name"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	voice, err := c.voices.Rename(r.Context(), id, middleware.UserID(r.Context()), body.Name)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"voice": voice})
}

func (c *VoiceController) remove(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	if err := c.voices.Delete(r.Context(), id, middleware.UserID(r.Context())); err != nil {
		fail(w, err)
		return
	}
	message(w, "Voice deleted.")
}
