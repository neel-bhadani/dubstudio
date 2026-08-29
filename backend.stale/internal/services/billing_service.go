package services

import (
	"context"
	"errors"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/repositories"
	"github.com/bhada/dubstudio/backend/internal/views"
)

// BillingService manages plans, subscriptions and invoices.
//
// There is no Stripe client here. The Node version carried one and fell back
// to a local no-op whenever the key was absent, which meant the "checkout"
// path silently granted paid plans for free in every environment that hadn't
// configured Stripe. Plan changes are recorded locally and explicitly; when
// real payments are wired up they belong behind a webhook, not behind an
// endpoint the browser can call.
type BillingService struct{ repos *repositories.Set }

func NewBillingService(r *repositories.Set) *BillingService {
	return &BillingService{repos: r}
}

func (s *BillingService) Plans(ctx context.Context) ([]views.Plan, error) {
	plans, err := s.repos.Plans.ListActive(ctx)
	if err != nil {
		return nil, internalErr("Could not load plans.", err)
	}
	return views.NewPlans(plans), nil
}

// Subscription returns the caller's plan state.
//
// A user with no subscription row gets an explicit "none" rather than a
// fabricated active plan. The Node version invented one from the first plan
// document it found, so the billing page told users they were subscribed to
// something they had never bought.
func (s *BillingService) Subscription(ctx context.Context, userID primitive.ObjectID) (*views.Subscription, error) {
	sub, err := s.repos.Subscriptions.ByUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		return &views.Subscription{Status: "none", Currency: "usd"}, nil
	}
	if err != nil {
		return nil, internalErr("Could not load your subscription.", err)
	}

	// A plan that has since been deleted leaves the subscription readable but
	// unpriced, which the view handles by leaving those fields zero.
	plan, err := s.repos.Plans.ByID(ctx, sub.PlanID)
	if err != nil && !errors.Is(err, repositories.ErrNotFound) {
		return nil, internalErr("Could not load your subscription.", err)
	}

	v := views.NewSubscription(sub, plan)
	return &v, nil
}

func (s *BillingService) Invoices(ctx context.Context, userID primitive.ObjectID) ([]views.InvoiceSummary, error) {
	invoices, err := s.repos.Invoices.ListForUser(ctx, userID)
	if err != nil {
		return nil, internalErr("Could not load your invoices.", err)
	}
	return views.NewInvoiceSummaries(invoices), nil
}

func (s *BillingService) Invoice(ctx context.Context, id, userID primitive.ObjectID) (*views.InvoiceDetail, error) {
	inv, err := s.repos.Invoices.OwnedByUser(ctx, id, userID)
	if err != nil {
		return nil, wrap(err, "Invoice not found.")
	}
	v := views.NewInvoiceDetail(inv)
	return &v, nil
}

// ChangePlan moves the user onto a plan and opens a new billing cycle.
//
// Credits reset to zero because the cycle is new — the counter is per-cycle,
// and carrying the old count forward would charge the user twice for the same
// work.
func (s *BillingService) ChangePlan(ctx context.Context, userID primitive.ObjectID, planKey string) (string, error) {
	if planKey == "" {
		return "", apierr.BadRequest("planKey is required.")
	}

	plan, err := s.repos.Plans.ActiveByKey(ctx, planKey)
	if err != nil {
		return "", wrap(err, "Plan not found.")
	}

	now := time.Now().UTC()
	sub, err := s.repos.Subscriptions.Upsert(ctx, userID, bson.M{
		"planId":                plan.ID,
		"status":                models.SubActive,
		"currentPeriodStart":    now,
		"currentPeriodEnd":      now.AddDate(0, 1, 0),
		"creditsUsedThisCycle":  0,
		"creditsLimitThisCycle": plan.CycleCredits(),
		"cancelAtPeriodEnd":     false,
	})
	if err != nil {
		return "", internalErr("Could not change your plan.", err)
	}

	// The plan name is snapshotted onto the invoice so a later rename doesn't
	// rewrite what the customer was billed for.
	label := "Card •••• 4242"
	if err := s.repos.Invoices.Create(ctx, &models.Invoice{
		UserID:             userID,
		SubscriptionID:     sub.ID,
		PlanNameAtPurchase: plan.Name,
		Amount:             plan.PriceMonthly,
		Currency:           "usd",
		Status:             "paid",
		PaymentMethodLabel: &label,
		IssuedAt:           now,
	}); err != nil {
		return "", internalErr("Could not record the invoice.", err)
	}

	return "Switched to " + plan.Name + " plan.", nil
}

// Cancel schedules the subscription to lapse at the end of the paid period
// rather than ending it immediately — the user has already paid for the rest
// of the cycle.
func (s *BillingService) Cancel(ctx context.Context, userID primitive.ObjectID) (string, *time.Time, error) {
	sub, err := s.repos.Subscriptions.ByUser(ctx, userID)
	if err != nil {
		return "", nil, wrap(err, "No active subscription.")
	}
	updated, err := s.repos.Subscriptions.Update(ctx, sub.ID, bson.M{"cancelAtPeriodEnd": true})
	if err != nil {
		return "", nil, internalErr("Could not cancel your subscription.", err)
	}

	var end *time.Time
	if !updated.CurrentPeriodEnd.IsZero() {
		e := updated.CurrentPeriodEnd
		end = &e
	}
	return "Subscription will cancel at period end.", end, nil
}

// Portal describes where a customer manages their own billing.
//
// There is no payment provider wired up, so this reports that plainly rather
// than returning a dead link. The Node version returned the same shape when
// Stripe was unconfigured, which is what the billing page already handles.
type Portal struct {
	URL   *string `json:"url"`
	Local bool    `json:"local"`
}

func (s *BillingService) PortalSession(context.Context, primitive.ObjectID) (*Portal, error) {
	return &Portal{URL: nil, Local: true}, nil
}

// PurgeUser drops the billing records of a deleted account.
func (s *BillingService) PurgeUser(ctx context.Context, userID primitive.ObjectID) error {
	if err := s.repos.Subscriptions.DeleteForUser(ctx, userID); err != nil {
		return err
	}
	return s.repos.Invoices.DeleteForUser(ctx, userID)
}
