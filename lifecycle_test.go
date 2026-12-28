package main

import (
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestDrainingBeforeShutdown(t *testing.T) {
	app, err := application()
	if err != nil {
		t.Fatal(err)
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	done := make(chan error, 1)
	server := &http.Server{Handler: app, ReadHeaderTimeout: time.Second}
	defer func() { _ = server.Close() }()
	go func() { done <- serve(ctx, server, listener, app, 750*time.Millisecond) }()
	addr := listener.Addr().String()
	if err := probe(addr); err != nil {
		t.Fatal(err)
	}
	cancel()
	deadline := time.Now().Add(time.Second)
	for probe(addr) == nil && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	for path, code := range map[string]int{"/readyz": 503, "/healthz": 200, "/": 200} {
		w := httptest.NewRecorder()
		app.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != code {
			t.Errorf("%s while draining: %d", path, w.Code)
		}
	}
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	if err := probe(addr); err == nil {
		t.Error("server still accepting requests")
	}
}

func TestServerError(t *testing.T) {
	app, _ := application()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	if err := listener.Close(); err != nil {
		t.Fatal(err)
	}
	server := &http.Server{Handler: app, ReadHeaderTimeout: time.Second}
	if serve(t.Context(), server, listener, app, 0) == nil {
		t.Error("missed listener error")
	}
}

func TestRunOptions(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if err := run(ctx, "127.0.0.1:0", 0); err != nil {
		t.Fatal(err)
	}
	if err := run(ctx, "127.0.0.1:0", -time.Second); err == nil {
		t.Error("accepted a negative drain time")
	}
	if err := run(ctx, "bad-address", 0); err == nil {
		t.Error("accepted a malformed address")
	}
	if err := probe("bad-address"); err == nil {
		t.Error("probe ignored malformed address")
	}
}

func TestProbeRejectsRedirect(t *testing.T) {
	server := httptest.NewServer(http.RedirectHandler("/", http.StatusTemporaryRedirect))
	defer server.Close()
	if err := probe(server.Listener.Addr().String()); err == nil {
		t.Error("redirect is not ready")
	}
}
