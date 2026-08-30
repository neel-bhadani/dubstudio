package auth

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// TokenTTL matches the lifetime the Node backend issued.
const TokenTTL = 7 * 24 * time.Hour

// Issue mints a token carrying the user id in `sub`. Keeping that claim name
// means tokens already in the wild stay valid across the Node -> Go cutover.
func Issue(secret, userID string) (string, error) {
	now := time.Now()
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.RegisteredClaims{
		Subject:   userID,
		IssuedAt:  jwt.NewNumericDate(now),
		ExpiresAt: jwt.NewNumericDate(now.Add(TokenTTL)),
	})
	return tok.SignedString([]byte(secret))
}

// Verify returns the user id from a signed token, or an error.
func Verify(secret, token string) (string, error) {
	claims := &jwt.RegisteredClaims{}
	parsed, err := jwt.ParseWithClaims(token, claims, func(t *jwt.Token) (any, error) {
		// Reject anything that isn't HMAC — without this check a token
		// signed with alg=none would be accepted.
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method %v", t.Header["alg"])
		}
		return []byte(secret), nil
	})
	if err != nil {
		return "", err
	}
	if !parsed.Valid || claims.Subject == "" {
		return "", fmt.Errorf("token has no subject")
	}
	return claims.Subject, nil
}

// Extract pulls a raw token from a request: Authorization header first, then
// the ?token= query param. The query fallback exists because <video> and
// <audio> elements can't send custom headers when streaming.
func Extract(r *http.Request) string {
	if h := r.Header.Get("Authorization"); strings.HasPrefix(h, "Bearer ") {
		return strings.TrimSpace(strings.TrimPrefix(h, "Bearer "))
	}
	return r.URL.Query().Get("token")
}
