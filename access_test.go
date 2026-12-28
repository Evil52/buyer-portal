package main

import (
	"bytes"
	"log/slog"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAccessUsesRouteWithoutCustomerData(t *testing.T) {
	var buf bytes.Buffer
	old := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&buf, nil)))
	defer slog.SetDefault(old)
	app, err := application()
	if err != nil {
		t.Fatal(err)
	}
	for _, url := range []string{"/api/orders/853933?scenario=matching", "/api/orders/not-a-customer", "/secret-path"} {
		app.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", url, nil))
	}
	lines := buf.String()
	for _, raw := range []string{"853933", "not-a-customer", "secret-path", "scenario"} {
		if strings.Contains(lines, raw) {
			t.Error("raw request details in access log")
		}
	}
	if !strings.Contains(lines, "/api/orders/{id}") || !strings.Contains(lines, `"status":404`) {
		t.Error("missing route or HTTP status")
	}
}

func TestMethodLabels(t *testing.T) {
	for method, want := range map[string]string{"GET": "GET", "POST": "POST", "HEAD": "HEAD", "CUSTOM": "other"} {
		if requestMethod(method) != want {
			t.Errorf("unexpected label for %s", method)
		}
	}
}

func TestStaticRejectsWrites(t *testing.T) {
	app, _ := application()
	w := httptest.NewRecorder()
	app.ServeHTTP(w, httptest.NewRequest("POST", "/mark.svg", nil))
	if w.Code != 405 || w.Header().Get("Allow") != "GET, HEAD" {
		t.Fatal(w.Code)
	}
}
