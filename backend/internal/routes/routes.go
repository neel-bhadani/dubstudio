// Package routes is the API's table of contents: one file that shows every
// path the server answers and exactly which middleware guards it.
//
// Keeping it in one place is the point. In the Node app the auth requirement
// was decided per route across eight router files, which is how /ws ended up
// with no membership check while the REST endpoint next to it had one.
package routes

import (
	"context"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/cors"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/controllers"
	"github.com/bhada/dubstudio/backend/internal/middleware"
	"github.com/bhada/dubstudio/backend/internal/repositories"
)

// Config is everything the route table needs that isn't a controller.
type Config struct {
	Controllers *controllers.Set
	Users       *repositories.UserRepository
	JWTSecret   string
	ClientURL   string
	// WebSocket is mounted at /ws when present. It is nil in tests that don't
	// exercise realtime.
	WebSocket http.Handler
	// Health reports liveness detail; nil yields a plain OK. It takes the
	// request's context because answering now involves a query.
	Health func(context.Context) map[string]any
}

// New builds the router.
func New(cfg Config) http.Handler {
	c := cfg.Controllers

	r := chi.NewRouter()
	r.Use(middleware.Recoverer, middleware.Logger)
	r.Use(cors.Handler(cors.Options{
		// A single allowed origin, so it must match where the browser
		// actually loads the app from.
		AllowedOrigins:   []string{cfg.ClientURL},
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Authorization", "Content-Type"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// Authenticated at the handshake, so it sits outside /api and reads its
	// token from the query string — browsers cannot set headers on a
	// WebSocket upgrade.
	// GET only: the upgrade handshake is a GET, and Handle() would register
	// every method, turning a stray POST into a failed handshake instead of a
	// clean 405.
	if cfg.WebSocket != nil {
		r.Method(http.MethodGet, "/ws", cfg.WebSocket)
	}

	requireAuth := middleware.RequireAuth(cfg.JWTSecret, cfg.Users)

	r.Route("/api", func(api chi.Router) {
		api.Get("/health", health(cfg.Health))

		// Each prefix is mounted exactly once — chi refuses a second Mount on
		// the same path — so the two groups that mix public and authenticated
		// endpoints declare the split inside themselves.
		api.Route("/auth", func(a chi.Router) {
			c.Auth.PublicRoutes(a)
			a.Group(func(p chi.Router) {
				p.Use(requireAuth)
				c.Auth.PrivateRoutes(p)
			})
		})

		api.Route("/chat", func(ch chi.Router) {
			// Attachments are fetched by <img> and <video> tags, which cannot
			// send an Authorization header. The names are unguessable
			// ObjectIDs rather than the uploader's filename.
			c.Chat.MediaRoutes(ch)
			ch.Group(func(p chi.Router) {
				p.Use(requireAuth)
				c.Chat.Routes(p)
			})
		})

		api.Group(func(auth chi.Router) {
			auth.Use(requireAuth)

			auth.Route("/jobs", c.Jobs.Routes)
			// The client calls this path for the same resource.
			auth.Route("/episodes", c.Jobs.Routes)
			// The audio module's own door onto the same jobs: upload one
			// MP3 for several languages, poll, download.
			auth.Route("/dub", c.Dub.Routes)
			auth.Route("/billing", c.Billing.Routes)
			auth.Route("/voices", c.Voices.Routes)
			auth.Route("/languages", c.Languages.Routes)
			auth.Route("/notifications", c.Notifications.Routes)

			auth.Route("/admin", func(admin chi.Router) {
				admin.Use(middleware.RequireAdmin)
				c.Admin.Routes(admin)
			})
		})
	})

	// A JSON 404/405, so a client that mistypes a path gets the same error
	// shape as every other failure rather than chi's plain text.
	r.NotFound(func(w http.ResponseWriter, _ *http.Request) {
		apierr.Respond(w, apierr.NotFound("No such endpoint."))
	})
	r.MethodNotAllowed(func(w http.ResponseWriter, _ *http.Request) {
		apierr.Respond(w, apierr.New(http.StatusMethodNotAllowed, "That method isn't allowed here."))
	})

	return r
}

func health(detail func(context.Context) map[string]any) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		body := map[string]any{
			"status":  "OK",
			"message": "DubStudio API is running.",
		}
		if detail != nil {
			for k, v := range detail(r.Context()) {
				body[k] = v
			}
		}
		apierr.JSON(w, http.StatusOK, body)
	}
}
