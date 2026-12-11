<?php
declare(strict_types=1);

/**
 * Resolver & Cache Foto Asli Resep dari ikan:urlPath (dataset-ikan.ttl)
 * Mengambil Open Graph image (og:image) dari halaman resep sumber di cookpad.com
 * dan menyimpannya ke cache lokal per-resep agar loading selanjutnya instan (<2 ms).
 */

$idRaw   = (string) ($_GET['id'] ?? '');
$pathRaw = (string) ($_GET['path'] ?? '');
$fbRaw   = (string) ($_GET['fb'] ?? 'tuna');

$fallbackMap = [
    'gurame'  => 'assets/images/dish-gurame.jpg',
    'tongkol' => 'assets/images/dish-tongkol.jpg',
    'tuna'    => 'assets/images/dish-tuna.jpg',
];
$fallbackUrl = $fallbackMap[$fbRaw] ?? $fallbackMap['tuna'];

function redirectToImage(string $url, int $maxAge = 604800): void
{
    header('Cache-Control: public, max-age=' . $maxAge);
    header('Location: ' . $url, true, 302);
    exit;
}

// Validasi ketat path hanya boleh /id/resep/... (mencegah SSRF)
$pathRaw = trim($pathRaw);
if ($pathRaw === '' || !str_starts_with($pathRaw, '/id/resep/') || str_contains($pathRaw, '..') || preg_match('/[\r\n\s]/', $pathRaw)) {
    redirectToImage($fallbackUrl, 3600);
}

$safeId = preg_replace('/[^0-9A-Za-z_-]/', '', $idRaw);
if ($safeId === '') {
    $safeId = substr(md5($pathRaw), 0, 12);
}

$cacheDir  = __DIR__ . '/assets/cache';
$cacheFile = $cacheDir . '/photo_' . $safeId . '.txt';

if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0775, true);
}

// 1. Cek cache lokal (berlaku 14 hari)
if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 1209600) {
    $cached = trim((string) @file_get_contents($cacheFile));
    if (str_starts_with($cached, 'https://img-global.cpcdn.com/')) {
        redirectToImage($cached);
    }
    redirectToImage($fallbackUrl, 3600);
}

// 2. Ambil og:image dari halaman resep sesuai ikan:urlPath
$targetUrl = 'https://cookpad.com' . $pathRaw;

$ch = curl_init();
curl_setopt($ch, CURLOPT_URL, $targetUrl);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
curl_setopt($ch, CURLOPT_MAXREDIRS, 3);
curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 4);
curl_setopt($ch, CURLOPT_TIMEOUT, 9);
curl_setopt($ch, CURLOPT_ENCODING, '');
if (is_file('C:/laragon/etc/ssl/cacert.pem')) {
    curl_setopt($ch, CURLOPT_CAINFO, 'C:/laragon/etc/ssl/cacert.pem');
}
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    'Accept: text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
    'Accept-Language: id-ID,id;q=0.9,en;q=0.8',
    'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
]);

$html     = curl_exec($ch);
$httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$photoUrl = '';
if ($httpCode === 200 && is_string($html) && $html !== '') {
    if (preg_match('/<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']/i', $html, $m)) {
        $photoUrl = html_entity_decode($m[1], ENT_QUOTES, 'UTF-8');
    } elseif (preg_match('/<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']/i', $html, $m)) {
        $photoUrl = html_entity_decode($m[1], ENT_QUOTES, 'UTF-8');
    }
}

// Pastikan hanya URL foto resep cpcdn.com (bukan logo default cookpad)
if (str_starts_with($photoUrl, 'https://img-global.cpcdn.com/recipes/')) {
    // Gunakan ukuran 680x680cq70 agar persegi tajam untuk bingkai piring bulat
    $squareUrl = preg_replace('#/\d+x\d+cq\d+/#', '/680x680cq70/', $photoUrl);
    if (!is_string($squareUrl) || $squareUrl === '') {
        $squareUrl = $photoUrl;
    }
    @file_put_contents($cacheFile, $squareUrl, LOCK_EX);
    redirectToImage($squareUrl);
}

// Hanya simpan marker FALLBACK jika server benar-benar menjawab (200 tanpa foto / 404), bukan saat SSL/network error
if ($httpCode === 200 || $httpCode === 404 || $httpCode === 410) {
    @file_put_contents($cacheFile, 'FALLBACK', LOCK_EX);
}
redirectToImage($fallbackUrl, 3600);
