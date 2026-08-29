package controllers

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/services"
)

type LanguageController struct{ languages *services.LanguageService }

// Routes are ordered so /default is matched before /{code}; chi prefers the
// static segment, but the ordering also documents the intent.
func (c *LanguageController) Routes(r chi.Router) {
	r.Get("/", c.list)
	r.Post("/", c.add)
	r.Put("/default", c.setDefault)
	r.Put("/{code}", c.toggle)
	r.Delete("/{code}", c.remove)
}

func (c *LanguageController) list(w http.ResponseWriter, r *http.Request) {
	languages, err := c.languages.ListActive(r.Context())
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"languages": languages})
}

func (c *LanguageController) add(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name string `json:"name"`
		Code string `json:"code"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}
	language, err := c.languages.Add(r.Context(), body.Name, body.Code)
	if err != nil {
		fail(w, err)
		return
	}
	created(w, map[string]any{"language": language})
}

func (c *LanguageController) setDefault(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Code string `json:"code"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}
	language, err := c.languages.SetDefault(r.Context(), body.Code)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"language": language})
}

func (c *LanguageController) toggle(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Active *bool `json:"active"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}
	if body.Active == nil {
		fail(w, apierr.BadRequest("active is required."))
		return
	}

	language, err := c.languages.SetActive(r.Context(), chi.URLParam(r, "code"), *body.Active)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"language": language})
}

func (c *LanguageController) remove(w http.ResponseWriter, r *http.Request) {
	if err := c.languages.Remove(r.Context(), chi.URLParam(r, "code")); err != nil {
		fail(w, err)
		return
	}
	message(w, "Language removed.")
}
