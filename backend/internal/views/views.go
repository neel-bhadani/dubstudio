// Package views turns models into the JSON the client actually receives.
//
// It exists so a response shape is defined once, in one place, rather than
// being assembled ad hoc in each controller. That matters most where the wire
// format deliberately differs from the model: passwords and verification
// tokens must never leave the User struct, money crosses the wire in cents
// while it is stored in dollars, and chat messages carry an embedded sender
// that the message document only references by id.
package views

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
)

// Paged is the envelope every paginated list uses, matching what the frontend
// tables already destructure.
type Paged struct {
	Total int64 `json:"total"`
	Page  int   `json:"page"`
	Pages int64 `json:"pages"`
}

// ── Users ───────────────────────────────────────────────────────────────

// User is the safe projection. Password, verification digests and reset
// tokens are absent by construction, not by remembering to strip them.
type User struct {
	ID            primitive.ObjectID `json:"id"`
	FirstName     string             `json:"firstName"`
	LastName      string             `json:"lastName"`
	Username      string             `json:"username"`
	Email         string             `json:"email"`
	Role          string             `json:"role"`
	EmailVerified bool               `json:"emailVerified"`
}

func NewUser(u *models.User) User {
	role := u.Role
	if role == "" {
		role = models.RoleUser
	}
	return User{
		ID:            u.ID,
		FirstName:     u.FirstName,
		LastName:      u.LastName,
		Username:      u.Username,
		Email:         u.Email,
		Role:          role,
		EmailVerified: u.EmailVerified,
	}
}

// AdminUser keeps the snake_case field names the admin tables were built
// against, and still never carries the password.
type AdminUser struct {
	ID            primitive.ObjectID `json:"_id"`
	FirstName     string             `json:"first_name"`
	LastName      string             `json:"last_name"`
	Username      string             `json:"username"`
	Email         string             `json:"email"`
	Role          string             `json:"role"`
	EmailVerified bool               `json:"emailVerified"`
	CreatedAt     time.Time          `json:"createdAt"`
	UpdatedAt     time.Time          `json:"updatedAt"`
}

func NewAdminUser(u *models.User) AdminUser {
	role := u.Role
	if role == "" {
		role = models.RoleUser
	}
	return AdminUser{
		ID: u.ID, FirstName: u.FirstName, LastName: u.LastName,
		Username: u.Username, Email: u.Email, Role: role,
		EmailVerified: u.EmailVerified,
		CreatedAt:     u.CreatedAt, UpdatedAt: u.UpdatedAt,
	}
}

func NewAdminUsers(list []models.User) []AdminUser {
	out := make([]AdminUser, 0, len(list))
	for i := range list {
		out = append(out, NewAdminUser(&list[i]))
	}
	return out
}

// Sender is the embedded author on a chat message.
type Sender struct {
	ID        primitive.ObjectID `json:"_id"`
	FirstName string             `json:"first_name"`
	LastName  string             `json:"last_name"`
	Username  string             `json:"username"`
	Email     string             `json:"email"`
	Role      string             `json:"role"`
}

func NewSender(u *models.User) Sender {
	if u == nil {
		return Sender{}
	}
	role := u.Role
	if role == "" {
		role = models.RoleUser
	}
	return Sender{
		ID: u.ID, FirstName: u.FirstName, LastName: u.LastName,
		Username: u.Username, Email: u.Email, Role: role,
	}
}
