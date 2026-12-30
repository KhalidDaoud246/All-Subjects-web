/* Versioned progress backup + PDF last-page memory. Never includes credentials or documents. */
window.Waraqa = window.Waraqa || {};
Waraqa.Progress = (() => {
  const keys = ['waraqa-favorites', 'waraqa-done', 'waraqa-recent', 'waraqa-view-mode'];
  const PDF_PAGE_KEY = 'waraqa-pdf-pages';

  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  };

  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { window.dispatchEvent(new CustomEvent('waraqa-storage-error')); return false; }
  };

  function getPdfPage(fileId) {
    const map = read(PDF_PAGE_KEY, {});
    const p = Number(map[String(fileId)]);
    return Number.isInteger(p) && p > 1 ? p : 1;
  }

  function setPdfPage(fileId, page) {
    if (!fileId) return;
    const map = read(PDF_PAGE_KEY, {});
    const num = Number(page);
    if (!Number.isInteger(num) || num <= 1) delete map[String(fileId)];
    else map[String(fileId)] = num;
    const entries = Object.entries(map);
    if (entries.length > 150) {
      const trimmed = Object.fromEntries(entries.slice(-150));
      write(PDF_PAGE_KEY, trimmed);
      return;
    }
    write(PDF_PAGE_KEY, map);
  }

  function snapshot(groupId) {
    const values = Object.fromEntries(keys.map(k => [k, read(k, k.endsWith('mode') ? 'grid' : [])]));
    return { format: 'waraqa-progress', version: 1, groupId, savedAt: new Date().toISOString(), values };
  }

  function validate(data, groupId) {
    if (!data || data.format !== 'waraqa-progress' || data.version !== 1 || data.groupId !== groupId || !data.values) {
      throw Error('الملف ليس نسخة تقدم صالحة لهذه المكتبة.');
    }
    for (const key of keys.slice(0, 3)) {
      const list = data.values[key];
      if (!Array.isArray(list) || list.length > 100000 || list.some(id => !Number.isSafeInteger(id) || id <= 0)) {
        throw Error('بيانات التقدم غير صالحة. لم يتم تغيير تقدمك الحالي.');
      }
    }
    if (!['grid', 'list'].includes(data.values['waraqa-view-mode'])) {
      throw Error('إعداد عرض غير صالح.');
    }
    return data;
  }

  function merge(data, groupId) {
    validate(data, groupId);
    const prior = Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)]));
    const merged = {};
    for (const k of keys.slice(0, 3)) {
      merged[k] = [...new Set([...data.values[k], ...read(k, [])])];
    }
    merged['waraqa-recent'] = merged['waraqa-recent'].slice(0, 100);
    merged['waraqa-view-mode'] = read('waraqa-view-mode', data.values['waraqa-view-mode']);
    try {
      for (const key of keys) localStorage.setItem(key, JSON.stringify(merged[key]));
    } catch {
      for (const key of keys) {
        try {
          prior[key] === null ? localStorage.removeItem(key) : localStorage.setItem(key, prior[key]);
        } catch {}
      }
      throw Error('تعذّر حفظ التقدم في المتصفح. احتفظ بملف النسخة الاحتياطية.');
    }
    return merged;
  }

  function download(groupId) {
    const blob = new Blob([JSON.stringify(snapshot(groupId), null, 2)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = 'waraqa-progress-' + new Date().toISOString().slice(0, 10) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  return { read, write, getPdfPage, setPdfPage, snapshot, validate, merge, download };
})();
