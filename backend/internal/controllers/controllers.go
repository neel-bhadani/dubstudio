// Package controllers is the HTTP layer. A controller decodes a request,
// calls exactly one service, and writes the result. It holds no business
// rules — if a handler here is deciding something, that decision belongs in a
// service.
package controllers

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/repositories"
	"github.com/bhada/dubstudio/backend/internal/services"
)

// maxJSONBody bounds request bodies so a malformed or hostile client can't
// make the server allocate without limit.
const maxJSONBody = 1 << 20 // 1 MiB

// screenshotBodyLimit is larger because an error report carries a base64
// PNG inline.
const screenshotBodyLimit = 8 << 20 // 8 MiB

// Set is every controller, built from the services.
type Set struct {
	Auth          *AuthController
	Jobs          *JobController
	Dub           *DubController
	Billing       *BillingController
	Chat          *ChatController
	Voices        *VoiceController
	Languages     *LanguageController
	Notifications *NotificationController
	Admin         *AdminController
}

func NewSet(s *services.Set) *Set {
	return &Set{
		Auth:          &AuthController{auth: s.Auth, jobs: s.Jobs, billing: s.Billing, notifications: s.Notifications},
		Jobs:          &JobController{jobs: s.Jobs},
		Dub:           &DubController{jobs: s.Jobs},
		Billing:       &BillingController{billing: s.Billing},
		Chat:          &ChatController{chat: s.Chat},
		Voices:        &VoiceController{voices: s.Voices},
		Languages:     &LanguageController{languages: s.Languages},
		Notifications: &NotificationController{notifications: s.Notifications},
		Admin: &AdminController{
			admin: s.Admin, languages: s.Languages,
			jobs: s.Jobs, billing: s.Billing, notifications: s.Notifications,
		},
	}
}

// decodeJSON reads a JSON body into dst.
//
// Unknown fields are rejected so a typo'd key fails loudly instead of being
// silently dropped, which is what express.json() did — a renamed field in the
// client would have looked like it worked.
func decodeJSON(r *http.Request, dst any) error { return decodeJSONLimit(r, dst, maxJSONBody) }

func decodeJSONLimit(r *http.Request, dst any, limit int64) error {
	dec := json.NewDecoder(io.LimitReader(r.Body, limit))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return apierr.BadRequest("Request body isn't valid JSON.")
	}
	return nil
}

// objectID parses a path parameter, turning a malformed id into a clean 400
// rather than letting it reach the driver.
func objectID(r *http.Request, name string) (primitive.ObjectID, error) {
	id, err := primitive.ObjectIDFromHex(chi.URLParam(r, name))
	if err != nil {
		return primitive.NilObjectID, apierr.BadRequest("That id isn't valid.")
	}
	return id, nil
}

// pageOf reads ?page= and ?limit=. Bounds are applied by the service, which
// owns the per-endpoint defaults.
func pageOf(r *http.Request) repositories.Page {
	return repositories.Page{
		Number: intParam(r, "page"),
		Size:   intParam(r, "limit"),
	}
}

func intParam(r *http.Request, name string) int {
	n, err := strconv.Atoi(r.URL.Query().Get(name))
	if err != nil {
		return 0
	}
	return n
}

func queryParam(r *http.Request, name string) string {
	return strings.TrimSpace(r.URL.Query().Get(name))
}

// ok and created are the two success shapes; message wraps the bare
// {"message": …} reply the client shows as a toast.
func ok(w http.ResponseWriter, v any)      { apierr.JSON(w, http.StatusOK, v) }
func created(w http.ResponseWriter, v any) { apierr.JSON(w, http.StatusCreated, v) }

func message(w http.ResponseWriter, text string) {
	apierr.JSON(w, http.StatusOK, map[string]string{"message": text})
}

func fail(w http.ResponseWriter, err error) { apierr.Respond(w, err) }
