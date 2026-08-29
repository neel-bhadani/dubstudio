package services

import (
	"context"
	"strings"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/repositories"
)

// LanguageService manages the dubbing target catalogue. Codes are normalised
// to upper case at every entry point, because the upload path compares against
// them exactly and a lower-case row would be silently unreachable.
type LanguageService struct{ repos *repositories.Set }

func NewLanguageService(r *repositories.Set) *LanguageService {
	return &LanguageService{repos: r}
}

func (s *LanguageService) ListActive(ctx context.Context) ([]models.Language, error) {
	list, err := s.repos.Languages.ListActive(ctx)
	return list, internalErr("Could not load languages.", err)
}

func (s *LanguageService) ListAll(ctx context.Context) ([]models.Language, error) {
	list, err := s.repos.Languages.ListAll(ctx)
	return list, internalErr("Could not load languages.", err)
}

func (s *LanguageService) Add(ctx context.Context, name, code string) (*models.Language, error) {
	name = strings.TrimSpace(name)
	code = normalizeCode(code)
	if name == "" || code == "" {
		return nil, apierr.BadRequest("Name and code are required.")
	}
	lang, err := s.repos.Languages.Upsert(ctx, name, code)
	return lang, internalErr("Could not add the language.", err)
}

func (s *LanguageService) SetDefault(ctx context.Context, code string) (*models.Language, error) {
	code = normalizeCode(code)
	if code == "" {
		return nil, apierr.BadRequest("Code is required.")
	}
	lang, err := s.repos.Languages.SetDefault(ctx, code)
	return lang, wrap(err, "Language not found.")
}

func (s *LanguageService) SetActive(ctx context.Context, code string, active bool) (*models.Language, error) {
	lang, err := s.repos.Languages.SetActive(ctx, normalizeCode(code), active)
	return lang, wrap(err, "Language not found.")
}

// Remove refuses to delete the default language, which is enforced in the
// delete filter itself rather than by a read-then-check.
func (s *LanguageService) Remove(ctx context.Context, code string) error {
	err := s.repos.Languages.DeleteNonDefault(ctx, normalizeCode(code))
	return wrap(err, "Language not found, or it is the default.")
}

func normalizeCode(code string) string { return strings.ToUpper(strings.TrimSpace(code)) }
