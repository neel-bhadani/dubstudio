package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Unlimited is the sentinel the Node seeds wrote for "no cap". It has to keep
// meaning that, because existing plan documents already carry it.
const Unlimited = -1

// UnlimitedCredits is what Unlimited becomes once it reaches a subscription's
// per-cycle counter, which is compared numerically by the quota claim.
const UnlimitedCredits = 999999

type Plan struct {
	ID                 primitive.ObjectID `bson:"_id,omitempty" json:"_id"`
	Key                string             `bson:"key" json:"key"` // starter | pro | studio
	Name               string             `bson:"name" json:"name"`
	PriceMonthly       float64            `bson:"priceMonthly" json:"priceMonthly"`
	EpisodesPerMonth   int                `bson:"episodesPerMonth" json:"episodesPerMonth"`
	ShowProfilesLimit  int                `bson:"showProfilesLimit" json:"showProfilesLimit"`
	PriorityProcessing bool               `bson:"priorityProcessing" json:"priorityProcessing"`
	TeamSeats          bool               `bson:"teamSeats" json:"teamSeats"`
	APIAccess          bool               `bson:"apiAccess" json:"apiAccess"`
	Features           []string           `bson:"features" json:"features"`
	StripePriceID      *string            `bson:"stripePriceId" json:"stripePriceId"`
	IsActive           bool               `bson:"isActive" json:"isActive"`

	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}

// CycleCredits translates the plan's monthly allowance into the numeric limit
// a subscription counts against.
func (p *Plan) CycleCredits() int {
	if p.EpisodesPerMonth == Unlimited {
		return UnlimitedCredits
	}
	return p.EpisodesPerMonth
}

const (
	SubActive   = "active"
	SubPastDue  = "past_due"
	SubCanceled = "canceled"
	SubTrialing = "trialing"
)

type Subscription struct {
	ID     primitive.ObjectID `bson:"_id,omitempty" json:"_id"`
	UserID primitive.ObjectID `bson:"userId" json:"userId"`
	PlanID primitive.ObjectID `bson:"planId" json:"planId"`

	Status string `bson:"status" json:"status"`

	CurrentPeriodStart time.Time `bson:"currentPeriodStart" json:"currentPeriodStart"`
	CurrentPeriodEnd   time.Time `bson:"currentPeriodEnd" json:"currentPeriodEnd"`

	CreditsUsedThisCycle  int `bson:"creditsUsedThisCycle" json:"creditsUsedThisCycle"`
	CreditsLimitThisCycle int `bson:"creditsLimitThisCycle" json:"creditsLimitThisCycle"`

	StripeCustomerID     *string `bson:"stripeCustomerId" json:"stripeCustomerId"`
	StripeSubscriptionID *string `bson:"stripeSubscriptionId" json:"stripeSubscriptionId"`
	CancelAtPeriodEnd    bool    `bson:"cancelAtPeriodEnd" json:"cancelAtPeriodEnd"`

	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}

// Billable reports whether the subscription entitles the user to spend
// credits. Anything else is a billing problem the user has to resolve.
func (s *Subscription) Billable() bool {
	return s.Status == SubActive || s.Status == SubTrialing
}

type Invoice struct {
	ID             primitive.ObjectID `bson:"_id,omitempty" json:"_id"`
	UserID         primitive.ObjectID `bson:"userId" json:"userId"`
	SubscriptionID primitive.ObjectID `bson:"subscriptionId" json:"subscriptionId"`

	PlanNameAtPurchase string  `bson:"planNameAtPurchase" json:"planNameAtPurchase"` // snapshot, survives renames
	Amount             float64 `bson:"amount" json:"amount"`
	Currency           string  `bson:"currency" json:"currency"`
	Status             string  `bson:"status" json:"status"` // paid | failed | refunded

	PaymentMethodLabel *string `bson:"paymentMethodLabel" json:"paymentMethodLabel"`
	StripeInvoiceID    *string `bson:"stripeInvoiceId" json:"stripeInvoiceId"`
	PDFURL             *string `bson:"pdfUrl" json:"pdfUrl"`

	IssuedAt  time.Time `bson:"issuedAt" json:"issuedAt"`
	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}
