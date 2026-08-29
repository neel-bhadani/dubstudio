package models

import "testing"

func complete(names ...string) map[string]StageState {
	m := map[string]StageState{}
	for _, n := range names {
		m[n] = StageState{Status: "complete"}
	}
	return m
}

// NextStage decides where a retry resumes. Getting this wrong either redoes an
// hour of separation (the old rerunJob behaviour) or skips a stage whose
// artifact was never produced.
func TestNextStage(t *testing.T) {
	cases := []struct {
		name     string
		stages   map[string]StageState
		want     string
		wantMore bool
	}{
		{"nothing done", nil, "separate", true},
		{"empty map", map[string]StageState{}, "separate", true},
		{"first done", complete("separate"), "transcribe", true},
		{"three done", complete("separate", "transcribe", "translate"), "synthesize", true},
		{"all done", complete(Stages...), "", false},
		{
			// A failed stage is not a completed stage — resume must land on
			// it, not skip past it.
			name:     "failed stage is retried, not skipped",
			stages:   map[string]StageState{"separate": {Status: "complete"}, "transcribe": {Status: "failed"}},
			want:     "transcribe",
			wantMore: true,
		},
		{
			// Order comes from the Stages slice, not map iteration, which in
			// Go is deliberately randomised.
			name:     "later stage complete out of order",
			stages:   complete("synthesize", "composite"),
			want:     "separate",
			wantMore: true,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			j := &Job{Stages: tc.stages}
			got, more := j.NextStage()
			if got != tc.want || more != tc.wantMore {
				t.Fatalf("NextStage() = (%q, %v), want (%q, %v)", got, more, tc.want, tc.wantMore)
			}
		})
	}
}

// Running NextStage repeatedly on the same job must give the same answer —
// map iteration order in Go is randomised per run, so a naive implementation
// passes once and fails later.
func TestNextStageIsDeterministic(t *testing.T) {
	j := &Job{Stages: complete("separate", "transcribe")}
	for i := 0; i < 200; i++ {
		got, _ := j.NextStage()
		if got != "translate" {
			t.Fatalf("iteration %d: got %q, want %q", i, got, "translate")
		}
	}
}

func TestStagesAreInDependencyOrder(t *testing.T) {
	want := []string{"separate", "transcribe", "translate", "synthesize", "composite"}
	if len(Stages) != len(want) {
		t.Fatalf("Stages has %d entries, want %d", len(Stages), len(want))
	}
	for i := range want {
		if Stages[i] != want[i] {
			t.Fatalf("Stages[%d] = %q, want %q", i, Stages[i], want[i])
		}
	}
}
