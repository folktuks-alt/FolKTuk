FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends passwd \
  && groupadd --system clamav \
  && useradd --system --gid clamav --home-dir /var/lib/clamav --no-create-home --shell /usr/sbin/nologin clamav \
  && apt-get install -y --no-install-recommends clamdscan clamav-daemon clamav-freshclam ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN install -o clamav -g clamav -d /run/clamav /var/lib/clamav /tmp/folktuk-scanner

COPY clamd.conf /etc/clamav/clamd.conf
COPY freshclam.conf /etc/clamav/freshclam.conf

WORKDIR /app
COPY server.js ./server.js
COPY entrypoint.sh ./entrypoint.sh
RUN chmod 0755 /app/entrypoint.sh

EXPOSE 8080
ENV PORT=8080 \
  SCANNER_TEMP_DIR=/tmp/folktuk-scanner

CMD ["/app/entrypoint.sh"]
