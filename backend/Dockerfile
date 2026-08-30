# --- build -------------------------------------------------------------
# Pinned to the toolchain in go.mod. Alpine is only the build host; the
# binary is static, so nothing from here ends up in the final image.
FROM golang:1.24-alpine AS build

WORKDIR /src

# Dependencies are their own layer: source edits don't re-download the module
# graph, which is most of the build time.
COPY go.mod go.sum ./
RUN go mod download

COPY . .

# CGO off makes the binary static (the Mongo driver is pure Go), which is what
# lets the runtime stage be a bare Alpine with no libc surprises.
# -trimpath keeps build paths out of panics; -s -w drops the symbol table.
RUN CGO_ENABLED=0 GOOS=linux go build \
        -trimpath \
        -ldflags='-s -w' \
        -o /out/server ./cmd/server

# --- runtime -----------------------------------------------------------
FROM alpine:3.20

# ca-certificates for outbound TLS (Stripe, SMTP); wget comes from busybox and
# is what the compose healthcheck calls.
RUN apk add --no-cache ca-certificates tzdata

# Fixed UID so the shared artifact volume has one consistent owner across the
# API and the Python worker. Both images use 10001.
RUN addgroup -g 10001 -S app && adduser -u 10001 -S -G app app

# Created here rather than left to Docker: an empty named volume inherits the
# ownership of the image directory it is mounted over, so this is what makes
# /data writable without running as root.
RUN mkdir -p /data/jobs && chown -R app:app /data

COPY --from=build /out/server /usr/local/bin/server

USER app
WORKDIR /data

ENV PORT=5000 \
    DATA_ROOT=/data

EXPOSE 5000

ENTRYPOINT ["/usr/local/bin/server"]
