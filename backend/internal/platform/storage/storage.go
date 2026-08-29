// Package storage owns the artifact tree on disk. Every path the API or the
// worker touches is derived here, so no other layer builds a path by string
// concatenation and no path is ever rewritten after the fact.
package storage

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// Store is rooted at DATA_ROOT. Layout:
//
//	<root>/jobs/<jobID>/source.<ext>   the upload, written once
//	<root>/jobs/<jobID>/…              every intermediate the worker produces
//	<root>/chat/<name>                 chat attachments
//
// One directory per job is the reason deleting a job is a single RemoveAll
// with nothing stranded elsewhere.
type Store struct{ root string }

func New(root string) (*Store, error) {
	abs, err := filepath.Abs(root)
	if err != nil {
		return nil, fmt.Errorf("resolve data root: %w", err)
	}
	s := &Store{root: abs}
	for _, dir := range []string{s.jobsDir(), s.ChatDir()} {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return nil, fmt.Errorf("create %s: %w", dir, err)
		}
	}
	return s, nil
}

func (s *Store) Root() string    { return s.root }
func (s *Store) jobsDir() string { return filepath.Join(s.root, "jobs") }
func (s *Store) ChatDir() string { return filepath.Join(s.root, "chat") }

// JobDir is the single canonical location for everything a job produces.
func (s *Store) JobDir(jobID string) string { return filepath.Join(s.jobsDir(), jobID) }

// CreateJobDir prepares a job's workspace.
func (s *Store) CreateJobDir(jobID string) (string, error) {
	dir := s.JobDir(jobID)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", fmt.Errorf("create job workspace: %w", err)
	}
	return dir, nil
}

// RemoveJobDir deletes a job's workspace and everything under it.
func (s *Store) RemoveJobDir(jobID string) error { return os.RemoveAll(s.JobDir(jobID)) }

// SaveJobSource streams an upload to <jobDir>/source<ext> and returns the
// path. The reader is copied straight to disk, so the file is never held in
// memory in its entirety — the Node backend buffered whole uploads.
func (s *Store) SaveJobSource(jobID, ext string, src io.Reader) (path string, written int64, err error) {
	dir, err := s.CreateJobDir(jobID)
	if err != nil {
		return "", 0, err
	}
	path = filepath.Join(dir, "source"+strings.ToLower(ext))

	out, err := os.Create(path)
	if err != nil {
		return "", 0, fmt.Errorf("create source file: %w", err)
	}
	defer out.Close()

	written, err = io.Copy(out, src)
	if err != nil {
		return "", 0, fmt.Errorf("write source file: %w", err)
	}
	return path, written, nil
}

// SaveChatMedia stores a chat attachment under a caller-supplied name and
// returns its path.
func (s *Store) SaveChatMedia(name string, src io.Reader) (string, error) {
	if err := os.MkdirAll(s.ChatDir(), 0o755); err != nil {
		return "", fmt.Errorf("create chat dir: %w", err)
	}
	path := filepath.Join(s.ChatDir(), name)
	out, err := os.Create(path)
	if err != nil {
		return "", fmt.Errorf("create chat media: %w", err)
	}
	defer out.Close()
	if _, err := io.Copy(out, src); err != nil {
		return "", fmt.Errorf("write chat media: %w", err)
	}
	return path, nil
}

// ChatMediaPath resolves a stored attachment by name, refusing anything that
// escapes the chat directory. Without this check a request for
// `../../etc/passwd` would be served happily.
func (s *Store) ChatMediaPath(name string) (string, error) {
	if name == "" || strings.ContainsRune(name, '/') || strings.ContainsRune(name, '\\') || name == ".." {
		return "", fmt.Errorf("invalid media name")
	}
	path := filepath.Join(s.ChatDir(), name)
	if !strings.HasPrefix(path, s.ChatDir()+string(os.PathSeparator)) {
		return "", fmt.Errorf("invalid media name")
	}
	return path, nil
}
