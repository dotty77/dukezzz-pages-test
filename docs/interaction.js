/* Native text fields and select pickers can match :focus-visible even after a tap. */
(() => {
  const root = document.documentElement;
  document.addEventListener('pointerdown', () => root.setAttribute('data-pointer-focus', ''), { capture: true, passive: true });
  document.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const target = event.target;
    const editor = target instanceof Element && (target.isContentEditable || target.matches(
      'textarea, input:not([type]), input:is([type="text"], [type="search"], [type="url"], [type="email"], [type="number"], [type="password"], [type="tel"])'
    ));
    if (editor) {
      // Editing a clicked field keeps its caret without introducing a keyboard-navigation ring.
      const navigates = ['Tab', 'Escape', 'F6', 'Enter'].includes(event.key) ||
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') ||
        (target.getAttribute('role') === 'combobox' && ['ArrowUp', 'ArrowDown'].includes(event.key));
      if (!navigates) return;
    }
    root.removeAttribute('data-pointer-focus');
  }, true);
  window.addEventListener('pageshow', event => {
    if (event.persisted) root.removeAttribute('data-pointer-focus');
  });

  document.addEventListener('change', event => {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement) || select.disabled || !select.isConnected ||
        !matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    const surface = select.closest('.language-switch, .select-field, .wall-filter') || select;
    surface.animate([{ backgroundColor: 'var(--field-open)' }, {}], { duration: 210, easing: 'ease-out' });
  });
})();
