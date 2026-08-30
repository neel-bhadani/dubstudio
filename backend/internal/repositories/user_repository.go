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

type UserRepository struct{ db *database.Mongo }

func (r *UserRepository) Create(ctx context.Context, u *models.User) error {
	now := time.Now().UTC()
	u.CreatedAt, u.UpdatedAt = now, now
	if u.Role == "" {
		u.Role = models.RoleUser
	}
	if u.ID.IsZero() {
		u.ID = primitive.NewObjectID()
	}
	_, err := r.db.Users().InsertOne(ctx, u)
	return translate("insert user", err)
}

func (r *UserRepository) ByID(ctx context.Context, id primitive.ObjectID) (*models.User, error) {
	return r.one(ctx, bson.M{"_id": id}, "find user by id")
}

func (r *UserRepository) ByEmail(ctx context.Context, email string) (*models.User, error) {
	return r.one(ctx, bson.M{"email": email}, "find user by email")
}

// ByIdentifier backs the login form, which accepts either an email or a
// username in one field.
func (r *UserRepository) ByIdentifier(ctx context.Context, identifier string) (*models.User, error) {
	filter := bson.M{"$or": []bson.M{{"email": identifier}, {"username": identifier}}}
	return r.one(ctx, filter, "find user by identifier")
}

// ByVerificationToken and the two below all require an unexpired row: an
// expired token must look exactly like a wrong one.
func (r *UserRepository) ByVerificationToken(ctx context.Context, digest string) (*models.User, error) {
	return r.one(ctx, bson.M{
		"verificationToken":   digest,
		"verificationExpires": bson.M{"$gt": time.Now().UTC()},
	}, "find user by verification token")
}

func (r *UserRepository) ByVerificationCode(ctx context.Context, email, code string) (*models.User, error) {
	return r.one(ctx, bson.M{
		"email":               email,
		"verificationCode":    code,
		"verificationExpires": bson.M{"$gt": time.Now().UTC()},
	}, "find user by verification code")
}

func (r *UserRepository) ByResetToken(ctx context.Context, digest string) (*models.User, error) {
	return r.one(ctx, bson.M{
		"resetPasswordToken":   digest,
		"resetPasswordExpires": bson.M{"$gt": time.Now().UTC()},
	}, "find user by reset token")
}

// TakenBy reports whether some *other* user already holds this username or
// email. The unique indexes are the real guarantee; this exists to turn a
// would-be 500 into a 409 with a useful message.
func (r *UserRepository) TakenBy(ctx context.Context, exclude primitive.ObjectID, username, email string) (bool, error) {
	or := []bson.M{}
	if username != "" {
		or = append(or, bson.M{"username": username})
	}
	if email != "" {
		or = append(or, bson.M{"email": email})
	}
	if len(or) == 0 {
		return false, nil
	}
	filter := bson.M{"$or": or}
	if !exclude.IsZero() {
		filter["_id"] = bson.M{"$ne": exclude}
	}
	n, err := r.db.Users().CountDocuments(ctx, filter)
	if err != nil {
		return false, translate("check user uniqueness", err)
	}
	return n > 0, nil
}

func (r *UserRepository) Update(ctx context.Context, id primitive.ObjectID, set bson.M) (*models.User, error) {
	set["updatedAt"] = time.Now().UTC()
	return r.findAndUpdate(ctx, bson.M{"_id": id}, bson.M{"$set": set}, "update user")
}

// SetVerification stores the digest, code and expiry in one write.
func (r *UserRepository) SetVerification(ctx context.Context, id primitive.ObjectID, digest, code string, expires time.Time) error {
	_, err := r.db.Users().UpdateByID(ctx, id, bson.M{"$set": bson.M{
		"verificationToken":   digest,
		"verificationCode":    code,
		"verificationExpires": expires,
		"updatedAt":           time.Now().UTC(),
	}})
	return translate("set verification", err)
}

// MarkVerified flips the flag and clears the credentials in the same update,
// so a verification link can never be replayed.
func (r *UserRepository) MarkVerified(ctx context.Context, id primitive.ObjectID) error {
	_, err := r.db.Users().UpdateByID(ctx, id, bson.M{"$set": bson.M{
		"emailVerified":       true,
		"verificationToken":   nil,
		"verificationCode":    nil,
		"verificationExpires": nil,
		"updatedAt":           time.Now().UTC(),
	}})
	return translate("mark verified", err)
}

func (r *UserRepository) SetResetToken(ctx context.Context, id primitive.ObjectID, digest string, expires time.Time) error {
	_, err := r.db.Users().UpdateByID(ctx, id, bson.M{"$set": bson.M{
		"resetPasswordToken":   digest,
		"resetPasswordExpires": expires,
		"updatedAt":            time.Now().UTC(),
	}})
	return translate("set reset token", err)
}

// SetPassword also clears any outstanding reset token: once the password has
// changed, a link still sitting in an inbox must stop working.
func (r *UserRepository) SetPassword(ctx context.Context, id primitive.ObjectID, hashed string) error {
	_, err := r.db.Users().UpdateByID(ctx, id, bson.M{"$set": bson.M{
		"password":             hashed,
		"resetPasswordToken":   nil,
		"resetPasswordExpires": nil,
		"updatedAt":            time.Now().UTC(),
	}})
	return translate("set password", err)
}

func (r *UserRepository) Delete(ctx context.Context, id primitive.ObjectID) error {
	res, err := r.db.Users().DeleteOne(ctx, bson.M{"_id": id})
	if err != nil {
		return translate("delete user", err)
	}
	if res.DeletedCount == 0 {
		return ErrNotFound
	}
	return nil
}

// List backs the admin user table.
func (r *UserRepository) List(ctx context.Context, search string, page Page) ([]models.User, int64, error) {
	filter := bson.M{}
	if search != "" {
		filter = caseInsensitive(search, "first_name", "last_name", "username", "email")
	}

	total, err := r.db.Users().CountDocuments(ctx, filter)
	if err != nil {
		return nil, 0, translate("count users", err)
	}

	cur, err := r.db.Users().Find(ctx, filter, options.Find().
		SetSort(newestFirst).
		SetSkip(page.skip()).
		SetLimit(page.limit()))
	if err != nil {
		return nil, 0, translate("list users", err)
	}
	users, err := decodeAll[models.User](ctx, cur, "list users")
	return users, total, err
}

// ByIDs resolves a set of participants in one round trip, which is what keeps
// the chat list from issuing a query per conversation.
func (r *UserRepository) ByIDs(ctx context.Context, ids []primitive.ObjectID) ([]models.User, error) {
	if len(ids) == 0 {
		return []models.User{}, nil
	}
	cur, err := r.db.Users().Find(ctx, bson.M{"_id": bson.M{"$in": ids}})
	if err != nil {
		return nil, translate("find users by ids", err)
	}
	return decodeAll[models.User](ctx, cur, "find users by ids")
}

// AdminIDs lists every admin, the people a new support chat is opened with.
func (r *UserRepository) AdminIDs(ctx context.Context) ([]primitive.ObjectID, error) {
	cur, err := r.db.Users().Find(ctx, bson.M{"role": models.RoleAdmin},
		options.Find().SetProjection(bson.M{"_id": 1}))
	if err != nil {
		return nil, translate("list admins", err)
	}
	defer cur.Close(ctx)

	ids := []primitive.ObjectID{}
	for cur.Next(ctx) {
		var row struct {
			ID primitive.ObjectID `bson:"_id"`
		}
		if err := cur.Decode(&row); err != nil {
			return nil, translate("list admins", err)
		}
		ids = append(ids, row.ID)
	}
	return ids, translate("list admins", cur.Err())
}

func (r *UserRepository) Count(ctx context.Context) (int64, error) {
	n, err := r.db.Users().CountDocuments(ctx, bson.M{})
	return n, translate("count users", err)
}

// Recent backs the admin dashboard's activity panel.
func (r *UserRepository) Recent(ctx context.Context, limit int64) ([]models.User, error) {
	cur, err := r.db.Users().Find(ctx, bson.M{}, options.Find().
		SetSort(newestFirst).SetLimit(limit))
	if err != nil {
		return nil, translate("recent users", err)
	}
	return decodeAll[models.User](ctx, cur, "recent users")
}

func (r *UserRepository) one(ctx context.Context, filter bson.M, op string) (*models.User, error) {
	var u models.User
	if err := r.db.Users().FindOne(ctx, filter).Decode(&u); err != nil {
		return nil, translate(op, err)
	}
	return &u, nil
}

func (r *UserRepository) findAndUpdate(ctx context.Context, filter, update bson.M, op string) (*models.User, error) {
	var u models.User
	err := r.db.Users().FindOneAndUpdate(ctx, filter, update,
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&u)
	if err != nil {
		return nil, translate(op, err)
	}
	return &u, nil
}
