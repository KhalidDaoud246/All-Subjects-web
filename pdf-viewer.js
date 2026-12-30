import * as pdfjs from './vendor/pdfjs/build/pdf.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdfjs/build/pdf.worker.mjs';

const $ = id => document.getElementById(id);
let doc, page = 1, scale = 1, rotation = 0, task = null, ticket = 0;
let fitMode = 'page';

async function render(mode = null) {
  if (mode !== null) fitMode = mode;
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
    const padding = innerWidth <= 560 ? 20 : 40;
    const headerHeight = document.querySelector('header').getBoundingClientRect().height;
    if (fitMode === 'width') {
      scale = Math.min(2.2, Math.max(0.01, (innerWidth - padding) / base.width));
    } else if (fitMode === 'page') {
      const wScale = (innerWidth - padding) / base.width;
      const hScale = (innerHeight - headerHeight - padding) / base.height;
      scale = Math.min(2.2, Math.max(0.01, Math.min(wScale, hScale)));
    }

    const viewport = p.getViewport({ scale, rotation });
    const ratio = devicePixelRatio || 1;
    const canvas = $('canvas');
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    canvas.style.width = viewport.width + 'px';
    canvas.style.height = viewport.height + 'px';
    canvas.style.cursor = fitMode === 'page' ? 'zoom-in' : 'zoom-out';
    canvas.hidden = false;

    task = p.render({
      canvasContext: canvas.getContext('2d'),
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
  } catch (e) {
    if (e.name === 'RenderingCancelledException') return;
    $('status').hidden = false;
    $('status').textContent = 'تعذّرت المعاينة: ' + e.message;
  }
}

try {
  const file = new URL(new URLSearchParams(location.search).get('file'), location.href);
  if (file.origin !== location.origin) throw Error('مصدر غير مسموح');
  doc = await pdfjs.getDocument({
    url: file.href,
    cMapUrl: './vendor/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: './vendor/pdfjs/standard_fonts/',
    wasmUrl: './vendor/pdfjs/wasm/'
  }).promise;
  $('page').max = doc.numPages;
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

$('canvas').style.cursor = 'zoom-in';
$('canvas').onclick = () => {
  render(fitMode === 'page' ? 'width' : 'page');
};
function closePreview() { if (parent !== window) parent.postMessage({type:'waraqa-close-preview'}, location.origin); }
document.querySelector('main').addEventListener('click', e => { if (e.target.tagName === 'MAIN') closePreview(); });
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(doc&&fitMode!=='manual')render();},100); });

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closePreview(); return; }
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'ArrowLeft' || e.key === 'PageDown') $('next').click();
  else if (e.key === 'ArrowRight' || e.key === 'PageUp') $('prev').click();
  else if (e.key === '+' || e.key === '=') $('plus').click();
  else if (e.key === '-') $('minus').click();
  else if (e.key.toLowerCase() === 'r') $('rotate').click();
});
