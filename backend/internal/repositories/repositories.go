// Package repositories is the only place that speaks Mongo. Services call
// these methods and receive models; they never see a bson filter, a cursor,
// or a driver error.
//
// Every method that can legitimately find nothing returns ErrNotFound rather
// than mongo.ErrNoDocuments, so services can react without importing the
// driver — which is what keeps the layering real instead of nominal.
package repositories

import (
	"context"
	"errors"
	"fmt"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"

	"github.com/bhada/dubstudio/backend/internal/platform/database"
)

// ErrNotFound is returned when a query matched no document.
var ErrNotFound = errors.New("not found")

// ErrDuplicate is returned when a unique index rejected a write. The index is
// what makes concurrent signups safe; this is how that rejection surfaces.
var ErrDuplicate = errors.New("duplicate key")

// Set bundles every repository so wiring passes one value around instead of
// ten. Controllers never receive it — only services do.
type Set struct {
	Users         *UserRepository
	Jobs          *JobRepository
	Plans         *PlanRepository
	Subscriptions *SubscriptionRepository
	Invoices      *InvoiceRepository
	Voices        *VoiceRepository
	Languages     *LanguageRepository
	Notifications *NotificationRepository
	Chats         *ChatRepository
	Messages      *MessageRepository
	Workers       *WorkerRepository
}

func NewSet(db *database.Mongo) *Set {
	return &Set{
		Users:         &UserRepository{db: db},
		Jobs:          &JobRepository{db: db},
		Plans:         &PlanRepository{db: db},
		Subscriptions: &SubscriptionRepository{db: db},
		Invoices:      &InvoiceRepository{db: db},
		Voices:        &VoiceRepository{db: db},
		Languages:     &LanguageRepository{db: db},
		Notifications: &NotificationRepository{db: db},
		Chats:         &ChatRepository{db: db},
		Messages:      &MessageRepository{db: db},
		Workers:       &WorkerRepository{db: db},
	}
}

// Page is the pagination request shape shared by every list endpoint.
type Page struct {
	Number int // 1-based
	Size   int
}

// Normalize clamps client-supplied paging. Without the upper bound, ?limit=1e9
// is a trivial way to make the server materialise an entire collection.
func (p Page) Normalize(defaultSize, maxSize int) Page {
	if p.Number < 1 {
		p.Number = 1
	}
	if p.Size < 1 {
		p.Size = defaultSize
	}
	if p.Size > maxSize {
		p.Size = maxSize
	}
	return p
}

func (p Page) skip() int64  { return int64((p.Number - 1) * p.Size) }
func (p Page) limit() int64 { return int64(p.Size) }

// Pages is the page count for a total, matching Math.ceil(total/limit).
func (p Page) Pages(total int64) int64 {
	if p.Size <= 0 {
		return 0
	}
	return (total + int64(p.Size) - 1) / int64(p.Size)
}

// translate maps driver errors onto the package's sentinels. Anything else is
// wrapped with the operation name so a log line says which query failed.
func translate(op string, err error) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, mongo.ErrNoDocuments):
		return ErrNotFound
	case mongo.IsDuplicateKeyError(err):
		return ErrDuplicate
	default:
		return fmt.Errorf("%s: %w", op, err)
	}
}

// decodeAll drains a cursor into a slice that is never nil, so a JSON response
// carries [] rather than null for an empty result.
func decodeAll[T any](ctx context.Context, cur *mongo.Cursor, op string) ([]T, error) {
	defer cur.Close(ctx)
	out := []T{}
	if err := cur.All(ctx, &out); err != nil {
		return nil, fmt.Errorf("%s: %w", op, err)
	}
	return out, nil
}

// caseInsensitive builds the $or a search box needs across several fields.
// The term is quoted so a user typing "a+b" gets a literal search instead of
// a regex error or an accidental catastrophic pattern.
func caseInsensitive(term string, fields ...string) bson.M {
	rx := primitive.Regex{Pattern: quoteMeta(term), Options: "i"}
	or := make([]bson.M, 0, len(fields))
	for _, f := range fields {
		or = append(or, bson.M{f: rx})
	}
	return bson.M{"$or": or}
}

func quoteMeta(s string) string {
	const special = `\.+*?()|[]{}^$`
	out := make([]rune, 0, len(s)*2)
	for _, r := range s {
		for _, c := range special {
			if r == c {
				out = append(out, '\\')
				break
			}
		}
		out = append(out, r)
	}
	return string(out)
}

// newestFirst and issuedNewestFirst break ties on _id.
//
// Mongo stores dates at millisecond precision, so several rows written in the
// same instant compare equal on their timestamp alone — and a sort with ties
// has no defined order between pages. Paging through it would then show the
// same row twice and skip another. ObjectIDs are monotonic within a process,
// so adding _id makes the ordering total.
var (
	newestFirst       = bson.D{{Key: "createdAt", Value: -1}, {Key: "_id", Value: -1}}
	issuedNewestFirst = bson.D{{Key: "issuedAt", Value: -1}, {Key: "_id", Value: -1}}
)
