// Package database owns the Mongo connection and the index definitions.
// Repositories take a *Mongo and ask it for collections; nothing else in the
// codebase constructs a driver client.
package database

import (
	"context"
	"fmt"
	"log"
	"net/url"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"github.com/bhada/dubstudio/backend/internal/models"
)

type Mongo struct {
	Client *mongo.Client
	DB     *mongo.Database
}

// Connect dials Mongo and verifies the connection. Unlike the Node version,
// which logged a connection error and carried on serving requests that would
// all fail, this returns the error so startup can abort.
func Connect(ctx context.Context, uri string) (*Mongo, error) {
	dialCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	client, err := mongo.Connect(dialCtx, options.Client().ApplyURI(uri))
	if err != nil {
		return nil, fmt.Errorf("mongo connect: %w", err)
	}
	if err := client.Ping(dialCtx, nil); err != nil {
		return nil, fmt.Errorf("mongo ping: %w", err)
	}

	name, err := DatabaseName(uri)
	if err != nil {
		return nil, err
	}

	log.Printf("MongoDB connected (database %q)", name)
	return &Mongo{Client: client, DB: client.Database(name)}, nil
}

func (m *Mongo) Close(ctx context.Context) error { return m.Client.Disconnect(ctx) }

func (m *Mongo) Col(name string) *mongo.Collection { return m.DB.Collection(name) }

func (m *Mongo) Users() *mongo.Collection         { return m.Col(models.ColUsers) }
func (m *Mongo) Jobs() *mongo.Collection          { return m.Col(models.ColJobs) }
func (m *Mongo) Plans() *mongo.Collection         { return m.Col(models.ColPlans) }
func (m *Mongo) Subscriptions() *mongo.Collection { return m.Col(models.ColSubscriptions) }
func (m *Mongo) Invoices() *mongo.Collection      { return m.Col(models.ColInvoices) }
func (m *Mongo) Voices() *mongo.Collection        { return m.Col(models.ColVoices) }
func (m *Mongo) Languages() *mongo.Collection     { return m.Col(models.ColLanguages) }
func (m *Mongo) Notifications() *mongo.Collection { return m.Col(models.ColNotifications) }
func (m *Mongo) Chats() *mongo.Collection         { return m.Col(models.ColChats) }
func (m *Mongo) Messages() *mongo.Collection      { return m.Col(models.ColMessages) }
func (m *Mongo) Workers() *mongo.Collection       { return m.Col(models.ColWorkers) }

// DatabaseName pulls the db name out of a mongodb:// URI.
//
// The Go driver, unlike Mongoose, does not infer the database from the
// connection string — Database() must be told the name explicitly.
func DatabaseName(uri string) (string, error) {
	parsed, err := url.Parse(uri)
	if err != nil {
		return "", fmt.Errorf("invalid MONGO_URI: %w", err)
	}
	name := strings.TrimPrefix(parsed.Path, "/")
	if name == "" {
		return "", fmt.Errorf("MONGO_URI must include a database name (e.g. mongodb://host:27017/dubstudio)")
	}
	return name, nil
}
