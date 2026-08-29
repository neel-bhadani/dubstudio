package services

import (
	"context"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/repositories"
	"github.com/bhada/dubstudio/backend/internal/views"
)

// NotificationsPageSize and its cap bound the bell menu's query.
const (
	NotificationsPageSize = 20
	NotificationsMaxPage  = 100
)

type NotificationService struct {
	repos *repositories.Set
	hub   Broadcaster
}

func NewNotificationService(r *repositories.Set, hub Broadcaster) *NotificationService {
	return &NotificationService{repos: r, hub: hub}
}

// NotificationList is the paged envelope the bell menu reads.
type NotificationList struct {
	Notifications []models.Notification `json:"notifications"`
	views.Paged
}

func (s *NotificationService) List(ctx context.Context, userID primitive.ObjectID, page repositories.Page) (*NotificationList, error) {
	page = page.Normalize(NotificationsPageSize, NotificationsMaxPage)

	list, total, err := s.repos.Notifications.ListUnread(ctx, userID, page)
	if err != nil {
		return nil, internalErr("Could not load your notifications.", err)
	}
	return &NotificationList{
		Notifications: list,
		Paged:         views.Paged{Total: total, Page: page.Number, Pages: page.Pages(total)},
	}, nil
}

func (s *NotificationService) UnreadCount(ctx context.Context, userID primitive.ObjectID) (int64, error) {
	n, err := s.repos.Notifications.UnreadCount(ctx, userID)
	return n, internalErr("Could not load your unread count.", err)
}

func (s *NotificationService) MarkRead(ctx context.Context, id, userID primitive.ObjectID) (*models.Notification, error) {
	n, err := s.repos.Notifications.MarkRead(ctx, id, userID)
	return n, wrap(err, "Notification not found.")
}

func (s *NotificationService) MarkAllRead(ctx context.Context, userID primitive.ObjectID) error {
	return internalErr("Could not update your notifications.", s.repos.Notifications.MarkAllRead(ctx, userID))
}

// Push writes a notification and delivers it live if the recipient has a
// socket open.
//
// The write is what matters; the push is a courtesy. A broadcast failure — or
// no hub at all, as in tests — must not make the caller's operation fail, so
// the error is returned only for the persisted half.
func (s *NotificationService) Push(ctx context.Context, userID primitive.ObjectID, kind, title, message, link string) error {
	n := &models.Notification{
		UserID:  userID,
		Type:    kind,
		Title:   title,
		Message: message,
		Link:    link,
	}
	if err := s.repos.Notifications.Create(ctx, n); err != nil {
		return err
	}
	if s.hub != nil {
		s.hub.NotifyUser(userID.Hex(), "new-notification", n)
	}
	return nil
}

// PurgeUser drops the notifications of a deleted account.
func (s *NotificationService) PurgeUser(ctx context.Context, userID primitive.ObjectID) error {
	return s.repos.Notifications.DeleteForUser(ctx, userID)
}
