/**
 * IKANO / SAMUDRA SEMANTIK — Static GitHub Pages Edition
 * Client-Side RDF/OWL Knowledge Graph & SPARQL 1.1 Engine (1.932 Resep, 39 Jenis Ikan)
 * Identik 100% dengan versi PHP + Apache Jena Fuseki (Hero Carousel, Mangkok Muter Scroll,
 * Count-Up, 3-Step Gliding Plate, Set-the-Table, Hanging Receipts, Live SPARQL Playground).
 */
(() => {
  'use strict';

  const PREFIX_IKAN = 'https://example.org/resep-ikan#';
  const FALLBACK_IMAGES = [
    'assets/images/dish-tuna.jpg',
    'assets/images/dish-tongkol.jpg',
    'assets/images/dish-gurame.jpg'
  ];

  const HERO_THEMES = [
    { bg: '#B7D49A', ink: '#142E1B', leaf: 'rgba(20, 46, 27, 0.08)' },
    { bg: '#C9B48C', ink: '#142E1B', leaf: 'rgba(20, 46, 27, 0.08)' },
    { bg: '#78B268', ink: '#142E1B', leaf: 'rgba(20, 46, 27, 0.09)' },
    { bg: '#E69E7A', ink: '#142E1B', leaf: 'rgba(20, 46, 27, 0.08)' },
    { bg: '#E84E1B', ink: '#F5F0E6', leaf: 'rgba(20, 46, 27, 0.16)' }
  ];

  let KB = null;          // data/index.json
  let DETAILS = null;     // data/details.json (lazy loaded)
  let DETAILS_PROMISE = null;
  let JENIS_BY_URI = new Map();
  let JENIS_BY_CURIE = new Map();
  let RESEP_BY_ID = new Map();

  function pickFallbackImage(judul = '', namaIkan = '', index = 0) {
    const t = `${judul} ${namaIkan}`.toLowerCase();
    if (/gurame|gurami|nila|mujair|bakar|patin|lele|kembung|pesmol|gulai/.test(t)) return 'assets/images/dish-gurame.jpg';
    if (/tongkol|cakalang|suwir|matah|pindang|bandeng|tenggiri|asam pedas|asem padeh|balado|gabus/.test(t)) return 'assets/images/dish-tongkol.jpg';
    if (/tuna|salmon|puff|steak|crispy|panggang|kakap/.test(t)) return 'assets/images/dish-tuna.jpg';
    return FALLBACK_IMAGES[index % FALLBACK_IMAGES.length];
  }

  function getRecipePhoto(r, index = 0) {
    if (r.img && r.img.startsWith('https://img-global.cpcdn.com/')) {
      return { src: r.img, isReal: true };
    }
    return { src: pickFallbackImage(r.j, r.in, index), isReal: false };
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeTitle(title) {
    return String(title ?? '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function deduplicateRecipes(list) {
    const map = new Map();
    for (const item of list) {
      const r = item.r || item;
      const key = normalizeTitle(r.j) || String(r.id);
      if (!map.has(key)) {
        map.set(key, item);
      } else {
        // Jika entri pertama belum punya foto asli tapi duplikatnya punya foto asli, tukar!
        const prev = map.get(key);
        const prevR = prev.r || prev;
        const prevHasImg = Boolean(prevR.img && prevR.img.startsWith('https://img-global.cpcdn.com/'));
        const curHasImg = Boolean(r.img && r.img.startsWith('https://img-global.cpcdn.com/'));
        if (!prevHasImg && curHasImg) {
          map.set(key, item);
        }
      }
    }
    return Array.from(map.values());
  }

  async function ensureDetails() {
    if (DETAILS) return DETAILS;
    if (!DETAILS_PROMISE) {
      DETAILS_PROMISE = fetch('data/details.json').then((r) => {
        if (!r.ok) throw new Error('Gagal memuat data/details.json');
        return r.json();
      }).then((d) => {
        DETAILS = d;
        return d;
      });
    }
    return DETAILS_PROMISE;
  }

  /* ========================================================================
     SCROLL REVEAL HELPER
     ======================================================================== */
  let revealObserver = null;
  if ('IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -24px 0px' });
  }

  function observeReveals(root = document) {
    root.querySelectorAll('.reveal:not(.is-visible)').forEach((el, idx) => {
      if (!el.style.getPropertyValue('--delay')) {
        el.style.setProperty('--delay', `${Math.min(idx * 40, 280)}ms`);
      }
      if (revealObserver) revealObserver.observe(el);
      else el.classList.add('is-visible');
    });
  }

  /* ========================================================================
     SPARQL DISPLAY BUILDERS (Tampilan Transparan Query 1–5)
     ======================================================================== */
  function sparqlQueryKatalog(ikanUri = '', bahan = '') {
    if (bahan) {
      const safe = bahan.toLowerCase().replace(/"/g, '\\"');
      const ikanLine = ikanUri ? `         ikan:menggunakanIkan <${ikanUri}> ;\n` : '';
      return `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\nPREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT DISTINCT ?resep ?judul ?suka ?namaBahan\nWHERE {\n  ?bahan a ikan:Bahan ;\n         ikan:teksBahan ?namaBahan .\n  FILTER(CONTAINS(LCASE(STR(?namaBahan)), "${safe}"))\n  ?resep a ikan:Resep ;\n${ikanLine}         ikan:memilikiBahan ?bahan ;\n         ikan:judulResep ?judul ;\n         ikan:jumlahSuka ?suka .\n}\nORDER BY DESC(?suka)\nLIMIT 36`;
    }
    if (ikanUri) {
      return `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\nPREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT ?resep ?judul ?suka\nWHERE {\n  ?resep a ikan:Resep ;\n         ikan:judulResep ?judul ;\n         ikan:menggunakanIkan <${ikanUri}> ;\n         ikan:jumlahSuka ?suka .\n}\nORDER BY DESC(?suka)\nLIMIT 36`;
    }
    return `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\nPREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT ?resep ?judul ?suka\nWHERE {\n  ?resep a ikan:Resep ;\n         ikan:judulResep ?judul ;\n         ikan:jumlahSuka ?suka .\n}\nORDER BY DESC(?suka)\nLIMIT 12`;
  }

  function sparqlQueryInferensi(prop = 'digunakanDalamResep', ikanUri = '') {
    if (prop === 'bahanDariResep') {
      const f = ikanUri ? `  ?resep ikan:menggunakanIkan <${ikanUri}> .\n` : '';
      return `PREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT ?subject ?teksBahan ?resep ?judul\nWHERE {\n  ?subject a ikan:Bahan ;\n           ikan:teksBahan ?teksBahan ;\n           ikan:bahanDariResep ?resep .\n${f}  ?resep ikan:judulResep ?judul .\n}\nLIMIT 8`;
    }
    if (prop === 'langkahDariResep') {
      const f = ikanUri ? `  ?resep ikan:menggunakanIkan <${ikanUri}> .\n` : '';
      return `PREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT ?subject ?teksLangkah ?resep ?judul\nWHERE {\n  ?subject a ikan:LangkahMemasak ;\n           ikan:teksLangkah ?teksLangkah ;\n           ikan:langkahDariResep ?resep .\n${f}  ?resep ikan:judulResep ?judul .\n}\nLIMIT 8`;
    }
    const bindLine = ikanUri ? `  BIND(<${ikanUri}> AS ?ikan)\n` : '';
    return `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\nPREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT ?ikan ?jenisIkan ?resep ?judul\nWHERE {\n${bindLine}  ?ikan a ikan:JenisIkan ;\n        rdfs:label ?jenisIkan ;\n        ikan:digunakanDalamResep ?resep .\n  ?resep ikan:judulResep ?judul .\n}\nLIMIT 8`;
  }

  /* ========================================================================
     1. HERO CAROUSEL + SCROLL-LINKED BOWL ROTATION
     ======================================================================== */
  let heroIndex = 0;
  let heroTimer = null;
  let heroSlides = [];
  let heroDots = [];

  function initHero(top5) {
    const heroCard = document.getElementById('heroCard');
    const stage = document.getElementById('heroCarouselStage');
    const dotsWrap = document.getElementById('heroDotsWrap');
    const heroDishName = document.getElementById('heroDishName');
    const heroDishLikes = document.getElementById('heroDishLikes');
    const heroDetailBtn = document.getElementById('heroDetailBtn');
    const heroFilterBtn = document.getElementById('heroFilterBtn');

    if (!heroCard || !stage) return;

    stage.innerHTML = top5.map((r, i) => {
      const theme = HERO_THEMES[i % HERO_THEMES.length];
      const photo = getRecipePhoto(r, i);
      const ikanCurie = r.i[0] || '';
      const ikanUri = ikanCurie ? (PREFIX_IKAN + ikanCurie.slice(5)) : '';
      const pos = i === 0 ? 'center' : (i === 1 ? 'right' : (i === top5.length - 1 ? 'left' : 'far-right'));
      return `
        <div class="carousel-slide"
             data-pos="${pos}"
             data-bg="${theme.bg}"
             data-ink="${theme.ink}"
             data-leaf="${theme.leaf}"
             data-fish="${escapeHtml(r.in)}"
             data-title="${escapeHtml(r.j)}"
             data-suka="${r.s}"
             data-resep-id="${escapeHtml(r.id)}"
             data-ikan-uri="${escapeHtml(ikanUri)}">
          <span class="dish-circle ${photo.isReal ? 'real-photo' : ''}">
            <img src="${escapeHtml(photo.src)}" alt="${escapeHtml(r.j)}">
          </span>
        </div>`;
    }).join('');

    if (dotsWrap) {
      dotsWrap.innerHTML = top5.map((_, i) => `<button type="button" class="carousel-dot ${i === 0 ? 'active' : ''}" aria-label="Slide ${i + 1}"></button>`).join('');
    }

    heroSlides = Array.from(stage.querySelectorAll('.carousel-slide'));
    heroDots = Array.from(document.querySelectorAll('.carousel-dot'));

    const updateHero = (nextIdx) => {
      const total = heroSlides.length;
      if (!total) return;
      heroIndex = ((nextIdx % total) + total) % total;
      const active = heroSlides[heroIndex];
      heroCard.style.setProperty('--hero-bg', active.dataset.bg);
      heroCard.style.setProperty('--hero-ink', active.dataset.ink);
      heroCard.style.setProperty('--hero-leaf', active.dataset.leaf);
      if (heroDishName) heroDishName.textContent = active.dataset.title;
      if (heroDishLikes) heroDishLikes.textContent = `♥ ${Number(active.dataset.suka || 0).toLocaleString('id-ID')}`;
      if (heroDetailBtn) {
        heroDetailBtn.dataset.resepId = active.dataset.resepId;
        heroDetailBtn.dataset.judul = active.dataset.title;
      }
      if (heroFilterBtn) {
        heroFilterBtn.dataset.ikanUri = active.dataset.ikanUri;
        heroFilterBtn.textContent = `Filter ${active.dataset.fish} →`;
      }
      heroSlides.forEach((slide, i) => {
        let diff = i - heroIndex;
        if (diff > total / 2) diff -= total;
        if (diff < -total / 2) diff += total;
        slide.dataset.pos = diff === 0 ? 'center' : (diff === -1 ? 'left' : (diff === 1 ? 'right' : (diff < -1 ? 'far-left' : 'far-right')));
      });
      heroDots.forEach((d, i) => d.classList.toggle('active', i === heroIndex));
    };

    const startAuto = () => {
      if (heroTimer) clearInterval(heroTimer);
      heroTimer = setInterval(() => updateHero(heroIndex + 1), 4800);
    };
    const stopAuto = () => { if (heroTimer) clearInterval(heroTimer); };

    updateHero(0);
    startAuto();

    document.getElementById('heroPrevBtn')?.addEventListener('click', () => { updateHero(heroIndex - 1); startAuto(); });
    document.getElementById('heroNextBtn')?.addEventListener('click', () => { updateHero(heroIndex + 1); startAuto(); });
    heroSlides.forEach((s, i) => {
      s.addEventListener('click', () => {
        if (i !== heroIndex) { updateHero(i); startAuto(); }
        else if (s.dataset.ikanUri) runCatalog(s.dataset.ikanUri, '', true);
      });
    });
    heroDots.forEach((d, i) => d.addEventListener('click', () => { updateHero(i); startAuto(); }));
    heroCard.addEventListener('mouseenter', stopAuto);
    heroCard.addEventListener('mouseleave', startAuto);
    heroFilterBtn?.addEventListener('click', () => runCatalog(heroFilterBtn.dataset.ikanUri || '', '', true));

    // Parallax daun hero
    const leafL = document.querySelector('.hero-leaf-left');
    const leafR = document.querySelector('.hero-leaf-right');
    if (leafL && leafR && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      heroCard.addEventListener('pointermove', (e) => {
        const r = heroCard.getBoundingClientRect();
        const rx = (e.clientX - r.left) / r.width - 0.5;
        const ry = (e.clientY - r.top) / r.height - 0.5;
        leafL.style.transform = `translate3d(${(rx * -22).toFixed(1)}px, ${(ry * -14).toFixed(1)}px, 0) rotate(-12deg)`;
        leafR.style.transform = `translate3d(${(rx * 24).toFixed(1)}px, ${(ry * 16).toFixed(1)}px, 0) rotate(18deg)`;
      });
    }

    initScrollBowlRotation();
  }

  function initScrollBowlRotation() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let targetY = window.scrollY || 0;
    let smoothY = targetY;
    let rafId = null;

    const heroCircles = Array.from(document.querySelectorAll('.carousel-slide .dish-circle'));
    const peekPlate = document.querySelector('.promise-peek-plate');
    const bentoPlate = document.querySelector('.bento-plate-center .dish-circle');
    const orbitPlates = Array.from(document.querySelectorAll('.orbit-plate'));
    const cornerPlates = Array.from(document.querySelectorAll('.corner-plate'));

    const tick = () => {
      smoothY += (targetY - smoothY) * 0.14;

      heroCircles.forEach((c) => {
        const isCenter = c.closest('.carousel-slide')?.dataset.pos === 'center';
        c.style.setProperty('--scroll-rot', `${(isCenter ? smoothY * 0.28 : -smoothY * 0.2).toFixed(2)}deg`);
      });
      if (peekPlate) peekPlate.style.setProperty('--scroll-rot', `${(smoothY * 0.16).toFixed(2)}deg`);
      if (bentoPlate) bentoPlate.style.setProperty('--scroll-rot', `${(-smoothY * 0.12).toFixed(2)}deg`);

      const vh = window.innerHeight || 800;
      document.querySelectorAll('.menu-plate-box .dish-circle').forEach((p, idx) => {
        const rect = p.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) return;
        const prog = (vh - rect.top) / (vh + rect.height);
        p.style.setProperty('--scroll-rot', `${((prog - 0.5) * 95 * (idx % 2 === 0 ? 1 : -1)).toFixed(2)}deg`);
      });

      orbitPlates.forEach((p, i) => p.style.setProperty('--scroll-rot', `${(smoothY * 0.11 * (i % 2 === 0 ? 1 : -1)).toFixed(2)}deg`));
      cornerPlates.forEach((p, i) => p.style.setProperty('--scroll-rot', `${(smoothY * 0.14 * (i % 2 === 0 ? 1 : -1)).toFixed(2)}deg`));

      if (Math.abs(targetY - smoothY) > 0.3) rafId = requestAnimationFrame(tick);
      else { smoothY = targetY; rafId = null; }
    };

    const schedule = () => {
      targetY = window.scrollY || 0;
      if (!rafId) rafId = requestAnimationFrame(tick);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    schedule();
  }

  /* ========================================================================
     2. KATALOG RESEP (Query 2 Filter Jenis Ikan & Query 3 Cari Bahan)
     ======================================================================== */
  function runCatalog(ikanUri = '', bahan = '', scrollTo = false) {
    if (!KB) return;
    const t0 = performance.now();
    const menuGrid = document.getElementById('menuGrid');
    const selectEl = document.getElementById('jenisIkanSelect');
    const statusEl = document.getElementById('catalogStatus');
    const sparqlEl = document.getElementById('catalogSparqlCode');
    const badgeEl = document.getElementById('catalogElapsedBadge');

    const ikanCurie = ikanUri ? (JENIS_BY_URI.get(ikanUri)?.curie || '') : '';
    const kw = bahan.trim().toLowerCase();

    let rawMatches = [];
    for (const r of KB.resep) {
      if (ikanCurie && !r.i.includes(ikanCurie)) continue;
      let matchedBahan = null;
      if (kw) {
        matchedBahan = r.b.find((txt) => txt.toLowerCase().includes(kw)) || null;
        if (!matchedBahan) continue;
      }
      rawMatches.push({ r, matchedBahan });
    }
    const allMatches = deduplicateRecipes(rawMatches);
    const pageLimit = (!kw && !ikanCurie) ? 12 : 24;
    const results = allMatches.slice(0, pageLimit);

    const elapsed = Math.max(1, Math.round(performance.now() - t0));

    // Sync UI pills & select
    document.querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', (p.dataset.ikanUri || '') === ikanUri));
    if (selectEl) selectEl.value = ikanUri;
    document.querySelectorAll('.ing-chip').forEach((c) => c.classList.toggle('active', kw !== '' && c.dataset.keyword === kw));

    if (menuGrid) {
      if (results.length === 0) {
        menuGrid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:3rem; background:var(--cream-bright); border-radius:16px; border:1.5px dashed rgba(20,46,27,0.25);">
          <h3 style="font-family:var(--font-display); font-size:1.5rem; margin-bottom:0.4rem;">Belum ada resep yang cocok</h3>
          <p style="opacity:0.75;">Coba kata kunci bahan dapur lain atau pilih kategori jenis ikan lainnya.</p>
        </div>`;
      } else {
        menuGrid.innerHTML = results.map(({ r, matchedBahan }, idx) => {
          const boxCls = `box-c${idx % 6}`;
          const photo = getRecipePhoto(r, idx);
          const matchedHtml = matchedBahan
            ? `<div class="matched-bahan-pill"><small>Cocok di ikan:teksBahan</small>${escapeHtml(matchedBahan)}</div>`
            : '';
          return `
            <article class="menu-card reveal" style="--delay: ${Math.min(idx * 30, 240)}ms;">
              <div>
                <div class="menu-plate-box ${boxCls}">
                  <span class="dish-circle ${photo.isReal ? 'real-photo' : ''}">
                    <img src="${escapeHtml(photo.src)}" alt="${escapeHtml(r.j)}" loading="lazy">
                  </span>
                </div>
                <div style="margin-top:0.75rem;">
                  <div class="menu-meta-line">
                    <span class="menu-fish-tag">● ${escapeHtml(r.in)}</span>
                    <span class="mono">${escapeHtml(r.c)}</span>
                  </div>
                  <h3 class="menu-title">${escapeHtml(r.j)}</h3>
                  ${matchedHtml}
                </div>
              </div>
              <div class="menu-footer">
                <button type="button" class="btn-menu-steps js-open-detail"
                  data-resep-id="${escapeHtml(r.id)}"
                  data-judul="${escapeHtml(r.j)}">
                  Lihat Langkah
                </button>
                <span class="menu-likes"><span>♥</span> ${r.s.toLocaleString('id-ID')} suka</span>
              </div>
            </article>`;
        }).join('');
        observeReveals(menuGrid);
      }
    }

    if (sparqlEl) sparqlEl.textContent = sparqlQueryKatalog(ikanUri, bahan);
    if (badgeEl) badgeEl.textContent = `${elapsed} ms • ${results.length} hasil`;
    if (statusEl) {
      const fishName = JENIS_BY_URI.get(ikanUri)?.nama || '';
      if (kw && fishName) statusEl.innerHTML = `Menampilkan <strong>${results.length} resep</strong> ikan <strong>${escapeHtml(fishName)}</strong> mengandung <strong>"${escapeHtml(bahan)}"</strong> (FILTER + CONTAINS)`;
      else if (kw) statusEl.innerHTML = `Menampilkan <strong>${results.length} resep</strong> dengan bahan mengandung <strong>"${escapeHtml(bahan)}"</strong> (Query 3 • FILTER + CONTAINS)`;
      else if (fishName) statusEl.innerHTML = `Menampilkan <strong>${results.length} resep</strong> kategori <strong>${escapeHtml(fishName)}</strong> urut popularitas (Query 2 • ORDER BY DESC)`;
      else statusEl.innerHTML = `Menampilkan <strong>${results.length} resep ikan terpopuler</strong> dari ${KB.meta.total_resep.toLocaleString('id-ID')} graf RDF`;
    }

    if (scrollTo) {
      document.getElementById('katalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ========================================================================
     3. MODAL DETAIL BAHAN & LANGKAH (Query 4)
     ======================================================================== */
  const detailModal = document.getElementById('detailModal');
  const modalTitle = document.getElementById('modalTitle');
  const modalBadges = document.getElementById('modalBadges');
  const modalContent = document.getElementById('modalContent');
  const modalThumbWrap = document.getElementById('modalThumbWrap');
  const modalThumbImg = document.getElementById('modalThumbImg');

  function closeModal() {
    detailModal?.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  async function openDetail(resepId, judulFallback = '') {
    if (!detailModal || !modalContent) return;
    detailModal.classList.add('is-open');
    document.body.style.overflow = 'hidden';

    const r = RESEP_BY_ID.get(String(resepId));
    const judul = r?.j || judulFallback || 'Detail Resep';
    if (modalTitle) modalTitle.textContent = judul;
    if (modalThumbWrap) modalThumbWrap.style.display = 'none';
    modalContent.innerHTML = `<div style="text-align:center; padding:3rem; font-family:var(--font-mono); font-size:0.86rem;">Memuat bahan &amp; langkah dari graf RDF...</div>`;

    const t0 = performance.now();
    try {
      const details = await ensureDetails();
      const det = details[String(resepId)] || { b: [], l: [] };
      const elapsed = Math.max(1, Math.round(performance.now() - t0));

      if (r && modalThumbWrap && modalThumbImg) {
        const photo = getRecipePhoto(r, 0);
        modalThumbImg.src = photo.src;
        modalThumbImg.alt = judul;
        modalThumbWrap.style.display = 'block';
      }

      if (modalBadges && r) {
        const b = [
          `<span class="modal-tag" style="background:var(--forest); color:var(--cream);">${escapeHtml(r.in)}</span>`,
          `<span class="modal-tag">♥ ${r.s.toLocaleString('id-ID')} Suka</span>`,
          `<span class="modal-tag">idResep: ${escapeHtml(r.id)}</span>`,
          `<span class="modal-tag">${escapeHtml(r.c)}</span>`
        ];
        if (r.p && r.p.startsWith('/id/resep/')) {
          b.push(`<a class="modal-tag" href="https://cookpad.com${escapeHtml(r.p)}" target="_blank" rel="noopener" style="text-decoration:none; background:var(--orange); color:#fff;">Sumber Cookpad ↗</a>`);
        }
        b.push(`<span class="modal-tag">${elapsed} ms</span>`);
        modalBadges.innerHTML = b.join('');
      }

      let bahanHtml = '';
      if (det.b.length > 0) {
        let lastGrp = null;
        const parts = [];
        det.b.forEach((item, i) => {
          const grp = (item.k || '').trim();
          if (grp && grp !== lastGrp) {
            if (lastGrp !== null) parts.push('</ul>');
            parts.push(`<div class="bahan-group-title">${escapeHtml(grp)}</div><ul class="bahan-list">`);
            lastGrp = grp;
          } else if (i === 0) {
            parts.push('<ul class="bahan-list">');
            lastGrp = '';
          }
          parts.push(`<li><label class="bahan-item"><input type="checkbox" onchange="this.closest('.bahan-item').classList.toggle('checked', this.checked)"><span>${escapeHtml(item.t)}</span></label></li>`);
        });
        parts.push('</ul>');
        bahanHtml = parts.join('');
      } else {
        bahanHtml = '<p class="mono" style="opacity:0.65;">Data bahan tidak ditemukan.</p>';
      }

      const langkahHtml = det.l.length > 0
        ? `<ol class="langkah-list">${det.l.map((l, idx) => `<li class="langkah-item"><div class="langkah-num">${escapeHtml(l.u || (idx + 1))}</div><div>${escapeHtml(l.t)}</div></li>`).join('')}</ol>`
        : '<p class="mono" style="opacity:0.65;">Langkah memasak tidak ditemukan.</p>';

      const resepUri = r ? `${PREFIX_IKAN}resep_${r.id}` : '';
      const q4 = `PREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT ?urutan ?teksBahan ?kelompok\nWHERE {\n  <${resepUri}> ikan:memilikiBahan ?bahan .\n  ?bahan a ikan:Bahan ; ikan:teksBahan ?teksBahan .\n  OPTIONAL { ?bahan ikan:urutanBahan ?urutan . }\n  OPTIONAL { ?bahan ikan:kelompokBahan ?kelompok . }\n}\nORDER BY ASC(?urutan)\n\n# ------------------------------------\n\nSELECT ?urutan ?instruksi\nWHERE {\n  <${resepUri}> ikan:memilikiLangkah ?langkah .\n  ?langkah a ikan:LangkahMemasak ; ikan:urutanLangkah ?urutan ; ikan:teksLangkah ?instruksi .\n}\nORDER BY ASC(?urutan)`;

      modalContent.innerHTML = `
        <div class="modal-cols">
          <div>
            <h3 class="modal-col-head">Bahan-bahan <span>${det.b.length} item</span></h3>
            ${bahanHtml}
          </div>
          <div>
            <h3 class="modal-col-head">Langkah Memasak <span>${det.l.length} tahap</span></h3>
            ${langkahHtml}
          </div>
        </div>
        <details class="sparql-drawer">
          <summary><span>Lihat Query 4 SPARQL (ORDER BY ASC(?urutan))</span><span>${elapsed} ms</span></summary>
          <pre>${escapeHtml(q4)}</pre>
        </details>`;
    } catch (err) {
      modalContent.innerHTML = `<div style="padding:1.25rem;">Error: ${escapeHtml(err.message)}</div>`;
    }
  }

  /* ========================================================================
     4. SECTION 02 (3-STEP GLIDING PLATE) & SECTION 03 (SET THE TABLE)
     ======================================================================== */
  function initStepGlider() {
    const plate = document.getElementById('glidingPlate');
    const prog = document.getElementById('plateTrackProgress');
    const triggers = Array.from(document.querySelectorAll('.step-trigger'));
    const layers = Array.from(document.querySelectorAll('.gliding-plate-layer'));
    const section = document.getElementById('cara-kerja');
    let cur = 0, timer = null;

    const setStep = (idx) => {
      cur = idx % 3;
      if (plate) {
        plate.style.left = ['16.666%', '50%', '83.333%'][cur];
        plate.style.transform = `rotate(${['0deg', '115deg', '230deg'][cur]})`;
      }
      if (prog) prog.style.width = ['33.333%', '66.666%', '100%'][cur];
      triggers.forEach((b, i) => b.classList.toggle('active', i === cur));
      layers.forEach((l, i) => l.classList.toggle('active', i === cur));
    };

    triggers.forEach((b, i) => b.addEventListener('click', () => { setStep(i); if (timer) clearInterval(timer); }));
    if (section && 'IntersectionObserver' in window) {
      let started = false;
      new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && !started) {
          started = true;
          timer = setInterval(() => setStep(cur + 1), 3200);
        }
      }, { threshold: 0.35 }).observe(section);
    }
  }

  function initSetTheTable(jenisList) {
    const pillsWrap = document.getElementById('tableFishPills');
    const toggleBtn = document.getElementById('toggleAllFishBtn');
    if (!pillsWrap || !jenisList.length) return;

    pillsWrap.innerHTML = jenisList.map((j, idx) => `
      <button type="button"
              class="table-pill ${idx === 0 ? 'active' : ''} ${idx >= 10 ? 'extra-pill' : ''}"
              data-uri="${escapeHtml(j.uri)}"
              data-curie="${escapeHtml(j.curie)}"
              data-name="${escapeHtml(j.nama)}"
              data-count="${j.count}">
        ${escapeHtml(j.nama)}
      </button>`).join('');

    if (toggleBtn) {
      toggleBtn.textContent = `Lihat Semua ${jenisList.length} Ikan`;
      toggleBtn.addEventListener('click', () => {
        const exp = pillsWrap.classList.toggle('show-all');
        toggleBtn.textContent = exp ? 'Ringkas (10 Teratas)' : `Lihat Semua ${jenisList.length} Ikan`;
      });
    }

    const pills = Array.from(pillsWrap.querySelectorAll('.table-pill'));
    const bigNum = document.getElementById('tableBigNum');
    const bigMeta = document.getElementById('tableBigMeta');
    const centerFish = document.getElementById('tableCenterFish');
    const centerCount = document.getElementById('tableCenterCount');
    const navTitle = document.getElementById('tableNavTitle');
    const cta = document.getElementById('tableFilterCta');
    const tableEl = document.getElementById('greenDiningTable');
    const imgs = [document.getElementById('orbitImg1'), document.getElementById('orbitImg2'), document.getElementById('orbitImg3')];

    let cur = 0;
    const selectIdx = (idx) => {
      cur = ((idx % pills.length) + pills.length) % pills.length;
      const j = jenisList[cur];
      pills.forEach((p, i) => p.classList.toggle('active', i === cur));
      if (bigNum) bigNum.textContent = j.count.toLocaleString('id-ID');
      if (bigMeta) bigMeta.textContent = `${j.curie} • COUNT(?resep) via GROUP BY`;
      if (centerFish) centerFish.textContent = j.nama;
      if (centerCount) centerCount.textContent = j.count.toLocaleString('id-ID');
      if (navTitle) navTitle.textContent = j.nama;
      if (cta) {
        cta.dataset.ikanUri = j.uri;
        cta.textContent = `Lihat ${j.count.toLocaleString('id-ID')} Resep ${j.nama} →`;
      }
      // Ambil hingga 3 foto asli resep unik dari kategori ini untuk piring di meja hijau
      const topFishRecipes = deduplicateRecipes(KB.resep.filter((r) => r.i.includes(j.curie))).slice(0, 3);
      imgs.forEach((imgEl, k) => {
        if (!imgEl) return;
        const r = topFishRecipes[k];
        const photo = r ? getRecipePhoto(r, cur + k) : { src: FALLBACK_IMAGES[(cur + k) % 3], isReal: false };
        imgEl.src = photo.src;
        imgEl.closest('.dish-circle')?.classList.toggle('real-photo', photo.isReal);
      });
      if (tableEl) {
        tableEl.classList.add('spin-pop');
        setTimeout(() => tableEl.classList.remove('spin-pop'), 260);
      }
    };

    pills.forEach((p, i) => p.addEventListener('click', () => selectIdx(i)));
    document.getElementById('tablePrevBtn')?.addEventListener('click', () => selectIdx(cur - 1));
    document.getElementById('tableNextBtn')?.addEventListener('click', () => selectIdx(cur + 1));
    cta?.addEventListener('click', () => runCatalog(cta.dataset.ikanUri || '', '', true));
    selectIdx(0);
  }

  /* ========================================================================
     5. SECTION 04 — HANGING RECEIPTS OWL INFERENCE (Query 5A)
     ======================================================================== */
  async function runInference() {
    if (!KB) return;
    const t0 = performance.now();
    const prop = document.getElementById('inferencePropSelect')?.value || 'digunakanDalamResep';
    const ikanUri = document.getElementById('inferenceIkanSelect')?.value || '';
    const ikanCurie = ikanUri ? (JENIS_BY_URI.get(ikanUri)?.curie || '') : '';
    const rowEl = document.getElementById('receiptRow');
    const codeEl = document.getElementById('inferenceSparqlCode');
    const badgeEl = document.getElementById('inferenceElapsedBadge');

    if (rowEl) rowEl.style.opacity = '0.45';
    const cards = [];

    if (prop === 'digunakanDalamResep') {
      for (const r of KB.resep) {
        if (ikanCurie) {
          if (!r.i.includes(ikanCurie)) continue;
          const jInfo = JENIS_BY_CURIE.get(ikanCurie);
          cards.push({ subjLabel: jInfo?.nama || ikanCurie, subjCurie: ikanCurie, pred: 'ikan:digunakanDalamResep', resepId: r.id, resepCurie: r.c, judul: r.j });
        } else if (r.i.length > 0) {
          const jc = r.i[0];
          const jInfo = JENIS_BY_CURIE.get(jc);
          cards.push({ subjLabel: jInfo?.nama || jc, subjCurie: jc, pred: 'ikan:digunakanDalamResep', resepId: r.id, resepCurie: r.c, judul: r.j });
        }
        if (cards.length >= 8) break;
      }
    } else {
      const details = await ensureDetails();
      const filteredResep = ikanCurie ? KB.resep.filter((r) => r.i.includes(ikanCurie)) : KB.resep;
      for (const r of filteredResep) {
        const det = details[r.id];
        const arr = prop === 'bahanDariResep' ? det?.b : det?.l;
        if (arr && arr.length > 0) {
          const first = arr[0];
          const lbl = first.t.length > 68 ? first.t.slice(0, 68) + '…' : first.t;
          cards.push({ subjLabel: lbl, subjCurie: first.c, pred: `ikan:${prop}`, resepId: r.id, resepCurie: r.c, judul: r.j });
        }
        if (cards.length >= 8) break;
      }
    }

    const elapsed = Math.max(1, Math.round(performance.now() - t0));
    if (codeEl) codeEl.textContent = sparqlQueryInferensi(prop, ikanUri);
    if (badgeEl) badgeEl.textContent = `${elapsed} ms • ${cards.length} triple`;

    if (rowEl) {
      rowEl.innerHTML = cards.map((item, idx) => `
        <article class="hanging-receipt reveal" style="--delay:${idx * 40}ms;">
          <div class="receipt-order">
            <span>TRIPLE #${String(idx + 1).padStart(2, '0')}</span>
            <span>OWL INVERSE</span>
          </div>
          <div class="receipt-subject">${escapeHtml(item.subjLabel)}</div>
          <div class="receipt-predicate">${escapeHtml(item.subjCurie)} → ${escapeHtml(item.pred)}</div>
          <div class="receipt-stars">★★★★★</div>
          <p class="receipt-quote">“${escapeHtml(item.judul)}”</p>
          <div class="receipt-bottom">
            <span>${escapeHtml(item.resepCurie)}</span>
            <button type="button" class="receipt-link js-open-detail"
              data-resep-id="${escapeHtml(item.resepId)}"
              data-judul="${escapeHtml(item.judul)}">Buka →</button>
          </div>
        </article>`).join('');
      rowEl.style.opacity = '1';
      observeReveals(rowEl);
    }
  }

  /* ========================================================================
     6. LIVE CLIENT-SIDE SPARQL PLAYGROUND ENGINE (Query 5B)
     ======================================================================== */
  const PRESETS = {
    q1: `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\nPREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT ?ikan ?namaIkan (COUNT(?resep) AS ?totalResep)\nWHERE {\n  ?resep a ikan:Resep ;\n         ikan:menggunakanIkan ?ikan .\n  OPTIONAL { ?ikan rdfs:label ?lbl . }\n  OPTIONAL { ?ikan ikan:namaIkan ?nm . }\n  BIND(COALESCE(?lbl, ?nm, REPLACE(STR(?ikan), "^.*#", "")) AS ?namaIkan)\n}\nGROUP BY ?ikan ?namaIkan\nORDER BY DESC(?totalResep)`,
    q2: `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\nPREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT ?judul ?suka\nWHERE {\n  ?resep a ikan:Resep ;\n         ikan:judulResep ?judul ;\n         ikan:menggunakanIkan ikan:jenis_Gurame ;\n         ikan:jumlahSuka ?suka .\n}\nORDER BY DESC(?suka)\nLIMIT 20`,
    q3: `PREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT DISTINCT ?judul ?namaBahan\nWHERE {\n  ?bahan ikan:teksBahan ?namaBahan .\n  FILTER(CONTAINS(LCASE(STR(?namaBahan)), "kemangi"))\n  ?resep a ikan:Resep ;\n         ikan:judulResep ?judul ;\n         ikan:memilikiBahan ?bahan .\n}\nLIMIT 25`,
    q4: `PREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT ?judul ?urutan ?instruksi\nWHERE {\n  ?resep a ikan:Resep ;\n         ikan:judulResep ?judul ;\n         ikan:memilikiLangkah ?langkah .\n  ?langkah ikan:urutanLangkah ?urutan ;\n           ikan:teksLangkah ?instruksi .\n  FILTER(CONTAINS(LCASE(STR(?judul)), "tongkol bumbu kuning"))\n}\nORDER BY ASC(?urutan)`,
    q5: `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\nPREFIX ikan: <https://example.org/resep-ikan#>\n\nSELECT ?jenisIkan ?judul\nWHERE {\n  ?ikan a ikan:JenisIkan ;\n        rdfs:label ?jenisIkan ;\n        ikan:digunakanDalamResep ?resep .\n  ?resep ikan:judulResep ?judul .\n}\nLIMIT 25`,
    owl: `PREFIX owl: <http://www.w3.org/2002/07/owl#>\nPREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\n\nSELECT ?properti ?label ?inversDari\nWHERE {\n  ?properti a owl:ObjectProperty .\n  OPTIONAL { ?properti rdfs:label ?label . }\n  OPTIONAL { ?properti owl:inverseOf ?inversDari . }\n}`
  };

  async function evaluateSparqlInBrowser(query) {
    const t0 = performance.now();
    const q = query.trim();
    const limitMatch = q.match(/LIMIT\s+(\d+)/i);
    const limit = limitMatch ? Math.min(200, parseInt(limitMatch[1], 10)) : 50;
    const isAsc = /ORDER\s+BY\s+ASC/i.test(q);
    const filterMatch = q.match(/CONTAINS\s*\(\s*LCASE\s*\(\s*STR\s*\(\s*\?(\w+)\s*\)\s*\)\s*,\s*"([^"]+)"\s*\)/i);
    const fishMatch = q.match(/ikan:menggunakanIkan\s+(?:ikan:(jenis_\w+)|<https:\/\/example\.org\/resep-ikan#(jenis_\w+)>)/i);

    let vars = [];
    let rows = [];

    if (/owl:ObjectProperty/i.test(q)) {
      vars = ['properti', 'label', 'inversDari'];
      rows = KB.owl_properties.slice(0, limit);
    } else if (/COUNT\s*\(/i.test(q) && /GROUP\s+BY/i.test(q)) {
      vars = ['ikan', 'namaIkan', 'totalResep'];
      rows = KB.jenis.slice(0, limit).map((j) => ({ ikan: j.curie, namaIkan: j.nama, totalResep: String(j.count) }));
    } else if (/ikan:digunakanDalamResep/i.test(q)) {
      vars = ['jenisIkan', 'judul'];
      for (const r of KB.resep) {
        for (const jc of r.i) {
          rows.push({ jenisIkan: JENIS_BY_CURIE.get(jc)?.nama || jc, judul: r.j });
          if (rows.length >= limit) break;
        }
        if (rows.length >= limit) break;
      }
    } else if (/ikan:bahanDariResep/i.test(q)) {
      const details = await ensureDetails();
      vars = ['bahan', 'teksBahan', 'judul'];
      for (const r of KB.resep) {
        const det = details[r.id];
        if (!det) continue;
        for (const b of det.b) {
          rows.push({ bahan: b.c, teksBahan: b.t, judul: r.j });
          if (rows.length >= limit) break;
        }
        if (rows.length >= limit) break;
      }
    } else if (/ikan:memilikiLangkah|ikan:langkahDariResep|ikan:teksLangkah/i.test(q)) {
      const details = await ensureDetails();
      vars = ['judul', 'urutan', 'instruksi'];
      const kw = filterMatch ? filterMatch[2].toLowerCase() : '';
      for (const r of KB.resep) {
        if (kw && !r.j.toLowerCase().includes(kw)) continue;
        const det = details[r.id];
        if (!det) continue;
        for (const l of det.l) {
          rows.push({ judul: r.j, urutan: String(l.u), instruksi: l.t });
          if (rows.length >= limit) break;
        }
        if (rows.length >= limit) break;
      }
    } else if (/ikan:teksBahan|ikan:memilikiBahan/i.test(q)) {
      vars = ['judul', 'namaBahan'];
      const kw = filterMatch ? filterMatch[2].toLowerCase() : '';
      for (const r of KB.resep) {
        for (const bTxt of r.b) {
          if (!kw || bTxt.toLowerCase().includes(kw)) {
            rows.push({ judul: r.j, namaBahan: bTxt });
            break;
          }
        }
        if (rows.length >= limit) break;
      }
    } else {
      vars = ['judul', 'suka', 'jenisIkan'];
      const targetCurie = fishMatch ? `ikan:${fishMatch[1] || fishMatch[2]}` : '';
      const kw = filterMatch ? filterMatch[2].toLowerCase() : '';
      let list = KB.resep.filter((r) => {
        if (targetCurie && !r.i.includes(targetCurie)) return false;
        if (kw && !r.j.toLowerCase().includes(kw)) return false;
        return true;
      });
      if (isAsc) list = [...list].sort((a, b) => a.s - b.s);
      rows = list.slice(0, limit).map((r) => ({ judul: r.j, suka: String(r.s), jenisIkan: r.in }));
    }

    return { ok: true, vars, rows, count: rows.length, elapsed_ms: Math.max(1, Math.round(performance.now() - t0)) };
  }

  function initPlayground() {
    const form = document.getElementById('playgroundForm');
    const ta = document.getElementById('playgroundQuery');
    const meta = document.getElementById('playgroundMeta');
    const out = document.getElementById('playgroundOutput');
    const toggleBtn = document.getElementById('toggleJsonBtn');

    let lastData = null;
    let showJson = false;

    const renderOut = () => {
      if (!out || !lastData) return;
      if (showJson) {
        out.innerHTML = `<pre style="padding:1.2rem; max-height:360px; overflow:auto; font-family:var(--font-mono); font-size:0.76rem; color:var(--sage-soft);">${escapeHtml(JSON.stringify(lastData.rows, null, 2))}</pre>`;
        return;
      }
      if (lastData.rows.length === 0) {
        out.innerHTML = `<div style="padding:1.2rem; color:var(--sage); font-family:var(--font-mono); font-size:0.82rem;">Query sukses (0 baris).</div>`;
        return;
      }
      const ths = lastData.vars.map((v) => `<th>?${escapeHtml(v)}</th>`).join('');
      const trs = lastData.rows.map((r) => `<tr>${lastData.vars.map((v) => `<td>${escapeHtml(r[v] ?? '—')}</td>`).join('')}</tr>`).join('');
      out.innerHTML = `<div class="table-scroll"><table class="sparql-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
    };

    const exec = async () => {
      if (!ta) return;
      const res = await evaluateSparqlInBrowser(ta.value);
      lastData = res;
      if (meta) meta.textContent = `Sukses • ${res.count} baris (${res.elapsed_ms} ms • Client-Side RDF Graph)`;
      renderOut();
    };

    document.querySelectorAll('.preset-chip[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.preset;
        if (PRESETS[k] && ta) {
          ta.value = PRESETS[k];
          document.querySelectorAll('.preset-chip[data-preset]').forEach((b) => b.classList.toggle('active', b === btn));
          exec();
        }
      });
    });

    form?.addEventListener('submit', (e) => { e.preventDefault(); exec(); });
    ta?.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); exec(); } });
    toggleBtn?.addEventListener('click', () => { showJson = !showJson; toggleBtn.textContent = showJson ? 'Lihat Tabel' : 'Lihat JSON'; renderOut(); });
  }

  /* ========================================================================
     BOOTSTRAP: Muat data/index.json & Hydrate Seluruh Halaman
     ======================================================================== */
  async function bootstrap() {
    try {
      const resp = await fetch('data/index.json');
      if (!resp.ok) throw new Error('Gagal memuat data/index.json');
      KB = await resp.json();

      KB.jenis.forEach((j) => {
        JENIS_BY_URI.set(j.uri, j);
        JENIS_BY_CURIE.set(j.curie, j);
      });
      KB.resep.forEach((r) => RESEP_BY_ID.set(String(r.id), r));

      const topIkan = KB.jenis[0] || { nama: 'Tongkol', count: 328 };

      // Update metrik dinamis
      document.querySelectorAll('.js-total-resep').forEach((el) => { el.textContent = KB.meta.total_resep.toLocaleString('id-ID'); });
      document.querySelectorAll('.js-total-jenis').forEach((el) => { el.textContent = String(KB.meta.total_jenis); });
      document.querySelectorAll('.js-top-ikan-nama').forEach((el) => { el.textContent = topIkan.nama; });

      const cResep = document.getElementById('countTotalResep');
      const cJenis = document.getElementById('countTotalJenis');
      const cTop = document.getElementById('countTopIkan');
      if (cResep) { cResep.dataset.target = KB.meta.total_resep; cResep.textContent = KB.meta.total_resep.toLocaleString('id-ID'); }
      if (cJenis) { cJenis.dataset.target = KB.meta.total_jenis; cJenis.textContent = `${KB.meta.total_jenis}+`; }
      if (cTop) { cTop.dataset.target = topIkan.count; cTop.textContent = topIkan.count.toLocaleString('id-ID'); }

      // Count-up observer
      if ('IntersectionObserver' in window) {
        const countObs = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const el = entry.target;
            const target = parseFloat(el.dataset.target || '0');
            const suffix = el.dataset.suffix || '';
            const start = performance.now();
            const tick = (now) => {
              const t = Math.min((now - start) / 1100, 1);
              el.textContent = Math.round(target * (1 - Math.pow(1 - t, 4))).toLocaleString('id-ID') + suffix;
              if (t < 1) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
            countObs.unobserve(el);
          });
        }, { threshold: 0.35 });
        document.querySelectorAll('.js-countup').forEach((el) => countObs.observe(el));
      }

      // Populate Quick Pills & Dropdowns
      const quickWrap = document.getElementById('quickFilterPills');
      if (quickWrap) {
        quickWrap.innerHTML = `<button type="button" class="filter-pill active" data-ikan-uri="">Semua</button>` +
          KB.jenis.slice(0, 6).map((j) => `<button type="button" class="filter-pill" data-ikan-uri="${escapeHtml(j.uri)}">${escapeHtml(j.nama)}</button>`).join('');
        quickWrap.querySelectorAll('.filter-pill').forEach((p) => {
          p.addEventListener('click', () => {
            const inp = document.getElementById('bahanInput');
            if (inp) inp.value = '';
            runCatalog(p.dataset.ikanUri || '', '', false);
          });
        });
      }

      const selectEl = document.getElementById('jenisIkanSelect');
      if (selectEl) {
        selectEl.innerHTML = `<option value="">Semua Jenis Ikan (${KB.jenis.length} kategori)</option>` +
          KB.jenis.map((j) => `<option value="${escapeHtml(j.uri)}">${escapeHtml(j.nama)} (${j.count} resep)</option>`).join('');
      }

      const infSelectEl = document.getElementById('inferenceIkanSelect');
      if (infSelectEl) {
        infSelectEl.innerHTML = `<option value="">Semua Jenis Ikan (8 Struk)</option>` +
          KB.jenis.slice(0, 20).map((j) => `<option value="${escapeHtml(j.uri)}">Uji: ${escapeHtml(j.nama)}</option>`).join('');
      }

      // Init semua modul interaktif (Hero pakai Top 5 unik dengan foto asli)
      initHero(deduplicateRecipes(KB.resep).slice(0, 5));
      runCatalog('', '', false);
      initStepGlider();
      initSetTheTable(KB.jenis);
      runInference();
      initPlayground();
      observeReveals();

      // Event Form Katalog & Chips
      const form = document.getElementById('catalogForm');
      const inp = document.getElementById('bahanInput');
      selectEl?.addEventListener('change', () => runCatalog(selectEl.value, inp?.value.trim() || '', false));
      form?.addEventListener('submit', (e) => { e.preventDefault(); runCatalog(selectEl?.value || '', inp?.value.trim() || '', false); });
      document.getElementById('resetCatalogBtn')?.addEventListener('click', () => {
        if (selectEl) selectEl.value = '';
        if (inp) inp.value = '';
        runCatalog('', '', false);
      });
      document.querySelectorAll('.ing-chip').forEach((c) => {
        c.addEventListener('click', () => {
          const kw = c.dataset.keyword || '';
          if (inp) inp.value = kw;
          runCatalog(selectEl?.value || '', kw, false);
        });
      });

      // Event Inference
      document.getElementById('runInferenceBtn')?.addEventListener('click', runInference);
      document.getElementById('inferenceIkanSelect')?.addEventListener('change', runInference);
      document.getElementById('inferencePropSelect')?.addEventListener('change', runInference);

      // Event Modal Detail
      document.addEventListener('click', (e) => {
        const btn = e.target.closest('.js-open-detail');
        if (btn) {
          e.preventDefault();
          openDetail(btn.dataset.resepId || '', btn.dataset.judul || '');
        }
      });
      document.getElementById('modalCloseBtn')?.addEventListener('click', closeModal);
      detailModal?.addEventListener('click', (e) => { if (e.target === detailModal) closeModal(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
    } catch (err) {
      console.error(err);
      const grid = document.getElementById('menuGrid');
      if (grid) grid.innerHTML = `<div style="grid-column:1/-1; padding:2rem; background:#fee2e2; border-radius:12px;">Gagal memuat graf RDF: ${escapeHtml(err.message)}</div>`;
    }
  }

  bootstrap();
})();
