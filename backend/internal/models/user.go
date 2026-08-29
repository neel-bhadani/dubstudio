package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// User roles.
const (
	RoleUser  = "user"
	RoleAdmin = "admin"
)

type User struct {
	ID            primitive.ObjectID `bson:"_id,omitempty" json:"_id"`
	FirstName     string             `bson:"first_name" json:"first_name"`
	LastName      string             `bson:"last_name" json:"last_name"`
	Username      string             `bson:"username" json:"username"`
	Email         string             `bson:"email" json:"email"`
	Password      string             `bson:"password" json:"-"` // never serialized outward
	Role          string             `bson:"role" json:"role"`
	EmailVerified bool               `bson:"emailVerified" json:"emailVerified"`

	VerificationToken    *string    `bson:"verificationToken" json:"-"`
	VerificationCode     *string    `bson:"verificationCode" json:"-"`
	VerificationExpires  *time.Time `bson:"verificationExpires" json:"-"`
	ResetPasswordToken   *string    `bson:"resetPasswordToken" json:"-"`
	ResetPasswordExpires *time.Time `bson:"resetPasswordExpires" json:"-"`

	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}

// IsAdmin is the single definition of what an admin is, so the middleware and
// the chat service can't drift apart on it.
func (u *User) IsAdmin() bool { return u.Role == RoleAdmin }

// DisplayName is what notifications and chat previews address the user as.
func (u *User) DisplayName() string {
	name := u.FirstName
	if u.LastName != "" {
		if name != "" {
			name += " "
		}
		name += u.LastName
	}
	if name == "" {
		return u.Username
	}
	return name
}
