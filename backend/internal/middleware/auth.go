package middleware

import (
	"errors"
	"net/http"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/platform/auth"
	"github.com/bhada/dubstudio/backend/internal/repositories"
)

// RequireAuth rejects requests without a valid token and loads the caller.
//
// Loading the user here — rather than trusting the token's subject alone — is
// deliberate. It costs one indexed lookup and buys two things: a deleted or
// demoted account stops being able to act immediately instead of when its
// week-long token expires, and every downstream handler can read the caller's
// role without another query.
func RequireAuth(secret string, users *repositories.UserRepository) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			raw := auth.Extract(r)
			if raw == "" {
				apierr.Respond(w, apierr.Unauthorized("No token provided."))
				return
			}
			subject, err := auth.Verify(secret, raw)
			if err != nil {
				apierr.Respond(w, apierr.Unauthorized("Invalid or expired token."))
				return
			}
			// The Node version passed the subject around as a string and let
			// Mongoose coerce it. Parsing here means a malformed id is a 401
			// rather than a driver error deeper in a handler.
			id, err := primitive.ObjectIDFromHex(subject)
			if err != nil {
				apierr.Respond(w, apierr.Unauthorized("Invalid token subject."))
				return
			}

			user, err := users.ByID(r.Context(), id)
			if errors.Is(err, repositories.ErrNotFound) {
				apierr.Respond(w, apierr.Unauthorized("That account no longer exists."))
				return
			}
			if err != nil {
				apierr.Respond(w, apierr.Wrap(http.StatusInternalServerError, "Could not verify your session.", err))
				return
			}

			next.ServeHTTP(w, r.WithContext(withUser(r.Context(), user)))
		})
	}
}

// RequireAdmin runs after RequireAuth and checks the role that is already in
// context, so admin routes cost no extra query.
func RequireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !IsAdmin(r.Context()) {
			apierr.Respond(w, apierr.Forbidden("Admin access required."))
			return
		}
		next.ServeHTTP(w, r)
	})
}
