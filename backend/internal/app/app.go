// Package app is the composition root: the one place that knows how every
// layer is wired together. Everything else receives its dependencies.
package app

import (
	"context"
	"net/http"
	"time"

	"github.com/bhada/dubstudio/backend/internal/config"
	"github.com/bhada/dubstudio/backend/internal/controllers"
	"github.com/bhada/dubstudio/backend/internal/platform/database"
	"github.com/bhada/dubstudio/backend/internal/platform/mailer"
	"github.com/bhada/dubstudio/backend/internal/platform/storage"
	"github.com/bhada/dubstudio/backend/internal/repositories"
	"github.com/bhada/dubstudio/backend/internal/routes"
	"github.com/bhada/dubstudio/backend/internal/services"
	"github.com/bhada/dubstudio/backend/internal/ws"
)

// ReaperInterval is how often crashed jobs are recovered and failed jobs
// refunded. Short enough that a dead worker doesn't strand a job for long,
// long enough that it isn't a constant write load.
const ReaperInterval = 30 * time.Second

// PruneInterval is how often finished jobs give up their working files. Hourly
// is far more often than a 7-day retention needs, and cheap when it finds
// nothing.
const PruneInterval = time.Hour

// App is the assembled server: a handler plus the resources it owns.
type App struct {
	Handler  http.Handler
	Services *services.Set
	Repos    *repositories.Set
	Store    *storage.Store
	DB       *database.Mongo
	Hub      *ws.Hub

	// retention is carried so StartBackground can start the sweep without
	// being handed the whole config again.
	retention time.Duration
}

// New wires everything from configuration outward: database, artifact store,
// repositories, services, controllers, routes.
func New(ctx context.Context, cfg *config.Config) (*App, error) {
	db, err := database.Connect(ctx, cfg.MongoURI)
	if err != nil {
		return nil, err
	}
	if err := db.EnsureIndexes(ctx); err != nil {
		return nil, err
	}

	store, err := storage.New(cfg.DataRoot)
	if err != nil {
		return nil, err
	}

	repos := repositories.NewSet(db)
	hub := ws.NewHub()

	svc := services.NewSet(services.Deps{
		Repos: repos,
		Store: store,
		Mail: mailer.New(mailer.Config{
			Host: cfg.SMTPHost, Port: cfg.SMTPPort,
			Username: cfg.SMTPUser, Password: cfg.SMTPPass,
			From: cfg.SMTPFrom, ClientURL: cfg.ClientURL,
		}),
		Hub:       hub,
		JWTSecret: cfg.JWTSecret,
	})

	handler := routes.New(routes.Config{
		Controllers: controllers.NewSet(svc),
		Users:       repos.Users,
		JWTSecret:   cfg.JWTSecret,
		ClientURL:   cfg.ClientURL,
		WebSocket:   ws.NewHandler(hub, cfg.JWTSecret, cfg.ClientURL, ws.MongoMembership(repos.Chats)),
		Health: func(ctx context.Context) map[string]any {
			clients, rooms := hub.Stats()
			body := map[string]any{"wsClients": clients, "wsRooms": rooms}
			// Whether anything is processing is the one piece of health that
			// isn't about this process. A job queued with no worker running
			// is the failure this reports.
			if presence, err := svc.Workers.Report(ctx); err == nil {
				body["workers"] = presence
			} else {
				body["workers"] = map[string]any{"unavailable": true}
			}
			return body
		},
	})

	return &App{
		Handler: handler, Services: svc, Repos: repos,
		Store: store, DB: db, Hub: hub,
		retention: cfg.ArtifactRetention,
	}, nil
}

// StartBackground launches the recovery sweep. It is separate from New so a
// test can build the app without a timer running against its database.
func (a *App) StartBackground(ctx context.Context) {
	a.Services.Jobs.StartReaper(ctx, ReaperInterval)
	a.Services.Jobs.StartPruner(ctx, PruneInterval, a.retention)
}

// Close releases the database connection and drops every socket.
func (a *App) Close(ctx context.Context) error {
	a.Hub.Shutdown(ctx)
	return a.DB.Close(ctx)
}
