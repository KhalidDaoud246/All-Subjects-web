/* Waraqa v3 Application Orchestrator — coordinates modules, views, and events. */
'use strict';

(() => {
  const { $, esc, norm, highlightText, ARCHIVE_SVG, kindClass, toast } = Waraqa.Utils;
  const Store = Waraqa.Store;
  const url = Waraqa.fileUrl;
  const thumbnailService = new Waraqa.Thumbnails();
  const PAGE = 36;
  let pollTimer = null;

  function prepare() {
    const index = Store.setCatalog(Store.data.catalog);
    thumbnailService.configure(index);
  }

  function clearLibraryCounts() {
    for (const id of ['allCount', 'reviewCount', 'subjectCount', 'directoryCount', 'favCount', 'doneCount', 'pdfCount', 'imageCount', 'archiveCount', 'resultSummary']) {
      if ($(id)) $(id).textContent = '';
    }
  }

  function renderHeroResume() {
    const box = $('heroResume');
    if (!box) return;
    const lastId = Store.data.recent[0];
    const f = lastId ? Store.data.index.file(lastId) : null;
    if (!f) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.innerHTML = `<span class="resume-tag">متابعة آخر ورقة</span><strong>${esc(f.subject)} · ${esc(f.title)}</strong><span class="resume-arrow">←</span>`;
    box.onclick = () => {
      navigate('#/subject/' + f.topicId);
      setTimeout(() => Waraqa.Viewer.open(f.id), 45);
    };
  }

  function updateQuickCards() {
    clearLibraryCounts();
    const { favorites, done, recent, index } = Store.data;
    if ($('qaFavSub')) $('qaFavSub').textContent = favorites.size ? 'امتحاناتك المهمة جاهزة للمراجعة' : 'احفظ الامتحانات المهمة هنا';
    if ($('qaDoneSub')) $('qaDoneSub').textContent = done.size ? 'ارجع لما خلّصته وراجع حلولك' : 'علّم على الامتحانات اللي خلّصتها';
    if ($('qaRecentSub')) {
      const last = recent[0] ? index.file(recent[0]) : null;
      $('qaRecentTitle').textContent = last ? 'كمّل مذاكرتك' : 'ابدأ بمادتك';
      $('qaRecentSub').textContent = last ? `${last.subject} · ${last.title}` : 'اختَر المادة وابدأ بأحدث امتحاناتها';
    }
  }

  function initEnvironment() {
    clearLibraryCounts();
    const isLocalHost = ['127.0.0.1', 'localhost'].includes(location.hostname);
    if ($('syncButton')) $('syncButton').hidden = !isLocalHost;

    const years = [...new Set(Store.data.catalog.files.map(f => f.year).filter(Boolean))].sort((a, b) => b - a);
    $('year').innerHTML = '<option value="">كل السنوات</option>' +
      years.map(y => `<option value="${y}">${y}</option>`).join('') +
      '<option value="unknown">سنة غير محددة</option>';

    updateQuickCards();
    renderSidebarSubjects();
    renderHeroResume();
  }

  function renderSidebarSubjects() {
    const q = norm($('subjectSearch').value);
    const { catalog, state, index } = Store.data;
    $('subjects').innerHTML = catalog.topics
      .filter(t => index.meta(t.id).nameNorm.includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'))
      .map(t => {
        const cat = index.meta(t.id).category.id;
        return `<button data-subject="${t.id}" class="${state.subject === t.id ? 'active' : ''}" title="${esc(t.name)}">
          <span class="dot cat-dot-${cat}"></span>
          <span class="side-subject-name">${esc(t.name)}</span>
        </button>`;
      }).join('');
  }

  function renderDirectory() {
    const query = norm($('directorySearch').value);
    const sortBy = $('directorySort').value;
    const { catalog, index, done, dirFilter } = Store.data;

    const topics = catalog.topics
      .filter(t => {
        const meta = index.meta(t.id);
        if (query && !meta.nameNorm.includes(query)) return false;
        if (dirFilter === 'started') return index.files(t.id).some(f => done.has(f.id));
        if (dirFilter !== 'all') return meta.category.id === dirFilter;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'recent') {
          const ay = index.meta(a.id).maxYear || 0;
          const by = index.meta(b.id).maxYear || 0;
          return by - ay || a.name.localeCompare(b.name, 'ar');
        }
        return a.name.localeCompare(b.name, 'ar');
      });

    $('directoryCount').textContent = '';
    $('noSubjects').hidden = topics.length > 0;

    $('subjectCards').innerHTML = topics.map(t => {
      const files = index.files(t.id);
      const meta = index.meta(t.id);
      const kinds = [meta.hasPdf ? 'PDF' : '', meta.hasImg ? 'صور' : '', meta.hasArc ? 'ملفات' : ''].filter(Boolean).join(' · ');
      const doneCount = files.filter(f => done.has(f.id)).length;
      const pct = files.length ? Math.round((doneCount / files.length) * 100) : 0;
      const bar = doneCount ? `<div class="subject-progress-thin" aria-hidden="true"><span style="width:${pct}%"></span></div>` : '';
      const range = meta.minYear ? (meta.minYear === meta.maxYear ? String(meta.maxYear) : `${meta.minYear} — ${meta.maxYear}`) : 'قسم المادة';

      return `<a class="subject-card cat-card-${meta.category.id}" href="#/subject/${t.id}" data-topic-card="${t.id}">
        <div class="subject-card-top">
          <span class="subject-card-icon cat-${meta.category.id}">${meta.category.icon}</span>
          <div class="subject-badges">
            <span class="subject-cat-tag cat-tag-${meta.category.id}">${esc(meta.category.short)}</span>
            ${doneCount ? `<span class="subject-done-pill">✓ ${pct}%</span>` : ''}
          </div>
        </div>
        <h3>${esc(t.name)}</h3>
        <p>${files.length ? (kinds || 'امتحانات ومستندات') : 'بانتظار أول مساهمة'}</p>
        ${bar}
        <div class="subject-card-bottom">
          <span class="year-span">${esc(range)}</span>
          <strong>افتح المادة ←</strong>
        </div>
      </a>`;
    }).join('');
  }

  function renderFileCard(f, words = []) {
    const { favorites, done } = Store.data;
    const isFav = favorites.has(f.id);
    const isDone = done.has(f.id);
    const fileUrl = url(f.path);
    const cachedThumb = f.type === 'pdf' ? thumbnailService.peek(fileUrl) : null;
    const savedPage = f.type === 'pdf' ? Waraqa.Progress.getPdfPage(f.id) : 1;

    const visual = f.type === 'image'
      ? `<img loading="lazy" src="${fileUrl}" alt="${esc(f.title)}">`
      : f.type === 'archive'
        ? `<span class="archive-visual"><span class="archive-icon">${ARCHIVE_SVG}</span><small>ملف مضغوط · اضغط للاستعراض</small></span>`
        : cachedThumb
          ? `<img class="pdf-thumb-img" src="${cachedThumb}" alt="${esc(f.title)}">`
          : `<span class="preview-placeholder pdf-sheet-mockup ${kindClass(f.kind)}">
              <span class="sheet-card">
                <span class="sheet-fold" aria-hidden="true"></span>
                <span class="sheet-head">
                  <span class="sheet-year">${esc(f.yearLabel)}</span>
                  <span class="sheet-pdf-dot">PDF</span>
                </span>
                <span class="sheet-subject">${esc(f.subject)}</span>
                <span class="sheet-kind">${esc(f.kind)}</span>
                <span class="sheet-lines" aria-hidden="true"><i></i><i></i><i></i></span>
              </span>
            </span>`;

    return `<article class="file-card ${isDone ? 'is-done' : ''} ${kindClass(f.kind)}">
      <div class="card-actions-float">
        <button class="favorite ${isFav ? 'saved' : ''}" data-fav="${f.id}" title="${isFav ? 'إزالة من المحفوظات' : 'إضافة إلى المحفوظات'}" aria-label="${isFav ? 'إزالة من المحفوظات' : 'إضافة إلى المحفوظات'}" aria-pressed="${isFav}">${isFav ? '♥' : '♡'}</button>
        <button class="done-toggle ${isDone ? 'checked' : ''}" data-done="${f.id}" title="${isDone ? 'إلغاء علامة المراجعة' : 'تحديد كمُراجَع'}" aria-label="تحديد كمُراجَع" aria-pressed="${isDone}">✓</button>
      </div>
      <button class="card-preview ${f.type} ${cachedThumb ? 'has-thumb' : ''}" data-open="${f.id}" ${f.type === 'pdf' && !cachedThumb ? `data-pdf-url="${fileUrl}"` : ''} aria-label="معاينة ${esc(f.title)}">
        ${visual}
        <span class="type-badge type-${f.type}">${esc((f.extension || '').slice(1).toUpperCase())}</span>
        ${savedPage > 1 ? `<span class="page-resume-badge">ص ${savedPage}</span>` : ''}
        <span class="preview-hint">معاينة الورقة ↗</span>
      </button>
      <div class="card-body">
        <div class="card-body-top">
          <span class="card-subject">${esc(f.subject)}</span>
          ${f.review?.length ? '<span class="review-dot" title="سنة غير مؤكدة على الورقة">◇</span>' : ''}
        </div>
        <button class="card-title" data-open="${f.id}" title="${esc(f.title)}">${highlightText(f.title, words)}</button>
        <div class="card-meta">
          <span class="year-tag">${esc(f.yearLabel)}</span>
          <span class="kind-pill ${kindClass(f.kind)}">${esc(f.kind)}</span>
          <span class="card-open-cta" aria-hidden="true">افتح ←</span>
        </div>
      </div>
    </article>`;
  }

  function renderFileCards(files, words = []) {
    const { state } = Store.data;
    if (!state.subject || !['oldest', 'newest'].includes(state.sort)) {
      return files.map(f => renderFileCard(f, words)).join('');
    }
    let last = null;
    return files.map(f => {
      const key = f.year || 'unknown';
      let heading = '';
      if (last !== key) {
        last = key;
        heading = `<div class="year-heading" id="year-group-${key}">
          <span class="year-pill-marker"></span>
          <h3>${f.year ? 'امتحانات ' + f.year : 'امتحانات بدون سنة محددة'}</h3>
        </div>`;
      }
      return heading + renderFileCard(f, words);
    }).join('');
  }

  function syncKindChips() {
    const currentKind = Store.data.state.kind;
    document.querySelectorAll('[data-kind-chip]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.kindChip === currentKind);
    });
  }

  function renderFiles() {
    const { state, viewMode, index } = Store.data;
    const { list: filtered, words } = Store.computeFiltered();

    const pageSize = state.subject ? Math.max(1, filtered.length) : PAGE;
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.page = Math.min(state.page, pages);
    const start = (state.page - 1) * pageSize;
    const part = filtered.slice(start, start + pageSize);

    const grid = $('fileGrid');
    grid.classList.toggle('list-mode', viewMode === 'list');
    $('viewGridBtn').classList.toggle('active', viewMode === 'grid');
    $('viewListBtn').classList.toggle('active', viewMode === 'list');
    grid.innerHTML = renderFileCards(part, words);
    thumbnailService.observe(grid, viewMode !== 'list');

    $('empty').hidden = filtered.length > 0;
    $('resultSummary').textContent = '';
    $('pageInfo').textContent = `صفحة ${state.page}`;
    $('prevPage').disabled = state.page === 1;
    $('nextPage').disabled = state.page === pages;

    // Year jump bar
    const jumpBar = $('yearJumpBar');
    if (state.subject && ['oldest', 'newest'].includes(state.sort) && filtered.length > 0) {
      const seenYears = [];
      for (const f of filtered) {
        const k = f.year || 'unknown';
        if (!seenYears.includes(k)) seenYears.push(k);
      }
      if (seenYears.length > 1) {
        jumpBar.hidden = false;
        jumpBar.innerHTML = '<span class="jump-label">السنوات:</span>' + seenYears.map(y =>
          `<button type="button" class="year-jump-pill" data-jump-year="${y}">${y === 'unknown' ? 'بدون سنة' : y}</button>`
        ).join('');
      } else {
        jumpBar.hidden = true;
      }
    } else {
      jumpBar.hidden = true;
    }

    const viewNames = {
      all: 'تصفّح المكتبة',
      favorites: 'امتحاناتك المحفوظة',
      done: 'امتحانات تمت مراجعتها',
      recent: 'آخر ما فتحت',
      review: 'امتحانات بدون سنة محددة'
    };
    const subject = index.topic(state.subject);
    $('sectionTitle').textContent = subject ? 'الامتحانات السابقة' : viewNames[state.view];
    $('breadcrumb').textContent = subject?.name || ({
      all: 'كل الملفات',
      favorites: 'المحفوظات',
      done: 'تمت مراجعتها',
      recent: 'آخر ما فتحت',
      review: 'امتحانات بدون سنة'
    }[state.view]);

    $('activeFilter').hidden = state.view !== 'review';
    $('activeFilter').textContent = 'سنة الامتحان غير محددة هنا. عاين أول صفحة؛ قد تجد التاريخ مكتوبًا على الورقة.';
    document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', state.view === b.dataset.view));
    document.querySelectorAll('[data-type]').forEach(b => b.classList.toggle('active', state.type === b.dataset.type));
    syncKindChips();
    renderSidebarSubjects();
  }

  function render() {
    const { state, index, done } = Store.data;
    const home = state.view === 'subjects';

    $('contributeBanner').hidden = !home;
    $('subjectDirectory').hidden = !home;
    document.querySelector('.library').hidden = home;
    document.querySelector('.hero').hidden = !home;
    const statsEl = document.querySelector('.stats');
    if (statsEl) statsEl.hidden = !home;
    document.querySelector('.pagination').hidden = Boolean(state.subject);
    document.body.classList.toggle('subject-page', Boolean(state.subject));

    if (home) {
      Store.data.filtered = [];
      thumbnailService.reset();
      $('fileGrid').innerHTML = '';
      $('breadcrumb').textContent = 'أقسام المواد';
      document.title = 'ورقة | أقسام المواد';
      renderDirectory();
      renderSidebarSubjects();
      renderHeroResume();
      document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === 'subjects'));
      return;
    }

    const scope = state.subject ? index.files(state.subject) : Store.data.catalog.files;
    const years = [...new Set(scope.map(f => f.year).filter(Boolean))].sort((a, b) => b - a);
    $('year').innerHTML = '<option value="">كل السنوات</option>' +
      years.map(y => `<option value="${y}">${y}</option>`).join('') +
      (scope.some(f => !f.year) ? '<option value="unknown">سنة غير محددة</option>' : '');
    $('year').value = state.year;
    clearLibraryCounts();

    const topic = index.topic(state.subject);
    $('subjectSummary').hidden = !topic;
    if (topic) {
      const meta = index.meta(topic.id);
      const doneInTopic = scope.filter(f => done.has(f.id)).length;
      const pct = scope.length ? Math.round((doneInTopic / scope.length) * 100) : 0;
      const range = meta.minYear ? (meta.minYear === meta.maxYear ? String(meta.maxYear) : `${meta.minYear} — ${meta.maxYear}`) : '';

      $('subjectSummary').innerHTML = `
        <div class="subject-summary-main">
          <span class="subject-emblem cat-${meta.category.id}">${meta.category.icon}</span>
          <div class="subject-summary-copy">
            <div class="subject-summary-kicker">
              <span class="subject-cat-tag cat-tag-${meta.category.id}">${esc(meta.category.label)}</span>
              ${range ? `<span class="summary-range">${esc(range)}</span>` : ''}
            </div>
            <h1>${esc(topic.name)}</h1>
            <p>كل امتحانات وحلول وصور هذه المادة مرتّبة من الأحدث للأقدم.</p>
          </div>
        </div>
        <div class="subject-summary-side">
          ${scope.length ? `<div class="subject-progress-box">
            <div class="prog-label"><span>تقدّم المراجعة</span><strong>${pct}%</strong></div>
            <div class="subject-progress-track"><div class="subject-progress-fill" style="width:${pct}%"></div></div>
          </div>` : ''}
          <button type="button" class="subject-contribute-btn" data-contribute data-contribute-topic="${topic.id}">＋ ابعت امتحان للمادة دي</button>
        </div>
      `;
    } else {
      $('subjectSummary').innerHTML = '';
    }

    $('search').placeholder = topic ? 'ابحث داخل ' + topic.name + '…' : 'ابحث في هذه القائمة…';
    renderFiles();
    $('sectionTitle').textContent = topic ? 'الامتحانات السابقة' : $('sectionTitle').textContent;
    document.title = topic ? topic.name + ' | ورقة' : 'ورقة | ' + $('sectionTitle').textContent;
  }

  function navigate(hash) {
    document.body.classList.remove('nav-open');
    if (location.hash === hash) readRoute();
    else location.hash = hash;
  }

  function readRoute() {
    Store.parseHash(location.hash);
    $('search').value = '';
    $('year').value = '';
    $('kind').value = '';
    $('sort').value = Store.defaultSort();
    document.body.classList.remove('nav-open');
    render();
    window.scrollTo(0, 0);
  }

  function reset() {
    Store.resetFilters();
    $('search').value = '';
    $('year').value = '';
    $('kind').value = '';
    $('sort').value = Store.defaultSort();
    render();
  }

  function info(text) {
    $('infoText').textContent = text;
    if (!$('infoDialog').open) $('infoDialog').showModal();
  }

  async function refreshCatalog() {
    const r = await fetch('data/catalog.json?ts=' + Date.now());
    if (!r.ok) throw Error('تعذّر قراءة المكتبة');
    Store.data.catalog = await r.json();
    prepare();
    initEnvironment();
    render();
  }

  function bindEvents() {
    // Grid actions
    $('fileGrid').addEventListener('click', e => {
      const b = e.target.closest('[data-open],[data-fav],[data-done]');
      if (!b) return;
      if (b.dataset.open) {
        Waraqa.Viewer.open(Number(b.dataset.open));
      } else if (b.dataset.fav) {
        Store.toggleFav(Number(b.dataset.fav));
        updateQuickCards();
        Waraqa.Viewer.updateButtons();
        render();
      } else if (b.dataset.done) {
        Store.toggleDone(Number(b.dataset.done));
        updateQuickCards();
        Waraqa.Viewer.updateButtons();
        render();
      }
    });

    // Year jump bar
    $('yearJumpBar').addEventListener('click', e => {
      const b = e.target.closest('[data-jump-year]');
      if (!b) return;
      const target = document.getElementById('year-group-' + b.dataset.jumpYear);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // View mode
    $('viewGridBtn').onclick = () => { Store.setViewMode('grid'); renderFiles(); };
    $('viewListBtn').onclick = () => { Store.setViewMode('list'); renderFiles(); };

    // Directory filters
    document.querySelectorAll('[data-dir-filter]').forEach(b => {
      b.onclick = () => {
        Store.data.dirFilter = b.dataset.dirFilter;
        document.querySelectorAll('[data-dir-filter]').forEach(x => x.classList.toggle('active', x === b));
        renderDirectory();
      };
    });

    // Kind chips
    document.querySelectorAll('[data-kind-chip]').forEach(b => {
      b.onclick = () => {
        Store.data.state.kind = b.dataset.kindChip;
        $('kind').value = b.dataset.kindChip;
        Store.data.state.page = 1;
        render();
      };
    });

    // Navigation
    $('subjects').addEventListener('click', e => {
      const b = e.target.closest('[data-subject]');
      if (b) navigate('#/subject/' + b.dataset.subject);
    });
    document.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => navigate('#/' + b.dataset.view); });
    document.querySelectorAll('[data-type]').forEach(b => {
      b.onclick = () => { Store.data.state.type = b.dataset.type; Store.data.state.page = 1; render(); };
    });

    $('subjectSearch').oninput = renderSidebarSubjects;
    $('directorySearch').oninput = renderDirectory;
    $('directorySort').onchange = renderDirectory;
    $('search').oninput = () => { Store.data.state.q = $('search').value; Store.data.state.page = 1; render(); };
    for (const k of ['year', 'kind', 'sort']) {
      $(k).onchange = () => { Store.data.state[k] = $(k).value; Store.data.state.page = 1; render(); };
    }
    $('reset').onclick = $('emptyReset').onclick = reset;
    $('backToSubjects').onclick = () => navigate('#/subjects');

    for (const [id, delta] of [['prevPage', -1], ['nextPage', 1]]) {
      $(id).onclick = () => {
        Store.data.state.page += delta;
        render();
        document.querySelector('.library').scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    }

    // Mobile nav & Dialog backdrops
    $('menuButton').onclick = () => document.body.classList.add('nav-open');
    $('closeNav').onclick = $('navBackdrop').onclick = () => document.body.classList.remove('nav-open');
    $('closeInfo').onclick = () => $('infoDialog').close();
    for (const dlgId of ['viewer', 'cmdDialog', 'infoDialog', 'progressDialog']) {
      $(dlgId)?.addEventListener('click', e => { if (e.target === $(dlgId)) $(dlgId).close(); });
    }

    // Quick action shortcuts
    $('globalSearchBtn').onclick = $('heroSearchBtn').onclick = () => Waraqa.Search.open();
    $('qaSearch')?.addEventListener('click', () => Waraqa.Search.open());
    $('qaRecent')?.addEventListener('click', () => {
      const last = Store.data.index.recent(Store.data.recent, 1)[0];
      if (last) {
        navigate('#/subject/' + last.topicId);
        setTimeout(() => Waraqa.Viewer.open(last.id), 45);
      } else {
        navigate('#/subjects');
        $('directorySection').scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('directorySearch').focus({ preventScroll: true });
      }
    });
    $('qaFavs')?.addEventListener('click', () => navigate('#/favorites'));
    $('qaDone')?.addEventListener('click', () => navigate('#/done'));

    // Back to top button
    const topBtn = $('backToTop');
    if (topBtn) {
      window.addEventListener('scroll', () => {
        topBtn.classList.toggle('visible', window.scrollY > 420);
      }, { passive: true });
      topBtn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // Progress backup dialog
    window.addEventListener('waraqa-storage-error', () => toast('المتصفح لم يتمكن من حفظ التقدم. نزّل نسخة احتياطية.'));
    $('progressButton').onclick = () => { $('progressStatus').textContent = ''; $('progressDialog').showModal(); };
    $('closeProgress').onclick = () => $('progressDialog').close();
    $('exportProgress').onclick = () => {
      Waraqa.Progress.download(Store.data.catalog.groupId);
      $('progressStatus').textContent = 'تم تجهيز نسخة من محفوظاتك وتقدّمك وآخر ملفات فتحتها.';
    };
    $('importProgress').onclick = () => $('progressFile').click();
    $('progressFile').onchange = async () => {
      const file = $('progressFile').files[0];
      if (!file) return;
      try {
        if (file.size > 2000000) throw Error('الملف أكبر من حجم نسخة التقدم المتوقّع.');
        const data = JSON.parse(await file.text());
        Waraqa.Progress.merge(data, Store.data.catalog.groupId);
        Store.reloadProgress();
        updateQuickCards();
        render();
        $('progressStatus').textContent = 'تم دمج التقدم مع بياناتك الحالية بنجاح.';
      } catch (error) {
        $('progressStatus').textContent = error instanceof SyntaxError ? 'الملف ليس JSON صالحًا. لم تتغير بياناتك.' : error.message;
      } finally {
        $('progressFile').value = '';
      }
    };

    // Local sync button (hidden on public deployments)
    $('syncButton').onclick = async () => {
      if (location.protocol === 'file:') {
        info('افتح الموقع باستخدام START.cmd لتفعيل زر التحديث. التصفح والمعاينة متاحان الآن من القرص.');
        return;
      }
      try {
        const r = await fetch('/api/status');
        if (!r.ok) throw Error('شغّل الموقع باستخدام START.cmd لتفعيل التحديث المحلي.');
        const status = await r.json();
        if (!status.configured) {
          info('المكتبة الحالية جاهزة. التحديث المباشر يحتاج ربط حساب تليجرام مرة واحدة على جهازك.');
          return;
        }
        const response = await fetch('/api/sync', { method: 'POST', headers: { 'X-Update-Token': status.token } });
        const result = await response.json();
        if (!response.ok) { info(result.error); return; }
        $('syncButton').classList.add('working');
        $('syncButton').disabled = true;
        toast('بدأ التحديث. يمكنك متابعة تصفّح المكتبة.');
        clearInterval(pollTimer);
        pollTimer = setInterval(async () => {
          try {
            const s = await (await fetch('/api/status')).json();
            $('syncButton').title = s.message;
            if (!s.running) {
              clearInterval(pollTimer);
              $('syncButton').disabled = false;
              $('syncButton').classList.remove('working');
              if (s.error) info(s.message);
              else { await refreshCatalog(); toast(s.message); }
            }
          } catch {
            clearInterval(pollTimer);
            $('syncButton').disabled = false;
            $('syncButton').classList.remove('working');
            info('انقطع الاتصال بالخادم المحلي. افتح START.cmd ثم أعد المحاولة.');
          }
        }, 1500);
      } catch (e) {
        info(e.message);
      }
    };

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (Waraqa.Submissions?.isBusy()) { e.preventDefault(); return; }
        const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
        if (dialog) { e.preventDefault(); dialog.close(); return; }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        Waraqa.Search.open();
        return;
      }
      const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
      if (e.key === '/' && !inInput && !$('viewer').open && !$('cmdDialog').open) {
        e.preventDefault();
        (Store.data.state.view === 'subjects' ? $('directorySearch') : $('search')).focus();
      }
      if ($('viewer').open && !inInput) {
        const cur = Waraqa.Viewer.getCurrent();
        if (e.key === 'ArrowLeft') $('nextFile').click();
        if (e.key === 'ArrowRight') $('previousFile').click();
        if (e.key.toLowerCase() === 'f') $('viewerFavBtn').click();
        if (e.key.toLowerCase() === 'd') $('viewerDoneBtn').click();
        if (cur?.type === 'image') {
          if (e.key === '+' || e.key === '=') $('zoomIn').click();
          if (e.key === '-') $('zoomOut').click();
          if (e.key === '0') $('zoomReset').click();
          if (e.key.toLowerCase() === 'r') $('rotateImg').click();
        }
      }
    });

    window.addEventListener('hashchange', readRoute);
  }

  async function loadStudentContributions() {
    if (!Waraqa.Submissions?.published) return;
    const contributions = await Waraqa.Submissions.published();
    if (!contributions.length) return;
    const ids = new Set(contributions.map(f => f.id));
    Store.data.catalog.files = [
      ...Store.data.catalog.files.filter(f => !f.contributionId && !ids.has(f.id)),
      ...contributions
    ];
    for (const topic of Store.data.catalog.topics) {
      topic.count = Store.data.catalog.files.filter(f => f.topicId === topic.id).length;
    }
    prepare();
    initEnvironment();
    render();
  }

  // Bootstrap
  prepare();
  Waraqa.Theme.init($('themeButton'));
  Waraqa.Search.init(item => {
    if (item.kind === 'topic') {
      navigate('#/subject/' + item.id);
    } else {
      navigate('#/subject/' + item.topicId);
      setTimeout(() => Waraqa.Viewer.open(item.id), 45);
    }
  });
  Waraqa.Viewer.init({
    onStateChange: () => { updateQuickCards(); renderHeroResume(); },
    onProgressChange: () => { updateQuickCards(); render(); }
  });
  bindEvents();
  initEnvironment();
  readRoute();
  loadStudentContributions();
})();
