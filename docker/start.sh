#!/usr/bin/env bash
set -euo pipefail

LISTEN_PORT="${PORT:-80}"
FUSEKI_HOME="${FUSEKI_HOME:-/opt/fuseki}"
JVM_ARGS="${JVM_ARGS:--Xmx256m}"

echo "[Ikano] Konfigurasi Apache pada port ${LISTEN_PORT}..."
sed -i "s/Listen 80/Listen ${LISTEN_PORT}/g" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:80>/<VirtualHost *:${LISTEN_PORT}>/g" /etc/apache2/sites-available/000-default.conf

echo "[Ikano] Menjalankan Apache Jena Fuseki (TDB2 read-only) pada 127.0.0.1:3030..."
java ${JVM_ARGS} -jar "${FUSEKI_HOME}/fuseki-server.jar" \
  --port=3030 \
  --localhost \
  --tdb2 \
  --loc="${FUSEKI_HOME}/databases/resep_ikan" \
  /resep_ikan &
FUSEKI_PID=$!

# Tunggu Fuseki siap merespons ping (maks 30 detik)
for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3030/\$/ping >/dev/null 2>&1; then
    echo "[Ikano] Fuseki siap dalam ${i}s!"
    break
  fi
  if ! kill -0 "${FUSEKI_PID}" 2>/dev/null; then
    echo "[Ikano] ERROR: Proses Fuseki berhenti sebelum siap." >&2
    exit 1
  fi
  sleep 1
done

# Pastikan Fuseki ikut mati rapi saat container dihentikan
trap 'kill "${FUSEKI_PID}" 2>/dev/null || true' EXIT TERM INT

echo "[Ikano] Menjalankan Apache + PHP..."
exec apache2-foreground
