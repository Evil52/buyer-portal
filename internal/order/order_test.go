package order

import (
	"encoding/json"
	"testing"

	"github.com/Evil52/buyer-portal/materials"
)

func sample(t *testing.T) Order {
	t.Helper()
	o, err := Parse(materials.Order)
	if err != nil {
		t.Fatal(err)
	}
	return o
}

func TestQuote(t *testing.T) {
	o := sample(t)
	v, err := o.View("matching")
	if err != nil {
		t.Fatal(err)
	}
	if v.Number != "853933" || v.TotalCount != 10 || v.ProcessedCount != 9 || v.TotalKopecks == nil || *v.TotalKopecks != 13178600 {
		t.Fatalf("wrong quote %+v", v)
	}
	want := []int64{1630400, 2896000, 492000, 455000, 588000, 371000, 152000, 4870000, 1724200}
	for i, amount := range want {
		p := v.Items[i]
		if p.LineTotalKopecks == nil || *p.LineTotalKopecks != amount || *p.UnitPriceKopecks*p.Quantity != amount {
			t.Errorf("wrong amount, line %d", i+1)
		}
	}
	p := v.Items[9]
	if p.Status != "pending" || p.SupplierName != nil || p.UnitPriceKopecks != nil || p.LineTotalKopecks != nil || p.ShippingETA != nil || p.Quantity != 4 {
		t.Errorf("pending line has an offer: %+v", p)
	}
}

func TestRejectInconsistentData(t *testing.T) {
	for name, change := range map[string]func(*Order){
		"missing invoice":        func(o *Order) { o.Invoice = nil },
		"wrong currency":         func(o *Order) { o.Currency = "EUR" },
		"unknown line count":     func(o *Order) { o.TotalCount = 0 },
		"unknown SKU":            func(o *Order) { *o.Items[0].SupplierSKU = "" },
		"invalid invoice number": func(o *Order) { o.Invoice.Number = "" },
		"duplicate id":           func(o *Order) { o.Items[0].ID = o.Items[1].ID },
		"wrong amount":           func(o *Order) { *o.Items[0].LineTotalKopecks++ },
		"wrong total":            func(o *Order) { *o.TotalKopecks++ },
		"wrong count":            func(o *Order) { o.ProcessedCount++ },
		"wrong quantity":         func(o *Order) { o.Items[0].Quantity = -1 },
		"missing price":          func(o *Order) { o.Items[1].UnitPriceKopecks = nil },
		"price for pending":      func(o *Order) { o.Items[9].UnitPriceKopecks = new(int64) },
		"unknown status":         func(o *Order) { o.Items[0].Status = "random" },
		"negative price":         func(o *Order) { *o.Items[0].UnitPriceKopecks = -1 },
	} {
		t.Run(name, func(t *testing.T) {
			o := sample(t)
			change(&o)
			raw, _ := json.Marshal(o)
			if _, err := Parse(raw); err == nil {
				t.Fatal("expected data validation error")
			}
		})
	}
	if _, err := Parse([]byte("{")); err == nil {
		t.Error("malformed json accepted")
	}
}

func TestScenariosIndependent(t *testing.T) {
	o := sample(t)
	for _, tc := range []struct {
		id, payment string
		step        int
	}{
		{"received", "none", 0}, {"matching", "unpaid", 1}, {"review", "unpaid", 2},
		{"approved", "unpaid", 2}, {"packing", "paid", 3}, {"shipped", "paid", 4},
	} {
		t.Run(tc.id, func(t *testing.T) {
			v, err := o.View(tc.id)
			if err != nil || v.Scenario != tc.id || v.Step != tc.step || v.PaymentStatus != tc.payment {
				t.Fatalf("wrong state %+v, %v", v, err)
			}
			checkScenarioInvoice(t, v)
		})
	}
	if _, err := o.View("invalid"); err == nil {
		t.Fatal("invalid demo scenario accepted")
	}
}

func TestApproval(t *testing.T) {
	o := sample(t)
	for _, id := range []string{"received", "matching", "approved", "packing", "shipped"} {
		v, _ := o.View(id)
		if _, err := v.Approve(); err == nil {
			t.Errorf("approval allowed in %s", id)
		}
	}
	v, _ := o.View("review")
	next, err := v.Approve()
	if err != nil || next.Scenario != "approved" || next.PaymentStatus != "unpaid" || next.Items[9].Status != "pending" {
		t.Fatalf("agreement changed payment or pending line: %v %v", next, err)
	}
}

func TestUndatedOffersRemainInQuote(t *testing.T) {
	o := sample(t)
	o.Items[0].ShippingETA = nil
	o.Items[8].ShippingETA = new(string)
	v, err := o.View("review")
	if err != nil {
		t.Fatal(err)
	}
	if len(v.ShippingGroups) != 3 {
		t.Fatalf("invalid shipping breakdown: %v", v.ShippingGroups)
	}
	unknown := v.ShippingGroups[2]
	if unknown.ShippingETA != nil || len(unknown.ItemIDs) != 2 || unknown.TotalKopecks != 3354600 {
		t.Errorf("unknown dates: %+v", unknown)
	}
	var total int64
	for _, g := range v.ShippingGroups {
		total += g.TotalKopecks
	}
	if total != *v.TotalKopecks {
		t.Errorf("sum of shipping totals differs from invoice: %d", total)
	}
}

func checkScenarioInvoice(t *testing.T, v View) {
	t.Helper()
	if v.Scenario == "received" {
		if v.ProcessedCount != 0 || v.Invoice != nil || v.TotalKopecks != nil {
			t.Error("premature invoice")
		}
		for _, p := range v.Items {
			if p.SupplierName != nil || p.Status != "pending" || p.UnitPriceKopecks != nil || p.SupplierSKU != nil || p.ShippingETA != nil {
				t.Errorf("offer leaked: %v", p)
			}
		}
	} else if v.Invoice == nil || v.Items[0].SupplierName == nil || *v.TotalKopecks != 13178600 {
		t.Error("invoice missing or changed")
	}
}
