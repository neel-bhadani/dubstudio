package services

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/repositories"
)

// ErrNoSubscription means the user has never subscribed to any plan.
var ErrNoSubscription = errors.New("no subscription")

// QuotaService is the credit ledger for job creation.
//
// Nothing in the Node backend did this: creditsUsedThisCycle was written once
// at subscribe time and read by nobody, so every plan was effectively
// unlimited.
type QuotaService struct{ repos *repositories.Set }

func NewQuotaService(r *repositories.Set) *QuotaService { return &QuotaService{repos: r} }

// Claim consumes one credit, or explains why it couldn't.
//
// The claim itself is a single conditional update in the repository. Only when
// that matches nothing does this reload the subscription, and purely to tell
// "no plan" apart from "out of credits" — the client needs to show the user
// something actionable, and this path is not the hot one.
func (s *QuotaService) Claim(ctx context.Context, userID primitive.ObjectID) error {
	ok, err := s.repos.Subscriptions.ClaimCredit(ctx, userID)
	if err != nil {
		return internalErr("Could not check your plan quota.", err)
	}
	if ok {
		return nil
	}

	sub, err := s.repos.Subscriptions.ByUser(ctx, userID)
	switch {
	case errors.Is(err, repositories.ErrNotFound):
		return apierr.New(http.StatusPaymentRequired, "You need an active plan to create a job.")
	case err != nil:
		return internalErr("Could not check your plan quota.", err)
	case !sub.Billable():
		return apierr.New(http.StatusPaymentRequired,
			"Your subscription is "+sub.Status+". Update your billing to continue.")
	default:
		return apierr.New(http.StatusPaymentRequired, "You've used all the credits in this billing cycle.")
	}
}

// CheckAvailable reports whether the user can afford `n` jobs, without
// claiming anything.
//
// It exists for the audio module, which fans one upload out across several
// languages and charges a credit for each. Claiming them one at a time and
// running out halfway leaves a batch the user never asked for; this prices the
// whole request first. The claims themselves are still individual and atomic,
// so a concurrent request racing this check is caught there, not here.
func (s *QuotaService) CheckAvailable(ctx context.Context, userID primitive.ObjectID, n int) error {
	used, limit, err := s.Usage(ctx, userID)
	switch {
	case errors.Is(err, ErrNoSubscription):
		return apierr.New(http.StatusPaymentRequired, "You need an active plan to create a job.")
	case err != nil:
		return internalErr("Could not check your plan quota.", err)
	}

	remaining := limit - used
	if remaining < n {
		return apierr.New(http.StatusPaymentRequired, fmt.Sprintf(
			"You have %s left this cycle, but chose %d languages.",
			credits(remaining), n))
	}
	return nil
}

// credits renders a count the way the message needs to read.
func credits(n int) string {
	if n < 0 {
		n = 0
	}
	if n == 1 {
		return "1 credit"
	}
	return fmt.Sprintf("%d credits", n)
}

// Refund returns a credit after a failure that isn't the user's fault — a
// crashed worker, a stage that errored, a file we should have rejected at
// upload.
//
// It deliberately cannot fail the caller: the job has already failed, and
// losing a refund is the lesser problem. The log line is the reconciliation
// trail.
func (s *QuotaService) Refund(ctx context.Context, userID primitive.ObjectID) {
	if err := s.repos.Subscriptions.ReleaseCredit(ctx, userID); err != nil {
		log.Printf("credit refund failed for user %s: %v", userID.Hex(), err)
	}
}

// Usage reports the current cycle's consumption, for the billing screen.
func (s *QuotaService) Usage(ctx context.Context, userID primitive.ObjectID) (used, limit int, err error) {
	sub, err := s.repos.Subscriptions.ByUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		return 0, 0, ErrNoSubscription
	}
	if err != nil {
		return 0, 0, err
	}
	return sub.CreditsUsedThisCycle, sub.CreditsLimitThisCycle, nil
}
