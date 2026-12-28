// Package materials holds only the fictional documents supplied for this demo.
package materials

import _ "embed"

//go:embed order.json
var Order []byte

//go:embed invoice-demo.pdf
var Invoice []byte
