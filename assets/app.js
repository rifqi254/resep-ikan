/**
 * IKANO / SAMUDRA SEMANTIK — Bocado-Inspired Editorial Interactivity
 * Hero Color-Changing Plate Carousel | Count-Up Metrics | 3-Step Gliding Plate
 * Set-the-Table Category Explorer | Live Fuseki SPARQL Queries 1–5
 */
(() => {
  'use strict';

  const DISH_IMAGES = {
    gurame:   'assets/images/dish-gurame.jpg',
    tongkol:  'assets/images/dish-tongkol.jpg',
    tenggiri: 'assets/images/dish-tongkol.jpg',
    tuna:     'assets/images/dish-tuna.jpg',
    patin:    'assets/images/dish-gurame.jpg',
    prep:     'assets/images/dish-tongkol.jpg'
  };

  const FALLBACK_IMAGES = [
    DISH_IMAGES.tuna,
    DISH_IMAGES.tongkol,
    DISH_IMAGES.gurame
  ];

  function pickFallbackKey(judul = '', namaIkan = '', index = 0) {
    const t = `${judul} ${namaIkan}`.toLowerCase();
    if (/gurame|gurami|nila|mujair|bakar|patin|lele|kembung|pesmol|gulai/.test(t)) return 'gurame';
    if (/tongkol|cakalang|suwir|matah|pindang|bandeng|tenggiri|asam pedas|asem padeh|balado|gabus/.test(t)) return 'tongkol';
    if (/tuna|salmon|puff|steak|crispy|panggang|kakap/.test(t)) return 'tuna';
    return ['tuna', 'tongkol', 'gurame'][index % 3];
  }

  function buildRecipePhotoUrl(item, index = 0) {
    const fb = pickFallbackKey(item.judul, item.namaIkan, index);
    if (item.urlPath && item.urlPath.startsWith('/id/resep/')) {
      return `photo.php?id=${encodeURIComponent(item.idResep || '')}&path=${encodeURIComponent(item.urlPath)}&fb=${fb}`;
    }
    return `assets/images/dish-${fb}.jpg`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ========================================================================
     1. HERO COLOR-CHANGING PLATE CAROUSEL (Bocado Signature)
     ======================================================================== */
  const heroCard = document.getElementById('heroCard');
  const heroSlides = Array.from(document.querySelectorAll('.carousel-slide'));
  const heroDots = Array.from(document.querySelectorAll('.carousel-dot'));
  const heroPrevBtn = document.getElementById('heroPrevBtn');
  const heroNextBtn = document.getElementById('heroNextBtn');
  const heroDishName = document.getElementById('heroDishName');
  const heroDishLikes = document.getElementById('heroDishLikes');
  const heroDetailBtn = document.getElementById('heroDetailBtn');
  const heroFilterBtn = document.getElementById('heroFilterBtn');

  let heroIndex = 0;
  let heroTimer = null;

  function updateHeroCarousel(nextIdx) {
    if (!heroCard || heroSlides.length === 0) return;
    const total = heroSlides.length;
    heroIndex = ((nextIdx % total) + total) % total;

    const activeSlide = heroSlides[heroIndex];
    heroCard.style.setProperty('--hero-bg', activeSlide.dataset.bg || '#B7D49A');
    heroCard.style.setProperty('--hero-ink', activeSlide.dataset.ink || '#142E1B');
    heroCard.style.setProperty('--hero-leaf', activeSlide.dataset.leaf || 'rgba(20,46,27,0.08)');

    if (heroDishName) heroDishName.textContent = activeSlide.dataset.title || '';
    if (heroDishLikes) heroDishLikes.textContent = `♥ ${Number(activeSlide.dataset.suka || 0).toLocaleString('id-ID')}`;
    if (heroDetailBtn) {
      heroDetailBtn.dataset.resepUri = activeSlide.dataset.resepUri || '';
      heroDetailBtn.dataset.judul = activeSlide.dataset.title || '';
    }
    if (heroFilterBtn) {
      heroFilterBtn.dataset.ikanUri = activeSlide.dataset.ikanUri || '';
      heroFilterBtn.textContent = `Filter ${activeSlide.dataset.fish || 'Ikan'} →`;
    }

    heroSlides.forEach((slide, i) => {
      let diff = i - heroIndex;
      if (diff > total / 2) diff -= total;
      if (diff < -total / 2) diff += total;

      let pos = 'far-right';
      if (diff === 0) pos = 'center';
      else if (diff === -1) pos = 'left';
      else if (diff === 1) pos = 'right';
      else if (diff < -1) pos = 'far-left';
      slide.dataset.pos = pos;
    });

    heroDots.forEach((dot, i) => dot.classList.toggle('active', i === heroIndex));
  }

  function startHeroAutoplay() {
    stopHeroAutoplay();
    heroTimer = setInterval(() => updateHeroCarousel(heroIndex + 1), 4800);
  }
  function stopHeroAutoplay() {
    if (heroTimer) clearInterval(heroTimer);
  }

  if (heroSlides.length > 0) {
    updateHeroCarousel(0);
    startHeroAutoplay();

    heroPrevBtn?.addEventListener('click', () => {
      updateHeroCarousel(heroIndex - 1);
      startHeroAutoplay();
    });
    heroNextBtn?.addEventListener('click', () => {
      updateHeroCarousel(heroIndex + 1);
      startHeroAutoplay();
    });

    heroSlides.forEach((slide, i) => {
      slide.addEventListener('click', () => {
        if (i !== heroIndex) {
          updateHeroCarousel(i);
          startHeroAutoplay();
        } else if (slide.dataset.ikanUri) {
          loadCatalog(slide.dataset.ikanUri, '', true);
        }
      });
    });

    heroDots.forEach((dot, i) => {
      dot.addEventListener('click', () => {
        updateHeroCarousel(i);
        startHeroAutoplay();
      });
    });

    heroCard?.addEventListener('mouseenter', stopHeroAutoplay);
    heroCard?.addEventListener('mouseleave', startHeroAutoplay);

    heroFilterBtn?.addEventListener('click', () => {
      const uri = heroFilterBtn.dataset.ikanUri || '';
      loadCatalog(uri, '', true);
    });
  }

  /* Subtle cursor parallax on hero leaves */
  const leafLeft = document.querySelector('.hero-leaf-left');
  const leafRight = document.querySelector('.hero-leaf-right');
  if (heroCard && leafLeft && leafRight && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    heroCard.addEventListener('pointermove', (e) => {
      const rect = heroCard.getBoundingClientRect();
      const rx = (e.clientX - rect.left) / rect.width - 0.5;
      const ry = (e.clientY - rect.top) / rect.height - 0.5;
      leafLeft.style.transform = `translate3d(${(rx * -22).toFixed(1)}px, ${(ry * -14).toFixed(1)}px, 0) rotate(-12deg)`;
      leafRight.style.transform = `translate3d(${(rx * 24).toFixed(1)}px, ${(ry * 16).toFixed(1)}px, 0) rotate(18deg)`;
    });
  }

  /* ========================================================================
     1B. SCROLL-LINKED PLATE / BOWL ROTATION (Muter Halus Saat Scroll ke Bawah)
     ======================================================================== */
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let targetScrollY = window.scrollY || 0;
    let smoothScrollY = targetScrollY;
    let rotRafId = null;

    const heroPlateCircles = Array.from(document.querySelectorAll('.carousel-slide .dish-circle'));
    const promisePeekPlate = document.querySelector('.promise-peek-plate');
    const bentoPlate = document.querySelector('.bento-plate-center .dish-circle');
    const orbitPlates = Array.from(document.querySelectorAll('.orbit-plate'));
    const cornerPlates = Array.from(document.querySelectorAll('.corner-plate'));

    const updateBowlRotations = () => {
      const diff = targetScrollY - smoothScrollY;
      smoothScrollY += diff * 0.14;

      // 1. Mangkok Hero berputar nyata saat mulai scroll ke menu bawah
      heroPlateCircles.forEach((circle) => {
        const slide = circle.closest('.carousel-slide');
        const isCenter = slide?.dataset.pos === 'center';
        const deg = isCenter ? smoothScrollY * 0.28 : -(smoothScrollY * 0.2);
        circle.style.setProperty('--scroll-rot', `${deg.toFixed(2)}deg`);
      });

      // 2. Piring mengintip Section 01 & Bento Collage
      if (promisePeekPlate) {
        promisePeekPlate.style.setProperty('--scroll-rot', `${(smoothScrollY * 0.16).toFixed(2)}deg`);
      }
      if (bentoPlate) {
        bentoPlate.style.setProperty('--scroll-rot', `${(-smoothScrollY * 0.12).toFixed(2)}deg`);
      }

      // 3. Mangkok kartu katalog (putar halus mengikuti posisi di viewport)
      const vh = window.innerHeight || 800;
      document.querySelectorAll('.menu-plate-box .dish-circle').forEach((plate, idx) => {
        const rect = plate.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) return;
        const progress = (vh - rect.top) / (vh + rect.height);
        const dir = idx % 2 === 0 ? 1 : -1;
        const deg = (progress - 0.5) * 95 * dir;
        plate.style.setProperty('--scroll-rot', `${deg.toFixed(2)}deg`);
      });

      // 4. Piring meja hijau (Section 03) & 4 piring sudut Footer CTA
      orbitPlates.forEach((plate, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        plate.style.setProperty('--scroll-rot', `${(smoothScrollY * 0.11 * dir).toFixed(2)}deg`);
      });
      cornerPlates.forEach((plate, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        plate.style.setProperty('--scroll-rot', `${(smoothScrollY * 0.14 * dir).toFixed(2)}deg`);
      });

      if (Math.abs(targetScrollY - smoothScrollY) > 0.3) {
        rotRafId = requestAnimationFrame(updateBowlRotations);
      } else {
        smoothScrollY = targetScrollY;
        rotRafId = null;
      }
    };

    const scheduleBowlRotation = () => {
      targetScrollY = window.scrollY || 0;
      if (!rotRafId) {
        rotRafId = requestAnimationFrame(updateBowlRotations);
      }
    };

    window.addEventListener('scroll', scheduleBowlRotation, { passive: true });
    window.addEventListener('resize', scheduleBowlRotation, { passive: true });
    scheduleBowlRotation();
  }

  /* ========================================================================
     2. SCROLL REVEAL & ANIMATED COUNT-UP METRICS (Section 01)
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
  observeReveals();

  /* Count-up animation when Section 01 enters viewport */
  const countupEls = document.querySelectorAll('.js-countup');
  if (countupEls.length > 0 && 'IntersectionObserver' in window) {
    const countObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = parseFloat(el.dataset.target || '0');
        const suffix = el.dataset.suffix || '';
        const duration = 1200;
        const start = performance.now();

        const tick = (now) => {
          const t = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - t, 4);
          const val = Math.round(target * eased);
          el.textContent = val.toLocaleString('id-ID') + suffix;
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        countObserver.unobserve(el);
      });
    }, { threshold: 0.35 });

    countupEls.forEach((el) => countObserver.observe(el));
  }

  /* ========================================================================
     3. SECTION 02 — INTERACTIVE 3-STEP GLIDING PLATE (00:15 - 00:18)
     ======================================================================== */
  const glidingPlate = document.getElementById('glidingPlate');
  const plateProgress = document.getElementById('plateTrackProgress');
  const stepTriggers = Array.from(document.querySelectorAll('.step-trigger'));
  const plateLayers = Array.from(document.querySelectorAll('.gliding-plate-layer'));
  const stepsCard = document.getElementById('cara-kerja');

  let activeStep = 0;
  let stepAutoTimer = null;

  function setStepStage(idx) {
    activeStep = idx % 3;
    const positions = ['16.666%', '50%', '83.333%'];
    const rotations = ['0deg', '115deg', '230deg'];
    const widths = ['33.333%', '66.666%', '100%'];

    if (glidingPlate) {
      glidingPlate.style.left = positions[activeStep];
      glidingPlate.style.transform = `rotate(${rotations[activeStep]})`;
    }
    if (plateProgress) {
      plateProgress.style.width = widths[activeStep];
    }
    stepTriggers.forEach((btn, i) => btn.classList.toggle('active', i === activeStep));
    plateLayers.forEach((layer, i) => layer.classList.toggle('active', i === activeStep));
  }

  stepTriggers.forEach((btn, i) => {
    btn.addEventListener('click', () => {
      setStepStage(i);
      if (stepAutoTimer) clearInterval(stepAutoTimer);
    });
  });

  if (stepsCard && 'IntersectionObserver' in window) {
    let startedSteps = false;
    const stepsObs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !startedSteps) {
        startedSteps = true;
        stepAutoTimer = setInterval(() => setStepStage(activeStep + 1), 3200);
      }
    }, { threshold: 0.35 });
    stepsObs.observe(stepsCard);
  }

  /* ========================================================================
     4. SECTION 03 — "SET THE TABLE" INTERACTIVE CATEGORY EXPLORER (Query 1)
     ======================================================================== */
  const tablePills = Array.from(document.querySelectorAll('.table-pill'));
  const tableBigNum = document.getElementById('tableBigNum');
  const tableBigMeta = document.getElementById('tableBigMeta');
  const tableCenterFish = document.getElementById('tableCenterFish');
  const tableCenterCount = document.getElementById('tableCenterCount');
  const tableNavTitle = document.getElementById('tableNavTitle');
  const tableFilterCta = document.getElementById('tableFilterCta');
  const greenDiningTable = document.getElementById('greenDiningTable');
  const tablePrevBtn = document.getElementById('tablePrevBtn');
  const tableNextBtn = document.getElementById('tableNextBtn');
  const toggleAllFishBtn = document.getElementById('toggleAllFishBtn');
  const tableFishPillsWrap = document.getElementById('tableFishPills');
  const orbitImg1 = document.getElementById('orbitImg1');
  const orbitImg2 = document.getElementById('orbitImg2');
  const orbitImg3 = document.getElementById('orbitImg3');

  let selectedTableIdx = 0;

  function selectTableCategory(idx) {
    if (tablePills.length === 0) return;
    selectedTableIdx = ((idx % tablePills.length) + tablePills.length) % tablePills.length;
    const pill = tablePills[selectedTableIdx];
    const name = pill.dataset.name || 'Ikan';
    const count = parseInt(pill.dataset.count || '0', 10);
    const uri = pill.dataset.uri || '';
    const curie = pill.dataset.curie || '';

    tablePills.forEach((p, i) => p.classList.toggle('active', i === selectedTableIdx));
    if (tableBigNum) tableBigNum.textContent = count.toLocaleString('id-ID');
    if (tableBigMeta) tableBigMeta.textContent = `${curie} • COUNT(?resep) via GROUP BY`;
    if (tableCenterFish) tableCenterFish.textContent = name;
    if (tableCenterCount) tableCenterCount.textContent = count.toLocaleString('id-ID');
    if (tableNavTitle) tableNavTitle.textContent = name;
    if (tableFilterCta) {
      tableFilterCta.dataset.ikanUri = uri;
      tableFilterCta.textContent = `Lihat ${count} Resep ${name} →`;
    }

    // Update orbiting plates on the green dining table
    const fbKey = pickFallbackKey('', name, selectedTableIdx);
    const primaryImg = DISH_IMAGES[fbKey] || DISH_IMAGES.tuna;
    const alt1 = FALLBACK_IMAGES[(selectedTableIdx + 1) % FALLBACK_IMAGES.length];
    const alt2 = FALLBACK_IMAGES[(selectedTableIdx + 2) % FALLBACK_IMAGES.length];
    if (orbitImg1) orbitImg1.src = primaryImg;
    if (orbitImg2) orbitImg2.src = alt1;
    if (orbitImg3) orbitImg3.src = alt2;

    if (greenDiningTable) {
      greenDiningTable.classList.add('spin-pop');
      setTimeout(() => greenDiningTable.classList.remove('spin-pop'), 260);
    }
  }

  tablePills.forEach((pill, i) => {
    pill.addEventListener('click', () => selectTableCategory(i));
  });
  tablePrevBtn?.addEventListener('click', () => selectTableCategory(selectedTableIdx - 1));
  tableNextBtn?.addEventListener('click', () => selectTableCategory(selectedTableIdx + 1));
  tableFilterCta?.addEventListener('click', () => {
    const uri = tableFilterCta.dataset.ikanUri || '';
    loadCatalog(uri, '', true);
  });

  if (toggleAllFishBtn && tableFishPillsWrap) {
    toggleAllFishBtn.addEventListener('click', () => {
      const expanded = tableFishPillsWrap.classList.toggle('show-all');
      const total = toggleAllFishBtn.dataset.total || '';
      toggleAllFishBtn.textContent = expanded ? 'Ringkas (10 Teratas)' : `Lihat Semua ${total} Ikan`;
    });
  }

  /* ========================================================================
     5. LIVE CATALOG FILTERING (Query 2) & INGREDIENT SEARCH (Query 3)
     ======================================================================== */
  const catalogForm = document.getElementById('catalogForm');
  const selectJenisIkan = document.getElementById('jenisIkanSelect');
  const inputBahan = document.getElementById('bahanInput');
  const menuGrid = document.getElementById('menuGrid');
  const catalogStatus = document.getElementById('catalogStatus');
  const catalogSparqlCode = document.getElementById('catalogSparqlCode');
  const catalogElapsedBadge = document.getElementById('catalogElapsedBadge');
  const resetCatalogBtn = document.getElementById('resetCatalogBtn');

  function syncQuickPills(ikanUri, bahan) {
    document.querySelectorAll('.filter-pill').forEach((p) => {
      p.classList.toggle('active', (p.dataset.ikanUri || '') === ikanUri);
    });
    if (selectJenisIkan) selectJenisIkan.value = ikanUri;
    document.querySelectorAll('.ing-chip').forEach((c) => {
      c.classList.toggle('active', bahan !== '' && c.dataset.keyword === bahan.toLowerCase());
    });
  }

  function renderMenuCards(items) {
    if (!menuGrid) return;
    if (!items || items.length === 0) {
      menuGrid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:3rem; background:var(--cream-bright); border-radius:16px; border:1.5px dashed rgba(20,46,27,0.25);">
        <h3 style="font-family:var(--font-display); font-size:1.5rem; margin-bottom:0.4rem;">Belum ada resep yang cocok</h3>
        <p style="opacity:0.75;">Coba kata kunci bahan dapur lain atau pilih kategori jenis ikan lainnya.</p>
      </div>`;
      return;
    }

    menuGrid.innerHTML = items.map((item, idx) => {
      const boxCls = `box-c${idx % 6}`;
      const imgSrc = buildRecipePhotoUrl(item, idx);
      const isReal = item.urlPath && item.urlPath.startsWith('/id/resep/');
      const matchedHtml = item.namaBahan
        ? `<div class="matched-bahan-pill"><small>Cocok di ikan:teksBahan</small>${escapeHtml(item.namaBahan)}</div>`
        : '';

      return `
        <article class="menu-card reveal" style="--delay: ${Math.min(idx * 35, 260)}ms;">
          <div>
            <div class="menu-plate-box ${boxCls}">
              <span class="dish-circle ${isReal ? 'real-photo' : ''}">
                <img src="${imgSrc}" alt="${escapeHtml(item.judul)}" loading="lazy">
              </span>
            </div>
            <div style="margin-top: 0.75rem;">
              <div class="menu-meta-line">
                <span class="menu-fish-tag">● ${escapeHtml(item.namaIkan || 'Ikan')}</span>
                <span class="mono">${escapeHtml(item.curie || '')}</span>
              </div>
              <h3 class="menu-title">${escapeHtml(item.judul)}</h3>
              ${matchedHtml}
            </div>
          </div>
          <div class="menu-footer">
            <button type="button" class="btn-menu-steps js-open-detail"
              data-resep-uri="${escapeHtml(item.uri)}"
              data-judul="${escapeHtml(item.judul)}">
              Lihat Langkah
            </button>
            <span class="menu-likes"><span>♥</span> ${Number(item.suka || 0).toLocaleString('id-ID')} suka</span>
          </div>
        </article>`;
    }).join('');

    observeReveals(menuGrid);
  }

  async function loadCatalog(ikanUri = '', bahan = '', scrollToCatalog = false) {
    if (!menuGrid) return;
    menuGrid.classList.add('is-loading');

    const params = new URLSearchParams({ action: 'catalog' });
    if (ikanUri) params.set('jenis_ikan', ikanUri);
    if (bahan) params.set('bahan', bahan);

    const url = new URL(window.location.href);
    if (ikanUri) url.searchParams.set('jenis_ikan', ikanUri); else url.searchParams.delete('jenis_ikan');
    if (bahan) url.searchParams.set('bahan', bahan); else url.searchParams.delete('bahan');
    window.history.replaceState({}, '', url.toString());

    syncQuickPills(ikanUri, bahan);

    try {
      const resp = await fetch(`api.php?${params.toString()}`);
      const data = await resp.json();

      if (!data.ok) {
        menuGrid.innerHTML = `<div style="grid-column:1/-1; padding:2rem; background:#fee2e2; border-radius:12px;">Query gagal: ${escapeHtml(data.error)}</div>`;
      } else {
        renderMenuCards(data.items);
        if (catalogSparqlCode) catalogSparqlCode.textContent = data.query || '';
        if (catalogElapsedBadge) catalogElapsedBadge.textContent = `${data.elapsed_ms} ms • ${data.count} hasil`;

        if (catalogStatus) {
          const fishLabel = selectJenisIkan?.selectedOptions?.[0]?.textContent?.replace(/\s*\(\d+.*$/, '') || '';
          if (bahan && ikanUri) {
            catalogStatus.innerHTML = `Menampilkan <strong>${data.count} resep</strong> ikan <strong>${escapeHtml(fishLabel)}</strong> mengandung <strong>"${escapeHtml(bahan)}"</strong> (FILTER + CONTAINS)`;
          } else if (bahan) {
            catalogStatus.innerHTML = `Menampilkan <strong>${data.count} resep</strong> dengan bahan mengandung <strong>"${escapeHtml(bahan)}"</strong> (Query 3 • FILTER + CONTAINS)`;
          } else if (ikanUri) {
            catalogStatus.innerHTML = `Menampilkan <strong>${data.count} resep</strong> kategori <strong>${escapeHtml(fishLabel)}</strong> urut popularitas (Query 2 • ORDER BY DESC)`;
          } else {
            catalogStatus.innerHTML = `Menampilkan <strong>${data.count} resep ikan terpopuler</strong> dari Apache Jena Fuseki`;
          }
        }
      }
    } catch (err) {
      menuGrid.innerHTML = `<div style="grid-column:1/-1; padding:2rem;">Error: ${escapeHtml(err.message)}</div>`;
    } finally {
      menuGrid.classList.remove('is-loading');
      if (scrollToCatalog) {
        document.getElementById('katalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  document.querySelectorAll('.filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      if (inputBahan) inputBahan.value = '';
      loadCatalog(pill.dataset.ikanUri || '', '', false);
    });
  });

  selectJenisIkan?.addEventListener('change', () => {
    loadCatalog(selectJenisIkan.value, inputBahan ? inputBahan.value.trim() : '', false);
  });

  catalogForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    loadCatalog(selectJenisIkan ? selectJenisIkan.value : '', inputBahan ? inputBahan.value.trim() : '', false);
  });

  resetCatalogBtn?.addEventListener('click', () => {
    if (selectJenisIkan) selectJenisIkan.value = '';
    if (inputBahan) inputBahan.value = '';
    loadCatalog('', '', false);
  });

  document.querySelectorAll('.ing-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const kw = chip.dataset.keyword || '';
      if (inputBahan) inputBahan.value = kw;
      loadCatalog(selectJenisIkan ? selectJenisIkan.value : '', kw, false);
    });
  });

  /* ========================================================================
     6. MODAL DETAIL BAHAN & LANGKAH MEMASAK (Query 4)
     ======================================================================== */
  const detailModal = document.getElementById('detailModal');
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  const modalTitle = document.getElementById('modalTitle');
  const modalBadges = document.getElementById('modalBadges');
  const modalContent = document.getElementById('modalContent');
  const modalThumbWrap = document.getElementById('modalThumbWrap');
  const modalThumbImg = document.getElementById('modalThumbImg');

  function closeModal() {
    if (!detailModal) return;
    detailModal.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  async function openRecipeDetail(resepUri, judul) {
    if (!detailModal || !modalContent) return;
    detailModal.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    if (modalTitle) modalTitle.textContent = judul || 'Memuat Resep...';
    if (modalThumbWrap) modalThumbWrap.style.display = 'none';
    if (modalBadges) modalBadges.innerHTML = `<span class="modal-tag">Query 4 • ORDER BY ASC(?urutan)</span>`;
    modalContent.innerHTML = `<div style="text-align:center; padding:3rem; font-family:var(--font-mono); font-size:0.86rem;">Mengambil bahan &amp; langkah memasak dari Fuseki...</div>`;

    const params = new URLSearchParams({ action: 'detail' });
    if (resepUri) params.set('resep', resepUri);
    if (judul) params.set('judul', judul);

    try {
      const resp = await fetch(`api.php?${params.toString()}`);
      const data = await resp.json();

      if (!data.ok) {
        modalContent.innerHTML = `<div style="padding:1.25rem; background:#fee2e2; border-radius:10px;">Error: ${escapeHtml(data.error)}</div>`;
        return;
      }

      if (modalTitle) modalTitle.textContent = data.meta?.judul || judul;
      if (modalThumbWrap && modalThumbImg && data.meta?.urlPath && data.meta.urlPath.startsWith('/id/resep/')) {
        modalThumbImg.src = buildRecipePhotoUrl({
          idResep: data.meta.idResep || '',
          urlPath: data.meta.urlPath,
          judul: data.meta.judul || judul,
          namaIkan: data.meta.namaIkan || ''
        }, 0);
        modalThumbImg.alt = data.meta.judul || judul;
        modalThumbWrap.style.display = 'block';
      }
      if (modalBadges) {
        const b = [];
        if (data.meta?.namaIkan) b.push(`<span class="modal-tag" style="background:var(--forest); color:var(--cream);">${escapeHtml(data.meta.namaIkan)}</span>`);
        if (data.meta?.suka !== null && data.meta?.suka !== undefined) b.push(`<span class="modal-tag">♥ ${Number(data.meta.suka).toLocaleString('id-ID')} Suka</span>`);
        if (data.meta?.idResep) b.push(`<span class="modal-tag">idResep: ${escapeHtml(data.meta.idResep)}</span>`);
        if (data.resep_curie) b.push(`<span class="modal-tag">${escapeHtml(data.resep_curie)}</span>`);
        if (data.meta?.urlPath) {
          const safeHref = data.meta.urlPath.startsWith('/') ? `https://cookpad.com${data.meta.urlPath}` : '';
          b.push(safeHref
            ? `<a class="modal-tag" href="${escapeHtml(safeHref)}" target="_blank" rel="noopener" style="text-decoration:none; background:var(--orange); color:#fff;">Sumber Cookpad ↗</a>`
            : `<span class="modal-tag">${escapeHtml(data.meta.urlPath)}</span>`);
        }
        b.push(`<span class="modal-tag">${data.elapsed_ms} ms</span>`);
        modalBadges.innerHTML = b.join('');
      }

      let bahanHtml = '';
      if (data.bahan && data.bahan.length > 0) {
        let lastGrp = null;
        const parts = [];
        data.bahan.forEach((b, i) => {
          const grp = (b.kelompok || '').trim();
          if (grp && grp !== lastGrp) {
            if (lastGrp !== null) parts.push('</ul>');
            parts.push(`<div class="bahan-group-title">${escapeHtml(grp)}</div><ul class="bahan-list">`);
            lastGrp = grp;
          } else if (i === 0) {
            parts.push('<ul class="bahan-list">');
            lastGrp = '';
          }
          parts.push(`<li><label class="bahan-item"><input type="checkbox" onchange="this.closest('.bahan-item').classList.toggle('checked', this.checked)"><span>${escapeHtml(b.teks)}</span></label></li>`);
        });
        parts.push('</ul>');
        bahanHtml = parts.join('');
      } else {
        bahanHtml = '<p class="mono" style="opacity:0.65;">Data bahan tidak ditemukan.</p>';
      }

      const langkahHtml = (data.langkah && data.langkah.length > 0)
        ? `<ol class="langkah-list">${data.langkah.map((l, idx) => `
            <li class="langkah-item">
              <div class="langkah-num">${escapeHtml(l.urutan ?? (idx + 1))}</div>
              <div>${escapeHtml(l.instruksi)}</div>
            </li>`).join('')}</ol>`
        : '<p class="mono" style="opacity:0.65;">Langkah memasak tidak ditemukan.</p>';

      modalContent.innerHTML = `
        <div class="modal-cols">
          <div>
            <h3 class="modal-col-head">Bahan-bahan <span>${data.bahan.length} item</span></h3>
            ${bahanHtml}
          </div>
          <div>
            <h3 class="modal-col-head">Langkah Memasak <span>${data.langkah.length} tahap</span></h3>
            ${langkahHtml}
          </div>
        </div>
        <details class="sparql-drawer">
          <summary><span>Lihat Query 4 SPARQL (ORDER BY ASC(?urutan))</span><span>${data.elapsed_ms} ms</span></summary>
          <pre>${escapeHtml(data.query_bahan)}\n\n# ------------------------------------\n\n${escapeHtml(data.query_langkah)}</pre>
        </details>`;
    } catch (err) {
      modalContent.innerHTML = `<div style="padding:1.25rem;">Error: ${escapeHtml(err.message)}</div>`;
    }
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.js-open-detail');
    if (btn) {
      e.preventDefault();
      openRecipeDetail(btn.dataset.resepUri || '', btn.dataset.judul || '');
    }
  });
  modalCloseBtn?.addEventListener('click', closeModal);
  detailModal?.addEventListener('click', (e) => { if (e.target === detailModal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  /* ========================================================================
     7. HANGING RECEIPTS OWL INFERENCE (Query 5A — 3 Pasang owl:inverseOf)
     ======================================================================== */
  const infPropSelect = document.getElementById('inferencePropSelect');
  const infSelect = document.getElementById('inferenceIkanSelect');
  const infRunBtn = document.getElementById('runInferenceBtn');
  const receiptRow = document.getElementById('receiptRow');
  const infSparqlCode = document.getElementById('inferenceSparqlCode');
  const infElapsedBadge = document.getElementById('inferenceElapsedBadge');

  async function runInferenceTest() {
    if (!receiptRow) return;
    const ikanUri = infSelect ? infSelect.value : '';
    const prop = infPropSelect ? infPropSelect.value : 'digunakanDalamResep';
    receiptRow.style.opacity = '0.45';

    const params = new URLSearchParams({ action: 'inferensi', limit: '8', prop });
    if (ikanUri) params.set('jenis_ikan', ikanUri);

    try {
      const resp = await fetch(`api.php?${params.toString()}`);
      const data = await resp.json();
      if (infSparqlCode) infSparqlCode.textContent = data.query || '';
      if (infElapsedBadge) infElapsedBadge.textContent = `${data.elapsed_ms} ms • ${data.count} triple`;

      if (!data.ok || !data.items || data.items.length === 0) {
        receiptRow.innerHTML = `<div style="grid-column:1/-1; padding:2rem; background:#FFFDF8; border-radius:12px;">${escapeHtml(data.error || 'Hasil inferensi kosong. Pastikan OWL reasoner aktif di Fuseki.')}</div>`;
      } else {
        receiptRow.innerHTML = data.items.map((item, idx) => `
          <article class="hanging-receipt reveal" style="--delay:${idx * 45}ms;">
            <div class="receipt-order">
              <span>TRIPLE #${String(idx + 1).padStart(2, '0')}</span>
              <span>OWL INVERSE</span>
            </div>
            <div class="receipt-subject">${escapeHtml(item.subject_label)}</div>
            <div class="receipt-predicate">${escapeHtml(item.subject_curie)} → ${escapeHtml(item.predicate)}</div>
            <div class="receipt-stars">★★★★★</div>
            <p class="receipt-quote">“${escapeHtml(item.judul)}”</p>
            <div class="receipt-bottom">
              <span>${escapeHtml(item.resep_curie)}</span>
              <button type="button" class="receipt-link js-open-detail"
                data-resep-uri="${escapeHtml(item.resep_uri)}"
                data-judul="${escapeHtml(item.judul)}">Buka →</button>
            </div>
          </article>`).join('');
        observeReveals(receiptRow);
      }
    } catch (err) {
      receiptRow.innerHTML = `<div style="grid-column:1/-1; padding:2rem;">Error: ${escapeHtml(err.message)}</div>`;
    } finally {
      receiptRow.style.opacity = '1';
    }
  }

  infRunBtn?.addEventListener('click', runInferenceTest);
  infSelect?.addEventListener('change', runInferenceTest);
  infPropSelect?.addEventListener('change', runInferenceTest);

  /* ========================================================================
     8. LIVE SPARQL PLAYGROUND (Query 5B + 6 Presets)
     ======================================================================== */
  const PRESETS = {
    q1: `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?ikan ?namaIkan (COUNT(?resep) AS ?totalResep)
WHERE {
  ?resep a ikan:Resep ;
         ikan:menggunakanIkan ?ikan .
  OPTIONAL { ?ikan rdfs:label ?lbl . }
  OPTIONAL { ?ikan ikan:namaIkan ?nm . }
  BIND(COALESCE(?lbl, ?nm, REPLACE(STR(?ikan), "^.*#", "")) AS ?namaIkan)
}
GROUP BY ?ikan ?namaIkan
ORDER BY DESC(?totalResep)`,
    q2: `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?judul ?suka
WHERE {
  ?resep a ikan:Resep ;
         ikan:judulResep ?judul ;
         ikan:menggunakanIkan ikan:jenis_Gurame ;
         ikan:jumlahSuka ?suka .
}
ORDER BY DESC(?suka)
LIMIT 20`,
    q3: `PREFIX ikan: <https://example.org/resep-ikan#>

SELECT DISTINCT ?judul ?namaBahan
WHERE {
  ?bahan ikan:teksBahan ?namaBahan .
  FILTER(CONTAINS(LCASE(STR(?namaBahan)), "kemangi"))
  ?resep a ikan:Resep ;
         ikan:judulResep ?judul ;
         ikan:memilikiBahan ?bahan .
}
LIMIT 25`,
    q4: `PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?judul ?urutan ?instruksi
WHERE {
  ?resep a ikan:Resep ;
         ikan:judulResep ?judul ;
         ikan:memilikiLangkah ?langkah .
  ?langkah ikan:urutanLangkah ?urutan ;
           ikan:teksLangkah ?instruksi .
  FILTER(CONTAINS(LCASE(STR(?judul)), "tongkol bumbu kuning"))
}
ORDER BY ASC(?urutan)`,
    q5: `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX ikan: <https://example.org/resep-ikan#>

SELECT ?jenisIkan ?judul
WHERE {
  ?ikan a ikan:JenisIkan ;
        rdfs:label ?jenisIkan ;
        ikan:digunakanDalamResep ?resep .
  ?resep ikan:judulResep ?judul .
}
LIMIT 25`,
    owl: `PREFIX owl: <http://www.w3.org/2002/07/owl#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

SELECT ?properti ?label ?inversDari
WHERE {
  ?properti a owl:ObjectProperty .
  OPTIONAL { ?properti rdfs:label ?label . }
  OPTIONAL { ?properti owl:inverseOf ?inversDari . }
}`
  };

  const pgForm = document.getElementById('playgroundForm');
  const pgTextarea = document.getElementById('playgroundQuery');
  const pgMeta = document.getElementById('playgroundMeta');
  const pgOutput = document.getElementById('playgroundOutput');
  const toggleJsonBtn = document.getElementById('toggleJsonBtn');

  let lastPgData = null;
  let showJson = false;

  function renderPgResult() {
    if (!pgOutput || !lastPgData) return;
    if (!lastPgData.ok) {
      pgOutput.innerHTML = `<div style="padding:1.2rem; color:#FCA5A5; font-family:var(--font-mono); font-size:0.82rem;">Error: ${escapeHtml(lastPgData.error)}</div>`;
      return;
    }
    if (showJson) {
      pgOutput.innerHTML = `<pre style="padding:1.2rem; max-height:360px; overflow:auto; font-family:var(--font-mono); font-size:0.76rem; color:var(--sage-soft);">${escapeHtml(JSON.stringify(lastPgData.bindings, null, 2))}</pre>`;
      return;
    }
    const vars = lastPgData.vars || [];
    const rows = lastPgData.bindings || [];
    if (rows.length === 0) {
      pgOutput.innerHTML = `<div style="padding:1.2rem; color:var(--sage); font-family:var(--font-mono); font-size:0.82rem;">Query sukses (0 baris).</div>`;
      return;
    }
    const ths = vars.map((v) => `<th>?${escapeHtml(v)}</th>`).join('');
    const trs = rows.map((r) => `<tr>${vars.map((v) => {
      let val = r[v]?.value ?? '—';
      if (val.startsWith('https://example.org/resep-ikan#')) val = 'ikan:' + val.slice(31);
      return `<td>${escapeHtml(val)}</td>`;
    }).join('')}</tr>`).join('');
    pgOutput.innerHTML = `<div class="table-scroll"><table class="sparql-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
  }

  async function runPlayground() {
    if (!pgTextarea || !pgOutput) return;
    const q = pgTextarea.value.trim();
    if (!q) return;
    if (pgMeta) pgMeta.textContent = 'Menjalankan query ke Fuseki...';
    pgOutput.innerHTML = `<div style="padding:1.4rem; text-align:center; font-family:var(--font-mono); font-size:0.82rem; color:var(--sage);">Mengeksekusi SPARQL 1.1...</div>`;
    try {
      const resp = await fetch('api.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body: new URLSearchParams({ action: 'playground', query: q }).toString()
      });
      const data = await resp.json();
      lastPgData = data;
      if (pgMeta) pgMeta.textContent = data.ok ? `Sukses • ${data.count} baris (${data.elapsed_ms} ms)` : `Gagal (${data.elapsed_ms} ms)`;
      renderPgResult();
    } catch (err) {
      if (pgMeta) pgMeta.textContent = 'Error';
      pgOutput.innerHTML = `<div style="padding:1.2rem; color:#FCA5A5;">${escapeHtml(err.message)}</div>`;
    }
  }

  document.querySelectorAll('.preset-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.preset;
      if (PRESETS[k] && pgTextarea) {
        pgTextarea.value = PRESETS[k];
        document.querySelectorAll('.preset-chip').forEach((b) => b.classList.toggle('active', b === btn));
        runPlayground();
      }
    });
  });

  pgForm?.addEventListener('submit', (e) => { e.preventDefault(); runPlayground(); });
  pgTextarea?.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runPlayground(); }
  });
  toggleJsonBtn?.addEventListener('click', () => {
    showJson = !showJson;
    toggleJsonBtn.textContent = showJson ? 'Lihat Tabel' : 'Lihat JSON';
    renderPgResult();
  });
})();
