.PHONY: backend
backend:
	@test -z "$$(gofmt -l internal materials main.go main_test.go)" || { gofmt -l internal materials main.go main_test.go; exit 1; }
	go vet ./internal/... ./materials
	go test -race -coverprofile=coverage.out ./internal/...
	@go tool cover -func=coverage.out | awk '/^total:/{print; ok=($$3+0>=80)} END{exit !ok}'

.PHONY: install frontend build run test e2e ci image
install:
	npm --prefix web ci --no-audit --no-fund

frontend:
	npm --prefix web run check
	npm --prefix web run coverage

build:
	npm --prefix web run build
	go build -trimpath -o bin/buyer-portal .

run: build
	./bin/buyer-portal

test: backend frontend build coverage

.PHONY: coverage sonar semgrep
coverage: build
	go vet .
	go test -race -coverprofile=coverage.out ./...
	@go tool cover -func=coverage.out | awk '/^total:/{print; ok=($$3+0>=80)} END{exit !ok}'

	@mkdir -p reports
	go tool cover -html=coverage.out -o reports/go.html

sonar: test
	bash ci/sonar.sh

semgrep:
	bash ci/semgrep.sh

e2e: build
	npm --prefix web run test:e2e

ci: test e2e

image:
	docker build --build-arg VERSION=$$(git rev-parse --short HEAD) -t buyer-portal:check .
	bash ci/smoke.sh buyer-portal:check
