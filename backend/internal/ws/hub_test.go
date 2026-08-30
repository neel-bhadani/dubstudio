package ws

import (
	"encoding/json"
	"fmt"
	"sync"
	"testing"
)

func newTestClient(h *Hub, userID string) *Client {
	c := &Client{
		hub:    h,
		userID: userID,
		send:   make(chan []byte, sendBuffer),
		rooms:  make(map[string]bool),
	}
	h.add(c)
	return c
}

// drain reads everything currently queued for a client.
func drain(c *Client) []Envelope {
	var out []Envelope
	for {
		select {
		case raw, ok := <-c.send:
			if !ok {
				return out
			}
			var e Envelope
			if err := json.Unmarshal(raw, &e); err == nil {
				out = append(out, e)
			}
		default:
			return out
		}
	}
}

func TestJoinedClientReceivesRoomMessages(t *testing.T) {
	h := NewHub()
	member := newTestClient(h, "user-a")
	outsider := newTestClient(h, "user-b")

	h.Join(member, ChatRoom("chat-1"))
	h.ToRoom(ChatRoom("chat-1"), "new-message", map[string]string{"text": "hi"}, nil)

	if got := drain(member); len(got) != 1 || got[0].Event != "new-message" {
		t.Fatalf("member got %+v, want one new-message", got)
	}
	// The outsider is connected but not in the room. It must see nothing —
	// this is the isolation the socket.io version failed to enforce at join.
	if got := drain(outsider); len(got) != 0 {
		t.Fatalf("outsider received %+v, want nothing", got)
	}
}

func TestSenderIsExcluded(t *testing.T) {
	h := NewHub()
	sender := newTestClient(h, "user-a")
	other := newTestClient(h, "user-b")
	h.Join(sender, ChatRoom("chat-1"))
	h.Join(other, ChatRoom("chat-1"))

	h.ToRoom(ChatRoom("chat-1"), "user-typing", map[string]string{"userId": "user-a"}, sender)

	if got := drain(sender); len(got) != 0 {
		t.Fatalf("sender saw its own typing event: %+v", got)
	}
	if got := drain(other); len(got) != 1 {
		t.Fatalf("other got %d events, want 1", len(got))
	}
}

// A user with the app open in several tabs must get the notification in all
// of them.
func TestToUserReachesEveryConnection(t *testing.T) {
	h := NewHub()
	tab1 := newTestClient(h, "user-a")
	tab2 := newTestClient(h, "user-a")
	elsewhere := newTestClient(h, "user-b")

	h.ToUser("user-a", "new-notification", map[string]string{"title": "Job done"})

	for i, c := range []*Client{tab1, tab2} {
		if got := drain(c); len(got) != 1 || got[0].Event != "new-notification" {
			t.Fatalf("tab %d got %+v, want one new-notification", i+1, got)
		}
	}
	if got := drain(elsewhere); len(got) != 0 {
		t.Fatalf("wrong user received %+v", got)
	}
}

func TestLeaveStopsDelivery(t *testing.T) {
	h := NewHub()
	c := newTestClient(h, "user-a")
	h.Join(c, ChatRoom("chat-1"))
	h.Leave(c, ChatRoom("chat-1"))

	h.ToRoom(ChatRoom("chat-1"), "new-message", map[string]string{"text": "hi"}, nil)
	if got := drain(c); len(got) != 0 {
		t.Fatalf("client still received %+v after leaving", got)
	}
}

// A client that stops reading must be disconnected rather than allowed to
// back up — otherwise one wedged browser degrades delivery for everyone.
func TestSlowClientIsDropped(t *testing.T) {
	h := NewHub()
	slow := newTestClient(h, "slow")
	healthy := newTestClient(h, "healthy")
	h.Join(slow, ChatRoom("chat-1"))
	h.Join(healthy, ChatRoom("chat-1"))

	// Fill the slow client's buffer without reading from it.
	for i := 0; i < sendBuffer+5; i++ {
		h.ToRoom(ChatRoom("chat-1"), "new-message", map[string]int{"n": i}, nil)
		// Keep the healthy client drained so only `slow` falls behind.
		drain(healthy)
	}

	clients, _ := h.Stats()
	if clients != 1 {
		t.Fatalf("hub has %d clients, want 1 (the slow one should be gone)", clients)
	}
	if h.Online("slow") {
		t.Fatal("slow client is still registered")
	}
	if !h.Online("healthy") {
		t.Fatal("healthy client was dropped too")
	}
}

func TestRemoveCleansUpRooms(t *testing.T) {
	h := NewHub()
	c := newTestClient(h, "user-a")
	h.Join(c, ChatRoom("chat-1"))
	h.Join(c, ChatRoom("chat-2"))

	h.remove(c)

	// Empty rooms must not linger, or a long-running server accumulates an
	// entry for every chat ever opened.
	if _, rooms := h.Stats(); rooms != 0 {
		t.Fatalf("%d rooms remain after the last member left, want 0", rooms)
	}
}

func TestRemoveIsIdempotent(t *testing.T) {
	h := NewHub()
	c := newTestClient(h, "user-a")
	h.remove(c)
	// A double removal happens naturally: the read pump exits and the
	// deferred cleanup both call it. Closing a closed channel would panic.
	h.remove(c)
}

func TestDecodeChatID(t *testing.T) {
	cases := []struct {
		name string
		raw  string
		want string
	}{
		{"bare string, as join-chat sends", `"chat-1"`, "chat-1"},
		{"object, as typing sends", `{"chatId":"chat-2"}`, "chat-2"},
		{"empty", ``, ""},
		{"null", `null`, ""},
		{"unrelated object", `{"foo":"bar"}`, ""},
		{"number", `42`, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := decodeChatID(json.RawMessage(tc.raw)); got != tc.want {
				t.Fatalf("decodeChatID(%s) = %q, want %q", tc.raw, got, tc.want)
			}
		})
	}
}

// The race detector needs cgo, which isn't available here. This hammers the
// hub from many goroutines instead: Go's runtime panics on concurrent map
// writes regardless of -race, so unguarded map access still surfaces.
func TestConcurrentUse(t *testing.T) {
	h := NewHub()
	const workers, iterations = 24, 200

	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func(w int) {
			defer wg.Done()
			userID := fmt.Sprintf("user-%d", w)
			for i := 0; i < iterations; i++ {
				c := &Client{
					hub:    h,
					userID: userID,
					send:   make(chan []byte, sendBuffer),
					rooms:  make(map[string]bool),
				}
				h.add(c)
				room := ChatRoom(fmt.Sprintf("chat-%d", i%7))
				h.Join(c, room)
				h.ToRoom(room, "new-message", map[string]int{"i": i}, nil)
				h.ToUser(userID, "new-notification", map[string]int{"i": i})
				h.Online(userID)
				h.Stats()
				h.Leave(c, room)
				h.remove(c)
			}
		}(w)
	}
	wg.Wait()

	if clients, rooms := h.Stats(); clients != 0 || rooms != 0 {
		t.Fatalf("hub leaked state: %d clients, %d rooms remain", clients, rooms)
	}
}
