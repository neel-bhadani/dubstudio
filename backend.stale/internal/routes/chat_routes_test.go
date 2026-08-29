package routes_test

import (
	"net/http"
	"testing"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/views"
)

func TestChat(t *testing.T) {
	e := newEnv(t)
	// The admin must exist before the conversation opens, since a new chat's
	// participants are the user plus every admin at that moment.
	admin := e.adminUser(t)
	c := e.register(t)

	var chat views.Chat

	t.Run("opens a support conversation with the admins", func(t *testing.T) {
		res := e.post("/api/chat/create", c.Token, nil)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Chat views.Chat `json:"chat"`
		}
		res.decode(t, &body)
		chat = body.Chat

		if len(chat.Participants) != 2 {
			t.Fatalf("participants = %d, want the user and the admin", len(chat.Participants))
		}
		if len(chat.OtherUsers) != 1 || chat.OtherUsers[0].ID != admin.ID {
			t.Fatalf("otherUsers = %+v, want just the admin", chat.OtherUsers)
		}
	})

	t.Run("opening again returns the same conversation", func(t *testing.T) {
		res := e.post("/api/chat/create", c.Token, nil)
		var body struct {
			Chat views.Chat `json:"chat"`
		}
		res.decode(t, &body)
		if body.Chat.ID != chat.ID {
			t.Fatalf("a second conversation was opened: %s vs %s", body.Chat.ID.Hex(), chat.ID.Hex())
		}
	})

	t.Run("rejects an empty message", func(t *testing.T) {
		res := e.post("/api/chat/"+chat.ID.Hex()+"/messages", c.Token, map[string]string{"content": "   "})
		assertStatus(t, res, http.StatusBadRequest)
	})

	var sent views.Message

	t.Run("sends a message with the author embedded", func(t *testing.T) {
		res := e.post("/api/chat/"+chat.ID.Hex()+"/messages", c.Token,
			map[string]string{"content": "My dub failed", "type": "text"})
		assertStatus(t, res, http.StatusCreated)

		var body struct {
			Message views.Message `json:"message"`
		}
		res.decode(t, &body)
		sent = body.Message

		// The document stores only a sender id; the client was built against
		// the joined shape, so the service resolves it.
		if sent.Sender.ID != c.ID {
			t.Fatalf("sender = %s, want %s", sent.Sender.ID.Hex(), c.ID.Hex())
		}
		if sent.Sender.FirstName == "" {
			t.Fatal("sender was not populated")
		}
	})

	t.Run("raises the recipient's unread count and notification", func(t *testing.T) {
		res := e.get("/api/chat/my", admin.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Chats []views.Chat `json:"chats"`
		}
		res.decode(t, &body)
		if len(body.Chats) != 1 {
			t.Fatalf("admin sees %d chats, want 1", len(body.Chats))
		}
		if body.Chats[0].UnreadCount != 1 {
			t.Fatalf("unread = %d, want 1", body.Chats[0].UnreadCount)
		}

		count := e.get("/api/notifications/unread-count", admin.Token)
		var n struct {
			Count int64 `json:"count"`
		}
		count.decode(t, &n)
		if n.Count != 1 {
			t.Fatalf("admin notifications = %d, want 1", n.Count)
		}
	})

	t.Run("the sender's own unread count stays zero", func(t *testing.T) {
		res := e.get("/api/chat/my", c.Token)
		var body struct {
			Chats []views.Chat `json:"chats"`
		}
		res.decode(t, &body)
		if body.Chats[0].UnreadCount != 0 {
			t.Fatalf("sender unread = %d, want 0", body.Chats[0].UnreadCount)
		}
	})

	t.Run("lists messages oldest-first within a page", func(t *testing.T) {
		assertStatus(t, e.post("/api/chat/"+chat.ID.Hex()+"/messages", admin.Token,
			map[string]string{"content": "Looking into it"}), http.StatusCreated)

		res := e.get("/api/chat/"+chat.ID.Hex()+"/messages", c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Messages []views.Message `json:"messages"`
			Total    int64           `json:"total"`
		}
		res.decode(t, &body)

		if body.Total != 2 {
			t.Fatalf("total = %d, want 2", body.Total)
		}
		if body.Messages[0].Content != "My dub failed" {
			t.Fatalf("first message = %q, want the oldest", body.Messages[0].Content)
		}
	})

	t.Run("marking read clears the badge", func(t *testing.T) {
		assertStatus(t, e.put("/api/chat/"+chat.ID.Hex()+"/read", admin.Token, nil), http.StatusOK)

		res := e.get("/api/chat/my", admin.Token)
		var body struct {
			Chats []views.Chat `json:"chats"`
		}
		res.decode(t, &body)
		if body.Chats[0].UnreadCount != 0 {
			t.Fatalf("unread = %d after read, want 0", body.Chats[0].UnreadCount)
		}
	})

	t.Run("only the author can edit", func(t *testing.T) {
		path := "/api/chat/" + chat.ID.Hex() + "/messages/" + sent.ID.Hex()

		assertStatus(t, e.put(path, admin.Token, map[string]string{"content": "rewritten"}), http.StatusForbidden)
		assertStatus(t, e.put(path, c.Token, map[string]string{"content": ""}), http.StatusBadRequest)

		res := e.put(path, c.Token, map[string]string{"content": "My dub failed at synthesis"})
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Message views.Message `json:"message"`
		}
		res.decode(t, &body)
		if !body.Message.Edited {
			t.Fatal("message was not flagged as edited")
		}
	})

	t.Run("deleting strips the payload, not just a flag", func(t *testing.T) {
		res := e.del("/api/chat/"+chat.ID.Hex()+"/messages/"+sent.ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Message views.Message `json:"message"`
		}
		res.decode(t, &body)

		if !body.Message.Deleted {
			t.Fatal("message was not marked deleted")
		}
		// A deleted screenshot has to actually stop being retrievable.
		if body.Message.Content != "" || body.Message.ScreenshotData != nil {
			t.Fatalf("deleted message still carries content: %+v", body.Message)
		}
	})

	t.Run("a deleted message cannot be edited or deleted again", func(t *testing.T) {
		path := "/api/chat/" + chat.ID.Hex() + "/messages/" + sent.ID.Hex()
		assertStatus(t, e.put(path, c.Token, map[string]string{"content": "back"}), http.StatusBadRequest)
		assertStatus(t, e.del(path, c.Token), http.StatusBadRequest)
	})

	t.Run("files an error screenshot into the conversation", func(t *testing.T) {
		res := e.post("/api/chat/error-screenshot", c.Token, map[string]string{
			"screenshotData": "data:image/png;base64,iVBORw0KGgo=",
			"errorContext":   "upload failed",
			"pageUrl":        "/jobs/123",
		})
		assertStatus(t, res, http.StatusCreated)

		var body struct {
			Message views.Message `json:"message"`
		}
		res.decode(t, &body)
		if body.Message.Type != "screenshot" {
			t.Fatalf("type = %q, want screenshot", body.Message.Type)
		}
		if body.Message.ScreenshotData == nil {
			t.Fatal("screenshot data was dropped")
		}
	})

	t.Run("an error screenshot needs an image", func(t *testing.T) {
		assertStatus(t, e.post("/api/chat/error-screenshot", c.Token,
			map[string]string{"errorContext": "no image"}), http.StatusBadRequest)
	})
}

// TestChatAccessControl is the fix for the socket.io hole: the REST layer
// correctly returned 403 on someone else's conversation while the WebSocket
// join handler joined any room it was handed.
func TestChatAccessControl(t *testing.T) {
	e := newEnv(t)
	e.adminUser(t)

	owner := e.register(t)
	res := e.post("/api/chat/create", owner.Token, nil)
	var body struct {
		Chat views.Chat `json:"chat"`
	}
	res.decode(t, &body)
	chat := body.Chat

	sendRes := e.post("/api/chat/"+chat.ID.Hex()+"/messages", owner.Token,
		map[string]string{"content": "private"})
	var sent struct {
		Message views.Message `json:"message"`
	}
	sendRes.decode(t, &sent)

	stranger := e.register(t)
	id := chat.ID.Hex()

	t.Run("an outsider cannot read the thread", func(t *testing.T) {
		assertStatus(t, e.get("/api/chat/"+id+"/messages", stranger.Token), http.StatusForbidden)
	})

	t.Run("an outsider cannot post to it", func(t *testing.T) {
		assertStatus(t, e.post("/api/chat/"+id+"/messages", stranger.Token,
			map[string]string{"content": "intruding"}), http.StatusForbidden)
	})

	t.Run("an outsider cannot mark it read", func(t *testing.T) {
		assertStatus(t, e.put("/api/chat/"+id+"/read", stranger.Token, nil), http.StatusForbidden)
	})

	t.Run("an outsider cannot edit a message in it", func(t *testing.T) {
		assertStatus(t, e.put("/api/chat/"+id+"/messages/"+sent.Message.ID.Hex(), stranger.Token,
			map[string]string{"content": "rewritten"}), http.StatusForbidden)
	})

	t.Run("the WebSocket membership check agrees with REST", func(t *testing.T) {
		// The same rule, so the two layers cannot drift apart.
		allowed, err := e.app.Repos.Chats.IsParticipant(e.ctx, chat.ID, owner.ID)
		if err != nil || !allowed {
			t.Fatalf("participant check for the owner = %v, %v", allowed, err)
		}
		denied, err := e.app.Repos.Chats.IsParticipant(e.ctx, chat.ID, stranger.ID)
		if err != nil {
			t.Fatalf("participant check: %v", err)
		}
		if denied {
			t.Fatal("an outsider passed the WebSocket membership check")
		}
	})

	t.Run("a message id from another conversation is not editable here", func(t *testing.T) {
		other := e.register(t)
		otherRes := e.post("/api/chat/create", other.Token, nil)
		var otherBody struct {
			Chat views.Chat `json:"chat"`
		}
		otherRes.decode(t, &otherBody)

		// The admin is in both conversations, so membership alone would let
		// this through — the message must also belong to the named chat.
		admin := e.adminUser(t)
		assertStatus(t, e.put("/api/chat/"+otherBody.Chat.ID.Hex()+"/messages/"+sent.Message.ID.Hex(),
			admin.Token, map[string]string{"content": "crossed over"}), http.StatusNotFound)
	})
}

func TestChatAdminRoutes(t *testing.T) {
	e := newEnv(t)
	admin := e.adminUser(t)
	c := e.register(t)

	res := e.post("/api/chat/create", c.Token, nil)
	var body struct {
		Chat views.Chat `json:"chat"`
	}
	res.decode(t, &body)
	chat := body.Chat

	t.Run("a normal user cannot list the support inbox", func(t *testing.T) {
		assertStatus(t, e.get("/api/chat/admin/all", c.Token), http.StatusForbidden)
	})

	t.Run("a normal user cannot close a conversation", func(t *testing.T) {
		assertStatus(t, e.put("/api/chat/"+chat.ID.Hex()+"/close", c.Token, nil), http.StatusForbidden)
	})

	t.Run("the inbox names the customer", func(t *testing.T) {
		res := e.get("/api/chat/admin/all", admin.Token)
		assertStatus(t, res, http.StatusOK)

		var inbox struct {
			Chats []views.Chat `json:"chats"`
		}
		res.decode(t, &inbox)

		if len(inbox.Chats) != 1 {
			t.Fatalf("inbox has %d chats, want 1", len(inbox.Chats))
		}
		if inbox.Chats[0].User == nil || inbox.Chats[0].User.ID != c.ID {
			t.Fatalf("customer = %+v, want %s", inbox.Chats[0].User, c.ID.Hex())
		}
	})

	t.Run("an admin can delete anyone's message", func(t *testing.T) {
		sendRes := e.post("/api/chat/"+chat.ID.Hex()+"/messages", c.Token,
			map[string]string{"content": "please help"})
		var sent struct {
			Message views.Message `json:"message"`
		}
		sendRes.decode(t, &sent)

		// Moderating a support thread requires it.
		assertStatus(t, e.del("/api/chat/"+chat.ID.Hex()+"/messages/"+sent.Message.ID.Hex(),
			admin.Token), http.StatusOK)
	})

	t.Run("closing removes it from the inbox", func(t *testing.T) {
		assertStatus(t, e.put("/api/chat/"+chat.ID.Hex()+"/close", admin.Token, nil), http.StatusOK)

		res := e.get("/api/chat/admin/all", admin.Token)
		var inbox struct {
			Chats []views.Chat `json:"chats"`
		}
		res.decode(t, &inbox)
		if len(inbox.Chats) != 0 {
			t.Fatalf("inbox still shows %d closed chats", len(inbox.Chats))
		}
	})

	t.Run("a nonexistent chat is a 404", func(t *testing.T) {
		assertStatus(t, e.get("/api/chat/"+primitive.NewObjectID().Hex()+"/messages", c.Token), http.StatusNotFound)
	})
}

func TestChatMedia(t *testing.T) {
	e := newEnv(t)
	e.adminUser(t)
	c := e.register(t)

	t.Run("rejects an unsupported type", func(t *testing.T) {
		res := e.uploadChatMedia(c.Token, "payload.exe", "application/x-msdownload")
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("stores an image under a generated name and serves it back", func(t *testing.T) {
		res := e.uploadChatMedia(c.Token, "screenshot.png", "image/png")
		assertStatus(t, res, http.StatusOK)

		var body struct {
			MediaURL  string `json:"mediaUrl"`
			MediaType string `json:"mediaType"`
		}
		res.decode(t, &body)

		if body.MediaType != "image/png" {
			t.Fatalf("mediaType = %q, want image/png", body.MediaType)
		}
		// The stored name is generated, never the uploader's — a
		// client-supplied filename is a path traversal waiting to happen.
		if containsString(body.MediaURL, "screenshot.png") {
			t.Fatalf("mediaUrl %q kept the uploaded filename", body.MediaURL)
		}

		// Served without a token: <img> cannot set an Authorization header.
		fetched := e.get(body.MediaURL, "")
		assertStatus(t, fetched, http.StatusOK)
	})

	t.Run("refuses to walk out of the media directory", func(t *testing.T) {
		res := e.get("/api/chat/media/..%2f..%2fetc%2fpasswd", "")
		if res.Code != http.StatusNotFound && res.Code != http.StatusBadRequest {
			t.Fatalf("traversal attempt returned %d\nbody: %s", res.Code, res.Body)
		}
	})
}
