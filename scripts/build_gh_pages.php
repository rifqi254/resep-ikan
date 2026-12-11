<?php
declare(strict_types=1);

/**
 * Generator Static Knowledge Graph untuk GitHub Pages (/docs)
 * Membaca data/dataset-ikan.ttl.gz + cache foto assets/cache/photo_*.txt
 * Menghasilkan docs/data/index.json dan docs/data/details.json
 */

$rootDir  = dirname(__DIR__);
$ttlGz    = $rootDir . '/data/dataset-ikan.ttl.gz';
$cacheDir = $rootDir . '/assets/cache';
$docsDir  = $rootDir . '/docs';
$dataDir  = $docsDir . '/data';

if (!is_file($ttlGz)) {
    fwrite(STDERR, "ERROR: File tidak ditemukan: {$ttlGz}\n");
    exit(1);
}

@mkdir($dataDir, 0775, true);
@mkdir($docsDir . '/assets/images', 0775, true);

/**
 * Unescape string literal Turtle ("...").
 */
function unescapeTurtleString(string $raw): string
{
    return stripcslashes($raw);
}

echo "1. Membaca & mem-parsing data/dataset-ikan.ttl.gz...\n";
$gz = gzopen($ttlGz, 'rb');
if (!$gz) {
    fwrite(STDERR, "ERROR: Gagal membuka {$ttlGz}\n");
    exit(1);
}

$resepMap   = []; // id => [...]
$bahanMap   = []; // resepId => [[urutan, teks, kelompok, curie], ...]
$langkahMap = []; // resepId => [[urutan, instruksi, curie], ...]
$jenisMap   = []; // jenisKey => [uri, curie, nama, resepIds[]]

$currentSubject = '';
$currentType    = '';
$tempEntity     = [];

$flushEntity = static function () use (&$currentSubject, &$currentType, &$tempEntity, &$resepMap, &$bahanMap, &$langkahMap, &$jenisMap): void {
    if ($currentSubject === '' || $currentType === '') {
        return;
    }

    if ($currentType === 'ikan:Resep') {
        $id = $tempEntity['idResep'] ?? preg_replace('/^ikan:resep_/', '', $currentSubject);
        $resepMap[$id] = [
            'id'      => (string) $id,
            'curie'   => $currentSubject,
            'uri'     => 'https://example.org/resep-ikan#' . substr($currentSubject, 5),
            'judul'   => $tempEntity['judulResep'] ?? $tempEntity['label'] ?? '',
            'suka'    => (int) ($tempEntity['jumlahSuka'] ?? 0),
            'urlPath' => $tempEntity['urlPath'] ?? '',
            'ikan'    => array_values(array_unique($tempEntity['ikan'] ?? [])),
        ];
    } elseif ($currentType === 'ikan:Bahan') {
        $resepCurie = $tempEntity['bahanDariResep'] ?? '';
        if ($resepCurie !== '') {
            $resepId = preg_replace('/^ikan:resep_/', '', $resepCurie);
            $bahanMap[$resepId][] = [
                'c' => $currentSubject,
                'u' => (int) ($tempEntity['urutanBahan'] ?? 0),
                't' => $tempEntity['teksBahan'] ?? '',
                'k' => $tempEntity['kelompokBahan'] ?? '',
            ];
        }
    } elseif ($currentType === 'ikan:LangkahMemasak') {
        $resepCurie = $tempEntity['langkahDariResep'] ?? '';
        if ($resepCurie !== '') {
            $resepId = preg_replace('/^ikan:resep_/', '', $resepCurie);
            $langkahMap[$resepId][] = [
                'c' => $currentSubject,
                'u' => (int) ($tempEntity['urutanLangkah'] ?? 0),
                't' => $tempEntity['teksLangkah'] ?? '',
            ];
        }
    } elseif ($currentType === 'ikan:JenisIkan') {
        $key = substr($currentSubject, 5); // jenis_Tongkol
        $jenisMap[$currentSubject] = [
            'curie' => $currentSubject,
            'uri'   => 'https://example.org/resep-ikan#' . $key,
            'nama'  => $tempEntity['namaIkan'] ?? $tempEntity['label'] ?? preg_replace('/^jenis_/', '', $key),
        ];
    }
};

while (!gzeof($gz)) {
    $line = gzgets($gz);
    if ($line === false) {
        break;
    }
    $trimmed = trim($line);
    if ($trimmed === '' || str_starts_with($trimmed, '@prefix')) {
        continue;
    }

    // Subject baru (tidak diawali spasi)
    if (!str_starts_with($line, ' ') && !str_starts_with($line, "\t")) {
        $flushEntity();
        $currentSubject = str_starts_with($trimmed, 'ikan:') ? $trimmed : '';
        $currentType    = '';
        $tempEntity     = [];
        continue;
    }

    if ($currentSubject === '') {
        continue;
    }

    // Predikat + Objek
    if (preg_match('/^a\s+(ikan:(?:Resep|Bahan|LangkahMemasak|JenisIkan))\b/', $trimmed, $m)) {
        $currentType = $m[1];
    } elseif (preg_match('/^rdfs:label\s+"((?:\\\\.|[^"\\\\])*)"/', $trimmed, $m)) {
        $tempEntity['label'] = unescapeTurtleString($m[1]);
    } elseif (preg_match('/^ikan:(idResep|judulResep|urlPath|teksBahan|kelompokBahan|teksLangkah|namaIkan)\s+"((?:\\\\.|[^"\\\\])*)"/', $trimmed, $m)) {
        $tempEntity[$m[1]] = unescapeTurtleString($m[2]);
    } elseif (preg_match('/^ikan:(jumlahSuka|urutanBahan|urutanLangkah)\s+"(\d+)"/', $trimmed, $m)) {
        $tempEntity[$m[1]] = (int) $m[2];
    } elseif (preg_match('/^ikan:menggunakanIkan\s+(ikan:jenis_[^\s;.]+)/', $trimmed, $m)) {
        $tempEntity['ikan'][] = $m[1];
    } elseif (preg_match('/^ikan:(bahanDariResep|langkahDariResep)\s+(ikan:resep_[^\s;.]+)/', $trimmed, $m)) {
        $tempEntity[$m[1]] = $m[2];
    }
}
$flushEntity();
gzclose($gz);

echo sprintf(
    "   Parsed: %d resep, %d jenis ikan, %d resep punya bahan, %d resep punya langkah\n",
    count($resepMap),
    count($jenisMap),
    count($bahanMap),
    count($langkahMap)
);

// 2. Hitung statistik per jenis ikan (COUNT DISTINCT resep)
$jenisCounts = [];
foreach ($jenisMap as $jCurie => $jInfo) {
    $jenisCounts[$jCurie] = 0;
}
foreach ($resepMap as $r) {
    foreach ($r['ikan'] as $jCurie) {
        if (!isset($jenisCounts[$jCurie])) {
            $jenisCounts[$jCurie] = 0;
        }
        $jenisCounts[$jCurie]++;
    }
}

$jenisList = [];
foreach ($jenisMap as $jCurie => $jInfo) {
    $cnt = $jenisCounts[$jCurie] ?? 0;
    if ($cnt > 0) {
        $jenisList[] = [
            'curie' => $jInfo['curie'],
            'uri'   => $jInfo['uri'],
            'nama'  => $jInfo['nama'],
            'count' => $cnt,
        ];
    }
}
usort($jenisList, static fn(array $a, array $b): int => $b['count'] <=> $a['count']);

// 3. Urutkan resep berdasarkan jumlahSuka DESC
$resepList = array_values($resepMap);
usort($resepList, static fn(array $a, array $b): int => $b['suka'] <=> $a['suka']);

// Opsional: --warm-photos untuk mengambil foto asli Cookpad bagi top resep di 8 kategori utama
$warmPhotos = in_array('--warm-photos', $argv, true);
if ($warmPhotos) {
    echo "2. Pre-warming foto asli Cookpad untuk resep populer tiap kategori utama...\n";
    @mkdir($cacheDir, 0775, true);
    $toWarm = [];

    // Top 24 keseluruhan
    foreach (array_slice($resepList, 0, 24) as $r) {
        $toWarm[$r['id']] = $r;
    }
    // Top 6 per 8 kategori teratas
    foreach (array_slice($jenisList, 0, 8) as $j) {
        $taken = 0;
        foreach ($resepList as $r) {
            if (in_array($j['curie'], $r['ikan'], true)) {
                $toWarm[$r['id']] = $r;
                $taken++;
                if ($taken >= 6) {
                    break;
                }
            }
        }
    }

    $fetched = 0;
    foreach ($toWarm as $id => $r) {
        $cf = $cacheDir . '/photo_' . preg_replace('/[^0-9A-Za-z_-]/', '', (string) $id) . '.txt';
        if (is_file($cf)) {
            continue;
        }
        $path = $r['urlPath'] ?? '';
        if ($path === '' || !str_starts_with($path, '/id/resep/')) {
            continue;
        }
        $ch = curl_init('https://cookpad.com' . $path);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_TIMEOUT        => 8,
            CURLOPT_ENCODING       => '',
            CURLOPT_HTTPHEADER     => [
                'Accept: text/html',
                'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
            ],
        ]);
        $html = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        $photoUrl = '';
        if ($code === 200 && is_string($html)) {
            if (preg_match('/<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']/i', $html, $m)
                || preg_match('/<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']/i', $html, $m)) {
                $photoUrl = html_entity_decode($m[1], ENT_QUOTES, 'UTF-8');
            }
        }
        if (str_starts_with($photoUrl, 'https://img-global.cpcdn.com/recipes/')) {
            $sq = preg_replace('#/\d+x\d+cq\d+/#', '/680x680cq70/', $photoUrl) ?: $photoUrl;
            file_put_contents($cf, $sq);
            $fetched++;
        } else {
            file_put_contents($cf, 'FALLBACK');
        }
    }
    echo "   Foto baru berhasil di-cache: {$fetched}\n";
}

// 4. Muat cache foto Cookpad lokal
$photoCache = [];
foreach (glob($cacheDir . '/photo_*.txt') ?: [] as $cf) {
    if (preg_match('/photo_([0-9A-Za-z_-]+)\.txt$/', $cf, $m)) {
        $val = trim((string) file_get_contents($cf));
        if (str_starts_with($val, 'https://img-global.cpcdn.com/recipes/')) {
            $photoCache[$m[1]] = $val;
        }
    }
}
echo sprintf("3. Total foto asli Cookpad terpasang: %d resep\n", count($photoCache));

// 5. Susun docs/data/index.json & docs/data/details.json
$indexRecipes = [];
$detailsMap   = [];

foreach ($resepList as $r) {
    $id = $r['id'];

    $bList = $bahanMap[$id] ?? [];
    usort($bList, static fn(array $a, array $b): int => $a['u'] <=> $b['u']);

    $lList = $langkahMap[$id] ?? [];
    usort($lList, static fn(array $a, array $b): int => $a['u'] <=> $b['u']);

    // Daftar teks bahan ringkas untuk pencarian FILTER + CONTAINS cepat di browser
    $bahanTexts = array_map(static fn(array $b): string => $b['t'], $bList);

    $ikanNames = [];
    foreach ($r['ikan'] as $jCurie) {
        if (isset($jenisMap[$jCurie])) {
            $ikanNames[] = $jenisMap[$jCurie]['nama'];
        }
    }

    $indexRecipes[] = [
        'id'      => $id,
        'c'       => $r['curie'],
        'j'       => $r['judul'],
        's'       => $r['suka'],
        'p'       => $r['urlPath'],
        'i'       => $r['ikan'],
        'in'      => !empty($ikanNames) ? implode(', ', $ikanNames) : 'Umum',
        'img'     => $photoCache[$id] ?? '',
        'b'       => $bahanTexts,
    ];

    $detailsMap[$id] = [
        'b' => $bList,
        'l' => $lList,
    ];
}

$indexPayload = [
    'meta' => [
        'ontology'        => 'https://example.org/resep-ikan',
        'prefix_ikan'     => 'https://example.org/resep-ikan#',
        'total_resep'     => count($indexRecipes),
        'total_jenis'     => count($jenisList),
        'total_bahan'     => array_sum(array_map('count', $bahanMap)),
        'total_langkah'   => array_sum(array_map('count', $langkahMap)),
        'total_photos'    => count($photoCache),
        'generated_at'    => gmdate('c'),
    ],
    'owl_properties' => [
        ['properti' => 'ikan:memilikiBahan',       'label' => 'memiliki bahan',       'inversDari' => 'ikan:bahanDariResep'],
        ['properti' => 'ikan:bahanDariResep',      'label' => 'bahan dari resep',     'inversDari' => 'ikan:memilikiBahan'],
        ['properti' => 'ikan:memilikiLangkah',     'label' => 'memiliki langkah',     'inversDari' => 'ikan:langkahDariResep'],
        ['properti' => 'ikan:langkahDariResep',    'label' => 'langkah dari resep',   'inversDari' => 'ikan:memilikiLangkah'],
        ['properti' => 'ikan:menggunakanIkan',     'label' => 'menggunakan ikan',     'inversDari' => 'ikan:digunakanDalamResep'],
        ['properti' => 'ikan:digunakanDalamResep', 'label' => 'digunakan dalam resep','inversDari' => 'ikan:menggunakanIkan'],
    ],
    'jenis' => $jenisList,
    'resep' => $indexRecipes,
];

file_put_contents($dataDir . '/index.json', json_encode($indexPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
file_put_contents($dataDir . '/details.json', json_encode($detailsMap, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
file_put_contents($docsDir . '/.nojekyll', "");

// 6. Salin style.css dan gambar studio ke docs/assets/
copy($rootDir . '/assets/style.css', $docsDir . '/assets/style.css');
foreach (glob($rootDir . '/assets/images/*.jpg') ?: [] as $img) {
    copy($img, $docsDir . '/assets/images/' . basename($img));
}

echo sprintf(
    "4. Selesai!\n   docs/data/index.json   = %.2f MB\n   docs/data/details.json = %.2f MB\n",
    filesize($dataDir . '/index.json') / 1048576,
    filesize($dataDir . '/details.json') / 1048576
);
