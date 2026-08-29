package controllers

import (
	"context"
	"net/http"

	"github.com/go-chi/chi/v5"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/services"
)

type AdminController struct {
	admin         *services.AdminService
	languages     *services.LanguageService
	jobs          *services.JobService
	billing       *services.BillingService
	notifications *services.NotificationService
}

func (c *AdminController) Routes(r chi.Router) {
	r.Get("/stats", c.stats)

	r.Route("/users", func(u chi.Router) {
		u.Get("/", c.listUsers)
		u.Get("/{id}", c.user)
		u.Put("/{id}", c.updateUser)
		u.Put("/{id}/role", c.toggleRole)
		u.Put("/{id}/reset-password", c.resetPassword)
		u.Delete("/{id}", c.deleteUser)
	})

	r.Route("/jobs", func(j chi.Router) {
		j.Get("/", c.listJobs)
		j.Get("/{id}", c.job)
		j.Put("/{id}", c.updateJob)
		j.Delete("/{id}", c.deleteJob)
	})

	r.Route("/plans", func(p chi.Router) {
		p.Get("/", c.listPlans)
		p.Post("/", c.createPlan)
		p.Get("/{id}", c.plan)
		p.Put("/{id}", c.updatePlan)
		p.Delete("/{id}", c.deletePlan)
	})

	r.Get("/subscriptions", c.listSubscriptions)
	r.Put("/subscriptions/{id}", c.updateSubscription)
	r.Get("/invoices", c.listInvoices)

	r.Route("/voices", func(v chi.Router) {
		v.Get("/", c.listVoices)
		v.Post("/", c.createVoice)
		v.Put("/{id}/toggle", c.toggleVoice)
		v.Delete("/{id}", c.deleteVoice)
	})

	r.Get("/languages", c.listLanguages)
}

// ── Dashboard ───────────────────────────────────────────────────────────

func (c *AdminController) stats(w http.ResponseWriter, r *http.Request) {
	stats, err := c.admin.Stats(r.Context())
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, stats)
}

// ── Users ───────────────────────────────────────────────────────────────

func (c *AdminController) listUsers(w http.ResponseWriter, r *http.Request) {
	result, err := c.admin.ListUsers(r.Context(), queryParam(r, "search"), pageOf(r))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, result)
}

func (c *AdminController) user(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	detail, err := c.admin.User(r.Context(), id)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, detail)
}

func (c *AdminController) updateUser(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	// The admin form posts snake_case, matching the stored document rather
	// than the camelCase profile endpoint.
	var body struct {
		FirstName *string `json:"first_name"`
		LastName  *string `json:"last_name"`
		Username  *string `json:"username"`
		Email     *string `json:"email"`
		Role      *string `json:"role"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	user, err := c.admin.UpdateUser(r.Context(), id, services.AdminUserInput{
		FirstName: body.FirstName, LastName: body.LastName,
		Username: body.Username, Email: body.Email, Role: body.Role,
	})
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"user": user})
}

func (c *AdminController) toggleRole(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	user, err := c.admin.ToggleRole(r.Context(), id)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"user": user})
}

func (c *AdminController) resetPassword(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	var body struct {
		NewPassword string `json:"newPassword"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}
	if err := c.admin.ResetUserPassword(r.Context(), id, body.NewPassword); err != nil {
		fail(w, err)
		return
	}
	message(w, "Password reset successfully.")
}

func (c *AdminController) deleteUser(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	if err := c.admin.DeleteUser(r.Context(), id, c.purge); err != nil {
		fail(w, err)
		return
	}
	message(w, "User and associated data deleted.")
}

// purge is the same cascade the user's own account deletion runs.
func (c *AdminController) purge(ctx context.Context, userID primitive.ObjectID) {
	c.jobs.PurgeUser(ctx, userID)
	_ = c.billing.PurgeUser(ctx, userID)
	_ = c.notifications.PurgeUser(ctx, userID)
}

// ── Jobs ────────────────────────────────────────────────────────────────

func (c *AdminController) listJobs(w http.ResponseWriter, r *http.Request) {
	result, err := c.admin.ListJobs(r.Context(), queryParam(r, "search"), queryParam(r, "status"), pageOf(r))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, result)
}

func (c *AdminController) job(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	job, err := c.admin.Job(r.Context(), id)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"job": job})
}

func (c *AdminController) updateJob(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	var body struct {
		Status       *string `json:"status"`
		Title        *string `json:"title"`
		ShowName     *string `json:"showName"`
		Language     *string `json:"language"`
		VoiceProfile *string `json:"voiceProfile"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	job, err := c.admin.UpdateJob(r.Context(), id, services.AdminJobInput{
		Status: body.Status, Title: body.Title, ShowName: body.ShowName,
		Language: body.Language, VoiceProfile: body.VoiceProfile,
	})
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"job": job})
}

func (c *AdminController) deleteJob(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	if err := c.admin.DeleteJob(r.Context(), id); err != nil {
		fail(w, err)
		return
	}
	message(w, "Job deleted.")
}

// ── Plans ───────────────────────────────────────────────────────────────

func (c *AdminController) listPlans(w http.ResponseWriter, r *http.Request) {
	plans, err := c.admin.ListPlans(r.Context())
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"plans": plans})
}

func (c *AdminController) plan(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	plan, err := c.admin.Plan(r.Context(), id)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"plan": plan})
}

// planBody is the writable surface of a plan, shared by create and update.
// Pointers so an update can tell "not sent" from "set to zero" — without
// that, editing only a plan's name would silently zero its price.
type planBody struct {
	Key                *string   `json:"key"`
	Name               *string   `json:"name"`
	PriceMonthly       *float64  `json:"priceMonthly"`
	EpisodesPerMonth   *int      `json:"episodesPerMonth"`
	ShowProfilesLimit  *int      `json:"showProfilesLimit"`
	PriorityProcessing *bool     `json:"priorityProcessing"`
	TeamSeats          *bool     `json:"teamSeats"`
	APIAccess          *bool     `json:"apiAccess"`
	Features           *[]string `json:"features"`
	StripePriceID      *string   `json:"stripePriceId"`
	IsActive           *bool     `json:"isActive"`
}

func (c *AdminController) createPlan(w http.ResponseWriter, r *http.Request) {
	var body planBody
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	plan := &models.Plan{IsActive: true}
	if body.Key != nil {
		plan.Key = *body.Key
	}
	if body.Name != nil {
		plan.Name = *body.Name
	}
	if body.PriceMonthly != nil {
		plan.PriceMonthly = *body.PriceMonthly
	}
	if body.EpisodesPerMonth != nil {
		plan.EpisodesPerMonth = *body.EpisodesPerMonth
	}
	if body.ShowProfilesLimit != nil {
		plan.ShowProfilesLimit = *body.ShowProfilesLimit
	}
	if body.PriorityProcessing != nil {
		plan.PriorityProcessing = *body.PriorityProcessing
	}
	if body.TeamSeats != nil {
		plan.TeamSeats = *body.TeamSeats
	}
	if body.APIAccess != nil {
		plan.APIAccess = *body.APIAccess
	}
	if body.Features != nil {
		plan.Features = *body.Features
	}
	if body.StripePriceID != nil {
		plan.StripePriceID = body.StripePriceID
	}
	if body.IsActive != nil {
		plan.IsActive = *body.IsActive
	}

	if err := c.admin.CreatePlan(r.Context(), plan); err != nil {
		fail(w, err)
		return
	}
	created(w, map[string]any{"plan": plan})
}

func (c *AdminController) updatePlan(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	var body planBody
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	set := bson.M{}
	setIf(set, "key", body.Key)
	setIf(set, "name", body.Name)
	setIf(set, "priceMonthly", body.PriceMonthly)
	setIf(set, "episodesPerMonth", body.EpisodesPerMonth)
	setIf(set, "showProfilesLimit", body.ShowProfilesLimit)
	setIf(set, "priorityProcessing", body.PriorityProcessing)
	setIf(set, "teamSeats", body.TeamSeats)
	setIf(set, "apiAccess", body.APIAccess)
	setIf(set, "features", body.Features)
	setIf(set, "stripePriceId", body.StripePriceID)
	setIf(set, "isActive", body.IsActive)

	plan, err := c.admin.UpdatePlan(r.Context(), id, set)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"plan": plan})
}

func (c *AdminController) deletePlan(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	if err := c.admin.DeletePlan(r.Context(), id); err != nil {
		fail(w, err)
		return
	}
	message(w, "Plan deleted.")
}

// ── Subscriptions & invoices ────────────────────────────────────────────

func (c *AdminController) listSubscriptions(w http.ResponseWriter, r *http.Request) {
	result, err := c.admin.ListSubscriptions(r.Context(), pageOf(r))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, result)
}

func (c *AdminController) updateSubscription(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	var body struct {
		Status                *string `json:"status"`
		CancelAtPeriodEnd     *bool   `json:"cancelAtPeriodEnd"`
		CreditsUsedThisCycle  *int    `json:"creditsUsedThisCycle"`
		CreditsLimitThisCycle *int    `json:"creditsLimitThisCycle"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	sub, err := c.admin.UpdateSubscription(r.Context(), id, services.AdminSubscriptionInput{
		Status: body.Status, CancelAtPeriodEnd: body.CancelAtPeriodEnd,
		CreditsUsedThisCycle:  body.CreditsUsedThisCycle,
		CreditsLimitThisCycle: body.CreditsLimitThisCycle,
	})
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"subscription": sub})
}

func (c *AdminController) listInvoices(w http.ResponseWriter, r *http.Request) {
	result, err := c.admin.ListInvoices(r.Context(), pageOf(r))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, result)
}

// ── Voices & languages ──────────────────────────────────────────────────

func (c *AdminController) listVoices(w http.ResponseWriter, r *http.Request) {
	voices, err := c.admin.ListVoices(r.Context())
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"voices": voices})
}

func (c *AdminController) createVoice(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name            string `json:"name"`
		Meta            string `json:"meta"`
		Provider        string `json:"provider"`
		ProviderVoiceID string `json:"providerVoiceId"`
		Cloned          bool   `json:"cloned"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}

	voice, err := c.admin.CreateVoice(r.Context(), services.VoiceInput{
		Name: body.Name, Meta: body.Meta,
		Provider: body.Provider, ProviderVoiceID: body.ProviderVoiceID,
	}, body.Cloned)
	if err != nil {
		fail(w, err)
		return
	}
	created(w, map[string]any{"voice": voice})
}

func (c *AdminController) toggleVoice(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	voice, err := c.admin.ToggleVoice(r.Context(), id)
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"voice": voice})
}

func (c *AdminController) deleteVoice(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	if err := c.admin.DeleteVoice(r.Context(), id); err != nil {
		fail(w, err)
		return
	}
	message(w, "Voice deleted.")
}

func (c *AdminController) listLanguages(w http.ResponseWriter, r *http.Request) {
	languages, err := c.languages.ListAll(r.Context())
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"languages": languages})
}

// setIf adds a field to an update only when the client actually sent it.
func setIf[T any](set bson.M, key string, v *T) {
	if v != nil {
		set[key] = *v
	}
}
