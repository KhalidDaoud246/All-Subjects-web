/* Study-grade file previewer: Image fit/zoom/pan/rotate, PDF viewer with page memory, Archive viewer, Swipe nav, and Study with AI helper. */
window.Waraqa = window.Waraqa || {};

Waraqa.Viewer = (() => {
  const { $, esc, formatSize, toast } = Waraqa.Utils;
  const url = Waraqa.fileUrl;

  let current = null;
  let viewerIndex = -1;
  let zoom = 1;
  let imgRotate = 0;
  let panState = null;
  let didPan = false;
  let touchStart = null;
  let callbacks = {};

  function getCurrent() { return current; }

  function updateButtons() {
    if (!current) return;
    const { favorites, done } = Waraqa.Store.data;
    const isFav = favorites.has(current.id);
    const isDone = done.has(current.id);
    $('viewerFavBtn').classList.toggle('active-fav', isFav);
    $('viewerFavBtn').textContent = isFav ? '♥ محفوظ' : '♡ حفظ';
    $('viewerDoneBtn').classList.toggle('active-done', isDone);
    $('viewerDoneBtn').textContent = isDone ? '✓ تمت المراجعة' : '✓ مراجعة';
  }

  function buildAiPrompt(f) {
    const yearTxt = f.year ? `لعام ${f.year}` : '';
    const kindTxt = f.kind && f.kind !== 'مستند' ? `(${f.kind})` : '';
    return `أنا طالب جامعي وبذاكر امتحان مادة "${f.subject}" ${kindTxt} ${yearTxt} بعنوان "${f.title}".\nسأرفق لك ورقة الامتحان الآن.\nمحتاج منك:\n1) شرح وحل الأسئلة خطوة بخطوة بطريقة واضحة ومبسطة باللغة العربية مع الحفاظ على المصطلحات العلمية والرموز الرياضية.\n2) توضيح أهم القوانين والأفكار المتكررة في الامتحان ده.\n3) تنبيهي لأي خدع أو أخطاء شائعة في الحل.`;
  }

  function closeAiMenu() {
    const menu = $('aiStudyMenu');
    if (menu) menu.hidden = true;
  }

  function applyImageZoom() {
    const img = $('previewImage');
    const box = $('preview');
    if (!img || !img.naturalWidth) return;
    const sideways = imgRotate % 180 !== 0;
    const width = sideways ? img.naturalHeight : img.naturalWidth;
    const height = sideways ? img.naturalWidth : img.naturalHeight;
    const fit = Math.min((box.clientWidth - 36) / width, (box.clientHeight - 36) / height, 1);
    img.style.transform = imgRotate ? `rotate(${imgRotate}deg)` : '';
    img.style.maxWidth = img.style.maxHeight = 'none';
    img.style.width = Math.max(1, img.naturalWidth * fit * zoom) + 'px';
    img.style.height = 'auto';
    box.classList.toggle('fit-view', zoom === 1);
    box.classList.toggle('pannable', zoom !== 1);
    $('zoomReset').textContent = zoom === 1 ? 'ملاءمة' : Math.round(zoom * 100) + '%';
  }

  function showPreview(f) {
    zoom = 1;
    imgRotate = 0;
    closeAiMenu();
    $('download').href = url(f.path);
    $('download').download = f.filename || f.name;
    const isImage = f.type === 'image';
    $('zoomIn').hidden = $('zoomOut').hidden = $('zoomReset').hidden = $('rotateImg').hidden = !isImage;
    $('preview').classList.remove('pannable', 'panning', 'fit-view');

    if (isImage) {
      $('preview').classList.add('fit-view');
      $('preview').innerHTML = `<img id="previewImage" draggable="false" src="${url(f.path)}" alt="${esc(f.title || f.name)}">`;
      $('previewImage').onload = applyImageZoom;
      if ($('previewImage').complete) applyImageZoom();
      $('zoomReset').textContent = 'ملاءمة';
    } else if (f.type === 'pdf') {
      if (location.protocol === 'file:') {
        $('preview').innerHTML = `<iframe title="معاينة PDF" src="${url(f.path)}#view=FitH"></iframe>`;
      } else {
        const savedPage = f.id ? Waraqa.Progress.getPdfPage(f.id) : 1;
        const qs = new URLSearchParams({
          file: url(f.path),
          id: String(f.id || ''),
          page: String(savedPage)
        });
        $('preview').innerHTML = `<iframe title="معاينة PDF" src="pdf-viewer.html?${qs.toString()}"></iframe>`;
      }
    } else if (f.type === 'archive') {
      $('preview').innerHTML = `<div class="archive-list">
        <h3>محتويات الأرشيف</h3>
        <p>اختَر مستندًا لمعاينته مباشرة داخل الصفحة</p>
        ${(f.children || []).map((c, i) => `<button data-child="${i}"><span>${esc(c.name)}</span><small>${formatSize(c.size)} · ${esc((c.type || '').toUpperCase())}</small></button>`).join('')}
        ${f.archiveError ? `<p class="archive-err">تعذّر فك الأرشيف آليًا. يمكنك تنزيل النسخة الأصلية. ${esc(f.archiveError)}</p>` : ''}
      </div>`;
    } else if (f.type === 'text' || ['.txt', '.csv'].includes(f.extension || '')) {
      $('preview').innerHTML = `<iframe title="معاينة المستند" sandbox src="${url(f.path)}"></iframe>`;
    } else {
      $('preview').innerHTML = '<div class="archive-list"><h3>هذا النوع لا يدعم المعاينة المباشرة في المتصفح</h3><p>استخدم تنزيل الملف لفتحه ببرنامجه. ملفات PDF والصور متاحة داخل الصفحة.</p></div>';
    }
  }

  function open(id) {
    const store = Waraqa.Store.data;
    const file = store.index.file(id);
    if (!file) return;
    current = file;
    viewerIndex = store.filtered.findIndex(f => f.id === id);
    Waraqa.Store.recordRecent(id);
    callbacks.onStateChange?.();

    $('viewerSubject').textContent = current.subject;
    $('viewerTitle').textContent = current.title;
    $('viewerMeta').textContent = [
      (current.extension || '').toUpperCase().slice(1),
      current.yearLabel,
      current.kind && current.kind !== 'مستند' ? current.kind : ''
    ].filter(Boolean).join(' · ');

    $('detailsContent').innerHTML = `
      <p>${esc(current.caption || 'لا يوجد وصف إضافي لهذا الامتحان.')}</p>
      ${(current.review || []).map(r => `<p class="detail-note">◇ ${esc(r)}</p>`).join('')}
    `;

    $('previousFile').disabled = viewerIndex <= 0;
    $('nextFile').disabled = viewerIndex < 0 || viewerIndex >= store.filtered.length - 1;
    updateButtons();
    showPreview(current);
    if (!$('viewer').open) $('viewer').showModal();
  }

  function init(cbs = {}) {
    callbacks = cbs;
    new ResizeObserver(() => applyImageZoom()).observe($('preview'));

    $('closeViewer').onclick = () => $('viewer').close();
    $('viewer').addEventListener('close', () => {
      closeAiMenu();
      $('preview').innerHTML = '';
      $('viewer').classList.remove('expanded');
    });

    $('viewerFavBtn').onclick = () => {
      if (!current) return;
      Waraqa.Store.toggleFav(current.id);
      updateButtons();
      callbacks.onProgressChange?.();
    };

    $('viewerDoneBtn').onclick = () => {
      if (!current) return;
      Waraqa.Store.toggleDone(current.id);
      updateButtons();
      callbacks.onProgressChange?.();
    };

    $('viewerExpandBtn').onclick = () => {
      $('viewer').classList.toggle('expanded');
      setTimeout(applyImageZoom, 60);
    };

    $('previousFile').onclick = () => {
      const list = Waraqa.Store.data.filtered;
      if (viewerIndex > 0) open(list[viewerIndex - 1].id);
    };

    $('nextFile').onclick = () => {
      const list = Waraqa.Store.data.filtered;
      if (viewerIndex >= 0 && viewerIndex < list.length - 1) open(list[viewerIndex + 1].id);
    };

    // Study with AI popover
    $('viewerAiBtn')?.addEventListener('click', e => {
      e.stopPropagation();
      const menu = $('aiStudyMenu');
      if (menu) menu.hidden = !menu.hidden;
    });

    document.addEventListener('click', e => {
      if (!e.target.closest('.ai-study-wrap')) closeAiMenu();
    });

    $('aiStudyMenu')?.addEventListener('click', async e => {
      const btn = e.target.closest('[data-ai-action]');
      if (!btn || !current) return;
      const action = btn.dataset.aiAction;
      const prompt = buildAiPrompt(current);
      try { await navigator.clipboard.writeText(prompt); } catch {}
      if (action === 'copy') {
        toast('تم نسخ برومبت المذاكرة! الصقه في أي أداة AI مع الورقة.');
      } else if (action === 'download-copy') {
        $('download').click();
        toast('تم تنزيل الورقة ونسخ برومبت المذاكرة للحافظة.');
      } else {
        const links = {
          gemini: 'https://gemini.google.com/app',
          chatgpt: 'https://chatgpt.com/',
          claude: 'https://claude.ai/new'
        };
        if (links[action]) window.open(links[action], '_blank', 'noopener');
        toast('تم نسخ برومبت المذاكرة! نزّل الورقة وأرفقها هناك.');
      }
      closeAiMenu();
    });

    // Archive children preview
    $('preview').addEventListener('click', e => {
      const b = e.target.closest('[data-child]');
      if (b && current?.children) {
        const child = current.children[Number(b.dataset.child)];
        showPreview(child);
        $('viewerTitle').textContent = child.name;
        const back = document.createElement('button');
        back.textContent = '→ الرجوع إلى محتويات الأرشيف';
        back.className = 'download-button archive-back-btn';
        back.onclick = () => open(current.id);
        $('preview').append(back);
        return;
      }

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

    // Image Zoom & Rotate
    for (const [id, delta] of [['zoomIn', 0.25], ['zoomOut', -0.25]]) {
      $(id).onclick = () => {
        zoom = Math.max(0.5, Math.min(4, zoom + delta));
        applyImageZoom();
      };
    }
    $('zoomReset').onclick = () => { zoom = 1; applyImageZoom(); };
    $('rotateImg').onclick = () => { imgRotate = (imgRotate + 90) % 360; applyImageZoom(); };

    // Mouse Pan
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

    // Mobile Swipe between files when not zoomed
    $('preview').addEventListener('touchstart', e => {
      if (zoom > 1 || e.touches.length !== 1) return;
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    $('preview').addEventListener('touchend', e => {
      if (!touchStart || zoom > 1) { touchStart = null; return; }
      const dx = e.changedTouches[0].clientX - touchStart.x;
      const dy = e.changedTouches[0].clientY - touchStart.y;
      touchStart = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        // RTL: swipe right goes next, swipe left goes prev
        if (dx > 0) $('nextFile').click();
        else $('previousFile').click();
      }
    }, { passive: true });

    // Verified same-origin messages from PDF iframe
    window.addEventListener('message', event => {
      const frame = $('preview').querySelector('iframe');
      if (!frame || event.source !== frame.contentWindow || event.origin !== location.origin) return;
      if (event.data?.type === 'waraqa-close-preview') {
        $('viewer').close();
      } else if (event.data?.type === 'waraqa-pdf-page' && current?.id) {
        Waraqa.Progress.setPdfPage(current.id, event.data.page);
      }
    });
  }

  return { init, open, getCurrent, updateButtons, applyImageZoom };
})();
