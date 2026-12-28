package main

import (
	"io/fs"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestCacheAndFraming(t *testing.T) {
	h, err := application()
	if err != nil {
		t.Fatal(err)
	}
	paths, err := fs.Glob(assets, "web/dist/assets/*.js")
	if err != nil || len(paths) == 0 {
		t.Fatal("missing production assets")
	}
	for path, want := range map[string]string{
		"/": "no-cache", "/index.html": "no-cache", "/mark.svg": "no-cache",
		strings.TrimPrefix(paths[0], "web/dist"): "public, max-age=31536000, immutable",
		"/api/orders/853933/invoice?preview=1":   "no-store", "/readyz": "no-store",
	} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if got := w.Header().Get("Cache-Control"); got != want {
			t.Errorf("%s cache=%q", path, got)
		}
		if !strings.Contains(w.Header().Get("Content-Security-Policy"), "frame-ancestors 'none'") || w.Header().Get("X-Frame-Options") != "DENY" {
			t.Errorf("%s allows framing", path)
		}
	}
}
