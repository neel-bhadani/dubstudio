package routes_test

import (
	"net/http"
	"testing"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
)

func TestLanguages(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)

	t.Run("starts empty", func(t *testing.T) {
		res := e.get("/api/languages", c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Languages []models.Language `json:"languages"`
		}
		res.decode(t, &body)
		if len(body.Languages) != 0 {
			t.Fatalf("got %d languages, want none", len(body.Languages))
		}
	})

	t.Run("adds one, upper-casing the code", func(t *testing.T) {
		res := e.post("/api/languages", c.Token, map[string]string{"name": "Spanish", "code": "es"})
		assertStatus(t, res, http.StatusCreated)

		var body struct {
			Language models.Language `json:"language"`
		}
		res.decode(t, &body)
		// Uploads compare against the stored code exactly, so a lower-case
		// row would be silently unreachable.
		if body.Language.Code != "ES" {
			t.Fatalf("code = %q, want ES", body.Language.Code)
		}
		if !body.Language.Active {
			t.Fatal("a newly added language should be active")
		}
	})

	t.Run("requires a name and a code", func(t *testing.T) {
		assertStatus(t, e.post("/api/languages", c.Token, map[string]string{"name": "Nameless"}), http.StatusBadRequest)
	})

	t.Run("adding the same code again updates rather than duplicates", func(t *testing.T) {
		assertStatus(t, e.post("/api/languages", c.Token,
			map[string]string{"name": "Español", "code": "ES"}), http.StatusCreated)

		res := e.get("/api/languages", c.Token)
		var body struct {
			Languages []models.Language `json:"languages"`
		}
		res.decode(t, &body)
		if len(body.Languages) != 1 {
			t.Fatalf("got %d languages, want 1", len(body.Languages))
		}
		if body.Languages[0].Name != "Español" {
			t.Fatalf("name = %q, want Español", body.Languages[0].Name)
		}
	})

	t.Run("deactivating hides it from the list", func(t *testing.T) {
		assertStatus(t, e.put("/api/languages/ES", c.Token, map[string]any{"active": false}), http.StatusOK)

		res := e.get("/api/languages", c.Token)
		var body struct {
			Languages []models.Language `json:"languages"`
		}
		res.decode(t, &body)
		if len(body.Languages) != 0 {
			t.Fatalf("a deactivated language is still listed: %+v", body.Languages)
		}

		assertStatus(t, e.put("/api/languages/ES", c.Token, map[string]any{"active": true}), http.StatusOK)
	})

	t.Run("toggling requires the active flag", func(t *testing.T) {
		assertStatus(t, e.put("/api/languages/ES", c.Token, map[string]any{}), http.StatusBadRequest)
	})

	t.Run("only one language can be the default", func(t *testing.T) {
		assertStatus(t, e.post("/api/languages", c.Token,
			map[string]string{"name": "French", "code": "FR"}), http.StatusCreated)

		assertStatus(t, e.put("/api/languages/default", c.Token, map[string]string{"code": "ES"}), http.StatusOK)
		assertStatus(t, e.put("/api/languages/default", c.Token, map[string]string{"code": "FR"}), http.StatusOK)

		res := e.get("/api/languages", c.Token)
		var body struct {
			Languages []models.Language `json:"languages"`
		}
		res.decode(t, &body)

		defaults := []string{}
		for _, l := range body.Languages {
			if l.IsDefault {
				defaults = append(defaults, l.Code)
			}
		}
		if len(defaults) != 1 || defaults[0] != "FR" {
			t.Fatalf("defaults = %v, want exactly [FR]", defaults)
		}
	})

	t.Run("the default cannot be deleted", func(t *testing.T) {
		// Removing it would leave new uploads with no target to fall back to.
		assertStatus(t, e.del("/api/languages/FR", c.Token), http.StatusNotFound)
	})

	t.Run("a non-default language can be deleted", func(t *testing.T) {
		assertStatus(t, e.del("/api/languages/ES", c.Token), http.StatusOK)
	})

	t.Run("an unknown code is a 404", func(t *testing.T) {
		assertStatus(t, e.put("/api/languages/ZZ", c.Token, map[string]any{"active": true}), http.StatusNotFound)
		assertStatus(t, e.put("/api/languages/default", c.Token, map[string]string{"code": "ZZ"}), http.StatusNotFound)
		assertStatus(t, e.del("/api/languages/ZZ", c.Token), http.StatusNotFound)
	})
}

func TestVoices(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	admin := e.adminUser(t)

	// A stock voice has no owner, so everyone can see it.
	stockRes := e.post("/api/admin/voices", admin.Token, map[string]any{
		"name": "Narrator", "meta": "warm", "provider": "elevenlabs",
	})
	assertStatus(t, stockRes, http.StatusCreated)

	t.Run("requires a name", func(t *testing.T) {
		assertStatus(t, e.post("/api/voices", c.Token, map[string]any{"meta": "x"}), http.StatusBadRequest)
	})

	var cloned models.Voice

	t.Run("creates a cloned voice owned by the caller", func(t *testing.T) {
		res := e.post("/api/voices", c.Token, map[string]any{
			"name": "My Voice", "providerVoiceId": "pv-123",
		})
		assertStatus(t, res, http.StatusCreated)

		var body struct {
			Voice models.Voice `json:"voice"`
		}
		res.decode(t, &body)
		cloned = body.Voice

		if !cloned.Cloned {
			t.Fatal("a user-created voice should be marked cloned")
		}
		if cloned.UserID == nil || *cloned.UserID != c.ID {
			t.Fatalf("owner = %v, want %s", cloned.UserID, c.ID.Hex())
		}
		if cloned.Provider != "elevenlabs" {
			t.Fatalf("provider = %q, want the default", cloned.Provider)
		}
	})

	t.Run("lists stock voices plus the caller's own", func(t *testing.T) {
		res := e.get("/api/voices", c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Voices []models.Voice `json:"voices"`
		}
		res.decode(t, &body)
		if len(body.Voices) != 2 {
			t.Fatalf("got %d voices, want the stock one plus the clone", len(body.Voices))
		}
	})

	t.Run("another user sees the stock voice but not the clone", func(t *testing.T) {
		stranger := e.register(t)
		res := e.get("/api/voices", stranger.Token)

		var body struct {
			Voices []models.Voice `json:"voices"`
		}
		res.decode(t, &body)
		if len(body.Voices) != 1 || body.Voices[0].Name != "Narrator" {
			t.Fatalf("stranger sees %+v, want only the stock voice", body.Voices)
		}
	})

	t.Run("renames the caller's own voice", func(t *testing.T) {
		res := e.put("/api/voices/"+cloned.ID.Hex()+"/rename", c.Token, map[string]string{"name": "Renamed"})
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Voice models.Voice `json:"voice"`
		}
		res.decode(t, &body)
		if body.Voice.Name != "Renamed" {
			t.Fatalf("name = %q, want Renamed", body.Voice.Name)
		}
	})

	t.Run("rename requires a name", func(t *testing.T) {
		res := e.put("/api/voices/"+cloned.ID.Hex()+"/rename", c.Token, map[string]string{"name": "  "})
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("a stranger cannot rename or delete it", func(t *testing.T) {
		stranger := e.register(t)
		assertStatus(t, e.put("/api/voices/"+cloned.ID.Hex()+"/rename", stranger.Token,
			map[string]string{"name": "hijacked"}), http.StatusNotFound)
		assertStatus(t, e.del("/api/voices/"+cloned.ID.Hex(), stranger.Token), http.StatusNotFound)
	})

	t.Run("a stock voice cannot be touched through the user API", func(t *testing.T) {
		var stock struct {
			Voice models.Voice `json:"voice"`
		}
		stockRes.decode(t, &stock)
		// It has no owner, and every user-facing mutation is owner-scoped.
		assertStatus(t, e.del("/api/voices/"+stock.Voice.ID.Hex(), c.Token), http.StatusNotFound)
	})

	t.Run("deletes the caller's own voice", func(t *testing.T) {
		assertStatus(t, e.del("/api/voices/"+cloned.ID.Hex(), c.Token), http.StatusOK)
		assertStatus(t, e.del("/api/voices/"+cloned.ID.Hex(), c.Token), http.StatusNotFound)
	})

	t.Run("a malformed id is a 400", func(t *testing.T) {
		assertStatus(t, e.del("/api/voices/nope", c.Token), http.StatusBadRequest)
	})

	t.Run("a nonexistent id is a 404", func(t *testing.T) {
		assertStatus(t, e.del("/api/voices/"+primitive.NewObjectID().Hex(), c.Token), http.StatusNotFound)
	})
}

func TestNotifications(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)

	t.Run("starts empty", func(t *testing.T) {
		res := e.get("/api/notifications", c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Notifications []models.Notification `json:"notifications"`
			Total         int64                 `json:"total"`
		}
		res.decode(t, &body)
		if body.Total != 0 || len(body.Notifications) != 0 {
			t.Fatalf("got %d notifications, want none", body.Total)
		}
	})

	// Notifications are raised by other actions, never by an endpoint of
	// their own, so the service is driven directly here.
	for _, title := range []string{"First", "Second", "Third"} {
		if err := e.app.Services.Notifications.Push(e.ctx, c.ID, models.NotificationJob, title, "body", "/jobs"); err != nil {
			t.Fatalf("push notification: %v", err)
		}
	}

	t.Run("counts the unread ones", func(t *testing.T) {
		res := e.get("/api/notifications/unread-count", c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Count int64 `json:"count"`
		}
		res.decode(t, &body)
		if body.Count != 3 {
			t.Fatalf("count = %d, want 3", body.Count)
		}
	})

	t.Run("lists newest first and paginates", func(t *testing.T) {
		res := e.get("/api/notifications?page=1&limit=2", c.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Notifications []models.Notification `json:"notifications"`
			Total         int64                 `json:"total"`
			Pages         int64                 `json:"pages"`
		}
		res.decode(t, &body)

		if len(body.Notifications) != 2 {
			t.Fatalf("got %d on the page, want 2", len(body.Notifications))
		}
		if body.Total != 3 || body.Pages != 2 {
			t.Fatalf("total=%d pages=%d, want 3 and 2", body.Total, body.Pages)
		}
		if body.Notifications[0].Title != "Third" {
			t.Fatalf("first item = %q, want the newest (Third)", body.Notifications[0].Title)
		}
	})

	t.Run("marking one read removes it from the list", func(t *testing.T) {
		res := e.get("/api/notifications", c.Token)
		var body struct {
			Notifications []models.Notification `json:"notifications"`
		}
		res.decode(t, &body)

		target := body.Notifications[0]
		assertStatus(t, e.put("/api/notifications/"+target.ID.Hex()+"/read", c.Token, nil), http.StatusOK)

		after := e.get("/api/notifications/unread-count", c.Token)
		var count struct {
			Count int64 `json:"count"`
		}
		after.decode(t, &count)
		if count.Count != 2 {
			t.Fatalf("count = %d, want 2", count.Count)
		}
	})

	t.Run("another user cannot dismiss these", func(t *testing.T) {
		stranger := e.register(t)
		res := e.get("/api/notifications", c.Token)
		var body struct {
			Notifications []models.Notification `json:"notifications"`
		}
		res.decode(t, &body)

		assertStatus(t, e.put("/api/notifications/"+body.Notifications[0].ID.Hex()+"/read",
			stranger.Token, nil), http.StatusNotFound)
	})

	t.Run("marks everything read", func(t *testing.T) {
		assertStatus(t, e.put("/api/notifications/read-all", c.Token, nil), http.StatusOK)

		res := e.get("/api/notifications/unread-count", c.Token)
		var count struct {
			Count int64 `json:"count"`
		}
		res.decode(t, &count)
		if count.Count != 0 {
			t.Fatalf("count = %d after read-all, want 0", count.Count)
		}
	})
}
