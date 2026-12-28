.PHONY: backend
backend:
	@test -z "$$(gofmt -l internal materials)" || { gofmt -l internal materials; exit 1; }
	go vet ./internal/... ./materials
	go test -race -coverprofile=coverage.out ./internal/...
	@go tool cover -func=coverage.out | awk '/^total:/{print; ok=($$3+0>=80)} END{exit !ok}'
