package main

import "net/http"

func application() (http.Handler, error) { return http.NotFoundHandler(), nil }
func main()                              {}
