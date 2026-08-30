package models

import "time"

// A worker announces itself into the `workers` collection so the API can say
// whether anything is actually processing.
//
// Without this the failure is silent and expensive: with no worker running, an
// upload is accepted, a credit is charged, and the job sits queued forever
// while the interface reports it as "next up". Nothing anywhere says that
// nothing is listening.
//
// The worker is the author of these documents; the API only ever reads them.

// Worker status values.
const (
	WorkerIdle = "idle"
	WorkerBusy = "busy"
)

// WorkerStaleAfter is how long a worker may go unheard from before it stops
// counting as online.
//
// It matches the job lease for a reason: a worker that has missed enough beats
// to look offline here is also one whose lease is about to lapse, so the two
// views of "this worker is gone" agree. The worker announces itself several
// times within this window, so a single slow write is not mistaken for a
// crash — scripts/check_contract.py enforces that margin.
const WorkerStaleAfter = 90 * time.Second

type Worker struct {
	// ID is the worker's self-assigned identity — hostname and pid — so a
	// restarted worker replaces its own record rather than adding another.
	ID         string    `bson:"_id" json:"id"`
	Status     string    `bson:"status" json:"status"`
	JobID      string    `bson:"jobId,omitempty" json:"jobId,omitempty"`
	Stage      string    `bson:"stage,omitempty" json:"stage,omitempty"`
	StartedAt  time.Time `bson:"startedAt" json:"startedAt"`
	LastSeenAt time.Time `bson:"lastSeenAt" json:"lastSeenAt"`
}

// Online reports whether this worker has been heard from recently enough to
// be believed.
func (w *Worker) Online(now time.Time) bool {
	return now.Sub(w.LastSeenAt) < WorkerStaleAfter
}
