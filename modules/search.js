/* Global Command Palette search (Ctrl+K) with Arabic highlighting and keyboard navigation. */
window.Waraqa = window.Waraqa || {};

Waraqa.Search = (() => {
  const { $, esc, norm, highlightText } = Waraqa.Utils;
  let items = [];
  let selectedIndex = 0;
  let scope = 'all'; // 'all' | 'topics' | 'files'
  let onSelect = null;

  function open() {
    const dlg = $('cmdDialog');
    if (!dlg) return;
    if (!dlg.open) dlg.showModal();
    scope = 'all';
    updateScopeButtons();
    $('cmdInput').value = '';
    render('');
    $('cmdInput').focus();
  }

  function updateScopeButtons() {
    document.querySelectorAll('[data-cmd-scope]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.cmdScope === scope);
    });
  }

  function render(raw) {
    const store = Waraqa.Store.data;
    const index = store.index;
    const q = norm(raw);
    const words = q.split(' ').filter(Boolean);

    const topics = scope === 'files'
      ? []
      : index.searchTopics(words, scope === 'topics' ? 14 : 5);

    const files = scope === 'topics'
      ? []
      : (q ? index.searchFiles(words, scope === 'files' ? 18 : 12) : index.recent(store.recent, 6));

    items = [];
    let html = '';

    if (topics.length) {
      html += '<div class="cmd-group-title">المواد الدراسية</div>';
      for (const t of topics) {
        const idx = items.length;
        const meta = index.meta(t.id);
        items.push({ kind: 'topic', id: t.id });
        html += `<button type="button" class="cmd-item ${idx === 0 ? 'selected' : ''}" data-cmd-idx="${idx}">
          <span class="cmd-item-main">
            <span class="cmd-ico cat-${meta.category.id}">${meta.category.icon}</span>
            <span class="cmd-item-title">${highlightText(t.name, words)}</span>
          </span>
          <span class="cmd-item-sub">${esc(meta.category.short)}</span>
        </button>`;
      }
    }

    if (files.length) {
      html += `<div class="cmd-group-title">${q ? 'الامتحانات والملفات' : 'آخر ما فتحت'}</div>`;
      for (const f of files) {
        const idx = items.length;
        items.push({ kind: 'file', id: f.id, topicId: f.topicId });
        const ext = (f.extension || '').slice(1).toUpperCase();
        html += `<button type="button" class="cmd-item ${idx === 0 ? 'selected' : ''}" data-cmd-idx="${idx}">
          <span class="cmd-item-main">
            <span class="cmd-ext type-${f.type}">${esc(ext || 'FILE')}</span>
            <span class="cmd-item-title">${highlightText(f.title, words)}</span>
          </span>
          <span class="cmd-item-sub">${esc(f.subject)} · ${esc(f.yearLabel)}</span>
        </button>`;
      }
    }

    if (!items.length) {
      html = '<div class="cmd-empty"><strong>لا توجد نتائج مطابقة</strong><p>جرّب كتابة اسم المادة أو السنة بشكل أبسط.</p></div>';
    }

    selectedIndex = 0;
    $('cmdResults').innerHTML = html;
  }

  function exec(item) {
    if (!item) return;
    $('cmdDialog').close();
    if (onSelect) onSelect(item);
  }

  function init(handler) {
    onSelect = handler;
    $('closeCmd')?.addEventListener('click', () => $('cmdDialog').close());
    $('cmdInput')?.addEventListener('input', () => render($('cmdInput').value));

    document.querySelectorAll('[data-cmd-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        scope = btn.dataset.cmdScope;
        updateScopeButtons();
        render($('cmdInput').value);
        $('cmdInput').focus();
      });
    });

    $('cmdResults')?.addEventListener('click', e => {
      const b = e.target.closest('[data-cmd-idx]');
      if (b) exec(items[Number(b.dataset.cmdIdx)]);
    });

    $('cmdInput')?.addEventListener('keydown', e => {
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedIndex = (selectedIndex + 1) % items.length;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedIndex = (selectedIndex - 1 + items.length) % items.length;
      } else if (e.key === 'Enter') {
        e.preventDefault();
        exec(items[selectedIndex]);
        return;
      } else {
        return;
      }
      $('cmdResults').querySelectorAll('.cmd-item').forEach((el, i) => {
        el.classList.toggle('selected', i === selectedIndex);
        if (i === selectedIndex) el.scrollIntoView({ block: 'nearest' });
      });
    });
  }

  return { open, render, init };
})();
