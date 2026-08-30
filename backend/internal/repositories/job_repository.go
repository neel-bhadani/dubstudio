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

type JobRepository struct{ db *database.Mongo }

func (r *JobRepository) Insert(ctx context.Context, job *models.Job) error {
	_, err := r.db.Jobs().InsertOne(ctx, job)
	return translate("insert job", err)
}

func (r *JobRepository) ByID(ctx context.Context, id primitive.ObjectID) (*models.Job, error) {
	return r.one(ctx, bson.M{"_id": id}, "find job")
}

// Owned scopes the lookup by user, so a valid id belonging to someone else is
// indistinguishable from a nonexistent one — a 404, never a 403 that confirms
// the job exists.
func (r *JobRepository) Owned(ctx context.Context, id, userID primitive.ObjectID) (*models.Job, error) {
	return r.one(ctx, bson.M{"_id": id, "userId": userID}, "find owned job")
}

func (r *JobRepository) ListForUser(ctx context.Context, userID primitive.ObjectID, limit int64) ([]models.Job, error) {
	cur, err := r.db.Jobs().Find(ctx, bson.M{"userId": userID}, options.Find().
		SetSort(newestFirst).SetLimit(limit))
	if err != nil {
		return nil, translate("list jobs", err)
	}
	return decodeAll[models.Job](ctx, cur, "list jobs")
}

func (r *JobRepository) Update(ctx context.Context, id primitive.ObjectID, set bson.M) (*models.Job, error) {
	set["updatedAt"] = time.Now().UTC()
	return r.findAndUpdate(ctx, bson.M{"_id": id}, bson.M{"$set": set}, "update job")
}

func (r *JobRepository) Delete(ctx context.Context, id primitive.ObjectID) error {
	res, err := r.db.Jobs().DeleteOne(ctx, bson.M{"_id": id})
	if err != nil {
		return translate("delete job", err)
	}
	if res.DeletedCount == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *JobRepository) DeleteForUser(ctx context.Context, userID primitive.ObjectID) error {
	_, err := r.db.Jobs().DeleteMany(ctx, bson.M{"userId": userID})
	return translate("delete user jobs", err)
}

// QueuedAhead counts jobs queued before this one, so the UI can say something
// more useful than "processing".
func (r *JobRepository) QueuedAhead(ctx context.Context, createdAt time.Time) (int64, error) {
	n, err := r.db.Jobs().CountDocuments(ctx, bson.M{
		"status":    models.JobQueued,
		"createdAt": bson.M{"$lt": createdAt},
	})
	return n, translate("count queue position", err)
}

// Requeue moves a failed job back to queued. The status precondition is in the
// filter, not checked beforehand: two retry clicks racing must produce one
// requeue, and only the update that matched a failed job wins.
func (r *JobRepository) Requeue(ctx context.Context, id primitive.ObjectID) (*models.Job, error) {
	return r.findAndUpdate(ctx,
		bson.M{"_id": id, "status": models.JobFailed},
		bson.M{
			"$set": bson.M{
				"status": models.JobQueued,
				// A manual retry resets the attempt counter — the automatic
				// budget is for transient failures, and a person asking again
				// is a fresh decision.
				"attempts":   0,
				"leaseUntil": time.Time{},
				"workerId":   "",
				"updatedAt":  time.Now().UTC(),
			},
			"$unset": bson.M{"errorMessage": "", "finishedAt": ""},
		}, "requeue job")
}

// ReapExpired returns jobs whose worker stopped renewing its lease to the
// queue, and fails the ones that have burned their attempt budget.
//
// This is the recovery path the Node design had no equivalent of: there, a
// backend restart left jobs marked "processing" forever.
func (r *JobRepository) ReapExpired(ctx context.Context) (requeued, failed int64, err error) {
	now := time.Now().UTC()

	res, err := r.db.Jobs().UpdateMany(ctx,
		bson.M{
			"status":     models.JobRunning,
			"leaseUntil": bson.M{"$lt": now},
			"attempts":   bson.M{"$lt": models.MaxAttempts},
		},
		bson.M{"$set": bson.M{
			"status":     models.JobQueued,
			"workerId":   "",
			"leaseUntil": time.Time{},
			"updatedAt":  now,
		}})
	if err != nil {
		return 0, 0, translate("requeue expired leases", err)
	}

	dead, err := r.db.Jobs().UpdateMany(ctx,
		bson.M{
			"status":     models.JobRunning,
			"leaseUntil": bson.M{"$lt": now},
			"attempts":   bson.M{"$gte": models.MaxAttempts},
		},
		bson.M{"$set": bson.M{
			"status":       models.JobFailed,
			"errorMessage": "The job stopped responding and ran out of retries.",
			"workerId":     "",
			"finishedAt":   now,
			"updatedAt":    now,
		}})
	if err != nil {
		return res.ModifiedCount, 0, translate("fail exhausted leases", err)
	}
	return res.ModifiedCount, dead.ModifiedCount, nil
}

// FailedUnrefunded lists jobs that failed while still holding a credit charge.
func (r *JobRepository) FailedUnrefunded(ctx context.Context) ([]models.Job, error) {
	cur, err := r.db.Jobs().Find(ctx, bson.M{
		"status":        models.JobFailed,
		"creditCharged": true,
	})
	if err != nil {
		return nil, translate("find unrefunded jobs", err)
	}
	return decodeAll[models.Job](ctx, cur, "find unrefunded jobs")
}

// ClearCharge releases a job's credit hold, and reports whether this call is
// the one that did it. The refund is only issued when it returns true, which
// is what stops a restart mid-sweep from refunding twice.
// PrunableBefore finds finished jobs whose intermediates can be reclaimed.
//
// Only complete jobs: a failed one may still be retried, and its checkpoints
// are worthless without the artifacts they refer to.
// UnnotifiedFinished finds jobs that have reached a terminal state without
// their owner being told.
func (r *JobRepository) UnnotifiedFinished(ctx context.Context, limit int64) ([]models.Job, error) {
	cur, err := r.db.Jobs().Find(ctx, bson.M{
		"status":   bson.M{"$in": []string{models.JobComplete, models.JobFailed}},
		"notified": bson.M{"$ne": true},
	}, options.Find().SetLimit(limit))
	if err != nil {
		return nil, translate("find unnotified jobs", err)
	}
	return decodeAll[models.Job](ctx, cur, "find unnotified jobs")
}

// MarkNotified claims a job for notification, reporting whether it won. Two
// API instances sweeping at once must not both tell the same person twice.
func (r *JobRepository) MarkNotified(ctx context.Context, id primitive.ObjectID) (bool, error) {
	res, err := r.db.Jobs().UpdateOne(ctx,
		bson.M{"_id": id, "notified": bson.M{"$ne": true}},
		bson.M{"$set": bson.M{"notified": true, "updatedAt": time.Now().UTC()}})
	if err != nil {
		return false, translate("mark job notified", err)
	}
	return res.ModifiedCount == 1, nil
}

func (r *JobRepository) PrunableBefore(ctx context.Context, cutoff time.Time, limit int64) ([]models.Job, error) {
	cur, err := r.db.Jobs().Find(ctx, bson.M{
		"status":          models.JobComplete,
		"finishedAt":      bson.M{"$lt": cutoff},
		"artifactsPruned": bson.M{"$ne": true},
	}, options.Find().SetLimit(limit))
	if err != nil {
		return nil, translate("find prunable jobs", err)
	}
	return decodeAll[models.Job](ctx, cur, "find prunable jobs")
}

// MarkPruned flags a job whose intermediates have been removed. It reports
// whether it won the race, so two sweeps cannot both count the same job.
func (r *JobRepository) MarkPruned(ctx context.Context, id primitive.ObjectID) (bool, error) {
	res, err := r.db.Jobs().UpdateOne(ctx,
		bson.M{"_id": id, "artifactsPruned": bson.M{"$ne": true}},
		bson.M{"$set": bson.M{"artifactsPruned": true, "updatedAt": time.Now().UTC()}})
	if err != nil {
		return false, translate("mark job pruned", err)
	}
	return res.ModifiedCount == 1, nil
}

func (r *JobRepository) ClearCharge(ctx context.Context, id primitive.ObjectID) (bool, error) {
	res, err := r.db.Jobs().UpdateOne(ctx,
		bson.M{"_id": id, "creditCharged": true},
		bson.M{"$set": bson.M{"creditCharged": false, "updatedAt": time.Now().UTC()}})
	if err != nil {
		return false, translate("clear credit charge", err)
	}
	return res.ModifiedCount == 1, nil
}

// ListAll backs the admin job table.
func (r *JobRepository) ListAll(ctx context.Context, search, status string, page Page) ([]models.Job, int64, error) {
	filter := bson.M{}
	if search != "" {
		filter = caseInsensitive(search, "title", "showName", "originalFilename")
	}
	if status != "" && status != "all" {
		filter["status"] = status
	}

	total, err := r.db.Jobs().CountDocuments(ctx, filter)
	if err != nil {
		return nil, 0, translate("count jobs", err)
	}
	cur, err := r.db.Jobs().Find(ctx, filter, options.Find().
		SetSort(newestFirst).
		SetSkip(page.skip()).SetLimit(page.limit()))
	if err != nil {
		return nil, 0, translate("list all jobs", err)
	}
	jobs, err := decodeAll[models.Job](ctx, cur, "list all jobs")
	return jobs, total, err
}

func (r *JobRepository) Count(ctx context.Context) (int64, error) {
	n, err := r.db.Jobs().CountDocuments(ctx, bson.M{})
	return n, translate("count jobs", err)
}

func (r *JobRepository) CountForUser(ctx context.Context, userID primitive.ObjectID) (int64, error) {
	n, err := r.db.Jobs().CountDocuments(ctx, bson.M{"userId": userID})
	return n, translate("count user jobs", err)
}

// CountByStatus is one aggregation instead of four counts, which is what the
// dashboard actually needs.
func (r *JobRepository) CountByStatus(ctx context.Context) (map[string]int64, error) {
	cur, err := r.db.Jobs().Aggregate(ctx, []bson.M{
		{"$group": bson.M{"_id": "$status", "count": bson.M{"$sum": 1}}},
	})
	if err != nil {
		return nil, translate("count jobs by status", err)
	}
	defer cur.Close(ctx)

	out := map[string]int64{}
	for cur.Next(ctx) {
		var row struct {
			Status string `bson:"_id"`
			Count  int64  `bson:"count"`
		}
		if err := cur.Decode(&row); err != nil {
			return nil, translate("count jobs by status", err)
		}
		out[row.Status] = row.Count
	}
	return out, translate("count jobs by status", cur.Err())
}

func (r *JobRepository) Recent(ctx context.Context, limit int64) ([]models.Job, error) {
	cur, err := r.db.Jobs().Find(ctx, bson.M{}, options.Find().
		SetSort(newestFirst).SetLimit(limit))
	if err != nil {
		return nil, translate("recent jobs", err)
	}
	return decodeAll[models.Job](ctx, cur, "recent jobs")
}

func (r *JobRepository) one(ctx context.Context, filter bson.M, op string) (*models.Job, error) {
	var job models.Job
	if err := r.db.Jobs().FindOne(ctx, filter).Decode(&job); err != nil {
		return nil, translate(op, err)
	}
	return &job, nil
}

func (r *JobRepository) findAndUpdate(ctx context.Context, filter, update bson.M, op string) (*models.Job, error) {
	var job models.Job
	err := r.db.Jobs().FindOneAndUpdate(ctx, filter, update,
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&job)
	if err != nil {
		return nil, translate(op, err)
	}
	return &job, nil
}
