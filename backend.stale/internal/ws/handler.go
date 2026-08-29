package ws

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"time"

	"github.com/coder/websocket"

	"github.com/bhada/dubstudio/backend/internal/platform/auth"
)

const (
	pingInterval = 30 * time.Second
	// Read budget per message. Chat can carry a base64 screenshot, so this is
	// generous, but not unbounded.
	maxMessageBytes = 1 << 20
)

// ChatMembership reports whether a user may subscribe to a chat's events.
//
// This exists because the socket.io implementation had no such check: its
// join-chat handler joined any room it was given, so any authenticated user
// could subscribe to any conversation and receive its messages live — while
// the REST endpoints for the same data correctly returned 403.
type ChatMembership func(ctx context.Context, chatID, userID string) (bool, error)

type Handler struct {
	hub       *Hub
	jwtSecret string
	canJoin   ChatMembership
	origins   []string
}

func NewHandler(hub *Hub, jwtSecret string, clientURL string, canJoin ChatMembership) *Handler {
	return &Handler{
		hub:       hub,
		jwtSecret: jwtSecret,
		canJoin:   canJoin,
		origins:   []string{clientURL},
	}
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Browsers cannot set an Authorization header on a WebSocket handshake,
	// so the token arrives as a query parameter. auth.Extract already accepts
	// both forms.
	raw := auth.Extract(r)
	if raw == "" {
		http.Error(w, "authentication required", http.StatusUnauthorized)
		return
	}
	userID, err := auth.Verify(h.jwtSecret, raw)
	if err != nil {
		http.Error(w, "invalid or expired token", http.StatusUnauthorized)
		return
	}

	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		// Without this the connection is open to any origin, since the
		// handshake is not subject to CORS.
		OriginPatterns: h.origins,
	})
	if err != nil {
		log.Printf("ws: handshake failed: %v", err)
		return
	}
	conn.SetReadLimit(maxMessageBytes)

	client := &Client{
		hub:    h.hub,
		userID: userID,
		send:   make(chan []byte, sendBuffer),
		rooms:  make(map[string]bool),
	}
	h.hub.add(client)

	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()

	go h.writePump(ctx, conn, client)
	h.readPump(ctx, conn, client)

	h.hub.remove(client)
	conn.Close(websocket.StatusNormalClosure, "")
}

// writePump owns the connection's write side. All writes go through this one
// goroutine — concurrent writes to a websocket.Conn are not safe.
func (h *Handler) writePump(ctx context.Context, conn *websocket.Conn, c *Client) {
	ticker := time.NewTicker(pingInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return

		case payload, ok := <-c.send:
			if !ok {
				return
			}
			writeCtx, cancel := context.WithTimeout(ctx, writeDeadline)
			err := conn.Write(writeCtx, websocket.MessageText, payload)
			cancel()
			if err != nil {
				return
			}

		case <-ticker.C:
			// Detects connections dropped without a close frame — phone
			// asleep, laptop lid shut, NAT idle timeout.
			pingCtx, cancel := context.WithTimeout(ctx, writeDeadline)
			err := conn.Ping(pingCtx)
			cancel()
			if err != nil {
				return
			}
		}
	}
}

func (h *Handler) readPump(ctx context.Context, conn *websocket.Conn, c *Client) {
	for {
		_, data, err := conn.Read(ctx)
		if err != nil {
			status := websocket.CloseStatus(err)
			if status != websocket.StatusNormalClosure &&
				status != websocket.StatusGoingAway &&
				!errors.Is(err, context.Canceled) {
				log.Printf("ws: read from user %s ended: %v", c.userID, err)
			}
			return
		}

		var env Envelope
		if err := json.Unmarshal(data, &env); err != nil {
			continue // ignore malformed frames rather than dropping the client
		}
		h.dispatch(ctx, c, env)
	}
}

func (h *Handler) dispatch(ctx context.Context, c *Client, env Envelope) {
	switch env.Event {
	case "join-chat":
		chatID := decodeChatID(env.Data)
		if chatID == "" {
			return
		}
		// The check the socket.io version was missing.
		ok, err := h.canJoin(ctx, chatID, c.userID)
		if err != nil {
			log.Printf("ws: membership check failed for chat %s: %v", chatID, err)
			return
		}
		if !ok {
			log.Printf("ws: user %s denied join of chat %s", c.userID, chatID)
			h.send(c, "join-denied", map[string]string{"chatId": chatID})
			return
		}
		h.hub.Join(c, ChatRoom(chatID))
		h.send(c, "joined", map[string]string{"chatId": chatID})

	case "leave-chat":
		if chatID := decodeChatID(env.Data); chatID != "" {
			h.hub.Leave(c, ChatRoom(chatID))
		}

	case "typing", "stop-typing":
		chatID := decodeChatID(env.Data)
		if chatID == "" {
			return
		}
		// Only relay for rooms the client actually belongs to, so typing
		// events can't be used to probe or spam other conversations.
		if !c.rooms[ChatRoom(chatID)] {
			return
		}
		out := "user-typing"
		if env.Event == "stop-typing" {
			out = "user-stop-typing"
		}
		h.hub.ToRoom(ChatRoom(chatID), out, map[string]string{
			"userId": c.userID,
			"chatId": chatID,
		}, c)

	case "ping":
		h.send(c, "pong", nil)
	}
}

func (h *Handler) send(c *Client, event string, data any) {
	payload, err := encode(event, data)
	if err != nil {
		return
	}
	c.enqueue(payload)
}

// decodeChatID accepts both a bare string and an object, because the old
// socket.io callers were inconsistent: join-chat sent the id directly while
// typing sent {chatId}.
func decodeChatID(raw json.RawMessage) string {
	if len(raw) == 0 {
		return ""
	}
	var s string
	if err := json.Unmarshal(raw, &s); err == nil {
		return s
	}
	var obj struct {
		ChatID string `json:"chatId"`
	}
	if err := json.Unmarshal(raw, &obj); err == nil {
		return obj.ChatID
	}
	return ""
}
