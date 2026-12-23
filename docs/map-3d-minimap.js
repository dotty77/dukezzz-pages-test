import {createMinimapProjection,createFloorMinimap} from './map-3d-minimap-data.js?v=20261202-darkwater';

const zoomLevels = [1, 1.5, 2, 3, 4, 6, 8];
const zoomKey = 'duke.map3d.minimapZoom';

function initialZoom() {
  try {
    const saved = Number(localStorage.getItem(zoomKey));
    if (zoomLevels.includes(saved)) return zoomLevels.indexOf(saved);
  } catch { /* Storage can be unavailable in private browsing. */ }
  return zoomLevels.indexOf(4);
}

function cropStart(position, size, span) {
  // Keep the arrow in view at the edges. Center axes that fit in their entirety.
  const margin = span * .1;
  if (size <= span - 2 * margin) return (size - span) / 2;
  return Math.max(-margin, Math.min(position - span / 2, size - span + margin));
}

export function createRoamMinimap(stage, coordinateSystem) {
  const overview = createMinimapProjection(coordinateSystem), floorAt = createFloorMinimap(coordinateSystem);
  if (!overview) return null;

  const frame = document.createElement('div');
  frame.id = 'roam-minimap';
  frame.className = 'roam-minimap';
  frame.hidden = true;
  frame.setAttribute('role', 'group');
  const viewport = document.createElement('div');
  viewport.className = 'roam-minimap-viewport';
  viewport.setAttribute('role', 'img');

  const map = document.createElement('img');
  map.className = 'roam-minimap-map';
  map.alt = '';
  map.draggable = false;
  const player = document.createElement('span');
  player.className = 'roam-minimap-player';
  const arrow = document.createElement('span');
  arrow.className = 'roam-minimap-arrow';
  player.append(arrow);
  const notice = document.createElement('span');
  notice.className = 'roam-minimap-notice';
  viewport.append(map, player, notice);
  const controls = document.createElement('div');
  controls.className = 'roam-minimap-zoom';
  const zoomOut = createZoomButton('out', '−', -1);
  const zoomIn = createZoomButton('in', '+', 1);
  controls.append(zoomOut, zoomIn);
  // Let the focused button handle activation even when Space also means ascend in flight.
  for (const type of ['keydown', 'keyup']) controls.addEventListener(type, event => {
    if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
  });
  frame.append(viewport, controls);
  stage.append(frame);

  let zoom = initialZoom(), lastZoom;
  let lastX, lastY, lastZ, lastHeading, lastLanguage, projection, floor, position, imageFailed = false;

  function createZoomButton(direction, symbol, step) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.minimapZoom = direction;
    button.textContent = symbol;
    button.addEventListener('click', event => {
      zoom += step;
      try { localStorage.setItem(zoomKey, String(zoomLevels[zoom])); } catch { /* Use this session's zoom. */ }
      update(lastX, lastZ, lastHeading, lastY);
      if (event.detail) button.blur();
    });
    return button;
  }

  function updateButtons(state) {
    zoomOut.disabled = state !== 'inside' || zoom === 0;
    zoomIn.disabled = state !== 'inside' || zoom === zoomLevels.length - 1;
  }

  function setStatus(state, language) {
    const en = language === 'en';
    const status = state === 'outside' ? (en ? 'Outside mapped area' : '已离开底图范围')
      : state === 'unavailable' ? (en ? 'Map unavailable' : '底图暂未加载') : '';
    frame.dataset.state = state;
    frame.setAttribute('aria-label', en ? 'Minimap' : '小地图');
    viewport.setAttribute('aria-label', status || (en ? 'Your position and heading' : '当前位置和朝向'));
    zoomOut.title = en ? 'Zoom out minimap' : '缩小小地图';
    zoomIn.title = en ? 'Zoom in minimap' : '放大小地图';
    zoomOut.setAttribute('aria-label', zoomOut.title);
    zoomIn.setAttribute('aria-label', zoomIn.title);
    notice.textContent = status;
    notice.hidden = !status;
    player.hidden = Boolean(status);
  }
  map.addEventListener('error', () => {
    imageFailed = true;
    setStatus('unavailable', document.documentElement.lang);
    updateButtons('unavailable');
  });

  function update(x, z, heading, y) {
    const language = document.documentElement.lang;
    if (!frame.hidden && x === lastX && y === lastY && z === lastZ && heading === lastHeading && language === lastLanguage && zoom === lastZoom) return;
    if (frame.hidden) frame.hidden = false;
    const moved = x !== lastX || y !== lastY || z !== lastZ;
    if (moved && floorAt) floor = floorAt(x,y,z);
    const next = floorAt ? floor?.projection : overview;
    if (!next) {
      projection = null;
      if (frame.dataset.state !== 'outside' || language !== lastLanguage) {
        map.hidden = true;
        delete frame.dataset.layer;
        setStatus('outside', language);
        updateButtons('outside');
      }
      lastX=x; lastY=y; lastZ=z; lastHeading=heading; lastLanguage=language; lastZoom=zoom;
      return;
    }
    const changed = next !== projection;
    if (changed) {
      projection = next;
      imageFailed = false;
      map.hidden = false;
      map.src = projection.image;
      if (floor) frame.dataset.layer = floor.id;
    }
    const {width,height} = projection;
    if (changed || moved) position = projection.project(x, z);
    const inside = position.x >= 0 && position.x <= width && position.y >= 0 && position.y <= height;
    const state = imageFailed ? 'unavailable' : inside ? 'inside' : 'outside';
    const wasInside = frame.dataset.state === 'inside';
    if (state !== frame.dataset.state || zoom !== lastZoom) updateButtons(state);
    if (state !== frame.dataset.state || language !== lastLanguage) setStatus(state, language);
    if (inside && !imageFailed) {
      if (changed || x !== lastX || z !== lastZ || zoom !== lastZoom || !wasInside) {
        const span = zoom === 0 ? Math.max(width, height) / .8 : Math.min(width, height) / zoomLevels[zoom];
        if (changed || zoom !== lastZoom || !wasInside) {
          map.style.setProperty('--region-width', `${width / span * 100}%`);
          map.style.setProperty('--region-height', `${height / span * 100}%`);
        }
        const left = cropStart(position.x, width, span);
        const top = cropStart(position.y, height, span);
        map.style.setProperty('--region-offset', `translate(${-left / width * 100}%, ${-top / height * 100}%)`);
        player.style.left = `${(position.x - left) / span * 100}%`;
        player.style.top = `${(position.y - top) / span * 100}%`;
      }
      if (changed || heading !== lastHeading || !wasInside)
        arrow.style.transform = `rotate(${projection.bearing(heading)}deg)`;
    }
    lastX = x;
    lastY = y;
    lastZ = z;
    lastHeading = heading;
    lastLanguage = language;
    lastZoom = zoom;
  }

  return {update, hide() { frame.hidden = true; }, dispose(){frame.remove();}};
}
