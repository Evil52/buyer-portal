package main

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestApplicationRoutes(t *testing.T) {
	handler, err := application()
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		path     string
		code     int
		fragment string
	}{
		{"/", 200, "<html lang=\"ru\">"},
		{"/api/orders/853933", 200, "13178600"},
		{"/healthz", 200, "ok"},
		{"/readyz", 200, "ok"},
		{"/materials/order.json", 404, ""},
		{"/assets/", 404, ""},
		{"/api/unknown", 404, ""},
	} {
		r := httptest.NewRequest("GET", test.path, nil)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != test.code || !strings.Contains(w.Body.String(), test.fragment) {
			t.Errorf("%s: got status %d, want %d containing %q", test.path, w.Code, test.code, test.fragment)
		}
	}
}
