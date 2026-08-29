package ws

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"

	"github.com/bhada/dubstudio/backend/internal/platform/auth"
)

const testSecret = "test-secret-for-ws"

// allowChats builds a membership function that permits only the listed chats.
func allowChats(ids ...string) ChatMembership {
	allowed := map[string]bool{}
	for _, id := range ids {
		allowed[id] = true
	}
	return func(_ context.Context, chatID, _ string) (bool, error) {
		return allowed[chatID], nil
	}
}

func newServer(t *testing.T, membership ChatMembership) (*httptest.Server, *Hub) {
	t.Helper()
	hub := NewHub()
	h := NewHandler(hub, testSecret, "http://example.test", membership)
	srv := httptest.NewServer(h)
	t.Cleanup(srv.Close)
	return srv, hub
}

func dial(t *testing.T, srv *httptest.Server, userID string) *websocket.Conn {
	t.Helper()
	token, err := auth.Issue(testSecret, userID)
	if err != nil {
		t.Fatalf("Issue: %v", err)
	}
	url := "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws?token=" + token

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	conn, _, err := websocket.Dial(ctx, url, nil)
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	t.Cleanup(func() { conn.Close(websocket.StatusNormalClosure, "") })
	return conn
}

func send(t *testing.T, conn *websocket.Conn, event string, data any) {
	t.Helper()
	raw, _ := json.Marshal(data)
	frame, _ := json.Marshal(Envelope{Event: event, Data: raw})
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := conn.Write(ctx, websocket.MessageText, frame); err != nil {
		t.Fatalf("write %s: %v", event, err)
	}
}

func recv(t *testing.T, conn *websocket.Conn) Envelope {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	_, data, err := conn.Read(ctx)
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	var e Envelope
	if err := json.Unmarshal(data, &e); err != nil {
		t.Fatalf("unmarshal %s: %v", data, err)
	}
	return e
}

func TestRejectsMissingToken(t *testing.T) {
	srv, _ := newServer(t, allowChats())
	resp, err := http.Get(srv.URL + "/ws")
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", resp.StatusCode)
	}
}

func TestRejectsForgedToken(t *testing.T) {
	srv, _ := newServer(t, allowChats())
	forged, _ := auth.Issue("a-completely-different-secret", "652f1a9c4b7d6f3a0e5c1b8d")

	resp, err := http.Get(srv.URL + "/ws?token=" + forged)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", resp.StatusCode)
	}
}

// The vulnerability the socket.io version shipped: join any chat by id,
// without being a participant.
func TestJoinDeniedForNonParticipant(t *testing.T) {
	srv, hub := newServer(t, allowChats("chat-i-belong-to"))
	conn := dial(t, srv, "652f1a9c4b7d6f3a0e5c1b8d")

	send(t, conn, "join-chat", "someone-elses-chat")

	got := recv(t, conn)
	if got.Event != "join-denied" {
		t.Fatalf("event = %q, want join-denied", got.Event)
	}

	// And crucially: the client must not be receiving that room's traffic.
	hub.ToRoom(ChatRoom("someone-elses-chat"), "new-message",
		map[string]string{"text": "private"}, nil)

	ctx, cancel := context.WithTimeout(context.Background(), 400*time.Millisecond)
	defer cancel()
	if _, data, err := conn.Read(ctx); err == nil {
		t.Fatalf("non-participant received room traffic: %s", data)
	}
}

func TestJoinAllowedForParticipant(t *testing.T) {
	srv, hub := newServer(t, allowChats("my-chat"))
	conn := dial(t, srv, "652f1a9c4b7d6f3a0e5c1b8d")

	send(t, conn, "join-chat", "my-chat")
	if got := recv(t, conn); got.Event != "joined" {
		t.Fatalf("event = %q, want joined", got.Event)
	}

	hub.ToRoom(ChatRoom("my-chat"), "new-message", map[string]string{"text": "hello"}, nil)

	got := recv(t, conn)
	if got.Event != "new-message" {
		t.Fatalf("event = %q, want new-message", got.Event)
	}
	var payload struct {
		Text string `json:"text"`
	}
	json.Unmarshal(got.Data, &payload)
	if payload.Text != "hello" {
		t.Fatalf("text = %q, want hello", payload.Text)
	}
}

// Typing must not be relayable into a room the client never joined.
func TestTypingIgnoredForUnjoinedRoom(t *testing.T) {
	srv, hub := newServer(t, allowChats("my-chat"))
	attacker := dial(t, srv, "652f1a9c4b7d6f3a0e5c1b8d")

	// A victim genuinely in the room.
	victim := &Client{
		hub: hub, userID: "victim",
		send: make(chan []byte, sendBuffer), rooms: map[string]bool{},
	}
	hub.add(victim)
	hub.Join(victim, ChatRoom("private-chat"))

	send(t, attacker, "typing", map[string]string{"chatId": "private-chat"})
	time.Sleep(200 * time.Millisecond)

	if got := drain(victim); len(got) != 0 {
		t.Fatalf("typing leaked into a room the sender never joined: %+v", got)
	}
}

func TestUserRoomDeliversNotifications(t *testing.T) {
	const userID = "652f1a9c4b7d6f3a0e5c1b8d"
	srv, hub := newServer(t, allowChats())
	conn := dial(t, srv, userID)

	// Give the handshake a moment to register the client in its user room.
	deadline := time.Now().Add(2 * time.Second)
	for !hub.Online(userID) && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	if !hub.Online(userID) {
		t.Fatal("client never registered in its user room")
	}

	hub.ToUser(userID, "new-notification", map[string]string{"title": "Job done"})

	if got := recv(t, conn); got.Event != "new-notification" {
		t.Fatalf("event = %q, want new-notification", got.Event)
	}
}
