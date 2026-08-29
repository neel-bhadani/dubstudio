package apierr

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
)

// Error carries an HTTP status alongside a client-safe message, replacing the
// Node ApiError class.
type Error struct {
	Status  int
	Message string
	// Err is logged but never sent to the client — it's where the driver
	// error or stack detail goes.
	Err error
}

func (e *Error) Error() string {
	if e.Err != nil {
		return e.Message + ": " + e.Err.Error()
	}
	return e.Message
}

func (e *Error) Unwrap() error { return e.Err }

func New(status int, msg string) *Error {
	return &Error{Status: status, Message: msg}
}

func Wrap(status int, msg string, err error) *Error {
	return &Error{Status: status, Message: msg, Err: err}
}

func BadRequest(msg string) *Error   { return New(http.StatusBadRequest, msg) }
func Unauthorized(msg string) *Error { return New(http.StatusUnauthorized, msg) }
func Forbidden(msg string) *Error    { return New(http.StatusForbidden, msg) }
func NotFound(msg string) *Error     { return New(http.StatusNotFound, msg) }
func Conflict(msg string) *Error     { return New(http.StatusConflict, msg) }

// JSON writes any value as a JSON response.
func JSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if v == nil {
		return
	}
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.Printf("failed to encode response: %v", err)
	}
}

// Respond writes err as JSON, matching the Node error middleware's shape:
// {"message": "..."} with the status from the error, defaulting to 500.
//
// Unrecognised errors are deliberately flattened to a generic message so
// driver internals don't leak to the client.
func Respond(w http.ResponseWriter, err error) {
	var apiErr *Error
	if errors.As(err, &apiErr) {
		if apiErr.Err != nil {
			log.Printf("api error (%d): %v", apiErr.Status, apiErr)
		}
		JSON(w, apiErr.Status, map[string]string{"message": apiErr.Message})
		return
	}

	log.Printf("unhandled error: %v", err)
	JSON(w, http.StatusInternalServerError, map[string]string{
		"message": "Internal server error.",
	})
}
