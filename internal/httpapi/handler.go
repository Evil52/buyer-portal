// Package httpapi serves the training order and its original invoice.
package httpapi

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"mime"
	"net/http"
	"time"

	"github.com/Evil52/buyer-portal/internal/order"
)

type endpoint func(http.ResponseWriter, *http.Request, order.View)

func withOrder(o order.Order, method string, next endpoint) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if id := r.PathValue("id"); id != "current" && id != o.Number {
			fail(w, 404, "order not found")
			return
		}
		allow := method
		if method == http.MethodGet {
			allow = "GET, HEAD"
		}
		if r.Method != method && (method != http.MethodGet || r.Method != http.MethodHead) {
			w.Header().Set("Allow", allow)
			fail(w, 405, "method not allowed")
			return
		}
		scenario := r.URL.Query().Get("scenario")
		if scenario == "" {
			scenario = "matching"
		}
		v, err := o.View(scenario)
		if err != nil {
			fail(w, 400, err.Error())
			return
		}
		if v.Invoice != nil {
			v.Invoice.URL = "/api/orders/" + o.Number + "/invoice"
		}
		next(w, r, v)
	}
}

func New(o order.Order, pdf []byte) http.Handler {
	mux := http.NewServeMux()
	register := func(method, path string, next endpoint) {
		mux.HandleFunc("/api/orders/{id}"+path, withOrder(o, method, next))
	}

	register("GET", "", func(w http.ResponseWriter, _ *http.Request, v order.View) { respond(w, 200, v) })
	register("POST", "/approve", func(w http.ResponseWriter, _ *http.Request, v order.View) {
		next, err := v.Approve()
		if err != nil {
			fail(w, 409, err.Error())
			return
		}
		respond(w, 200, next)
	})
	register("GET", "/invoice", func(w http.ResponseWriter, r *http.Request, v order.View) {
		if v.Invoice == nil || len(pdf) == 0 {
			fail(w, 404, "invoice not available")
			return
		}
		mode := "attachment"
		if r.URL.Query().Get("preview") == "1" {
			mode = "inline"
		}
		name := "invoice-" + v.Invoice.Number + ".pdf"
		w.Header().Set("Content-Type", "application/pdf")
		w.Header().Set("Content-Disposition", mime.FormatMediaType(mode, map[string]string{"filename": name}))
		http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(pdf))
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, _ *http.Request) { fail(w, 404, "not found") })
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		w.Header().Set("X-Frame-Options", "DENY")
		mux.ServeHTTP(w, r)
	})
}

func fail(w http.ResponseWriter, code int, message string) {
	respond(w, code, map[string]string{"error": message})
}

func respond(w http.ResponseWriter, code int, value any) {
	body, err := json.Marshal(value)
	if err != nil {
		slog.Error("encode response", "error", err)
		body = []byte(`{"error":"response unavailable"}`)
		code = 500
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	if _, err = w.Write(body); err != nil {
		slog.Warn("write response", "error", err)
	}
}
