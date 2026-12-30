/* Student contributions: no files leave the browser until the user submits. */
window.Waraqa = window.Waraqa || {};
Waraqa.Submissions = (() => {
  const api = '/api/contributions';
  const $ = id => document.getElementById(id);
  let configuration, widget, challenge = '', draft = null, busy = false;
  const message = text => { $('submissionStatus').textContent = text; };

  async function request(action, options = {}) {
    const r = await fetch(api + '?action=' + action, options);
    let data;
    try { data = await r.json(); }
    catch { throw Error('استقبال الامتحانات غير متاح الآن. جرّب لاحقًا.'); }
    if (!r.ok) throw Error(data.error || 'تعذّر الإرسال. جرّب مرة تانية.');
    return data;
  }

  async function config() {
    if (!configuration) configuration = await request('config');
    if (configuration.local && $('syncButton')) $('syncButton').hidden = true;
    return configuration;
  }

  function showFiles() {
    const list = $('submissionFilesList');
    list.replaceChildren();
    for (const file of $('submissionFiles').files) {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = file.name;
      const meta = document.createElement('small');
      meta.textContent = (file.size / 1024 / 1024).toFixed(2) + ' MB';
      li.append(name, meta);
      list.append(li);
    }
    draft = null;
  }

  function fileType(f) {
    return f.type || ({
      pdf: 'application/pdf',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp'
    }[f.name.split('.').pop().toLowerCase()]) || '';
  }

  function validate(files) {
    if (!files.length || files.length > 5) throw Error('اختَر من ملف إلى 5 ملفات.');
    if (files.some(f => f.size > 3 * 1024 * 1024 || f.size === 0)) throw Error('كل ملف لازم يكون أكبر من صفر وبحد أقصى 3 MB.');
    if (files.some(f => !['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(fileType(f)))) {
      throw Error('المسموح PDF أو صور JPG وPNG وWebP فقط.');
    }
  }

  async function captcha(c) {
    if (c.local) { challenge = 'local-development'; return; }
    if (!window.turnstile) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.onload = resolve;
        s.onerror = () => { s.remove(); reject(Error('تعذّر تحميل التحقق. أعد المحاولة.')); };
        document.head.append(s);
      });
    }
    if (widget !== undefined) { turnstile.reset(widget); return; }
    widget = turnstile.render($('submissionChallenge'), {
      sitekey: c.siteKey,
      action: 'exam-submit',
      theme: 'auto',
      callback: t => { challenge = t; },
      'expired-callback': () => { challenge = ''; },
      'error-callback': () => { challenge = ''; message('تعذّر التحقق. أعد المحاولة.'); }
    });
  }

  async function open(topicIdOverride = null) {
    if (busy) return;
    const dialog = $('submissionDialog');
    if (!dialog.open) dialog.showModal();
    $('submissionSuccess').hidden = true;
    $('submissionForm').hidden = false;
    $('submissionSend').disabled = true;
    message('جارٍ تجهيز الإرسال…');

    const current = topicIdOverride || (location.hash.match(/^#\/subject\/(\d+)$/)?.[1]);
    if (current) $('submissionSubject').value = String(current);

    try {
      const c = await config();
      if (!c.enabled) throw Error('استقبال الامتحانات لسه مش متاح. احتفظ بالامتحان وجرّب لاحقًا.');
      await captcha(c);
      $('submissionSend').disabled = false;
      message('');
    } catch (e) {
      message(e.message);
      configuration = null;
    }
  }

  const close = () => { if (!busy) $('submissionDialog').close(); };

  function setupDropZone() {
    const drop = $('submissionDropZone');
    const input = $('submissionFiles');
    if (!drop || !input) return;
    for (const ev of ['dragenter', 'dragover']) {
      drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('drag-over'); });
    }
    for (const ev of ['dragleave', 'drop']) {
      drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('drag-over'); });
    }
    drop.addEventListener('drop', e => {
      if (e.dataTransfer?.files?.length) {
        try {
          const dt = new DataTransfer();
          for (const f of e.dataTransfer.files) dt.items.add(f);
          input.files = dt.files;
          showFiles();
        } catch {}
      }
    });
  }

  function setup() {
    if (!$('submissionDialog')) return;
    const subjects = [...window.CATALOG.topics].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    for (const t of subjects) {
      const option = document.createElement('option');
      option.value = t.id;
      option.textContent = t.name;
      $('submissionSubject').append(option);
    }
    $('submissionYear').max = new Date().getFullYear() + 1;
    document.addEventListener('click', e => {
      const btn = e.target.closest('[data-contribute]');
      if (btn) open(btn.dataset.contributeTopic || null);
    });
    $('closeSubmission').onclick = close;
    $('submissionDone').onclick = close;
    $('submissionDialog').addEventListener('cancel', e => { if (busy) e.preventDefault(); });
    $('submissionDialog').addEventListener('click', e => { if (e.target === $('submissionDialog')) close(); });
    $('submissionFiles').onchange = showFiles;
    setupDropZone();
    $('submissionForm').addEventListener('input', () => { draft = null; });
    $('submissionUnknown').onchange = () => {
      const unknown = $('submissionUnknown').checked;
      $('submissionYear').disabled = unknown;
      $('submissionYear').required = !unknown;
      if (unknown) $('submissionYear').value = '';
    };

    $('submissionForm').onsubmit = async e => {
      e.preventDefault();
      if (busy) return;
      const files = [...$('submissionFiles').files];
      try {
        validate(files);
        if (!draft && !challenge) throw Error('كمّل التحقق قبل الإرسال.');
        busy = true;
        $('submissionSend').disabled = true;
        $('closeSubmission').disabled = true;
        $('submissionFields').disabled = true;
        $('submissionProgress').hidden = false;

        if (!draft) {
          message('جارٍ تجهيز مساهمتك…');
          draft = await request('start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              topicId: Number($('submissionSubject').value),
              year: $('submissionUnknown').checked ? null : Number($('submissionYear').value),
              kind: $('submissionKind').value,
              name: $('submissionName').value,
              notes: $('submissionNotes').value,
              website: $('submissionWebsite').value,
              consent: $('submissionConsent').checked,
              challenge,
              files: files.map(f => ({ name: f.name, type: fileType(f), size: f.size }))
            })
          });
          challenge = '';
        }

        for (let i = 0; i < files.length; i++) {
          message(`جارٍ رفع المرفق ${i + 1} من ${files.length}…`);
          $('submissionProgress').value = (i / files.length) * 90;
          await request('file&index=' + i, {
            method: 'PUT',
            headers: { 'X-Submission-Ticket': draft.ticket, 'Content-Type': fileType(files[i]) },
            body: files[i]
          });
        }

        message('جارٍ إرسال الامتحان للمراجعة…');
        $('submissionProgress').value = 95;
        const result = await request('finish', {
          method: 'POST',
          headers: { 'X-Submission-Ticket': draft.ticket }
        });
        $('submissionReference').textContent = result.id;
        $('submissionForm').hidden = true;
        $('submissionSuccess').hidden = false;
        message('');
        $('submissionForm').reset();
        showFiles();
        $('submissionYear').disabled = false;
        $('submissionYear').required = true;
        draft = null;
      } catch (error) {
        message(error.message);
        if (!draft) {
          challenge = '';
          if (configuration?.local) challenge = 'local-development';
          else if (widget !== undefined) turnstile.reset(widget);
        }
      } finally {
        busy = false;
        $('submissionFields').disabled = false;
        $('submissionSend').disabled = false;
        $('closeSubmission').disabled = false;
        $('submissionProgress').hidden = true;
      }
    };
  }

  async function published() {
    if (location.protocol === 'file:') return [];
    try {
      const c = await config();
      if (!c.enabled) return [];
      const files = [];
      let cursor;
      do {
        const result = await request('published' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
        files.push(...result.files);
        cursor = result.cursor;
      } while (cursor);
      return files;
    } catch {
      return [];
    }
  }

  setup();
  return { open, published, isBusy: () => busy };
})();
