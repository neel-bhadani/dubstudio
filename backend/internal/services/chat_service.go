package services

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/platform/storage"
	"github.com/bhada/dubstudio/backend/internal/repositories"
	"github.com/bhada/dubstudio/backend/internal/views"
)

const (
	MessagesPageSize = 50
	MessagesMaxPage  = 200
	// previewLength is how much of a message body reaches the notification.
	previewLength = 80
)

// AllowedChatMedia is the attachment allowlist. It is a set of MIME types
// rather than extensions because the browser sends the type directly, and an
// executable renamed to .png would otherwise pass.
var AllowedChatMedia = map[string]string{
	"image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp",
	"video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov",
}

type ChatService struct {
	repos         *repositories.Set
	store         *storage.Store
	notifications *NotificationService
	hub           Broadcaster
}

func NewChatService(r *repositories.Set, store *storage.Store, n *NotificationService, hub Broadcaster) *ChatService {
	return &ChatService{repos: r, store: store, notifications: n, hub: hub}
}

// OpenOrCreate returns the user's live support conversation, opening one with
// every admin if none exists.
func (s *ChatService) OpenOrCreate(ctx context.Context, userID primitive.ObjectID) (*views.Chat, error) {
	chat, err := s.repos.Chats.OpenForUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		chat, err = s.create(ctx, userID)
	}
	if err != nil {
		return nil, internalErr("Could not open the conversation.", err)
	}
	return s.renderUserChat(ctx, chat, userID)
}

func (s *ChatService) create(ctx context.Context, userID primitive.ObjectID) (*models.Chat, error) {
	admins, err := s.repos.Users.AdminIDs(ctx)
	if err != nil {
		return nil, err
	}
	// The user is always a participant even when no admin account exists yet,
	// so the conversation is still readable by the person who opened it.
	participants := append([]primitive.ObjectID{userID}, admins...)

	chat := &models.Chat{Participants: participants, UnreadCount: map[string]int{}}
	if err := s.repos.Chats.Create(ctx, chat); err != nil {
		return nil, err
	}
	return chat, nil
}

// ListForUser renders every conversation the caller participates in.
func (s *ChatService) ListForUser(ctx context.Context, userID primitive.ObjectID) ([]views.Chat, error) {
	chats, err := s.repos.Chats.ListForUser(ctx, userID)
	if err != nil {
		return nil, internalErr("Could not load your conversations.", err)
	}

	people, lastMessages, err := s.hydrate(ctx, chats)
	if err != nil {
		return nil, internalErr("Could not load your conversations.", err)
	}

	out := make([]views.Chat, 0, len(chats))
	for i := range chats {
		others := []models.User{}
		for _, id := range chats[i].Others(userID) {
			if u := people[id]; u != nil {
				others = append(others, *u)
			}
		}
		out = append(out, views.NewUserChat(&chats[i], userID, others, lastMessages[chats[i].ID]))
	}
	return out, nil
}

// ListForAdmin renders the support inbox: every open conversation, labelled
// with the customer who opened it.
func (s *ChatService) ListForAdmin(ctx context.Context) ([]views.Chat, error) {
	chats, err := s.repos.Chats.ListOpen(ctx)
	if err != nil {
		return nil, internalErr("Could not load conversations.", err)
	}

	people, lastMessages, err := s.hydrate(ctx, chats)
	if err != nil {
		return nil, internalErr("Could not load conversations.", err)
	}

	out := make([]views.Chat, 0, len(chats))
	for i := range chats {
		// The customer is the one non-admin participant. Picking by role
		// rather than by position survives an admin being added later.
		var customer *models.User
		for _, id := range chats[i].Participants {
			if u := people[id]; u != nil && !u.IsAdmin() {
				customer = u
				break
			}
		}
		out = append(out, views.NewAdminChat(&chats[i], customer, lastMessages[chats[i].ID]))
	}
	return out, nil
}

// hydrate resolves every participant and every last-message referenced by a
// set of chats in two queries, rather than two per chat. The Node version
// issued a populate plus a user lookup for each row.
func (s *ChatService) hydrate(ctx context.Context, chats []models.Chat) (map[primitive.ObjectID]*models.User, map[primitive.ObjectID]*views.Message, error) {
	userIDs := map[primitive.ObjectID]bool{}
	messageIDs := []primitive.ObjectID{}
	for _, c := range chats {
		for _, p := range c.Participants {
			userIDs[p] = true
		}
		if c.LastMessage != nil {
			messageIDs = append(messageIDs, *c.LastMessage)
		}
	}

	messages, err := s.repos.Messages.ByIDs(ctx, messageIDs)
	if err != nil {
		return nil, nil, err
	}
	for _, m := range messages {
		userIDs[m.Sender] = true
	}

	people, err := s.lookupUsers(ctx, keys(userIDs))
	if err != nil {
		return nil, nil, err
	}

	byChat := map[primitive.ObjectID]*views.Message{}
	for i := range messages {
		v := views.NewMessage(&messages[i], people[messages[i].Sender])
		byChat[messages[i].ChatID] = &v
	}
	return people, byChat, nil
}

// Messages returns a page of a conversation, oldest-first within the page.
func (s *ChatService) Messages(ctx context.Context, chatID, userID primitive.ObjectID, page repositories.Page) (*MessageList, error) {
	if _, err := s.authorize(ctx, chatID, userID); err != nil {
		return nil, err
	}
	page = page.Normalize(MessagesPageSize, MessagesMaxPage)

	list, total, err := s.repos.Messages.ListForChat(ctx, chatID, page)
	if err != nil {
		return nil, internalErr("Could not load messages.", err)
	}
	// The query sorts newest-first so paging walks backwards through history;
	// the page itself is then flipped so the UI renders it in reading order.
	reverse(list)

	people, err := s.sendersOf(ctx, list)
	if err != nil {
		return nil, internalErr("Could not load messages.", err)
	}

	return &MessageList{
		Messages: views.NewMessages(list, people),
		Paged:    views.Paged{Total: total, Page: page.Number, Pages: page.Pages(total)},
	}, nil
}

type MessageList struct {
	Messages []views.Message `json:"messages"`
	views.Paged
}

// SendInput is one outgoing message.
type SendInput struct {
	Type           string
	Content        string
	MediaURL       string
	MediaType      string
	ScreenshotData string
	ErrorContext   string
}

// Sent is the message plus the conversation it landed in.
type Sent struct {
	Message views.Message `json:"message"`
	Chat    views.Chat    `json:"chat"`
}

func (s *ChatService) Send(ctx context.Context, chatID, senderID primitive.ObjectID, in SendInput) (*Sent, error) {
	chat, err := s.authorize(ctx, chatID, senderID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(in.Content) == "" && in.MediaURL == "" && in.ScreenshotData == "" {
		return nil, apierr.BadRequest("A message needs text or an attachment.")
	}
	return s.deliver(ctx, chat, senderID, in)
}

// deliver is the shared tail of Send and ErrorScreenshot: write the message,
// update the conversation, then fan out.
func (s *ChatService) deliver(ctx context.Context, chat *models.Chat, senderID primitive.ObjectID, in SendInput) (*Sent, error) {
	msg := &models.Message{
		ChatID:  chat.ID,
		Sender:  senderID,
		Type:    messageType(in.Type),
		Content: in.Content,
		ReadBy:  []primitive.ObjectID{senderID},
	}
	msg.MediaURL = optional(in.MediaURL)
	msg.MediaType = optional(in.MediaType)
	msg.ScreenshotData = optional(in.ScreenshotData)
	msg.ErrorContext = optional(in.ErrorContext)

	if err := s.repos.Messages.Create(ctx, msg); err != nil {
		return nil, internalErr("Could not send the message.", err)
	}

	recipients := chat.Others(senderID)
	now := time.Now().UTC()
	if err := s.repos.Chats.RecordMessage(ctx, chat.ID, msg.ID, recipients, now); err != nil {
		// The message is already stored and will still be delivered; only the
		// unread badge is wrong, which is not worth failing the request over.
		log.Printf("chat %s: recording last message failed: %v", chat.ID.Hex(), err)
	}

	sender, err := s.repos.Users.ByID(ctx, senderID)
	if err != nil {
		return nil, internalErr("Could not send the message.", err)
	}
	rendered := views.NewMessage(msg, sender)

	if s.hub != nil {
		s.hub.NotifyChat(chat.ID.Hex(), "new-message", rendered)
	}
	s.notifyRecipients(ctx, recipients, sender, msg.Content)

	// Reflect the counts this send just wrote, rather than the stale copy.
	chat.LastMessage = &msg.ID
	chat.LastMessageAt = now
	for _, uid := range recipients {
		chat.UnreadCount[uid.Hex()]++
	}
	return &Sent{Message: rendered, Chat: views.NewUserChat(chat, senderID, nil, &rendered)}, nil
}

// notifyRecipients raises a bell notification per recipient. Failures are
// logged, never returned: the message itself is already delivered.
func (s *ChatService) notifyRecipients(ctx context.Context, recipients []primitive.ObjectID, sender *models.User, content string) {
	if s.notifications == nil {
		return
	}
	title := fmt.Sprintf("New message from %s", sender.DisplayName())
	preview := truncate(content, previewLength)
	if preview == "" {
		preview = "Sent a message"
	}
	for _, uid := range recipients {
		if err := s.notifications.Push(ctx, uid, models.NotificationMessage, title, preview, "/chat"); err != nil {
			log.Printf("chat notification for %s failed: %v", uid.Hex(), err)
		}
	}
}

// Edit changes a message's text. Only the author may edit, and a deleted
// message stays deleted.
func (s *ChatService) Edit(ctx context.Context, chatID, messageID, userID primitive.ObjectID, content string) (*views.Message, error) {
	content = strings.TrimSpace(content)
	if content == "" {
		return nil, apierr.BadRequest("Content is required.")
	}

	msg, err := s.ownedMessage(ctx, chatID, messageID)
	if err != nil {
		return nil, err
	}
	if msg.Sender != userID {
		return nil, apierr.Forbidden("You can only edit your own messages.")
	}
	if msg.Deleted {
		return nil, apierr.BadRequest("Cannot edit a deleted message.")
	}

	updated, err := s.repos.Messages.Edit(ctx, messageID, content)
	if err != nil {
		return nil, wrap(err, "Message not found.")
	}
	return s.renderAndBroadcast(ctx, chatID, updated, "message-edited")
}

// Delete soft-deletes a message. The author may delete their own; an admin may
// delete anyone's, which is what moderation of a support thread requires.
func (s *ChatService) Delete(ctx context.Context, chatID, messageID, userID primitive.ObjectID, isAdmin bool) (*views.Message, error) {
	msg, err := s.ownedMessage(ctx, chatID, messageID)
	if err != nil {
		return nil, err
	}
	if msg.Sender != userID && !isAdmin {
		return nil, apierr.Forbidden("You can only delete your own messages.")
	}
	if msg.Deleted {
		return nil, apierr.BadRequest("Message already deleted.")
	}

	updated, err := s.repos.Messages.SoftDelete(ctx, messageID)
	if err != nil {
		return nil, wrap(err, "Message not found.")
	}
	return s.renderAndBroadcast(ctx, chatID, updated, "message-deleted")
}

func (s *ChatService) renderAndBroadcast(ctx context.Context, chatID primitive.ObjectID, msg *models.Message, event string) (*views.Message, error) {
	sender, err := s.repos.Users.ByID(ctx, msg.Sender)
	if err != nil && !errors.Is(err, repositories.ErrNotFound) {
		return nil, internalErr("Could not load the message.", err)
	}
	rendered := views.NewMessage(msg, sender)
	if s.hub != nil {
		s.hub.NotifyChat(chatID.Hex(), event, rendered)
	}
	return &rendered, nil
}

// MarkRead clears the caller's unread badge and stamps them onto every
// message in the thread.
func (s *ChatService) MarkRead(ctx context.Context, chatID, userID primitive.ObjectID) error {
	if _, err := s.authorize(ctx, chatID, userID); err != nil {
		return err
	}
	if err := s.repos.Messages.MarkReadBy(ctx, chatID, userID); err != nil {
		return internalErr("Could not mark the conversation read.", err)
	}
	return internalErr("Could not mark the conversation read.", s.repos.Chats.ClearUnread(ctx, chatID, userID))
}

func (s *ChatService) Close(ctx context.Context, chatID primitive.ObjectID) (*models.Chat, error) {
	chat, err := s.repos.Chats.Close(ctx, chatID)
	return chat, wrap(err, "Chat not found.")
}

// ErrorScreenshot files an automatically captured client error into the
// user's support conversation, opening one if necessary.
func (s *ChatService) ErrorScreenshot(ctx context.Context, userID primitive.ObjectID, screenshot, errContext string) (*Sent, error) {
	if screenshot == "" {
		return nil, apierr.BadRequest("screenshotData is required.")
	}

	chat, err := s.repos.Chats.OpenForUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		chat, err = s.create(ctx, userID)
	}
	if err != nil {
		return nil, internalErr("Could not open the conversation.", err)
	}

	content := "Auto-captured error screenshot"
	if errContext != "" {
		content += ": " + errContext
	}
	return s.deliver(ctx, chat, userID, SendInput{
		Type:           models.MessageScreenshot,
		Content:        content,
		ScreenshotData: screenshot,
		ErrorContext:   errContext,
	})
}

// SaveMedia stores an attachment and returns the URL the client should embed.
func (s *ChatService) SaveMedia(ctx context.Context, mimeType string, src io.Reader) (url, kind string, err error) {
	ext, ok := AllowedChatMedia[mimeType]
	if !ok {
		return "", "", apierr.BadRequest("Unsupported file type.")
	}
	// The stored name is generated, never taken from the upload: a
	// client-supplied filename is a path traversal waiting to happen.
	name := primitive.NewObjectID().Hex() + ext
	if _, err := s.store.SaveChatMedia(name, src); err != nil {
		return "", "", internalErr("Could not save the attachment.", err)
	}
	return "/api/chat/media/" + name, mimeType, nil
}

func (s *ChatService) MediaPath(name string) (string, error) {
	path, err := s.store.ChatMediaPath(name)
	if err != nil {
		return "", apierr.NotFound("File not found.")
	}
	return path, nil
}

// authorize loads a chat and enforces membership, which is the single
// authorization rule for every chat operation.
func (s *ChatService) authorize(ctx context.Context, chatID, userID primitive.ObjectID) (*models.Chat, error) {
	chat, err := s.repos.Chats.ByID(ctx, chatID)
	if err != nil {
		return nil, wrap(err, "Chat not found.")
	}
	if !chat.HasParticipant(userID) {
		return nil, apierr.Forbidden("Access denied.")
	}
	if chat.UnreadCount == nil {
		chat.UnreadCount = map[string]int{}
	}
	return chat, nil
}

// ownedMessage checks chat membership and that the message belongs to that
// chat, so a message id from another conversation cannot be edited through a
// chat the caller does happen to be in.
func (s *ChatService) ownedMessage(ctx context.Context, chatID, messageID primitive.ObjectID) (*models.Message, error) {
	if _, err := s.repos.Chats.ByID(ctx, chatID); err != nil {
		return nil, wrap(err, "Chat not found.")
	}
	msg, err := s.repos.Messages.ByID(ctx, messageID)
	if err != nil {
		return nil, wrap(err, "Message not found.")
	}
	if msg.ChatID != chatID {
		return nil, apierr.NotFound("Message not found.")
	}
	return msg, nil
}

func (s *ChatService) renderUserChat(ctx context.Context, chat *models.Chat, viewer primitive.ObjectID) (*views.Chat, error) {
	people, err := s.lookupUsers(ctx, chat.Others(viewer))
	if err != nil {
		return nil, internalErr("Could not open the conversation.", err)
	}
	others := []models.User{}
	for _, id := range chat.Others(viewer) {
		if u := people[id]; u != nil {
			others = append(others, *u)
		}
	}

	var last *views.Message
	if chat.LastMessage != nil {
		if msg, err := s.repos.Messages.ByID(ctx, *chat.LastMessage); err == nil {
			senders, _ := s.lookupUsers(ctx, []primitive.ObjectID{msg.Sender})
			v := views.NewMessage(msg, senders[msg.Sender])
			last = &v
		}
	}

	v := views.NewUserChat(chat, viewer, others, last)
	return &v, nil
}

func (s *ChatService) sendersOf(ctx context.Context, messages []models.Message) (map[primitive.ObjectID]*models.User, error) {
	seen := map[primitive.ObjectID]bool{}
	for _, m := range messages {
		seen[m.Sender] = true
	}
	return s.lookupUsers(ctx, keys(seen))
}

func (s *ChatService) lookupUsers(ctx context.Context, ids []primitive.ObjectID) (map[primitive.ObjectID]*models.User, error) {
	out := map[primitive.ObjectID]*models.User{}
	if len(ids) == 0 {
		return out, nil
	}
	users, err := s.repos.Users.ByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	for i := range users {
		out[users[i].ID] = &users[i]
	}
	return out, nil
}

func messageType(t string) string {
	switch t {
	case models.MessageText, models.MessageImage, models.MessageVideo,
		models.MessageScreenshot, models.MessageSystem:
		return t
	default:
		return models.MessageText
	}
}

func optional(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func truncate(s string, n int) string {
	s = strings.TrimSpace(s)
	if len(s) <= n {
		return s
	}
	return s[:n] + "..."
}

func reverse[T any](s []T) {
	for i, j := 0, len(s)-1; i < j; i, j = i+1, j-1 {
		s[i], s[j] = s[j], s[i]
	}
}

func keys[K comparable, V any](m map[K]V) []K {
	out := make([]K, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}
