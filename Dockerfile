# ==============================================================================
# Ikano. — All-in-One Production Container (PHP 8.2 Apache + Apache Jena Fuseki)
# Kompatibel 100% dengan Hugging Face Spaces (Gratis 16GB RAM, port 7860, non-root),
# Render.com (Free Tier), Railway.app, dan Docker VPS.
# ==============================================================================
FROM php:8.2-apache-bookworm

ENV DEBIAN_FRONTEND=noninteractive \
    FUSEKI_VERSION=5.2.0 \
    FUSEKI_HOME=/opt/fuseki \
    FUSEKI_ENDPOINT=http://127.0.0.1:3030/resep_ikan/sparql \
    JVM_ARGS="-Xmx512m" \
    PORT=7860

# 1. Install OpenJDK 17 JRE (untuk Fuseki), curl, gzip, dan aktifkan modul Apache
RUN apt-get update && apt-get install -y --no-install-recommends \
        openjdk-17-jre-headless \
        curl \
        ca-certificates \
        gzip \
    && a2enmod rewrite headers \
    && rm -rf /var/lib/apt/lists/*

# 2. Buat non-root user UID 1000 (wajib untuk Hugging Face Spaces & aman di semua cloud)
RUN useradd -m -u 1000 appuser

# 3. Unduh Apache Jena Fuseki 5.2.0 dari archive.apache.org
RUN mkdir -p "${FUSEKI_HOME}/databases/resep_ikan" "${FUSEKI_HOME}/run" \
    && curl -fsSL "https://archive.apache.org/dist/jena/binaries/apache-jena-fuseki-${FUSEKI_VERSION}.tar.gz" \
        | tar -xz --strip-components=1 -C "${FUSEKI_HOME}"

# 4. Pre-load dataset-ikan.ttl ke database TDB2 saat build
COPY data/dataset-ikan.ttl.gz /tmp/dataset-ikan.ttl.gz
RUN gunzip -c /tmp/dataset-ikan.ttl.gz > /tmp/dataset-ikan.ttl \
    && java -Xmx512m -cp "${FUSEKI_HOME}/fuseki-server.jar" tdb2.tdbloader \
        --loc="${FUSEKI_HOME}/databases/resep_ikan" \
        /tmp/dataset-ikan.ttl \
    && rm -f /tmp/dataset-ikan.ttl /tmp/dataset-ikan.ttl.gz

# 5. Salin aplikasi PHP ke document root Apache
WORKDIR /var/www/html
COPY . /var/www/html/

# 6. Konfigurasi Apache untuk non-root pada port 7860 (dinamis mengikuti $PORT)
COPY docker/start.sh /usr/local/bin/start.sh
RUN sed -i 's/\r$//' /usr/local/bin/start.sh \
    && chmod +x /usr/local/bin/start.sh \
    && sed -i 's/Listen 80/Listen 7860/g' /etc/apache2/ports.conf \
    && sed -i 's/<VirtualHost \*:80>/<VirtualHost *:7860>/g' /etc/apache2/sites-available/000-default.conf \
    && mkdir -p /var/www/html/assets/cache /var/run/apache2 /var/lock/apache2 /var/log/apache2 \
    && rm -rf /var/www/html/docker /var/www/html/data /var/www/html/Dockerfile /var/www/html/docker-compose.yml /var/www/html/render.yaml \
    && chown -R appuser:appuser \
        /var/www/html \
        /var/run/apache2 \
        /var/lock/apache2 \
        /var/log/apache2 \
        /etc/apache2/ports.conf \
        /etc/apache2/sites-available/000-default.conf \
        "${FUSEKI_HOME}"

USER appuser

EXPOSE 7860

CMD ["/usr/local/bin/start.sh"]
