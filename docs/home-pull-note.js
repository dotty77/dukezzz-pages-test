(() => {
  const note = document.getElementById('sunbringer-pull-note');
  if (!note || typeof note.showModal !== 'function') return;

  const dismissalKey = 'duke.home.sunbringer-954.dismissed';
  try {
    if (localStorage.getItem(dismissalKey) === '1') return;
  } catch { /* The note can still be dismissed if storage is unavailable. */ }

  note.addEventListener('close', () => {
    try { localStorage.setItem(dismissalKey, '1'); } catch { /* Storage is optional. */ }
  });
  document.getElementById('sunbringer-note-close').addEventListener('click', () => note.close());
  note.showModal();
})();
