'use strict';

let catalog = window.CATALOG;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const url = p => p.split('/').map(encodeURIComponent).join('/');
const norm = s => String(s ?? '')
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u064b-\u065f\u0670]/g, '')
  .replace(/[أإآ]/g, 'ا')
  .replace(/[ىی]/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))
  .replace(/\s+/g, ' ')
  .trim();

const getLocal = Waraqa.Progress.read;
const setLocal = Waraqa.Progress.write;
const defaultSort = () => 'newest';
let catalogIndex = new Waraqa.Catalog(catalog);
const thumbnailService = new Waraqa.Thumbnails();

let favorites = new Set(getLocal('waraqa-favorites', []));
let doneSet = new Set(getLocal('waraqa-done', []));
let recent = getLocal('waraqa-recent', []);
let viewMode = getLocal('waraqa-view-mode', 'grid');
let dirFilter = 'all';
let state = { view: 'subjects', subject: null, type: 'all', q: '', year: '', kind: '', sort: defaultSort(), page: 1 };
let filtered = [];
let viewerIndex = -1;
let current = null;
let zoom = 1;
let imgRotate = 0;
let pollTimer;
let cmdItems = [];
let cmdIndex = 0;

const PAGE = 36;
const nfmt = n => Number(n).toLocaleString('en-US');
const size = n => n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB';

const TOPIC_PALETTES = [
  ['#0d6e5e', 'rgba(13, 110, 94, 0.12)'],
  ['#2563eb', 'rgba(37, 99, 235, 0.12)'],
  ['#b45309', 'rgba(180, 83, 9, 0.12)'],
  ['#7c3aed', 'rgba(124, 58, 237, 0.12)'],
  ['#be123c', 'rgba(190, 18, 60, 0.12)'],
  ['#0369a1', 'rgba(3, 105, 161, 0.12)']
];

const TOPIC_ICONS = {
  code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  math: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M18 6H7l5 6-5 6h11"/></svg>',
  eng: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  biz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  law: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M3 14h4l-2-7-2 7z"/><path d="M17 14h4l-2-7-2 7z"/></svg>',
  lang: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
  general: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>'
};

const ARCHIVE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/></svg>';

function topicTheme(t) {
  const n = norm(t.name);
  let key = 'general';
  if (/برمج|حاسب|خوارزم|بيانات|شبك|ذكاء|نظم|تطوير|ويب|كود/.test(n)) key = 'code';
  else if (/رياض|احصا|جبر|تفاضل|تحليل|معادل/.test(n)) key = 'math';
  else if (/هندس|تصميم|معمار|دوائر|منطق/.test(n)) key = 'eng';
  else if (/ادار|اقتصاد|محاسب|تمويل|تسويق/.test(n)) key = 'biz';
  else if (/قانون|تشريع|اخلاق/.test(n)) key = 'law';
  else if (/انجليز|لغ|ترجم|عرب/.test(n)) key = 'lang';
  return { icon: TOPIC_ICONS[key] };
}

function kindClass(kind) {
  if (kind === 'فاينل') return 'kind-final';
  if (kind === 'ميد ترم') return 'kind-mid';
  if (kind === 'عملي') return 'kind-lab';
  if (kind === 'شفوي') return 'kind-oral';
  return '';
}

function prepare() {
  catalogIndex = new Waraqa.Catalog(catalog);
  thumbnailService.configure(catalogIndex);
  for (const f of catalog.files) {
    f.search = norm([f.subject, f.title, f.caption, f.originalName, f.yearLabel].join(' '));
  }
}

function toast(t) {
  $('toast').textContent = t;
  $('toast').classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $('toast').classList.remove('show'), 3200);
}

function renderHeroResume() {
  const box = $('heroResume');
  if (!box) return;
  const lastId = recent[0];
  const f = lastId ? catalogIndex.file(lastId) : null;
  if (!f) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.innerHTML = `<span>متابعة آخر ملف:</span> <strong>${esc(f.title)}</strong> <span>←</span>`;
  box.onclick = () => {
    navigate('#/subject/' + f.topicId);
    setTimeout(() => selectFile(f.id), 40);
  };
}

function initStats() {
  if ($('allCount')) $('allCount').textContent = '';
  if ($('reviewCount')) $('reviewCount').textContent = '';
  if ($('subjectCount')) $('subjectCount').textContent = '';
  const years = catalog.files.map(f => f.year).filter(Boolean);
  const isLocalHost = ['127.0.0.1', 'localhost'].includes(location.hostname);
  if ($('syncButton')) $('syncButton').hidden = !isLocalHost;
  if ($('pdfCount')) $('pdfCount').textContent = '';
  if ($('imageCount')) $('imageCount').textContent = '';
  if ($('archiveCount')) $('archiveCount').textContent = '';
  $('year').innerHTML = '<option value="">كل السنوات</option>' +
    [...new Set(years)].sort((a, b) => b - a).map(y => `<option value="${y}">${y}</option>`).join('') +
    '<option value="unknown">سنة غير محددة</option>';
  updateCounts();
  renderSubjects();
  renderHeroResume();
  prepareQuickStart();
}

function updateCounts() {
  $('favCount').textContent = '';
  $('doneCount').textContent = '';
  if ($('qaFavSub')) $('qaFavSub').textContent = favorites.size ? 'امتحاناتك المهمة في مكان واحد' : 'احفظ الامتحانات المهمة هنا';
  if ($('qaDoneSub')) $('qaDoneSub').textContent = doneSet.size ? 'ارجع لما خلصته وراجع إجاباتك' : 'علّم على الامتحانات اللي خلصتها';
  if ($('qaRecentSub')) {
    const last = recent[0] ? catalogIndex.file(recent[0]) : null;
    $('qaRecentSub').textContent = last ? last.title : 'ارجع للملفات اللي فتحتها مؤخراً';
  }
}

function renderSubjects() {
  const q = norm($('subjectSearch').value);
  $('subjects').innerHTML = catalog.topics
    .filter(t => norm(t.name).includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'))
    .map(t => `<button data-subject="${t.id}" class="${state.subject === t.id ? 'active' : ''}" title="${esc(t.name)}"><span class="dot"></span><span>${esc(t.name)}</span></button>`)
    .join('');
}

function highlightText(text, words) {
  const matches = words.filter(w => w.length >= 2).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!matches.length) return esc(text);
  const regex = new RegExp('(' + matches.join('|') + ')', 'gi');
  return String(text).split(regex).map((part, i) => i % 2 ? '<mark>' + esc(part) + '</mark>' : esc(part)).join('');
}

function renderFiles() {
  const words = norm(state.q).split(' ').filter(Boolean);
  filtered = catalogIndex.files(state.subject).filter(f =>
    (!state.subject || f.topicId === state.subject) &&
    (state.type === 'all' || f.type === state.type) &&
    (!state.year || (state.year === 'unknown' ? !f.year : f.year === Number(state.year))) &&
    (!state.kind || f.kind === state.kind) &&
    (state.view !== 'favorites' || favorites.has(f.id)) &&
    (state.view !== 'done' || doneSet.has(f.id)) &&
    (state.view !== 'recent' || recent.includes(f.id)) &&
    (state.view !== 'review' || f.review.length) &&
    words.every(w => f.search.includes(w))
  );

  filtered.sort((a, b) => {
    if (state.view === 'recent') return recent.indexOf(a.id) - recent.indexOf(b.id);
    if (state.sort === 'name') return a.title.localeCompare(b.title, 'ar');
    if (state.sort === 'added') return b.date.localeCompare(a.date) || b.id - a.id;
    const ay = a.year ?? (state.sort === 'oldest' ? 9999 : -1);
    const by = b.year ?? (state.sort === 'oldest' ? 9999 : -1);
    return (state.sort === 'oldest' ? ay - by : by - ay) || a.title.localeCompare(b.title, 'ar') || a.id - b.id;
  });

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
  observePdfThumbs();

  $('empty').hidden = filtered.length > 0;
  $('resultSummary').textContent = '';
  $('pageInfo').textContent = `صفحة ${state.page}`;
  $('prevPage').disabled = state.page === 1;
  $('nextPage').disabled = state.page === pages;

  const jumpBar = $('yearJumpBar');
  if (state.subject && ['oldest', 'newest'].includes(state.sort) && filtered.length > 0) {
    const seenYears = [];
    for (const f of filtered) {
      const k = f.year || 'unknown';
      if (!seenYears.includes(k)) seenYears.push(k);
    }
    if (seenYears.length > 1) {
      jumpBar.hidden = false;
      jumpBar.innerHTML = '<span>انتقل إلى سنة:</span>' + seenYears.map(y =>
        `<button type="button" class="year-jump-pill" data-jump-year="${y}">${y === 'unknown' ? 'غير محدد' : y}</button>`
      ).join('');
    } else {
      jumpBar.hidden = true;
    }
  } else {
    jumpBar.hidden = true;
  }

  const viewNames = {
    all: 'تصفّح المكتبة',
    favorites: 'ملفاتك المحفوظة',
    done: 'ملفات تمت مراجعتها',
    recent: 'آخر ما فتحت',
    review: 'ملفات بياناتها غير مكتملة'
  };
  const subject = catalog.topics.find(t => t.id === state.subject);
  $('sectionTitle').textContent = subject ? 'الامتحانات السابقة' : viewNames[state.view];
  $('breadcrumb').textContent = subject?.name || ({
    all: 'كل الملفات',
    favorites: 'المحفوظات',
    done: 'تمت مراجعتها',
    recent: 'آخر ما فتحت',
    review: 'بيانات غير مكتملة'
  }[state.view]);

  $('activeFilter').hidden = state.view !== 'review';
  $('activeFilter').textContent = 'هذه الملفات محفوظة في موادها الصحيحة، لكن السنة أو الوصف يحتاجان مراجعة. تاريخ النشر ليس بالضرورة سنة الامتحان.';
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', state.view === b.dataset.view));
  document.querySelectorAll('[data-type]').forEach(b => b.classList.toggle('active', state.type === b.dataset.type));
  renderSubjects();
}

function card(f, words = []) {
  const isFav = favorites.has(f.id);
  const isDone = doneSet.has(f.id);
  const fileUrl = url(f.path);
  const cachedThumb = f.type === 'pdf' ? thumbnailService.peek(fileUrl) : null;
  const visual = f.type === 'image'
    ? `<img loading="lazy" src="${fileUrl}" alt="${esc(f.title)}">`
    : f.type === 'archive'
      ? `<span class="archive-icon">${ARCHIVE_SVG}</span>`
      : cachedThumb
        ? `<img class="pdf-thumb-img" src="${cachedThumb}" alt="${esc(f.title)}">`
        : `<span class="preview-placeholder">PDF<small>معاينة أول صفحة</small></span>`;

  return `<article class="file-card ${isDone ? 'is-done' : ''}">
    <div class="card-actions-float">
      <button class="favorite ${isFav ? 'saved' : ''}" data-fav="${f.id}" title="${isFav ? 'إزالة من' : 'إضافة إلى'} المحفوظات" aria-label="${isFav ? 'إزالة من' : 'إضافة إلى'} المحفوظات" aria-pressed="${isFav}">${isFav ? '♥' : '♡'}</button>
      <button class="done-toggle ${isDone ? 'checked' : ''}" data-done="${f.id}" title="${isDone ? 'إلغاء علامة المراجعة' : 'تحديد كمُراجَع'}" aria-label="تحديد كمُراجَع" aria-pressed="${isDone}">✓</button>
    </div>
    <button class="card-preview ${f.type} ${cachedThumb ? 'has-thumb' : ''}" data-open="${f.id}" ${f.type === 'pdf' && !cachedThumb ? `data-pdf-url="${fileUrl}"` : ''} aria-label="معاينة ${esc(f.title)}">
      ${visual}
      <span class="type-badge">${esc(f.extension.slice(1).toUpperCase())}</span>
      <span class="preview-hint">معاينة الملف ↗</span>
    </button>
    <div class="card-body">
      <span class="card-subject">${esc(f.subject)}</span>
      <button class="card-title" data-open="${f.id}" title="${esc(f.title)}">${highlightText(f.title, words)}</button>
      <div class="card-meta">
        <span class="year-tag">${esc(f.yearLabel)}</span>
        <span class="kind-pill ${kindClass(f.kind)}">${esc(f.kind)}</span>
        ${f.review.length ? '<span class="review-dot" title="بيانات تحتاج مراجعة">◇</span>' : ''}
      </div>
    </div>
  </article>`;
}

function reset() {
  state = { ...state, type: 'all', q: '', year: '', kind: '', sort: defaultSort(), page: 1 };
  $('search').value = '';
  $('year').value = '';
  $('kind').value = '';
  $('sort').value = defaultSort();
  render();
}

function updateViewerButtons() {
  if (!current) return;
  const isFav = favorites.has(current.id);
  const isDone = doneSet.has(current.id);
  $('viewerFavBtn').classList.toggle('active-fav', isFav);
  $('viewerFavBtn').textContent = isFav ? '♥ محفوظ' : '♡ حفظ';
  $('viewerDoneBtn').classList.toggle('active-done', isDone);
  $('viewerDoneBtn').textContent = isDone ? '✓ تمت المراجعة' : '✓ مراجعة';
}

function selectFile(id) {
  current = catalogIndex.file(id);
  if (!current) return;
  viewerIndex = filtered.findIndex(f => f.id === id);
  recent = [id, ...recent.filter(x => x !== id)].slice(0, 100);
  setLocal('waraqa-recent', recent);
  renderHeroResume();

  $('viewerSubject').textContent = current.subject;
  $('viewerTitle').textContent = current.title;
  $('viewerMeta').textContent = current.extension.toUpperCase().slice(1) + ' · ' + current.yearLabel;
  $('detailsContent').innerHTML = `
    <p>${esc(current.caption || 'لا يوجد وصف إضافي.')}</p>
    ${current.review.map(r => `<p>◇ ${esc(r)}</p>`).join('')}
  `;
  $('previousFile').disabled = viewerIndex <= 0;
  $('nextFile').disabled = viewerIndex < 0 || viewerIndex >= filtered.length - 1;
  updateViewerButtons();
  showPreview(current);
  if (!$('viewer').open) $('viewer').showModal();
}

function applyImageZoom() {
  const img = $('previewImage'), box = $('preview');
  if (!img || !img.naturalWidth) return;
  const sideways = imgRotate % 180 !== 0;
  const width = sideways ? img.naturalHeight : img.naturalWidth;
  const height = sideways ? img.naturalWidth : img.naturalHeight;
  const fit = Math.min((box.clientWidth - 36) / width, (box.clientHeight - 36) / height, 1);
  img.style.transform = imgRotate ? `rotate(${imgRotate}deg)` : '';
  img.style.maxWidth = img.style.maxHeight = 'none';
  img.style.width = Math.max(1,img.naturalWidth * fit * zoom) + 'px';
  img.style.height = 'auto';
  box.classList.toggle('fit-view', zoom === 1);
  box.classList.toggle('pannable', zoom !== 1);
  $('zoomReset').textContent = zoom === 1 ? 'ملاءمة' : Math.round(zoom * 100) + '%';
}
new ResizeObserver(() => applyImageZoom()).observe($('preview'));

function showPreview(f) {
  zoom = 1;
  imgRotate = 0;
  $('download').href = url(f.path);
  $('download').download = f.filename || f.name;
  $('zoomIn').hidden = $('zoomOut').hidden = $('zoomReset').hidden = $('rotateImg').hidden = f.type !== 'image';
  $('preview').classList.remove('pannable', 'panning', 'fit-view');

  if (f.type === 'image') {
    $('preview').classList.add('fit-view');
    $('preview').innerHTML = `<img id="previewImage" draggable="false" src="${url(f.path)}" alt="${esc(f.title || f.name)}">`;
    $('previewImage').onload = applyImageZoom;
    if ($('previewImage').complete) applyImageZoom();
    $('zoomReset').textContent = 'ملاءمة';
  } else if (f.type === 'pdf') {
    $('preview').innerHTML = `<iframe title="معاينة PDF" src="${location.protocol === 'file:' ? url(f.path) + '#view=FitH' : 'pdf-viewer.html?file=' + encodeURIComponent(url(f.path))}"></iframe>`;
  } else if (f.type === 'archive') {
    $('preview').innerHTML = `<div class="archive-list">
      <h3>محتويات الأرشيف</h3>
      <p>اختَر مستندًا لمعاينته</p>
      ${f.children.map((c, i) => `<button data-child="${i}"><span>${esc(c.name)}</span><small>${size(c.size)} · ${c.type.toUpperCase()}</small></button>`).join('')}
      ${f.archiveError ? `<p>تعذّر فك الأرشيف آليًا. يمكنك تنزيل النسخة الأصلية. ${esc(f.archiveError)}</p>` : ''}
    </div>`;
  } else if (f.type === 'text' || ['.txt', '.csv'].includes(f.extension || '')) {
    $('preview').innerHTML = `<iframe title="معاينة المستند" sandbox src="${url(f.path)}"></iframe>`;
  } else {
    $('preview').innerHTML = '<div class="archive-list"><h3>هذا النوع لا يدعم المعاينة المباشرة في المتصفح</h3><p>استخدم تنزيل الملف لفتحه ببرنامجه. ملفات PDF والصور متاحة داخل الصفحة.</p></div>';
  }
}

function toggleFav(id) {
  favorites.has(id) ? favorites.delete(id) : favorites.add(id);
  setLocal('waraqa-favorites', [...favorites]);
  updateCounts();
  updateViewerButtons();
  render();
}

function toggleDone(id) {
  doneSet.has(id) ? doneSet.delete(id) : doneSet.add(id);
  setLocal('waraqa-done', [...doneSet]);
  updateCounts();
  updateViewerButtons();
  render();
}

$('fileGrid').addEventListener('click', e => {
  const b = e.target.closest('[data-open],[data-fav],[data-done]');
  if (!b) return;
  if (b.dataset.open) selectFile(Number(b.dataset.open));
  else if (b.dataset.fav) toggleFav(Number(b.dataset.fav));
  else if (b.dataset.done) toggleDone(Number(b.dataset.done));
});

$('viewerFavBtn').onclick = () => { if (current) toggleFav(current.id); };
$('viewerDoneBtn').onclick = () => { if (current) toggleDone(current.id); };
$('viewerExpandBtn').onclick = () => $('viewer').classList.toggle('expanded');

$('yearJumpBar').addEventListener('click', e => {
  const b = e.target.closest('[data-jump-year]');
  if (!b) return;
  const target = document.getElementById('year-group-' + b.dataset.jumpYear);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

$('viewGridBtn').onclick = () => { viewMode = 'grid'; setLocal('waraqa-view-mode', 'grid'); renderFiles(); };
$('viewListBtn').onclick = () => { viewMode = 'list'; setLocal('waraqa-view-mode', 'list'); renderFiles(); };

document.querySelectorAll('[data-dir-filter]').forEach(b => {
  b.onclick = () => {
    dirFilter = b.dataset.dirFilter;
    document.querySelectorAll('[data-dir-filter]').forEach(x => x.classList.toggle('active', x === b));
    renderDirectory();
  };
});

$('subjects').addEventListener('click', e => {
  const b = e.target.closest('[data-subject]');
  if (b) navigate('#/subject/' + b.dataset.subject);
});

document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => navigate('#/' + b.dataset.view));
document.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { state.type = b.dataset.type; state.page = 1; render(); });

$('subjectSearch').oninput = renderSubjects;
$('search').oninput = () => { state.q = $('search').value; state.page = 1; render(); };
for (const k of ['year', 'kind', 'sort']) {
  $(k).onchange = () => { state[k] = $(k).value; state.page = 1; render(); };
}
$('reset').onclick = $('emptyReset').onclick = reset;

for (const [id, delta] of [['prevPage', -1], ['nextPage', 1]]) {
  $(id).onclick = () => {
    state.page += delta;
    render();
    document.querySelector('.library').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
}

function applyTheme(next) {
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('waraqa-theme', next); } catch {}
  $('themeButton').textContent = next === 'dark' ? '☀' : '☾';
}

$('themeButton').onclick = async () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!document.startViewTransition || reduced) {
    document.documentElement.classList.add('theme-animating');
    applyTheme(next);
    setTimeout(() => document.documentElement.classList.remove('theme-animating'), 380);
    return;
  }

  const rect = $('themeButton').getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const endRadius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

  const transition = document.startViewTransition(() => applyTheme(next));
  try {
    await transition.ready;
    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${endRadius}px at ${x}px ${y}px)`
        ]
      },
      {
        duration: 480,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        pseudoElement: '::view-transition-new(root)'
      }
    );
  } catch {}
};

$('menuButton').onclick = () => document.body.classList.add('nav-open');
$('closeNav').onclick = $('navBackdrop').onclick = () => document.body.classList.remove('nav-open');
$('closeViewer').onclick = () => $('viewer').close();
$('viewer').addEventListener('close', () => { $('preview').innerHTML = ''; $('viewer').classList.remove('expanded'); });
$('closeInfo').onclick = () => $('infoDialog').close();
$('previousFile').onclick = () => { if (viewerIndex > 0) selectFile(filtered[viewerIndex - 1].id); };
$('nextFile').onclick = () => { if (viewerIndex < filtered.length - 1) selectFile(filtered[viewerIndex + 1].id); };

$('preview').onclick = e => {
  const b = e.target.closest('[data-child]');
  if (b) {
    const child = current.children[Number(b.dataset.child)];
    showPreview(child);
    $('viewerTitle').textContent = child.name;
    const back = document.createElement('button');
    back.textContent = '→ الرجوع إلى محتويات الأرشيف';
    back.className = 'download-button';
    back.style = 'position:absolute;top:12px;right:20px;z-index:3';
    back.onclick = () => selectFile(current.id);
    $('preview').append(back);
  }
};

// Image Zoom, Rotate, Click-to-Zoom, Drag-to-Pan & Click-outside-to-close
for (const [id, delta] of [['zoomIn', 0.25], ['zoomOut', -0.25]]) {
  $(id).onclick = () => {
    zoom = Math.max(0.5, Math.min(4, zoom + delta));
    applyImageZoom();
  };
}
$('zoomReset').onclick = () => { zoom = 1; applyImageZoom(); };
$('rotateImg').onclick = () => { imgRotate = (imgRotate + 90) % 360; applyImageZoom(); };

let panState = null;
let didPan = false;
$('preview').addEventListener('mousedown', e => {
  didPan = false;
  if (zoom <= 1 || e.target.id !== 'previewImage') return;
  panState = { x: e.clientX, y: e.clientY, left: $('preview').scrollLeft, top: $('preview').scrollTop };
  $('preview').classList.add('panning');
});
window.addEventListener('mousemove', e => {
  if (!panState) return;
  if (Math.abs(e.clientX - panState.x) > 4 || Math.abs(e.clientY - panState.y) > 4) didPan = true;
  $('preview').scrollLeft = panState.left - (e.clientX - panState.x);
  $('preview').scrollTop = panState.top - (e.clientY - panState.y);
});
window.addEventListener('mouseup', () => {
  if (panState) {
    panState = null;
    $('preview').classList.remove('panning');
  }
});

$('preview').addEventListener('click', e => {
  if (e.target.id === 'previewImage') {
    if (didPan) { didPan = false; return; }
    zoom = zoom === 1 ? 1.75 : 1;
    applyImageZoom();
    return;
  }
  if (e.target === $('preview') && current?.type === 'image') {
    $('viewer').close();
  }
});

for (const dlgId of ['viewer', 'cmdDialog', 'infoDialog']) {
  $(dlgId).addEventListener('click', e => {
    if (e.target === $(dlgId)) $(dlgId).close();
  });
}

// Command Palette (Ctrl+K)
function openCmd() {
  if (!$('cmdDialog').open) $('cmdDialog').showModal();
  $('cmdInput').value = '';
  renderCmd('');
  $('cmdInput').focus();
}

function renderCmd(raw) {
  const q = norm(raw);
  const words = q.split(' ').filter(Boolean);
  const topics = catalog.topics
    .filter(t => !words.length || words.every(w => norm(t.name).includes(w)))
    .slice(0, 5);
  const files = q
    ? catalog.files.filter(f => words.every(w => f.search.includes(w))).slice(0, 12)
    : catalogIndex.recent(recent, 6);

  cmdItems = [];
  let html = '';
  if (topics.length) {
    html += '<div class="cmd-group-title">المواد الدراسية</div>';
    for (const t of topics) {
      const idx = cmdItems.length;
      cmdItems.push({ kind: 'topic', id: t.id });
      html += `<button type="button" class="cmd-item ${idx === 0 ? 'selected' : ''}" data-cmd-idx="${idx}"><span>${esc(t.name)}</span><span class="cmd-item-sub">قسم المادة</span></button>`;
    }
  }
  if (files.length) {
    html += `<div class="cmd-group-title">${q ? 'الملفات المطابقة' : 'آخر ما فتحت'}</div>`;
    for (const f of files) {
      const idx = cmdItems.length;
      cmdItems.push({ kind: 'file', id: f.id, topicId: f.topicId });
      html += `<button type="button" class="cmd-item ${idx === 0 ? 'selected' : ''}" data-cmd-idx="${idx}"><span>${esc(f.title)}</span><span class="cmd-item-sub">${esc(f.subject)} · ${esc(f.yearLabel)}</span></button>`;
    }
  }
  if (!cmdItems.length) {
    html = '<p class="empty" style="padding:24px">لا توجد نتائج مطابقة.</p>';
  }
  cmdIndex = 0;
  $('cmdResults').innerHTML = html;
}

function execCmd(item) {
  if (!item) return;
  $('cmdDialog').close();
  if (item.kind === 'topic') {
    navigate('#/subject/' + item.id);
  } else {
    navigate('#/subject/' + item.topicId);
    setTimeout(() => selectFile(item.id), 40);
  }
}

$('globalSearchBtn').onclick = $('heroSearchBtn').onclick = openCmd;
$('closeCmd').onclick = () => $('cmdDialog').close();
$('cmdInput').oninput = () => renderCmd($('cmdInput').value);
$('cmdResults').onclick = e => {
  const b = e.target.closest('[data-cmd-idx]');
  if (b) execCmd(cmdItems[Number(b.dataset.cmdIdx)]);
};
$('cmdInput').addEventListener('keydown', e => {
  if (!cmdItems.length) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    cmdIndex = (cmdIndex + 1) % cmdItems.length;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    cmdIndex = (cmdIndex - 1 + cmdItems.length) % cmdItems.length;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    execCmd(cmdItems[cmdIndex]);
    return;
  } else return;
  $('cmdResults').querySelectorAll('.cmd-item').forEach((el, i) => {
    el.classList.toggle('selected', i === cmdIndex);
    if (i === cmdIndex) el.scrollIntoView({ block: 'nearest' });
  });
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (dialog) { e.preventDefault(); dialog.close(); return; }
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openCmd();
    return;
  }
  const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
  if (e.key === '/' && !inInput && !$('viewer').open && !$('cmdDialog').open) {
    e.preventDefault();
    (state.view === 'subjects' ? $('directorySearch') : $('search')).focus();
  }
  if ($('viewer').open && !inInput) {
    if (e.key === 'ArrowLeft') $('nextFile').click();
    if (e.key === 'ArrowRight') $('previousFile').click();
    if (e.key.toLowerCase() === 'f') $('viewerFavBtn').click();
    if (e.key.toLowerCase() === 'd') $('viewerDoneBtn').click();
    if (current?.type === 'image') {
      if (e.key === '+' || e.key === '=') $('zoomIn').click();
      if (e.key === '-') $('zoomOut').click();
      if (e.key === '0') $('zoomReset').click();
      if (e.key.toLowerCase() === 'r') $('rotateImg').click();
    }
  }
});

async function refreshCatalog() {
  const r = await fetch('data/catalog.json?ts=' + Date.now());
  if (!r.ok) throw Error('تعذّر قراءة المكتبة');
  catalog = await r.json();
  prepare();
  initStats();
  render();
}

function info(t) {
  $('infoText').textContent = t;
  if (!$('infoDialog').open) $('infoDialog').showModal();
}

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

// Material sections are the primary navigation. File filters never change sections.
function navigate(hash) {
  document.body.classList.remove('nav-open');
  if (location.hash === hash) readRoute();
  else location.hash = hash;
}

function readRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const topic = parts[0] === 'subject' ? catalog.topics.find(t => t.id === Number(parts[1])) : null;
  state = {
    view: topic ? 'all' : (['favorites', 'done', 'recent', 'review'].includes(parts[0]) ? parts[0] : 'subjects'),
    subject: topic?.id || null,
    type: 'all',
    q: '',
    year: '',
    kind: '',
    sort: defaultSort(),
    page: 1
  };
  $('search').value = '';
  $('year').value = '';
  $('kind').value = '';
  $('sort').value = defaultSort();
  document.body.classList.remove('nav-open');
  render();
  window.scrollTo(0, 0);
}

function renderDirectory() {
  const query = norm($('directorySearch').value);
  const sortBy = $('directorySort').value;
  const topics = catalog.topics
    .filter(t => {
      if (!norm(t.name).includes(query)) return false;
      if (dirFilter === 'started') {
        return catalogIndex.files(t.id).some(f => doneSet.has(f.id));
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'recent') {
        const newest = t => Math.max(0, ...catalogIndex.files(t.id).map(f => f.year || 0));
        return newest(b) - newest(a) || a.name.localeCompare(b.name, 'ar');
      }
      return a.name.localeCompare(b.name, 'ar');
    });

  $('directoryCount').textContent = '';
  $('noSubjects').hidden = topics.length > 0;

  $('subjectCards').innerHTML = topics.map(t => {
    const files = catalogIndex.files(t.id);
    const years = files.map(f => f.year).filter(Boolean);
    const hasPdf = files.some(f => f.type === 'pdf');
    const hasImg = files.some(f => f.type === 'image');
    const hasArc = files.some(f => f.type === 'archive');
    const kinds = [hasPdf ? 'PDF' : '', hasImg ? 'صور' : '', hasArc ? 'ملفات' : ''].filter(Boolean).join(' · ');
    const doneCount = files.filter(f => doneSet.has(f.id)).length;
    const pct = files.length ? Math.round((doneCount / files.length) * 100) : 0;
    const theme = topicTheme(t);
    const bar = doneCount ? `<div class="subject-progress-thin" aria-hidden="true"><span style="width:${pct}%"></span></div>` : '';

    return `<a class="subject-card" href="#/subject/${t.id}" data-topic-card="${t.id}">
      <div class="subject-card-top">
        <span class="subject-card-icon">${theme.icon}</span>
        <div class="subject-badges">
          ${doneCount ? `<span class="subject-done-pill">✓ ${pct}%</span>` : ''}
        </div>
      </div>
      <h3>${esc(t.name)}</h3>
      <p>${files.length ? (kinds || 'امتحانات ومستندات') : 'لا توجد مرفقات حالياً'}</p>
      ${bar}
      <div class="subject-card-bottom">
        <span>${years.length ? Math.min(...years) + ' — ' + Math.max(...years) : 'قسم المادة'}</span>
        <strong>افتح المادة ←</strong>
      </div>
    </a>`;
  }).join('');
}

function renderFileCards(files, words = []) {
  if (!state.subject || !['oldest', 'newest'].includes(state.sort)) {
    return files.map(f => card(f, words)).join('');
  }
  let last = null;
  return files.map(f => {
    const key = f.year || 'unknown';
    let heading = '';
    if (last !== key) {
      last = key;
      heading = `<div class="year-heading" id="year-group-${key}"><h3>${f.year ? 'امتحانات ' + f.year : 'ملفات بدون سنة محددة'}</h3></div>`;
    }
    return heading + card(f, words);
  }).join('');
}

function render() {
  const home = state.view === 'subjects';
  $('subjectDirectory').hidden = !home;
  document.querySelector('.library').hidden = home;
  document.querySelector('.hero').hidden = !home;
  const statsEl = document.querySelector('.stats');
  if (statsEl) statsEl.hidden = !home;
  document.querySelector('.pagination').hidden = Boolean(state.subject);
  document.body.classList.toggle('subject-page', Boolean(state.subject));

  if (home) {
    filtered = [];
    thumbnailService.reset();
    $('fileGrid').innerHTML = '';
    $('breadcrumb').textContent = 'أقسام المواد';
    document.title = 'ورقة | أقسام المواد';
    renderDirectory();
    renderSubjects();
    renderHeroResume();
    document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === 'subjects'));
    return;
  }

  const scope = state.subject ? catalogIndex.files(state.subject) : catalog.files;
  const years = [...new Set(scope.map(f => f.year).filter(Boolean))].sort((a, b) => b - a);
  $('year').innerHTML = '<option value="">كل السنوات</option>' +
    years.map(y => `<option value="${y}">${y}</option>`).join('') +
    (scope.some(f => !f.year) ? '<option value="unknown">سنة غير محددة</option>' : '');
  $('year').value = state.year;

  for (const [id, type] of [['pdfCount', 'pdf'], ['imageCount', 'image'], ['archiveCount', 'archive']]) {
    if ($(id)) $(id).textContent = '';
  }

  const topic = catalog.topics.find(t => t.id === state.subject);
  $('subjectSummary').hidden = !topic;
  if (topic) {
    const theme = topicTheme(topic);
    const doneInTopic = scope.filter(f => doneSet.has(f.id)).length;
    const pct = scope.length ? Math.round((doneInTopic / scope.length) * 100) : 0;
    $('subjectSummary').innerHTML = `
      <div class="subject-summary-main">
        <span class="subject-emblem">${theme.icon}</span>
        <div>
          <div class="eyebrow subtle">قسم المادة</div>
          <h1>${esc(topic.name)}</h1>
          <p>كل امتحانات وحلول وصور هذه المادة${years.length ? ' · ' + Math.min(...years) + ' — ' + Math.max(...years) : ''}</p>
        </div>
      </div>
      ${scope.length ? `<div class="subject-progress-box">
        <div class="prog-label"><span>تقدّم المراجعة</span><span>${pct}%</span></div>
        <div class="subject-progress-track"><div class="subject-progress-fill" style="width:${pct}%"></div></div>
      </div>` : ''}
    `;
  } else {
    $('subjectSummary').innerHTML = '';
  }

  $('search').placeholder = topic ? 'ابحث داخل ' + topic.name + '…' : 'ابحث في هذه القائمة…';
  renderFiles();
  $('sectionTitle').textContent = topic ? 'الامتحانات السابقة' : $('sectionTitle').textContent;
  document.title = topic ? topic.name + ' | ورقة' : 'ورقة | ' + $('sectionTitle').textContent;
}

$('directorySearch').oninput = renderDirectory;
$('directorySort').onchange = renderDirectory;
$('backToSubjects').onclick = () => navigate('#/subjects');
if ($('qaSearch')) $('qaSearch').onclick = openCmd;
if ($('qaRecent')) $('qaRecent').onclick = () => navigate('#/recent');
if ($('qaFavs')) $('qaFavs').onclick = () => navigate('#/favorites');
if ($('qaDone')) $('qaDone').onclick = () => navigate('#/done');
window.addEventListener('hashchange', readRoute);

function observePdfThumbs() { thumbnailService.observe($('fileGrid'), viewMode !== 'list'); }

prepare();
initStats();
readRoute();
$('themeButton').textContent = document.documentElement.dataset.theme === 'dark' ? '☀' : '☾';

// A direct path from subject + exam type to the newest matching exams.
function prepareQuickStart() {
  const selected = $('quickSubject').value;
  $('quickSubject').innerHTML = '<option value="">اختَر المادة اللي هتذاكرها</option>' +
    [...catalog.topics].sort((a,b)=>a.name.localeCompare(b.name,'ar'))
      .map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('');
  $('quickSubject').value = selected;
}
$('quickStart').onsubmit = e => {
  e.preventDefault();
  const id = Number($('quickSubject').value);
  if (!catalog.topics.some(t=>t.id===id)) return;
  const kind = $('quickKind').value;
  const route = '#/subject/' + id;
  history.pushState(null, '', route);
  readRoute();
  state.kind = kind;
  $('kind').value = kind;
  renderFiles();
};
window.addEventListener('waraqa-storage-error',()=>toast('المتصفح لم يتمكن من حفظ التقدم. نزّل نسخة احتياطية.'));
$('progressButton').onclick=()=>{$('progressStatus').textContent='';$('progressDialog').showModal();};
$('closeProgress').onclick=()=>$('progressDialog').close();
$('exportProgress').onclick=()=>{Waraqa.Progress.download(catalog.groupId);$('progressStatus').textContent='تم تجهيز نسخة من محفوظاتك وتقدّمك وآخر ملفات فتحتها.';};
$('importProgress').onclick=()=>$('progressFile').click();
$('progressFile').onchange=async()=>{
  const file=$('progressFile').files[0];if(!file)return;
  try{
    if(file.size>2000000)throw Error('الملف أكبر من حجم نسخة التقدم المتوقّع.');
    const data=JSON.parse(await file.text());
    Waraqa.Progress.merge(data,catalog.groupId);
    favorites=new Set(getLocal('waraqa-favorites',[]));doneSet=new Set(getLocal('waraqa-done',[]));recent=getLocal('waraqa-recent',[]);viewMode=getLocal('waraqa-view-mode','grid');
    updateCounts();render();$('progressStatus').textContent='تم دمج التقدم مع بياناتك الحالية بنجاح.';
  }catch(error){$('progressStatus').textContent=error instanceof SyntaxError?'الملف ليس JSON صالحًا. لم تتغير بياناتك.':error.message;}
  finally{$('progressFile').value='';}
};

// Only the active, same-origin PDF frame may request closing the preview.
window.addEventListener('message', event => {
  const frame = $('preview').querySelector('iframe');
  if (frame && event.source === frame.contentWindow && event.origin === location.origin && event.data?.type === 'waraqa-close-preview') $('viewer').close();
});
