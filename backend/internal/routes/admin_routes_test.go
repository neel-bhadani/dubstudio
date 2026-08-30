package routes_test

import (
	"net/http"
	"testing"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/views"
)

// TestAdminIsGated checks the boundary before anything else: every admin route
// must be closed to an ordinary account.
func TestAdminIsGated(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)
	id := primitive.NewObjectID().Hex()

	gets := []string{
		"/api/admin/stats", "/api/admin/users", "/api/admin/users/" + id,
		"/api/admin/jobs", "/api/admin/jobs/" + id, "/api/admin/plans",
		"/api/admin/plans/" + id, "/api/admin/subscriptions", "/api/admin/invoices",
		"/api/admin/voices", "/api/admin/languages",
	}
	for _, path := range gets {
		t.Run("GET "+path, func(t *testing.T) {
			assertStatus(t, e.get(path, c.Token), http.StatusForbidden)
		})
	}

	t.Run("writes are gated too", func(t *testing.T) {
		assertStatus(t, e.put("/api/admin/users/"+id+"/role", c.Token, nil), http.StatusForbidden)
		assertStatus(t, e.del("/api/admin/users/"+id, c.Token), http.StatusForbidden)
		assertStatus(t, e.post("/api/admin/plans", c.Token, map[string]any{"key": "x", "name": "X"}), http.StatusForbidden)
		assertStatus(t, e.post("/api/admin/voices", c.Token, map[string]any{"name": "X"}), http.StatusForbidden)
	})

	t.Run("a demoted admin loses access immediately", func(t *testing.T) {
		// The session carries no role; it is read from the database on every
		// request, so a demotion takes effect at once rather than when the
		// week-long token expires.
		admin := e.adminUser(t)
		assertStatus(t, e.get("/api/admin/stats", admin.Token), http.StatusOK)

		if _, err := e.app.Repos.Users.Update(e.ctx, admin.ID, bson.M{"role": models.RoleUser}); err != nil {
			t.Fatalf("demote: %v", err)
		}
		assertStatus(t, e.get("/api/admin/stats", admin.Token), http.StatusForbidden)
	})
}

func TestAdminStats(t *testing.T) {
	e := newEnv(t)
	admin := e.adminUser(t)

	user := e.register(t)
	e.seedPlan(t, "pro", "Pro", 25, 20)
	assertStatus(t, e.post("/api/billing/change-plan", user.Token, map[string]string{"planKey": "pro"}), http.StatusOK)
	e.subscribeExistingPlan(t, user, "pro")
	job := e.createJob(t, user)
	mustUpdateJob(t, e, job.ID, bson.M{"status": models.JobComplete})

	res := e.get("/api/admin/stats", admin.Token)
	assertStatus(t, res, http.StatusOK)

	var stats views.Stats
	res.decode(t, &stats)

	if stats.TotalUsers != 2 {
		t.Fatalf("totalUsers = %d, want 2", stats.TotalUsers)
	}
	if stats.TotalJobs != 1 {
		t.Fatalf("totalJobs = %d, want 1", stats.TotalJobs)
	}
	if stats.JobsByStatus[models.JobComplete] != 1 {
		t.Fatalf("jobsByStatus = %v, want one complete", stats.JobsByStatus)
	}
	if stats.TotalRevenue != 25 {
		t.Fatalf("totalRevenue = %v, want 25", stats.TotalRevenue)
	}
	if len(stats.RecentUsers) == 0 {
		t.Fatal("recentUsers is empty")
	}
	// The dashboard must not carry password hashes.
	for _, leak := range []string{`"password"`, "$2a$"} {
		if bytesContain(res.Body, leak) {
			t.Fatalf("stats leaked %q", leak)
		}
	}
}

func TestAdminUsers(t *testing.T) {
	e := newEnv(t)
	admin := e.adminUser(t)
	target := e.register(t)

	t.Run("lists and paginates", func(t *testing.T) {
		res := e.get("/api/admin/users?page=1&limit=1", admin.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Users []views.AdminUser `json:"users"`
			Total int64             `json:"total"`
			Pages int64             `json:"pages"`
		}
		res.decode(t, &body)

		if len(body.Users) != 1 {
			t.Fatalf("page has %d users, want 1", len(body.Users))
		}
		if body.Total != 2 || body.Pages != 2 {
			t.Fatalf("total=%d pages=%d, want 2 and 2", body.Total, body.Pages)
		}
	})

	t.Run("searches by email", func(t *testing.T) {
		res := e.get("/api/admin/users?search="+target.Email, admin.Token)
		var body struct {
			Users []views.AdminUser `json:"users"`
		}
		res.decode(t, &body)
		if len(body.Users) != 1 || body.Users[0].Email != target.Email {
			t.Fatalf("search returned %+v", body.Users)
		}
	})

	t.Run("a regex metacharacter in the search is literal", func(t *testing.T) {
		// An unescaped term would be compiled as a pattern, which is both a
		// wrong answer and a way to hand the server a pathological regex.
		res := e.get("/api/admin/users?search=.%2A", admin.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Total int64 `json:"total"`
		}
		res.decode(t, &body)
		if body.Total != 0 {
			t.Fatalf("search for %q matched %d users, want 0", ".*", body.Total)
		}
	})

	t.Run("reads one user with context", func(t *testing.T) {
		res := e.get("/api/admin/users/"+target.ID.Hex(), admin.Token)
		assertStatus(t, res, http.StatusOK)

		var detail views.UserDetail
		res.decode(t, &detail)
		if detail.User.ID != target.ID {
			t.Fatalf("got user %s, want %s", detail.User.ID.Hex(), target.ID.Hex())
		}
		// No subscription is a fine answer, not a failure.
		if detail.Subscription != nil {
			t.Fatalf("subscription = %+v, want nil", detail.Subscription)
		}
	})

	t.Run("updates fields", func(t *testing.T) {
		res := e.put("/api/admin/users/"+target.ID.Hex(), admin.Token, map[string]any{
			"first_name": "Edited", "role": models.RoleUser,
		})
		assertStatus(t, res, http.StatusOK)

		var body struct {
			User views.AdminUser `json:"user"`
		}
		res.decode(t, &body)
		if body.User.FirstName != "Edited" {
			t.Fatalf("first_name = %q, want Edited", body.User.FirstName)
		}
	})

	t.Run("rejects an invalid role and an empty update", func(t *testing.T) {
		assertStatus(t, e.put("/api/admin/users/"+target.ID.Hex(), admin.Token,
			map[string]any{"role": "superuser"}), http.StatusBadRequest)
		assertStatus(t, e.put("/api/admin/users/"+target.ID.Hex(), admin.Token,
			map[string]any{}), http.StatusBadRequest)
	})

	t.Run("rejects an email another account holds", func(t *testing.T) {
		assertStatus(t, e.put("/api/admin/users/"+target.ID.Hex(), admin.Token,
			map[string]any{"email": admin.Email}), http.StatusConflict)
	})

	t.Run("toggles the role both ways", func(t *testing.T) {
		res := e.put("/api/admin/users/"+target.ID.Hex()+"/role", admin.Token, nil)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			User views.AdminUser `json:"user"`
		}
		res.decode(t, &body)
		if body.User.Role != models.RoleAdmin {
			t.Fatalf("role = %q, want admin", body.User.Role)
		}
		// The promoted account can now reach admin routes.
		assertStatus(t, e.get("/api/admin/stats", target.Token), http.StatusOK)

		back := e.put("/api/admin/users/"+target.ID.Hex()+"/role", admin.Token, nil)
		back.decode(t, &body)
		if body.User.Role != models.RoleUser {
			t.Fatalf("role = %q, want user", body.User.Role)
		}
	})

	t.Run("resets a password", func(t *testing.T) {
		assertStatus(t, e.put("/api/admin/users/"+target.ID.Hex()+"/reset-password", admin.Token,
			map[string]string{"newPassword": "short"}), http.StatusBadRequest)

		assertStatus(t, e.put("/api/admin/users/"+target.ID.Hex()+"/reset-password", admin.Token,
			map[string]string{"newPassword": "an-admin-set-password"}), http.StatusOK)

		assertStatus(t, e.post("/api/auth/login", "", map[string]string{
			"identifier": target.Email, "password": "an-admin-set-password",
		}), http.StatusOK)
	})

	t.Run("deletes a user and everything attached", func(t *testing.T) {
		e.subscribe(t, target, 5)
		job := e.createJob(t, target)
		dir := e.app.Store.JobDir(job.ID.Hex())

		assertStatus(t, e.del("/api/admin/users/"+target.ID.Hex(), admin.Token), http.StatusOK)

		if pathExists(dir) {
			t.Fatalf("job workspace %s survived the deleted user", dir)
		}
		assertStatus(t, e.get("/api/admin/users/"+target.ID.Hex(), admin.Token), http.StatusNotFound)
	})

	t.Run("a nonexistent id is a 404 and a malformed one a 400", func(t *testing.T) {
		assertStatus(t, e.get("/api/admin/users/"+primitive.NewObjectID().Hex(), admin.Token), http.StatusNotFound)
		assertStatus(t, e.get("/api/admin/users/nope", admin.Token), http.StatusBadRequest)
	})
}

func TestAdminJobs(t *testing.T) {
	e := newEnv(t)
	admin := e.adminUser(t)
	owner := e.register(t)
	e.subscribe(t, owner, 5)
	job := e.createJob(t, owner)

	t.Run("lists every job with its owner joined in", func(t *testing.T) {
		res := e.get("/api/admin/jobs", admin.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Jobs  []views.AdminJob `json:"jobs"`
			Total int64            `json:"total"`
		}
		res.decode(t, &body)

		if body.Total != 1 {
			t.Fatalf("total = %d, want 1", body.Total)
		}
		if body.Jobs[0].User == nil || body.Jobs[0].User.ID != owner.ID {
			t.Fatalf("owner = %+v, want %s", body.Jobs[0].User, owner.ID.Hex())
		}
	})

	t.Run("filters by status", func(t *testing.T) {
		res := e.get("/api/admin/jobs?status=failed", admin.Token)
		var body struct {
			Total int64 `json:"total"`
		}
		res.decode(t, &body)
		if body.Total != 0 {
			t.Fatalf("failed jobs = %d, want 0", body.Total)
		}
	})

	t.Run("searches by title", func(t *testing.T) {
		res := e.get("/api/admin/jobs?search=Episode", admin.Token)
		var body struct {
			Total int64 `json:"total"`
		}
		res.decode(t, &body)
		if body.Total != 1 {
			t.Fatalf("search matched %d jobs, want 1", body.Total)
		}
	})

	t.Run("reads and updates one", func(t *testing.T) {
		assertStatus(t, e.get("/api/admin/jobs/"+job.ID.Hex(), admin.Token), http.StatusOK)

		res := e.put("/api/admin/jobs/"+job.ID.Hex(), admin.Token, map[string]any{
			"status": models.JobFailed, "title": "Reclassified",
		})
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Job views.AdminJob `json:"job"`
		}
		res.decode(t, &body)
		if body.Job.Status != models.JobFailed || body.Job.Title != "Reclassified" {
			t.Fatalf("job = %+v, want a failed job named Reclassified", body.Job.Job)
		}
	})

	t.Run("rejects an unknown status", func(t *testing.T) {
		assertStatus(t, e.put("/api/admin/jobs/"+job.ID.Hex(), admin.Token,
			map[string]any{"status": "exploded"}), http.StatusBadRequest)
	})

	t.Run("deletes the job and its workspace", func(t *testing.T) {
		dir := e.app.Store.JobDir(job.ID.Hex())
		assertStatus(t, e.del("/api/admin/jobs/"+job.ID.Hex(), admin.Token), http.StatusOK)

		if pathExists(dir) {
			t.Fatalf("workspace %s survived the delete", dir)
		}
		assertStatus(t, e.del("/api/admin/jobs/"+job.ID.Hex(), admin.Token), http.StatusNotFound)
	})
}

func TestAdminPlans(t *testing.T) {
	e := newEnv(t)
	admin := e.adminUser(t)

	var plan models.Plan

	t.Run("creates one", func(t *testing.T) {
		res := e.post("/api/admin/plans", admin.Token, map[string]any{
			"key": "studio", "name": "Studio", "priceMonthly": 99.0,
			"episodesPerMonth": -1, "features": []string{"Unlimited episodes"},
		})
		assertStatus(t, res, http.StatusCreated)

		var body struct {
			Plan models.Plan `json:"plan"`
		}
		res.decode(t, &body)
		plan = body.Plan

		if plan.Key != "studio" || plan.PriceMonthly != 99 {
			t.Fatalf("plan = %+v", plan)
		}
		// -1 is the stored sentinel for "no cap"; it becomes a number the
		// quota claim can compare against only when a cycle opens.
		if plan.CycleCredits() != models.UnlimitedCredits {
			t.Fatalf("cycle credits = %d, want %d", plan.CycleCredits(), models.UnlimitedCredits)
		}
	})

	t.Run("requires a key and a name", func(t *testing.T) {
		assertStatus(t, e.post("/api/admin/plans", admin.Token,
			map[string]any{"name": "Keyless"}), http.StatusBadRequest)
	})

	t.Run("rejects a duplicate key", func(t *testing.T) {
		// The unique index is the real guard; a pre-check would still lose a
		// concurrent race.
		res := e.post("/api/admin/plans", admin.Token, map[string]any{"key": "studio", "name": "Studio Two"})
		assertStatus(t, res, http.StatusConflict)
	})

	t.Run("a partial update leaves other fields alone", func(t *testing.T) {
		// Pointers in the request body are what make this work — without
		// them, editing only the name would zero the price.
		res := e.put("/api/admin/plans/"+plan.ID.Hex(), admin.Token, map[string]any{"name": "Studio Pro"})
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Plan models.Plan `json:"plan"`
		}
		res.decode(t, &body)
		if body.Plan.Name != "Studio Pro" {
			t.Fatalf("name = %q", body.Plan.Name)
		}
		if body.Plan.PriceMonthly != 99 {
			t.Fatalf("price = %v, want it untouched at 99", body.Plan.PriceMonthly)
		}
	})

	t.Run("rejects an empty update", func(t *testing.T) {
		assertStatus(t, e.put("/api/admin/plans/"+plan.ID.Hex(), admin.Token,
			map[string]any{}), http.StatusBadRequest)
	})

	t.Run("lists retired plans too", func(t *testing.T) {
		assertStatus(t, e.put("/api/admin/plans/"+plan.ID.Hex(), admin.Token,
			map[string]any{"isActive": false}), http.StatusOK)

		res := e.get("/api/admin/plans", admin.Token)
		var body struct {
			Plans []models.Plan `json:"plans"`
		}
		res.decode(t, &body)
		if len(body.Plans) != 1 {
			t.Fatalf("admin sees %d plans, want the retired one included", len(body.Plans))
		}

		// The public catalogue does not.
		public := e.get("/api/billing/plans", admin.Token)
		var offered []views.Plan
		public.decode(t, &offered)
		if len(offered) != 0 {
			t.Fatalf("a retired plan is still on sale: %+v", offered)
		}
	})

	t.Run("reads and deletes one", func(t *testing.T) {
		assertStatus(t, e.get("/api/admin/plans/"+plan.ID.Hex(), admin.Token), http.StatusOK)
		assertStatus(t, e.del("/api/admin/plans/"+plan.ID.Hex(), admin.Token), http.StatusOK)
		assertStatus(t, e.get("/api/admin/plans/"+plan.ID.Hex(), admin.Token), http.StatusNotFound)
	})
}

func TestAdminSubscriptionsAndInvoices(t *testing.T) {
	e := newEnv(t)
	admin := e.adminUser(t)
	user := e.register(t)

	e.seedPlan(t, "pro", "Pro", 25, 20)
	assertStatus(t, e.post("/api/billing/change-plan", user.Token, map[string]string{"planKey": "pro"}), http.StatusOK)

	var sub views.AdminSubscription

	t.Run("lists subscriptions with user and plan joined", func(t *testing.T) {
		res := e.get("/api/admin/subscriptions", admin.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Subscriptions []views.AdminSubscription `json:"subscriptions"`
			Total         int64                     `json:"total"`
		}
		res.decode(t, &body)

		if body.Total != 1 {
			t.Fatalf("total = %d, want 1", body.Total)
		}
		sub = body.Subscriptions[0]
		if sub.User == nil || sub.User.ID != user.ID {
			t.Fatalf("user = %+v", sub.User)
		}
		if sub.Plan == nil || sub.Plan.Key != "pro" {
			t.Fatalf("plan = %+v", sub.Plan)
		}
	})

	t.Run("adjusts credits and status", func(t *testing.T) {
		res := e.put("/api/admin/subscriptions/"+sub.ID.Hex(), admin.Token, map[string]any{
			"creditsLimitThisCycle": 50, "status": models.SubTrialing,
		})
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Subscription models.Subscription `json:"subscription"`
		}
		res.decode(t, &body)
		if body.Subscription.CreditsLimitThisCycle != 50 {
			t.Fatalf("limit = %d, want 50", body.Subscription.CreditsLimitThisCycle)
		}
	})

	t.Run("rejects nonsense values", func(t *testing.T) {
		path := "/api/admin/subscriptions/" + sub.ID.Hex()
		assertStatus(t, e.put(path, admin.Token, map[string]any{"status": "weird"}), http.StatusBadRequest)
		assertStatus(t, e.put(path, admin.Token, map[string]any{"creditsUsedThisCycle": -5}), http.StatusBadRequest)
		assertStatus(t, e.put(path, admin.Token, map[string]any{}), http.StatusBadRequest)
	})

	t.Run("lists invoices with the buyer joined", func(t *testing.T) {
		res := e.get("/api/admin/invoices", admin.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Invoices []views.AdminInvoice `json:"invoices"`
			Total    int64                `json:"total"`
		}
		res.decode(t, &body)

		if body.Total != 1 {
			t.Fatalf("total = %d, want 1", body.Total)
		}
		if body.Invoices[0].User == nil || body.Invoices[0].User.ID != user.ID {
			t.Fatalf("buyer = %+v", body.Invoices[0].User)
		}
	})

	t.Run("a nonexistent subscription is a 404", func(t *testing.T) {
		assertStatus(t, e.put("/api/admin/subscriptions/"+primitive.NewObjectID().Hex(), admin.Token,
			map[string]any{"status": models.SubActive}), http.StatusNotFound)
	})
}

func TestAdminVoicesAndLanguages(t *testing.T) {
	e := newEnv(t)
	admin := e.adminUser(t)
	user := e.register(t)

	var stock models.Voice

	t.Run("creates a stock voice visible to everyone", func(t *testing.T) {
		res := e.post("/api/admin/voices", admin.Token, map[string]any{
			"name": "House Narrator", "provider": "piper",
		})
		assertStatus(t, res, http.StatusCreated)

		var body struct {
			Voice models.Voice `json:"voice"`
		}
		res.decode(t, &body)
		stock = body.Voice

		if stock.UserID != nil {
			t.Fatalf("owner = %v, want nil for a stock voice", stock.UserID)
		}
	})

	t.Run("toggling it off hides it from users", func(t *testing.T) {
		res := e.put("/api/admin/voices/"+stock.ID.Hex()+"/toggle", admin.Token, nil)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Voice models.Voice `json:"voice"`
		}
		res.decode(t, &body)
		if body.Voice.IsActive {
			t.Fatal("toggle did not deactivate the voice")
		}

		list := e.get("/api/voices", user.Token)
		var visible struct {
			Voices []models.Voice `json:"voices"`
		}
		list.decode(t, &visible)
		if len(visible.Voices) != 0 {
			t.Fatalf("a deactivated voice is still offered: %+v", visible.Voices)
		}

		// And back on again.
		assertStatus(t, e.put("/api/admin/voices/"+stock.ID.Hex()+"/toggle", admin.Token, nil), http.StatusOK)
	})

	t.Run("lists every voice including other users' clones", func(t *testing.T) {
		assertStatus(t, e.post("/api/voices", user.Token, map[string]any{"name": "User Clone"}), http.StatusCreated)

		res := e.get("/api/admin/voices", admin.Token)
		var body struct {
			Voices []models.Voice `json:"voices"`
		}
		res.decode(t, &body)
		if len(body.Voices) != 2 {
			t.Fatalf("admin sees %d voices, want 2", len(body.Voices))
		}
	})

	t.Run("deletes a stock voice the user API cannot touch", func(t *testing.T) {
		assertStatus(t, e.del("/api/admin/voices/"+stock.ID.Hex(), admin.Token), http.StatusOK)
		assertStatus(t, e.del("/api/admin/voices/"+stock.ID.Hex(), admin.Token), http.StatusNotFound)
	})

	t.Run("lists inactive languages too", func(t *testing.T) {
		assertStatus(t, e.post("/api/languages", admin.Token,
			map[string]string{"name": "German", "code": "DE"}), http.StatusCreated)
		assertStatus(t, e.put("/api/languages/DE", admin.Token,
			map[string]any{"active": false}), http.StatusOK)

		res := e.get("/api/admin/languages", admin.Token)
		assertStatus(t, res, http.StatusOK)

		var body struct {
			Languages []models.Language `json:"languages"`
		}
		res.decode(t, &body)
		if len(body.Languages) != 1 {
			t.Fatalf("admin sees %d languages, want the inactive one included", len(body.Languages))
		}

		// The user-facing list shows only active ones.
		userList := e.get("/api/languages", admin.Token)
		var active struct {
			Languages []models.Language `json:"languages"`
		}
		userList.decode(t, &active)
		if len(active.Languages) != 0 {
			t.Fatalf("an inactive language is offered for dubbing: %+v", active.Languages)
		}
	})
}
