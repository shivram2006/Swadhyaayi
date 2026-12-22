# Hardened disposable student-code sandbox image (Python 3, Node.js, g++)
# Build: docker build -t swadhyayi-sandbox:1.0 docker/sandbox
FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 \
      nodejs \
      g++ \
      ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd -r -g 10001 runner \
    && useradd -r -u 10001 -g runner -d /work -s /usr/sbin/nologin runner \
    && mkdir -p /work && chown runner:runner /work

USER 10001:10001
WORKDIR /work
CMD ["/bin/true"]
