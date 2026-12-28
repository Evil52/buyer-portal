# Node 24, Debian bookworm-slim
FROM node@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS ui
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# Go 1.27.5, Debian bookworm
FROM golang@sha256:d545147393d9f53226bb60624f0f53a6173493c9d3eb456ec800e15b9152036e AS server
WORKDIR /app
COPY go.mod *.go ./
COPY internal/ internal/
COPY materials/ materials/
COPY --from=ui /app/web/dist/ web/dist/
ARG VERSION=local
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -X main.version=$VERSION" -o /bin/portal .

FROM scratch
COPY --from=server /bin/portal /portal
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/portal"]
HEALTHCHECK --interval=10s --timeout=3s --start-period=3s --retries=3 CMD ["/portal", "-healthcheck"]
CMD ["-addr", ":8080", "-drain", "5s"]
