package order

import "errors"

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
		v.PaymentStatus = "paid"
	case "shipped":
		v.Step = 4
		v.PaymentStatus = "paid"
	default:
		return View{}, errors.New("unknown scenario")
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
