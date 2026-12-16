<?php
declare(strict_types=1);

require_once __DIR__ . '/sparql.php';

/**
 * Menentukan key fallback lokal jika resep sumber tidak lagi memiliki foto.
 */
function pickFallbackKey(string $judul, string $namaIkan, int $index): string
{
    $text = mb_strtolower($judul . ' ' . $namaIkan, 'UTF-8');
    if (preg_match('/gurame|gurami|nila|mujair|bakar|patin|lele|kembung|pesmol|gulai/u', $text)) {
        return 'gurame';
    }
    if (preg_match('/tongkol|cakalang|suwir|matah|pindang|bandeng|tenggiri|asam pedas|asem padeh|balado|gabus/u', $text)) {
        return 'tongkol';
    }
    if (preg_match('/tuna|salmon|puff|steak|crispy|panggang|kakap/u', $text)) {
        return 'tuna';
    }
    $pool = ['tuna', 'tongkol', 'gurame'];
    return $pool[$index % count($pool)];
}

/**
 * Membangun URL foto asli tiap resep melalui photo.php (cached og:image dari ikan:urlPath).
 */
function buildRecipePhotoUrl(string $idResep, string $urlPath, string $judul, string $namaIkan, int $index): string
{
    $fb = pickFallbackKey($judul, $namaIkan, $index);
    if ($urlPath !== '' && str_starts_with($urlPath, '/id/resep/')) {
        return 'photo.php?id=' . rawurlencode($idResep)
            . '&path=' . rawurlencode($urlPath)
            . '&fb=' . $fb;
    }
    return 'assets/images/dish-' . $fb . '.jpg';
}

function renderMiniFish(string $fill = '#E84E1B'): string
{
    return '<svg class="marquee-fish" viewBox="0 0 36 18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
        . '<path d="M2 9 C7 2, 19 2, 26 9 C19 16, 7 16, 2 9 Z" fill="' . $fill . '"/>'
        . '<path d="M25 9 L34 3 L32 9 L34 15 Z" fill="' . $fill . '"/>'
        . '<circle cx="8.5" cy="8" r="1.4" fill="#142E1B"/>'
        . '</svg>';
}

// =========================================================================
// EKSEKUSI INITIAL QUERY SPARQL (SSR)
// =========================================================================
$selectedIkan = sanitizeSparqlUri((string) ($_GET['jenis_ikan'] ?? ''));
$keywordBahan = trim((string) ($_GET['bahan'] ?? ''));

// Query Total Unik ikan:Resep (akurat 1.932 dari dataset-ikan.ttl)
$resTotalResep = runSparqlQuery(buildQueryTotalResep());
$totalResepAll = isset($resTotalResep['bindings'][0]['totalResep']['value'])
    ? (int) $resTotalResep['bindings'][0]['totalResep']['value']
    : 0;

// Query 1: Statistik per Jenis Ikan (COUNT + GROUP BY)
$queryStatistik = buildQueryStatistik();
$resStatistik   = runSparqlQuery($queryStatistik);
$statistikIkan  = $resStatistik['bindings'];
$fusekiOnline   = $resStatistik['ok'];

$totalJenisIkan    = count($statistikIkan);
$topIkanNama       = 'Tongkol';
$topIkanCount      = 0;
$topIkanUri        = '';
$selectedIkanLabel = '';

foreach ($statistikIkan as $idx => $stat) {
    $cnt  = (int) ($stat['totalResep']['value'] ?? 0);
    $nama = $stat['namaIkan']['value'] ?? '';
    $uri  = $stat['ikan']['value'] ?? '';
    if ($idx === 0) {
        $topIkanNama  = $nama;
        $topIkanCount = $cnt;
        $topIkanUri   = $uri;
    }
    if ($selectedIkan !== '' && $uri === $selectedIkan) {
        $selectedIkanLabel = $nama;
    }
}
if ($totalResepAll === 0 && !empty($statistikIkan)) {
    foreach ($statistikIkan as $stat) {
        $totalResepAll += (int) ($stat['totalResep']['value'] ?? 0);
    }
}

// Query 2 / Query 3: Katalog Resep (fetch ekstra lalu deduplikasi nama menu unik)
if ($keywordBahan !== '') {
    $queryKatalog = buildQueryCariBahan($keywordBahan, $selectedIkan, 60);
    $catalogCap   = 24;
} elseif ($selectedIkan !== '') {
    $queryKatalog = buildQueryKatalog($selectedIkan, 60);
    $catalogCap   = 24;
} else {
    $queryKatalog = buildQueryKatalog('', 30);
    $catalogCap   = 12;
}
$resKatalog  = $fusekiOnline ? runSparqlQuery($queryKatalog) : ['ok' => false, 'bindings' => [], 'elapsed_ms' => 0, 'error' => $resStatistik['error']];
$daftarResep = $resKatalog['ok'] ? deduplicateBindingsByTitle($resKatalog['bindings'], $catalogCap) : [];

// Query 5A: Pengujian Inferensi / Inverse Property (8 struk = 2 baris x 4 kolom)
$queryInferensi = buildQueryInferensi('', 8, 'digunakanDalamResep');
$resInferensi   = $fusekiOnline ? runSparqlQuery($queryInferensi) : ['ok' => false, 'bindings' => [], 'elapsed_ms' => 0, 'error' => $resStatistik['error']];
$hasilInferensi = $resInferensi['bindings'];

// Query 5B: Playground default + POST fallback
$defaultPlaygroundQuery = <<<'SPARQL'
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?jenisIkan ?judul
WHERE {
  ?ikan a ikan:JenisIkan ;
        rdfs:label ?jenisIkan ;
        ikan:digunakanDalamResep ?resep .
  ?resep ikan:judulResep ?judul .
}
LIMIT 25
SPARQL;

$playgroundQueryPost  = trim((string) ($_POST['custom_query'] ?? ''));
$playgroundResultPost = $playgroundQueryPost !== '' ? runSparqlQuery($playgroundQueryPost) : null;

// Hero Slides: Dinamis dari Top 5 Resep Asli dataset-ikan.ttl + 5 Tema Warna Bocado
$heroThemes = [
    ['bg' => '#B7D49A', 'ink' => '#142E1B', 'leaf' => 'rgba(20, 46, 27, 0.08)'],
    ['bg' => '#C9B48C', 'ink' => '#142E1B', 'leaf' => 'rgba(20, 46, 27, 0.08)'],
    ['bg' => '#78B268', 'ink' => '#142E1B', 'leaf' => 'rgba(20, 46, 27, 0.09)'],
    ['bg' => '#E69E7A', 'ink' => '#142E1B', 'leaf' => 'rgba(20, 46, 27, 0.08)'],
    ['bg' => '#E84E1B', 'ink' => '#F5F0E6', 'leaf' => 'rgba(20, 46, 27, 0.16)'],
];

$heroSourceRows = ($selectedIkan === '' && $keywordBahan === '' && count($daftarResep) >= 5)
    ? array_slice($daftarResep, 0, 5)
    : ($fusekiOnline ? (runSparqlQuery(buildQueryKatalog('', 5))['bindings'] ?? []) : []);

$heroSlides = [];
foreach ($heroSourceRows as $i => $row) {
    $theme    = $heroThemes[$i % count($heroThemes)];
    $hId      = $row['idResep']['value'] ?? '';
    $hPath    = $row['urlPath']['value'] ?? '';
    $hJudul   = $row['judul']['value'] ?? 'Resep Ikan';
    $hIkan    = trim((string) ($row['namaIkan']['value'] ?? '')) ?: 'Ikan';
    $hIkanUri = $row['ikanUri']['value'] ?? '';
    $hResep   = $row['resep']['value'] ?? '';
    $hSuka    = (int) ($row['suka']['value'] ?? 0);
    $heroSlides[] = [
        'img'       => buildRecipePhotoUrl($hId, $hPath, $hJudul, $hIkan, $i),
        'is_real'   => ($hPath !== '' && str_starts_with($hPath, '/id/resep/')),
        'fish'      => $hIkan,
        'title'     => $hJudul,
        'suka'      => $hSuka,
        'resep_uri' => $hResep,
        'ikan_uri'  => $hIkanUri,
        'bg'        => $theme['bg'],
        'ink'       => $theme['ink'],
        'leaf'      => $theme['leaf'],
    ];
}

// Fallback statis hanya jika Fuseki sedang offline
if (empty($heroSlides)) {
    $heroSlides = [
        ['img' => 'assets/images/dish-tuna.jpg', 'is_real' => false, 'fish' => 'Tuna', 'title' => 'Chilli Tuna Puff Kilat Super Yummy', 'suka' => 516, 'resep_uri' => PREFIX_IKAN . 'resep_4463240', 'ikan_uri' => PREFIX_IKAN . 'jenis_Tuna', 'bg' => '#B7D49A', 'ink' => '#142E1B', 'leaf' => 'rgba(20,46,27,0.08)'],
        ['img' => 'assets/images/dish-tongkol.jpg', 'is_real' => false, 'fish' => 'Tenggiri', 'title' => 'Tenggiri kuah asam pedas', 'suka' => 242, 'resep_uri' => PREFIX_IKAN . 'resep_4460709', 'ikan_uri' => PREFIX_IKAN . 'jenis_Tenggiri', 'bg' => '#C9B48C', 'ink' => '#142E1B', 'leaf' => 'rgba(20,46,27,0.08)'],
        ['img' => 'assets/images/dish-gurame.jpg', 'is_real' => false, 'fish' => 'Tongkol', 'title' => 'Pindang Tongkol Suwir Sambal Matah', 'suka' => 197, 'resep_uri' => PREFIX_IKAN . 'resep_4017722', 'ikan_uri' => PREFIX_IKAN . 'jenis_Tongkol', 'bg' => '#78B268', 'ink' => '#142E1B', 'leaf' => 'rgba(20,46,27,0.09)'],
    ];
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Ikano. — Eksplorasi Resep Ikan Semantic Web</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500..900;1,9..144,500..900&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="assets/style.css">
</head>
<body>

<div class="page-stack">

    <!-- ===================================================================
         1. HERO CARD — DYNAMIC COLOR-CHANGING PLATE CAROUSEL (BOCADO STYLE)
         =================================================================== -->
    <header class="bocado-card hero-card" id="heroCard">
        <!-- Organic botanical silhouette shapes -->
        <svg class="hero-leaf hero-leaf-left" viewBox="0 0 320 320" aria-hidden="true">
            <path d="M40 280 C20 150, 120 40, 260 40 C270 180, 170 290, 40 280 Z"/>
        </svg>
        <svg class="hero-leaf hero-leaf-right" viewBox="0 0 320 320" aria-hidden="true">
            <path d="M280 280 C300 140, 200 30, 60 50 C50 190, 160 300, 280 280 Z"/>
        </svg>

        <!-- Minimal Topbar -->
        <nav class="hero-topbar" aria-label="Navigasi Utama">
            <a href="#heroCard" class="hero-brand">Ikano.</a>

            <div class="hero-nav">
                <a href="#katalog">Menu Resep</a>
                <a href="#cara-kerja">Cara Kerja</a>
                <a href="#statistik">Kategori</a>
                <a href="#inferensi">Inferensi OWL</a>
                <a href="#playground">Playground</a>
            </div>

            <div class="hero-top-right">
                <a href="#playground" class="fuseki-chip" title="<?= htmlspecialchars(FUSEKI_ENDPOINT) ?>">
                    <span class="fuseki-dot <?= $fusekiOnline ? '' : 'offline' ?>"></span>
                    <span><?= $fusekiOnline ? 'Fuseki Live' : 'Fuseki Offline' ?></span>
                </a>
                <a href="#katalog" class="hero-circle-btn" aria-label="Cari Resep Ikan" title="Cari Bahan & Resep">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                        <circle cx="11" cy="11" r="7"/><path d="M20 20 L16.5 16.5"/>
                    </svg>
                </a>
            </div>
        </nav>

        <?php if (!$fusekiOnline): ?>
            <div class="fuseki-alert" role="alert">
                <strong>Koneksi Fuseki Gagal:</strong> <?= htmlspecialchars((string) $resStatistik['error']) ?> — Pastikan Apache Jena Fuseki berjalan di <code><?= htmlspecialchars(FUSEKI_ENDPOINT) ?></code>.
            </div>
        <?php endif; ?>

        <!-- Oversized Full-Width Masthead -->
        <div class="hero-wordmark-wrap">
            <h1 class="hero-wordmark">Ikano.</h1>
        </div>

        <!-- Overlapping 3-Plate Rotating Carousel -->
        <div class="hero-carousel">
            <button type="button" class="carousel-arrow prev" id="heroPrevBtn" aria-label="Sajian sebelumnya">&#8249;</button>

            <div class="carousel-stage">
                <?php foreach ($heroSlides as $i => $slide): ?>
                    <div class="carousel-slide"
                         data-pos="<?= $i === 0 ? 'center' : ($i === 1 ? 'right' : ($i === count($heroSlides) - 1 ? 'left' : 'far-right')) ?>"
                         data-bg="<?= htmlspecialchars($slide['bg']) ?>"
                         data-ink="<?= htmlspecialchars($slide['ink']) ?>"
                         data-leaf="<?= htmlspecialchars($slide['leaf']) ?>"
                         data-fish="<?= htmlspecialchars($slide['fish']) ?>"
                         data-title="<?= htmlspecialchars($slide['title']) ?>"
                         data-suka="<?= (int) $slide['suka'] ?>"
                         data-resep-uri="<?= htmlspecialchars($slide['resep_uri']) ?>"
                         data-ikan-uri="<?= htmlspecialchars($slide['ikan_uri']) ?>">
                        <span class="dish-circle <?= !empty($slide['is_real']) ? 'real-photo' : '' ?>">
                            <img src="<?= htmlspecialchars($slide['img']) ?>" alt="<?= htmlspecialchars($slide['title']) ?>">
                        </span>
                    </div>
                <?php endforeach; ?>
            </div>

            <button type="button" class="carousel-arrow next" id="heroNextBtn" aria-label="Sajian berikutnya">&#8250;</button>
        </div>

        <!-- Active Dish Caption & Pagination -->
        <div class="hero-caption-bar">
            <div class="hero-dish-pill">
                <span id="heroDishName"><?= htmlspecialchars($heroSlides[0]['title']) ?></span>
                <span class="mono" id="heroDishLikes" style="font-size:0.75rem; opacity:0.8;">♥ <?= number_format((int) $heroSlides[0]['suka'], 0, ',', '.') ?></span>
                <button type="button" id="heroDetailBtn" class="js-open-detail"
                        data-resep-uri="<?= htmlspecialchars($heroSlides[0]['resep_uri']) ?>"
                        data-judul="<?= htmlspecialchars($heroSlides[0]['title']) ?>">
                    Lihat Resep
                </button>
                <button type="button" id="heroFilterBtn" data-ikan-uri="<?= htmlspecialchars($heroSlides[0]['ikan_uri']) ?>" style="background:var(--orange);">
                    Filter <?= htmlspecialchars($heroSlides[0]['fish']) ?> →
                </button>
            </div>
            <div class="carousel-dots" aria-label="Pilih slide sajian">
                <?php foreach ($heroSlides as $i => $slide): ?>
                    <button type="button" class="carousel-dot <?= $i === 0 ? 'active' : '' ?>" aria-label="Slide <?= $i + 1 ?>"></button>
                <?php endforeach; ?>
            </div>
        </div>
    </header>

    <!-- ===================================================================
         2. INFINITE MARQUEE STRIP (ITALIC SERIF + MINI SWIMMING FISH)
         =================================================================== -->
    <div class="bocado-card marquee-card" aria-label="Sorotan Teknologi Semantic Web">
        <div class="marquee-track">
            <?php for ($m = 0; $m < 2; $m++): ?>
                <div class="marquee-group" <?= $m === 1 ? 'aria-hidden="true"' : '' ?>>
                    <span class="marquee-text">RDF Turtle Dataset</span>
                    <span class="marquee-star">✳</span>
                    <?= renderMiniFish('#E84E1B') ?>
                    <span class="marquee-text">Apache Jena Fuseki</span>
                    <span class="marquee-star">✳</span>
                    <span class="marquee-text">SPARQL 1.1</span>
                    <span class="marquee-star">✳</span>
                    <?= renderMiniFish('#B7D49A') ?>
                    <span class="marquee-text">OWL Inference</span>
                    <span class="marquee-star">✳</span>
                    <span class="marquee-text"><?= number_format($totalResepAll, 0, ',', '.') ?> Resep Ikan Nusantara</span>
                    <span class="marquee-star">✳</span>
                    <?= renderMiniFish('#D5BA87') ?>
                    <span class="marquee-text"><?= $totalJenisIkan ?> Kategori Jenis Ikan</span>
                    <span class="marquee-star">✳</span>
                </div>
            <?php endfor; ?>
        </div>
    </div>

    <!-- ===================================================================
         3. SECTION 01 — EDITORIAL PROMISE & COUNT-UP STATS (FOREST GREEN)
         =================================================================== -->
    <section class="bocado-card promise-card">
        <span class="dish-circle promise-peek-plate" aria-hidden="true">
            <img src="assets/images/dish-tuna.jpg" alt="">
        </span>

        <div class="inner">
            <div class="section-num-label reveal">
                <strong>01</strong>
                <span>Basis Pengetahuan Semantik</span>
            </div>

            <h2 class="promise-headline reveal">
                Bingung masak ikan hari ini? Kami petakan ribuan resep, bahan, dan langkah —
                <span class="em-orange">kamu tinggal eksplorasi.</span>
            </h2>

            <div class="countup-grid">
                <div class="countup-item reveal" style="--delay: 0ms;">
                    <div class="countup-val js-countup" data-target="<?= $totalResepAll ?>" data-suffix="">
                        <?= number_format($totalResepAll, 0, ',', '.') ?>
                    </div>
                    <div class="countup-caption">Resep ikan terstruktur dalam graf RDF (`ikan:Resep`)</div>
                </div>
                <div class="countup-item reveal" style="--delay: 100ms;">
                    <div class="countup-val js-countup" data-target="<?= $totalJenisIkan ?>" data-suffix="+">
                        <?= $totalJenisIkan ?>+
                    </div>
                    <div class="countup-caption">Kategori jenis ikan terklasifikasi (`ikan:JenisIkan`)</div>
                </div>
                <div class="countup-item reveal" style="--delay: 200ms;">
                    <div class="countup-val js-countup" data-target="<?= $topIkanCount ?>" data-suffix="">
                        <?= number_format($topIkanCount, 0, ',', '.') ?>
                    </div>
                    <div class="countup-caption">Resep terbanyak pada kategori <strong><?= htmlspecialchars($topIkanNama) ?></strong></div>
                </div>
            </div>
        </div>
    </section>

    <!-- ===================================================================
         4. BENTO EDITORIAL COLLAGE (2-ROW BOCADO MOSAIC)
         =================================================================== -->
    <section class="bento-mosaic" aria-label="Kolase Editorial Kuliner Semantik">
        <div class="bento-row-1">
            <!-- Tile 1: Burnt Orange "masak yuk." -->
            <a href="#katalog" class="bento-tile tile-orange reveal">
                <svg width="46" height="46" viewBox="0 0 48 48" fill="none" stroke="#142E1B" stroke-width="2" style="align-self:flex-end;">
                    <path d="M24 40 C24 26, 26 16, 36 8"/>
                    <path d="M26 22 C16 20, 12 14, 14 8 C22 10, 26 14, 26 22 Z"/>
                    <path d="M28 16 C36 16, 42 12, 42 6 C34 6, 30 10, 28 16 Z"/>
                </svg>
                <div class="bento-digin">masak yuk.</div>
            </a>

            <!-- Tile 2: Salmon Photo Plate -->
            <a href="#katalog" class="bento-tile tile-salmon bento-plate-center reveal" style="--delay:80ms;">
                <span class="dish-circle">
                    <img src="assets/images/dish-gurame.jpg" alt="Ikan Gurame Bakar Kemangi">
                </span>
            </a>

            <!-- Tile 3: Stacked Kinetic Type -->
            <a href="#playground" class="bento-tile tile-orange reveal" style="--delay:160ms;">
                <div class="bento-stack-type">
                    CARI,<br>SARING,<br>MASAK,<br>NIKMATI.
                </div>
                <svg width="160" height="110" viewBox="0 0 180 120" fill="#142E1B" style="position:absolute; right:-15px; bottom:-15px; opacity:0.95;" aria-hidden="true">
                    <path d="M20 120 C40 40, 120 10, 180 30 C160 95, 100 125, 20 120 Z"/>
                </svg>
            </a>
        </div>

        <div class="bento-row-2">
            <!-- Tile 4: Rotating Circular Stamp + Peeking Plate -->
            <a href="#statistik" class="bento-tile tile-ochre reveal" style="align-items:center; justify-content:center;">
                <svg class="bento-stamp-ring" viewBox="0 0 140 140" aria-hidden="true">
                    <defs>
                        <path id="stampCircle" d="M 70, 70 m -48, 0 a 48,48 0 1,1 96,0 a 48,48 0 1,1 -96,0"/>
                    </defs>
                    <circle cx="70" cy="70" r="62" fill="none" stroke="#142E1B" stroke-width="1.4" opacity="0.35"/>
                    <text fill="#142E1B" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="700" letter-spacing="2.4">
                        <textPath href="#stampCircle">• RDF TURTLE • FUSEKI • SPARQL 1.1 • OWL •</textPath>
                    </text>
                    <text x="70" y="79" text-anchor="middle" font-family="Fraunces, serif" font-style="italic" font-weight="900" font-size="34" fill="#142E1B">i</text>
                </svg>
            </a>

            <!-- Tile 5: Sage Minimalist Fish/Pot Line Icon -->
            <a href="#cara-kerja" class="bento-tile tile-sage reveal" style="--delay:60ms; align-items:center; justify-content:center;">
                <svg width="78" height="78" viewBox="0 0 80 80" fill="none" stroke="#142E1B" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 42 C24 22, 48 22, 60 40 C48 58, 24 58, 12 42 Z"/>
                    <path d="M58 40 L72 28 L68 40 L72 52 Z"/>
                    <circle cx="24" cy="39" r="2.2" fill="#142E1B"/>
                    <path d="M34 32 C38 38, 38 44, 34 49 M44 33 C48 38, 48 44, 44 48"/>
                </svg>
            </a>

            <!-- Tile 6: Cream Minimal Culinary & Graph Icons -->
            <a href="#inferensi" class="bento-tile tile-cream reveal" style="--delay:120ms;">
                <div class="bento-icons-grid" aria-hidden="true">
                    <svg viewBox="0 0 40 40"><path d="M8 26 H32 C32 16, 26 11, 20 11 C14 11, 8 16, 8 26 Z"/><path d="M6 26 H34"/><circle cx="20" cy="8" r="2"/></svg>
                    <svg viewBox="0 0 40 40"><path d="M10 30 L30 10"/><path d="M22 10 H30 V18"/><circle cx="14" cy="14" r="4"/><circle cx="26" cy="26" r="4"/></svg>
                    <svg viewBox="0 0 40 40"><path d="M12 30 C16 14, 24 14, 28 30"/><path d="M16 12 C18 8, 22 8, 24 12"/><path d="M10 30 H30"/></svg>
                    <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="11"/><path d="M14 20 H26 M20 14 V26"/></svg>
                    <svg viewBox="0 0 40 40"><path d="M10 20 C16 10, 26 10, 32 20 C26 30, 16 30, 10 20 Z"/><circle cx="16" cy="19" r="1.5" fill="#142E1B"/></svg>
                    <svg viewBox="0 0 40 40"><path d="M12 30 C12 20, 20 12, 30 10 C28 22, 20 30, 12 30 Z"/></svg>
                </div>
            </a>

            <!-- Tile 7: Forest Monogram -->
            <a href="#playground" class="bento-tile tile-forest reveal" style="--delay:180ms;">
                <div class="bento-monogram">i</div>
            </a>

            <!-- Tile 8: Peach Botanical Herb Sprig -->
            <a href="#katalog" class="bento-tile tile-salmon reveal" style="--delay:240ms; align-items:center; justify-content:center;">
                <svg width="78" height="78" viewBox="0 0 80 80" fill="none" stroke="#142E1B" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                    <path d="M22 64 C32 46, 44 30, 60 16"/>
                    <path d="M36 44 C26 40, 22 32, 26 26 C34 28, 38 36, 36 44 Z"/>
                    <path d="M44 34 C54 34, 62 30, 62 22 C54 22, 46 26, 44 34 Z"/>
                    <path d="M28 54 C38 56, 46 52, 48 44 C40 42, 32 46, 28 54 Z"/>
                </svg>
            </a>
        </div>
    </section>

    <!-- ===================================================================
         5. KATALOG RESEP (WARM CREAM #F5F0E6 — QUERY 2, 3 & 4)
         =================================================================== -->
    <section class="bocado-card catalog-card" id="katalog">
        <div class="inner">
            <div class="catalog-top-row reveal">
                <div>
                    <h2 class="catalog-heading">
                        Katalog resep <span class="em-orange">ikan.</span>
                    </h2>
                    <p class="catalog-sub">
                        Saring berdasarkan jenis ikan (<code>ORDER BY DESC(?suka)</code>) atau cari kata kunci bahan dapur (<code>FILTER + CONTAINS</code>). Klik <strong>Lihat Langkah</strong> untuk membuka resep lengkap.
                    </p>
                </div>

                <!-- Quick Bocado-Style Category Filter Pills -->
                <div class="pill-filters" aria-label="Filter Cepat Jenis Ikan">
                    <button type="button" class="filter-pill <?= $selectedIkan === '' ? 'active' : '' ?>" data-ikan-uri="">Semua</button>
                    <?php foreach (array_slice($statistikIkan, 0, 6) as $quickStat): ?>
                        <?php
                            $qUri  = $quickStat['ikan']['value'] ?? '';
                            $qName = $quickStat['namaIkan']['value'] ?? '';
                        ?>
                        <button type="button"
                                class="filter-pill <?= $selectedIkan === $qUri ? 'active' : '' ?>"
                                data-ikan-uri="<?= htmlspecialchars($qUri) ?>">
                            <?= htmlspecialchars($qName) ?>
                        </button>
                    <?php endforeach; ?>
                </div>
            </div>

            <!-- Bar Filter Dropdown + Input Bahan (Query 2 & 3) -->
            <form method="GET" action="#katalog" class="catalog-search-bar reveal" id="catalogForm">
                <select name="jenis_ikan" id="jenisIkanSelect" class="field-control" aria-label="Filter Semua Jenis Ikan">
                    <option value="">Semua Jenis Ikan (<?= $totalJenisIkan ?> kategori)</option>
                    <?php foreach ($statistikIkan as $stat): ?>
                        <?php $u = $stat['ikan']['value'] ?? ''; ?>
                        <option value="<?= htmlspecialchars($u) ?>" <?= $selectedIkan === $u ? 'selected' : '' ?>>
                            <?= htmlspecialchars($stat['namaIkan']['value'] ?? '') ?> (<?= (int) ($stat['totalResep']['value'] ?? 0) ?> resep)
                        </option>
                    <?php endforeach; ?>
                </select>

                <input type="text"
                       name="bahan"
                       id="bahanInput"
                       class="field-control"
                       placeholder="Cari kata kunci bahan (Query 3): kemangi, kunyit, serai..."
                       value="<?= htmlspecialchars($keywordBahan) ?>">

                <div style="display:flex; gap:0.5rem;">
                    <button type="submit" class="btn-pill">Cari Bahan</button>
                    <button type="button" class="btn-pill outline" id="resetCatalogBtn">Reset</button>
                </div>
            </form>

            <!-- Quick Ingredient Chips -->
            <div class="quick-ingredients reveal">
                <span class="label">Coba kata kunci bahan:</span>
                <?php foreach (['kemangi', 'kunyit', 'serai', 'santan', 'jahe', 'daun jeruk', 'asam jawa'] as $kw): ?>
                    <button type="button"
                            class="ing-chip <?= mb_strtolower($keywordBahan) === $kw ? 'active' : '' ?>"
                            data-keyword="<?= htmlspecialchars($kw) ?>">
                        #<?= htmlspecialchars($kw) ?>
                    </button>
                <?php endforeach; ?>
            </div>

            <div class="catalog-status" id="catalogStatus">
                <?php if ($keywordBahan !== ''): ?>
                    Menampilkan <strong><?= count($daftarResep) ?> resep</strong> dengan bahan mengandung <strong>"<?= htmlspecialchars($keywordBahan) ?>"</strong> (Query 3 • FILTER + CONTAINS)
                <?php elseif ($selectedIkan !== ''): ?>
                    Menampilkan <strong><?= count($daftarResep) ?> resep</strong> kategori <strong><?= htmlspecialchars($selectedIkanLabel ?: toCurie($selectedIkan)) ?></strong> urut popularitas (Query 2 • ORDER BY DESC)
                <?php else: ?>
                    Menampilkan <strong><?= count($daftarResep) ?> resep ikan terpopuler</strong> dari Apache Jena Fuseki
                <?php endif; ?>
            </div>

            <!-- 3-Column Bocado Menu Grid -->
            <div class="menu-grid" id="menuGrid">
                <?php if (!$resKatalog['ok']): ?>
                    <div style="grid-column:1/-1; padding:2rem; background:#fee2e2; border-radius:12px;">
                        <strong>Query Katalog Gagal:</strong> <?= htmlspecialchars((string) $resKatalog['error']) ?>
                    </div>
                <?php elseif (count($daftarResep) === 0): ?>
                    <div style="grid-column:1/-1; text-align:center; padding:3rem; background:var(--cream-bright); border-radius:16px;">
                        <h3>Belum ada resep yang cocok</h3>
                    </div>
                <?php else: ?>
                    <?php foreach ($daftarResep as $idx => $row): ?>
                        <?php
                            $resepUri  = $row['resep']['value'] ?? '';
                            $idResep   = $row['idResep']['value'] ?? '';
                            $urlPath   = $row['urlPath']['value'] ?? '';
                            $judul     = $row['judul']['value'] ?? '';
                            $suka      = (int) ($row['suka']['value'] ?? 0);
                            $namaIkan  = trim((string) ($row['namaIkan']['value'] ?? '')) ?: ($selectedIkanLabel ?: 'Umum');
                            $namaBahan = $row['namaBahan']['value'] ?? null;
                            $boxCls    = 'box-c' . ($idx % 6);
                            $dishImg   = buildRecipePhotoUrl($idResep, $urlPath, $judul, $namaIkan, $idx);
                            $isRealImg = ($urlPath !== '' && str_starts_with($urlPath, '/id/resep/'));
                        ?>
                        <article class="menu-card reveal" style="--delay: <?= min($idx * 35, 260) ?>ms;">
                            <div>
                                <div class="menu-plate-box <?= $boxCls ?>">
                                    <span class="dish-circle <?= $isRealImg ? 'real-photo' : '' ?>">
                                        <img src="<?= htmlspecialchars($dishImg) ?>" alt="<?= htmlspecialchars($judul) ?>" loading="lazy">
                                    </span>
                                </div>
                                <div style="margin-top: 0.75rem;">
                                    <div class="menu-meta-line">
                                        <span class="menu-fish-tag">● <?= htmlspecialchars($namaIkan) ?></span>
                                        <span class="mono"><?= htmlspecialchars(toCurie($resepUri)) ?></span>
                                    </div>
                                    <h3 class="menu-title"><?= htmlspecialchars($judul) ?></h3>
                                    <?php if ($namaBahan !== null && $namaBahan !== ''): ?>
                                        <div class="matched-bahan-pill">
                                            <small>Cocok di ikan:teksBahan</small>
                                            <?= htmlspecialchars($namaBahan) ?>
                                        </div>
                                    <?php endif; ?>
                                </div>
                            </div>
                            <div class="menu-footer">
                                <button type="button"
                                        class="btn-menu-steps js-open-detail"
                                        data-resep-uri="<?= htmlspecialchars($resepUri) ?>"
                                        data-judul="<?= htmlspecialchars($judul) ?>">
                                    Lihat Langkah
                                </button>
                                <span class="menu-likes"><span>♥</span> <?= number_format($suka, 0, ',', '.') ?> suka</span>
                            </div>
                        </article>
                    <?php endforeach; ?>
                <?php endif; ?>
            </div>

            <details class="sparql-drawer">
                <summary>
                    <span>Lihat Query SPARQL Katalog yang Dieksekusi</span>
                    <span id="catalogElapsedBadge"><?= (int) $resKatalog['elapsed_ms'] ?> ms • <?= count($daftarResep) ?> hasil</span>
                </summary>
                <pre id="catalogSparqlCode"><?= htmlspecialchars(trim($queryKatalog)) ?></pre>
            </details>
        </div>
    </section>

    <!-- ===================================================================
         6. SECTION 02 — 3-STEP GLIDING PLATE (WARM OCHRE #D5BA87)
         =================================================================== -->
    <section class="bocado-card steps-card" id="cara-kerja">
        <div class="inner">
            <div class="section-num-label reveal" style="justify-content:center;">
                <strong style="color:var(--forest);">02</strong>
                <span style="color:var(--forest);">Alur Semantic Web</span>
            </div>

            <h2 class="steps-heading reveal">
                Tiga langkah. <em>Tanpa ribet.</em>
            </h2>

            <!-- Gliding & Crossfading Plate on Hairline Track -->
            <div class="plate-track-stage reveal">
                <div class="gliding-plate" id="glidingPlate">
                    <div class="gliding-plate-layer active">
                        <div class="empty-ceramic-plate" aria-label="Piring keramik kosong"></div>
                    </div>
                    <div class="gliding-plate-layer">
                        <img src="assets/images/dish-tongkol.jpg" alt="Bahan rempah & ikan suwir">
                    </div>
                    <div class="gliding-plate-layer">
                        <img src="assets/images/dish-gurame.jpg" alt="Sajian ikan siap santap">
                    </div>
                </div>
                <div class="plate-track-line"></div>
                <div class="plate-track-progress" id="plateTrackProgress"></div>
            </div>

            <div class="steps-columns">
                <button type="button" class="step-trigger active" data-step="0">
                    <svg class="step-icon" viewBox="0 0 36 36"><path d="M6 18 C12 9, 22 9, 28 18 C22 27, 12 27, 6 18 Z"/><path d="M27 18 L33 12 L31 18 L33 24 Z"/></svg>
                    <span class="step-num">01</span>
                    <span class="step-title">Pilih Ikan</span>
                    <p class="step-desc">Agregasi <code>COUNT + GROUP BY</code> menampilkan <?= $totalJenisIkan ?> kategori ikan dan popularitas resep tertinggi.</p>
                </button>

                <button type="button" class="step-trigger" data-step="1">
                    <svg class="step-icon" viewBox="0 0 36 36"><path d="M8 28 L28 8"/><path d="M20 8 H28 V16"/><circle cx="13" cy="13" r="3.5"/></svg>
                    <span class="step-num">02</span>
                    <span class="step-title">Filter Bahan</span>
                    <p class="step-desc">Pencarian <code>FILTER(CONTAINS(...))</code> menelusuri <code>ikan:teksBahan</code> seperti kemangi, kunyit, dan serai.</p>
                </button>

                <button type="button" class="step-trigger" data-step="2">
                    <svg class="step-icon" viewBox="0 0 36 36"><path d="M6 25 H30 C30 16, 24 11, 18 11 C12 11, 6 16, 6 25 Z"/><path d="M4 25 H32"/><circle cx="18" cy="8" r="2"/></svg>
                    <span class="step-num">03</span>
                    <span class="step-title">Sajikan &amp; Uji OWL</span>
                    <p class="step-desc">Langkah urut <code>ASC(?urutan)</code> dan inferensi inverse property <code>ikan:digunakanDalamResep</code>.</p>
                </button>
            </div>
        </div>
    </section>

    <!-- ===================================================================
         7. SECTION 03 — "SET THE TABLE" INTERACTIVE CATEGORY EXPLORER (QUERY 1)
         =================================================================== -->
    <section class="bocado-card table-card" id="statistik">
        <div class="inner">
            <div class="table-grid">
                <div class="reveal">
                    <div class="section-num-label">
                        <strong>03</strong>
                        <span>Statistik Jenis Ikan (Query 1)</span>
                    </div>

                    <h2 class="table-heading">
                        Pilih <span class="em-orange">jenis ikan.</span>
                    </h2>
                    <p class="table-sub">
                        Klik kategori ikan hasil <code>COUNT(?resep) + GROUP BY</code> untuk melihat distribusi basis pengetahuan RDF dan membuka daftar resep terpopuler.
                    </p>

                    <div class="table-fish-pills" id="tableFishPills">
                        <?php foreach ($statistikIkan as $idx => $stat): ?>
                            <?php
                                $sUri   = $stat['ikan']['value'] ?? '';
                                $sName  = $stat['namaIkan']['value'] ?? '';
                                $sCount = (int) ($stat['totalResep']['value'] ?? 0);
                            ?>
                            <button type="button"
                                    class="table-pill <?= $idx === 0 ? 'active' : '' ?> <?= $idx >= 10 ? 'extra-pill' : '' ?>"
                                    data-uri="<?= htmlspecialchars($sUri) ?>"
                                    data-curie="<?= htmlspecialchars(toCurie($sUri)) ?>"
                                    data-name="<?= htmlspecialchars($sName) ?>"
                                    data-count="<?= $sCount ?>">
                                <?= htmlspecialchars($sName) ?>
                            </button>
                        <?php endforeach; ?>
                    </div>

                    <?php if ($totalJenisIkan > 10): ?>
                        <button type="button" class="preset-chip" id="toggleAllFishBtn" data-total="<?= $totalJenisIkan ?>" style="margin-bottom:0.5rem;">
                            Lihat Semua <?= $totalJenisIkan ?> Ikan
                        </button>
                    <?php endif; ?>

                    <div class="table-big-stat">
                        <span class="table-big-num" id="tableBigNum"><?= number_format($topIkanCount, 0, ',', '.') ?></span>
                        <span class="table-big-unit">resep terhubung</span>
                        <div class="table-big-meta" id="tableBigMeta"><?= htmlspecialchars(toCurie($topIkanUri)) ?> • COUNT(?resep) via GROUP BY</div>
                    </div>

                    <button type="button" class="btn-pill orange" id="tableFilterCta" data-ikan-uri="<?= htmlspecialchars($topIkanUri) ?>">
                        Lihat <?= number_format($topIkanCount, 0, ',', '.') ?> Resep <?= htmlspecialchars($topIkanNama) ?> →
                    </button>
                </div>

                <!-- Right: Circular Green Dining Table Visual -->
                <div class="table-visual-wrap reveal" style="--delay:120ms;">
                    <div class="table-nav-label">
                        <button type="button" class="table-nav-btn" id="tablePrevBtn" aria-label="Kategori sebelumnya">&#8249;</button>
                        <span id="tableNavTitle"><?= htmlspecialchars($topIkanNama) ?></span>
                        <button type="button" class="table-nav-btn" id="tableNextBtn" aria-label="Kategori berikutnya">&#8250;</button>
                    </div>

                    <div class="green-dining-table" id="greenDiningTable">
                        <span class="dish-circle orbit-plate p1">
                            <img id="orbitImg1" src="assets/images/dish-tongkol.jpg" alt="Sajian ikan utama">
                        </span>
                        <span class="dish-circle orbit-plate p2">
                            <img id="orbitImg2" src="assets/images/dish-gurame.jpg" alt="Sajian ikan pendamping">
                        </span>
                        <span class="dish-circle orbit-plate p3">
                            <img id="orbitImg3" src="assets/images/dish-tuna.jpg" alt="Sajian ikan ketiga">
                        </span>

                        <div class="table-center-readout">
                            <small id="tableCenterFish"><?= htmlspecialchars($topIkanNama) ?></small>
                            <strong id="tableCenterCount"><?= number_format($topIkanCount, 0, ',', '.') ?></strong>
                        </div>
                    </div>
                </div>
            </div>

            <details class="sparql-drawer" style="margin-top:2.5rem;">
                <summary>
                    <span>Lihat Query 1 SPARQL — Statistik Resep per Jenis Ikan (COUNT + GROUP BY)</span>
                    <span><?= (int) $resStatistik['elapsed_ms'] ?> ms • <?= $totalJenisIkan ?> kategori</span>
                </summary>
                <pre><?= htmlspecialchars(trim($queryStatistik)) ?></pre>
            </details>
        </div>
    </section>

    <!-- ===================================================================
         8. SECTION 04 — HANGING RECEIPT OWL INFERENCE & SPARQL PLAYGROUND
         =================================================================== -->
    <section class="bocado-card pass-card" id="inferensi">
        <div class="inner">
            <div class="pass-header reveal">
                <div>
                    <h2 class="pass-heading">
                        Langsung dari <span class="em-orange">inferensi.</span>
                    </h2>
                    <p class="catalog-sub" style="margin-top:0.35rem;">
                        Uji relasi inverse property <code>ikan:digunakanDalamResep</code> (<code>owl:inverseOf ikan:menggunakanIkan</code>) dari <code>ikan:JenisIkan</code> menuju <code>ikan:Resep</code>.
                    </p>
                </div>

                <div class="pass-controls">
                    <select id="inferencePropSelect" class="field-control" aria-label="Pilih Inverse Property OWL">
                        <option value="digunakanDalamResep">ikan:digunakanDalamResep (JenisIkan → Resep)</option>
                        <option value="bahanDariResep">ikan:bahanDariResep (Bahan → Resep)</option>
                        <option value="langkahDariResep">ikan:langkahDariResep (LangkahMemasak → Resep)</option>
                    </select>
                    <select id="inferenceIkanSelect" class="field-control" aria-label="Filter Jenis Ikan Uji Inferensi">
                        <option value="">Semua Jenis Ikan (8 Struk)</option>
                        <?php foreach (array_slice($statistikIkan, 0, 20) as $stat): ?>
                            <option value="<?= htmlspecialchars($stat['ikan']['value'] ?? '') ?>">
                                Uji: <?= htmlspecialchars($stat['namaIkan']['value'] ?? '') ?>
                            </option>
                        <?php endforeach; ?>
                    </select>
                    <button type="button" class="btn-pill" id="runInferenceBtn">Uji Inferensi ↻</button>
                </div>
            </div>

            <!-- Kitchen Pass Bar + 4-Col Hanging Receipt Cards -->
            <div class="pass-rail">
                <div class="receipt-row" id="receiptRow">
                    <?php if (!$resInferensi['ok'] || count($hasilInferensi) === 0): ?>
                        <div style="grid-column:1/-1; padding:2rem; background:#FFFDF8; border-radius:12px;">
                            <?= htmlspecialchars((string) ($resInferensi['error'] ?: 'Hasil inferensi kosong. Pastikan OWL Reasoner aktif pada dataset Fuseki.')) ?>
                        </div>
                    <?php else: ?>
                        <?php foreach ($hasilInferensi as $idx => $inf): ?>
                            <?php
                                $infIkanUri  = $inf['ikan']['value'] ?? '';
                                $infJenis    = $inf['jenisIkan']['value'] ?? '';
                                $infResepUri = $inf['resep']['value'] ?? '';
                                $infJudul    = $inf['judul']['value'] ?? '';
                            ?>
                            <article class="hanging-receipt reveal" style="--delay: <?= $idx * 45 ?>ms;">
                                <div class="receipt-order">
                                    <span>TRIPLE #<?= str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT) ?></span>
                                    <span>OWL INVERSE</span>
                                </div>
                                <div class="receipt-subject"><?= htmlspecialchars($infJenis) ?></div>
                                <div class="receipt-predicate"><?= htmlspecialchars(toCurie($infIkanUri)) ?> → digunakanDalamResep</div>
                                <div class="receipt-stars">★★★★★</div>
                                <p class="receipt-quote">“<?= htmlspecialchars($infJudul) ?>”</p>
                                <div class="receipt-bottom">
                                    <span><?= htmlspecialchars(toCurie($infResepUri)) ?></span>
                                    <button type="button"
                                            class="receipt-link js-open-detail"
                                            data-resep-uri="<?= htmlspecialchars($infResepUri) ?>"
                                            data-judul="<?= htmlspecialchars($infJudul) ?>">
                                        Buka →
                                    </button>
                                </div>
                            </article>
                        <?php endforeach; ?>
                    <?php endif; ?>
                </div>
            </div>

            <details class="sparql-drawer">
                <summary>
                    <span>Lihat Query 5 SPARQL — Pengujian Inverse Property (ikan:digunakanDalamResep)</span>
                    <span id="inferenceElapsedBadge"><?= (int) $resInferensi['elapsed_ms'] ?> ms • <?= count($hasilInferensi) ?> triple</span>
                </summary>
                <pre id="inferenceSparqlCode"><?= htmlspecialchars(trim($queryInferensi)) ?></pre>
            </details>

            <!-- Live SPARQL Playground -->
            <div class="playground-box reveal" id="playground">
                <div class="playground-head">
                    <div>
                        <div class="section-num-label" style="margin-bottom:0.4rem;">
                            <strong>05</strong>
                            <span>Live SPARQL 1.1 Console</span>
                        </div>
                        <h3>SPARQL <span class="em-orange">Playground.</span></h3>
                    </div>
                    <span class="mono" style="font-size:0.74rem; color:var(--sage);">Tekan Ctrl + Enter untuk eksekusi live</span>
                </div>

                <div class="preset-bar">
                    <button type="button" class="preset-chip" data-preset="q1">Query 1: Statistik</button>
                    <button type="button" class="preset-chip" data-preset="q2">Query 2: Filter Gurame</button>
                    <button type="button" class="preset-chip" data-preset="q3">Query 3: Cari Kemangi</button>
                    <button type="button" class="preset-chip" data-preset="q4">Query 4: Langkah Tongkol</button>
                    <button type="button" class="preset-chip active" data-preset="q5">Query 5: Inferensi Inverse</button>
                    <button type="button" class="preset-chip" data-preset="owl">OWL ObjectProperty</button>
                </div>

                <form method="POST" action="#playground" id="playgroundForm">
                    <textarea name="custom_query" id="playgroundQuery" class="sparql-editor" spellcheck="false"><?= htmlspecialchars($playgroundQueryPost !== '' ? $playgroundQueryPost : $defaultPlaygroundQuery) ?></textarea>

                    <div class="playground-toolbar">
                        <div style="display:flex; gap:0.6rem; flex-wrap:wrap;">
                            <button type="submit" class="btn-pill orange">▶ Eksekusi Query</button>
                            <button type="button" class="preset-chip" id="toggleJsonBtn">Lihat JSON</button>
                        </div>
                        <span class="mono" id="playgroundMeta" style="font-size:0.76rem; color:var(--sage);">
                            Siap terhubung ke <?= htmlspecialchars(FUSEKI_ENDPOINT) ?>
                        </span>
                    </div>
                </form>

                <div class="playground-result" id="playgroundOutput">
                    <?php if ($playgroundResultPost !== null && $playgroundResultPost['ok']): ?>
                        <div class="table-scroll">
                            <table class="sparql-table">
                                <thead>
                                    <tr>
                                        <?php foreach ($playgroundResultPost['vars'] as $v): ?>
                                            <th>?<?= htmlspecialchars($v) ?></th>
                                        <?php endforeach; ?>
                                    </tr>
                                </thead>
                                <tbody>
                                    <?php foreach ($playgroundResultPost['bindings'] as $row): ?>
                                        <tr>
                                            <?php foreach ($playgroundResultPost['vars'] as $v): ?>
                                                <td><?= htmlspecialchars(toCurie($row[$v]['value'] ?? '—')) ?></td>
                                            <?php endforeach; ?>
                                        </tr>
                                    <?php endforeach; ?>
                                </tbody>
                            </table>
                        </div>
                    <?php else: ?>
                        <div style="padding:1.2rem; font-family:var(--font-mono); font-size:0.8rem; color:var(--sage); opacity:0.85;">
                            Pilih salah satu preset atau tulis query SPARQL bebas, lalu klik <strong>Eksekusi Query</strong>.
                        </div>
                    <?php endif; ?>
                </div>
            </div>
        </div>
    </section>

    <!-- ===================================================================
         9. FOOTER CTA — BURNT ORANGE (#E84E1B) + 4 CORNER PLATES
         =================================================================== -->
    <footer class="bocado-card footer-cta-card">
        <span class="dish-circle corner-plate tl" aria-hidden="true">
            <img src="assets/images/dish-tuna.jpg" alt="">
        </span>
        <span class="dish-circle corner-plate tr" aria-hidden="true">
            <img src="assets/images/dish-tongkol.jpg" alt="">
        </span>
        <span class="dish-circle corner-plate bl" aria-hidden="true">
            <img src="assets/images/dish-gurame.jpg" alt="">
        </span>
        <span class="dish-circle corner-plate br" aria-hidden="true">
            <img src="assets/images/dish-tuna.jpg" alt="">
        </span>

        <div class="footer-center-content reveal">
            <div class="footer-kicker"><?= number_format($totalResepAll, 0, ',', '.') ?> resep ikan • <?= $totalJenisIkan ?> jenis ikan berbasis RDF / OWL</div>
            <h2 class="footer-big-title">Lapar <em>sekarang?</em></h2>
            <div style="display:flex; justify-content:center; gap:0.75rem; flex-wrap:wrap;">
                <a href="#katalog" class="btn-pill">Jelajahi Katalog</a>
                <?php if (in_array($_SERVER['HTTP_HOST'] ?? '', ['localhost', '127.0.0.1'], true) || str_starts_with((string) ($_SERVER['HTTP_HOST'] ?? ''), 'localhost:')): ?>
                    <a href="http://localhost:3030" target="_blank" rel="noopener" class="btn-pill outline" style="border-color:var(--cream); color:var(--cream);">Buka Fuseki UI ↗</a>
                <?php else: ?>
                    <a href="#playground" class="btn-pill outline" style="border-color:var(--cream); color:var(--cream);">Buka SPARQL Playground ↑</a>
                <?php endif; ?>
            </div>
            <p class="footer-note">
                Ontologi: &lt;https://example.org/resep-ikan#&gt; • Endpoint: <?= htmlspecialchars(FUSEKI_ENDPOINT) ?>
            </p>
        </div>
    </footer>

</div>

<!-- ===================================================================
     MODAL DETAIL BAHAN & LANGKAH MEMASAK (QUERY 4)
     =================================================================== -->
<div class="modal-backdrop" id="detailModal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
    <div class="modal-sheet">
        <div class="modal-header">
            <div class="modal-header-left">
                <div class="modal-thumb" id="modalThumbWrap" style="display:none;">
                    <img id="modalThumbImg" src="" alt="Foto resep">
                </div>
                <div>
                    <div class="modal-badges" id="modalBadges"></div>
                    <h2 class="modal-title" id="modalTitle">Detail Resep</h2>
                </div>
            </div>
            <button type="button" class="modal-close" id="modalCloseBtn" aria-label="Tutup modal">&times;</button>
        </div>
        <div class="modal-body" id="modalContent">
            <div style="text-align:center; padding:3rem;">Memuat detail resep...</div>
        </div>
    </div>
</div>

<script src="assets/app.js"></script>
</body>
</html>
