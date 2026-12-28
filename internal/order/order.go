// Package order models a single immutable demonstration order.
package order

import (
	"encoding/json"
	"errors"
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
	Order
	Scenario string `json:"scenario"`
	Step     int    `json:"step"`
}

func Parse(raw []byte) (Order, error) {
	var o Order
	err := json.Unmarshal(raw, &o)
	return o, err
}

func (o Order) View(id string) (View, error) {
	return View{Order: o, Scenario: id}, nil
}

func (v View) Approve() (View, error) {
	return v, errors.New("not implemented")
}
