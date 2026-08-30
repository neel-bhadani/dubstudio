package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Job lifecycle. The Node enum had five overlapping "in flight" values
// (uploading/transcribing/processing/generating) that were never used
// consistently; per-stage detail now lives in Stage and Stages instead.
const (
	JobQueued   = "queued"
	JobRunning  = "running"
	JobComplete = "complete"
	JobFailed   = "failed"
)

// Stages lists the pipeline in dependency order. Each stage consumes the
// previous one's artifact, which is what makes a per-stage checkpoint
// meaningful.
var Stages = []string{"separate", "transcribe", "translate", "synthesize", "composite"}

// MaxAttempts caps automatic retries so a job that fails deterministically
// doesn't cycle through the queue forever.
const MaxAttempts = 3

// StageState records one stage's outcome so a retry can resume rather than
// re-running an hour of separation to get back to where it failed.
type StageState struct {
	Status      string     `bson:"status" json:"status"` // complete | failed
	Artifact    string     `bson:"artifact,omitempty" json:"artifact,omitempty"`
	Error       string     `bson:"error,omitempty" json:"error,omitempty"`
	CompletedAt *time.Time `bson:"completedAt,omitempty" json:"completedAt,omitempty"`
	Seconds     float64    `bson:"seconds,omitempty" json:"seconds,omitempty"`
	// Metrics is whatever the stage measured about its own output — synthesis
	// reports how many lines it placed and how many overran their slot. Written
	// only by the worker; the API reads it and never sets it.
	Metrics map[string]any `bson:"metrics,omitempty" json:"metrics,omitempty"`
}

type Clip struct {
	Index    int     `bson:"index" json:"index"`
	S3Key    string  `bson:"s3Key" json:"s3Key"`
	Text     string  `bson:"text" json:"text"`
	StartSec float64 `bson:"startSec" json:"startSec"`
	EndSec   float64 `bson:"endSec" json:"endSec"`
	Rank     int     `bson:"rank" json:"rank"`
}

type Job struct {
	ID               primitive.ObjectID `bson:"_id,omitempty" json:"_id"`
	UserID           primitive.ObjectID `bson:"userId" json:"userId"`
	ShowName         string             `bson:"showName" json:"showName"`
	Title            string             `bson:"title" json:"title"`
	OriginalFilename string             `bson:"originalFilename" json:"originalFilename"`
	DurationSeconds  float64            `bson:"durationSeconds" json:"durationSeconds"`

	// SourcePath and OutputPath both live under the job's artifact directory.
	// The worker reads and writes these directly — media never crosses HTTP.
	SourcePath string `bson:"sourcePath" json:"sourcePath"`
	OutputPath string `bson:"outputPath,omitempty" json:"outputPath,omitempty"`

	Status       string `bson:"status" json:"status"`
	Language     string `bson:"language" json:"language"` // target language code
	VoiceProfile string `bson:"voiceProfile" json:"voiceProfile"`
	ErrorMessage string `bson:"errorMessage,omitempty" json:"errorMessage,omitempty"`

	Stage    string                `bson:"stage,omitempty" json:"stage,omitempty"`
	Progress float64               `bson:"progress" json:"progress"`
	Stages   map[string]StageState `bson:"stages,omitempty" json:"stages,omitempty"`

	// Queue bookkeeping. A worker claims a job by setting WorkerID and a
	// LeaseUntil in the future, then extends the lease while it works. If the
	// worker dies the lease lapses and the job is claimable again — this is
	// the entire crash-recovery mechanism.
	Attempts   int       `bson:"attempts" json:"attempts"`
	WorkerID   string    `bson:"workerId,omitempty" json:"workerId,omitempty"`
	LeaseUntil time.Time `bson:"leaseUntil" json:"leaseUntil"`
	Priority   int       `bson:"priority" json:"priority"`

	// CreditCharged guards the refund path: a credit is consumed at enqueue
	// and returned at most once if the job fails for a non-user reason.
	CreditCharged bool `bson:"creditCharged" json:"creditCharged"`

	// Notified records that the owner has been told this job finished. The
	// worker writes the outcome straight to Mongo and never calls the API, so
	// nothing would otherwise tell the person who is waiting.
	Notified bool `bson:"notified,omitempty" json:"notified,omitempty"`

	// ArtifactsPruned records that the intermediates have been reclaimed. The
	// delivered file and the original upload are still there; the stems, the
	// per-line clips and the uncompressed mix are not.
	ArtifactsPruned bool `bson:"artifactsPruned,omitempty" json:"artifactsPruned,omitempty"`

	Transcript bson.M `bson:"transcript,omitempty" json:"transcript,omitempty"`
	Clips      []Clip `bson:"clips,omitempty" json:"clips,omitempty"`

	CreatedAt  time.Time  `bson:"createdAt" json:"createdAt"`
	UpdatedAt  time.Time  `bson:"updatedAt" json:"updatedAt"`
	StartedAt  *time.Time `bson:"startedAt,omitempty" json:"startedAt,omitempty"`
	FinishedAt *time.Time `bson:"finishedAt,omitempty" json:"finishedAt,omitempty"`
}

// NextStage returns the first stage that hasn't completed, and whether any
// work remains. Used by both the retry path and the worker.
func (j *Job) NextStage() (string, bool) {
	for _, s := range Stages {
		if st, ok := j.Stages[s]; !ok || st.Status != "complete" {
			return s, true
		}
	}
	return "", false
}

// InFlight reports whether the queue currently owns this job, which is what
// makes it undeletable and un-retryable.
func (j *Job) InFlight() bool {
	return j.Status == JobQueued || j.Status == JobRunning
}
