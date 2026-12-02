(() => {
  const sections = [
    {name:['能源层','Energy Module Floor'], layers:['layer01-1','layer01-2','layer01-3','layer01-4']},
    {name:['实验层','Laboratory Floor'], layers:['layer02-1','layer02-2','layer02-3']},
    {name:['第三层','Floor 3'], layers:['layer03-1','layer03-2']}
  ];
  const byLayer = new Map(sections.flatMap(section => section.layers.map(id => [id,section])));
  const valid = id => byLayer.has(id);
  function fromSearch(search) {
    const id = new URLSearchParams(search).get('layer');
    return valid(id) ? id : sections[0].layers[0];
  }
  function label(id, language) {
    const section = byLayer.get(id);
    if (!section) return '';
    const english = language === 'en';
    return section.name[Number(english)] + (english ? ' · Map ' : ' · 图 ') + id.split('-')[1];
  }
  function fillSelect(picker, selected, language) {
    if (picker.dataset.language !== language) {
      picker.replaceChildren(...sections.map(section => {
        const group = document.createElement('optgroup');
        group.label = section.name[Number(language === 'en')];
        for (const id of section.layers) group.append(new Option(label(id,language),id));
        return group;
      }));
      picker.dataset.language = language;
    }
    picker.value = selected;
  }
  const picker = document.getElementById('roam-map-layer');
  function sync3D(language) {
    if (!picker) return;
    picker.setAttribute('aria-label',language === 'en' ? 'Map layer' : '地图分层');
    fillSelect(picker,fromSearch(location.search),language);
  }
  if (picker) {
    sync3D(document.documentElement.lang);
    picker.addEventListener('change', () => {
      if (!valid(picker.value)) return;
      const url = new URL(location.href);
      url.searchParams.set('layer',picker.value);
      url.searchParams.set('lang',document.documentElement.lang);
      location.assign(url.href);
    });
  }
  window.DUKE_DARKWATER_LAYERS = {valid,fromSearch,label,fillSelect,sync3D};
})();
