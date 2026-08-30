package middleware

import (
	"log"
	"net/http"
	"runtime/debug"
	"time"

	"github.com/bhada/dubstudio/backend/internal/apierr"
)

// Logger records method, path, status and duration for every request. The
// Node app had no request logging at all.
func Logger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		log.Printf("%s %s %d %s", r.Method, r.URL.Path, rec.status, time.Since(start).Round(time.Millisecond))
	})
}

// Recoverer turns a panic into a 500 instead of killing the process. Node
// survived a throw in a handler; Go does not survive an unrecovered panic in
// the goroutine serving a request.
func Recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("panic serving %s %s: %v\n%s", r.Method, r.URL.Path, rec, debug.Stack())
				apierr.Respond(w, apierr.New(http.StatusInternalServerError, "Internal server error."))
			}
		}()
		next.ServeHTTP(w, r)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status      int
	wroteHeader bool
}

func (s *statusRecorder) WriteHeader(code int) {
	if s.wroteHeader {
		return
	}
	s.status, s.wroteHeader = code, true
	s.ResponseWriter.WriteHeader(code)
}

// Write records an implicit 200 so a handler that never calls WriteHeader is
// still logged with the status it actually sent.
func (s *statusRecorder) Write(b []byte) (int, error) {
	s.wroteHeader = true
	return s.ResponseWriter.Write(b)
}
