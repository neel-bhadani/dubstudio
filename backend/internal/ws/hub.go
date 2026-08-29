// Package ws provides the real-time layer, replacing socket.io.
//
// socket.io is not plain WebSockets — it layers Engine.IO framing, its own
// handshake and polling fallback on top. No maintained Go server speaks that
// protocol, so this is a plain WebSocket carrying a small JSON envelope. The
// browser side keeps an .on/.off/.emit shim so callers don't notice.
package ws

import (
	"context"
	"encoding/json"
	"log"
	"sync"
	"time"
)

// Envelope is the wire format in both directions:
//
//	{"event": "new-message", "data": {…}}
type Envelope struct {
	Event string          `json:"event"`
	Data  json.RawMessage `json:"data,omitempty"`
}

// sendBuffer is how many messages may queue for one client before we consider
// it too slow. A stalled reader must never block the hub or other clients, so
// past this point the connection is dropped rather than backing up.
const sendBuffer = 32

type Client struct {
	hub    *Hub
	userID string
	send   chan []byte
	rooms  map[string]bool
	mu     sync.Mutex
	closed bool
}

func (c *Client) UserID() string { return c.userID }

// enqueue delivers to the client, or reports that it is too far behind.
func (c *Client) enqueue(payload []byte) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.closed {
		return false
	}
	select {
	case c.send <- payload:
		return true
	default:
		return false
	}
}

func (c *Client) close() {
	c.mu.Lock()
	defer c.mu.Unlock()
	if !c.closed {
		c.closed = true
		close(c.send)
	}
}

type Hub struct {
	mu      sync.RWMutex
	clients map[*Client]bool
	rooms   map[string]map[*Client]bool
}

func NewHub() *Hub {
	return &Hub{
		clients: make(map[*Client]bool),
		rooms:   make(map[string]map[*Client]bool),
	}
}

func (h *Hub) add(c *Client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.clients[c] = true
	// Every connection subscribes to its own user room, which is how
	// notifications and job progress reach it.
	h.joinLocked(c, UserRoom(c.userID))
}

func (h *Hub) remove(c *Client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if !h.clients[c] {
		return
	}
	delete(h.clients, c)
	for room := range c.rooms {
		h.leaveLocked(c, room)
	}
	c.close()
}

func (h *Hub) joinLocked(c *Client, room string) {
	if h.rooms[room] == nil {
		h.rooms[room] = make(map[*Client]bool)
	}
	h.rooms[room][c] = true
	c.rooms[room] = true
}

func (h *Hub) leaveLocked(c *Client, room string) {
	if members, ok := h.rooms[room]; ok {
		delete(members, c)
		// Drop empty rooms so a long-running server doesn't accumulate a map
		// entry for every chat ever opened.
		if len(members) == 0 {
			delete(h.rooms, room)
		}
	}
	delete(c.rooms, room)
}

func (h *Hub) Join(c *Client, room string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.joinLocked(c, room)
}

func (h *Hub) Leave(c *Client, room string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.leaveLocked(c, room)
}

// Room name helpers. Keeping these in one place means a typo can't silently
// create a room nobody else publishes to.
func UserRoom(userID string) string { return "user:" + userID }
func ChatRoom(chatID string) string { return "chat:" + chatID }

// ToRoom publishes to every member of a room, optionally skipping the sender.
// Typing indicators use the skip so you don't see your own.
func (h *Hub) ToRoom(room, event string, data any, except *Client) {
	payload, err := encode(event, data)
	if err != nil {
		log.Printf("ws: cannot encode %q: %v", event, err)
		return
	}

	h.mu.RLock()
	members := make([]*Client, 0, len(h.rooms[room]))
	for c := range h.rooms[room] {
		if c != except {
			members = append(members, c)
		}
	}
	h.mu.RUnlock()

	var slow []*Client
	for _, c := range members {
		if !c.enqueue(payload) {
			slow = append(slow, c)
		}
	}
	// Disconnect clients that couldn't keep up. Done outside the read lock
	// because remove takes the write lock.
	for _, c := range slow {
		log.Printf("ws: dropping slow client (user %s)", c.userID)
		h.remove(c)
	}
}

// ToUser publishes to every connection a user has open — they may have the
// app in several tabs.
func (h *Hub) ToUser(userID, event string, data any) {
	h.ToRoom(UserRoom(userID), event, data, nil)
}

// Online reports whether a user has at least one live connection, so callers
// can skip work for people who aren't watching.
func (h *Hub) Online(userID string) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.rooms[UserRoom(userID)]) > 0
}

// Stats backs the health endpoint.
func (h *Hub) Stats() (clients, rooms int) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.clients), len(h.rooms)
}

// Shutdown closes every connection, so an in-flight deploy doesn't leave
// browsers waiting on a socket that will never speak again.
func (h *Hub) Shutdown(_ context.Context) {
	h.mu.Lock()
	all := make([]*Client, 0, len(h.clients))
	for c := range h.clients {
		all = append(all, c)
	}
	h.mu.Unlock()

	for _, c := range all {
		h.remove(c)
	}
}

func encode(event string, data any) ([]byte, error) {
	raw, err := json.Marshal(data)
	if err != nil {
		return nil, err
	}
	return json.Marshal(Envelope{Event: event, Data: raw})
}

// writeDeadline bounds a single write so one wedged socket can't hold a
// goroutine forever.
const writeDeadline = 10 * time.Second

// NotifyUser and NotifyChat are the outbound surface services use. They exist
// so nothing outside this package has to know that a "room" is a string with a
// prefix, and so a service can be handed a small interface instead of the Hub.
func (h *Hub) NotifyUser(userID, event string, data any) {
	h.ToUser(userID, event, data)
}

func (h *Hub) NotifyChat(chatID, event string, data any) {
	h.ToRoom(ChatRoom(chatID), event, data, nil)
}
