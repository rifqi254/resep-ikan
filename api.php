<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
require_once __DIR__ . '/sparql.php';

$action = $_REQUEST['action'] ?? '';

switch ($action) {
    case 'detail':
        $resepUri = sanitizeSparqlUri((string) ($_GET['resep'] ?? ''));
        $judul    = trim((string) ($_GET['judul'] ?? ''));

        if ($resepUri === '' && $judul === '') {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => 'Parameter resep atau judul wajib diisi.']);
            exit;
        }

        $qBahan   = buildQueryDetailBahan($resepUri, $judul);
        $qLangkah = buildQueryDetailLangkah($resepUri, $judul);

        $resBahan   = runSparqlQuery($qBahan);
        $resLangkah = runSparqlQuery($qLangkah);
        $meta       = [
            'idResep'  => null,
            'judul'    => $judul,
            'suka'     => null,
            'urlPath'  => null,
            'namaIkan' => null,
            'ikanUri'  => null,
        ];

        if ($resepUri !== '') {
            $resMeta = runSparqlQuery(buildQueryDetailMeta($resepUri));
            if ($resMeta['ok'] && !empty($resMeta['bindings'])) {
                $row              = $resMeta['bindings'][0];
                $meta['idResep']  = $row['idResep']['value'] ?? null;
                $meta['judul']    = $row['judul']['value'] ?? $judul;
                $meta['suka']     = isset($row['suka']['value']) ? (int) $row['suka']['value'] : null;
                $meta['urlPath']  = $row['urlPath']['value'] ?? null;
                $meta['namaIkan'] = trim((string) ($row['namaIkan']['value'] ?? '')) ?: null;
                $meta['ikanUri']  = $row['ikanUri']['value'] ?? null;
            }
        }

        $bahanList = [];
        foreach ($resBahan['bindings'] as $b) {
            $bahanList[] = [
                'urutan'   => isset($b['urutan']['value']) ? (int) $b['urutan']['value'] : null,
                'teks'     => $b['teksBahan']['value'] ?? '',
                'kelompok' => $b['kelompok']['value'] ?? '',
            ];
        }

        $langkahList = [];
        foreach ($resLangkah['bindings'] as $l) {
            $langkahList[] = [
                'urutan'    => isset($l['urutan']['value']) ? (int) $l['urutan']['value'] : null,
                'instruksi' => $l['instruksi']['value'] ?? '',
            ];
        }

        echo json_encode([
            'ok'            => $resBahan['ok'] && $resLangkah['ok'],
            'error'         => $resBahan['error'] ?? $resLangkah['error'] ?? null,
            'resep_uri'     => $resepUri,
            'resep_curie'   => $resepUri !== '' ? toCurie($resepUri) : '',
            'meta'          => $meta,
            'bahan'         => $bahanList,
            'langkah'       => $langkahList,
            'elapsed_ms'    => $resBahan['elapsed_ms'] + $resLangkah['elapsed_ms'],
            'query_bahan'   => $qBahan,
            'query_langkah' => $qLangkah,
        ], JSON_UNESCAPED_UNICODE);
        break;

    case 'catalog':
        $ikanUri = sanitizeSparqlUri((string) ($_GET['jenis_ikan'] ?? ''));
        $bahan   = trim((string) ($_GET['bahan'] ?? ''));

        if ($bahan !== '') {
            $query = buildQueryCariBahan($bahan, $ikanUri, 60);
            $mode  = 'bahan';
            $cap   = 24;
        } elseif ($ikanUri !== '') {
            $query = buildQueryKatalog($ikanUri, 60);
            $mode  = 'jenis_ikan';
            $cap   = 24;
        } else {
            $query = buildQueryKatalog('', 30);
            $mode  = 'populer';
            $cap   = 12;
        }

        $res      = runSparqlQuery($query);
        $bindings = $res['ok'] ? deduplicateBindingsByTitle($res['bindings'], $cap) : [];
        $items    = [];
        foreach ($bindings as $row) {
            $uri      = $row['resep']['value'] ?? '';
            $namaIkan = trim((string) ($row['namaIkan']['value'] ?? ''));
            $items[]  = [
                'uri'       => $uri,
                'curie'     => $uri !== '' ? toCurie($uri) : '',
                'idResep'   => $row['idResep']['value'] ?? '',
                'judul'     => $row['judul']['value'] ?? '',
                'suka'      => isset($row['suka']['value']) ? (int) $row['suka']['value'] : 0,
                'urlPath'   => $row['urlPath']['value'] ?? '',
                'ikanUri'   => $row['ikanUri']['value'] ?? '',
                'namaIkan'  => $namaIkan !== '' ? $namaIkan : 'Umum',
                'namaBahan' => $row['namaBahan']['value'] ?? null,
            ];
        }

        echo json_encode([
            'ok'         => $res['ok'],
            'error'      => $res['error'],
            'mode'       => $mode,
            'elapsed_ms' => $res['elapsed_ms'],
            'count'      => count($items),
            'items'      => $items,
            'query'      => $query,
        ], JSON_UNESCAPED_UNICODE);
        break;

    case 'inferensi':
        $ikanUri = sanitizeSparqlUri((string) ($_GET['jenis_ikan'] ?? ''));
        $limit   = (int) ($_GET['limit'] ?? 8);
        $propRaw = (string) ($_GET['prop'] ?? 'digunakanDalamResep');
        $allowed = ['digunakanDalamResep', 'bahanDariResep', 'langkahDariResep'];
        $prop    = in_array($propRaw, $allowed, true) ? $propRaw : 'digunakanDalamResep';

        $query = buildQueryInferensi($ikanUri, $limit, $prop);
        $res   = runSparqlQuery($query);

        $items = [];
        foreach ($res['bindings'] as $row) {
            if ($prop === 'digunakanDalamResep') {
                $subjUri   = $row['ikan']['value'] ?? '';
                $subjLabel = $row['jenisIkan']['value'] ?? '';
            } else {
                $subjUri   = $row['subject']['value'] ?? '';
                $subjLabel = $row['subjectLabel']['value'] ?? '';
                if (mb_strlen($subjLabel, 'UTF-8') > 68) {
                    $subjLabel = mb_substr($subjLabel, 0, 68, 'UTF-8') . '…';
                }
            }
            $resepRes = $row['resep']['value'] ?? '';
            $items[]  = [
                'subject_uri'   => $subjUri,
                'subject_curie' => $subjUri !== '' ? toCurie($subjUri) : '',
                'subject_label' => $subjLabel,
                'predicate'     => "ikan:{$prop}",
                'resep_uri'     => $resepRes,
                'resep_curie'   => $resepRes !== '' ? toCurie($resepRes) : '',
                'judul'         => $row['judul']['value'] ?? '',
            ];
        }

        echo json_encode([
            'ok'         => $res['ok'],
            'error'      => $res['error'],
            'prop'       => $prop,
            'elapsed_ms' => $res['elapsed_ms'],
            'count'      => count($items),
            'items'      => $items,
            'query'      => $query,
        ], JSON_UNESCAPED_UNICODE);
        break;

    case 'playground':
        $query = trim((string) ($_POST['query'] ?? ''));
        if ($query === '') {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => 'Query SPARQL tidak boleh kosong.']);
            exit;
        }

        $res = runSparqlQuery($query);
        echo json_encode([
            'ok'         => $res['ok'],
            'error'      => $res['error'],
            'vars'       => $res['vars'],
            'bindings'   => $res['bindings'],
            'count'      => count($res['bindings']),
            'elapsed_ms' => $res['elapsed_ms'],
        ], JSON_UNESCAPED_UNICODE);
        break;

    default:
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Action API tidak dikenali.']);
        break;
}
