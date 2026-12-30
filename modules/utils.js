/* Shared utilities, Arabic text normalization, and smart academic classification. */
window.Waraqa = window.Waraqa || {};

Waraqa.Utils = (() => {
  const $ = id => document.getElementById(id);

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

  const norm = s => String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ىیي]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))
    .replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c))
    .replace(/\s+/g, ' ')
    .trim();

  const highlightText = (text, words) => {
    const clean = (words || []).filter(w => w.length >= 2).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!clean.length) return esc(text);
    const regex = new RegExp('(' + clean.join('|') + ')', 'gi');
    return String(text ?? '')
      .split(regex)
      .map((part, i) => (i % 2 ? '<mark>' + esc(part) + '</mark>' : esc(part)))
      .join('');
  };

  const formatSize = n => n >= 1e9
    ? (n / 1e9).toFixed(2) + ' GB'
    : n >= 1e6
      ? (n / 1e6).toFixed(1) + ' MB'
      : Math.max(1, Math.round(n / 1e3)) + ' KB';

  const CATEGORIES = {
    cs: {
      id: 'cs',
      label: 'حاسب وبرمجة',
      short: 'حاسب',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/></svg>'
    },
    stats: {
      id: 'stats',
      label: 'إحصاء واحتمالات',
      short: 'إحصاء',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="3" y1="20" x2="21" y2="20"/></svg>'
    },
    math: {
      id: 'math',
      label: 'رياضيات',
      short: 'رياضيات',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M18 5H7l5.5 7L7 19h11"/></svg>'
    },
    physics: {
      id: 'physics',
      label: 'فيزياء وميكانيكا وعلوم',
      short: 'علوم وميكانيكا',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.2"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-30 12 12)"/></svg>'
    },
    general: {
      id: 'general',
      label: 'مواد عامة',
      short: 'عامة',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>'
    }
  };

  const ARCHIVE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/></svg>';

  function classifyTopic(topic) {
    const n = norm(typeof topic === 'string' ? topic : topic?.name);
    if (/برمج|حاسب|خوارزم|هياكل|قواعد البيانات|شبك|ذكاء|نظم تشغيل|نظم خبير|الرسم بالحاسب|معالجه صور|تجميع|تحليل وتصميم نظم|نمذجه|محاكاه|تطوير|ويب/.test(n)) {
      return CATEGORIES.cs;
    }
    if (/احصا|احتمال|توزيعات|معاينه|انحدار|موثوقيه|عمليات عشوائيه|بحوث عمليات|تباين|تقديرات|سلاسل زمنيه|تنبؤ|فروض/.test(n)) {
      return CATEGORIES.stats;
    }
    if (/ميكانيكا|كهرب|مغناطيس|ضوء|خواص الماده|حراره|كيمياء|دوائر|مرونه|الكتروديناميكا|فيزيا/.test(n)) {
      return CATEGORIES.physics;
    }
    if (/تفاضل|تكامل|جبر|تحليل|معادل|هندسه|توبولوج|قياس|دوال|اشكال|منطق رياضي|رياضيات/.test(n)) {
      return CATEGORIES.math;
    }
    return CATEGORIES.general;
  }

  function kindClass(kind) {
    if (kind === 'فاينل') return 'kind-final';
    if (kind === 'ميد ترم') return 'kind-mid';
    if (kind === 'عملي') return 'kind-lab';
    if (kind === 'شفوي') return 'kind-oral';
    return 'kind-doc';
  }

  let toastTimer;
  function toast(message) {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  return { $, esc, norm, highlightText, formatSize, CATEGORIES, ARCHIVE_SVG, classifyTopic, kindClass, toast };
})();
