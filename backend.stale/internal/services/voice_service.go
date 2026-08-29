package services

import (
	"context"
	"strings"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/repositories"
)

const defaultVoiceProvider = "elevenlabs"

type VoiceService struct{ repos *repositories.Set }

func NewVoiceService(r *repositories.Set) *VoiceService { return &VoiceService{repos: r} }

// List returns the stock voices plus the caller's own clones.
func (s *VoiceService) List(ctx context.Context, userID primitive.ObjectID) ([]models.Voice, error) {
	list, err := s.repos.Voices.ListVisible(ctx, userID)
	return list, internalErr("Could not load voices.", err)
}

type VoiceInput struct {
	Name            string
	Meta            string
	Provider        string
	ProviderVoiceID string
}

// Create registers a cloned voice owned by the caller.
func (s *VoiceService) Create(ctx context.Context, userID primitive.ObjectID, in VoiceInput) (*models.Voice, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apierr.BadRequest("Name is required.")
	}

	provider := strings.TrimSpace(in.Provider)
	if provider == "" {
		provider = defaultVoiceProvider
	}

	voice := &models.Voice{
		Name:     name,
		Meta:     strings.TrimSpace(in.Meta),
		Provider: provider,
		Cloned:   true,
		UserID:   &userID,
		IsActive: true,
	}
	if id := strings.TrimSpace(in.ProviderVoiceID); id != "" {
		voice.ProviderVoiceID = &id
	}

	if err := s.repos.Voices.Create(ctx, voice); err != nil {
		return nil, internalErr("Could not create the voice.", err)
	}
	return voice, nil
}

// Rename and Delete are scoped to the owner, so a stock voice — which has no
// owner — can never be renamed or removed through the user API.
func (s *VoiceService) Rename(ctx context.Context, id, userID primitive.ObjectID, name string) (*models.Voice, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, apierr.BadRequest("Name is required.")
	}
	voice, err := s.repos.Voices.RenameOwned(ctx, id, userID, name)
	return voice, wrap(err, "Voice not found.")
}

func (s *VoiceService) Delete(ctx context.Context, id, userID primitive.ObjectID) error {
	return wrap(s.repos.Voices.DeleteOwned(ctx, id, userID), "Voice not found.")
}
