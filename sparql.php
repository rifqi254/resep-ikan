<?php
declare(strict_types=1);

/**
 * Konfigurasi & Helper SPARQL untuk Apache Jena Fuseki
 * Sesuai penuh dengan Ontologi dataset-ikan.ttl v1.0
 *
 * Classes:
 *   ikan:Resep, ikan:Bahan, ikan:LangkahMemasak, ikan:JenisIkan
 * ObjectProperties (3 pasang owl:inverseOf):
 *   ikan:menggunakanIkan  <-> ikan:digunakanDalamResep
 *   ikan:memilikiBahan    <-> ikan:bahanDariResep
 *   ikan:memilikiLangkah  <-> ikan:langkahDariResep
 * DatatypeProperties:
 *   ikan:idResep, ikan:judulResep, ikan:jumlahSuka, ikan:urlPath,
 *   ikan:teksBahan, ikan:urutanBahan, ikan:kelompokBahan,
 *   ikan:teksLangkah, ikan:urutanLangkah, ikan:namaIkan
 */

define('FUSEKI_ENDPOINT', getenv('FUSEKI_ENDPOINT') ?: 'http://localhost:3030/resep_ikan/sparql');
const PREFIX_IKAN = 'https://example.org/resep-ikan#';
const PREFIX_RDFS = 'http://www.w3.org/2000/01/rdf-schema#';

/**
 * Menjalankan query SPARQL ke Fuseki melalui cURL.
 * Mengembalikan array: ok, bindings, vars, elapsed_ms, error, raw.
 */
function runSparqlQuery(string $query, string $endpoint = FUSEKI_ENDPOINT): array
{
    $start = microtime(true);

    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $endpoint);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query(['query' => $query]));
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        'Accept: application/sparql-results+json',
        'Content-Type: application/x-www-form-urlencoded; charset=UTF-8',
    ]);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 5);
    curl_setopt($ch, CURLOPT_TIMEOUT, 30);

    $response = curl_exec($ch);
    $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr  = curl_error($ch);
    curl_close($ch);

    $elapsedMs = (int) round((microtime(true) - $start) * 1000);

    if ($curlErr !== '') {
        return [
            'ok'         => false,
            'bindings'   => [],
            'vars'       => [],
            'elapsed_ms' => $elapsedMs,
            'error'      => "Koneksi cURL gagal: {$curlErr}",
            'raw'        => null,
        ];
    }

    if ($httpCode !== 200) {
        $snippet = is_string($response) ? trim(strip_tags(substr($response, 0, 260))) : '';
        return [
            'ok'         => false,
            'bindings'   => [],
            'vars'       => [],
            'elapsed_ms' => $elapsedMs,
            'error'      => "HTTP {$httpCode} dari Fuseki" . ($snippet !== '' ? ": {$snippet}" : ''),
            'raw'        => $response,
        ];
    }

    $decoded = json_decode((string) $response, true);
    if (!is_array($decoded)) {
        return [
            'ok'         => false,
            'bindings'   => [],
            'vars'       => [],
            'elapsed_ms' => $elapsedMs,
            'error'      => 'Respons JSON dari Fuseki tidak valid.',
            'raw'        => $response,
        ];
    }

    if (array_key_exists('boolean', $decoded)) {
        return [
            'ok'         => true,
            'bindings'   => [['boolean' => ['type' => 'literal', 'value' => $decoded['boolean'] ? 'true' : 'false']]],
            'vars'       => ['boolean'],
            'elapsed_ms' => $elapsedMs,
            'error'      => null,
            'raw'        => $decoded,
        ];
    }

    return [
        'ok'         => true,
        'bindings'   => $decoded['results']['bindings'] ?? [],
        'vars'       => $decoded['head']['vars'] ?? [],
        'elapsed_ms' => $elapsedMs,
        'error'      => null,
        'raw'        => $decoded,
    ];
}

function sanitizeSparqlUri(string $uri): string
{
    $uri = trim($uri);
    if ($uri === '') {
        return '';
    }
    if (!preg_match('/^https?:\/\/[^\s<>"{}|\\\\^`]+$/', $uri)) {
        return '';
    }
    return $uri;
}

function escapeSparqlString(string $text): string
{
    return str_replace(
        ['\\', '"', "\n", "\r"],
        ['\\\\', '\\"', '\\n', '\\r'],
        $text
    );
}

/**
 * Hitung total unik ikan:Resep pada dataset (akurat mencakup 57 resep tanpa JenisIkan
 * maupun resep dengan lebih dari 1 JenisIkan).
 */
function buildQueryTotalResep(): string
{
    return <<<'SPARQL'
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT (COUNT(DISTINCT ?resep) AS ?totalResep)
WHERE {
  ?resep a ikan:Resep .
}
SPARQL;
}

/**
 * QUERY 1: Statistik Resep per Jenis Ikan (COUNT + GROUP BY)
 */
function buildQueryStatistik(): string
{
    return <<<'SPARQL'
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?ikan ?namaIkan ?totalResep
WHERE {
  {
    SELECT ?ikan (COUNT(DISTINCT ?resep) AS ?totalResep)
    WHERE {
      ?resep a ikan:Resep ;
             ikan:menggunakanIkan ?ikan .
    }
    GROUP BY ?ikan
  }
  OPTIONAL { ?ikan rdfs:label ?lbl . }
  OPTIONAL { ?ikan ikan:namaIkan ?nm . }
  BIND(COALESCE(?lbl, ?nm, REPLACE(STR(?ikan), "^.*#", "")) AS ?namaIkan)
}
ORDER BY DESC(?totalResep)
SPARQL;
}

/**
 * QUERY 2: Filter Jenis Ikan & Urutkan Popularitas (ORDER BY DESC(?suka))
 * Mengambil juga ikan:idResep, ikan:urlPath, serta seluruh nama jenis ikan terkait.
 */
function buildQueryKatalog(string $ikanUri = '', int $limit = 12): string
{
    $safeUri = sanitizeSparqlUri($ikanUri);
    $limit   = max(1, min(100, $limit));

    if ($safeUri !== '') {
        return <<<SPARQL
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?resep ?idResep ?judul ?suka ?urlPath ?namaIkan (<{$safeUri}> AS ?ikanUri)
WHERE {
  {
    SELECT ?resep ?judul ?suka
    WHERE {
      ?resep a ikan:Resep ;
             ikan:judulResep ?judul ;
             ikan:menggunakanIkan <{$safeUri}> ;
             ikan:jumlahSuka ?suka .
    }
    ORDER BY DESC(?suka)
    LIMIT {$limit}
  }
  OPTIONAL { ?resep ikan:idResep ?idResep . }
  OPTIONAL { ?resep ikan:urlPath ?urlPath . }
  OPTIONAL { <{$safeUri}> rdfs:label ?lbl . }
  OPTIONAL { <{$safeUri}> ikan:namaIkan ?nm . }
  BIND(COALESCE(?lbl, ?nm, REPLACE(STR(<{$safeUri}>), "^.*#", "")) AS ?namaIkan)
}
ORDER BY DESC(?suka)
SPARQL;
    }

    return <<<SPARQL
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?resep
       (SAMPLE(?idVal) AS ?idResep)
       ?judul
       ?suka
       (SAMPLE(?pathVal) AS ?urlPath)
       (SAMPLE(?ikan) AS ?ikanUri)
       (GROUP_CONCAT(DISTINCT ?ikanLabel; SEPARATOR=", ") AS ?namaIkan)
WHERE {
  {
    SELECT ?resep ?judul ?suka
    WHERE {
      ?resep a ikan:Resep ;
             ikan:judulResep ?judul ;
             ikan:jumlahSuka ?suka .
    }
    ORDER BY DESC(?suka)
    LIMIT {$limit}
  }
  OPTIONAL { ?resep ikan:idResep ?idVal . }
  OPTIONAL { ?resep ikan:urlPath ?pathVal . }
  OPTIONAL {
    ?resep ikan:menggunakanIkan ?ikan .
    OPTIONAL { ?ikan rdfs:label ?lbl . }
    OPTIONAL { ?ikan ikan:namaIkan ?nm . }
    BIND(COALESCE(?lbl, ?nm, REPLACE(STR(?ikan), "^.*#", "")) AS ?ikanLabel)
  }
}
GROUP BY ?resep ?judul ?suka
ORDER BY DESC(?suka)
SPARQL;
}

/**
 * QUERY 3: Pencarian Kata Kunci Bahan (FILTER + CONTAINS)
 */
function buildQueryCariBahan(string $keyword, string $ikanUri = '', int $limit = 36): string
{
    $safeKeyword = escapeSparqlString(mb_strtolower(trim($keyword), 'UTF-8'));
    $safeUri     = sanitizeSparqlUri($ikanUri);
    $limit       = max(1, min(100, $limit));

    $ikanClause = $safeUri !== ''
        ? "         ikan:menggunakanIkan <{$safeUri}> ;\n"
        : '';

    return <<<SPARQL
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?resep
       (SAMPLE(?idVal) AS ?idResep)
       ?judul
       (SAMPLE(?sukaVal) AS ?suka)
       (SAMPLE(?pathVal) AS ?urlPath)
       (SAMPLE(?namaBahanMatch) AS ?namaBahan)
       (SAMPLE(?ikan) AS ?ikanUri)
       (GROUP_CONCAT(DISTINCT ?ikanLabel; SEPARATOR=", ") AS ?namaIkan)
WHERE {
  ?bahan a ikan:Bahan ;
         ikan:teksBahan ?namaBahanMatch .
  FILTER(CONTAINS(LCASE(STR(?namaBahanMatch)), "{$safeKeyword}"))
  ?resep a ikan:Resep ;
{$ikanClause}         ikan:memilikiBahan ?bahan ;
         ikan:judulResep ?judul .
  OPTIONAL { ?resep ikan:idResep ?idVal . }
  OPTIONAL { ?resep ikan:urlPath ?pathVal . }
  OPTIONAL { ?resep ikan:jumlahSuka ?sukaVal . }
  OPTIONAL {
    ?resep ikan:menggunakanIkan ?ikan .
    OPTIONAL { ?ikan rdfs:label ?lbl . }
    OPTIONAL { ?ikan ikan:namaIkan ?nm . }
    BIND(COALESCE(?lbl, ?nm, REPLACE(STR(?ikan), "^.*#", "")) AS ?ikanLabel)
  }
}
GROUP BY ?resep ?judul
ORDER BY DESC(?suka)
LIMIT {$limit}
SPARQL;
}

/**
 * QUERY 4A: Detail Bahan Secara Berurutan (ORDER BY ASC(?urutan))
 * Mencakup ikan:teksBahan, ikan:urutanBahan, dan ikan:kelompokBahan.
 */
function buildQueryDetailBahan(string $resepUri, string $judulFallback = ''): string
{
    $safeUri = sanitizeSparqlUri($resepUri);
    if ($safeUri !== '') {
        return <<<SPARQL
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?urutan ?teksBahan ?kelompok
WHERE {
  <{$safeUri}> ikan:memilikiBahan ?bahan .
  ?bahan a ikan:Bahan ;
         ikan:teksBahan ?teksBahan .
  OPTIONAL { ?bahan ikan:urutanBahan ?urutan . }
  OPTIONAL { ?bahan ikan:kelompokBahan ?kelompok . }
}
ORDER BY ASC(?urutan)
SPARQL;
    }

    $safeJudul = escapeSparqlString(mb_strtolower(trim($judulFallback), 'UTF-8'));
    return <<<SPARQL
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?urutan ?teksBahan ?kelompok
WHERE {
  ?resep a ikan:Resep ;
         ikan:judulResep ?judul ;
         ikan:memilikiBahan ?bahan .
  ?bahan a ikan:Bahan ;
         ikan:teksBahan ?teksBahan .
  OPTIONAL { ?bahan ikan:urutanBahan ?urutan . }
  OPTIONAL { ?bahan ikan:kelompokBahan ?kelompok . }
  FILTER(LCASE(STR(?judul)) = "{$safeJudul}")
}
ORDER BY ASC(?urutan)
SPARQL;
}

/**
 * QUERY 4B: Detail Langkah Memasak Secara Berurutan (ORDER BY ASC(?urutan))
 * Menggunakan class ikan:LangkahMemasak, ikan:urutanLangkah, dan ikan:teksLangkah.
 */
function buildQueryDetailLangkah(string $resepUri, string $judulFallback = ''): string
{
    $safeUri = sanitizeSparqlUri($resepUri);
    if ($safeUri !== '') {
        return <<<SPARQL
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?urutan ?instruksi
WHERE {
  <{$safeUri}> ikan:memilikiLangkah ?langkah .
  ?langkah a ikan:LangkahMemasak ;
           ikan:urutanLangkah ?urutan ;
           ikan:teksLangkah ?instruksi .
}
ORDER BY ASC(?urutan)
SPARQL;
    }

    $safeJudul = escapeSparqlString(mb_strtolower(trim($judulFallback), 'UTF-8'));
    return <<<SPARQL
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?urutan ?instruksi
WHERE {
  ?resep a ikan:Resep ;
         ikan:judulResep ?judul ;
         ikan:memilikiLangkah ?langkah .
  ?langkah a ikan:LangkahMemasak ;
           ikan:urutanLangkah ?urutan ;
           ikan:teksLangkah ?instruksi .
  FILTER(LCASE(STR(?judul)) = "{$safeJudul}")
}
ORDER BY ASC(?urutan)
SPARQL;
}

/**
 * Metadata lengkap sebuah ikan:Resep (idResep, judulResep, jumlahSuka, urlPath, namaIkan).
 */
function buildQueryDetailMeta(string $resepUri): string
{
    $safeUri = sanitizeSparqlUri($resepUri);
    return <<<SPARQL
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?idResep ?judul ?suka ?urlPath
       (SAMPLE(?ikan) AS ?ikanUri)
       (GROUP_CONCAT(DISTINCT ?ikanLabel; SEPARATOR=", ") AS ?namaIkan)
WHERE {
  <{$safeUri}> a ikan:Resep ;
               ikan:judulResep ?judul .
  OPTIONAL { <{$safeUri}> ikan:idResep ?idResep . }
  OPTIONAL { <{$safeUri}> ikan:jumlahSuka ?suka . }
  OPTIONAL { <{$safeUri}> ikan:urlPath ?urlPath . }
  OPTIONAL {
    <{$safeUri}> ikan:menggunakanIkan ?ikan .
    OPTIONAL { ?ikan rdfs:label ?lbl . }
    OPTIONAL { ?ikan ikan:namaIkan ?nm . }
    BIND(COALESCE(?lbl, ?nm, REPLACE(STR(?ikan), "^.*#", "")) AS ?ikanLabel)
  }
}
GROUP BY ?idResep ?judul ?suka ?urlPath
LIMIT 1
SPARQL;
}

/**
 * QUERY 5: Pengujian Inferensi / Inverse Property
 * Mendukung ketiga pasang owl:inverseOf dalam dataset-ikan.ttl:
 *   - digunakanDalamResep (default: JenisIkan -> Resep)
 *   - bahanDariResep      (Bahan -> Resep)
 *   - langkahDariResep    (LangkahMemasak -> Resep)
 */
function buildQueryInferensi(string $ikanUri = '', int $limit = 8, string $prop = 'digunakanDalamResep'): string
{
    $safeUri = sanitizeSparqlUri($ikanUri);
    $limit   = max(1, min(30, $limit));

    if ($prop === 'bahanDariResep') {
        $ikanFilter = $safeUri !== '' ? "  ?resep ikan:menggunakanIkan <{$safeUri}> .\n" : '';
        return <<<SPARQL
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?subject ?subjectLabel ?resep ?judul
WHERE {
  ?subject a ikan:Bahan ;
           ikan:teksBahan ?subjectLabel ;
           ikan:bahanDariResep ?resep .
{$ikanFilter}  ?resep ikan:judulResep ?judul .
}
LIMIT {$limit}
SPARQL;
    }

    if ($prop === 'langkahDariResep') {
        $ikanFilter = $safeUri !== '' ? "  ?resep ikan:menggunakanIkan <{$safeUri}> .\n" : '';
        return <<<SPARQL
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?subject ?subjectLabel ?resep ?judul
WHERE {
  ?subject a ikan:LangkahMemasak ;
           ikan:teksLangkah ?subjectLabel ;
           ikan:langkahDariResep ?resep .
{$ikanFilter}  ?resep ikan:judulResep ?judul .
}
LIMIT {$limit}
SPARQL;
    }

    // Default: ikan:digunakanDalamResep (owl:inverseOf ikan:menggunakanIkan)
    if ($safeUri !== '') {
        return <<<SPARQL
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?ikan ?jenisIkan ?resep ?judul
WHERE {
  {
    SELECT ?ikan ?resep ?judul
    WHERE {
      BIND(<{$safeUri}> AS ?ikan)
      ?ikan a ikan:JenisIkan ;
            ikan:digunakanDalamResep ?resep .
      ?resep ikan:judulResep ?judul .
    }
    LIMIT {$limit}
  }
  OPTIONAL { ?ikan rdfs:label ?lbl . }
  OPTIONAL { ?ikan ikan:namaIkan ?nm . }
  BIND(COALESCE(?lbl, ?nm, REPLACE(STR(?ikan), "^.*#", "")) AS ?jenisIkan)
}
SPARQL;
    }

    return <<<SPARQL
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?ikan ?jenisIkan ?resep ?judul
WHERE {
  {
    SELECT ?ikan ?resep ?judul
    WHERE {
      ?ikan a ikan:JenisIkan ;
            ikan:digunakanDalamResep ?resep .
      ?resep ikan:judulResep ?judul .
    }
    LIMIT {$limit}
  }
  OPTIONAL { ?ikan rdfs:label ?lbl . }
  OPTIONAL { ?ikan ikan:namaIkan ?nm . }
  BIND(COALESCE(?lbl, ?nm, REPLACE(STR(?ikan), "^.*#", "")) AS ?jenisIkan)
}
SPARQL;
}

function toCurie(string $uri): string
{
    if (str_starts_with($uri, PREFIX_IKAN)) {
        return 'ikan:' . substr($uri, strlen(PREFIX_IKAN));
    }
    if (str_starts_with($uri, PREFIX_RDFS)) {
        return 'rdfs:' . substr($uri, strlen(PREFIX_RDFS));
    }
    return $uri;
}

/**
 * Normalisasi judul resep untuk deteksi duplikat (case-insensitive, abaikan tanda baca/emoji/spasi ganda).
 */
function normalizeRecipeTitle(string $title): string
{
    $t = mb_strtolower($title, 'UTF-8');
    $t = (string) preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $t);
    $t = trim((string) preg_replace('/\s+/u', ' ', $t));
    return $t;
}

/**
 * Menyaring hasil SPARQL katalog agar tidak ada nama menu duplikat yang tampil berulang.
 * Mempertahankan resep dengan popularitas (jumlahSuka) tertinggi untuk tiap nama menu unik.
 */
function deduplicateBindingsByTitle(array $bindings, int $limit = 15): array
{
    $seen   = [];
    $unique = [];
    foreach ($bindings as $row) {
        $judul = (string) ($row['judul']['value'] ?? '');
        $key   = normalizeRecipeTitle($judul);
        if ($key === '') {
            $key = (string) ($row['resep']['value'] ?? count($unique));
        }
        if (isset($seen[$key])) {
            continue;
        }
        $seen[$key] = true;
        $unique[]   = $row;
        if (count($unique) >= $limit) {
            break;
        }
    }
    return $unique;
}
