// gallery.js rebuilds the definition list for each item and language.
// Keep unique acquisition text intact, including any extraction conditions.
(() => {
  const dialog = document.querySelector('#item-dialog');
  const facts = dialog?.querySelector('#item-facts');
  if (!facts) return;

  const info = dialog.querySelector('.exhibit-info');
  const description = dialog.querySelector('#item-description');
  const sources = dialog.querySelector('.source-details');
  const details = document.createElement('details');
  details.className = 'ed-extra';
  sources.before(details);

  function arrange() {
    info.scrollTop = 0;
    details.open = false;
    details.hidden = true;
    details.replaceChildren();
    // Only the release collection supplies a dedicated acquisition panel.
    // Auctions and test items have different facts and no overlapping note.
    const drops = dialog.querySelector('#item-drop-sources');
    if (!drops || drops.hidden || !facts.querySelector('.fact-price')) return;

    const notes = Array.from(description.children).slice(1);
    const fields = Array.from(facts.children).slice(2);
    if (!notes.length && !fields.length) return;
    const summary = document.createElement('summary');
    const zh = notes.length ? '完整说明与物资参数' : '物资参数';
    const en = notes.length ? 'Full description & specifications' : 'Specifications';
    summary.dataset.i18nEn = en;
    summary.textContent = document.documentElement.lang.startsWith('en') ? en : zh;
    details.append(summary);
    for (const note of notes) {
      const paragraph = document.createElement('p');
      paragraph.append(note);
      details.append(paragraph);
    }
    if (fields.length) {
      const list = document.createElement('dl');
      list.className = 'item-facts';
      list.append(...fields);
      details.append(list);
    }
    details.hidden = false;
  }
  // Observe direct additions only. Moving fields above produces removals.
  new MutationObserver(changes => {
    if (changes.some(change => change.addedNodes.length)) arrange();
  }).observe(facts, {childList:true});
  if (facts.childElementCount) arrange();
})();
