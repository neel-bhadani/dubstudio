// Package services holds the business rules. A service decides what is
// allowed and in what order things happen; it reads and writes through
// repositories, and returns models or apierr.Error values.
//
// Controllers depend on services, services depend on repositories, and
// nothing depends the other way. That is the whole layering rule.
package services

import (
	"errors"
	"net/http"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/platform/mailer"
	"github.com/bhada/dubstudio/backend/internal/platform/storage"
	"github.com/bhada/dubstudio/backend/internal/repositories"
)

// Broadcaster is the slice of the WebSocket hub that services need. Declaring
// it here rather than importing the hub keeps the realtime layer optional: a
// test passes nil and the code paths still run.
type Broadcaster interface {
	NotifyUser(userID, event string, data any)
	NotifyChat(chatID, event string, data any)
}

// Set is every service, built once at startup and handed to the controllers.
type Set struct {
	Auth          *AuthService
	Jobs          *JobService
	Quota         *QuotaService
	Billing       *BillingService
	Chat          *ChatService
	Voices        *VoiceService
	Languages     *LanguageService
	Notifications *NotificationService
	Admin         *AdminService
	Workers       *WorkerService
}

// Deps is what the composition root supplies.
type Deps struct {
	Repos     *repositories.Set
	Store     *storage.Store
	Mail      *mailer.Mailer
	Hub       Broadcaster
	JWTSecret string
}

func NewSet(d Deps) *Set {
	quota := NewQuotaService(d.Repos)
	notifications := NewNotificationService(d.Repos, d.Hub)

	return &Set{
		Auth:          NewAuthService(d.Repos, d.Mail, d.JWTSecret),
		Jobs:          NewJobService(d.Repos, quota, d.Store, notifications),
		Quota:         quota,
		Billing:       NewBillingService(d.Repos),
		Chat:          NewChatService(d.Repos, d.Store, notifications, d.Hub),
		Voices:        NewVoiceService(d.Repos),
		Languages:     NewLanguageService(d.Repos),
		Notifications: notifications,
		Admin:         NewAdminService(d.Repos, d.Store),
		Workers:       NewWorkerService(d.Repos),
	}
}

// wrap converts a repository error into the HTTP-shaped error the controllers
// hand back. Every service funnels through it, so "not found" reads the same
// on every endpoint and driver internals never reach a client.
func wrap(err error, notFound string) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, repositories.ErrNotFound):
		return apierr.NotFound(notFound)
	case errors.Is(err, repositories.ErrDuplicate):
		return apierr.Conflict("That value is already taken.")
	default:
		return apierr.Wrap(http.StatusInternalServerError, "Something went wrong on our side.", err)
	}
}

// internalErr is for failures that have no "not found" reading at all.
func internalErr(msg string, err error) error {
	if err == nil {
		return nil
	}
	return apierr.Wrap(http.StatusInternalServerError, msg, err)
}
