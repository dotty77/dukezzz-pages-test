(() => {
  const sections = [
    {name:['能源层','Energy Module Floor'], layers:['layer01-1','layer01-2','layer01-3','layer01-4']},
    {name:['实验层','Laboratory Floor'], layers:['layer02-1','layer02-2','layer02-3']},
    {name:['第三层','Floor 3'], groupLabel:['第三层 · 阿塔庄园','Floor 3 · Ata Manor'], layers:['layer03-1','layer03-2']}
  ];
  const byLayer = new Map(sections.flatMap(section => section.layers.map(id => [id,section])));
  const valid = id => byLayer.has(id);
  const tacticalEntry = document.getElementById('dw-tactical-entry');
  function syncTactical(layer, language) {
    if (!tacticalEntry) return;
    tacticalEntry.hidden = !valid(layer);
    if (tacticalEntry.hidden) return;
    const floor = sections.indexOf(byLayer.get(layer)) + 1;
    const url = new URL('darkwater-tactical.html', document.baseURI);
    url.searchParams.set('floor', floor);
    url.searchParams.set('layer', layer);
    url.searchParams.set('lang', language === 'en' ? 'en' : 'zh-CN');
    tacticalEntry.href = url.href;
  }
  let guide;
  function syncGuide(layer, language) {
    const topFloor = sections[2].layers.includes(layer);
    if (!topFloor) {
      if (guide) guide.hidden = true;
      return;
    }
    if (!guide) {
      guide = document.createElement('a');
      guide.className = 'darkwater-guide';
      guide.dataset.i18nSkip = '';
      guide.href = 'https://www.taptap.cn/moment/877231776076925895';
      guide.target = '_blank';
      guide.rel = 'noopener noreferrer';
      guide.innerHTML = '<i aria-hidden="true">▶</i><strong></strong><small></small><em></em><b aria-hidden="true">↗</b>';
      document.getElementById('map-stage').before(guide);
    }
    const en = language === 'en';
    guide.querySelector('strong').textContent = en ? 'Red keycard chest guide' : '红卡顶层开箱攻略';
    guide.querySelector('small').textContent = en ? 'Cabinet puzzle & chest route' : '新机柜开法 · 全箱路线';
    guide.querySelector('em').textContent = '三彩团子 · 1:45';
    guide.hidden = false;
  }
  window.addEventListener('atlasmapchange', event => {
    if (event.detail.map !== 'darkwater') {
      syncGuide(null);
      syncTactical(null);
    }
  });
  function fromSearch(search) {
    const params = new URLSearchParams(search);
    const id = params.get('layer');
    const floor = params.get('floor');
    if (valid(id)) return id;
    return sections[/^[123]$/.test(floor) ? Number(floor)-1 : 0].layers[0];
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
        group.label = (section.groupLabel || section.name)[Number(language === 'en')];
        for (const id of section.layers) group.append(new Option(label(id,language),id));
        return group;
      }));
      picker.dataset.language = language;
    }
    picker.value = selected;
    const visibleLayer = picker.closest('[hidden]') ? null : selected;
    syncGuide(visibleLayer, language);
    syncTactical(visibleLayer, language);
  }
  const picker = document.getElementById('roam-map-layer');
  const floorPicker = document.getElementById('roam-map-floor');
  function sync3D(language) {
    if (!picker) return;
    const selected = fromSearch(location.search);
    if (!floorPicker) return fillSelect(picker,selected,language);
    const en = language === 'en';
    const section = byLayer.get(selected);
    const floor = sections.indexOf(section)+1;
    floorPicker.setAttribute('aria-label', en ? 'Main floor' : '主楼层');
    picker.setAttribute('aria-label', en ? 'Map section' : '子层');
    if (floorPicker.dataset.language !== language) {
      floorPicker.replaceChildren(...sections.map((item,index) => new Option(
        index === 2 ? (en ? 'Ata Manor' : '阿塔庄园') : item.name[Number(en)], String(index+1)
      )));
      floorPicker.dataset.language = language;
    }
    if (picker.dataset.language !== language || picker.dataset.floor !== String(floor)) {
      picker.replaceChildren(...section.layers.map((id,index) => new Option(
        en ? 'Section '+(index+1) : '分图 '+(index+1), id
      )));
      picker.dataset.language = language;
      picker.dataset.floor = String(floor);
    }
    floorPicker.value = String(floor);
    picker.value = selected;
    syncGuide(selected,language);
    syncTactical(selected,language);
  }
  function goToLayer(id) {
    if (!valid(id)) return;
    const url = new URL(location.href);
    url.searchParams.set('floor', String(sections.indexOf(byLayer.get(id))+1));
    url.searchParams.set('layer',id);
    url.searchParams.set('lang',document.documentElement.lang);
    url.searchParams.delete('point');
    url.searchParams.delete('marker');
    // Browsers store the current form values in this history entry when navigating.
    sync3D(document.documentElement.lang);
    location.assign(url.href);
  }
  if (picker) {
    sync3D(document.documentElement.lang);
    window.addEventListener('pageshow', () => requestAnimationFrame(() => sync3D(document.documentElement.lang)));
    picker.addEventListener('change', () => goToLayer(picker.value));
    floorPicker?.addEventListener('change', () => goToLayer(sections[Number(floorPicker.value)-1]?.layers[0]));
  }
  window.DUKE_DARKWATER_LAYERS = {valid,fromSearch,label,fillSelect,sync3D};
})();
