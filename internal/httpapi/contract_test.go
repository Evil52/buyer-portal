package httpapi

import (
	"encoding/json"
	"github.com/Evil52/buyer-portal/internal/order"
	"github.com/Evil52/buyer-portal/materials"
	"mime"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

func TestAPIContract(t *testing.T) {
	for _, tc := range []struct {
		method, url string
		code        int
	}{
		{"GET", "/api/orders/current", 200},
		{"POST", "/api/orders/current/approve?scenario=review", 200},
		{"GET", path + "?scenario=x", 400},
		{"GET", "/api/orders/404", 404},
		{"GET", "/api/wrong", 404},
		{"POST", path, 405},
		{"POST", path + "/approve", 409},
	} {
		w := request(t, tc.method, tc.url)
		var body struct {
			Error  string
			Number string
		}
		if w.Code != tc.code || !strings.HasPrefix(w.Header().Get("Content-Type"), "application/json") || json.Unmarshal(w.Body.Bytes(), &body) != nil || (tc.code >= 400 && body.Error == "") || (tc.code == 200 && body.Number != "853933") {
			t.Errorf("%s %s: %d body %.80s", tc.method, tc.url, w.Code, w.Body.String())
		}
	}
}

func TestMissingInvoiceAndDisposition(t *testing.T) {
	o, _ := order.Parse(materials.Order)
	o.Invoice.Number = "Счёт \"А\""
	w := httptest.NewRecorder()
	New(o, materials.Invoice).ServeHTTP(w, httptest.NewRequest("GET", path+"/invoice", nil))
	mode, params, err := mime.ParseMediaType(w.Header().Get("Content-Disposition"))
	if err != nil || mode != "attachment" || params["filename"] != "invoice-"+o.Invoice.Number+".pdf" {
		t.Errorf("invalid filename: %v", err)
	}
	o.Invoice = nil
	w = httptest.NewRecorder()
	New(o, nil).ServeHTTP(w, httptest.NewRequest("GET", path+"/invoice", nil))
	if w.Code != 404 {
		t.Error("served missing invoice")
	}
}

func TestConcurrentRequests(t *testing.T) {
	o, _ := order.Parse(materials.Order)
	api := New(o, materials.Invoice)
	var wg sync.WaitGroup
	for range 50 {
		wg.Go(func() {
			for _, url := range []string{"?scenario=received", "?scenario=matching", "?scenario=review", "?scenario=approved", "?scenario=packing", "?scenario=shipped", "/invoice", "/approve?scenario=review"} {
				method := "GET"
				if strings.HasPrefix(url, "/approve") {
					method = "POST"
				}
				w := httptest.NewRecorder()
				api.ServeHTTP(w, httptest.NewRequest(method, path+url, nil))
				if w.Code != 200 {
					t.Errorf("%s: %d", url, w.Code)
				}
			}
		})
	}
	wg.Wait()
}

func TestEncodingFailureDoesNotSendSuccess(t *testing.T) {
	w := httptest.NewRecorder()
	respond(w, 200, make(chan int))
	if w.Code != 500 || !json.Valid(w.Body.Bytes()) {
		t.Fatal("missing JSON error on encoding failure")
	}
}
