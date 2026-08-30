package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Notification types.
const (
	NotificationMessage = "message"
	NotificationJob     = "job"
)

type Notification struct {
	ID      primitive.ObjectID `bson:"_id,omitempty" json:"_id"`
	UserID  primitive.ObjectID `bson:"userId" json:"userId"`
	Type    string             `bson:"type" json:"type"`
	Title   string             `bson:"title" json:"title"`
	Message string             `bson:"message" json:"message"`
	Link    string             `bson:"link,omitempty" json:"link,omitempty"`
	Read    bool               `bson:"read" json:"read"`
	ReadAt  *time.Time         `bson:"readAt,omitempty" json:"readAt,omitempty"`

	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}

// Chat statuses.
const (
	ChatOpen   = "open"
	ChatClosed = "closed"
)

type Chat struct {
	ID            primitive.ObjectID   `bson:"_id,omitempty" json:"_id"`
	Participants  []primitive.ObjectID `bson:"participants" json:"participants"`
	LastMessage   *primitive.ObjectID  `bson:"lastMessage" json:"lastMessage"`
	LastMessageAt time.Time            `bson:"lastMessageAt" json:"lastMessageAt"`
	// Keyed by user id hex. Mongoose stored this as a Map, which BSON encodes
	// as a plain subdocument — a Go map round-trips it unchanged.
	UnreadCount map[string]int `bson:"unreadCount" json:"unreadCount"`
	Status      string         `bson:"status" json:"status"`

	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}

// HasParticipant is the authorization rule for every chat operation, and the
// same rule the WebSocket join must apply.
func (c *Chat) HasParticipant(userID primitive.ObjectID) bool {
	for _, p := range c.Participants {
		if p == userID {
			return true
		}
	}
	return false
}

// Others returns every participant except the given one — the people a new
// message needs to raise an unread count for.
func (c *Chat) Others(userID primitive.ObjectID) []primitive.ObjectID {
	out := make([]primitive.ObjectID, 0, len(c.Participants))
	for _, p := range c.Participants {
		if p != userID {
			out = append(out, p)
		}
	}
	return out
}

// TotalUnread sums every participant's unread count, which is what the admin
// inbox shows for a conversation.
func (c *Chat) TotalUnread() int {
	total := 0
	for _, n := range c.UnreadCount {
		total += n
	}
	return total
}

// Message types.
const (
	MessageText       = "text"
	MessageImage      = "image"
	MessageVideo      = "video"
	MessageScreenshot = "screenshot"
	MessageSystem     = "system"
)

type Message struct {
	ID     primitive.ObjectID `bson:"_id,omitempty" json:"_id"`
	ChatID primitive.ObjectID `bson:"chatId" json:"chatId"`
	Sender primitive.ObjectID `bson:"sender" json:"sender"`
	Type   string             `bson:"type" json:"type"`

	Content        string  `bson:"content" json:"content"`
	MediaURL       *string `bson:"mediaUrl" json:"mediaUrl"`
	MediaType      *string `bson:"mediaType" json:"mediaType"`
	ScreenshotData *string `bson:"screenshotData" json:"screenshotData"`
	ErrorContext   *string `bson:"errorContext" json:"errorContext"`

	ReadBy    []primitive.ObjectID `bson:"readBy" json:"readBy"`
	Edited    bool                 `bson:"edited" json:"edited"`
	EditedAt  *time.Time           `bson:"editedAt" json:"editedAt"`
	Deleted   bool                 `bson:"deleted" json:"deleted"`
	DeletedAt *time.Time           `bson:"deletedAt" json:"deletedAt"`

	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}
