package repositories

import (
	"context"
	"fmt"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo/options"

	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/platform/database"
)

// ── Notifications ───────────────────────────────────────────────────────

type NotificationRepository struct{ db *database.Mongo }

func (r *NotificationRepository) Create(ctx context.Context, n *models.Notification) error {
	now := time.Now().UTC()
	n.CreatedAt, n.UpdatedAt = now, now
	if n.ID.IsZero() {
		n.ID = primitive.NewObjectID()
	}
	_, err := r.db.Notifications().InsertOne(ctx, n)
	return translate("insert notification", err)
}

// ListUnread is what the bell menu shows. Read notifications are kept for
// history but never listed, matching the Node behaviour the UI was built on.
func (r *NotificationRepository) ListUnread(ctx context.Context, userID primitive.ObjectID, page Page) ([]models.Notification, int64, error) {
	filter := bson.M{"userId": userID, "read": false}

	total, err := r.db.Notifications().CountDocuments(ctx, filter)
	if err != nil {
		return nil, 0, translate("count notifications", err)
	}
	cur, err := r.db.Notifications().Find(ctx, filter, options.Find().
		SetSort(newestFirst).
		SetSkip(page.skip()).SetLimit(page.limit()))
	if err != nil {
		return nil, 0, translate("list notifications", err)
	}
	list, err := decodeAll[models.Notification](ctx, cur, "list notifications")
	return list, total, err
}

func (r *NotificationRepository) UnreadCount(ctx context.Context, userID primitive.ObjectID) (int64, error) {
	n, err := r.db.Notifications().CountDocuments(ctx, bson.M{"userId": userID, "read": false})
	return n, translate("count unread notifications", err)
}

// MarkRead is scoped by user so one account cannot dismiss another's alerts.
func (r *NotificationRepository) MarkRead(ctx context.Context, id, userID primitive.ObjectID) (*models.Notification, error) {
	now := time.Now().UTC()
	var n models.Notification
	err := r.db.Notifications().FindOneAndUpdate(ctx,
		bson.M{"_id": id, "userId": userID},
		bson.M{"$set": bson.M{"read": true, "readAt": now, "updatedAt": now}},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&n)
	if err != nil {
		return nil, translate("mark notification read", err)
	}
	return &n, nil
}

func (r *NotificationRepository) MarkAllRead(ctx context.Context, userID primitive.ObjectID) error {
	now := time.Now().UTC()
	_, err := r.db.Notifications().UpdateMany(ctx,
		bson.M{"userId": userID, "read": false},
		bson.M{"$set": bson.M{"read": true, "readAt": now, "updatedAt": now}})
	return translate("mark all notifications read", err)
}

func (r *NotificationRepository) DeleteForUser(ctx context.Context, userID primitive.ObjectID) error {
	_, err := r.db.Notifications().DeleteMany(ctx, bson.M{"userId": userID})
	return translate("delete notifications", err)
}

// ── Chats ───────────────────────────────────────────────────────────────

type ChatRepository struct{ db *database.Mongo }

func (r *ChatRepository) Create(ctx context.Context, c *models.Chat) error {
	now := time.Now().UTC()
	c.CreatedAt, c.UpdatedAt = now, now
	if c.LastMessageAt.IsZero() {
		c.LastMessageAt = now
	}
	if c.UnreadCount == nil {
		c.UnreadCount = map[string]int{}
	}
	if c.Status == "" {
		c.Status = models.ChatOpen
	}
	if c.ID.IsZero() {
		c.ID = primitive.NewObjectID()
	}
	_, err := r.db.Chats().InsertOne(ctx, c)
	return translate("insert chat", err)
}

func (r *ChatRepository) ByID(ctx context.Context, id primitive.ObjectID) (*models.Chat, error) {
	var c models.Chat
	if err := r.db.Chats().FindOne(ctx, bson.M{"_id": id}).Decode(&c); err != nil {
		return nil, translate("find chat", err)
	}
	return &c, nil
}

// OpenForUser finds the user's live support conversation, if one exists.
func (r *ChatRepository) OpenForUser(ctx context.Context, userID primitive.ObjectID) (*models.Chat, error) {
	var c models.Chat
	err := r.db.Chats().FindOne(ctx, bson.M{
		"participants": userID,
		"status":       models.ChatOpen,
	}).Decode(&c)
	if err != nil {
		return nil, translate("find open chat", err)
	}
	return &c, nil
}

func (r *ChatRepository) ListForUser(ctx context.Context, userID primitive.ObjectID) ([]models.Chat, error) {
	return r.list(ctx, bson.M{"participants": userID})
}

func (r *ChatRepository) ListOpen(ctx context.Context) ([]models.Chat, error) {
	return r.list(ctx, bson.M{"status": models.ChatOpen})
}

// IsParticipant is the membership check the WebSocket join uses, expressed as
// a query so it costs one count rather than loading the chat.
func (r *ChatRepository) IsParticipant(ctx context.Context, chatID, userID primitive.ObjectID) (bool, error) {
	n, err := r.db.Chats().CountDocuments(ctx, bson.M{"_id": chatID, "participants": userID})
	if err != nil {
		return false, translate("check chat membership", err)
	}
	return n > 0, nil
}

// RecordMessage points the chat at its newest message and bumps the unread
// counter for everyone but the sender — in one update, so a concurrent send
// cannot lose a count by writing back a stale map.
func (r *ChatRepository) RecordMessage(ctx context.Context, chatID, messageID primitive.ObjectID, recipients []primitive.ObjectID, at time.Time) error {
	inc := bson.M{}
	for _, uid := range recipients {
		inc[fmt.Sprintf("unreadCount.%s", uid.Hex())] = 1
	}

	update := bson.M{"$set": bson.M{
		"lastMessage":   messageID,
		"lastMessageAt": at,
		"updatedAt":     at,
	}}
	if len(inc) > 0 {
		update["$inc"] = inc
	}

	_, err := r.db.Chats().UpdateByID(ctx, chatID, update)
	return translate("record chat message", err)
}

func (r *ChatRepository) ClearUnread(ctx context.Context, chatID, userID primitive.ObjectID) error {
	_, err := r.db.Chats().UpdateByID(ctx, chatID, bson.M{"$set": bson.M{
		fmt.Sprintf("unreadCount.%s", userID.Hex()): 0,
		"updatedAt": time.Now().UTC(),
	}})
	return translate("clear chat unread", err)
}

func (r *ChatRepository) Close(ctx context.Context, chatID primitive.ObjectID) (*models.Chat, error) {
	var c models.Chat
	err := r.db.Chats().FindOneAndUpdate(ctx,
		bson.M{"_id": chatID},
		bson.M{"$set": bson.M{"status": models.ChatClosed, "updatedAt": time.Now().UTC()}},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&c)
	if err != nil {
		return nil, translate("close chat", err)
	}
	return &c, nil
}

func (r *ChatRepository) list(ctx context.Context, filter bson.M) ([]models.Chat, error) {
	cur, err := r.db.Chats().Find(ctx, filter,
		options.Find().SetSort(bson.D{{Key: "lastMessageAt", Value: -1}}))
	if err != nil {
		return nil, translate("list chats", err)
	}
	return decodeAll[models.Chat](ctx, cur, "list chats")
}

// ── Messages ────────────────────────────────────────────────────────────

type MessageRepository struct{ db *database.Mongo }

func (r *MessageRepository) Create(ctx context.Context, m *models.Message) error {
	now := time.Now().UTC()
	m.CreatedAt, m.UpdatedAt = now, now
	if m.Type == "" {
		m.Type = models.MessageText
	}
	if m.ReadBy == nil {
		m.ReadBy = []primitive.ObjectID{m.Sender}
	}
	if m.ID.IsZero() {
		m.ID = primitive.NewObjectID()
	}
	_, err := r.db.Messages().InsertOne(ctx, m)
	return translate("insert message", err)
}

func (r *MessageRepository) ByID(ctx context.Context, id primitive.ObjectID) (*models.Message, error) {
	var m models.Message
	if err := r.db.Messages().FindOne(ctx, bson.M{"_id": id}).Decode(&m); err != nil {
		return nil, translate("find message", err)
	}
	return &m, nil
}

func (r *MessageRepository) ByIDs(ctx context.Context, ids []primitive.ObjectID) ([]models.Message, error) {
	if len(ids) == 0 {
		return []models.Message{}, nil
	}
	cur, err := r.db.Messages().Find(ctx, bson.M{"_id": bson.M{"$in": ids}})
	if err != nil {
		return nil, translate("find messages", err)
	}
	return decodeAll[models.Message](ctx, cur, "find messages")
}

// ListForChat returns a page newest-first; the service reverses it so the UI
// renders oldest-first within the page, which is what the old populate+reverse
// pipeline produced.
func (r *MessageRepository) ListForChat(ctx context.Context, chatID primitive.ObjectID, page Page) ([]models.Message, int64, error) {
	filter := bson.M{"chatId": chatID}

	total, err := r.db.Messages().CountDocuments(ctx, filter)
	if err != nil {
		return nil, 0, translate("count messages", err)
	}
	cur, err := r.db.Messages().Find(ctx, filter, options.Find().
		SetSort(newestFirst).
		SetSkip(page.skip()).SetLimit(page.limit()))
	if err != nil {
		return nil, 0, translate("list messages", err)
	}
	list, err := decodeAll[models.Message](ctx, cur, "list messages")
	return list, total, err
}

func (r *MessageRepository) Edit(ctx context.Context, id primitive.ObjectID, content string) (*models.Message, error) {
	now := time.Now().UTC()
	var m models.Message
	err := r.db.Messages().FindOneAndUpdate(ctx,
		bson.M{"_id": id},
		bson.M{"$set": bson.M{"content": content, "edited": true, "editedAt": now, "updatedAt": now}},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&m)
	if err != nil {
		return nil, translate("edit message", err)
	}
	return &m, nil
}

// SoftDelete keeps the row so the thread doesn't renumber, but strips every
// payload field — a deleted screenshot must actually stop being retrievable.
func (r *MessageRepository) SoftDelete(ctx context.Context, id primitive.ObjectID) (*models.Message, error) {
	now := time.Now().UTC()
	var m models.Message
	err := r.db.Messages().FindOneAndUpdate(ctx,
		bson.M{"_id": id},
		bson.M{"$set": bson.M{
			"deleted": true, "deletedAt": now, "updatedAt": now,
			"content": "", "mediaUrl": nil, "mediaType": nil,
			"screenshotData": nil, "errorContext": nil,
		}},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&m)
	if err != nil {
		return nil, translate("delete message", err)
	}
	return &m, nil
}

func (r *MessageRepository) MarkReadBy(ctx context.Context, chatID, userID primitive.ObjectID) error {
	_, err := r.db.Messages().UpdateMany(ctx,
		bson.M{"chatId": chatID, "readBy": bson.M{"$ne": userID}},
		bson.M{"$addToSet": bson.M{"readBy": userID}, "$set": bson.M{"updatedAt": time.Now().UTC()}})
	return translate("mark messages read", err)
}
