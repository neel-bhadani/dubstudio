// Package config loads and validates the environment. It fails fast: the Node
// version threw on missing variables at import time, which made the failure
// impossible to test; doing it here keeps the behaviour and makes it callable.
package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	Port      string
	MongoURI  string
	JWTSecret string
	ClientURL string

	// DataRoot is the artifact store the API and the worker share. Both must
	// see the same tree at the same path, or the worker claims jobs whose
	// files it cannot find.
	DataRoot string

	// ArtifactRetention is how long a finished job keeps its intermediates —
	// the separated stems, the per-line clips, the uncompressed mix. They are
	// by far the largest thing on disk and nothing reads them after the job
	// completes. Zero disables the sweep entirely.
	ArtifactRetention time.Duration

	SMTPHost string
	SMTPPort int
	SMTPUser string
	SMTPPass string
	SMTPFrom string
}

func Load() (*Config, error) {
	// A missing .env is normal in containers, where the variables come from
	// the environment directly.
	_ = godotenv.Load()

	cfg := &Config{
		Port:      env("PORT", "5000"),
		MongoURI:  os.Getenv("MONGO_URI"),
		JWTSecret: os.Getenv("JWT_SECRET"),
		ClientURL: env("CLIENT_URL", "http://localhost:3000"),
		DataRoot:  env("DATA_ROOT", "data"),

		ArtifactRetention: envDuration("ARTIFACT_RETENTION", 7*24*time.Hour),

		SMTPHost: os.Getenv("SMTP_HOST"),
		SMTPPort: envInt("SMTP_PORT", 587),
		SMTPUser: os.Getenv("SMTP_USER"),
		SMTPPass: os.Getenv("SMTP_PASS"),
		SMTPFrom: os.Getenv("SMTP_FROM"),
	}

	var missing []string
	if cfg.MongoURI == "" {
		missing = append(missing, "MONGO_URI")
	}
	// Without a secret the server would sign tokens with "", and every
	// forged token would verify. This is the one variable with no safe
	// default.
	if cfg.JWTSecret == "" {
		missing = append(missing, "JWT_SECRET")
	}
	if len(missing) > 0 {
		return nil, fmt.Errorf("missing required env vars: %s", strings.Join(missing, ", "))
	}

	return cfg, nil
}

// SMTPConfigured reports whether mail can actually be sent. Verification codes
// are logged instead when it can't.
func (c *Config) SMTPConfigured() bool {
	return c.SMTPHost != "" && c.SMTPUser != "" && c.SMTPPass != ""
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

// envDuration reads a Go duration string ("168h", "30m"). An explicit "0"
// disables whatever it controls, which is why the empty check comes first —
// unset means "use the default", not "off".
func envDuration(key string, fallback time.Duration) time.Duration {
	raw := os.Getenv(key)
	if raw == "" {
		return fallback
	}
	d, err := time.ParseDuration(raw)
	if err != nil {
		return fallback
	}
	return d
}

func envInt(key string, fallback int) int {
	n, err := strconv.Atoi(os.Getenv(key))
	if err != nil {
		return fallback
	}
	return n
}
