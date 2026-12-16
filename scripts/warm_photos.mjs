/**
 * Pre-warms real Cookpad og:image URLs for recipes in docs/data/index.json
 * Writes per-recipe cache files to assets/cache/photo_<id>.txt
 * and updates docs/data/index.json with every resolved image URL.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir   = path.resolve(__dirname, '..');
const indexFile = path.join(rootDir, 'docs', 'data', 'index.json');
const cacheDir  = path.join(rootDir, 'assets', 'cache');

fs.mkdirSync(cacheDir, { recursive: true });

const kb = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
const allRecipes = kb.resep || [];
const allJenis   = kb.jenis || [];

// Build prioritized queue:
// 1. Top 60 overall
// 2. Top 15 per every single one of 39 fish categories
// 3. Top 15 per every quick ingredient chip
// 4. All remaining recipes (if --all passed, else stop at prioritized set ~500)
const warmAll = process.argv.includes('--all');
const orderedIds = new Set();
const byId = new Map(allRecipes.map((r) => [String(r.id), r]));

for (const r of allRecipes.slice(0, 60)) orderedIds.add(String(r.id));

for (const j of allJenis) {
  let n = 0;
  for (const r of allRecipes) {
    if (r.i.includes(j.curie)) {
      orderedIds.add(String(r.id));
      if (++n >= 15) break;
    }
  }
}

for (const kw of ['kemangi', 'kunyit', 'serai', 'santan', 'jahe', 'daun jeruk', 'asam jawa']) {
  let n = 0;
  for (const r of allRecipes) {
    if (r.b.some((txt) => txt.toLowerCase().includes(kw))) {
      orderedIds.add(String(r.id));
      if (++n >= 15) break;
    }
  }
}

if (warmAll) {
  for (const r of allRecipes) orderedIds.add(String(r.id));
}

// Filter out already cached (valid cpcdn URL OR confirmed 404/no-img FALLBACK)
const queue = [];
for (const id of orderedIds) {
  const r = byId.get(id);
  if (!r || !r.p || !r.p.startsWith('/id/resep/')) continue;
  const cf = path.join(cacheDir, `photo_${id.replace(/[^0-9A-Za-z_-]/g, '')}.txt`);
  if (fs.existsSync(cf)) {
    const val = fs.readFileSync(cf, 'utf8').trim();
    if (val.startsWith('https://img-global.cpcdn.com/recipes/')) {
      r.img = val;
      continue;
    }
    if (val === 'FALLBACK') {
      continue;
    }
  }
  queue.push({ r, cf });
}

console.log(`Prioritized total: ${orderedIds.size} | Already cached: ${orderedIds.size - queue.length} | To fetch: ${queue.length}`);

let ok = 0;
let noImg = 0;
let rateLimited = 0;
let errors = 0;

async function fetchOne({ r, cf }) {
  const url = `https://cookpad.com${r.p}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
      }
    });
    if (resp.status === 429 || resp.status === 403) {
      rateLimited++;
      return 'rate';
    }
    if (!resp.ok) {
      if (resp.status === 404 || resp.status === 410) {
        fs.writeFileSync(cf, 'FALLBACK');
        noImg++;
      } else {
        errors++;
      }
      return 'miss';
    }
    const html = await resp.text();
    const m = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
           || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    const raw = m ? m[1].replace(/&amp;/g, '&') : '';
    if (raw.startsWith('https://img-global.cpcdn.com/recipes/')) {
      const sq = raw.replace(/\/\d+x\d+cq\d+\//, '/680x680cq70/');
      fs.writeFileSync(cf, sq);
      r.img = sq;
      ok++;
      return 'ok';
    }
    fs.writeFileSync(cf, 'FALLBACK');
    noImg++;
    return 'noimg';
  } catch {
    errors++;
    return 'err';
  } finally {
    clearTimeout(timer);
  }
}

const CONCURRENCY = 14;
for (let i = 0; i < queue.length; i += CONCURRENCY) {
  const batch = queue.slice(i, i + CONCURRENCY);
  const outcomes = await Promise.all(batch.map(fetchOne));
  const batchNum = Math.floor(i / CONCURRENCY) + 1;
  const totalBatches = Math.ceil(queue.length / CONCURRENCY);
  if (batchNum % 10 === 0 || batchNum === totalBatches) {
    console.log(`Batch ${batchNum}/${totalBatches} -> ok=${ok}, noImg/404=${noImg}, rate429=${rateLimited}, err=${errors}`);
  }
  if (outcomes.filter((x) => x === 'rate').length >= 4) {
    console.log('Rate limit detected, pausing 4s...');
    await new Promise((res) => setTimeout(res, 4000));
    if (rateLimited >= 25) {
      console.log('Stopping early to respect Cookpad rate limits.');
      break;
    }
  } else {
    await new Promise((res) => setTimeout(res, 120));
  }
}

// Sync ALL valid cached photos into kb.resep
let totalWithPhoto = 0;
for (const r of allRecipes) {
  const cf = path.join(cacheDir, `photo_${String(r.id).replace(/[^0-9A-Za-z_-]/g, '')}.txt`);
  if (fs.existsSync(cf)) {
    const val = fs.readFileSync(cf, 'utf8').trim();
    if (val.startsWith('https://img-global.cpcdn.com/recipes/')) {
      r.img = val;
    }
  }
  if (r.img && r.img.startsWith('https://img-global.cpcdn.com/recipes/')) {
    totalWithPhoto++;
  }
}

kb.meta.total_photos = totalWithPhoto;
kb.meta.generated_at = new Date().toISOString();
fs.writeFileSync(indexFile, JSON.stringify(kb));
console.log(`DONE! Total recipes with real unique Cookpad photo in docs/data/index.json: ${totalWithPhoto} / ${allRecipes.length}`);
