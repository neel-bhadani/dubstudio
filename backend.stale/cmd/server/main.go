// Command server runs the DubStudio API.
//
// The API is deliberately thin: it authenticates, validates, writes uploads to
// the artifact store, and queues work. It never runs a pipeline stage itself.
// The old Node backend ran the whole pipeline inside the request process,
// which is why a restart destroyed every in-flight job.
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/bhada/dubstudio/backend/internal/app"
	"github.com/bhada/dubstudio/backend/internal/config"
)

// shutdownGrace is how long in-flight requests get to finish. Long enough for
// a large upload to complete, short enough that a deploy isn't held up.
const shutdownGrace = 15 * time.Second

func main() {
	if err := run(); err != nil {
		log.Fatalf("fatal: %v", err)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	application, err := app.New(ctx, cfg)
	if err != nil {
		// A database we can't reach is fatal, rather than something we serve
		// broken requests on top of — which is what the Node version did.
		return err
	}
	defer application.Close(context.Background())

	log.Printf("artifact store: %s", application.Store.Root())
	if !cfg.SMTPConfigured() {
		log.Print("SMTP not configured — verification links and codes will be logged instead of emailed")
	}

	// Recovers jobs whose worker died, and returns credits for failures.
	application.StartBackground(ctx)

	srv := &http.Server{
		Addr:    ":" + cfg.Port,
		Handler: application.Handler,
		// A dub upload can be large and slow, so there is no overall write
		// deadline; headers must still arrive promptly.
		ReadHeaderTimeout: 10 * time.Second,
		WriteTimeout:      0, // streaming downloads set their own pace
		IdleTimeout:       120 * time.Second,
	}

	go func() {
		<-ctx.Done()
		log.Println("shutting down…")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownGrace)
		defer cancel()
		if err := srv.Shutdown(shutdownCtx); err != nil {
			log.Printf("graceful shutdown failed: %v", err)
		}
	}()

	log.Printf("DubStudio API listening on :%s", cfg.Port)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	log.Println("stopped")
	return nil
}
