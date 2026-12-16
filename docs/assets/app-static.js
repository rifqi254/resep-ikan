/**
 * IKANO. — Katalog Resep Masakan Ikan Nusantara
 * Hero Color-Changing Carousel | Scroll-Linked Bowl Rotation | Count-Up Stats
 * Katalog Filter & Pencarian Menu/Bahan | 3-Step Gliding Plate | Set-the-Table | Rekomendasi Dapur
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

  let KB = null;
  let DETAILS = null;
  let DETAILS_PROMISE = null;
  let JENIS_BY_URI = new Map();
  let JENIS_BY_CURIE = new Map();
  let RESEP_BY_ID = new Map();

  let currentCatalogMatches = [];
  let currentShownCount = 12;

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
        if (!r.ok) throw new Error('Gagal memuat data resep');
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
        heroFilterBtn.textContent = `Menu ${active.dataset.fish} →`;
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
        else if (s.dataset.resepId) openDetail(s.dataset.resepId, s.dataset.title);
      });
    });
    heroDots.forEach((d, i) => d.addEventListener('click', () => { updateHero(i); startAuto(); }));
    heroCard.addEventListener('mouseenter', stopAuto);
    heroCard.addEventListener('mouseleave', startAuto);
    heroFilterBtn?.addEventListener('click', () => runCatalog(heroFilterBtn.dataset.ikanUri || '', '', true));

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
     2. KATALOG RESEP (Filter Jenis Ikan & Pencarian Nama Menu / Bahan)
     ======================================================================== */
  function renderCatalogSlice() {
    const menuGrid = document.getElementById('menuGrid');
    const loadMoreWrap = document.getElementById('loadMoreWrap');
    const loadMoreBtn = document.getElementById('loadMoreBtn');
    if (!menuGrid) return;

    const slice = currentCatalogMatches.slice(0, currentShownCount);

    if (slice.length === 0) {
      menuGrid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:3rem; background:var(--cream-bright); border-radius:16px; border:1.5px dashed rgba(20,46,27,0.25);">
        <h3 style="font-family:var(--font-display); font-size:1.5rem; margin-bottom:0.4rem;">Belum ada resep yang cocok</h3>
        <p style="opacity:0.75;">Coba ganti kata kunci menu/bahan atau pilih jenis ikan lainnya.</p>
      </div>`;
      if (loadMoreWrap) loadMoreWrap.style.display = 'none';
      return;
    }

    menuGrid.innerHTML = slice.map(({ r, matchedBahan }, idx) => {
      const boxCls = `box-c${idx % 6}`;
      const photo = getRecipePhoto(r, idx);
      const matchedHtml = matchedBahan
        ? `<div class="matched-bahan-pill"><small>Mengandung bahan</small>${escapeHtml(matchedBahan)}</div>`
        : '';
      return `
        <article class="menu-card reveal" style="--delay: ${Math.min((idx % 12) * 30, 240)}ms;">
          <div>
            <div class="menu-plate-box ${boxCls}">
              <span class="dish-circle ${photo.isReal ? 'real-photo' : ''}">
                <img src="${escapeHtml(photo.src)}" alt="${escapeHtml(r.j)}" loading="lazy">
              </span>
            </div>
            <div style="margin-top:0.75rem;">
              <div class="menu-meta-line">
                <span class="menu-fish-tag">● ${escapeHtml(r.in)}</span>
                <span>${r.b.length} bahan</span>
              </div>
              <h3 class="menu-title">${escapeHtml(r.j)}</h3>
              ${matchedHtml}
            </div>
          </div>
          <div class="menu-footer">
            <button type="button" class="btn-menu-steps js-open-detail"
              data-resep-id="${escapeHtml(r.id)}"
              data-judul="${escapeHtml(r.j)}">
              Lihat Resep
            </button>
            <span class="menu-likes"><span>♥</span> ${r.s.toLocaleString('id-ID')} suka</span>
          </div>
        </article>`;
    }).join('');

    observeReveals(menuGrid);

    const remaining = currentCatalogMatches.length - slice.length;
    if (loadMoreWrap && loadMoreBtn) {
      if (remaining > 0) {
        loadMoreWrap.style.display = 'block';
        loadMoreBtn.textContent = `Tampilkan Lebih Banyak Menu (${remaining.toLocaleString('id-ID')} tersisa) ↓`;
      } else {
        loadMoreWrap.style.display = 'none';
      }
    }
  }

  function runCatalog(ikanUri = '', keyword = '', scrollTo = false) {
    if (!KB) return;
    const selectEl = document.getElementById('jenisIkanSelect');
    const statusEl = document.getElementById('catalogStatus');

    const ikanCurie = ikanUri ? (JENIS_BY_URI.get(ikanUri)?.curie || '') : '';
    const kw = keyword.trim().toLowerCase();

    const rawMatches = [];
    for (const r of KB.resep) {
      if (ikanCurie && !r.i.includes(ikanCurie)) continue;
      let matchedBahan = null;
      if (kw) {
        const titleMatch = r.j.toLowerCase().includes(kw);
        matchedBahan = r.b.find((txt) => txt.toLowerCase().includes(kw)) || null;
        if (!titleMatch && !matchedBahan) continue;
      }
      rawMatches.push({ r, matchedBahan });
    }

    currentCatalogMatches = deduplicateRecipes(rawMatches);
    currentShownCount = (!kw && !ikanCurie) ? 12 : 18;

    document.querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', (p.dataset.ikanUri || '') === ikanUri));
    if (selectEl) selectEl.value = ikanUri;
    document.querySelectorAll('.ing-chip').forEach((c) => c.classList.toggle('active', kw !== '' && c.dataset.keyword === kw));

    renderCatalogSlice();

    if (statusEl) {
      const fishName = JENIS_BY_URI.get(ikanUri)?.nama || '';
      const total = currentCatalogMatches.length.toLocaleString('id-ID');
      if (kw && fishName) statusEl.innerHTML = `Ditemukan <strong>${total} menu ${escapeHtml(fishName)}</strong> yang cocok dengan <strong>"${escapeHtml(keyword)}"</strong>`;
      else if (kw) statusEl.innerHTML = `Ditemukan <strong>${total} resep ikan</strong> yang cocok dengan <strong>"${escapeHtml(keyword)}"</strong>`;
      else if (fishName) statusEl.innerHTML = `Menampilkan <strong>${total} menu Ikan ${escapeHtml(fishName)}</strong> paling disukai`;
      else statusEl.innerHTML = `Menampilkan menu ikan terpopuler dari <strong>${total} resep unik</strong>`;
    }

    if (scrollTo) {
      document.getElementById('katalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ========================================================================
     3. MODAL DETAIL BAHAN & LANGKAH MEMASAK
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
    modalContent.innerHTML = `<div style="text-align:center; padding:3rem; font-size:0.92rem;">Menyiapkan daftar bahan &amp; langkah memasak...</div>`;

    try {
      const details = await ensureDetails();
      const det = details[String(resepId)] || { b: [], l: [] };

      if (r && modalThumbWrap && modalThumbImg) {
        const photo = getRecipePhoto(r, 0);
        modalThumbImg.src = photo.src;
        modalThumbImg.alt = judul;
        modalThumbWrap.style.display = 'block';
      }

      if (modalBadges && r) {
        const b = [
          `<span class="modal-tag" style="background:var(--forest); color:var(--cream);">${escapeHtml(r.in)}</span>`,
          `<span class="modal-tag">♥ ${r.s.toLocaleString('id-ID')} Suka</span>`
        ];
        if (r.p && r.p.startsWith('/id/resep/')) {
          b.push(`<a class="modal-tag" href="https://cookpad.com${escapeHtml(r.p)}" target="_blank" rel="noopener" style="text-decoration:none; background:var(--orange); color:#fff;">Lihat di Cookpad ↗</a>`);
        }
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
        bahanHtml = '<p style="opacity:0.65;">Daftar bahan tidak tersedia.</p>';
      }

      const langkahHtml = det.l.length > 0
        ? `<ol class="langkah-list">${det.l.map((l, idx) => `<li class="langkah-item"><div class="langkah-num">${escapeHtml(l.u || (idx + 1))}</div><div>${escapeHtml(l.t)}</div></li>`).join('')}</ol>`
        : '<p style="opacity:0.65;">Langkah memasak tidak tersedia.</p>';

      modalContent.innerHTML = `
        <div class="modal-cols">
          <div>
            <h3 class="modal-col-head">Bahan-bahan <span>${det.b.length} bahan</span></h3>
            ${bahanHtml}
          </div>
          <div>
            <h3 class="modal-col-head">Cara Memasak <span>${det.l.length} langkah</span></h3>
            ${langkahHtml}
          </div>
        </div>`;
    } catch (err) {
      modalContent.innerHTML = `<div style="padding:1.25rem;">Gagal memuat resep: ${escapeHtml(err.message)}</div>`;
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
      if (bigMeta) bigMeta.textContent = `Koleksi olahan Ikan ${j.nama} paling diminati`;
      if (centerFish) centerFish.textContent = j.nama;
      if (centerCount) centerCount.textContent = j.count.toLocaleString('id-ID');
      if (navTitle) navTitle.textContent = j.nama;
      if (cta) {
        cta.dataset.ikanUri = j.uri;
        cta.textContent = `Lihat ${j.count.toLocaleString('id-ID')} Resep ${j.nama} →`;
      }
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
     5. SECTION 04 — REKOMENDASI DARI DAPUR (HANGING RECEIPT CARDS)
     ======================================================================== */
  function renderRecommendations(shuffle = false) {
    if (!KB) return;
    const ikanUri = document.getElementById('recIkanSelect')?.value || '';
    const ikanCurie = ikanUri ? (JENIS_BY_URI.get(ikanUri)?.curie || '') : '';
    const rowEl = document.getElementById('receiptRow');
    if (!rowEl) return;

    let pool = deduplicateRecipes(
      ikanCurie ? KB.resep.filter((r) => r.i.includes(ikanCurie)) : KB.resep.slice(0, 120)
    );

    if (shuffle) {
      pool = [...pool].sort(() => Math.random() - 0.5);
    }

    const picks = pool.slice(0, 8);
    rowEl.innerHTML = picks.map((r, idx) => `
      <article class="hanging-receipt reveal" style="--delay:${idx * 40}ms;">
        <div class="receipt-order">
          <span>MENU #${String(idx + 1).padStart(2, '0')}</span>
          <span>PILIHAN DAPUR</span>
        </div>
        <div class="receipt-subject">Ikan ${escapeHtml(r.in)}</div>
        <div class="receipt-predicate">${r.b.length} bahan • Siap dimasak</div>
        <div class="receipt-stars">★★★★★</div>
        <p class="receipt-quote">“${escapeHtml(r.j)}”</p>
        <div class="receipt-bottom">
          <span>♥ ${r.s.toLocaleString('id-ID')} suka</span>
          <button type="button" class="receipt-link js-open-detail"
            data-resep-id="${escapeHtml(r.id)}"
            data-judul="${escapeHtml(r.j)}">Buka Resep →</button>
        </div>
      </article>`).join('');

    observeReveals(rowEl);
  }

  /* ========================================================================
     BOOTSTRAP
     ======================================================================== */
  async function bootstrap() {
    try {
      const resp = await fetch('data/index.json');
      if (!resp.ok) throw new Error('Gagal memuat katalog resep');
      KB = await resp.json();

      KB.jenis.forEach((j) => {
        JENIS_BY_URI.set(j.uri, j);
        JENIS_BY_CURIE.set(j.curie, j);
      });
      KB.resep.forEach((r) => RESEP_BY_ID.set(String(r.id), r));

      const topIkan = KB.jenis[0] || { nama: 'Tongkol', count: 328 };

      document.querySelectorAll('.js-total-resep').forEach((el) => { el.textContent = KB.meta.total_resep.toLocaleString('id-ID'); });
      document.querySelectorAll('.js-total-jenis').forEach((el) => { el.textContent = String(KB.meta.total_jenis); });
      document.querySelectorAll('.js-top-ikan-nama').forEach((el) => { el.textContent = topIkan.nama; });

      const cResep = document.getElementById('countTotalResep');
      const cJenis = document.getElementById('countTotalJenis');
      const cTop = document.getElementById('countTopIkan');
      if (cResep) { cResep.dataset.target = KB.meta.total_resep; cResep.textContent = KB.meta.total_resep.toLocaleString('id-ID'); }
      if (cJenis) { cJenis.dataset.target = KB.meta.total_jenis; cJenis.textContent = `${KB.meta.total_jenis}+`; }
      if (cTop) { cTop.dataset.target = topIkan.count; cTop.textContent = topIkan.count.toLocaleString('id-ID'); }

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
        selectEl.innerHTML = `<option value="">Semua Jenis Ikan (${KB.jenis.length} pilihan)</option>` +
          KB.jenis.map((j) => `<option value="${escapeHtml(j.uri)}">Ikan ${escapeHtml(j.nama)} (${j.count} resep)</option>`).join('');
      }

      const recSelectEl = document.getElementById('recIkanSelect');
      if (recSelectEl) {
        recSelectEl.innerHTML = `<option value="">Semua Jenis Ikan (8 Pilihan)</option>` +
          KB.jenis.slice(0, 20).map((j) => `<option value="${escapeHtml(j.uri)}">Ikan ${escapeHtml(j.nama)}</option>`).join('');
      }

      initHero(deduplicateRecipes(KB.resep).slice(0, 5));
      runCatalog('', '', false);
      initStepGlider();
      initSetTheTable(KB.jenis);
      renderRecommendations(false);
      observeReveals();

      const form = document.getElementById('catalogForm');
      const inp = document.getElementById('bahanInput');
      selectEl?.addEventListener('change', () => runCatalog(selectEl.value, inp?.value.trim() || '', false));
      form?.addEventListener('submit', (e) => { e.preventDefault(); runCatalog(selectEl?.value || '', inp?.value.trim() || '', false); });
      document.getElementById('resetCatalogBtn')?.addEventListener('click', () => {
        if (selectEl) selectEl.value = '';
        if (inp) inp.value = '';
        runCatalog('', '', false);
      });
      document.getElementById('loadMoreBtn')?.addEventListener('click', () => {
        currentShownCount += 18;
        renderCatalogSlice();
      });
      document.querySelectorAll('.ing-chip').forEach((c) => {
        c.addEventListener('click', () => {
          const kw = c.dataset.keyword || '';
          if (inp) inp.value = kw;
          runCatalog(selectEl?.value || '', kw, false);
        });
      });

      document.getElementById('shuffleRecBtn')?.addEventListener('click', () => renderRecommendations(true));
      recSelectEl?.addEventListener('change', () => renderRecommendations(false));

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
      if (grid) grid.innerHTML = `<div style="grid-column:1/-1; padding:2rem; background:#fee2e2; border-radius:12px;">Gagal memuat katalog resep: ${escapeHtml(err.message)}</div>`;
    }
  }

  bootstrap();
})();
