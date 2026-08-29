package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Voice is a TTS voice: either a stock voice (UserID nil, visible to
// everyone) or one a user cloned (visible only to them).
type Voice struct {
	ID              primitive.ObjectID  `bson:"_id,omitempty" json:"_id"`
	Name            string              `bson:"name" json:"name"`
	Meta            string              `bson:"meta" json:"meta"`
	Provider        string              `bson:"provider" json:"provider"`
	ProviderVoiceID *string             `bson:"providerVoiceId" json:"providerVoiceId"`
	Cloned          bool                `bson:"cloned" json:"cloned"`
	UserID          *primitive.ObjectID `bson:"userId" json:"userId"`
	SamplePath      *string             `bson:"samplePath" json:"samplePath"`
	IsActive        bool                `bson:"isActive" json:"isActive"`

	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}

// Language is a dubbing target. Codes are stored upper-case; the upload path
// checks a job's requested language against an active row here.
type Language struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"_id"`
	Name      string             `bson:"name" json:"name"`
	Code      string             `bson:"code" json:"code"`
	Active    bool               `bson:"active" json:"active"`
	IsDefault bool               `bson:"isDefault" json:"isDefault"`

	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}
