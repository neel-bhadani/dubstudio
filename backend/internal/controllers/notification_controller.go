package controllers

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/bhada/dubstudio/backend/internal/middleware"
	"github.com/bhada/dubstudio/backend/internal/services"
)

type NotificationController struct{ notifications *services.NotificationService }

// unread-count is registered before /{id}/read for the same reason as the
// language routes: a static segment must not be swallowed by a parameter.
func (c *NotificationController) Routes(r chi.Router) {
	r.Get("/unread-count", c.unreadCount)
	r.Get("/", c.list)
	r.Put("/read-all", c.markAllRead)
	r.Put("/{id}/read", c.markRead)
}

func (c *NotificationController) list(w http.ResponseWriter, r *http.Request) {
	result, err := c.notifications.List(r.Context(), middleware.UserID(r.Context()), pageOf(r))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, result)
}

func (c *NotificationController) unreadCount(w http.ResponseWriter, r *http.Request) {
	count, err := c.notifications.UnreadCount(r.Context(), middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"count": count})
}

func (c *NotificationController) markRead(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	notification, err := c.notifications.MarkRead(r.Context(), id, middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, notification)
}

func (c *NotificationController) markAllRead(w http.ResponseWriter, r *http.Request) {
	if err := c.notifications.MarkAllRead(r.Context(), middleware.UserID(r.Context())); err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"success": true})
}
