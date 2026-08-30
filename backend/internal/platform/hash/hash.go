// Package hash holds the two one-way transforms the app relies on: bcrypt for
// passwords, and SHA-256 for the single-use tokens that go out in emails.
//
// They are deliberately different. A password hash must be slow and salted;
// an email token is already high-entropy, so it only needs to be unguessable
// in the database — and it must hash deterministically, because the lookup is
// "find the row whose stored digest equals this".
package hash

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math/big"

	"golang.org/x/crypto/bcrypt"
)

// Cost matches the Node backend's SALT_ROUNDS, so password hashes written by
// the old stack still verify.
const Cost = 10

func Password(plain string) (string, error) {
	b, err := bcrypt.GenerateFromPassword([]byte(plain), Cost)
	if err != nil {
		return "", fmt.Errorf("hash password: %w", err)
	}
	return string(b), nil
}

// ComparePassword reports whether plain matches the stored hash. It returns a
// bool rather than an error because "wrong password" is not exceptional, and
// every caller would otherwise have to distinguish it from a real failure.
func ComparePassword(hashed, plain string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hashed), []byte(plain)) == nil
}

// Token returns a random token and its digest. The raw half goes in the email
// and is never stored; the digest is what lands in the database, so a leaked
// database dump doesn't hand out working reset links.
func Token() (raw, digest string, err error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", "", fmt.Errorf("generate token: %w", err)
	}
	raw = hex.EncodeToString(b)
	return raw, Digest(raw), nil
}

// Digest is the lookup key for a raw token.
func Digest(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

// Code returns a six-digit verification code, drawn from crypto/rand rather
// than math/rand — these are credentials, however short-lived.
func Code() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(900000))
	if err != nil {
		return "", fmt.Errorf("generate code: %w", err)
	}
	return fmt.Sprintf("%06d", n.Int64()+100000), nil
}
