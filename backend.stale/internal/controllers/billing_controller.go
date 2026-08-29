package controllers

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/bhada/dubstudio/backend/internal/middleware"
	"github.com/bhada/dubstudio/backend/internal/services"
)

type BillingController struct{ billing *services.BillingService }

func (c *BillingController) Routes(r chi.Router) {
	r.Get("/plans", c.plans)
	r.Get("/subscription", c.subscription)
	r.Get("/invoices", c.invoices)
	r.Get("/invoices/{id}", c.invoice)
	r.Post("/change-plan", c.changePlan)
	r.Post("/cancel", c.cancel)
	r.Post("/create-portal-session", c.portalSession)
}

func (c *BillingController) plans(w http.ResponseWriter, r *http.Request) {
	plans, err := c.billing.Plans(r.Context())
	if err != nil {
		fail(w, err)
		return
	}
	// A bare array, because the pricing page maps over the response directly.
	ok(w, plans)
}

func (c *BillingController) subscription(w http.ResponseWriter, r *http.Request) {
	sub, err := c.billing.Subscription(r.Context(), middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, sub)
}

func (c *BillingController) invoices(w http.ResponseWriter, r *http.Request) {
	invoices, err := c.billing.Invoices(r.Context(), middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, invoices)
}

func (c *BillingController) invoice(w http.ResponseWriter, r *http.Request) {
	id, err := objectID(r, "id")
	if err != nil {
		fail(w, err)
		return
	}
	invoice, err := c.billing.Invoice(r.Context(), id, middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, invoice)
}

func (c *BillingController) changePlan(w http.ResponseWriter, r *http.Request) {
	var body struct {
		PlanKey string `json:"planKey"`
	}
	if err := decodeJSON(r, &body); err != nil {
		fail(w, err)
		return
	}
	msg, err := c.billing.ChangePlan(r.Context(), middleware.UserID(r.Context()), body.PlanKey)
	if err != nil {
		fail(w, err)
		return
	}
	message(w, msg)
}

// portalSession tells the client there is no hosted billing portal, in the
// shape the billing page already handles.
func (c *BillingController) portalSession(w http.ResponseWriter, r *http.Request) {
	portal, err := c.billing.PortalSession(r.Context(), middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, portal)
}

func (c *BillingController) cancel(w http.ResponseWriter, r *http.Request) {
	msg, end, err := c.billing.Cancel(r.Context(), middleware.UserID(r.Context()))
	if err != nil {
		fail(w, err)
		return
	}
	ok(w, map[string]any{"message": msg, "currentPeriodEnd": end})
}
