// Package order models a single immutable demonstration order.
package order

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/mail"
	"regexp"
	"strings"
)

type Order struct {
	Number         string   `json:"number"`
	Currency       string   `json:"currency"`
	Payer          Payer    `json:"payer"`
	PaymentStatus  string   `json:"paymentStatus"`
	ProcessedCount int      `json:"processedCount"`
	TotalCount     int      `json:"totalCount"`
	TotalKopecks   *int64   `json:"totalKopecks"`
	Items          []Item   `json:"items"`
	Invoice        *Invoice `json:"invoice"`
}

type Payer struct {
	Name    string `json:"name"`
	INN     string `json:"inn"`
	KPP     string `json:"kpp"`
	Email   string `json:"email"`
	Address string `json:"address"`
}

type Invoice struct {
	Number string `json:"number"`
	URL    string `json:"url"`
}

type Item struct {
	ID               int     `json:"id"`
	ClientName       string  `json:"clientName"`
	Quantity         int64   `json:"quantity"`
	Unit             string  `json:"unit"`
	Status           string  `json:"status"`
	SupplierName     *string `json:"supplierName"`
	SupplierSKU      *string `json:"supplierSku"`
	UnitPriceKopecks *int64  `json:"unitPriceKopecks"`
	LineTotalKopecks *int64  `json:"lineTotalKopecks"`
	ShippingETA      *string `json:"shippingEta"`
}

type View struct {
	ShippingGroups []ShippingGroup `json:"shippingGroups,omitempty"`
	Order
	Scenario string `json:"scenario"`
	Step     int    `json:"step"`
}

var validID = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$`)

func (p Payer) valid() bool {
	addr, err := mail.ParseAddress(p.Email)
	if err != nil || addr.Address != p.Email {
		return false
	}
	for _, value := range []string{p.Name, p.INN, p.KPP, p.Address} {
		if strings.TrimSpace(value) == "" {
			return false
		}
	}
	return true
}

// Parse validates the quote against both the individual lines and the supplied
// control totals. An unpriced item must stay distinguishable from a zero price.
func Parse(raw []byte) (Order, error) {
	var o Order
	if err := json.Unmarshal(raw, &o); err != nil {
		return Order{}, err
	}
	if o.Currency != "RUB" || !validID.MatchString(o.Number) || !o.Payer.valid() || o.TotalCount != len(o.Items) ||
		o.Invoice == nil || !validID.MatchString(o.Invoice.Number) || o.PaymentStatus != "unpaid" {
		return Order{}, errors.New("invalid demo order header")
	}
	var total int64
	matched := 0
	seen := make(map[int]bool)
	for _, p := range o.Items {
		if p.ID <= 0 || seen[p.ID] || p.ClientName == "" || p.Quantity <= 0 || p.Unit == "" {
			return Order{}, fmt.Errorf("invalid item %d", p.ID)
		}
		seen[p.ID] = true
		amount, err := p.quoteAmount(total)
		if err != nil {
			return Order{}, err
		}
		if p.Status == "pending" {
			continue
		}
		matched++
		total += amount
	}
	if matched != o.ProcessedCount || o.TotalKopecks == nil || total != *o.TotalKopecks {
		return Order{}, errors.New("quote totals do not match")
	}
	o.TotalKopecks = &total
	return o, nil
}

// The quantity is positive before the overflow check.
func (p Item) quoteAmount(total int64) (int64, error) {
	if p.Status == "pending" {
		if p.SupplierName != nil || p.SupplierSKU != nil || p.UnitPriceKopecks != nil || p.LineTotalKopecks != nil || p.ShippingETA != nil {
			return 0, fmt.Errorf("pending item %d has an offer", p.ID)
		}
		return 0, nil
	}
	if p.Status != "matched" || p.SupplierName == nil || *p.SupplierName == "" || p.SupplierSKU == nil || *p.SupplierSKU == "" ||
		p.UnitPriceKopecks == nil || p.LineTotalKopecks == nil {
		return 0, fmt.Errorf("incomplete offer for item %d", p.ID)
	}
	price := *p.UnitPriceKopecks
	if price < 0 || price > (math.MaxInt64-total)/p.Quantity || price*p.Quantity != *p.LineTotalKopecks {
		return 0, fmt.Errorf("invalid amount for item %d", p.ID)
	}
	return price * p.Quantity, nil
}
