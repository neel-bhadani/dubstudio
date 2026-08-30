package services

import (
	"context"
	"errors"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/platform/auth"
	"github.com/bhada/dubstudio/backend/internal/platform/hash"
	"github.com/bhada/dubstudio/backend/internal/platform/mailer"
	"github.com/bhada/dubstudio/backend/internal/repositories"
	"github.com/bhada/dubstudio/backend/internal/views"
)

const (
	verificationTTL = 15 * time.Minute
	resetTTL        = time.Hour
	minPassword     = 6
)

type AuthService struct {
	repos  *repositories.Set
	mail   *mailer.Mailer
	secret string
}

func NewAuthService(r *repositories.Set, m *mailer.Mailer, secret string) *AuthService {
	return &AuthService{repos: r, mail: m, secret: secret}
}

// Session is what the client gets after register or login.
type Session struct {
	Message       string     `json:"message"`
	Token         string     `json:"token"`
	User          views.User `json:"user"`
	EmailVerified bool       `json:"emailVerified"`
}

type RegisterInput struct {
	FirstName string
	LastName  string
	Username  string
	Email     string
	Password  string
}

func (s *AuthService) Register(ctx context.Context, in RegisterInput) (*Session, error) {
	in.Email = normalizeEmail(in.Email)
	in.Username = strings.TrimSpace(in.Username)

	if err := validateRegistration(in); err != nil {
		return nil, err
	}

	taken, err := s.repos.Users.TakenBy(ctx, primitive.NilObjectID, in.Username, in.Email)
	if err != nil {
		return nil, internalErr("Could not check that email and username.", err)
	}
	if taken {
		return nil, apierr.Conflict("Email or username already in use.")
	}

	hashed, err := hash.Password(in.Password)
	if err != nil {
		return nil, internalErr("Could not create your account.", err)
	}

	user := &models.User{
		FirstName: strings.TrimSpace(in.FirstName),
		LastName:  strings.TrimSpace(in.LastName),
		Username:  in.Username,
		Email:     in.Email,
		Password:  hashed,
		Role:      models.RoleUser,
	}
	if err := s.repos.Users.Create(ctx, user); err != nil {
		// The unique indexes are the real guard against a concurrent signup
		// slipping past the check above; this is where that lands.
		if errors.Is(err, repositories.ErrDuplicate) {
			return nil, apierr.Conflict("Email or username already in use.")
		}
		return nil, internalErr("Could not create your account.", err)
	}

	s.issueVerification(ctx, user)

	token, err := auth.Issue(s.secret, user.ID.Hex())
	if err != nil {
		return nil, internalErr("Could not sign you in.", err)
	}
	return &Session{
		Message: "Account created. Please verify your email.",
		Token:   token,
		User:    views.NewUser(user),
	}, nil
}

func (s *AuthService) Login(ctx context.Context, identifier, password string) (*Session, error) {
	identifier = strings.TrimSpace(identifier)
	if identifier == "" || password == "" {
		return nil, apierr.BadRequest("All fields are required.")
	}

	user, err := s.repos.Users.ByIdentifier(ctx, identifier)
	if errors.Is(err, repositories.ErrNotFound) {
		// Same message and same work either way: a distinct "no such user"
		// reply turns the login form into an account enumerator.
		return nil, apierr.Unauthorized("Invalid credentials.")
	}
	if err != nil {
		return nil, internalErr("Could not sign you in.", err)
	}
	if !hash.ComparePassword(user.Password, password) {
		return nil, apierr.Unauthorized("Invalid credentials.")
	}

	if !user.EmailVerified {
		s.issueVerification(ctx, user)
	}

	token, err := auth.Issue(s.secret, user.ID.Hex())
	if err != nil {
		return nil, internalErr("Could not sign you in.", err)
	}

	message := "Login successful."
	if !user.EmailVerified {
		message = "Please verify your email."
	}
	return &Session{
		Message:       message,
		Token:         token,
		User:          views.NewUser(user),
		EmailVerified: user.EmailVerified,
	}, nil
}

func (s *AuthService) Me(ctx context.Context, userID primitive.ObjectID) (*views.User, error) {
	user, err := s.repos.Users.ByID(ctx, userID)
	if err != nil {
		return nil, wrap(err, "User not found.")
	}
	v := views.NewUser(user)
	return &v, nil
}

type ProfileInput struct {
	FirstName *string
	LastName  *string
	Username  *string
	Email     *string
}

// UpdateProfile applies only the fields that were sent. Changing the email
// clears the verified flag and sends a fresh verification, because the new
// address has not been proven to belong to anyone.
func (s *AuthService) UpdateProfile(ctx context.Context, userID primitive.ObjectID, in ProfileInput) (*views.User, error) {
	set := bson.M{}
	username, email := "", ""

	if in.FirstName != nil {
		set["first_name"] = strings.TrimSpace(*in.FirstName)
	}
	if in.LastName != nil {
		set["last_name"] = strings.TrimSpace(*in.LastName)
	}
	if in.Username != nil {
		username = strings.TrimSpace(*in.Username)
		if username == "" {
			return nil, apierr.BadRequest("Username cannot be empty.")
		}
		set["username"] = username
	}
	if in.Email != nil {
		email = normalizeEmail(*in.Email)
		if !looksLikeEmail(email) {
			return nil, apierr.BadRequest("That doesn't look like a valid email address.")
		}
		set["email"] = email
		set["emailVerified"] = false
	}
	if len(set) == 0 {
		return nil, apierr.BadRequest("No fields to update.")
	}

	if username != "" || email != "" {
		taken, err := s.repos.Users.TakenBy(ctx, userID, username, email)
		if err != nil {
			return nil, internalErr("Could not check that email and username.", err)
		}
		if taken {
			return nil, apierr.Conflict("Username or email already in use.")
		}
	}

	user, err := s.repos.Users.Update(ctx, userID, set)
	if err != nil {
		if errors.Is(err, repositories.ErrDuplicate) {
			return nil, apierr.Conflict("Username or email already in use.")
		}
		return nil, wrap(err, "User not found.")
	}

	if email != "" {
		s.issueVerification(ctx, user)
	}

	v := views.NewUser(user)
	return &v, nil
}

func (s *AuthService) ChangePassword(ctx context.Context, userID primitive.ObjectID, current, next string) error {
	if current == "" || next == "" {
		return apierr.BadRequest("All fields are required.")
	}
	if len(next) < minPassword {
		return apierr.BadRequest("Password must be at least 6 characters.")
	}

	user, err := s.repos.Users.ByID(ctx, userID)
	if err != nil {
		return wrap(err, "User not found.")
	}
	if !hash.ComparePassword(user.Password, current) {
		return apierr.Unauthorized("Current password is incorrect.")
	}

	hashed, err := hash.Password(next)
	if err != nil {
		return internalErr("Could not update your password.", err)
	}
	return wrap(s.repos.Users.SetPassword(ctx, userID, hashed), "User not found.")
}

// DeleteAccount removes the user and everything that belongs to them.
//
// The Node version deleted only the user document, which left jobs, invoices
// and subscriptions pointing at an id that no longer resolved — and left the
// job's files on disk forever.
func (s *AuthService) DeleteAccount(ctx context.Context, userID primitive.ObjectID, purge func(context.Context, primitive.ObjectID)) error {
	if err := s.repos.Users.Delete(ctx, userID); err != nil {
		return wrap(err, "User not found.")
	}
	if purge != nil {
		purge(ctx, userID)
	}
	return nil
}

// ForgotPassword always reports the same thing, whether or not the address is
// registered — the reply is otherwise a way to test which emails have accounts.
func (s *AuthService) ForgotPassword(ctx context.Context, email string) string {
	const reply = "If an account exists with that email, a reset link has been sent."

	user, err := s.repos.Users.ByEmail(ctx, normalizeEmail(email))
	if err != nil {
		return reply
	}
	raw, digest, err := hash.Token()
	if err != nil {
		return reply
	}
	if err := s.repos.Users.SetResetToken(ctx, user.ID, digest, time.Now().UTC().Add(resetTTL)); err != nil {
		return reply
	}
	s.mail.SendPasswordReset(user.Email, raw)
	return reply
}

func (s *AuthService) ResetPassword(ctx context.Context, rawToken, password string) error {
	if rawToken == "" || password == "" {
		return apierr.BadRequest("Token and password are required.")
	}
	if len(password) < minPassword {
		return apierr.BadRequest("Password must be at least 6 characters.")
	}

	user, err := s.repos.Users.ByResetToken(ctx, hash.Digest(rawToken))
	if errors.Is(err, repositories.ErrNotFound) {
		return apierr.BadRequest("Invalid or expired reset token.")
	}
	if err != nil {
		return internalErr("Could not reset your password.", err)
	}

	hashed, err := hash.Password(password)
	if err != nil {
		return internalErr("Could not reset your password.", err)
	}
	// SetPassword clears the reset token in the same write, so the link in the
	// inbox stops working the moment it is used.
	return internalErr("Could not reset your password.", s.repos.Users.SetPassword(ctx, user.ID, hashed))
}

func (s *AuthService) VerifyEmailByToken(ctx context.Context, rawToken string) error {
	if rawToken == "" {
		return apierr.BadRequest("Token is required.")
	}
	user, err := s.repos.Users.ByVerificationToken(ctx, hash.Digest(rawToken))
	if errors.Is(err, repositories.ErrNotFound) {
		return apierr.BadRequest("Invalid or expired verification link.")
	}
	if err != nil {
		return internalErr("Could not verify your email.", err)
	}
	return internalErr("Could not verify your email.", s.repos.Users.MarkVerified(ctx, user.ID))
}

func (s *AuthService) VerifyEmailByCode(ctx context.Context, email, code string) error {
	if email == "" || code == "" {
		return apierr.BadRequest("Email and code are required.")
	}
	user, err := s.repos.Users.ByVerificationCode(ctx, normalizeEmail(email), strings.TrimSpace(code))
	if errors.Is(err, repositories.ErrNotFound) {
		return apierr.BadRequest("Invalid or expired verification code.")
	}
	if err != nil {
		return internalErr("Could not verify your email.", err)
	}
	return internalErr("Could not verify your email.", s.repos.Users.MarkVerified(ctx, user.ID))
}

// ResendVerification, like ForgotPassword, never reveals whether the address
// is registered.
func (s *AuthService) ResendVerification(ctx context.Context, email string) string {
	const reply = "If an account exists with that email, a new verification has been sent."

	user, err := s.repos.Users.ByEmail(ctx, normalizeEmail(email))
	if err != nil {
		return reply
	}
	if user.EmailVerified {
		return "Email is already verified."
	}
	s.issueVerification(ctx, user)
	return reply
}

// issueVerification mints a fresh token and code, stores their digest, and
// mails them. Failures are swallowed on purpose: an unreachable SMTP server
// must not turn a successful signup into a 500, and mailer already logs the
// link so an operator can recover it.
func (s *AuthService) issueVerification(ctx context.Context, user *models.User) {
	raw, digest, err := hash.Token()
	if err != nil {
		return
	}
	code, err := hash.Code()
	if err != nil {
		return
	}
	if err := s.repos.Users.SetVerification(ctx, user.ID, digest, code, time.Now().UTC().Add(verificationTTL)); err != nil {
		return
	}
	s.mail.SendVerification(user.Email, user.FirstName, raw, code)
}

func validateRegistration(in RegisterInput) error {
	if strings.TrimSpace(in.FirstName) == "" || strings.TrimSpace(in.LastName) == "" ||
		in.Username == "" || in.Email == "" || in.Password == "" {
		return apierr.BadRequest("All fields are required.")
	}
	if !looksLikeEmail(in.Email) {
		return apierr.BadRequest("That doesn't look like a valid email address.")
	}
	if len(in.Password) < minPassword {
		return apierr.BadRequest("Password must be at least 6 characters.")
	}
	return nil
}

func normalizeEmail(e string) string { return strings.ToLower(strings.TrimSpace(e)) }

// looksLikeEmail is a shape check, not validation — the only real proof that
// an address works is the verification mail that follows.
func looksLikeEmail(e string) bool {
	at := strings.IndexByte(e, '@')
	if at <= 0 || at == len(e)-1 {
		return false
	}
	domain := e[at+1:]
	return strings.Contains(domain, ".") && !strings.HasSuffix(domain, ".") && !strings.ContainsAny(e, " \t")
}
