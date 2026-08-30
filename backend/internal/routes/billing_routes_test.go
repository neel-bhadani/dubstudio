package routes_test

import (
	"net/http"
	"testing"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/views"
)

func TestBilling(t *testing.T) {
	e := newEnv(t)
	c := e.register(t)

	e.seedPlan(t, "starter", "Starter", 9, 5)
	e.seedPlan(t, "pro", "Pro", 25, 20)
	retired := e.seedPlan(t, "legacy", "Legacy", 5, 3)
	if _, err := e.app.Repos.Plans.Update(e.ctx, retired.ID, map[string]any{"isActive": false}); err != nil {
		t.Fatalf("retire plan: %v", err)
	}

	t.Run("lists only active plans, priced in cents", func(t *testing.T) {
		res := e.get("/api/billing/plans", c.Token)
		assertStatus(t, res, http.StatusOK)

		var plans []views.Plan
		res.decode(t, &plans)

		if len(plans) != 2 {
			t.Fatalf("got %d plans, want 2 active ones", len(plans))
		}
		// Sorted by price, and dollars are converted for the Stripe-style UI.
		if plans[0].Key != "starter" || plans[0].Price != 900 {
			t.Fatalf("first plan = %+v, want starter at 900 cents", plans[0])
		}
		for _, p := range plans {
			if p.Key == "legacy" {
				t.Fatal("a retired plan was offered for sale")
			}
		}
	})

	t.Run("an unsubscribed user is told so, not given a fake plan", func(t *testing.T) {
		// The Node version invented a subscription from the first plan
		// document it found, so the billing page claimed users were on a plan
		// they had never bought.
		res := e.get("/api/billing/subscription", c.Token)
		assertStatus(t, res, http.StatusOK)

		var sub views.Subscription
		res.decode(t, &sub)
		if sub.Status != "none" {
			t.Fatalf("status = %q, want none", sub.Status)
		}
		if sub.PlanKey != "" {
			t.Fatalf("planKey = %q, want empty for an unsubscribed user", sub.PlanKey)
		}
	})

	t.Run("has no invoices yet", func(t *testing.T) {
		res := e.get("/api/billing/invoices", c.Token)
		assertStatus(t, res, http.StatusOK)

		var invoices []views.InvoiceSummary
		res.decode(t, &invoices)
		if len(invoices) != 0 {
			t.Fatalf("got %d invoices, want none", len(invoices))
		}
	})

	t.Run("rejects a plan that doesn't exist", func(t *testing.T) {
		res := e.post("/api/billing/change-plan", c.Token, map[string]string{"planKey": "nope"})
		assertStatus(t, res, http.StatusNotFound)
	})

	t.Run("rejects a retired plan", func(t *testing.T) {
		res := e.post("/api/billing/change-plan", c.Token, map[string]string{"planKey": "legacy"})
		assertStatus(t, res, http.StatusNotFound)
	})

	t.Run("requires a plan key", func(t *testing.T) {
		res := e.post("/api/billing/change-plan", c.Token, map[string]string{})
		assertStatus(t, res, http.StatusBadRequest)
	})

	t.Run("subscribing opens a cycle and issues an invoice", func(t *testing.T) {
		assertStatus(t, e.post("/api/billing/change-plan", c.Token,
			map[string]string{"planKey": "pro"}), http.StatusOK)

		res := e.get("/api/billing/subscription", c.Token)
		var sub views.Subscription
		res.decode(t, &sub)

		if sub.PlanKey != "pro" || sub.Status != models.SubActive {
			t.Fatalf("subscription = %+v, want an active pro plan", sub)
		}
		if sub.CreditsLimit != 20 {
			t.Fatalf("credit limit = %d, want 20", sub.CreditsLimit)
		}
		if sub.Amount != 2500 {
			t.Fatalf("amount = %d, want 2500 cents", sub.Amount)
		}
		if sub.CurrentPeriodEnd == nil {
			t.Fatal("no period end on an active subscription")
		}

		invoiceRes := e.get("/api/billing/invoices", c.Token)
		var invoices []views.InvoiceSummary
		invoiceRes.decode(t, &invoices)
		if len(invoices) != 1 {
			t.Fatalf("got %d invoices, want 1", len(invoices))
		}
		// The name is snapshotted so a later rename doesn't rewrite history.
		if invoices[0].Plan != "Pro" || invoices[0].Total != 2500 {
			t.Fatalf("invoice = %+v, want Pro at 2500 cents", invoices[0])
		}
	})

	t.Run("spent credits reset when the plan changes", func(t *testing.T) {
		e.seedLanguage(t, "ES", "Spanish")
		assertStatus(t, e.upload(c.Token, "ep.mp4", map[string]string{"language": "ES"}), http.StatusCreated)

		before := e.get("/api/billing/subscription", c.Token)
		var sub views.Subscription
		before.decode(t, &sub)
		if sub.CreditsUsed != 1 {
			t.Fatalf("credits used = %d, want 1 after an upload", sub.CreditsUsed)
		}

		// A plan change opens a new cycle; carrying the old count forward
		// would charge the user twice for the same work.
		assertStatus(t, e.post("/api/billing/change-plan", c.Token,
			map[string]string{"planKey": "starter"}), http.StatusOK)

		after := e.get("/api/billing/subscription", c.Token)
		after.decode(t, &sub)
		if sub.CreditsUsed != 0 {
			t.Fatalf("credits used = %d after a plan change, want 0", sub.CreditsUsed)
		}
		if sub.CreditsLimit != 5 {
			t.Fatalf("credit limit = %d, want the new plan's 5", sub.CreditsLimit)
		}
	})

	t.Run("reads one invoice in detail", func(t *testing.T) {
		list := e.get("/api/billing/invoices", c.Token)
		var invoices []views.InvoiceSummary
		list.decode(t, &invoices)
		if len(invoices) == 0 {
			t.Fatal("no invoices to read")
		}

		res := e.get("/api/billing/invoices/"+invoices[0].ID.Hex(), c.Token)
		assertStatus(t, res, http.StatusOK)

		var detail views.InvoiceDetail
		res.decode(t, &detail)
		if detail.InvoiceNumber == "" {
			t.Fatal("invoice has no number")
		}
		if len(detail.Items) != 1 || detail.Items[0].Amount != detail.Total {
			t.Fatalf("line items = %+v, want one totalling %d", detail.Items, detail.Total)
		}
	})

	t.Run("reports that no hosted billing portal exists", func(t *testing.T) {
		// No payment provider is wired up, so the honest answer is a null
		// URL rather than a dead link.
		res := e.post("/api/billing/create-portal-session", c.Token, nil)
		assertStatus(t, res, http.StatusOK)

		var portal struct {
			URL   *string `json:"url"`
			Local bool    `json:"local"`
		}
		res.decode(t, &portal)
		if portal.URL != nil || !portal.Local {
			t.Fatalf("portal = %+v, want a null url flagged local", portal)
		}
	})

	t.Run("cancelling schedules the lapse rather than ending it now", func(t *testing.T) {
		res := e.post("/api/billing/cancel", c.Token, nil)
		assertStatus(t, res, http.StatusOK)

		sub := e.get("/api/billing/subscription", c.Token)
		var v views.Subscription
		sub.decode(t, &v)

		if !v.CancelAtPeriodEnd {
			t.Fatal("cancelAtPeriodEnd was not set")
		}
		// The user has already paid for the rest of the cycle.
		if v.Status != models.SubActive {
			t.Fatalf("status = %q, want it to stay active until the period ends", v.Status)
		}
	})
}

func TestBillingIsolation(t *testing.T) {
	e := newEnv(t)
	e.seedPlan(t, "pro", "Pro", 25, 20)

	owner := e.register(t)
	assertStatus(t, e.post("/api/billing/change-plan", owner.Token,
		map[string]string{"planKey": "pro"}), http.StatusOK)

	list := e.get("/api/billing/invoices", owner.Token)
	var invoices []views.InvoiceSummary
	list.decode(t, &invoices)

	stranger := e.register(t)

	t.Run("another user's invoice is a 404", func(t *testing.T) {
		assertStatus(t, e.get("/api/billing/invoices/"+invoices[0].ID.Hex(), stranger.Token), http.StatusNotFound)
	})

	t.Run("a stranger sees no invoices", func(t *testing.T) {
		res := e.get("/api/billing/invoices", stranger.Token)
		var theirs []views.InvoiceSummary
		res.decode(t, &theirs)
		if len(theirs) != 0 {
			t.Fatalf("stranger sees %d invoices", len(theirs))
		}
	})

	t.Run("cancelling with no subscription is a 404", func(t *testing.T) {
		assertStatus(t, e.post("/api/billing/cancel", stranger.Token, nil), http.StatusNotFound)
	})

	t.Run("a nonexistent invoice id is a 404", func(t *testing.T) {
		assertStatus(t, e.get("/api/billing/invoices/"+primitive.NewObjectID().Hex(), owner.Token), http.StatusNotFound)
	})
}
