# ==============================================================================
# Ikano. — All-in-One Production Container (PHP 8.2 Apache + Apache Jena Fuseki)
# Siap deploy 1-klik ke Render.com (Free Tier), Railway.app, Fly.io, atau VPS
# ==============================================================================
FROM php:8.2-apache-bookworm

ENV DEBIAN_FRONTEND=noninteractive \
    FUSEKI_VERSION=5.2.0 \
    FUSEKI_HOME=/opt/fuseki \
    FUSEKI_ENDPOINT=http://127.0.0.1:3030/resep_ikan/sparql \
    JVM_ARGS="-Xmx256m" \
    PORT=80

# 1. Install OpenJDK 17 JRE (untuk Fuseki), curl, gzip, dan aktifkan modul Apache
RUN apt-get update && apt-get install -y --no-install-recommends \
        openjdk-17-jre-headless \
        curl \
        ca-certificates \
        gzip \
    && a2enmod rewrite headers \
    && rm -rf /var/lib/apt/lists/*

# 2. Unduh Apache Jena Fuseki 5.2.0 dari archive.apache.org (URL permanen)
RUN mkdir -p "${FUSEKI_HOME}/databases/resep_ikan" \
    && curl -fsSL "https://archive.apache.org/dist/jena/binaries/apache-jena-fuseki-${FUSEKI_VERSION}.tar.gz" \
        | tar -xz --strip-components=1 -C "${FUSEKI_HOME}"

# 3. Pre-load dataset-ikan.ttl ke database TDB2 saat build (startup cepat & hemat RAM)
COPY data/dataset-ikan.ttl.gz /tmp/dataset-ikan.ttl.gz
RUN gunzip -c /tmp/dataset-ikan.ttl.gz > /tmp/dataset-ikan.ttl \
    && java -Xmx512m -cp "${FUSEKI_HOME}/fuseki-server.jar" tdb2.tdbloader \
        --loc="${FUSEKI_HOME}/databases/resep_ikan" \
        /tmp/dataset-ikan.ttl \
    && rm -f /tmp/dataset-ikan.ttl /tmp/dataset-ikan.ttl.gz

# 4. Salin source code aplikasi PHP ke document root Apache
WORKDIR /var/www/html
COPY . /var/www/html/

# Pastikan folder cache foto bisa ditulis oleh Apache (www-data) dan bersihkan file sensitif
RUN mkdir -p /var/www/html/assets/cache \
    && chown -R www-data:www-data /var/www/html/assets/cache \
    && chmod 775 /var/www/html/assets/cache \
    && rm -rf /var/www/html/docker /var/www/html/data /var/www/html/Dockerfile /var/www/html/docker-compose.yml /var/www/html/render.yaml

# 5. Pasang entrypoint script (normalisasi LF agar aman dari Windows CRLF)
COPY docker/start.sh /usr/local/bin/start.sh
RUN sed -i 's/\r$//' /usr/local/bin/start.sh \
    && chmod +x /usr/local/bin/start.sh

EXPOSE 80

CMD ["/usr/local/bin/start.sh"]
