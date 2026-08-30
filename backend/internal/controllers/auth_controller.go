package controllers

import (
	"context"
	"net/http"

	"github.com/go-chi/chi/v5"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/middleware"
	"github.com/bhada/dubstudio/backend/internal/services"
)

type AuthController struct {
	auth          *services.AuthService
	jobs          *services.JobService
	billing       *services.BillingService
	notifications *services.NotificationService
}

// Routes are mounted twice: the public half at /auth, and the authenticated
// half behind RequireAuth. Splitting them here keeps the route table honest
// about which endpoints need a token.
func (c *AuthController) PublicRoutes(r chi.Router) {
	r.Post("/register", c.register)
	r.Post("/login", c.login)
	r.Post("/forgot-password", c.forgotPassword)
	r.Post("/reset-password", c.resetPassword)
	r.Get("/verify-email", c.verifyEmail)
	r.Post("/verify-email/code", c.verifyEmailByCode)
	r.Post("/resend-verification", c.resendVerification)
}

func (c *AuthController) PrivateRoutes(r chi.Router) {
	r.Post("/logout", c.logout)
	r.Get("/me", c.me)
	r.Put("/profile", c.updateProfile)
	r.Put("/password", c.changePassword)
	r.Delete("/account", c.deleteAccount)
}

func (c *AuthController) register(w http.ResponseWriter, r *http.Request) {
	var body struct {
		FirstName string `json:"firstName"`
		LastName  string `json:"lastName"`
		Username  string `json:"username"`
		Email     string `json:"email"`
		Password  string `json:"password"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	session, err := c.auth.Register(r.Context(), services.RegisterInput{
		FirstName: body.FirstName, LastName: body.LastName,
		Username: body.Username, Email: body.Email, Password: body.Password,
	})
	if err != nil {
		fail(w, err)
		return
	}
	created(w, session)
}

func (c *AuthController) login(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Identifier string `json:"identifier"`
		Password   string `json:"password"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	session, err := c.auth.Login(r.Context(), body.Identifier, body.Password)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, session)
}

// logout is a client-side operation — the token is stateless, so there is
// nothing to invalidate server-side. The endpoint exists so the client has one
// call to make.
func (c *AuthController) logout(w http.ResponseWriter, _ *http.Request) {
	message(w, "Logged out successfully.")
}

func (c *AuthController) me(w http.ResponseWriter, r *http.Request) {
	user, err := c.auth.Me(r.Context(), middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"user": user})
}

func (c *AuthController) updateProfile(w http.ResponseWriter, r *http.Request) {
	var body struct {
		FirstName *string `json:"firstName"`
		LastName  *string `json:"lastName"`
		Username  *string `json:"username"`
		Email     *string `json:"email"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	user, err := c.auth.UpdateProfile(r.Context(), middleware.UserID(r.Context()), services.ProfileInput{
		FirstName: body.FirstName, LastName: body.LastName,
		Username: body.Username, Email: body.Email,
	})
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"message": "Profile updated successfully.", "user": user})
}

func (c *AuthController) changePassword(w http.ResponseWriter, r *http.Request) {
	var body struct {
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}
	if err := c.auth.ChangePassword(r.Context(), middleware.UserID(r.Context()), body.CurrentPassword, body.NewPassword); err != nil {
		fail(w, err)
		return
	}
	message(w, "Password updated successfully.")
}

func (c *AuthController) deleteAccount(w http.ResponseWriter, r *http.Request) {
	if err := c.auth.DeleteAccount(r.Context(), middleware.UserID(r.Context()), c.purge); err != nil {
		fail(w, err)
		return
	}
	message(w, "Account deleted successfully.")
}

// purge removes everything the deleted account owned. It runs after the user
// document is gone, so a failure here leaves orphaned rows rather than a
// half-deleted account that can still sign in.
func (c *AuthController) purge(ctx context.Context, userID primitive.ObjectID) {
	c.jobs.PurgeUser(ctx, userID)
	_ = c.billing.PurgeUser(ctx, userID)
	_ = c.notifications.PurgeUser(ctx, userID)
}

func (c *AuthController) forgotPassword(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email string `json:"email"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}
	message(w, c.auth.ForgotPassword(r.Context(), body.Email))
}

func (c *AuthController) resetPassword(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}
	if err := c.auth.ResetPassword(r.Context(), body.Token, body.Password); err != nil {
		fail(w, err)
		return
	}
	message(w, "Password has been reset successfully. You can now log in.")
}

// verifyEmail takes its token from the query string because it is opened by
// clicking a link in an email, not by an XHR that could set a body.
func (c *AuthController) verifyEmail(w http.ResponseWriter, r *http.Request) {
	if err := c.auth.VerifyEmailByToken(r.Context(), queryParam(r, "token")); err != nil {
		fail(w, err)
		return
	}
	message(w, "Email verified successfully. You can now log in.")
}

func (c *AuthController) verifyEmailByCode(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email string `json:"email"`
		Code  string `json:"code"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}
	if err := c.auth.VerifyEmailByCode(r.Context(), body.Email, body.Code); err != nil {
		fail(w, err)
		return
	}
	message(w, "Email verified successfully. You can now log in.")
}

func (c *AuthController) resendVerification(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email string `json:"email"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}
	message(w, c.auth.ResendVerification(r.Context(), body.Email))
}
