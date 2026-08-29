package repositories

import (
	"context"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo/options"

	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/platform/database"
)

// ── Plans ───────────────────────────────────────────────────────────────

type PlanRepository struct{ db *database.Mongo }

func (r *PlanRepository) Create(ctx context.Context, p *models.Plan) error {
	now := time.Now().UTC()
	p.CreatedAt, p.UpdatedAt = now, now
	if p.ID.IsZero() {
		p.ID = primitive.NewObjectID()
	}
	_, err := r.db.Plans().InsertOne(ctx, p)
	return translate("insert plan", err)
}

func (r *PlanRepository) ByID(ctx context.Context, id primitive.ObjectID) (*models.Plan, error) {
	return r.one(ctx, bson.M{"_id": id})
}

func (r *PlanRepository) ByKey(ctx context.Context, key string) (*models.Plan, error) {
	return r.one(ctx, bson.M{"key": key})
}

func (r *PlanRepository) ActiveByKey(ctx context.Context, key string) (*models.Plan, error) {
	return r.one(ctx, bson.M{"key": key, "isActive": true})
}

// ListActive is the public pricing table; List is the admin view including
// retired plans.
func (r *PlanRepository) ListActive(ctx context.Context) ([]models.Plan, error) {
	return r.list(ctx, bson.M{"isActive": true})
}

func (r *PlanRepository) List(ctx context.Context) ([]models.Plan, error) {
	return r.list(ctx, bson.M{})
}

func (r *PlanRepository) Update(ctx context.Context, id primitive.ObjectID, set bson.M) (*models.Plan, error) {
	set["updatedAt"] = time.Now().UTC()
	var p models.Plan
	err := r.db.Plans().FindOneAndUpdate(ctx, bson.M{"_id": id}, bson.M{"$set": set},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&p)
	if err != nil {
		return nil, translate("update plan", err)
	}
	return &p, nil
}

func (r *PlanRepository) Delete(ctx context.Context, id primitive.ObjectID) error {
	res, err := r.db.Plans().DeleteOne(ctx, bson.M{"_id": id})
	if err != nil {
		return translate("delete plan", err)
	}
	if res.DeletedCount == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *PlanRepository) Count(ctx context.Context) (int64, error) {
	n, err := r.db.Plans().CountDocuments(ctx, bson.M{})
	return n, translate("count plans", err)
}

func (r *PlanRepository) one(ctx context.Context, filter bson.M) (*models.Plan, error) {
	var p models.Plan
	if err := r.db.Plans().FindOne(ctx, filter).Decode(&p); err != nil {
		return nil, translate("find plan", err)
	}
	return &p, nil
}

func (r *PlanRepository) list(ctx context.Context, filter bson.M) ([]models.Plan, error) {
	cur, err := r.db.Plans().Find(ctx, filter,
		options.Find().SetSort(bson.D{{Key: "priceMonthly", Value: 1}}))
	if err != nil {
		return nil, translate("list plans", err)
	}
	return decodeAll[models.Plan](ctx, cur, "list plans")
}

// ── Subscriptions ───────────────────────────────────────────────────────

type SubscriptionRepository struct{ db *database.Mongo }

func (r *SubscriptionRepository) ByUser(ctx context.Context, userID primitive.ObjectID) (*models.Subscription, error) {
	var s models.Subscription
	if err := r.db.Subscriptions().FindOne(ctx, bson.M{"userId": userID}).Decode(&s); err != nil {
		return nil, translate("find subscription", err)
	}
	return &s, nil
}

// ClaimCredit consumes one credit if the plan allows it, and reports whether
// it succeeded.
//
// The check and the increment are one conditional update on purpose: a
// read-then-write lets two concurrent uploads both observe "one credit left"
// and both proceed. $expr is what makes the comparison happen server-side,
// against the document's own two fields.
func (r *SubscriptionRepository) ClaimCredit(ctx context.Context, userID primitive.ObjectID) (bool, error) {
	res, err := r.db.Subscriptions().UpdateOne(ctx,
		bson.M{
			"userId": userID,
			"status": bson.M{"$in": []string{models.SubActive, models.SubTrialing}},
			"$expr": bson.M{"$lt": []string{
				"$creditsUsedThisCycle",
				"$creditsLimitThisCycle",
			}},
		},
		bson.M{
			"$inc": bson.M{"creditsUsedThisCycle": 1},
			"$set": bson.M{"updatedAt": time.Now().UTC()},
		})
	if err != nil {
		return false, translate("claim credit", err)
	}
	return res.MatchedCount == 1, nil
}

// ReleaseCredit returns one credit. The floor at zero matters: without it a
// double refund (retry path plus failure sweep) hands out credits that were
// never charged.
func (r *SubscriptionRepository) ReleaseCredit(ctx context.Context, userID primitive.ObjectID) error {
	_, err := r.db.Subscriptions().UpdateOne(ctx,
		bson.M{"userId": userID, "creditsUsedThisCycle": bson.M{"$gt": 0}},
		bson.M{
			"$inc": bson.M{"creditsUsedThisCycle": -1},
			"$set": bson.M{"updatedAt": time.Now().UTC()},
		})
	return translate("release credit", err)
}

// Upsert is how a plan change lands: one document per user, created on first
// subscribe and overwritten thereafter.
func (r *SubscriptionRepository) Upsert(ctx context.Context, userID primitive.ObjectID, set bson.M) (*models.Subscription, error) {
	now := time.Now().UTC()
	set["updatedAt"] = now

	var s models.Subscription
	err := r.db.Subscriptions().FindOneAndUpdate(ctx,
		bson.M{"userId": userID},
		bson.M{
			"$set":         set,
			"$setOnInsert": bson.M{"userId": userID, "createdAt": now},
		},
		options.FindOneAndUpdate().SetUpsert(true).SetReturnDocument(options.After),
	).Decode(&s)
	if err != nil {
		return nil, translate("upsert subscription", err)
	}
	return &s, nil
}

func (r *SubscriptionRepository) Update(ctx context.Context, id primitive.ObjectID, set bson.M) (*models.Subscription, error) {
	set["updatedAt"] = time.Now().UTC()
	var s models.Subscription
	err := r.db.Subscriptions().FindOneAndUpdate(ctx, bson.M{"_id": id}, bson.M{"$set": set},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&s)
	if err != nil {
		return nil, translate("update subscription", err)
	}
	return &s, nil
}

func (r *SubscriptionRepository) DeleteForUser(ctx context.Context, userID primitive.ObjectID) error {
	_, err := r.db.Subscriptions().DeleteMany(ctx, bson.M{"userId": userID})
	return translate("delete subscriptions", err)
}

func (r *SubscriptionRepository) List(ctx context.Context, page Page) ([]models.Subscription, int64, error) {
	total, err := r.db.Subscriptions().CountDocuments(ctx, bson.M{})
	if err != nil {
		return nil, 0, translate("count subscriptions", err)
	}
	cur, err := r.db.Subscriptions().Find(ctx, bson.M{}, options.Find().
		SetSort(newestFirst).
		SetSkip(page.skip()).SetLimit(page.limit()))
	if err != nil {
		return nil, 0, translate("list subscriptions", err)
	}
	subs, err := decodeAll[models.Subscription](ctx, cur, "list subscriptions")
	return subs, total, err
}

func (r *SubscriptionRepository) Count(ctx context.Context) (int64, error) {
	n, err := r.db.Subscriptions().CountDocuments(ctx, bson.M{})
	return n, translate("count subscriptions", err)
}

// ── Invoices ────────────────────────────────────────────────────────────

type InvoiceRepository struct{ db *database.Mongo }

func (r *InvoiceRepository) Create(ctx context.Context, inv *models.Invoice) error {
	now := time.Now().UTC()
	inv.CreatedAt, inv.UpdatedAt = now, now
	if inv.IssuedAt.IsZero() {
		inv.IssuedAt = now
	}
	if inv.Currency == "" {
		inv.Currency = "usd"
	}
	if inv.ID.IsZero() {
		inv.ID = primitive.NewObjectID()
	}
	_, err := r.db.Invoices().InsertOne(ctx, inv)
	return translate("insert invoice", err)
}

func (r *InvoiceRepository) ListForUser(ctx context.Context, userID primitive.ObjectID) ([]models.Invoice, error) {
	cur, err := r.db.Invoices().Find(ctx, bson.M{"userId": userID},
		options.Find().SetSort(issuedNewestFirst))
	if err != nil {
		return nil, translate("list invoices", err)
	}
	return decodeAll[models.Invoice](ctx, cur, "list invoices")
}

func (r *InvoiceRepository) RecentForUser(ctx context.Context, userID primitive.ObjectID, limit int64) ([]models.Invoice, error) {
	cur, err := r.db.Invoices().Find(ctx, bson.M{"userId": userID}, options.Find().
		SetSort(issuedNewestFirst).SetLimit(limit))
	if err != nil {
		return nil, translate("recent invoices", err)
	}
	return decodeAll[models.Invoice](ctx, cur, "recent invoices")
}

// OwnedByUser scopes by user for the same reason job lookups do: a stranger's
// invoice id must 404, not 403.
func (r *InvoiceRepository) OwnedByUser(ctx context.Context, id, userID primitive.ObjectID) (*models.Invoice, error) {
	var inv models.Invoice
	err := r.db.Invoices().FindOne(ctx, bson.M{"_id": id, "userId": userID}).Decode(&inv)
	if err != nil {
		return nil, translate("find invoice", err)
	}
	return &inv, nil
}

func (r *InvoiceRepository) DeleteForUser(ctx context.Context, userID primitive.ObjectID) error {
	_, err := r.db.Invoices().DeleteMany(ctx, bson.M{"userId": userID})
	return translate("delete invoices", err)
}

func (r *InvoiceRepository) List(ctx context.Context, page Page) ([]models.Invoice, int64, error) {
	total, err := r.db.Invoices().CountDocuments(ctx, bson.M{})
	if err != nil {
		return nil, 0, translate("count invoices", err)
	}
	cur, err := r.db.Invoices().Find(ctx, bson.M{}, options.Find().
		SetSort(issuedNewestFirst).
		SetSkip(page.skip()).SetLimit(page.limit()))
	if err != nil {
		return nil, 0, translate("list all invoices", err)
	}
	invoices, err := decodeAll[models.Invoice](ctx, cur, "list all invoices")
	return invoices, total, err
}

func (r *InvoiceRepository) Count(ctx context.Context) (int64, error) {
	n, err := r.db.Invoices().CountDocuments(ctx, bson.M{})
	return n, translate("count invoices", err)
}

// PaidRevenue sums every paid invoice, for the admin dashboard.
func (r *InvoiceRepository) PaidRevenue(ctx context.Context) (float64, error) {
	cur, err := r.db.Invoices().Aggregate(ctx, []bson.M{
		{"$match": bson.M{"status": "paid"}},
		{"$group": bson.M{"_id": nil, "total": bson.M{"$sum": "$amount"}}},
	})
	if err != nil {
		return 0, translate("sum revenue", err)
	}
	defer cur.Close(ctx)

	if !cur.Next(ctx) {
		return 0, translate("sum revenue", cur.Err())
	}
	var row struct {
		Total float64 `bson:"total"`
	}
	if err := cur.Decode(&row); err != nil {
		return 0, translate("sum revenue", err)
	}
	return row.Total, nil
}
