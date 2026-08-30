package database

import (
	"context"
	"fmt"
	"log"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// EnsureIndexes creates the indexes Mongoose used to declare in the schemas.
// Mongoose built these implicitly on model registration; in Go it has to be
// explicit, and the unique ones matter for correctness — without them,
// concurrent signups can create duplicate usernames.
func (m *Mongo) EnsureIndexes(ctx context.Context) error {
	// A fresh builder per index, never a shared one: CreateOne writes the
	// generated index name back into the options it is handed, so reusing a
	// single value makes every later unique index ask for the first one's
	// name and fail with IndexKeySpecsConflict.
	unique := func() *options.IndexOptions { return options.Index().SetUnique(true) }

	specs := []struct {
		col   *mongo.Collection
		model mongo.IndexModel
	}{
		{m.Users(), mongo.IndexModel{Keys: bson.D{{Key: "email", Value: 1}}, Options: unique()}},
		{m.Users(), mongo.IndexModel{Keys: bson.D{{Key: "username", Value: 1}}, Options: unique()}},
		{m.Plans(), mongo.IndexModel{Keys: bson.D{{Key: "key", Value: 1}}, Options: unique()}},
		{m.Languages(), mongo.IndexModel{Keys: bson.D{{Key: "code", Value: 1}}, Options: unique()}},
		{m.Subscriptions(), mongo.IndexModel{Keys: bson.D{{Key: "userId", Value: 1}}, Options: unique()}},

		{m.Jobs(), mongo.IndexModel{Keys: bson.D{{Key: "userId", Value: 1}, {Key: "createdAt", Value: -1}}}},
		// The queue's claim and reaper both scan on status plus lease.
		{m.Jobs(), mongo.IndexModel{Keys: bson.D{{Key: "status", Value: 1}, {Key: "leaseUntil", Value: 1}}}},
		{m.Invoices(), mongo.IndexModel{Keys: bson.D{{Key: "userId", Value: 1}, {Key: "issuedAt", Value: -1}}}},
		{m.Voices(), mongo.IndexModel{Keys: bson.D{{Key: "userId", Value: 1}}}},
		{m.Notifications(), mongo.IndexModel{Keys: bson.D{{Key: "userId", Value: 1}, {Key: "createdAt", Value: -1}}}},
		{m.Notifications(), mongo.IndexModel{Keys: bson.D{{Key: "userId", Value: 1}, {Key: "read", Value: 1}}}},
		{m.Chats(), mongo.IndexModel{Keys: bson.D{{Key: "participants", Value: 1}}}},
		{m.Chats(), mongo.IndexModel{Keys: bson.D{{Key: "lastMessageAt", Value: -1}}}},
		{m.Messages(), mongo.IndexModel{Keys: bson.D{{Key: "chatId", Value: 1}, {Key: "createdAt", Value: -1}}}},
		// Presence records are read sorted by recency, and a worker that
		// never comes back should not sit in the collection forever — an
		// hour is far past the point where it counts as online.
		{m.Workers(), mongo.IndexModel{
			Keys:    bson.D{{Key: "lastSeenAt", Value: -1}},
			Options: options.Index().SetExpireAfterSeconds(3600),
		}},
	}

	for _, s := range specs {
		if _, err := s.col.Indexes().CreateOne(ctx, s.model); err != nil {
			return fmt.Errorf("create index on %s: %w", s.col.Name(), err)
		}
	}
	log.Printf("indexes ensured (%d definitions)", len(specs))
	return nil
}
