package main

import (
	"log/slog"
	"net/http"
	"time"
)

type accessWriter struct {
	http.ResponseWriter
	code int
}

func (w *accessWriter) WriteHeader(status int) {
	w.code = status
	w.ResponseWriter.WriteHeader(status)
}

func withLogging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		started := time.Now()
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Portal-Version", version)
		out := &accessWriter{ResponseWriter: w, code: 200}
		next.ServeHTTP(out, r)
		if out.code >= 400 || (r.URL.Path != "/readyz" && r.URL.Path != "/healthz") {
			slog.Info("request", "method", requestMethod(r.Method), "route", r.Pattern, "status", out.code, "duration_ms", time.Since(started).Milliseconds())
		}
	})
}

func requestMethod(method string) string {
	switch method {
	case http.MethodGet:
		return http.MethodGet
	case http.MethodPost:
		return http.MethodPost
	case http.MethodHead:
		return http.MethodHead
	default:
		return "other"
	}
}
