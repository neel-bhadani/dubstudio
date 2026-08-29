package routes_test

// The suite drives the assembled router over httptest, so every request
// travels the real path: middleware → controller → service → repository →
// MongoDB. Nothing is stubbed.
//
// That choice is deliberate. The interesting failures in this codebase live in
// the queries themselves — the atomic `$expr` credit claim, the ownership
// scoping that makes a stranger's id a 404, the unique indexes that catch a
// racing signup. A fake repository would exercise none of them.
//
// Each test gets its own database and its own artifact directory, so tests are
// independent and can run in any order.

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"os"
	"testing"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/app"
	"github.com/bhada/dubstudio/backend/internal/config"
	"github.com/bhada/dubstudio/backend/internal/models"
)

// mongoURI is the throwaway server the suite runs against. Without it there is
// nothing meaningful to assert, so the tests skip rather than pass vacuously.
func mongoURI(t *testing.T) string {
	t.Helper()
	uri := os.Getenv("MONGO_TEST_URI")
	if uri == "" {
		t.Skip("MONGO_TEST_URI not set; skipping integration tests")
	}
	return uri
}

type env struct {
	t     *testing.T
	app   *app.App
	ctx   context.Context
	admin credentials
}

type credentials struct {
	Token string
	ID    primitive.ObjectID
	Email string
}

// newEnv builds a complete server against a fresh database.
func newEnv(t *testing.T) *env {
	t.Helper()
	base := mongoURI(t)

	// A per-test database name, so a failing test cannot leave state that
	// makes the next one fail for the wrong reason.
	dbName := fmt.Sprintf("dubstudio_test_%s", primitive.NewObjectID().Hex())
	uri := fmt.Sprintf("%s/%s", base, dbName)

	cfg := &config.Config{
		Port:      "0",
		MongoURI:  uri,
		JWTSecret: "test-secret-not-used-anywhere-real",
		ClientURL: "http://localhost:3000",
		DataRoot:  t.TempDir(),
	}

	ctx := context.Background()
	application, err := app.New(ctx, cfg)
	if err != nil {
		t.Fatalf("app.New: %v", err)
	}

	t.Cleanup(func() {
		// Drop first, disconnect second: the reverse order leaves a database
		// per test behind on the server.
		if err := application.DB.DB.Drop(context.Background()); err != nil {
			t.Logf("drop test database: %v", err)
		}
		if err := application.Close(context.Background()); err != nil {
			t.Logf("close app: %v", err)
		}
	})

	return &env{t: t, app: application, ctx: ctx}
}

// ── requests ────────────────────────────────────────────────────────────

type response struct {
	Code int
	Body []byte
}

// decode unmarshals the response into dst, failing the test with the raw body
// when it can't — an unexpected error page is far easier to debug that way.
func (r response) decode(t *testing.T, dst any) {
	t.Helper()
	if err := json.Unmarshal(r.Body, dst); err != nil {
		t.Fatalf("decode response (%d): %v\nbody: %s", r.Code, err, r.Body)
	}
}

func (r response) message(t *testing.T) string {
	t.Helper()
	var body struct {
		Message string `json:"message"`
	}
	r.decode(t, &body)
	return body.Message
}

func (e *env) do(method, path, token string, body any) response {
	e.t.Helper()

	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			e.t.Fatalf("marshal request: %v", err)
		}
		reader = bytes.NewReader(raw)
	}

	req := httptest.NewRequest(method, path, reader)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}

	rec := httptest.NewRecorder()
	e.app.Handler.ServeHTTP(rec, req)
	return response{Code: rec.Code, Body: rec.Body.Bytes()}
}

func (e *env) get(path, token string) response { return e.do(http.MethodGet, path, token, nil) }
func (e *env) del(path, token string) response { return e.do(http.MethodDelete, path, token, nil) }
func (e *env) post(path, token string, body any) response {
	return e.do(http.MethodPost, path, token, body)
}
func (e *env) put(path, token string, body any) response {
	return e.do(http.MethodPut, path, token, body)
}

// upload posts a multipart job creation with a small dummy media file.
func (e *env) upload(token, filename string, fields map[string]string) response {
	e.t.Helper()

	var buf bytes.Buffer
	form := multipart.NewWriter(&buf)
	for k, v := range fields {
		if err := form.WriteField(k, v); err != nil {
			e.t.Fatalf("write field %s: %v", k, err)
		}
	}
	part, err := form.CreateFormFile("file", filename)
	if err != nil {
		e.t.Fatalf("create form file: %v", err)
	}
	// The API never decodes the media, so a few bytes stand in for a real one.
	if _, err := part.Write([]byte("not really a video, but it is bytes")); err != nil {
		e.t.Fatalf("write file part: %v", err)
	}
	if err := form.Close(); err != nil {
		e.t.Fatalf("close form: %v", err)
	}

	req := httptest.NewRequest(http.MethodPost, "/api/jobs", &buf)
	req.Header.Set("Content-Type", form.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+token)

	rec := httptest.NewRecorder()
	e.app.Handler.ServeHTTP(rec, req)
	return response{Code: rec.Code, Body: rec.Body.Bytes()}
}

// ── fixtures ────────────────────────────────────────────────────────────

// Counters, not random suffixes: the first bytes of an ObjectID are a
// second-resolution timestamp, so two ids minted in the same second share a
// prefix — which made a truncated hex "unique" key collide.
var (
	userCounter int
	planCounter int
)

// register creates an account through the public API and returns its token,
// so the suite never fabricates a session the real flow couldn't produce.
func (e *env) register(t *testing.T) credentials {
	t.Helper()
	userCounter++
	email := fmt.Sprintf("user%d@example.com", userCounter)

	res := e.post("/api/auth/register", "", map[string]string{
		"firstName": "Test",
		"lastName":  "User",
		"username":  fmt.Sprintf("user%d", userCounter),
		"email":     email,
		"password":  "correct-horse",
	})
	if res.Code != http.StatusCreated {
		t.Fatalf("register: got %d, want 201\nbody: %s", res.Code, res.Body)
	}

	var body struct {
		Token string `json:"token"`
		User  struct {
			ID primitive.ObjectID `json:"id"`
		} `json:"user"`
	}
	res.decode(t, &body)
	return credentials{Token: body.Token, ID: body.User.ID, Email: email}
}

// promote makes an existing account an admin. It writes directly, because the
// only API that grants admin requires an admin to already exist.
func (e *env) promote(t *testing.T, c credentials) {
	t.Helper()
	if _, err := e.app.Repos.Users.Update(e.ctx, c.ID, bson.M{"role": models.RoleAdmin}); err != nil {
		t.Fatalf("promote to admin: %v", err)
	}
}

// adminUser returns a registered admin, created once per env.
func (e *env) adminUser(t *testing.T) credentials {
	t.Helper()
	if e.admin.Token != "" {
		return e.admin
	}
	c := e.register(t)
	e.promote(t, c)
	e.admin = c
	return c
}

// verifiedUser is a user whose email has been confirmed.
func (e *env) verifiedUser(t *testing.T) credentials {
	t.Helper()
	c := e.register(t)
	if err := e.app.Repos.Users.MarkVerified(e.ctx, c.ID); err != nil {
		t.Fatalf("mark verified: %v", err)
	}
	return c
}

// seedLanguage activates a dubbing target, which uploads are checked against.
func (e *env) seedLanguage(t *testing.T, code, name string) {
	t.Helper()
	if _, err := e.app.Repos.Languages.Upsert(e.ctx, name, code); err != nil {
		t.Fatalf("seed language: %v", err)
	}
}

// seedPlan creates a plan. episodes is the monthly credit allowance.
func (e *env) seedPlan(t *testing.T, key, name string, price float64, episodes int) *models.Plan {
	t.Helper()
	plan := &models.Plan{
		Key: key, Name: name, PriceMonthly: price,
		EpisodesPerMonth: episodes, ShowProfilesLimit: 10,
		Features: []string{"Everything in " + name}, IsActive: true,
	}
	if err := e.app.Repos.Plans.Create(e.ctx, plan); err != nil {
		t.Fatalf("seed plan: %v", err)
	}
	return plan
}

// subscribe puts a user on a plan with a given number of credits, without
// going through the billing endpoint — used where the test is about something
// else and a plan is only a precondition.
func (e *env) subscribe(t *testing.T, c credentials, credits int) {
	t.Helper()
	now := time.Now().UTC()
	planCounter++
	plan := e.seedPlan(t, fmt.Sprintf("test-plan-%d", planCounter), "Test Plan", 25, credits)

	_, err := e.app.Repos.Subscriptions.Upsert(e.ctx, c.ID, bson.M{
		"planId":                plan.ID,
		"status":                models.SubActive,
		"currentPeriodStart":    now,
		"currentPeriodEnd":      now.AddDate(0, 1, 0),
		"creditsUsedThisCycle":  0,
		"creditsLimitThisCycle": credits,
		"cancelAtPeriodEnd":     false,
	})
	if err != nil {
		t.Fatalf("subscribe: %v", err)
	}
}

// createJob is the common precondition: a subscribed user uploads one file.
func (e *env) createJob(t *testing.T, c credentials) *models.Job {
	t.Helper()
	e.seedLanguage(t, "ES", "Spanish")

	res := e.upload(c.Token, "episode.mp4", map[string]string{
		"title": "Episode One", "showName": "The Show", "language": "ES",
	})
	if res.Code != http.StatusCreated {
		t.Fatalf("create job: got %d, want 201\nbody: %s", res.Code, res.Body)
	}

	var body struct {
		Job *models.Job `json:"job"`
	}
	res.decode(t, &body)
	return body.Job
}

// ── assertions ──────────────────────────────────────────────────────────

func assertStatus(t *testing.T, res response, want int) {
	t.Helper()
	if res.Code != want {
		t.Fatalf("got status %d, want %d\nbody: %s", res.Code, want, res.Body)
	}
}

func pathExists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

// mustUpdateJob writes fields a test needs to simulate pipeline state the API
// itself never sets — a claimed lease, a failed stage, a completed run.
func mustUpdateJob(t *testing.T, e *env, id primitive.ObjectID, set bson.M) {
	t.Helper()
	if _, err := e.app.Repos.Jobs.Update(e.ctx, id, set); err != nil {
		t.Fatalf("update job: %v", err)
	}
}

func mustLoadJob(t *testing.T, e *env, id primitive.ObjectID) *models.Job {
	t.Helper()
	job, err := e.app.Repos.Jobs.ByID(e.ctx, id)
	if err != nil {
		t.Fatalf("load job: %v", err)
	}
	return job
}

// nowMinus is a timestamp in the past, for expiring a lease.
func nowMinus(t *testing.T, minutes int) time.Time {
	t.Helper()
	return time.Now().UTC().Add(-time.Duration(minutes) * time.Minute)
}

// uploadChatMedia posts one attachment with an explicit content type.
func (e *env) uploadChatMedia(token, filename, contentType string) response {
	e.t.Helper()

	var buf bytes.Buffer
	form := multipart.NewWriter(&buf)

	header := make(textproto.MIMEHeader)
	header.Set("Content-Disposition",
		fmt.Sprintf(`form-data; name="file"; filename=%q`, filename))
	// The allowlist is keyed on the declared MIME type, so the test has to
	// set it rather than let multipart guess.
	header.Set("Content-Type", contentType)

	part, err := form.CreatePart(header)
	if err != nil {
		e.t.Fatalf("create part: %v", err)
	}
	if _, err := part.Write([]byte("\x89PNG\r\n\x1a\n fake image bytes")); err != nil {
		e.t.Fatalf("write part: %v", err)
	}
	if err := form.Close(); err != nil {
		e.t.Fatalf("close form: %v", err)
	}

	req := httptest.NewRequest(http.MethodPost, "/api/chat/upload", &buf)
	req.Header.Set("Content-Type", form.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+token)

	rec := httptest.NewRecorder()
	e.app.Handler.ServeHTTP(rec, req)
	return response{Code: rec.Code, Body: rec.Body.Bytes()}
}

func containsString(haystack, needle string) bool {
	return bytes.Contains([]byte(haystack), []byte(needle))
}

// subscribeExistingPlan puts a user on a plan that already exists, without
// creating another one.
func (e *env) subscribeExistingPlan(t *testing.T, c credentials, planKey string) {
	t.Helper()
	plan, err := e.app.Repos.Plans.ByKey(e.ctx, planKey)
	if err != nil {
		t.Fatalf("load plan %s: %v", planKey, err)
	}
	now := time.Now().UTC()
	if _, err := e.app.Repos.Subscriptions.Upsert(e.ctx, c.ID, bson.M{
		"planId":                plan.ID,
		"status":                models.SubActive,
		"currentPeriodStart":    now,
		"currentPeriodEnd":      now.AddDate(0, 1, 0),
		"creditsUsedThisCycle":  0,
		"creditsLimitThisCycle": plan.CycleCredits(),
		"cancelAtPeriodEnd":     false,
	}); err != nil {
		t.Fatalf("subscribe to %s: %v", planKey, err)
	}
}
