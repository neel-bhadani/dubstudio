package repositories

import (
	"context"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo/options"

	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/platform/database"
)

// WorkerRepository reads the presence records the Python worker writes. There
// is no write path here on purpose: the API does not own these documents, and
// a worker that has stopped writing is exactly the signal being measured.
type WorkerRepository struct{ db *database.Mongo }

// List returns every known worker, most recently heard from first. Stale
// records are included — deciding what counts as online is the service's job,
// and an operator wants to see a worker that died an hour ago.
func (r *WorkerRepository) List(ctx context.Context) ([]models.Worker, error) {
	cur, err := r.db.Workers().Find(ctx, bson.M{},
		options.Find().SetSort(bson.D{{Key: "lastSeenAt", Value: -1}}))
	if err != nil {
		return nil, translate("list workers", err)
	}
	return decodeAll[models.Worker](ctx, cur, "list workers")
}

// CountOnline counts workers heard from since `since`. A count rather than a
// list because the job status endpoint asks this on every poll and needs only
// the yes-or-no.
func (r *WorkerRepository) CountOnline(ctx context.Context, since time.Time) (int64, error) {
	n, err := r.db.Workers().CountDocuments(ctx, bson.M{"lastSeenAt": bson.M{"$gte": since}})
	return n, translate("count online workers", err)
}
