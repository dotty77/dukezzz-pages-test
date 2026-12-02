// Keep the entry aligned with the selected 2D map, including direct map links.
(() => {
  const entry = document.querySelector('.map-3d-entry');
  if (!entry) return;
  const update = () => {
    const selected = window.atlas?.state.map || new URLSearchParams(location.search).get('map');
    const map = ['suburbs','darkwater'].includes(selected) ? selected : 'janus';
    const url = new URL(`${map}-3d.html`, location.href);
    url.searchParams.set('v', '20261202-map-layers');
    if (map === 'darkwater') url.searchParams.set('layer', window.darkwaterAtlas.selected);
    const lang = new URLSearchParams(location.search).get('lang');
    if (lang === 'en' || lang === 'zh-CN') url.searchParams.set('lang', lang);
    entry.href = url.href;
  };
  window.addEventListener('atlasmapchange', update);
  document.getElementById('dw-atlas-layer')?.addEventListener('change', update);
  window.addEventListener('atlasready', update);
  window.addEventListener('dukelanguagechange', update);
  update();
})();
