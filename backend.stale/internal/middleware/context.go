// Package middleware holds the cross-cutting HTTP concerns: authentication,
// request logging, and panic recovery.
package middleware

import (
	"context"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
)

type ctxKey int

const userKey ctxKey = iota

// User returns the authenticated caller, populated only by RequireAuth.
func User(ctx context.Context) (*models.User, bool) {
	u, ok := ctx.Value(userKey).(*models.User)
	return u, ok
}

// MustUser is for handlers mounted behind RequireAuth, where an absent user is
// a routing bug rather than a client error — so it panics, and the Recoverer
// turns that into a 500 with a stack in the log rather than a silent wrong
// answer.
func MustUser(ctx context.Context) *models.User {
	u, ok := User(ctx)
	if !ok {
		panic("MustUser called on an unauthenticated route")
	}
	return u
}

// UserID is the common case: handlers almost always want just the id.
func UserID(ctx context.Context) primitive.ObjectID { return MustUser(ctx).ID }

// IsAdmin reports the caller's role without a second database read, because
// RequireAuth already loaded the user.
func IsAdmin(ctx context.Context) bool {
	u, ok := User(ctx)
	return ok && u.IsAdmin()
}

func withUser(ctx context.Context, u *models.User) context.Context {
	return context.WithValue(ctx, userKey, u)
}
