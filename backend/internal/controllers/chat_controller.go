package controllers

import (
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/middleware"
	"github.com/bhada/dubstudio/backend/internal/services"
)

// MaxChatUpload bounds an attachment.
const MaxChatUpload = 50 << 20 // 50 MiB

type ChatController struct{ chat *services.ChatService }

// MediaRoutes is mounted outside the authenticated group: an <img> tag cannot
// send an Authorization header, and the filenames are unguessable ObjectIDs.
func (c *ChatController) MediaRoutes(r chi.Router) {
	r.Get("/media/{filename}", c.media)
}

func (c *ChatController) Routes(r chi.Router) {
	r.Get("/my", c.myChats)
	r.Post("/create", c.openChat)
	r.Post("/upload", c.upload)
	r.Post("/error-screenshot", c.errorScreenshot)

	r.Group(func(admin chi.Router) {
		admin.Use(middleware.RequireAdmin)
		admin.Get("/admin/all", c.adminChats)
		admin.Put("/{id}/close", c.close)
	})

	r.Get("/{id}/messages", c.messages)
	r.Post("/{id}/messages", c.send)
	r.Put("/{id}/messages/{messageId}", c.edit)
	r.Delete("/{id}/messages/{messageId}", c.remove)
	r.Put("/{id}/read", c.markRead)
}

func (c *ChatController) openChat(w http.ResponseWriter, r *http.Request) {
	chat, err := c.chat.OpenOrCreate(r.Context(), middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"chat": chat})
}

func (c *ChatController) myChats(w http.ResponseWriter, r *http.Request) {
	chats, err := c.chat.ListForUser(r.Context(), middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"chats": chats})
}

func (c *ChatController) adminChats(w http.ResponseWriter, r *http.Request) {
	chats, err := c.chat.ListForAdmin(r.Context())
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"chats": chats})
}

func (c *ChatController) messages(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	result, err := c.chat.Messages(r.Context(), id, middleware.UserID(r.Context()), pageOf(r))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, result)
}

func (c *ChatController) send(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	var body struct {
		Type           string `json:"type"`
		Content        string `json:"content"`
		MediaURL       string `json:"mediaUrl"`
		MediaType      string `json:"mediaType"`
		ScreenshotData string `json:"screenshotData"`
		ErrorContext   string `json:"errorContext"`
	}
	// A message may embed a base64 screenshot, so it gets the larger limit.
	if err := decodeJSONLimit(r, &body, screenshotBodyLimit); err != nil {
		fail(w, err)
		return
	}

	sent, err := c.chat.Send(r.Context(), id, middleware.UserID(r.Context()), services.SendInput{
		Type: body.Type, Content: body.Content,
		MediaURL: body.MediaURL, MediaType: body.MediaType,
		ScreenshotData: body.ScreenshotData, ErrorContext: body.ErrorContext,
	})
	if err != nil {
		fail(w, err)
		return
	}
	created(w, sent)
}

func (c *ChatController) edit(w http.ResponseWriter, r *http.Request) {
	chatID, messageID, err := c.messageIDs(r)
	if err != nil {
		fail(w, err)
		return
	}
	var body struct {
		Content string `json:"content"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	msg, err := c.chat.Edit(r.Context(), chatID, messageID, middleware.UserID(r.Context()), body.Content)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"message": msg})
}

func (c *ChatController) remove(w http.ResponseWriter, r *http.Request) {
	chatID, messageID, err := c.messageIDs(r)
	if err != nil {
		fail(w, err)
		return
	}
	msg, err := c.chat.Delete(r.Context(), chatID, messageID,
		middleware.UserID(r.Context()), middleware.IsAdmin(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"message": msg})
}

func (c *ChatController) markRead(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	if err := c.chat.MarkRead(r.Context(), id, middleware.UserID(r.Context())); err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"success": true})
}

func (c *ChatController) close(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	chat, err := c.chat.Close(r.Context(), id)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"chat": chat})
}

func (c *ChatController) errorScreenshot(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ScreenshotData string `json:"screenshotData"`
		ErrorContext   string `json:"errorContext"`
		PageURL        string `json:"pageUrl"`
	}
	if err := decodeJSONLimit(r, &body, screenshotBodyLimit); err != nil {
		fail(w, err)
		return
	}

	context := body.ErrorContext
	if body.PageURL != "" {
		context = strings.TrimSpace(context + " (" + body.PageURL + ")")
	}

	sent, err := c.chat.ErrorScreenshot(r.Context(), middleware.UserID(r.Context()), body.ScreenshotData, context)
	if err != nil {
		fail(w, err)
		return
	}
	created(w, sent)
}

func (c *ChatController) upload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, MaxChatUpload)
	if err := r.ParseMultipartForm(multipartMemory); err != nil {
		fail(w, apierr.BadRequest("Upload was too large or malformed."))
		return
	}
	defer r.MultipartForm.RemoveAll()

	file, header, err := r.FormFile("file")
	if err != nil {
		fail(w, apierr.BadRequest("No file uploaded."))
		return
	}
	defer file.Close()

	url, kind, err := c.chat.SaveMedia(r.Context(), header.Header.Get("Content-Type"), file)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"mediaUrl": url, "mediaType": kind})
}

func (c *ChatController) media(w http.ResponseWriter, r *http.Request) {
	path, err := c.chat.MediaPath(chi.URLParam(r, "filename"))
	if err != nil {
		fail(w, err)
		return
	}
	serveFile(w, r, path)
}

func (c *ChatController) messageIDs(r *http.Request) (chatID, messageID primitive.ObjectID, err error) {
	chatID, err = objectID(r, "id")
	if err != nil {
		return
	}
	messageID, err = objectID(r, "messageId")
	return
}
