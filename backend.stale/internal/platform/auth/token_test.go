package auth

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

const secret = "8f1e2a9c4b7d6f3a0e5c1b8d9f2a4e7c"

func TestRoundTrip(t *testing.T) {
	const id = "652f1a9c4b7d6f3a0e5c1b8d"
	tok, err := Issue(secret, id)
	if err != nil {
		t.Fatalf("Issue: %v", err)
	}
	got, err := Verify(secret, tok)
	if err != nil {
		t.Fatalf("Verify: %v", err)
	}
	if got != id {
		t.Fatalf("subject = %q, want %q", got, id)
	}
}

// A token in the exact shape jsonwebtoken.sign({sub}, secret, {expiresIn})
// emits must still verify here, or every logged-in user is signed out at the
// Node -> Go cutover.
//
// Header {"alg":"HS256","typ":"JWT"} over
// {"sub":"652f1a9c4b7d6f3a0e5c1b8d","iat":1735689600,"exp":4102444800},
// HMAC-SHA256 signed with `secret`.
func TestVerifiesNodeIssuedToken(t *testing.T) {
	const nodeToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
		"eyJzdWIiOiI2NTJmMWE5YzRiN2Q2ZjNhMGU1YzFiOGQiLCJpYXQiOjE3MzU2ODk2MDAsImV4cCI6NDEwMjQ0NDgwMH0." +
		"CoNOcxGAbdw8C7qMuUUYlx0cLhYcKpTvEKDIjlw2CQo"

	got, err := Verify(secret, nodeToken)
	if err != nil {
		t.Fatalf("Node-issued token rejected: %v", err)
	}
	if want := "652f1a9c4b7d6f3a0e5c1b8d"; got != want {
		t.Fatalf("subject = %q, want %q", got, want)
	}
}

// A tampered payload must not survive, even with a well-formed header.
func TestRejectsTamperedPayload(t *testing.T) {
	const tampered = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
		"eyJzdWIiOiJhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWEiLCJpYXQiOjE3MzU2ODk2MDAsImV4cCI6NDEwMjQ0NDgwMH0." +
		"CoNOcxGAbdw8C7qMuUUYlx0cLhYcKpTvEKDIjlw2CQo"

	if _, err := Verify(secret, tampered); err == nil {
		t.Fatal("a token with a swapped subject was accepted")
	}
}

func TestRejectsWrongSecret(t *testing.T) {
	tok, err := Issue(secret, "652f1a9c4b7d6f3a0e5c1b8d")
	if err != nil {
		t.Fatalf("Issue: %v", err)
	}
	if _, err := Verify("a-different-secret", tok); err == nil {
		t.Fatal("expected verification against the wrong secret to fail")
	}
}

// alg=none is the classic JWT bypass: strip the signature, set the algorithm
// to none, and a naive parser accepts it.
func TestRejectsAlgNone(t *testing.T) {
	const algNone = "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0." +
		"eyJzdWIiOiI2NTJmMWE5YzRiN2Q2ZjNhMGU1YzFiOGQifQ."
	if _, err := Verify(secret, algNone); err == nil {
		t.Fatal("alg=none token was accepted")
	}
}

func TestExtract(t *testing.T) {
	cases := []struct {
		name string
		set  func(*http.Request)
		want string
	}{
		{"bearer header", func(r *http.Request) {
			r.Header.Set("Authorization", "Bearer abc123")
		}, "abc123"},
		{"query fallback", func(r *http.Request) {
			r.URL.RawQuery = "token=xyz789"
		}, "xyz789"},
		{"header wins over query", func(r *http.Request) {
			r.Header.Set("Authorization", "Bearer header-token")
			r.URL.RawQuery = "token=query-token"
		}, "header-token"},
		{"no token", func(r *http.Request) {}, ""},
		{"non-bearer scheme falls through to query", func(r *http.Request) {
			r.Header.Set("Authorization", "Basic dXNlcjpwYXNz")
		}, ""},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := httptest.NewRequest(http.MethodGet, "/api/jobs", nil)
			tc.set(r)
			if got := Extract(r); got != tc.want {
				t.Fatalf("Extract() = %q, want %q", got, tc.want)
			}
		})
	}
}
