// A hidden game marker is a per-map display preference. Its source point and notes stay available.
(() => {
  'use strict';
  const prefix = 'duke.map.hidden-points.v1.';
  const byMap = new Map();
  const en = () => window.DUKE_I18N.language === 'en';
  function read(map) {
    const start = prefix + map + '/';
    const ids = new Set();
    for (let i=0; i<localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(start)) ids.add(key.slice(start.length));
    }
    return ids;
  }
  function hidden(map) {
    if (!byMap.has(map)) {
      try { byMap.set(map, read(map)); }
      catch { byMap.set(map, new Set()); }
    }
    return byMap.get(map);
  }
  function change(map, id, hide) {
    const ids = hidden(map), key = prefix + map + '/' + id;
    if (hide) ids.add(id);
    else ids.delete(id);
    try {
      if (hide) localStorage.setItem(key,'1'); else localStorage.removeItem(key);
    } catch { /* Usable until this tab closes. */ }
    window.dispatchEvent(new CustomEvent('mapvisibilitychange', {detail:map}));
  }
  function renderList(panel, map, points) {
    const ids = hidden(map);
    panel.hidden = ids.size === 0;
    panel.replaceChildren();
    if (!ids.size) return;
    const title = document.createElement('summary');
    title.textContent = (en() ? 'Hidden markers' : '已隐藏点位') + ' (' + ids.size + ')';
    panel.append(title);
    const lookup = new Map(points.map(p => [p.id, p]));
    for (const id of ids) {
      const point = lookup.get(id);
      const label = (en() ? point?.labelEn || point?.nameEn : point?.label || point?.name) || id;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.restorePoint = id;
      button.textContent = (en() ? 'Restore ' : '恢复 ') + label + (id === label ? '' : ' · ' + id);
      button.onclick = () => change(map, id, false);
      panel.append(button);
    }
  }
  window.addEventListener('storage', event => {
    if (event.key !== null && !event.key.startsWith(prefix)) return;
    const map = event.key && event.key.slice(prefix.length).split('/',1)[0];
    if (map) byMap.delete(map); else byMap.clear();
    window.dispatchEvent(new CustomEvent('mapvisibilitychange', {detail:map}));
  });
  window.DUKEPointVisibility = {hidden, hide:(map,id) => change(map,id,true), renderList};
})();
