package routes_test

import (
	"fmt"
	"net/http"
	"sort"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
)

// TestRouteTable pins the API surface.
//
// It is here so that adding or removing an endpoint is a deliberate, visible
// change rather than something noticed later by a client 404ing — and so this
// file doubles as the list of what the server answers.
func TestRouteTable(t *testing.T) {
	e := newEnv(t)

	mux, isMux := e.app.Handler.(*chi.Mux)
	if !isMux {
		t.Fatalf("handler is %T, expected a chi mux", e.app.Handler)
	}

	want := []string{
		"GET /api/health",
		"GET /ws",

		// auth — public
		"POST /api/auth/register",
		"POST /api/auth/login",
		"POST /api/auth/forgot-password",
		"POST /api/auth/reset-password",
		"GET /api/auth/verify-email",
		"POST /api/auth/verify-email/code",
		"POST /api/auth/resend-verification",
		// auth — authenticated
		"POST /api/auth/logout",
		"GET /api/auth/me",
		"PUT /api/auth/profile",
		"PUT /api/auth/password",
		"DELETE /api/auth/account",

		// jobs, and the /episodes alias the client uses for the same resource
		"POST /api/jobs/",
		"GET /api/jobs/",
		"GET /api/jobs/{id}",
		"PUT /api/jobs/{id}",
		"PATCH /api/jobs/{id}",
		"DELETE /api/jobs/{id}",
		"POST /api/jobs/{id}/rerun",
		"POST /api/jobs/{id}/retry",
		"GET /api/jobs/{id}/file",
		"GET /api/jobs/{id}/source",
		"GET /api/jobs/{id}/voice",
		"GET /api/jobs/{id}/output",
		"GET /api/jobs/{id}/artifacts/{name}",
		"POST /api/episodes/",
		"GET /api/episodes/",
		"GET /api/episodes/{id}",
		"PUT /api/episodes/{id}",
		"PATCH /api/episodes/{id}",
		"DELETE /api/episodes/{id}",
		"POST /api/episodes/{id}/rerun",
		"POST /api/episodes/{id}/retry",
		"GET /api/episodes/{id}/file",
		"GET /api/episodes/{id}/source",
		"GET /api/episodes/{id}/voice",
		"GET /api/episodes/{id}/output",
		"GET /api/episodes/{id}/artifacts/{name}",

		// audio dubbing — the same jobs, a narrower door
		"POST /api/dub/audio",
		"GET /api/dub/status/{id}",
		"GET /api/dub/download/{id}",

		// billing
		"GET /api/billing/plans",
		"GET /api/billing/subscription",
		"GET /api/billing/invoices",
		"GET /api/billing/invoices/{id}",
		"POST /api/billing/change-plan",
		"POST /api/billing/cancel",
		"POST /api/billing/create-portal-session",

		// voices
		"GET /api/voices/",
		"POST /api/voices/",
		"PUT /api/voices/{id}/rename",
		"DELETE /api/voices/{id}",

		// languages
		"GET /api/languages/",
		"POST /api/languages/",
		"PUT /api/languages/default",
		"PUT /api/languages/{code}",
		"DELETE /api/languages/{code}",

		// notifications
		"GET /api/notifications/",
		"GET /api/notifications/unread-count",
		"PUT /api/notifications/read-all",
		"PUT /api/notifications/{id}/read",

		// chat — media is public, the rest is not
		"GET /api/chat/media/{filename}",
		"GET /api/chat/my",
		"POST /api/chat/create",
		"POST /api/chat/upload",
		"POST /api/chat/error-screenshot",
		"GET /api/chat/admin/all",
		"PUT /api/chat/{id}/close",
		"GET /api/chat/{id}/messages",
		"POST /api/chat/{id}/messages",
		"PUT /api/chat/{id}/messages/{messageId}",
		"DELETE /api/chat/{id}/messages/{messageId}",
		"PUT /api/chat/{id}/read",

		// admin
		"GET /api/admin/stats",
		"GET /api/admin/users/",
		"GET /api/admin/users/{id}",
		"PUT /api/admin/users/{id}",
		"PUT /api/admin/users/{id}/role",
		"PUT /api/admin/users/{id}/reset-password",
		"DELETE /api/admin/users/{id}",
		"GET /api/admin/jobs/",
		"GET /api/admin/jobs/{id}",
		"PUT /api/admin/jobs/{id}",
		"DELETE /api/admin/jobs/{id}",
		"GET /api/admin/plans/",
		"POST /api/admin/plans/",
		"GET /api/admin/plans/{id}",
		"PUT /api/admin/plans/{id}",
		"DELETE /api/admin/plans/{id}",
		"GET /api/admin/subscriptions",
		"PUT /api/admin/subscriptions/{id}",
		"GET /api/admin/invoices",
		"GET /api/admin/voices/",
		"POST /api/admin/voices/",
		"PUT /api/admin/voices/{id}/toggle",
		"DELETE /api/admin/voices/{id}",
		"GET /api/admin/languages",
	}

	got := walkRoutes(t, mux)

	sort.Strings(want)
	if diff := diffRoutes(want, got); diff != "" {
		t.Fatalf("route table drifted:\n%s", diff)
	}
}

func walkRoutes(t *testing.T, mux *chi.Mux) []string {
	t.Helper()

	var routes []string
	err := chi.Walk(mux, func(method, route string, _ http.Handler, _ ...func(http.Handler) http.Handler) error {
		if method == http.MethodOptions {
			// Added by the CORS middleware, not part of the API surface.
			return nil
		}
		routes = append(routes, fmt.Sprintf("%s %s", method, route))
		return nil
	})
	if err != nil {
		t.Fatalf("walk routes: %v", err)
	}
	sort.Strings(routes)
	return routes
}

func diffRoutes(want, got []string) string {
	inWant := map[string]bool{}
	for _, r := range want {
		inWant[r] = true
	}
	inGot := map[string]bool{}
	for _, r := range got {
		inGot[r] = true
	}

	var b strings.Builder
	for _, r := range got {
		if !inWant[r] {
			fmt.Fprintf(&b, "  unexpected: %s\n", r)
		}
	}
	for _, r := range want {
		if !inGot[r] {
			fmt.Fprintf(&b, "  missing:    %s\n", r)
		}
	}
	return b.String()
}
