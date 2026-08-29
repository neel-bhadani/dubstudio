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

// ── Voices ──────────────────────────────────────────────────────────────

type VoiceRepository struct{ db *database.Mongo }

func (r *VoiceRepository) Create(ctx context.Context, v *models.Voice) error {
	now := time.Now().UTC()
	v.CreatedAt, v.UpdatedAt = now, now
	if v.ID.IsZero() {
		v.ID = primitive.NewObjectID()
	}
	_, err := r.db.Voices().InsertOne(ctx, v)
	return translate("insert voice", err)
}

// ListVisible returns the stock voices plus the caller's own clones. Stock
// voices carry a null userId, so the $or has to spell that out — a missing
// field would not match `userId: null` in every driver version, hence $in.
func (r *VoiceRepository) ListVisible(ctx context.Context, userID primitive.ObjectID) ([]models.Voice, error) {
	cur, err := r.db.Voices().Find(ctx,
		bson.M{
			"$or":      []bson.M{{"userId": nil}, {"userId": userID}},
			"isActive": true,
		},
		options.Find().SetSort(bson.D{{Key: "cloned", Value: -1}, {Key: "name", Value: 1}}))
	if err != nil {
		return nil, translate("list voices", err)
	}
	return decodeAll[models.Voice](ctx, cur, "list voices")
}

func (r *VoiceRepository) ListAll(ctx context.Context) ([]models.Voice, error) {
	cur, err := r.db.Voices().Find(ctx, bson.M{},
		options.Find().SetSort(bson.D{{Key: "userId", Value: 1}, {Key: "name", Value: 1}}))
	if err != nil {
		return nil, translate("list all voices", err)
	}
	return decodeAll[models.Voice](ctx, cur, "list all voices")
}

func (r *VoiceRepository) ByID(ctx context.Context, id primitive.ObjectID) (*models.Voice, error) {
	var v models.Voice
	if err := r.db.Voices().FindOne(ctx, bson.M{"_id": id}).Decode(&v); err != nil {
		return nil, translate("find voice", err)
	}
	return &v, nil
}

// RenameOwned scopes by owner: a user may only rename a voice they cloned,
// never a stock one.
func (r *VoiceRepository) RenameOwned(ctx context.Context, id, userID primitive.ObjectID, name string) (*models.Voice, error) {
	var v models.Voice
	err := r.db.Voices().FindOneAndUpdate(ctx,
		bson.M{"_id": id, "userId": userID},
		bson.M{"$set": bson.M{"name": name, "updatedAt": time.Now().UTC()}},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&v)
	if err != nil {
		return nil, translate("rename voice", err)
	}
	return &v, nil
}

func (r *VoiceRepository) DeleteOwned(ctx context.Context, id, userID primitive.ObjectID) error {
	res, err := r.db.Voices().DeleteOne(ctx, bson.M{"_id": id, "userId": userID})
	if err != nil {
		return translate("delete voice", err)
	}
	if res.DeletedCount == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *VoiceRepository) Delete(ctx context.Context, id primitive.ObjectID) error {
	res, err := r.db.Voices().DeleteOne(ctx, bson.M{"_id": id})
	if err != nil {
		return translate("delete voice", err)
	}
	if res.DeletedCount == 0 {
		return ErrNotFound
	}
	return nil
}

// ToggleActive flips isActive server-side, so two admins clicking at once
// can't both read `true` and both write `false`.
func (r *VoiceRepository) ToggleActive(ctx context.Context, id primitive.ObjectID) (*models.Voice, error) {
	var v models.Voice
	err := r.db.Voices().FindOneAndUpdate(ctx,
		bson.M{"_id": id},
		[]bson.M{{"$set": bson.M{
			"isActive":  bson.M{"$not": "$isActive"},
			"updatedAt": time.Now().UTC(),
		}}},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&v)
	if err != nil {
		return nil, translate("toggle voice", err)
	}
	return &v, nil
}

// ── Languages ───────────────────────────────────────────────────────────

type LanguageRepository struct{ db *database.Mongo }

func (r *LanguageRepository) ListActive(ctx context.Context) ([]models.Language, error) {
	return r.list(ctx, bson.M{"active": true})
}

func (r *LanguageRepository) ListAll(ctx context.Context) ([]models.Language, error) {
	return r.list(ctx, bson.M{})
}

// IsActive is the upload-time check: reject a target the pipeline has no
// voice for now, rather than an hour into processing.
func (r *LanguageRepository) IsActive(ctx context.Context, code string) (bool, error) {
	n, err := r.db.Languages().CountDocuments(ctx, bson.M{"code": code, "active": true})
	if err != nil {
		return false, translate("check language", err)
	}
	return n > 0, nil
}

// Upsert adds a language or reactivates an existing one, keyed on the code's
// unique index.
func (r *LanguageRepository) Upsert(ctx context.Context, name, code string) (*models.Language, error) {
	now := time.Now().UTC()
	var l models.Language
	err := r.db.Languages().FindOneAndUpdate(ctx,
		bson.M{"code": code},
		bson.M{
			"$set":         bson.M{"name": name, "active": true, "updatedAt": now},
			"$setOnInsert": bson.M{"code": code, "isDefault": false, "createdAt": now},
		},
		options.FindOneAndUpdate().SetUpsert(true).SetReturnDocument(options.After)).Decode(&l)
	if err != nil {
		return nil, translate("upsert language", err)
	}
	return &l, nil
}

func (r *LanguageRepository) SetActive(ctx context.Context, code string, active bool) (*models.Language, error) {
	var l models.Language
	err := r.db.Languages().FindOneAndUpdate(ctx,
		bson.M{"code": code},
		bson.M{"$set": bson.M{"active": active, "updatedAt": time.Now().UTC()}},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&l)
	if err != nil {
		return nil, translate("toggle language", err)
	}
	return &l, nil
}

// SetDefault clears the flag everywhere before setting it, so exactly one row
// can hold it. The clear runs first: the reverse order would briefly leave two
// defaults, and leave none if the second write failed.
func (r *LanguageRepository) SetDefault(ctx context.Context, code string) (*models.Language, error) {
	now := time.Now().UTC()
	if _, err := r.db.Languages().UpdateMany(ctx,
		bson.M{"isDefault": true},
		bson.M{"$set": bson.M{"isDefault": false, "updatedAt": now}}); err != nil {
		return nil, translate("clear default language", err)
	}

	var l models.Language
	err := r.db.Languages().FindOneAndUpdate(ctx,
		bson.M{"code": code},
		bson.M{"$set": bson.M{"isDefault": true, "updatedAt": now}},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&l)
	if err != nil {
		return nil, translate("set default language", err)
	}
	return &l, nil
}

// DeleteNonDefault refuses to remove the default language: doing so would
// leave new uploads with no target to fall back to.
func (r *LanguageRepository) DeleteNonDefault(ctx context.Context, code string) error {
	res, err := r.db.Languages().DeleteOne(ctx, bson.M{"code": code, "isDefault": false})
	if err != nil {
		return translate("delete language", err)
	}
	if res.DeletedCount == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *LanguageRepository) list(ctx context.Context, filter bson.M) ([]models.Language, error) {
	cur, err := r.db.Languages().Find(ctx, filter,
		options.Find().SetSort(bson.D{{Key: "name", Value: 1}}))
	if err != nil {
		return nil, translate("list languages", err)
	}
	return decodeAll[models.Language](ctx, cur, "list languages")
}
