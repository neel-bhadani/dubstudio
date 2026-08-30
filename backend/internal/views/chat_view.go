package views

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
)

// Message is a chat message with its author embedded. The document stores
// only a sender id; Mongoose's populate() did the join implicitly, and the
// client was built against the joined shape, so the service resolves senders
// in bulk and this view assembles the result.
type Message struct {
	ID     primitive.ObjectID `json:"_id"`
	ChatID primitive.ObjectID `json:"chatId"`
	Sender Sender             `json:"sender"`
	Type   string             `json:"type"`

	Content        string  `json:"content"`
	MediaURL       *string `json:"mediaUrl"`
	MediaType      *string `json:"mediaType"`
	ScreenshotData *string `json:"screenshotData"`
	ErrorContext   *string `json:"errorContext"`

	ReadBy    []primitive.ObjectID `json:"readBy"`
	Edited    bool                 `json:"edited"`
	EditedAt  *time.Time           `json:"editedAt"`
	Deleted   bool                 `json:"deleted"`
	DeletedAt *time.Time           `json:"deletedAt"`

	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

func NewMessage(m *models.Message, sender *models.User) Message {
	readBy := m.ReadBy
	if readBy == nil {
		readBy = []primitive.ObjectID{}
	}
	return Message{
		ID: m.ID, ChatID: m.ChatID, Sender: NewSender(sender), Type: m.Type,
		Content: m.Content, MediaURL: m.MediaURL, MediaType: m.MediaType,
		ScreenshotData: m.ScreenshotData, ErrorContext: m.ErrorContext,
		ReadBy: readBy, Edited: m.Edited, EditedAt: m.EditedAt,
		Deleted: m.Deleted, DeletedAt: m.DeletedAt,
		CreatedAt: m.CreatedAt, UpdatedAt: m.UpdatedAt,
	}
}

// NewMessages joins a page of messages against a sender lookup built once by
// the caller, so rendering a 50-message page costs one extra query, not 50.
func NewMessages(list []models.Message, senders map[primitive.ObjectID]*models.User) []Message {
	out := make([]Message, 0, len(list))
	for i := range list {
		out = append(out, NewMessage(&list[i], senders[list[i].Sender]))
	}
	return out
}

// Chat is one conversation as a list row. UnreadCount is flattened from the
// per-user map to the single number this viewer cares about; OtherUsers is
// everyone else in the room.
type Chat struct {
	ID            primitive.ObjectID   `json:"_id"`
	Participants  []primitive.ObjectID `json:"participants"`
	LastMessage   *Message             `json:"lastMessage"`
	LastMessageAt time.Time            `json:"lastMessageAt"`
	UnreadCount   int                  `json:"unreadCount"`
	Status        string               `json:"status"`
	OtherUsers    []Sender             `json:"otherUsers"`
	// User is the customer side of a support conversation, which is the one
	// participant the admin inbox displays.
	User *Sender `json:"user,omitempty"`

	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

func newChatBase(c *models.Chat, last *Message) Chat {
	participants := c.Participants
	if participants == nil {
		participants = []primitive.ObjectID{}
	}
	return Chat{
		ID: c.ID, Participants: participants, LastMessage: last,
		LastMessageAt: c.LastMessageAt, Status: c.Status,
		OtherUsers: []Sender{},
		CreatedAt:  c.CreatedAt, UpdatedAt: c.UpdatedAt,
	}
}

// NewUserChat renders a conversation from one participant's perspective.
func NewUserChat(c *models.Chat, viewer primitive.ObjectID, others []models.User, last *Message) Chat {
	v := newChatBase(c, last)
	v.UnreadCount = c.UnreadCount[viewer.Hex()]
	for i := range others {
		v.OtherUsers = append(v.OtherUsers, NewSender(&others[i]))
	}
	return v
}

// NewAdminChat renders a conversation for the support inbox: the unread badge
// is the whole room's backlog, and `user` names the customer.
func NewAdminChat(c *models.Chat, customer *models.User, last *Message) Chat {
	v := newChatBase(c, last)
	v.UnreadCount = c.TotalUnread()
	if customer != nil {
		s := NewSender(customer)
		v.User = &s
		v.OtherUsers = append(v.OtherUsers, s)
	}
	return v
}
