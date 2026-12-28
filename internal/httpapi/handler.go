// Package httpapi serves the training order and its original invoice.
package httpapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"time"

	"github.com/Evil52/buyer-portal/internal/order"
)

func New(o order.Order, pdf []byte) http.Handler {
	path := "/api/orders/" + o.Number
	invoice := *o.Invoice
	invoice.URL = path + "/invoice"
	o.Invoice = &invoice
	mux := http.NewServeMux()

	type action func(http.ResponseWriter, *http.Request, order.View)
	withView := func(next action) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "no-store")
			id := r.URL.Query().Get("scenario")
			if id == "" {
				id = "matching"
			}
			v, err := o.View(id)
			if err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
			next(w, r, v)
		}
	}
	mux.HandleFunc("GET "+path, withView(func(w http.ResponseWriter, _ *http.Request, v order.View) {
		writeView(w, v)
	}))
	mux.HandleFunc("POST "+path+"/approve", withView(func(w http.ResponseWriter, _ *http.Request, v order.View) {
		next, err := v.Approve()
		if err != nil {
			http.Error(w, err.Error(), http.StatusConflict)
			return
		}
		writeView(w, next)
	}))
	mux.HandleFunc("GET "+invoice.URL, withView(func(w http.ResponseWriter, r *http.Request, v order.View) {
		if v.Invoice == nil {
			http.NotFound(w, r)
			return
		}
		mode := "attachment"
		if r.URL.Query().Get("preview") == "1" {
			mode = "inline"
		}
		name := "invoice-" + invoice.Number + ".pdf"
		w.Header().Set("Content-Type", "application/pdf")
		w.Header().Set("Content-Disposition", mode+`; filename="`+name+`"`)
		http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(pdf))
	}))
	return mux
}

func writeView(w http.ResponseWriter, v order.View) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(v)
}
