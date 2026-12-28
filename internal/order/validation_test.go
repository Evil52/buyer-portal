package order

import (
	"encoding/json"
	"math"
	"testing"
)

func TestQuoteBoundary(t *testing.T) {
	for name, change := range map[string]func(*Order){
		"blank name":      func(o *Order) { o.Payer.Name = " " },
		"no INN":          func(o *Order) { o.Payer.INN = "" },
		"no KPP":          func(o *Order) { o.Payer.KPP = " " },
		"no address":      func(o *Order) { o.Payer.Address = "" },
		"invalid email":   func(o *Order) { o.Payer.Email = "@@." },
		"route pattern":   func(o *Order) { o.Number = "{a}" },
		"path separator":  func(o *Order) { o.Number = "A/B" },
		"dot path":        func(o *Order) { o.Number = ".." },
		"quote":           func(o *Order) { o.Invoice.Number = "abc\"" },
		"new line":        func(o *Order) { o.Invoice.Number = "a\nb" },
		"invalid payment": func(o *Order) { o.PaymentStatus = "paid" },
		"pending name":    func(o *Order) { o.Items[9].SupplierName = new(string) },
		"pending ETA":     func(o *Order) { o.Items[9].ShippingETA = new(string) },
		"zero quantity":   func(o *Order) { o.Items[0].Quantity = 0 },
		"multiplication overflow": func(o *Order) {
			p := &o.Items[0]
			p.Quantity = 4
			*p.UnitPriceKopecks = 1 << 62
			*o.TotalKopecks -= *p.LineTotalKopecks
			*p.LineTotalKopecks = 0
		},
		"addition overflow": func(o *Order) {
			p := &o.Items[1]
			p.Quantity = 1
			*o.TotalKopecks -= *p.LineTotalKopecks
			*p.LineTotalKopecks = math.MaxInt64
			*p.UnitPriceKopecks = math.MaxInt64
			*o.TotalKopecks += math.MaxInt64
		},
	} {
		t.Run(name, func(t *testing.T) {
			o := sample(t)
			change(&o)
			raw, _ := json.Marshal(o)
			if _, err := Parse(raw); err == nil {
				t.Error("invalid order accepted")
			}
		})
	}
}

func TestExplicitZeroPriceIsDifferentFromMissing(t *testing.T) {
	o := sample(t)
	p := o.Items[0]
	*o.TotalKopecks -= *p.LineTotalKopecks
	*p.LineTotalKopecks = 0
	*p.UnitPriceKopecks = 0
	raw, _ := json.Marshal(o)
	if _, err := Parse(raw); err != nil {
		t.Fatal(err)
	}
}

func TestSnapshotIsolation(t *testing.T) {
	o := sample(t)
	original, _ := json.Marshal(o)
	v, _ := o.View("review")
	v.Invoice.Number = "other"
	*v.TotalKopecks = 0
	*v.Items[0].SupplierName = "replacement"
	*v.Items[1].UnitPriceKopecks = 10
	*v.ShippingGroups[0].ShippingETA = "changed"
	v.Items[2].Quantity = 0
	after, _ := json.Marshal(o)
	if string(original) != string(after) {
		t.Error("a snapshot mutated the source")
	}
}
