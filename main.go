package main

import (
	"context"
	"embed"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/Evil52/buyer-portal/internal/httpapi"
	"github.com/Evil52/buyer-portal/internal/order"
	"github.com/Evil52/buyer-portal/materials"
)

//go:embed web/dist
var assets embed.FS

var version = "local"

type portal struct {
	http.Handler
	draining atomic.Bool
}

func application() (*portal, error) {
	data, err := order.Parse(materials.Order)
	if err != nil {
		return nil, err
	}
	public, err := fs.Sub(assets, "web/dist")
	if err != nil {
		return nil, err
	}
	app := &portal{}
	mux := http.NewServeMux()
	mux.Handle("/api/", httpapi.New(data, materials.Invoice))
	mux.HandleFunc("GET /healthz", ok)
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		if app.draining.Load() {
			http.Error(w, "draining", http.StatusServiceUnavailable)
			return
		}
		ok(w, r)
	})
	mux.Handle("/", static(public))
	app.Handler = withLogging(mux)
	return app, nil
}

func ok(w http.ResponseWriter, _ *http.Request) {
	_, _ = fmt.Fprintln(w, "ok")
}

func static(public fs.FS) http.Handler {
	files := http.FileServerFS(public)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" && r.Method != "HEAD" {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		path := r.URL.Path
		if path != "/" {
			info, err := fs.Stat(public, strings.TrimPrefix(path, "/"))
			if err != nil || info.IsDir() {
				http.NotFound(w, r)
				return
			}
		}
		cache := "no-cache"
		// Only Vite's fingerprinted files are placed under /assets/.
		if strings.HasPrefix(path, "/assets/") {
			cache = "public, max-age=31536000, immutable"
		}
		w.Header().Set("Cache-Control", cache)
		w.Header().Set("Content-Security-Policy", "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
		files.ServeHTTP(w, r)
	})
}

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)).With("version", version))
	addr := flag.String("addr", "127.0.0.1:8080", "HTTP listen address")
	drain := flag.Duration("drain", 0, "wait after failing readiness before closing the listener")
	check := flag.Bool("healthcheck", false, "check readiness on the local port and exit")
	flag.Parse()
	if *check {
		if err := probe(*addr); err != nil {
			slog.Error("not ready", "error", err)
			os.Exit(1)
		}
		return
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, *addr, *drain); err != nil {
		slog.Error("server stopped", "error", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, addr string, drain time.Duration) error {
	if drain < 0 {
		return errors.New("negative drain time")
	}
	app, err := application()
	if err != nil {
		return err
	}
	listener, err := net.Listen("tcp", addr)
	if err != nil {
		return err
	}
	srv := &http.Server{Handler: app, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: 60 * time.Second}
	slog.Info("listening", "address", listener.Addr().String())
	return serve(ctx, srv, listener, app, drain)
}

func serve(ctx context.Context, srv *http.Server, listener net.Listener, app *portal, drain time.Duration) error {
	done := make(chan error, 1)
	go func() { done <- srv.Serve(listener) }()
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		app.draining.Store(true)
		time.Sleep(drain)
		timeout, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(timeout)
	}
}

func probe(addr string) error {
	_, port, err := net.SplitHostPort(addr)
	if err != nil {
		return err
	}
	client := http.Client{Timeout: 2 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Get("http://127.0.0.1:" + port + "/readyz")
	if err != nil {
		return err
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("readiness returned %s", res.Status)
	}
	return nil
}
