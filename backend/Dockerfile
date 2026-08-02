FROM rust:1.88-slim-bookworm AS builder

WORKDIR /app
COPY Cargo.toml Cargo.lock* ./
COPY src ./src
COPY migrations ./migrations
RUN cargo build --locked --release

FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install --yes --no-install-recommends ca-certificates wget \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 switchyard

WORKDIR /app
COPY --from=builder /app/target/release/switchyard-api /usr/local/bin/switchyard-api

USER switchyard
EXPOSE 8080
CMD ["switchyard-api"]
