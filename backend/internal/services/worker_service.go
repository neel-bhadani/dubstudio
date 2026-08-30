package services

import (
	"context"
	"time"

	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/repositories"
)

// WorkerService answers one question: is anything actually processing?
//
// It is a read-only view of records the Python worker writes. Nothing here
// can start, stop or reach a worker — the two processes still never talk.
type WorkerService struct{ repos *repositories.Set }

func NewWorkerService(r *repositories.Set) *WorkerService { return &WorkerService{repos: r} }

// Presence is the worker pool as the health endpoint reports it.
type Presence struct {
	Online int `json:"online"`
	Busy   int `json:"busy"`
	// Known counts records that still exist, including workers long gone.
	// Online below Known is how a crashed worker shows up.
	Known      int             `json:"known"`
	LastSeenAt *time.Time      `json:"lastSeenAt,omitempty"`
	Workers    []models.Worker `json:"detail,omitempty"`
}

// Report describes every worker the database has heard of.
func (s *WorkerService) Report(ctx context.Context) (*Presence, error) {
	workers, err := s.repos.Workers.List(ctx)
	if err != nil {
		return nil, internalErr("Could not read worker status.", err)
	}

	now := time.Now().UTC()
	presence := &Presence{Known: len(workers), Workers: workers}
	for i := range workers {
		if !workers[i].Online(now) {
			continue
		}
		presence.Online++
		if workers[i].Status == models.WorkerBusy {
			presence.Busy++
		}
	}
	// Sorted by recency, so the first is the most recent beat from anyone.
	if len(workers) > 0 {
		seen := workers[0].LastSeenAt
		presence.LastSeenAt = &seen
	}
	return presence, nil
}

// AnyOnline is the cheap form, for the job status endpoint.
func (s *WorkerService) AnyOnline(ctx context.Context) (bool, error) {
	n, err := s.repos.Workers.CountOnline(ctx, time.Now().UTC().Add(-models.WorkerStaleAfter))
	if err != nil {
		return false, internalErr("Could not read worker status.", err)
	}
	return n > 0, nil
}
