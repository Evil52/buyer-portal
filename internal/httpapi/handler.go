package httpapi

import (
	"github.com/Evil52/buyer-portal/internal/order"
	"net/http"
)

func New(o order.Order, pdf []byte) http.Handler {
	return http.NotFoundHandler()
}
