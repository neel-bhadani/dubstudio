package routes_test

import (
	"bytes"
	"net/http"
	"testing"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
)

func TestHealth(t *testing.T) {
	e := newEnv(t)

	res := e.get("/api/health", "")
	assertStatus(t, res, http.StatusOK)

	var body struct {
		Status    string `json:"status"`
		WSClients int    `json:"wsClients"`
	}
	res.decode(t, &body)
	if body.Status != "OK" {
		t.Fatalf("status = %q, want OK", body.Status)
	}
}

func TestRegister(t *testing.T) {
	e := newEnv(t)

	valid := map[string]string{
		"firstName": "Ada", "lastName": "Lovelace",
		"username": "ada", "email": "ada@example.com", "password": "analytical",
	}

	t.Run("creates an account and returns a usable token", func(t *testing.T) {
		res := e.post("/api/auth/register", "", valid)
		assertStatus(t, res, http.StatusCreated)

		var body struct {
			Token string `json:"token"`
			User  struct {
				Email         string `json:"email"`
				Role          string `json:"role"`
				EmailVerified bool   `json:"emailVerified"`
			} `json:"user"`
		}
		res.decode(t, &body)

		if body.Token == "" {
			t.Fatal("no token issued")
		}
		if body.User.Role != models.RoleUser {
			t.Fatalf("role = %q, want %q", body.User.Role, models.RoleUser)
		}
		if body.User.EmailVerified {
			t.Fatal("a fresh account must not be marked verified")
		}
		// The token has to actually work, not merely be non-empty.
		assertStatus(t, e.get("/api/auth/me", body.Token), http.StatusOK)
	})

	t.Run("never returns the password hash", func(t *testing.T) {
		res := e.post("/api/auth/register", "", map[string]string{
			"firstName": "Grace", "lastName": "Hopper",
			"username": "grace", "email": "grace@example.com", "password": "nanoseconds",
		})
		assertStatus(t, res, http.StatusCreated)
		for _, leak := range []string{"password", "nanoseconds", "$2a$"} {
			if bytesContain(res.Body, leak) {
				t.Fatalf("response leaked %q\nbody: %s", leak, res.Body)
			}
		}
	})

	t.Run("rejects a duplicate email", func(t *testing.T) {
		dup := map[string]string{
			"firstName": "Ada", "lastName": "L",
			"username": "ada-two", "email": "ada@example.com", "password": "analytical",
		}
		assertStatus(t, e.post("/api/auth/register", "", dup), http.StatusConflict)
	})

	t.Run("rejects a duplicate username", func(t *testing.T) {
		dup := map[string]string{
			"firstName": "Ada", "lastName": "L",
			"username": "ada", "email": "ada-two@example.com", "password": "analytical",
		}
		assertStatus(t, e.post("/api/auth/register", "", dup), http.StatusConflict)
	})

	t.Run("rejects bad input", func(t *testing.T) {
		cases := map[string]map[string]string{
			"missing fields":  {"email": "x@example.com", "password": "longenough"},
			"malformed email": {"firstName": "A", "lastName": "B", "username": "u1", "email": "not-an-email", "password": "longenough"},
			"short password":  {"firstName": "A", "lastName": "B", "username": "u2", "email": "u2@example.com", "password": "abc"},
		}
		for name, body := range cases {
			t.Run(name, func(t *testing.T) {
				assertStatus(t, e.post("/api/auth/register", "", body), http.StatusBadRequest)
			})
		}
	})
}

func TestLogin(t *testing.T) {
	e := newEnv(t)

	signup := map[string]string{
		"firstName": "Alan", "lastName": "Turing",
		"username": "alan", "email": "alan@example.com", "password": "enigma-machine",
	}
	assertStatus(t, e.post("/api/auth/register", "", signup), http.StatusCreated)

	t.Run("accepts an email", func(t *testing.T) {
		res := e.post("/api/auth/login", "", map[string]string{
			"identifier": "alan@example.com", "password": "enigma-machine",
		})
		assertStatus(t, res, http.StatusOK)
	})

	t.Run("accepts a username", func(t *testing.T) {
		res := e.post("/api/auth/login", "", map[string]string{
			"identifier": "alan", "password": "enigma-machine",
		})
		assertStatus(t, res, http.StatusOK)
	})

	t.Run("rejects a wrong password", func(t *testing.T) {
		res := e.post("/api/auth/login", "", map[string]string{
			"identifier": "alan@example.com", "password": "wrong",
		})
		assertStatus(t, res, http.StatusUnauthorized)
	})

	t.Run("does not reveal whether an account exists", func(t *testing.T) {
		// An unknown account and a wrong password must be indistinguishable,
		// or the login form becomes an account enumerator.
		unknown := e.post("/api/auth/login", "", map[string]string{
			"identifier": "nobody@example.com", "password": "whatever",
		})
		wrongPass := e.post("/api/auth/login", "", map[string]string{
			"identifier": "alan@example.com", "password": "whatever",
		})
		assertStatus(t, unknown, http.StatusUnauthorized)
		if unknown.message(t) != wrongPass.message(t) {
			t.Fatalf("distinguishable replies: unknown=%q wrong-password=%q",
				unknown.message(t), wrongPass.message(t))
		}
	})
}

func TestAuthenticationIsEnforced(t *testing.T) {
	e := newEnv(t)

	t.Run("no token", func(t *testing.T) {
		assertStatus(t, e.get("/api/auth/me", ""), http.StatusUnauthorized)
	})

	t.Run("garbage token", func(t *testing.T) {
		assertStatus(t, e.get("/api/auth/me", "not.a.jwt"), http.StatusUnauthorized)
	})

	t.Run("token for a deleted account", func(t *testing.T) {
		// Sessions are checked against the database, not just the signature,
		// so deleting an account revokes its week-long token immediately.
		c := e.register(t)
		assertStatus(t, e.get("/api/auth/me", c.Token), http.StatusOK)

		if err := e.app.Repos.Users.Delete(e.ctx, c.ID); err != nil {
			t.Fatalf("delete user: %v", err)
		}
		assertStatus(t, e.get("/api/auth/me", c.Token), http.StatusUnauthorized)
	})

	t.Run("every protected route", func(t *testing.T) {
		id := primitive.NewObjectID().Hex()
		for _, path := range []string{
			"/api/auth/me", "/api/jobs", "/api/billing/plans", "/api/billing/subscription",
			"/api/billing/invoices", "/api/voices", "/api/languages",
			"/api/notifications", "/api/notifications/unread-count",
			"/api/chat/my", "/api/admin/stats", "/api/jobs/" + id,
		} {
			t.Run(path, func(t *testing.T) {
				assertStatus(t, e.get(path, ""), http.StatusUnauthorized)
			})
		}
	})
}

func TestProfile(t *testing.T) {
	e := newEnv(t)
	c := e.verifiedUser(t)

	t.Run("updates names", func(t *testing.T) {
		res := e.put("/api/auth/profile", c.Token, map[string]any{
			"firstName": "Renamed", "lastName": "Person",
		})
		assertStatus(t, res, http.StatusOK)

		var body struct {
			User struct {
				FirstName string `json:"firstName"`
			} `json:"user"`
		}
		res.decode(t, &body)
		if body.User.FirstName != "Renamed" {
			t.Fatalf("firstName = %q, want Renamed", body.User.FirstName)
		}
	})

	t.Run("changing the email un-verifies it", func(t *testing.T) {
		// The new address has not been proven to belong to anyone, so the
		// verified flag cannot survive the change.
		res := e.put("/api/auth/profile", c.Token, map[string]any{
			"email": "moved@example.com",
		})
		assertStatus(t, res, http.StatusOK)

		var body struct {
			User struct {
				Email         string `json:"email"`
				EmailVerified bool   `json:"emailVerified"`
			} `json:"user"`
		}
		res.decode(t, &body)
		if body.User.Email != "moved@example.com" {
			t.Fatalf("email = %q, want moved@example.com", body.User.Email)
		}
		if body.User.EmailVerified {
			t.Fatal("email stayed verified after being changed")
		}
	})

	t.Run("rejects an email another account holds", func(t *testing.T) {
		other := e.register(t)
		res := e.put("/api/auth/profile", c.Token, map[string]any{"email": other.Email})
		assertStatus(t, res, http.StatusConflict)
	})

	t.Run("rejects an empty update", func(t *testing.T) {
		assertStatus(t, e.put("/api/auth/profile", c.Token, map[string]any{}), http.StatusBadRequest)
	})
}

func TestChangePassword(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)

	t.Run("rejects a wrong current password", func(t *testing.T) {
		res := e.put("/api/auth/password", c.Token, map[string]string{
			"currentPassword": "not-it", "newPassword": "brand-new-secret",
		})
		assertStatus(t, res, http.StatusUnauthorized)
	})

	t.Run("rejects a short new password", func(t *testing.T) {
		res := e.put("/api/auth/password", c.Token, map[string]string{
			"currentPassword": "correct-horse", "newPassword": "abc",
		})
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("changes the password and the old one stops working", func(t *testing.T) {
		res := e.put("/api/auth/password", c.Token, map[string]string{
			"currentPassword": "correct-horse", "newPassword": "brand-new-secret",
		})
		assertStatus(t, res, http.StatusOK)

		assertStatus(t, e.post("/api/auth/login", "", map[string]string{
			"identifier": c.Email, "password": "correct-horse",
		}), http.StatusUnauthorized)

		assertStatus(t, e.post("/api/auth/login", "", map[string]string{
			"identifier": c.Email, "password": "brand-new-secret",
		}), http.StatusOK)
	})
}

func TestEmailVerification(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)

	// The code is emailed, never returned by the API, so the test reads it
	// from the row the registration wrote.
	var stored struct {
		Code string `bson:"verificationCode"`
	}
	if err := e.app.DB.Users().FindOne(e.ctx, bson.M{"_id": c.ID}).Decode(&stored); err != nil {
		t.Fatalf("read verification code: %v", err)
	}
	if stored.Code == "" {
		t.Fatal("registration stored no verification code")
	}

	t.Run("rejects a wrong code", func(t *testing.T) {
		res := e.post("/api/auth/verify-email/code", "", map[string]string{
			"email": c.Email, "code": "000000",
		})
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("accepts the right code", func(t *testing.T) {
		res := e.post("/api/auth/verify-email/code", "", map[string]string{
			"email": c.Email, "code": stored.Code,
		})
		assertStatus(t, res, http.StatusOK)

		me := e.get("/api/auth/me", c.Token)
		var body struct {
			User struct {
				EmailVerified bool `json:"emailVerified"`
			} `json:"user"`
		}
		me.decode(t, &body)
		if !body.User.EmailVerified {
			t.Fatal("account is still unverified after a correct code")
		}
	})

	t.Run("the code cannot be replayed", func(t *testing.T) {
		// Verification clears the code in the same write that sets the flag.
		res := e.post("/api/auth/verify-email/code", "", map[string]string{
			"email": c.Email, "code": stored.Code,
		})
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("a bad link token is rejected", func(t *testing.T) {
		assertStatus(t, e.get("/api/auth/verify-email?token=nonsense", ""), http.StatusBadRequest)
	})

	t.Run("resend does not reveal whether an account exists", func(t *testing.T) {
		known := e.post("/api/auth/resend-verification", "", map[string]string{"email": "nobody@example.com"})
		assertStatus(t, known, http.StatusOK)
	})
}

func TestPasswordReset(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)

	t.Run("an unknown address gets the same reply", func(t *testing.T) {
		known := e.post("/api/auth/forgot-password", "", map[string]string{"email": c.Email})
		unknown := e.post("/api/auth/forgot-password", "", map[string]string{"email": "nobody@example.com"})
		assertStatus(t, known, http.StatusOK)
		assertStatus(t, unknown, http.StatusOK)
		if known.message(t) != unknown.message(t) {
			t.Fatal("forgot-password reveals whether an account exists")
		}
	})

	t.Run("rejects an invalid token", func(t *testing.T) {
		res := e.post("/api/auth/reset-password", "", map[string]string{
			"token": "nonsense", "password": "a-new-password",
		})
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("logout is accepted", func(t *testing.T) {
		// The token is stateless, so this is a client-side operation with a
		// server endpoint for symmetry.
		assertStatus(t, e.post("/api/auth/logout", c.Token, nil), http.StatusOK)
	})
}

func TestDeleteAccount(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	e.subscribe(t, c, 5)
	job := e.createJob(t, c)

	assertStatus(t, e.del("/api/auth/account", c.Token), http.StatusOK)

	t.Run("the session stops working", func(t *testing.T) {
		assertStatus(t, e.get("/api/auth/me", c.Token), http.StatusUnauthorized)
	})

	t.Run("the account's data goes with it", func(t *testing.T) {
		// The Node version deleted only the user document, leaving jobs,
		// invoices and subscriptions pointing at an id that no longer
		// resolved — and the job's files on disk forever.
		n, err := e.app.DB.Jobs().CountDocuments(e.ctx, bson.M{"userId": c.ID})
		if err != nil {
			t.Fatalf("count jobs: %v", err)
		}
		if n != 0 {
			t.Fatalf("%d jobs survived the account", n)
		}

		dir := e.app.Store.JobDir(job.ID.Hex())
		if pathExists(dir) {
			t.Fatalf("job workspace %s survived the account", dir)
		}

		subs, err := e.app.DB.Subscriptions().CountDocuments(e.ctx, bson.M{"userId": c.ID})
		if err != nil {
			t.Fatalf("count subscriptions: %v", err)
		}
		if subs != 0 {
			t.Fatalf("%d subscriptions survived the account", subs)
		}
	})
}

func TestUnknownRoutes(t *testing.T) {
	e := newEnv(t)

	t.Run("unknown path is a JSON 404", func(t *testing.T) {
		res := e.get("/api/nope", "")
		assertStatus(t, res, http.StatusNotFound)
		if res.message(t) == "" {
			t.Fatalf("404 had no message\nbody: %s", res.Body)
		}
	})

	t.Run("wrong method is a JSON 405", func(t *testing.T) {
		res := e.del("/api/health", "")
		assertStatus(t, res, http.StatusMethodNotAllowed)
	})

	t.Run("malformed json is a 400", func(t *testing.T) {
		res := e.do(http.MethodPost, "/api/auth/login", "", nil)
		assertStatus(t, res, http.StatusBadRequest)
	})
}

func bytesContain(haystack []byte, needle string) bool {
	return bytes.Contains(haystack, []byte(needle))
}
