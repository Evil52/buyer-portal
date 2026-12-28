package order

import "errors"

func clone[T any](p *T) *T {
	if p == nil {
		return nil
	}
	return new(*p)
}

func (o Order) snapshot() Order {
	o.Invoice = clone(o.Invoice)
	o.TotalKopecks = clone(o.TotalKopecks)
	items := make([]Item, len(o.Items))
	for i, p := range o.Items {
		p.SupplierName = clone(p.SupplierName)
		p.SupplierSKU = clone(p.SupplierSKU)
		p.ShippingETA = clone(p.ShippingETA)
		p.UnitPriceKopecks = clone(p.UnitPriceKopecks)
		p.LineTotalKopecks = clone(p.LineTotalKopecks)
		items[i] = p
	}
	o.Items = items
	return o
}

// View creates a snapshot for a single visitor. Demo state is never shared
// between requests and cannot change the original quote or PDF.
func (o Order) View(id string) (View, error) {
	v := View{Order: o, Scenario: id}
	switch id {
	case "received":
		v.PaymentStatus = "none"
		v.ProcessedCount = 0
		v.TotalKopecks = nil
		v.Invoice = nil
		v.Items = make([]Item, len(o.Items))
		for i, p := range o.Items {
			v.Items[i] = Item{ID: p.ID, ClientName: p.ClientName, Quantity: p.Quantity, Unit: p.Unit, Status: "pending"}
		}
	case "matching":
		v.Step = 1
	case "review", "approved":
		v.Step = 2
	case "packing":
		v.Step = 3
	case "shipped":
		v.Step = 4
	default:
		return View{}, errors.New("unknown scenario")
	}
	if id != "received" {
		v.Order = o.snapshot()

		if id == "packing" || id == "shipped" {
			v.PaymentStatus = "paid"
		}
	}
	if v.Invoice != nil && id != "shipped" {
		v.ShippingGroups = shippingGroups(v.Items)
	}
	return v, nil
}

func (v View) Approve() (View, error) {
	if v.Scenario != "review" {
		return View{}, errors.New("order is not awaiting approval")
	}
	return v.View("approved")
}
