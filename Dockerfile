FROM node:24-bookworm-slim AS ui
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
COPY materials/order.json /app/materials/order.json
RUN npm run build

FROM golang:1.27.5-bookworm AS server
WORKDIR /app
COPY go.mod main.go ./
COPY internal/ internal/
COPY materials/ materials/
COPY --from=ui /app/web/dist/ web/dist/
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /bin/portal .

FROM scratch
COPY --from=server /bin/portal /portal
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/portal"]
CMD ["-addr", ":8080"]
