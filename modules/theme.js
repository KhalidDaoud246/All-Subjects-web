/* Light/dark theme manager with smooth Circular Radial View Transition. */
window.Waraqa = window.Waraqa || {};

Waraqa.Theme = (() => {
  const KEY = 'waraqa-theme';
  const SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.5"/><line x1="12" y1="2" x2="12" y2="4.5"/><line x1="12" y1="19.5" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.7" y2="6.7"/><line x1="17.3" y1="17.3" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4.5" y2="12"/><line x1="19.5" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="6.7" y2="17.3"/><line x1="17.3" y1="6.7" x2="19.07" y2="4.93"/></svg>';
  const MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  function current() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function apply(next, button) {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch {}
    if (button) {
      button.innerHTML = next === 'dark' ? SUN_SVG : MOON_SVG;
      button.setAttribute('aria-label', next === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن');
      button.title = next === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن';
    }
  }

  function init(button) {
    apply(current(), button);
    if (!button) return;
    button.addEventListener('click', async () => {
      const next = current() === 'dark' ? 'light' : 'dark';
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!document.startViewTransition || reduced) {
        document.documentElement.classList.add('theme-animating');
        apply(next, button);
        setTimeout(() => document.documentElement.classList.remove('theme-animating'), 360);
        return;
      }

      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const endRadius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

      const transition = document.startViewTransition(() => apply(next, button));
      try {
        await transition.ready;
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`] },
          { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
        );
      } catch {}
    });
  }

  return { current, apply, init };
})();
