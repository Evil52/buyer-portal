package httpapi

import (
	"encoding/json"
	"net/http/httptest"
	"slices"
	"testing"

	"github.com/Evil52/buyer-portal/internal/order"
	"github.com/Evil52/buyer-portal/materials"
)

func TestShippingBreakdown(t *testing.T) {
	for _, id := range []string{"received", "matching", "review", "approved", "packing", "shipped"} {
		t.Run(id, func(t *testing.T) {
			checkShipping(t, id)
		})
	}
}

func TestQuoteWithUnknownETA(t *testing.T) {
	o, err := order.Parse(materials.Order)
	if err != nil {
		t.Fatal(err)
	}
	o.Items[0].ShippingETA = nil
	o.Items[0].ID = 21

	o.Items[3].ShippingETA = nil
	w := httptest.NewRecorder()
	New(o, materials.Invoice).ServeHTTP(w, httptest.NewRequest("GET", path, nil))
	var body struct {
		Groups []struct {
			ETA   *string `json:"shippingEta"`
			IDs   []int   `json:"itemIds"`
			Total int64   `json:"totalKopecks"`
		} `json:"shippingGroups"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Groups) != 3 {
		t.Fatalf("expected priced lines with no ETA to be grouped separately: %v", body.Groups)
	}
	last := body.Groups[2]
	if last.ETA != nil || !slices.Equal(last.IDs, []int{21, 4}) || last.Total != 2085400 {
		t.Errorf("unknown ETA group: %+v", last)
	}
}

func checkShipping(t *testing.T, id string) {
	t.Helper()
	w := request(t, "GET", path+"?scenario="+id)
	var response struct {
		Shipping []struct {
			ETA   string `json:"shippingEta"`
			IDs   []int  `json:"itemIds"`
			Total int64  `json:"totalKopecks"`
		} `json:"shippingGroups"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	groups := response.Shipping
	if id == "received" || id == "shipped" {
		if len(groups) > 0 {
			t.Errorf("unexpected forecast: %v", groups)
		}
		return
	}
	if len(groups) != 2 {
		t.Fatalf("expected two quoted shipping windows, got %v", groups)
	}
	if groups[0].ETA != "2-3 рабочих дня после оплаты" || !slices.Equal(groups[0].IDs, []int{1, 2, 3, 4, 5, 6, 7}) || groups[0].Total != 6584400 {
		t.Errorf("first window: %v", groups[0])
	}
	if groups[1].ETA != "5-7 рабочих дней после оплаты" || !slices.Equal(groups[1].IDs, []int{8, 9}) || groups[1].Total != 6594200 {
		t.Errorf("second window: %v", groups[1])
	}
}
