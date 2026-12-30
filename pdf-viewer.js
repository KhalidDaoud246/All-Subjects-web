import * as pdfjs from './vendor/pdfjs/build/pdf.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdfjs/build/pdf.worker.mjs';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
let doc, page = Math.max(1, Number(params.get('page')) || 1), scale = 1, rotation = 0, task = null, ticket = 0;
let fitMode = 'page';

const NIGHT_KEY = 'waraqa-pdf-night';
function setNightPaper(enabled) {
  document.body.classList.toggle('night-paper', enabled);
  $('nightPaper').classList.toggle('active', enabled);
  try { localStorage.setItem(NIGHT_KEY, enabled ? '1' : '0'); } catch {}
}
try { setNightPaper(localStorage.getItem(NIGHT_KEY) === '1'); } catch {}

function notifyParentPage() {
  if (parent !== window) {
    parent.postMessage({ type: 'waraqa-pdf-page', page }, location.origin);
  }
}

function updateFitButtons() {
  $('fit').classList.toggle('active', fitMode === 'width');
  $('fitPage').classList.toggle('active', fitMode === 'page');
}

async function render(mode = null) {
  if (mode !== null) fitMode = mode;
  updateFitButtons();
  const mine = ++ticket;
  try {
    if (task) {
      task.cancel();
      try { await task.promise; } catch {}
      task = null;
    }
    const p = await doc.getPage(page);
    if (mine !== ticket) return;

    const base = p.getViewport({ scale: 1, rotation });
    const padding = innerWidth <= 600 ? 20 : 40;
    const headerHeight = document.querySelector('header').getBoundingClientRect().height;
    if (fitMode === 'width') {
      scale = Math.min(2.4, Math.max(0.01, (innerWidth - padding) / base.width));
    } else if (fitMode === 'page') {
      const wScale = (innerWidth - padding) / base.width;
      const hScale = (innerHeight - headerHeight - padding) / base.height;
      scale = Math.min(2.4, Math.max(0.01, Math.min(wScale, hScale)));
    }

    const viewport = p.getViewport({ scale, rotation });
    const ratio = Math.min(Math.max(devicePixelRatio || 1, 2), 3);
    const canvas = $('canvas');
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    canvas.style.width = viewport.width + 'px';
    canvas.style.height = viewport.height + 'px';
    canvas.style.cursor = fitMode === 'page' ? 'zoom-in' : 'zoom-out';
    canvas.hidden = false;

    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    task = p.render({
      canvasContext: ctx,
      viewport,
      transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null
    });
    await task.promise;
    if (mine !== ticket) return;

    $('status').hidden = true;
    $('page').value = page;
    $('pageCount').textContent = doc.numPages;
    $('scale').textContent = Math.round(scale * 100) + '%';
    $('prev').disabled = page <= 1;
    $('next').disabled = page >= doc.numPages;
    canvas.dataset.rendered = 'true';
    notifyParentPage();
  } catch (e) {
    if (e.name === 'RenderingCancelledException') return;
    $('status').hidden = false;
    $('status').textContent = 'تعذّرت المعاينة: ' + e.message;
  }
}

try {
  const file = new URL(params.get('file'), location.href);
  if (file.origin !== location.origin) throw Error('مصدر غير مسموح');
  doc = await pdfjs.getDocument({
    url: file.href,
    cMapUrl: './vendor/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: './vendor/pdfjs/standard_fonts/',
    wasmUrl: './vendor/pdfjs/wasm/'
  }).promise;
  $('page').max = doc.numPages;
  page = Math.min(page, doc.numPages);
  await render('page');
} catch (e) {
  $('status').textContent = 'تعذّر فتح الملف: ' + e.message;
}

$('prev').onclick = () => { if (page > 1) { page--; render(); } };
$('next').onclick = () => { if (page < doc.numPages) { page++; render(); } };
$('page').onchange = () => { page = Math.max(1, Math.min(doc.numPages, Number($('page').value) || 1)); render(); };
$('plus').onclick = () => { fitMode = 'manual'; scale = Math.min(4, scale + 0.2); render(); };
$('minus').onclick = () => { fitMode = 'manual'; scale = Math.max(0.05, scale - 0.2); render(); };
$('fit').onclick = () => render('width');
$('fitPage').onclick = () => render('page');
$('rotate').onclick = () => { rotation = (rotation + 90) % 360; render(); };
$('nightPaper').onclick = () => setNightPaper(!document.body.classList.contains('night-paper'));

$('canvas').style.cursor = 'zoom-in';
$('canvas').onclick = () => render(fitMode === 'page' ? 'width' : 'page');

function closePreview() {
  if (parent !== window) parent.postMessage({ type: 'waraqa-close-preview' }, location.origin);
}
document.querySelector('main').addEventListener('click', e => {
  if (e.target.tagName === 'MAIN') closePreview();
});

// Ctrl + Wheel Zoom
document.addEventListener('wheel', e => {
  if (!e.ctrlKey || !doc) return;
  e.preventDefault();
  fitMode = 'manual';
  scale = Math.max(0.15, Math.min(4, scale + (e.deltaY < 0 ? 0.15 : -0.15)));
  render();
}, { passive: false });

// Touch swipe between PDF pages in fitPage mode
let touchStart = null;
document.querySelector('main').addEventListener('touchstart', e => {
  if (fitMode !== 'page' || e.touches.length !== 1) return;
  touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
document.querySelector('main').addEventListener('touchend', e => {
  if (!touchStart || fitMode !== 'page') { touchStart = null; return; }
  const dx = e.changedTouches[0].clientX - touchStart.x;
  const dy = e.changedTouches[0].clientY - touchStart.y;
  touchStart = null;
  if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    if (dx > 0) $('next').click();
    else $('prev').click();
  }
}, { passive: true });

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (doc && fitMode !== 'manual') render(); }, 100);
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closePreview(); return; }
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'ArrowLeft' || e.key === 'PageDown') $('next').click();
  else if (e.key === 'ArrowRight' || e.key === 'PageUp') $('prev').click();
  else if (e.key === '+' || e.key === '=') $('plus').click();
  else if (e.key === '-') $('minus').click();
  else if (e.key.toLowerCase() === 'r') $('rotate').click();
  else if (e.key.toLowerCase() === 'n') $('nightPaper').click();
});
