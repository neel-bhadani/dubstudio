package views

import (
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
)

// Money crosses the wire in cents because the billing UI formats Stripe-style
// integer amounts, while the documents store dollars as a float.
func cents(dollars float64) int64 { return int64(dollars*100 + 0.5) }

type Plan struct {
	Key      string   `json:"key"`
	Name     string   `json:"name"`
	Price    int64    `json:"price"`
	Currency string   `json:"currency"`
	Features []string `json:"features"`
}

func NewPlans(list []models.Plan) []Plan {
	out := make([]Plan, 0, len(list))
	for _, p := range list {
		features := p.Features
		if features == nil {
			features = []string{}
		}
		out = append(out, Plan{
			Key: p.Key, Name: p.Name, Price: cents(p.PriceMonthly),
			Currency: "usd", Features: features,
		})
	}
	return out
}

type Subscription struct {
	PlanKey           string     `json:"planKey"`
	Status            string     `json:"status"`
	Amount            int64      `json:"amount"`
	Currency          string     `json:"currency"`
	CurrentPeriodEnd  *time.Time `json:"currentPeriodEnd"`
	CancelAtPeriodEnd bool       `json:"cancelAtPeriodEnd"`
	CreditsUsed       int        `json:"creditsUsed"`
	CreditsLimit      int        `json:"creditsLimit"`
}

// NewSubscription joins a subscription with the plan it points at. Plan may be
// nil when the plan row was deleted out from under the subscription, so every
// field read from it is guarded rather than assumed.
func NewSubscription(s *models.Subscription, plan *models.Plan) Subscription {
	v := Subscription{
		Status:            s.Status,
		Currency:          "usd",
		CancelAtPeriodEnd: s.CancelAtPeriodEnd,
		CreditsUsed:       s.CreditsUsedThisCycle,
		CreditsLimit:      s.CreditsLimitThisCycle,
	}
	if !s.CurrentPeriodEnd.IsZero() {
		end := s.CurrentPeriodEnd
		v.CurrentPeriodEnd = &end
	}
	if plan != nil {
		v.PlanKey = plan.Key
		v.Amount = cents(plan.PriceMonthly)
	}
	return v
}

type InvoiceSummary struct {
	ID                 primitive.ObjectID `json:"id"`
	Created            time.Time          `json:"created"`
	Total              int64              `json:"total"`
	Currency           string             `json:"currency"`
	Plan               string             `json:"plan"`
	Status             string             `json:"status"`
	PDFURL             *string            `json:"pdfUrl"`
	PaymentMethodLabel *string            `json:"paymentMethodLabel"`
}

func NewInvoiceSummaries(list []models.Invoice) []InvoiceSummary {
	out := make([]InvoiceSummary, 0, len(list))
	for _, inv := range list {
		out = append(out, InvoiceSummary{
			ID: inv.ID, Created: inv.IssuedAt, Total: cents(inv.Amount),
			Currency: currencyOf(inv), Plan: inv.PlanNameAtPurchase, Status: inv.Status,
			PDFURL: inv.PDFURL, PaymentMethodLabel: inv.PaymentMethodLabel,
		})
	}
	return out
}

type InvoiceLine struct {
	Description string `json:"description"`
	Quantity    int    `json:"quantity"`
	Amount      int64  `json:"amount"`
}

// InvoiceDetail carries several fields twice under different names because the
// invoice screen and the printable view were written against different keys.
type InvoiceDetail struct {
	ID                 primitive.ObjectID `json:"id"`
	InvoiceNumber      string             `json:"invoiceNumber"`
	Created            time.Time          `json:"created"`
	IssuedAt           time.Time          `json:"issuedAt"`
	Total              int64              `json:"total"`
	Amount             int64              `json:"amount"`
	Currency           string             `json:"currency"`
	Plan               string             `json:"plan"`
	PlanName           string             `json:"planName"`
	Status             string             `json:"status"`
	PDFURL             *string            `json:"pdfUrl"`
	PaymentMethodLabel *string            `json:"paymentMethodLabel"`
	Items              []InvoiceLine      `json:"items"`
}

func NewInvoiceDetail(inv *models.Invoice) InvoiceDetail {
	number := invoiceNumber(inv)
	amount := cents(inv.Amount)
	return InvoiceDetail{
		ID: inv.ID, InvoiceNumber: number,
		Created: inv.IssuedAt, IssuedAt: inv.IssuedAt,
		Total: amount, Amount: amount, Currency: currencyOf(*inv),
		Plan: inv.PlanNameAtPurchase, PlanName: inv.PlanNameAtPurchase,
		Status: inv.Status, PDFURL: inv.PDFURL,
		PaymentMethodLabel: inv.PaymentMethodLabel,
		Items: []InvoiceLine{{
			Description: inv.PlanNameAtPurchase + " Plan — Monthly Subscription",
			Quantity:    1,
			Amount:      amount,
		}},
	}
}

// invoiceNumber prefers Stripe's identifier and otherwise derives a stable,
// human-quotable one from the document id.
func invoiceNumber(inv *models.Invoice) string {
	if inv.StripeInvoiceID != nil && *inv.StripeInvoiceID != "" {
		return *inv.StripeInvoiceID
	}
	hex := inv.ID.Hex()
	if len(hex) > 8 {
		hex = hex[len(hex)-8:]
	}
	return "INV-" + strings.ToUpper(hex)
}

func currencyOf(inv models.Invoice) string {
	if inv.Currency == "" {
		return "usd"
	}
	return inv.Currency
}
