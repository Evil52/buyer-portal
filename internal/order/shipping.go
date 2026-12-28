package order

// ShippingGroup is a lead time shared by quoted lines, not a promised shipment.
type ShippingGroup struct {
	ShippingETA  *string `json:"shippingEta"`
	ItemIDs      []int   `json:"itemIds"`
	TotalKopecks int64   `json:"totalKopecks"`
}

func (group *ShippingGroup) add(item Item) {
	group.ItemIDs = append(group.ItemIDs, item.ID)
	group.TotalKopecks += *item.LineTotalKopecks
}

// Keep supplier order and put priced items without a lead time last.
// Pending lines have no price and belong to none of these subtotals.
func shippingGroups(items []Item) []ShippingGroup {
	var groups []ShippingGroup
	var unknown ShippingGroup
	indexes := make(map[string]int)
	for _, item := range items {
		if item.Status != "matched" {
			continue
		}
		if item.ShippingETA == nil || *item.ShippingETA == "" {
			unknown.add(item)
			continue
		}
		eta := *item.ShippingETA
		index, ok := indexes[eta]
		if !ok {
			index = len(groups)
			indexes[eta] = index
			groups = append(groups, ShippingGroup{ShippingETA: item.ShippingETA})
		}
		groups[index].add(item)
	}
	if len(unknown.ItemIDs) > 0 {
		groups = append(groups, unknown)
	}
	return groups
}
