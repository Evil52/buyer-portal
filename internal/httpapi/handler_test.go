package httpapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Evil52/buyer-portal/internal/order"
	"github.com/Evil52/buyer-portal/materials"
)

const path = "/api/orders/853933"

func request(t *testing.T, method, url string) *httptest.ResponseRecorder {
	t.Helper()
	o, err := order.Parse(materials.Order)
	if err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	New(o, materials.Invoice).ServeHTTP(w, httptest.NewRequest(method, url, nil))
	return w
}
func TestOrderEndpoint(t *testing.T) {
	for _, test := range []struct {
		method, url string
		code        int
		scenario    string
	}{
		{"GET", path, 200, "matching"},
		{"GET", path + "?scenario=received", 200, "received"},
		{"GET", path + "?scenario=not-a-state", 400, ""},
		{"GET", "/api/orders/1", 404, ""},
		{"GET", path + "/approve", 405, ""},
		{"POST", path + "/approve?scenario=matching", 409, ""},
		{"POST", path + "/approve?scenario=review", 200, "approved"},
		{"GET", path + "/invoice?scenario=received", 404, ""},
		{"GET", "/api/unrelated", 404, ""},
	} {
		t.Run(test.method+test.url, func(t *testing.T) {
			w := request(t, test.method, test.url)
			if w.Code != test.code {
				t.Fatalf("got %d, want %d", w.Code, test.code)
			}
			if test.code != http.StatusOK {
				return
			}
			assertOrder(t, w, test.scenario)
		})
	}
}
func TestInvoice(t *testing.T) {
	for _, tc := range []struct{ query, disposition string }{{"", "attachment"}, {"?preview=1", "inline"}} {
		w := request(t, "GET", path+"/invoice"+tc.query)
		if w.Code != 200 || w.Header().Get("Content-Type") != "application/pdf" || !strings.HasPrefix(w.Header().Get("Content-Disposition"), tc.disposition) {
			t.Fatalf("invalid headers: %d %v", w.Code, w.Header())
		}
		if !bytes.HasPrefix(w.Body.Bytes(), []byte("%PDF-")) || !bytes.Equal(w.Body.Bytes(), materials.Invoice) {
			t.Error("invoice changed")
		}
	}
}

func assertOrder(t *testing.T, w *httptest.ResponseRecorder, scenario string) {
	t.Helper()
	var view order.View
	if err := json.Unmarshal(w.Body.Bytes(), &view); err != nil || view.Number != "853933" || view.Scenario != scenario || len(view.Items) != 10 {
		t.Fatalf("invalid response %v %v", view, err)
	}
	if view.Invoice != nil && view.Invoice.URL != path+"/invoice" {
		t.Errorf("unusable invoice link %q", view.Invoice.URL)
	}
	if !strings.HasPrefix(w.Header().Get("Content-Type"), "application/json") {
		t.Error("not JSON")
	}
}
