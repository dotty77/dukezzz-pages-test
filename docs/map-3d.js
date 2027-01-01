import * as THREE from 'three';
import {markerColor, pinBackground, watchColors} from './darkwater-marker-colors.js?v=1b5ebb41e3aeab00';
import './map-symbols.js?v=20270101-data-1';
import {bossGroups,battleEvidence,investmentCondition,shardDropStatus,rallyContainerHint} from './darkwater-boss-rewards.js?v=20270101-data-1';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadMapScene } from './map-3d-loader.js?v=20261223-continuity-1';
import { createNavigation } from './map-3d-navigation.js?v=20261223-continuity-1';
import { createRoamController, createOrbitGuard } from './map-3d-roam.js?v=20261223-continuity-1';
import { createRoamMinimap } from './map-3d-minimap.js?v=20261223-continuity-1';

const VERSION = '20261202-map-data-34';
const MAPS = {
  darkwater:{id:'darkwater',name:['黑水基地','Darkwater Research Center'],pointsTitle:['黑水点位','Darkwater markers'],apiName:'dukeDarkwater3D'},
  suburbs:{id:'suburbs',name:['城郊幻境','Suburbs Illusion'],pointsTitle:['城郊点位','Suburbs markers'],apiName:'dukeSuburbs3D'},
  janus:{id:'janus',name:['雅努斯幻境','Janus Illusion'],pointsTitle:['雅努斯点位','Janus markers'],apiName:'dukeJanus3D'}
};
const MAP = MAPS[document.body.dataset.map] || MAPS.suburbs;
let layerId = MAP.id === 'darkwater' ? window.DUKE_DARKWATER_LAYERS.fromSearch(location.search) : null;
const DATA_ROOT = `./assets/maps3d/${MAP.id}/` + (layerId ? `layers/${layerId}/` : '');
const POINTS_VERSION = MAP.id === 'darkwater' ? '20261210-map-update-1' : '20270101-data-1';
const FILTER_KEY = `duke-${MAP.id}-3d-filters-v1`;
const LANGUAGE_KEY = 'duke-language-v1';
const DEFAULT_MAX_POLAR_ANGLE = Math.PI*.495;
const $ = id => document.getElementById(id);
const UI = {
  backAtlas:['返回探索地图','Back to exploration map'],
  roamEnter:["漫游", "Roam"],
  roamControls:["漫游控制", "Roam controls"],
  nearbyArea:['附近区域','Nearby area'],
  roamOutdoorHelp:['V 锁定鼠标，按住 Alt 操作光标，Esc 解锁。P 标记脚下，Alt 点击场景表面标点。M 打开探索地图，选地标、地面或站点传送，也可切换到路线规划。靠近站点按 F 或点提示。锁定时按对应数字选楼层。通行仅供模拟，开放情况以本局为准。','V locks the mouse. Hold Alt for a cursor, Esc to unlock. P pins your position. Alt-click a surface to pin it. Press M to plan a route or travel to a marker, walkable ground or a stop. Press F at a stop or tap the prompt. With mouse look on, press the shown number to pick a floor. Travel is simulated. In-game access varies.'],
  currentRoom:["当前房间","Current room"],
  unnamedArea:["未命名区域","Unnamed area"],
  roomsUnavailable:["房间数据暂不可用","Room data unavailable"],
  roamRun:["跑步", "Run"],
  roamFly:["飞行", "Fly"],
  roamExit:["退出", "Exit"],
  roamHelp:["操作说明", "Controls"],
  roamDesktopHelp:["WASD 移动 · 左键拖动环视", "WASD to move · Left-drag to look"],
  roamFlyHelp:["Space 上升 · C 下降 · 点按 Shift 切换加速。Ctrl+W 会关闭网页。", "Space to rise · C to descend · Tap Shift to toggle speed. Ctrl+W closes the tab."],
  roamTouchHelp:["方向键移动 · 拖动环视 · ↑/↓ 升降 · 点按加速", "Arrows to move · Drag to look · ↑/↓ to fly · Tap Faster"],
  roamMoveControls:["移动方向", "Movement controls"],
  roamForward:["向前移动", "Move forward"],
  roamBackward:["向后移动", "Move backward"],
  roamLeft:["向左移动", "Move left"],
  roamRight:["向右移动", "Move right"],
  roamUp:["上升", "Rise"],
  roamDown:["下降", "Descend"],
  roamFast:["加速", "Faster"],
  roamRunStatus:["第三人称 · 跑步", "Third person · Run"],
  roamFlyStatus:["第三人称 · 飞行", "Third person · Fly"],
  roamLiftHelp:['V 锁定鼠标，按住 Alt 移动光标，按下和松开时指向同一控件才会触发。Esc 解锁。P 标记脚下，Alt 点击场景标记指定位置。M 打开探索地图，可切到战术图规划路线、跨图传送。靠近电梯、梯厅、通风管或外管时按 F，也可点提示。远处点外管先定位。能源层接缝可步行换图。样本收押区断门可直接走过。仅供模拟，实际通行以本局为准。','V locks the mouse. Hold Alt for a cursor. Press and release on the same control. Esc unlocks. P pins your position. Alt-click a surface to pin it. M opens the quick map. Switch to the tactical map to plan routes or travel between sections. Near a lift, hall, vent or outer pipe, press F or tap the prompt. Distant pipes open the map. Walk across connected Energy sections. Walk through broken gates at Sample Containment. In-game access varies.'],
  roamLoading:["准备漫游…", "Preparing roam…"],
  roamLoadFailed:["漫游暂时未能载入，请重试。", "Roaming could not load. Please retry."],
  roamNoGround:["请飞到地面附近，再切换跑步。", "Fly close to the ground before switching to Run."],
  roamNoSpawn:["附近没有可跑动位置，请换一个区域再试。", "No running start is available. Try another area."],
  qualityClear:['清晰','Clear'], qualityFast:['流畅','Fast'], quality:['画质','Quality'], switchQuality:['切换为','Switch to'],
  title:MAP.name, back2d:['返回 2D 地图','Back to 2D'], operation:['OPERATION BAGEL','OPERATION BAGEL'], pointsTitle:MAP.pointsTitle, resetFilters:['重置筛选','Reset filters'], types:['点位类型','Marker types'], selectAll:['全选','All'], clearAll:['清空','None'], statuses:['刷新分类','Spawn conditions'], multiSelect:['可多选','Multi-select'], sourcesFloors:['图层来源与楼层','Sources & floors'], floor:['楼层标记','Floor label'], allFloors:['全部楼层','All floors'], unknownFloor:['楼层未注明','Unspecified floor'], searchResults:['搜索结果','Search results'], readMap:['地图说明','Map notes'], pointCaveat:['标记不保证每局刷新或掉落。','Markers do not guarantee spawns or drops.'], heightCaveat:['配准位置与高度仅供参考，未标楼层仍待核验。','Registered positions and heights are approximate; unlabelled floors remain unverified.'], sourceCaveat:['不同来源可能重复标注同一敌人。','Different sources may mark the same enemy.'], personalCaveat:['读取本浏览器的 2D 个人点位，筛选选择单独保存。','Personal 2D markers from this browser are included. These filters are saved separately.'], sourceCredit:['资料标点：@KELZERO / 社区资料 / 客户端配置','Markers: @KELZERO / community sources / client configuration'], saved:['筛选自动保存在本机','Filters saved in this browser'], filters:['筛选','Filters'], mapTitle:[`${MAP.name[0]} · 全区域`,`${MAP.name[1]} · Full map`], switchMap:['切换地图','Switch map'], labels:['编号','IDs'], top:['俯视','Top'], overview:['总览','Overview'], perspective:['自由视角','Orbit view'], retry:['重新加载','Reload'], noPoints:['没有符合筛选的点位','No matching markers'], mapUp:['2D 上方','2D map up'], controls:['左键旋转 · 右键平移 · 滚轮缩放','Drag to orbit · Right-drag to pan · Scroll to zoom'], touchControls:['单指旋转 · 双指缩放 / 平移','One finger to orbit · Two fingers to zoom / pan'], legend:['○ 随机　◇ 条件　? 待核验','○ Random　◇ Conditional　? Unverified'], searchPlaceholder:['搜索名称、编号、备注','Search names, IDs, notes'], loadingTitle:[`正在打开${MAP.name[0]}`,`Opening ${MAP.name[1]}`], loadingData:['读取场景与点位…','Loading scene and markers…'], loadingGeometry:['读取地图模型…','Loading map geometry…'], loadingMaterials:['正在载入贴图','Loading textures'], loadingComplete:['整理场景…','Preparing scene…'], loadFailed:['地图未能完整加载','Map could not finish loading'], webglFailed:layerId ? ['浏览器无法启动 3D 渲染，请启用硬件加速后重试。','3D rendering is unavailable. Enable hardware acceleration and reload.'] : ['浏览器无法启动 3D 渲染。请启用硬件加速，或返回 2D 地图。','3D rendering is unavailable. Enable browser hardware acceleration or return to the 2D map.'], networkFailed:['资源读取失败，请重试。','An asset could not be loaded. Please retry.'], contextLost:['3D 渲染已中断，请重新加载地图。','The 3D graphics context was lost. Please reload the map.'], shown:['显示','Shown'], total:['共','Total'], pointUnit:['个点位','markers'], onScreen:['当前视野','In view'], allSelected:['已显示全部类型','All types shown'], noneSelected:['已隐藏全部类型','All types hidden'], filterSaved:['筛选已保存','Filters saved'], storageFailed:['浏览器暂时无法保存，当前选择仍然有效。','Browser storage is unavailable. Your current selections still work.'], unknown:['待核验','Unverified'], candidate:['配置候选','Configuration candidate'], approximate:['参考位置','Approximate position'], source:['来源','Source'], floorLabel:['楼层','Floor'], position:['位置','Position'], originalPosition:['原始游戏坐标','Original game coordinates'], estimatedHeight:['导航面参考高度','Estimated navigation height'], unresolvedHeight:['高度待核验','Unverified elevation'], sourceRegistered:['资料图配准','Registered from source map'], focus:['定位到这里','Focus here'], notPositioned:['该点位缺少可靠坐标，暂列在清单中。','This marker has no reliable position and is listed without a map pin.'], conditionalNote:['按本局条件开启，不保证刷新。','Availability depends on the current run.'], randomNote:['随机刷新，不保证物资种类或掉落。','Random spawn; item types and drops are not guaranteed.'], candidateNote:['候选位置与楼层仅供参考，刷新未实测；不参与导航。','Candidate position and floor are references. Spawns are unverified; excluded from navigation.'], fixedNote:['原图固定标注不等于每局开启，也不保证掉落。','A fixed source-map marker does not guarantee availability or a drop.'], unknownNote:['该点的刷新条件仍待核验。','The spawn conditions for this location remain unverified.'], sourceDetails:['点位与来源说明','Marker details & sources'], personal:['个人标记','Personal markers'], personalSource:['本浏览器的 2D 个人标记','Personal 2D markers in this browser'], close:['关闭','Close'], theme:['切换主题','Toggle theme'], search:['搜索点位','Search markers'], topLabel:['俯视 · 与 2D 同向','Top · 2D orientation'], hiddenByFilter:['已关闭所选点位详情','Selected marker hidden'], noSearch:['没有搜索结果','No search results'], unresolvedCount:['个点位待定位','markers need positioning'], unplacedTitle:['待定位点位','Markers awaiting placement'], unresolvedPosition:['位置待核验','Unverified position'], sourceLink:['查看来源 ↗','View source ↗'], materialWarning:['部分贴图未能加载，当前画面尚不完整。','Some textures failed to load. The scene is incomplete.'], loadingPoints:['读取点位中…','Loading markers…'], downloaded:['已读取','Downloaded'], loaded:['已载入','Loaded']
};
const SYMBOLS = {
  data_chassis:'M-5-6H5V6H-5Z M-3-3H3 M-3 0H3 M-3 3H-1',
  electronic:'M-5-5H5V5H-5Z M-5-2H5 M-2 1H2 M0-1V3', mechanical:'M-5-4H5V5H-5Z M-5-1H5 M-2-4V-6H2V-4 M-1 1H1V3H-1Z', gear:'M-6-3H6V5H-6Z M-3-3V-5H3V-3 M-6 0H6 M-2 0V2H2V0', medical:'M-2-6H2V-2H6V2H2V6H-2V2H-6V-2H-2Z', briefcase:'M-6-3H6V5H-6Z M-2-3V-5H2V-3 M-6 0H6', trash:'M-4-3H4L3 6H-3Z M-6-5H6 M-2-5V-7H2V-5 M-1-1V3 M2-1V3', keyroom:'M-1 0H6 M3 0V3 M6 0V2', spawn:'M0-6L5 5L0 2L-5 5Z', exit:'M0-6H-5V6H0 M-1 0H7 M4-3L7 0L4 3', portal:'M-2-6L5-2L2 5L-5 2Z', custom:'M0-6V6 M-6 0H6', gem_enemy:'M0-6L4-2L3 4L0 6L-3 4L-4-2Z M-4-2H4 M0-6V6', trial_table:'M-5-4H5V2H-5Z M-3 2L-4 6 M3 2L4 6 M-2-1H2 M0-3V1', spooky_box:'M-5-4H5V5H-5Z M-5-1H5 M-2 2H-1 M1 2H2 M-2-4L0-6L2-4', withdraw_beacon:'M-4 6V-6L5-4L1-1L-4-2 M-6 6H-1', enemy:'M-6-5L-2-3H2L6-5V5H-6Z M-4-1L-1 1 M4-1L1 1', phantom:'M0-7L7 0L0 7L-7 0Z M-3-1V2 M3-1V2'
};
SYMBOLS.event_beacon='M-5-6Q-9-2-5 2 M5-6Q9-2 5 2 M-2-4Q-4-2-2 0 M2-4Q4-2 2 0 M0-2V6 M-3 6H3';
SYMBOLS.event_beacon_candidate=SYMBOLS.event_beacon;
const CANDIDATE_TYPES = new Set(['event_beacon_candidate','gem_enemy','trial_table','spooky_box','withdraw_beacon']);
const state = { data:null, points:[], filtered:[], filteredMarkers:[], filteredPlaced:0, markerRevision:0, markers:new Map(), types:new Set(), statuses:new Set(), layers:new Set(), query:'', floor:'all', labels:false, quality:null, selected:null, language:'zh-CN', sceneReady:false, ready:false, modelStats:null, textureFailures:[], top:false, onScreen:0, renderRequested:false, pointPositions:new Map(), loading:{kind:'loadingData'}, error:null };
let roam=null,roamBusy=false,roamGeneration=0,lastFrameTime=0;
let minimap=null,roamTools=null;
const pinRay=new THREE.Raycaster();
function pickSurface(x,y){
  if(!roamTools || !roam?.active)return;
  const rect=$('scene-canvas').getBoundingClientRect();
  const u=(x-rect.left)/rect.width,v=(y-rect.top)/rect.height;
  if(u<0 || u>1 || v<0 || v>1)return;
  pinRay.setFromCamera({x:u*2-1,y:1-v*2},camera);
  const hit=pinRay.intersectObject(model,true).find(h=>h.object.visible&&h.object.isMesh);
  if(hit)roamTools.pinAt(hit.point.toArray());
  else toast(state.language==='en'?'Choose a visible surface.':'请点选场景内可见的表面。');
}
const exploreModule=import('./map-3d-explore.js?v=20270101-maps-1');
const outdoorModule=layerId?null:import('./map-3d-outdoor.js?v=20261224-outdoor-1');
let outdoor=null;
const roomLabel = $('roam-room');
let roomsReady = false, roomsFailed = false, lastRoomPose = null, currentRoom = null;
let savedFilters = null;
try { savedFilters = JSON.parse(localStorage.getItem(FILTER_KEY) || 'null'); } catch { /* Invalid saved filters use defaults. */ }
const filterVersion = MAP.id === 'darkwater' ? 5 : 3;
if (MAP.id === 'darkwater' && !(savedFilters?.version >= 5) && Array.isArray(savedFilters?.types) && savedFilters.types.includes('boss_reward')) {
  savedFilters.types = [...new Set([...savedFilters.types,'boss_encounter','boss_contract'])];
}
if (MAP.id === 'darkwater' && !(savedFilters?.version >= 3) && Array.isArray(savedFilters?.types) && savedFilters.types.includes('portal')) {
  savedFilters.types = [...new Set([...savedFilters.types, 'elevator'])];
}
if (MAP.id === 'darkwater' && !(savedFilters?.version >= 2) && Array.isArray(savedFilters?.types) && savedFilters.types.includes('container')) {
  savedFilters.types = [...new Set([...savedFilters.types,'data_chassis','server_rack','gear'])];
}
if (MAP.id === 'darkwater' && !(savedFilters?.version >= 4) && Array.isArray(savedFilters?.types) && savedFilters.types.includes('container')) {
  const split = Object.entries(window.DUKEMapSymbols.darkwaterTypes).filter(([,v])=>v[3]==='container').map(([k])=>k);
  savedFilters.types = [...new Set([...savedFilters.types,...split])];
}
state.quality=['clear','fast'].includes(savedFilters?.quality)?savedFilters.quality:'fast';
try { state.language = localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'zh-CN'; } catch { /* Defaults remain usable. */ }
const requestedLanguage = new URLSearchParams(location.search).get('lang');
if (requestedLanguage === 'en' || requestedLanguage === 'zh-CN') state.language = requestedLanguage;
const t = key => (UI[key] || [key,key])[state.language === 'en' ? 1 : 0];
const localized = (record, key='label') => {const raw=String(record?.[key]||'');return state.language==='en'?String(record?.[`${key}En`]||(record?.personal?raw:window.DUKE_I18N?.english(raw)||raw)):raw;};
const node = (tag, className, text) => { const element=document.createElement(tag); if(className)element.className=className; if(text !== undefined)element.textContent=text; return element; };
const validPosition = p => Array.isArray(p) && p.length===3 && p.every(Number.isFinite);
const isCandidate = p => CANDIDATE_TYPES.has(p.type) || /candidate|client33/.test(p.layer || '') || p.status==='candidate';
const pointName = p => localized(p,'name') || localized(p,'label') || p.id;
const pointId = p => p.personal ? p.sourceId || p.id : p.id;
const typeInfo = id => state.data?.types.find(item=>item.id===id) || {id,label:id,labelEn:id,color:'#b4c6ce'};
const statusInfo = id => state.data?.statuses.find(item=>item.id===id) || {id,label:id,labelEn:id};
const layerInfo = id => state.data?.layers.find(item=>item.id===id) || {id,label:id,labelEn:id};
const pointColor = p => MAP.id==='darkwater' && !p.personal ? markerColor(p) : /^#[0-9a-fA-F]{3,8}$/.test(p.color || '') ? p.color : typeInfo(p.type).color || '#b4c6ce';
function icon(type,color,point) {
  const url=window.DUKEMapSymbols.nativeIcon(type,point);
  if (!url) return lineIcon(type,color);
  const image=new Image(18,18);
  image.alt='';
  image.style.objectFit='contain';
  image.addEventListener('error',()=>image.replaceWith(lineIcon(type,color)),{once:true});
  image.src=url;
  return image;
}
function lineIcon(type,color) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','-9 -9 18 18'); svg.setAttribute('aria-hidden','true'); svg.setAttribute('fill','none'); svg.setAttribute('stroke',color||'#b4c6ce'); svg.setAttribute('stroke-width','1.8'); svg.setAttribute('stroke-linecap','round'); svg.setAttribute('stroke-linejoin','round');
  const glyph=type==='ore_boss'?'enemy':type;
  const path=document.createElementNS(ns,'path'); path.setAttribute('d',SYMBOLS[glyph]||window.DUKEMapSymbols.iconPath(glyph)||SYMBOLS.custom); svg.append(path);
  if(type==='keyroom'||type==='portal'){const circle=document.createElementNS(ns,'circle');circle.setAttribute('r',type==='keyroom'?'3':'2');circle.setAttribute('cx',type==='keyroom'?'-3':'0');svg.append(circle);}
  return svg;
}
function toast(message) { $('toast').textContent=message; $('toast').hidden=false; clearTimeout(toast.timer); toast.timer=setTimeout(()=>$('toast').hidden=true,3200); }
// Some sections have no lift or personal markers. Changing a setting there
// must not hide an option that wasn't available in that section's filters.
const optionalFilters={types:['custom','stairs','elevator'],statuses:['unknown'],layers:['personal']};
function saveFilters() {
  try {
    const values={...savedFilters,version:filterVersion,labels:state.labels,quality:state.quality};
    if(state.data){
      values.floor=state.floor;
      for(const [key,optional] of Object.entries(optionalFilters)){
        const enabled=new Set(state[key]),prior=savedFilters?.[key];
        for(const id of optional){
          if(!state.data[key].some(item=>item.id===id)&&(!Array.isArray(prior)||prior.includes(id)))enabled.add(id);
        }
        values[key]=[...enabled];
      }
    }
    savedFilters=values;
    localStorage.setItem(FILTER_KEY,JSON.stringify(values));
  }catch{toast(t('storageFailed'));}
}
function mapUrl(path) {
  const url = new URL(path, location.href);
  if (state.language === 'en' || new URLSearchParams(location.search).has('lang')) url.searchParams.set('lang', state.language);
  return url.href;
}
function applyLanguage() {
  if (layerId) window.DUKE_DARKWATER_LAYERS.sync3D(state.language);
  else document.querySelector('.back-link').href = mapUrl(`./?map=${MAP.id}`);
  document.documentElement.lang=state.language; document.documentElement.dataset.language=state.language;
  document.title=`${t('title')} · 3D ${state.language==='en'?'Map':'地图'} — DUKE`;
  for(const element of document.querySelectorAll('[data-ui]')) element.textContent=t(element.dataset.ui);
  for(const element of document.querySelectorAll('[data-ui-aria]'))element.ariaLabel=t(element.dataset.uiAria);
  $('language-toggle').textContent=state.language==='en'?'中文':'EN'; $('language-toggle').ariaLabel=state.language==='en'?'切换为中文':'Switch to English';
  $('point-search').placeholder=t('searchPlaceholder'); $('point-search').ariaLabel=t('search');
  for(const id of ['close-filters','close-detail','sidebar-shade']) $(id).ariaLabel=t('close');
  document.querySelector('[data-theme-toggle]').ariaLabel=t('theme');
  $('view-label').textContent=t(state.top?'topLabel':'perspective');
  $('scene-canvas').ariaLabel=state.language==='en'?`Interactive 3D map of ${MAP.name[1]}`:`可旋转、缩放的${MAP.name[0]}三维地图`;
  $('map-selector').ariaLabel=t('switchMap');for(const option of $('map-selector').options)option.textContent=MAPS[option.value].name[state.language==='en'?1:0];
  $('filter-panel').ariaLabel=t('filters'); $('point-detail').ariaLabel=state.language==='en'?'Marker details':'点位详情';
  $('zoom-in').ariaLabel=state.language==='en'?'Zoom in':'放大'; $('zoom-out').ariaLabel=state.language==='en'?'Zoom out':'缩小';
  updateQuality();
  if(state.data){buildFilters(); updateFiltered(false); if(state.selected)showDetail(state.selected);}
  updateLoadingText();renderRoamUi();
}
function checkboxRow(info,group,className) {
  const label=node('label',className), input=node('input'); input.type='checkbox';input.value=info.id;input.checked=state[group].has(info.id);input.dataset.filter=group;
  label.append(input);
  if(group==='types'){const symbol=node('span','type-symbol');symbol.append(icon(info.id,info.color));label.append(symbol);}
  label.append(node('span',group==='types'?'type-name':'',localized(info)));
  if(group==='types'){const count=node('span','type-count');count.dataset.countType=info.id;label.append(count);}
  input.addEventListener('change',()=>{input.checked?state[group].add(info.id):state[group].delete(info.id);updateFiltered();});
  return label;
}
function buildFilters() {
  $('type-filters').replaceChildren(...state.data.types.map(info=>checkboxRow(info,'types','type-row')));
  $('status-filters').replaceChildren(...state.data.statuses.map(info=>checkboxRow(info,'statuses','chip')));
  $('layer-filters').replaceChildren(...state.data.layers.map(info=>checkboxRow(info,'layers','layer-row')));
  $('floor-filter').value=state.floor; $('toggle-labels').setAttribute('aria-pressed',String(state.labels));
}
function isDarkwaterBattle(p) {
  return MAP.id==='darkwater' && !p.personal && Object.hasOwn(bossGroups,p.type);
}
function battleRoom(p) {
  if (!roomsReady || !p.worldPosition || !isDarkwaterBattle(p)) return null;
  const {x,y,z}=p.worldPosition;
  return window.darkwaterRegions.roomAt(x,y+.5,z,layerId);
}
function isHiddenMarker(p) {
  return !p.personal && window.DUKEPointVisibility.hidden(MAP.id).has(p.id);
}
function matches(p,ignoreType=false) {
  if(isHiddenMarker(p))return false;
  if(!ignoreType&&!state.types.has(p.type))return false;
  if(!state.statuses.has(p.status)||!state.layers.has(p.layer))return false;
  if(state.floor==='unknown'&&p.floors?.length)return false;
  if(!['all','unknown'].includes(state.floor)&&!p.floors?.some(f=>String(f)===state.floor))return false;
  if(state.query){
    const terms=[p.id,p.sourceId,p.name,p.nameEn,p.label,p.labelEn,p.note,p.noteEn,p.region,p.regionEn,localized(typeInfo(p.type)),localized(layerInfo(p.layer))];
    if(isDarkwaterBattle(p)){
      const room=battleRoom(p);
      terms.push(...bossGroups[p.type],p.sourceLabel,p.sourceLabelEn,room?.zh,room?.en,...(p.variants||[]).flatMap(v=>[v.name,v.nameEn]));
      if(p.type==='boss_reward')terms.push('Hematite Shards');
    }
    if(!terms.filter(Boolean).join(' ').toLocaleLowerCase().includes(state.query.toLocaleLowerCase()))return false;
  }
  return true;
}
function resetFilters() {
  state.types=new Set(state.data.types.map(item=>item.id));state.types.delete('event_beacon_candidate');state.statuses=new Set(state.data.statuses.map(item=>item.id));state.layers=new Set(state.data.layers.map(item=>item.id));state.floor='all';state.query='';$('point-search').value='';buildFilters();updateFiltered();
}
const dwLayers = layerId && window.DUKE_DARKWATER_LAYERS;
const liftMarkers = new Map();
function transferLabel(point,stop) {
  return pointName(point)+' '+stop.arrow+' '+dwLayers.label(stop.other,state.language)+
    (stop.oneWay?(state.language==='en'?' · One way':' · 单向'):'');
}
function syncLiftMarkers() {
  for(const [marker,stop] of liftMarkers) {
    const p=marker.point, name=pointName(p);
    marker.ariaLabel=roam?.active?transferLabel(p,stop):name;
    marker.title=roam?.active?marker.ariaLabel:name+' · '+localized(statusInfo(p.status));
    marker.querySelector('.lift-destination').textContent=dwLayers.label(stop.other,state.language);
  }
}
function activateMarker(p,focus) {
  if (isHiddenMarker(p)) return;
  if(roamTools?.activate(p))return;
  const stop=roam?.active && dwLayers?.departure(p,layerId);
  if (!stop) return selectPoint(p,focus);
  resetRoamTouch();
  roam.clearInput();
  setFiltersOpen(false);
  toast((state.language==='en'?'Going to ':'前往')+dwLayers.label(stop.other,state.language)+'…');
  dwLayers.travel(p,roam.getState());
}
function updateFiltered(persist=true) {
  state.filtered=state.points.filter(p=>matches(p));const selectedIds=new Set(state.filtered.map(p=>p.id));
  state.filteredMarkers=state.filtered.flatMap(p=>{const marker=state.markers.get(p.id);return marker?[{point:p,marker,position:state.pointPositions.get(p.id)}]:[];});
  state.filteredPlaced=state.filteredMarkers.length;state.markerRevision++;
  for(const [id,marker] of state.markers){const filtered=selectedIds.has(id),name=pointName(marker.point);if(!filtered&&!marker.hidden)marker.hidden=true;marker.dataset.filtered=String(filtered);marker.ariaLabel=name;marker.title=`${name} · ${localized(statusInfo(marker.point.status))}`;const label=marker.querySelector('.marker-label'),text=state.selected?.id===id||marker.point.personal?name:pointId(marker.point);if(label.textContent!==text)label.textContent=text;}
  if(state.selected&&!selectedIds.has(state.selected.id))closeDetail();
  else if(state.selected)showBattleNeighbors(state.selected);
  window.DUKEPointVisibility.renderList($('roam-hidden-points'),MAP.id,state.points);
  for(const element of document.querySelectorAll('[data-count-type]')){const id=element.dataset.countType,total=state.points.filter(p=>p.type===id).length,shown=state.filtered.filter(p=>p.type===id).length;element.textContent=`${shown} / ${total}`;}
  $('filter-count').textContent=state.language==='en'?`${state.filtered.length} / ${state.points.length} markers`:`${state.filtered.length} / ${state.points.length} 个点位`;
  $('empty-points').hidden=!state.points.length||state.filtered.length!==0||!state.sceneReady;
  $('marker-layer').classList.toggle('show-labels',state.labels);
  const unresolved=state.filtered.filter(p=>!validPosition(p.position));$('results-section').hidden=!state.query&&!unresolved.length;$('results-title').textContent=t(state.query?'searchResults':'unplacedTitle');
  const results=state.query?state.filtered.slice(0,100):unresolved;$('result-count').textContent=String(state.query?state.filtered.length:unresolved.length);
  $('search-results').replaceChildren(...results.map(p=>{
    const button=node('button','search-result');button.type='button';button.append(node('span','',pointName(p)),node('small','',`${localized(typeInfo(p.type))} · ${pointId(p)}${!validPosition(p.position)?` · ${t('unresolvedPosition')}`:''}`));
    const stop=dwLayers?.departure(p,layerId);
    if(stop)button.append(node('span','lift-search',stop.arrow+' '+dwLayers.label(stop.other,state.language)));
    button.addEventListener('click',()=>activateMarker(p,true));
    return button;
  }));
  if(state.query&&!results.length)$('search-results').append(node('p','muted',t('noSearch')));
  syncLiftMarkers();
  if(roamTools)roamTools.sync(roam.getState());
  if(persist)saveFilters();requestRender();updateCounter();
}
function makeMarkers() {
  $('marker-layer').replaceChildren();state.markers.clear();liftMarkers.clear();state.pointPositions.clear();const fragment=document.createDocumentFragment();
  for(const p of state.points){
    if(!validPosition(p.position))continue;
    const marker=node('button','map-marker');marker.type='button';marker.dataset.pointId=p.id;marker.point=p;marker.style.setProperty('--point-color',pointColor(p));marker.hidden=true;
    if(p.personal)marker.classList.add('personal-roam-pin');
    if (MAP.id==='darkwater' && !p.personal) marker.style.setProperty('--marker-bg',pinBackground(pointColor(p)));
    if(p.status==='random_source'||p.status==='random')marker.classList.add('random');if(isCandidate(p))marker.classList.add('candidate');
    const symbol=node('span','marker-icon');symbol.append(icon(p.type,pointColor(p),p));marker.append(symbol);
    const badge=p.status==='conditional'?'◇':p.status==='random_source'||p.status==='random'?'○':p.status==='unknown'||isCandidate(p)?'?':'';if(badge)marker.append(node('span','point-status',badge));
    marker.append(node('span','marker-label',pointId(p)));marker.addEventListener('click',event=>{event.stopPropagation();activateMarker(p,false);});
    const stop=dwLayers?.departure(p,layerId);
    if(stop){
      liftMarkers.set(marker,stop);
      marker.classList.add('lift-stop');
      const letter=p.name.match(/\b[A-F]\b/)?.[0]||'';
      const badge=node('span','lift-arrow',stop.arrow+letter);
      badge.ariaHidden='true';
      marker.append(badge,node('span','lift-destination'));
    }
    marker.addEventListener('focus',()=>marker.classList.add('keyboard-focus'));marker.addEventListener('blur',()=>marker.classList.remove('keyboard-focus'));
    fragment.append(marker);state.markers.set(p.id,marker);state.pointPositions.set(p.id,new THREE.Vector3(...p.position));
  }
  $('marker-layer').append(fragment);
}
if (MAP.id==='darkwater') watchColors(()=>{
  for (const marker of state.markers.values()) {
    if (marker.point.personal) continue;
    const color=pointColor(marker.point);
    marker.style.setProperty('--point-color',color);
    marker.style.setProperty('--marker-bg',pinBackground(color));
    marker.querySelector('svg')?.setAttribute('stroke',color);
  }
  if (state.selected && !state.selected.personal) showDetail(state.selected);
});
function clearSelectedMarker() {const marker=state.selected&&state.markers.get(state.selected.id);if(!marker)return;marker.classList.remove('selected');const label=marker.querySelector('.marker-label'),text=pointId(marker.point);if(label.textContent!==text)label.textContent=text;}
function hasTacticalLink(point) {
  return point?.map === 'darkwater' && point.layer === 'config' && !point.personal;
}
function syncTacticalLink(p) {
  if(!layerId)return;
  const url=new URL(location.href);
  url.searchParams.delete('marker');
  if(hasTacticalLink(p))url.searchParams.set('point',p.id);
  else url.searchParams.delete('point');
  if(url.href!==location.href)history.replaceState(history.state,'',url);
  dwLayers.setTacticalPoint(p);
}
function closeDetail() { clearSelectedMarker();state.selected=null;state.markerRevision++;$('point-detail').hidden=true;syncTacticalLink(null);requestRender(); }
function selectPoint(p,focus=false) {
  if(isHiddenMarker(p))return;
  clearSelectedMarker();state.selected=p;state.markerRevision++;const marker=state.markers.get(p.id);marker?.classList.add('selected');if(marker)marker.querySelector('.marker-label').textContent=pointName(p);showDetail(p);
  // Search results open the same detail as a marker. In roam, wait for
  // the explicit locate action before moving the player.
  if(focus){if(!roam?.active)focusPoint(p);setFiltersOpen(false);}
  requestRender();
}
function detailMeta(label,value) {const wrapper=node('div');wrapper.append(node('dt','',label),node('dd','',value));return wrapper;}
// Some encounter anchors sit directly on a stash or a contract target in the same room.
function showBattleNeighbors(p) {
  const panel=$('detail-content').querySelector('.battle-neighbors');
  if(!panel)return;
  panel.replaceChildren();
  const at=state.pointPositions.get(p.id);
  const nearby=state.filteredMarkers.filter(({point,position})=>point.id!==p.id && hasTacticalLink(point)
    && (isDarkwaterBattle(p)||isDarkwaterBattle(point)) && at.distanceToSquared(position)<=2.25);
  panel.hidden=!nearby.length;
  if(!nearby.length)return;
  panel.append(node('span','',state.language==='en'?'Nearby markers':'附近点位'));
  for(const {point} of nearby){
    const button=node('button','',pointName(point));
    button.type='button';
    button.dataset.neighbor=point.id;
    button.addEventListener('click',()=>selectPoint(point));
    panel.append(button);
  }
}
function showDetail(p) {
  syncTacticalLink(p);
  const content=$('detail-content');content.replaceChildren();const type=node('div','detail-type'),symbol=node('span','type-symbol');symbol.append(icon(p.type,pointColor(p),p));type.append(symbol,node('span','',localized(typeInfo(p.type))));content.append(type,node('h2','',pointName(p)),node('div','detail-id',pointId(p)));
  const badges=node('div','detail-badges');badges.append(node('span','',localized(statusInfo(p.status))));if(isCandidate(p))badges.append(node('span','candidate-badge',t('candidate')));if(p.approximate)badges.append(node('span','',t('approximate')));content.append(badges);
  if((layerId?hasTacticalLink(p):!p.personal)&&validPosition(p.position)){
    const hide=node('button','text-button',state.language==='en'?'Hide this marker':'隐藏此点');
    hide.type='button';hide.dataset.hidePoint=p.id;
    hide.onclick=()=>window.DUKEPointVisibility.hide(MAP.id,p.id);content.append(hide);
    if(layerId){content.append(node('div','battle-neighbors'));showBattleNeighbors(p);}
  }
  const sourceNotes=node('details','room-details point-source-details');sourceNotes.append(node('summary','',t('sourceDetails')));const note=localized(p,'note');
  const battle=isDarkwaterBattle(p);
  const evidence=battle && battleEvidence(p,state.language);
  if(note)(battle||p.type==='elevator'||(MAP.id==='darkwater' && (p.type==='exit'||p.type==='portal'||p.facilitySubtype||p.mapIconId===160716))?content:sourceNotes).append(node('p','detail-note',note));
  if(p.conditions?.length){const conditions=node('div','detail-conditions');conditions.append(node('strong','',state.language==='en'?'Conditions':'刷新条件'));for(const condition of p.conditions){const text=typeof condition==='string'?localized({label:condition}):localized(condition,'description')||localized(condition);conditions.append(node('p','',text));}content.append(conditions);}
  const floorLabel=battle&&layerId?window.DUKE_DARKWATER_LAYERS.label(layerId,state.language):null;
  const floorNumber=p.floors?.length?p.floors.map(f=>Number(f)===-1?'B1':`${f}F`).join(' / '):'';
  const floorMeta=node('dl','detail-meta');floorMeta.append(detailMeta(t('floorLabel'),[floorNumber,floorLabel,battleRoom(p)?.[state.language==='en'?'en':'zh']].filter(Boolean).join(' · ')||t('unknownFloor')));content.append(floorMeta);const meta=node('dl','detail-meta');meta.append(detailMeta(t('source'),localized(layerInfo(p.layer))));
  const posLabel=!validPosition(p.position)?t('unresolvedPosition'):p.positionStatus==='original-world'?t('originalPosition'):p.positionStatus==='encounter-anchor'?(state.language==='en'?'Encounter area anchor':'战斗区域参考点'):t('sourceRegistered');const heightLabel=p.heightStatus==='original-world'?'':p.heightStatus==='landmark-correspondence'?(state.language==='en'?'Matched landmark elevation':'地标对应高度'):/estimated|sampled/.test(p.heightStatus||'')?t('estimatedHeight'):t('unresolvedHeight');meta.append(detailMeta(t('position'),[posLabel,heightLabel].filter(Boolean).join(' · ')));sourceNotes.append(meta);
  if(evidence)content.append(evidence);
  if(battle && p.type==='boss_reward'){
    const language=Number(state.language==='en');
    content.append(node('p','detail-note',investmentCondition[language]),node('p','detail-caveat',shardDropStatus[language]),rallyContainerHint(state.language));
  }else{
    const caveat=isCandidate(p)?'candidateNote':p.status==='conditional'?'conditionalNote':/random/.test(p.status)?'randomNote':p.status==='fixed_source'?'fixedNote':'unknownNote';content.append(node('p','detail-caveat',t(caveat)));
  }
  if(p.room){const room=node('details','room-details');room.append(node('summary','',state.language==='en'?'Key room source record':'门禁房原图记录'));const lines=[`${state.language==='en'?'Card tier':'门卡等级'}: ${p.room.cardTier}`,`${state.language==='en'?'Listed cost':'图示价格'}: ${Number(p.room.listedCost).toLocaleString()}`,...Object.entries(p.room.contents||{}).map(([type,count])=>`${localized(typeInfo(type))} × ${count}`)];room.append(node('p','',lines.join('\n')),node('p','',localized({note:p.room.note},'note')));content.append(room);}
  const sourceUrl=p.sourceUrl||p.source?.url;if(sourceUrl&&(!battle||sourceUrl.startsWith('https://git.mero.moe/'))){try{const url=new URL(sourceUrl,location.href);if(['https:','http:'].includes(url.protocol)){const link=node('a','',t('sourceLink'));link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';sourceNotes.append(link);}}catch{/* Invalid source URLs are not linked. */}}
  content.append(sourceNotes);if(validPosition(p.position)){const focus=node('button','focus-point',t('focus'));focus.type='button';focus.addEventListener('click',()=>{
    if(roam?.active)roamTools.focusHere(p);
    else focusPoint(p);
    setFiltersOpen(false);
  });content.append(focus);}else content.append(node('p','detail-caveat',t('notPositioned')));
  $('point-detail').hidden=false;
}
const narrowFilters=matchMedia('(max-width:720px), (max-height:540px) and (orientation:landscape)');
function setFiltersOpen(open) {
  const panel=$('filter-panel'), trigger=$('open-filters'), shade=$('sidebar-shade');
  const wasOpen=!shade.hidden;
  open=open&&narrowFilters.matches;
  const layout=document.querySelector('.map-layout');
  layout.classList.toggle('filters-open',open);
  shade.hidden=!open;
  panel.inert=narrowFilters.matches&&!open;
  document.querySelector('.workspace').inert=open;
  // Finishing asynchronous roam setup only resets the mobile overlay.
  trigger.setAttribute('aria-expanded',String(open||layout.classList.contains('scene-drawer')));
  if(open&&!wasOpen)$('close-filters').focus({preventScroll:true});
  if(!open&&wasOpen&&narrowFilters.matches)trigger.focus({preventScroll:true});
}
narrowFilters.addEventListener('change',()=>setFiltersOpen(false));
setFiltersOpen(false);
$('filter-panel').addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!$('sidebar-shade').hidden){
    event.preventDefault();event.stopPropagation();setFiltersOpen(false);
  }
});

let renderer, scene, camera, controls, orbit, model, manifest, resizeObserver;
let viewChosen = false;
let navigationPromise, setGateVisibility, toggleGate;
// Only read the requested section on a seam crossing or confirmed jump.
async function loadNeighbor(id,signal){
  if(!dwLayers.valid(id))throw new Error('Unknown section');
  const data=await readJson(`./assets/maps3d/darkwater/layers/${id}/navigation.json?v=${VERSION}`,signal);
  if(data.mapId!=='darkwater'||data.layerId!==id)throw new Error('Unexpected navigation data');
  if(id==='layer02-1'){
    const {openSampleGates}=await import('./map-3d-passages.js?v=20261223-roam-1');
    openSampleGates(data);
  }
  return createNavigation(data);
}
// Keep one document, renderer and pointer-lock owner across Darkwater sections.
// A candidate is checked against its own navigation before any live UI changes.
let sectionCache,sectionRequest,installing=false,resetOverview=false;
// Keep a position for visits in this document. A refused Back/Forward
// should return to the live entry without rewriting either stop.
let sectionIndex=0;
function undoHistoryVisit(request){
  const distance=sectionIndex-request.index;
  if(Number.isSafeInteger(distance)&&distance)history.go(distance);
  else history.replaceState(history.state,'',request.previous);
}
const cacheModule=layerId?import('./map-3d-section-cache.js?v=20261223-continuity-1'):null;

async function sectionPoints(id,signal){
  const data=await readJson(`./assets/maps3d/darkwater/layers/${id}/points.json?v=${POINTS_VERSION}`,signal);
  if(data.map!=='darkwater'||data.layerId!==id||data.coordinateSystem?.id!==id||
     !['points','types','layers','statuses'].every(key=>Array.isArray(data[key])))throw new Error('Unexpected point data');
  return data;
}
async function sectionData(id,signal,prepared) {
  if(prepared)return {nav:prepared.nav,data:prepared.data};
  const [nav,data]=await Promise.all([loadNeighbor(id,signal),sectionPoints(id,signal)]);
  return {nav,data};
}
async function approachSection(id){
  await firstReady;
  if(sectionRequest||!roam?.active||!dwLayers.valid(id))throw new Error('No longer walking');
  return (await sectionCache.get(id)).nav;
}
function bindRoamTools(tools,navigation){
  // Outdoor navigation includes a detached floor hundreds of metres below the scene.
  // Constrain picks and pins to the same playable height range as the overview.
  const cs=layerId?state.data.coordinateSystem:{...state.data.coordinateSystem,
    minY:manifest.focusBounds.min[1],maxY:manifest.focusBounds.max[1]};
  return tools.createRoamTools({
    nav:navigation,cs,roam,layers:dwLayers,state,pointName,transferLabel,
    outdoor:outdoor?.bind(navigation,cs),
    loadNeighbor:approachSection,checkTarget,onLocalTravel:cancelSection,
    refreshPins:created=>reloadPins(navigation,created),sightEnabled,changeSight,
    pointIcon:p=>icon(p.type,pointColor(p),p),hide:isHiddenMarker,toast,
    travel:p=>activateMarker(p,false),prepare:()=>{resetRoamTouch();closeDetail();setFiltersOpen(false);}
  });
}

function resolveVisit({id,url,walking},entry,tools,points){
  const {nav,manifest:metadata}=entry;
  const params=new URLSearchParams(url.hash.slice(1));
  const stop=dwLayers.arrival(points,id,url.hash);
  if(stop){
    const landing=dwLayers.landing(nav,stop.point);
    return landing?{...stop,...landing,fastFlight:stop.fast,inLift:stop.point.elevatorSubtype==='local'}:{issue:'lift'};
  }
  if(params.has('stop'))return {issue:'lift'};
  if(params.has('seam')||params.has('landmark')||params.has('pipe')){
    const landing=tools.resolveDestination({id,nav,layers:dwLayers,points,hide:isHiddenMarker,params,walking});
    if(!landing||landing.issue)return landing||{issue:'section'};
    const flight=landing.seam?'':params.get('flight');
    return {...landing,direct:true,mode:flight==='fly'||flight==='fast'?'fly':'run',
      fastFlight:flight==='fast',inLift:landing.point?.elevatorSubtype==='local'};
  }
  const spawn=nav.getSpawn(metadata.camera?.target);
  if(!spawn)return {issue:'floor'};
  const {x,y,z}=spawn.position;
  return {position:[x,y,z],heading:metadata.camera?.roamHeading??0,mode:'run'};
}

function applySection(request,entry,tools){
  const {id,url,origin,walking,back}=request;
  const {nav,group}=entry;
  // Only the immutable source data lives in the cache. Personal pins are
  // re-read on each visit, including Back and returns through a lift.
  const data={...entry.data};
  for(const key of ['types','layers','statuses'])data[key]=data[key].slice();
  const points=displayPoints(data);
  const personal=personalData(id);
  appendPersonalPoints(personal.data,personal.items,nav,{data,points},id);
  const visit=resolveVisit(request,entry,tools,points);
  if(visit.issue)return visit.issue;
  const before=layerId;
  const gate=nav.stats.syntheticLinks===5?tools.gateVisibility(group):null;
  gate?.(true);
  installing=true;
  try{
    layerId=id;
    const result=roam.switchSection({...visit,walking,navigation:nav,
      collisionMeshes:group.userData.collisionMeshes??group.children});
    if(!result.ok){layerId=before;gate?.(false);return 'floor';}
    if(!walking)resetRoamTouch();
    if(back){
      if(Number.isSafeInteger(request.index))sectionIndex=request.index;
    }else{
      history.replaceState({...history.state,dukeSection:sectionIndex},'',origin||location.href);
      history.pushState({dukeSection:++sectionIndex},'',url);
    }
    sectionCache.activate(id);
    toggleGate?.(false);toggleGate=gate;setGateVisibility=null;
    scene.remove(model);
    model=group;manifest=entry.manifest;scene.add(model);
    navigationPromise=Promise.resolve(nav);
    for(const light of scene.children)if(light.isDirectionalLight)light.shadow.needsUpdate=true;
    renderer.shadowMap.needsUpdate=true;
    orbit.reset();resetOverview=true;
    sightJobs.clear();lastRoomPose=currentRoom=null;
    roamTools?.dispose();minimap?.dispose();
    roamTools=null;
    state.selected=null;$('point-detail').hidden=true;
    $('point-search').value=state.query='';
    setFiltersOpen(false);
    state.data=data;state.points=points;
    state.modelStats=entry.stats;state.textureFailures=entry.failedTextures;
    state.ready=Boolean(entry.stats);state.sceneReady=true;
    $('load-warning').hidden=true;
    $('loading-panel').hidden=true;
    for(const key of ['types','statuses','layers']){
      const allowed=new Set(data[key].map(item=>item.id));
      const enabled=savedFilters?.[key];
      state[key]=Array.isArray(enabled)?new Set(enabled.filter(k=>allowed.has(k))):allowed;
    }
    dwLayers.setTacticalPoint(null,'',true);
    dwLayers.sync3D(state.language);
    makeMarkers();buildFilters();updateFiltered(false);
    minimap=createRoamMinimap($('map-stage'),data.coordinateSystem);
    roamTools=bindRoamTools(tools,nav);
    if(!visit.direct&&visit.point)dwLayers.setTacticalPoint(visit.point,visit.fastFlight?'fast':visit.mode);
    if(!visit.seam&&visit.point){
      const en=state.language==='en',stop=visit.point;
      const title=layerId&&stop.type==='portal'?dwLayers.label(layerId,state.language):pointName(stop);
      toast((visit.direct?roamTools.arrivalText(stop):(en?'Arrived · ':'已到达 · ')+title)+
        (stop.canDepart===false?(en?' · No return':' · 仅抵达'):''));
    }else $('toast').hidden=true;
    entry.finished.then(done=>{
      if(model!==group)return;
      state.ready=true;
      if(done){
        state.modelStats=done.stats;state.textureFailures=done.failedTextures;
        showTextureWarning(done);
      }
      requestRender();
    });
  }finally{installing=false;}
  renderRoamUi();requestRender();
  request.resumeLook?.();
  return null;
}

function cancelSection(){
  if(!sectionRequest||installing)return;
  const previous=sectionRequest;
  sectionRequest=null;
  sectionCache?.cancelPending(previous.id);
  if(previous.back)undoHistoryVisit(previous);
  else dwLayers.sync3D(state.language);
}

async function changeSection(request){
  const {id,signal,walking,back}=request;
  if(!dwLayers.valid(id)||signal?.aborted)return 'section';
  // An implicit crossing can't override an explicit destination. For manual
  // travel the newest choice wins, even if the previous download isn't done.
  if(sectionRequest&&walking)return 'busy';
  if(!back&&id===layerId){
    cancelSection();
    return null;
  }
  sectionRequest=request;
  const cancelled=()=>{if(sectionRequest===request)cancelSection();};
  signal?.addEventListener('abort',cancelled,{once:true});
  let reason='section';
  try{
    const [,tools]=await Promise.all([firstReady,exploreModule]);
    if(sectionRequest!==request||signal?.aborted||state.error)return reason;
    if(!roam?.active&&!await beginRoam())return reason;
    if(sectionRequest!==request||signal?.aborted)return reason;
    if(back&&!roamTools.canLeave())return reason;
    const entry=await sectionCache.get(id,walking?10000:15000,request.prepared);
    if(sectionRequest!==request||signal?.aborted||!roam.active)return reason;
    const current=roam.getState();
    if(back&&!roamTools.canLeave())return reason;
    if(!signal&&current.paused&&!back)return reason;
    if(walking&&(!current.grounded||current.altCursor||!current.input.length))return reason;
    reason=applySection(request,entry,tools);
  }catch(error){
    if(sectionRequest!==request||signal?.aborted)return reason;
    console.warn('[map-3d] section change failed',error);
    reason=error.name==='TimeoutError'?'timeout':'network';
  }finally{
    signal?.removeEventListener('abort',cancelled);
    if(sectionRequest===request){
      sectionRequest=null;
      if(reason){
        if(back)undoHistoryVisit(request);
        else dwLayers.sync3D(state.language);
        if(!signal&&!walking&&(!back||roamTools?.canLeave()))toast(roamTools?.failure(reason)||t('roamLoadFailed'));
      }
    }
  }
  return reason;
}

async function checkTarget(id,key,signal){
  if(!dwLayers.valid(id))throw new Error('Unknown section');
  const cached=sectionCache?.has(id)?await sectionCache.get(id):null;
  const data=cached?.data||await sectionPoints(id,signal);
  const personal=key.startsWith('personal:');
  let point=data.points.find(p=>p.id===key);
  if(!personal&&(!point||isHiddenMarker(point)))return {point};
  const nav=cached?.nav||await loadNeighbor(id,signal);
  if(personal){
    const item=personalData(id).items.find(p=>'personal:'+p.id===key);
    point=item&&{id:key,personal:true,...personalPosition(item,data.coordinateSystem,nav,id)};
  }
  return {point,nav,data};
}
function navigationForMap() {
  navigationPromise ??= readJson(`${DATA_ROOT}navigation.json?v=${VERSION}`).then(async data=>{
    if(layerId==='layer02-1'){
      const {openSampleGates,gateVisibility}=await import('./map-3d-passages.js?v=20261223-roam-1');
      if(openSampleGates(data).stats.syntheticLinks===5)setGateVisibility=gateVisibility;
    }
    return createNavigation(data);
  }).catch(error => {
    navigationPromise = null;
    throw error;
  });
  return navigationPromise;
}
const projected=new THREE.Vector3();const screenUp=new THREE.Vector3();let lastWidth=0,lastHeight=0,frameHandle=0;
const projectedCamera=new Float64Array(32);
let projectedRevision=-1,projectedWidth=0,projectedHeight=0,projectedReady=false,groundAxes=null,groundAxesData=null,compassTransform='';
function requestRender() {if(state.renderRequested||!renderer)return;state.renderRequested=true;frameHandle=requestAnimationFrame(renderFrame);}
// Adapt the canvas only during sustained movement. Text, pins and the minimap retain full resolution.
let movementScale=1, measuredMs=0, measuredFrames=0, headroomMs=0;
function adaptResolution(elapsed, moving) {
  if (!moving || !state.ready || state.quality !== 'fast' || elapsed <= 0 || elapsed > 1000) {
    measuredMs=measuredFrames=headroomMs=0;
    return;
  }
  measuredMs += elapsed;
  measuredFrames++;
  if (measuredMs < 600 || measuredFrames < 3) return;
  const average = measuredMs / measuredFrames;
  headroomMs = average < 19 ? headroomMs + measuredMs : 0;
  let next = movementScale;
  if (average > 40) next = Math.max(.5, movementScale - .25);
  else if (headroomMs >= 5000) {
    next = Math.min(1, movementScale + .25);
    headroomMs = 0;
  }
  measuredMs=measuredFrames=0;
  if (next !== movementScale) {
    movementScale=next;
    updateQuality();
  }
}
function renderFrame(now=performance.now()) {
  state.renderRequested=false;if(!renderer||document.hidden){lastFrameTime=0;return;}
  const elapsed = lastFrameTime ? now-lastFrameTime : 0;
  const dt = elapsed > 0 ? Math.min(.05, elapsed/1000) : 1/60;
  lastFrameTime=now;
  const changed=roam?.active?roam.update(dt):controls.update();
  adaptResolution(elapsed,changed);
  const guarding=!roam?.active && model && state.sceneReady && !state.top;
  const settling=guarding && orbit.apply(model.userData.collisionMeshes??model.children,dt);
  try{drawScene();projectMarkers();}
  finally{if(guarding)orbit.restore();}
  if(changed||settling)requestRender();
  else lastFrameTime=0;
}
function drawScene() {
  // A static shadow pass needs casters outside the player's view.
  const shadowPass = renderer.shadowMap.enabled && scene.children.some(light => light.isDirectionalLight && light.shadow.needsUpdate);
  model?.userData.setRoamCulling?.(Boolean(roam?.active) && !shadowPass, camera);
  renderer.render(scene, camera);
}
// Current-section line of sight. Process old jobs first, including frames
// where the camera did not move. Only motion or changed markers add work.
const sightJobs=new Map();
const sightKey=`duke.${MAP.id}.hide-obstructed`;
let sightEnabled=true;
try{if(localStorage.getItem(sightKey)==='off')sightEnabled=false;}catch{/* Per-tab mode. */}
function changeSight(){
  sightEnabled=!sightEnabled;
  try{localStorage.setItem(sightKey,sightEnabled?'on':'off');}catch{/* The toggle still works. */}
  state.markerRevision++;
  requestRender();
  return sightEnabled;
}
function checkSight(marker,position){
  if(liftMarkers.has(marker)||marker.point.personal||marker.point.id===state.selected?.id||
     controls.target.distanceToSquared(position)<9)return true;
  const last=marker.checkedFrom;
  if(!last||last.distanceToSquared(camera.position)>.09)sightJobs.set(marker,position);
  return marker.inSight===true;
}
function runSightJobs(){
  let budget=6;
  const until=performance.now()+3;
  for(const [marker,position] of sightJobs){
    sightJobs.delete(marker);
    if(state.markers.get(marker.point.id)!==marker||marker.dataset.filtered!=='true')continue;
    marker.inSight=roam.canSee(position.x,position.y+1.4,position.z);
    (marker.checkedFrom??=new THREE.Vector3()).copy(camera.position);
    if(--budget===0||performance.now()>=until)break;
  }
}
function projectMarkers() {
  if(!camera)return;camera.updateMatrixWorld();const width=lastWidth,height=lastHeight,view=camera.matrixWorldInverse.elements,projection=camera.projectionMatrix.elements;
  let changed=projectedRevision!==state.markerRevision||projectedWidth!==width||projectedHeight!==height||projectedReady!==state.sceneReady;
  for(let i=0;i<16&&!changed;i++)changed=projectedCamera[i]!==view[i]||projectedCamera[i+16]!==projection[i];
  const useSight=roam?.active && sightEnabled;
  roamTools?.projectPipes(camera,width,height,useSight,changed);
  if(!useSight)sightJobs.clear();
  if(!changed&&!sightJobs.size)return;
  if(sightJobs.size)runSightJobs();
  projectedCamera.set(view);projectedCamera.set(projection,16);projectedRevision=state.markerRevision;projectedWidth=width;projectedHeight=height;projectedReady=state.sceneReady;
  let onScreen=0;
  // Overview, map dialogs and manual filters keep the full marker set.
  for(const {point:p,marker,position} of state.filteredMarkers){
    projected.copy(position);projected.y+=1.4;
    // On narrow screens the controls sit above the player. Keep the nearby
    // return pin beside the avatar, clear of the controls and the minimap.
    const near=roam?.active && (liftMarkers.has(marker)||p.transit)
      ? Math.min(1,Math.max(0,(2-projected.distanceTo(controls.target))/1.4)) : 0;
    if(width>720&&!p.transit)projected.y+=1.15*near;
    projected.project(camera);
    if((width<=720||p.transit) && near)projected.x+=Math.min(.55,(p.transit?320:200)/width)*near;
    const visible=state.sceneReady&&projected.z>=-1&&projected.z<=1&&Math.abs(projected.x)<=1.05&&Math.abs(projected.y)<=1.07&&
      (!useSight||checkSight(marker,position));
    if(marker.hidden===visible)marker.hidden=!visible;if(!visible)continue;onScreen++;
    if(p.personal){
      const scale=THREE.MathUtils.clamp(1.24-camera.position.distanceTo(position)*.008,.78,1.17).toFixed(2);
      if(marker.pinScale!==scale){marker.pinScale=scale;marker.style.setProperty('--pin-scale',scale);}
    }
    const x=(projected.x+1)*width*.5-14,y=(1-projected.y)*height*.5-14,transform=`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`,zIndex=state.selected?.id===p.id?'15':String(Math.max(1,Math.min(8,Math.round((1-projected.z)*1000))));
    if(marker.projectedTransform!==transform){marker.style.transform=transform;marker.projectedTransform=transform;}if(marker.projectedZIndex!==zIndex){marker.style.zIndex=zIndex;marker.projectedZIndex=zIndex;}
  }
  if(sightJobs.size)requestRender();
  state.onScreen=onScreen;updateCounter();
  screenUp.copy(mapGroundAxes().down).negate().transformDirection(camera.matrixWorldInverse);const angle=Math.atan2(screenUp.x,screenUp.y),transform=`rotate(${angle}rad)`;if(compassTransform!==transform){$('compass-arrow').style.transform=transform;compassTransform=transform;}
}
function updateCounter() {
  const counter=$('visible-count');if(!state.data){const text=t('loadingPoints');if(counter.textContent!==text)counter.textContent=text;return;}
  const placed=state.filteredPlaced,unplaced=state.filtered.length-placed;
  const text=state.language==='en'?(unplaced?`${placed} placed · ${unplaced} awaiting placement · ${state.onScreen} in view`:`${placed} markers · ${state.onScreen} in view`):(unplaced?`已定位 ${placed} · 待定位 ${unplaced} · 视野内 ${state.onScreen}`:`${placed} 个点位 · 视野内 ${state.onScreen}`);
  if(counter.textContent!==text)counter.textContent=text;
}
function qualityRatio() {
  if (state.quality === 'clear') return innerWidth >= 900 ? 2 : 1.5;
  // Limit fill cost on ultrawide monitors while keeping the controls at native resolution.
  return movementScale * Math.min(1, Math.sqrt(1600000 / Math.max(1, lastWidth * lastHeight)));
}
function updateViewDistance(active, flying) {
  if (!camera || !active) return;
  const clear = state.quality === 'clear';
  const far = flying ? 1600 : (layerId ? (clear ? 240 : 130) : (clear ? 650 : 320));
  if (camera.far !== far) {
    camera.far = far;
    camera.updateProjectionMatrix();
  }
}
function updateQuality(){const clear=state.quality==='clear',current=t(clear?'qualityClear':'qualityFast'),next=t(clear?'qualityFast':'qualityClear'),button=$('quality-toggle');button.textContent=current;button.setAttribute('aria-pressed',String(clear));button.ariaLabel=`${t('quality')}: ${current} (${Number(qualityRatio().toFixed(2))}×). ${t('switchQuality')} ${next}`;button.title=button.ariaLabel;const mode=roam?.active && roam.getState().mode;updateViewDistance(Boolean(mode),mode==='fly');if(renderer&&renderer.getPixelRatio()!==qualityRatio())renderer.setPixelRatio(qualityRatio());requestRender();}
function resize() {const stage=$('map-stage');lastWidth=stage.clientWidth;lastHeight=stage.clientHeight;if(!renderer||!lastWidth||!lastHeight)return;updateQuality();renderer.setSize(lastWidth,lastHeight,false);camera.aspect=lastWidth/lastHeight;camera.updateProjectionMatrix();requestRender();}
function setupRenderer() {
  try{renderer=new THREE.WebGLRenderer({canvas:$('scene-canvas'),antialias:false,powerPreference:'high-performance'});}catch(error){throw new Error(t('webglFailed'),{cause:error});}
  renderer.setPixelRatio(qualityRatio());renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.AgXToneMapping;renderer.toneMappingExposure=1.2;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  scene=new THREE.Scene();scene.background=new THREE.Color('#b7bec9');
  const environmentScene=new THREE.Scene();environmentScene.background=new THREE.Color(.35,.35,.35);const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(environmentScene,0,.1,100).texture;scene.environmentIntensity=.4;pmrem.dispose();
  camera=new THREE.PerspectiveCamera(45,1,.5,8000);camera.position.set(480,610,620);
  controls=new OrbitControls(camera,renderer.domElement);orbit=createOrbitGuard(camera,controls);controls.enableDamping=true;controls.dampingFactor=.12;controls.minDistance=8;controls.maxDistance=2200;controls.maxPolarAngle=DEFAULT_MAX_POLAR_ANGLE;controls.target.set(15,10,-5);controls.screenSpacePanning=true;controls.addEventListener('change',requestRender);controls.addEventListener('start',()=>{if(roamBusy)stopRoam();viewChosen=true;state.top=false;$('top-view').setAttribute('aria-pressed','false');$('view-label').textContent=t('perspective');});
  scene.add(new THREE.HemisphereLight(0xf5f3ef,0x9f9280,.6));const sun=new THREE.DirectionalLight(0xfff2dc,2.5);sun.name='Preview sunlight';sun.position.set(-220,480,280);sun.target.position.set(15,45,-5);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);sun.shadow.camera.near=1;sun.shadow.camera.far=1600;sun.shadow.camera.left=-370;sun.shadow.camera.right=370;sun.shadow.camera.top=370;sun.shadow.camera.bottom=-370;sun.shadow.bias=-.0004;sun.shadow.normalBias=.25;sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;scene.add(sun,sun.target);
  resizeObserver=new ResizeObserver(resize);resizeObserver.observe($('map-stage'));resize();
  let releasedForHistory = false;
  if (layerId) {
    window.addEventListener('pagehide', event => {
      if (event.persisted) {
        // A history snapshot must not keep the previous floor's GPU textures alive.
        releasedForHistory = true;
        sectionCache?.dispose();
        renderer.forceContextLoss();
        renderer.dispose();
      }
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted && releasedForHistory) location.reload();
    });
  }
  $('scene-canvas').addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    if (releasedForHistory) return;
    state.sceneReady=false;showError(new Error(t('contextLost')));
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)requestRender();});
}
function setCamera(position,target,fov) {if(!controls)return;orbit?.reset();viewChosen=true;if(Number.isFinite(fov)&&fov>=10&&fov<=120){camera.fov=fov;camera.updateProjectionMatrix();}controls.enableDamping=false;camera.position.fromArray(position);controls.target.fromArray(target);camera.up.set(0,1,0);camera.lookAt(controls.target);controls.update();controls.enableDamping=true;requestRender();}
function playableBounds(){const points=state.points.filter(p=>!p.personal&&validPosition(p.position));if(!points.length)return null;const bounds=new THREE.Box3().setFromPoints(points.map(p=>new THREE.Vector3(...p.position)));bounds.expandByVector(new THREE.Vector3(45,35,45));return bounds;}
function mapGroundAxes(){
  if(groundAxes&&groundAxesData===state.data)return groundAxes;
  const matrix=state.data?.coordinateSystem?.sourceImageToThreeXZ;
  // The registration includes slight shear: align the view to source-image up.
  const down=matrix?.length===3&&Number.isFinite(matrix[1]?.[0])&&Number.isFinite(matrix[1]?.[1])?new THREE.Vector3(matrix[1][0],0,matrix[1][1]).normalize():new THREE.Vector3(0,0,1);
  groundAxesData=state.data;groundAxes={right:new THREE.Vector3(down.z,0,-down.x),down};return groundAxes;
}
function configureMapLighting(){
  // Keep the approved Suburbs rig; center the same neutral rig over Janus.
  if(MAP.id!=='janus')return;const bounds=playableBounds();if(!bounds)return;
  const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3()),radius=Math.max(size.x,size.z)*.6;
  const sun=scene.children.find(light=>light.isDirectionalLight);if(!sun)return;
  sun.target.position.copy(center);sun.position.copy(center).add(new THREE.Vector3(-235,435,285));
  Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});sun.shadow.camera.updateProjectionMatrix();sun.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true;
}
function perspectiveState(){state.top=false;$('top-view').setAttribute('aria-pressed','false');$('view-label').textContent=t('perspective');}
function overview(){stopRoam();frameOverview();}
function frameOverview(){
  if(!controls)return;controls.maxPolarAngle=DEFAULT_MAX_POLAR_ANGLE;camera.fov=45;camera.updateProjectionMatrix();const bounds=playableBounds();if(!bounds){const view=manifest?.overview||{position:[480,610,620],target:[15,45,-5]};setCamera(view.position,view.target);perspectiveState();return;}
  const axes=mapGroundAxes(),target=bounds.getCenter(new THREE.Vector3()),direction=new THREE.Vector3(0,.78,0).addScaledVector(axes.right,.10).addScaledVector(axes.down,.62).normalize(),right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),direction).normalize(),up=new THREE.Vector3().crossVectors(direction,right),tanV=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),tanH=tanV*camera.aspect;let distance=100;
  for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){const corner=new THREE.Vector3(x,y,z).sub(target),depth=corner.dot(direction);distance=Math.max(distance,Math.abs(corner.dot(right))/tanH+depth,Math.abs(corner.dot(up))/tanV+depth);}
  setCamera(target.clone().addScaledVector(direction,distance*1.08).toArray(),target.toArray());perspectiveState();
}
function topView() {
  stopRoam();if(!controls)return;controls.maxPolarAngle=DEFAULT_MAX_POLAR_ANGLE;camera.fov=45;camera.updateProjectionMatrix();const playable=playableBounds(),bounds=playable?{min:playable.min.toArray(),max:playable.max.toArray()}:manifest?.focusBounds;let center=[15,45,-5],height=900;
  if(bounds?.min&&bounds?.max){center=bounds.min.map((v,i)=>(v+bounds.max[i])/2);const width=bounds.max[0]-bounds.min[0],depth=bounds.max[2]-bounds.min[2];height=Math.max(depth,width/Math.max(camera.aspect,.3))/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))*1.12;}
  const down=mapGroundAxes().down;setCamera([center[0]+down.x*.05,center[1]+height,center[2]+down.z*.05],center);state.top=true;$('top-view').setAttribute('aria-pressed','true');$('view-label').textContent=t('topLabel');
}
function closeView() {
  stopRoam();if(!controls||!validPosition(manifest?.camera?.position)||!validPosition(manifest?.camera?.target))return;
  const view=manifest.camera,offset=view.position.map((value,index)=>value-view.target[index]),distance=Math.hypot(...offset);
  const polar=distance?Math.acos(Math.max(-1,Math.min(1,offset[1]/distance))):0;
  // A source street-level camera may look upward; retain that precise angle.
  // Ordinary overview/top navigation restores the original ground-facing limit.
  controls.maxPolarAngle=Math.max(DEFAULT_MAX_POLAR_ANGLE,Math.min(Math.PI-.00001,polar+.00001));
  setCamera(view.position,view.target,view.fov);perspectiveState();
}
function focusPoint(p) {if(!validPosition(p.position)||!controls)return;stopRoam();const target=new THREE.Vector3(...p.position);const offset=camera.position.clone().sub(controls.target).normalize().multiplyScalar(64);if(offset.y<20)offset.y=35;setCamera(target.clone().add(offset).toArray(),target.toArray());orbit.focus();state.top=false;$('top-view').setAttribute('aria-pressed','false');$('view-label').textContent=t('perspective');}
function zoom(factor){if(!controls)return;if(roamBusy)stopRoam();viewChosen=true;const offset=camera.position.clone().sub(controls.target);offset.multiplyScalar(factor);offset.clampLength(controls.minDistance,controls.maxDistance);camera.position.copy(controls.target).add(offset);controls.update();requestRender();}
function updateLoadingText() {
  if(state.error){$('loading-title').textContent=t('loadFailed');$('loading-detail').textContent=state.error;return;}
  $('loading-title').textContent=t('loadingTitle');const info=state.loading;
  if(info.kind==='textures'){$('loading-detail').textContent=`${t('loadingMaterials')} ${info.done} / ${info.total}`;}
  else if(info.kind==='geometry'){$('loading-detail').textContent=`${t('loadingGeometry')} ${info.bytes?`${(info.bytes/1048576).toFixed(1)} MB`:''}`;}
  else $('loading-detail').textContent=t(info.kind||'loadingData');
}
function progress(info) {state.loading=info;updateLoadingText();if(Number.isFinite(info.percent))$('loading-progress').value=info.percent;else $('loading-progress').removeAttribute('value');if(info.kind==='textures'&&model)$('loading-panel').classList.add('compact');}
function showError(error) {state.sceneReady=false;state.ready=false;state.error=error?.message||t('networkFailed');stopRoam();$('loading-panel').hidden=false;$('loading-panel').classList.add('error');$('loading-title').textContent=t('loadFailed');$('loading-detail').textContent=state.error;$('retry-load').hidden=false;console.error(`[${MAP.id}-3d]`,error);}
async function readJson(url,signal) {const response=await fetch(url,{signal});if(!response.ok)throw new Error(`${t('networkFailed')} (${response.status})`);return response.json();}
function displayPoints(data){
  return data.points.map(p=>({...p,type:p.type==='enemy'&&p.enemyClass==='phantom'?'phantom':p.type}));
}
async function loadPoints() {
  const [data,region]=await Promise.all([readJson(`${DATA_ROOT}points.json?v=${POINTS_VERSION}`),
    outdoorModule?.then(module=>module.loadOutdoor(MAP.id,readJson))]);
  if(data.map!==MAP.id||!Array.isArray(data.points)||!Array.isArray(data.types)||!Array.isArray(data.layers)||!Array.isArray(data.statuses))throw new Error('Invalid marker data');
  state.data=data;state.points=displayPoints(data);
  outdoor=region?.configure(data,state.points);
  await importPersonalPoints();
  for(const group of ['types','statuses','layers']){const allowed=new Set(data[group].map(item=>item.id));const stored=savedFilters?.[group];state[group]=Array.isArray(stored)?new Set(stored.filter(id=>allowed.has(id))):allowed;}
  if(MAP.id!=='darkwater'){
    if(!Array.isArray(savedFilters?.types))state.types.delete('event_beacon_candidate');
    else if(!(savedFilters.version>=3) && state.types.has('fissure'))state.types.add('event_beacon');
  }
  if(outdoor && !(savedFilters?.version>=2)){
    // Preserve each explicitly cleared group independently on first use.
    if(state.types.size){
      for(const id of ['elevator','door'])if(data.types.some(t=>t.id===id))state.types.add(id);
    }
    if(state.layers.size)state.layers.add('transit');
  }
  state.floor=['all','unknown','1','2','3','-1'].includes(savedFilters?.floor)?savedFilters.floor:'all';state.labels=Boolean(savedFilters?.labels);makeMarkers();buildFilters();updateFiltered(false);
}
// The atlas owns x/y. Keep height for exact surface picks only while the
// matching 2D point has not moved. Older pins still use navigation height.
function anchorHeight(item) {
  const a=item.roamAnchor;
  return a && a.layer===item.layer && a.x===item.x && a.y===item.y &&
    Number.isFinite(a.height) ? a.height : null;
}

function personalData(section=layerId){
  try{
    const data=JSON.parse(localStorage.getItem(state.data.personalStorage?.key||'bagel-atlas-local-v1')||'{}');
    const items=Array.isArray(data?.custom)?data.custom.filter(p=>p?.map===MAP.id && (!section || p.layer===section)):[];
    return {data,items};
  }catch{return {items:[]};}
}
async function importPersonalPoints() {
  const {data,items}=personalData();
  if(!items.length)return;
  let nav=null;
  try {
    if (items.some(p=>!validPosition([p.worldPosition?.x,p.worldPosition?.y,p.worldPosition?.z]))) {
      nav=await navigationForMap();
    }
  } catch { /* Personal markers remain listed when height data cannot be read. */ }
  appendPersonalPoints(data,items,nav);
}
function personalPosition(item,coordinates,nav,section){
  const world=item.worldPosition;
  if(item.coordinateSpace==='source-world'&&validPosition([world?.x,world?.y,world?.z]))
    return {position:[-world.x,world.y,world.z],heightStatus:'original-world'};
    const layer=coordinates?.layers?.find(part=>part.id===item.layer);
    const matrix=coordinates?.layers?layer?.sourceImageToThreeXZ:coordinates?.sourceImageToThreeXZ||state.data.sourceImageToThreeXZ;
  if(Number.isFinite(item.x)&&Number.isFinite(item.y)&&matrix?.length===3){
    const x=item.x*matrix[0][0]+item.y*matrix[1][0]+matrix[2][0];
    const z=item.x*matrix[0][1]+item.y*matrix[1][1]+matrix[2][1];
    const y=anchorHeight(item)??(section&&layer?nav?.findGround({x,y:layer.maxY,z},
      {radius:.15,maxRise:.1,maxDrop:layer.maxY-layer.minY+.1})?.position.y:sampleNavigationHeight(nav,x,z));
    if(Number.isFinite(y))return {position:[x,y,z],heightStatus:'navmesh-estimated'};
  }
  return {position:null,heightStatus:'unresolved'};
}
function appendPersonalPoints(personal,items,nav,source=state,section=layerId) {
  if(!items.length)return;
  const coordinates=source.data.coordinateSystem;
  if(!source.data.layers.some(l=>l.id==='personal'))source.data.layers.push({id:'personal',label:'个人标记',labelEn:'Personal markers'});
  for (const id of ['stairs','elevator']) {
    if (!items.some(item=>item.type===id) || source.data.types.some(type=>type.id===id)) continue;
    const [label,labelEn]=window.DUKEMapSymbols.personalKinds[id];
    source.data.types.push({id,label,labelEn,color:window.DUKEMapSymbols.color({type:id})});
  }
  if(!source.data.types.some(type=>type.id==='custom'))source.data.types.push({id:'custom',label:'个人标记',labelEn:'Personal markers',color:'#a7b5fa'});
  if(!source.data.statuses.some(status=>status.id==='unknown'))source.data.statuses.push({id:'unknown',label:'待核验',labelEn:'Unverified'});
  const ids=new Set(source.points.map(p=>p.id));
  for(const item of items){
    const id=`personal:${item.id}`;if(ids.has(id))continue;ids.add(id);
    const {position,heightStatus}=personalPosition(item,coordinates,nav,section);
    source.points.push({id,sourceId:String(item.id||''),name:String(item.label||item.name||'个人标记'),nameEn:String(item.label||item.name||'Personal marker'),type:source.data.types.some(type=>type.id===item.type)?item.type:'custom',layer:'personal',status:'unknown',floors:Array.isArray(item.floors)?item.floors:[],position,heightStatus,positionStatus:heightStatus==='original-world'?'original-world':'registered-image',approximate:heightStatus!=='original-world',note:String(personal.notes?.[item.id]??item.note??''),noteEn:String(personal.notes?.[item.id]??item.note??''),color:item.color,personal:true,useTypeIcon:item.useTypeIcon===true});
  }
}

function reloadPins(nav,created){
  const {data,items}=personalData();
  const selected=state.selected?.id;
  state.points=state.points.filter(p=>!p.personal);
  const prior=new Set(state.data.types.map(t=>t.id));
  const hadLayer=state.data.layers.some(l=>l.id==='personal');
  const hadUnknown=state.data.statuses.some(t=>t.id==='unknown');
  appendPersonalPoints(data,items,nav);
  if(items.length){
    if(!hadLayer||created)state.layers.add('personal');
    if(!hadUnknown||created)state.statuses.add('unknown');
    for(const type of state.data.types)if(!prior.has(type.id))state.types.add(type.id);
    const pin=created&&state.points.find(p=>p.personal&&p.sourceId===created);
    if(pin){
      state.types.add(pin.type);
      // Keep compatible filters, but don't let a stale search or floor hide
      // the pin just saved by this tab. Storage updates never clear filters.
      if(!['all','unknown'].includes(state.floor)&&!pin.floors.some(f=>String(f)===state.floor))state.floor='all';
      if(state.query&&!matches(pin))$('point-search').value=state.query='';
    }
  }
  if(state.selected?.personal)closeDetail();
  makeMarkers();
  if(selected && state.selected)state.markers.get(selected)?.classList.add('selected');
  buildFilters();
  // A new pin turns on its own layer, type and status. Remember this on
  // the return trip too, even when preferences predate the first pin.
  updateFiltered(Boolean(created));
  roamTools?.pinsChanged();
}

// Older atlas pins only have image X/Y. Use the same indexed navigation
// for initial import and storage updates; never invent a floor at Y=0.
function sampleNavigationHeight(nav,x,z) {
  if(!nav)return null;
  let y,nearest=Infinity;
  for(const p of state.points){
    if(p.personal||!validPosition(p.position))continue;
    const d=(p.position[0]-x)**2+(p.position[2]-z)**2;
    if(d<nearest){nearest=d;y=p.position[1];}
    }
  if(!Number.isFinite(y))return null;
  const ground=nav.findGround({x,y,z},{radius:0,maxDrop:150,maxRise:150})||
    nav.getSpawn({x,y,z},{maxDistance:8,maxVerticalDistance:150,allowFallback:false});
  return ground?.position.y;
}
function showTextureWarning(loaded){
  $('load-warning').replaceChildren();
  $('load-warning').hidden=true;
    if(loaded.failedTextures?.length){const warning=$('load-warning');warning.append(node('span','',`${t('materialWarning')} (${loaded.failedTextures.length})`));const retry=node('button','',t('retry'));retry.addEventListener('click',()=>location.reload());warning.append(retry);warning.hidden=Boolean(roam?.active);}
}
async function start() {
  const help=node('p');help.dataset.ui=layerId?'roamLiftHelp':'roamOutdoorHelp';
    $('roam-help').querySelector('.roam-help-content').prepend(help);
  applyLanguage();
  if (roomLabel) void loadRoomRegions();
  try {
    if(state.language==='en'&&window.DUKE_I18N)await window.DUKE_I18N.load();
    setupRenderer();
    // Begin the small navigation request alongside the chosen scene. Orbit remains available if it fails.
    void navigationForMap().catch(()=>{});
    let pointsReady = false;
    function enableScene() {
      if (!pointsReady || !model || state.sceneReady || state.error) return;
      state.sceneReady = true;
      configureMapLighting();
      if (!viewChosen) {
        overview();
        const params=new URLSearchParams(location.search);
        const requested=layerId&&(params.get('point') || params.get('marker'));
        const target=requested&&state.points.find(p=>p.id===requested&&hasTacticalLink(p));
        if(target && !isHiddenMarker(target)){
          state.types.add(target.type);state.statuses.add(target.status);state.layers.add(target.layer);
          if(!matches(target))state.floor='all';
          buildFilters();updateFiltered(false);selectPoint(target,true);
        }else {
          if(requested && window.DUKEPointVisibility.hidden('darkwater').has(requested))syncTacticalLink(null);
          const arrival=layerId&&!requested?dwLayers.arrival(state.points,layerId):null;
          void beginRoam(manifest?.camera?.roamHeading,arrival,!requested);
        }
      }
      $('empty-points').hidden = !state.points.length || state.filtered.length !== 0;
      $('loading-panel').classList.add('compact');
      renderRoamUi();
      requestRender();
    }
    const pointsPromise = loadPoints().then(() => {
      pointsReady = true;
      enableScene();
    });
    const mapPromise = loadMapScene(`${DATA_ROOT}scene.json?v=${VERSION}`, {
      renderer, onProgress: progress, onRender: requestRender,
      onGeometry(group, metadata) {
        model = group;
        manifest = metadata;
        scene.add(group);
        enableScene();
        requestRender();
      }
    });
    const [, loaded] = await Promise.all([pointsPromise, mapPromise]);
    if (state.error) return;
    state.modelStats = loaded.stats;
    state.textureFailures = loaded.failedTextures || [];
    progress({kind:'loadingComplete',percent:99});
    await renderer.compileAsync(scene, camera);
    if (state.error) return;
    for (const light of scene.children) if (light.isDirectionalLight) light.shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
    drawScene();
    state.ready = true;
    $('loading-panel').hidden=true;state.loading={kind:'loadingComplete'};
    if(layerId){
      const {createSectionCache}=await cacheModule;
      sectionCache=createSectionCache({renderer,load:sectionData,onRender:requestRender,
        url:id=>`./assets/maps3d/darkwater/layers/${id}/scene.json?v=${VERSION}`});
      sectionCache.prime(layerId,{...loaded,nav:await navigationForMap().catch(()=>null),data:state.data});
    }
    showTextureWarning(loaded);
    updateFiltered(false);requestRender();
  } catch(error) {showError(error);}
}

async function loadRoomRegions() {
  try {
    await window.darkwaterRegions.load();
    roomsReady = true;
  } catch {
    roomsFailed = true;
  }
  if (roomsReady && state.data && state.query) updateFiltered(false);
  if (roomsReady && state.selected && isDarkwaterBattle(state.selected)) showDetail(state.selected);
  if (roam?.active) renderRoamUi();
}

function updateRoamPose(x, z, heading, y) {
  if(installing)return;
  minimap?.update(x, z, heading, y);
  roamTools?.pose(x,z,heading,y);
  if (!roomLabel) return;
  if (roomsReady && (!lastRoomPose || x !== lastRoomPose.x || y !== lastRoomPose.y || z !== lastRoomPose.z)) {
    // Sample the avatar's torso in Unity space so a small floor seam cannot hide the room.
    currentRoom = window.darkwaterRegions.roomAt(-x, y + .7, z, layerId);
    if (!lastRoomPose) lastRoomPose = {};
    lastRoomPose.x = x;
    lastRoomPose.y = y;
    lastRoomPose.z = z;
  }
  let name = '…';
  if (roomsFailed) name = t('roomsUnavailable');
  if (roomsReady) name = currentRoom?.[state.language === 'en' ? 'en' : 'zh'] || t('unnamedArea');
  if (roomLabel.textContent !== name) roomLabel.textContent = name;
}

function renderRoamUi() {
  if(installing)return;
  const current=roam?.getState(),active=Boolean(current?.active),flying=current?.mode==='fly';
  updateViewDistance(active,flying);
  toggleGate?.(active);
  roamTools?.sync(current);
  if(active && layerId)dwLayers.syncLandingMode(current);
  if(active)updateRoamPose(current.position[0],current.position[2],current.heading,current.position[1]);
  else minimap?.hide();
  const setText=(element,text)=>{if(element.textContent!==text)element.textContent=text;};
  const setPressed=(id,pressed)=>{const element=$(id),value=String(pressed);if(element.getAttribute('aria-pressed')!==value)element.setAttribute('aria-pressed',value);};
  $('roam-toggle').disabled=!state.sceneReady||roamBusy;setText($('roam-toggle'),t(roamBusy?'roamLoading':'roamEnter'));setPressed('roam-toggle',active);
  // The compact progress panel shares the space used by the roaming controls.
  if (!state.ready && !state.error) $('loading-panel').hidden = active;
  if (state.ready && state.textureFailures.length) $('load-warning').hidden = active;
  $('roam-panel').hidden=!active;$('roam-touch').hidden=!active;$('roam-height-controls').hidden=!active||!flying;
  if(document.body.dataset.roaming!==String(active)){document.body.dataset.roaming=String(active);state.markerRevision++;syncLiftMarkers();}
  setPressed('roam-mode-run',!flying);setPressed('roam-mode-fly',flying);
  $('roam-flight-fast').hidden=!active||!flying;setPressed('roam-flight-fast',Boolean(current?.fastFlight));
  setText($('roam-status'),active&&!matchMedia('(any-pointer:coarse)').matches?
    (current.locked?(state.language==='en'?'Hold Alt · Cursor    Esc · Unlock':'按住 Alt 操作光标　Esc 解锁'):(state.language==='en'?'WASD · Move    F · Use    P · Pin':'WASD 移动　F 互动　P 标点')):t(flying?'roamFlyStatus':'roamRunStatus'));
  setText($('view-label'),t(active?(flying?'roamFlyStatus':'roamRunStatus'):(state.top?'topLabel':'perspective')));
  for(const element of document.querySelectorAll('.mouse-help'))setText(element,t(active?'roamDesktopHelp':'controls'));
  for(const element of document.querySelectorAll('.touch-help'))setText(element,t(active?'roamTouchHelp':'touchControls'));
}
async function beginRoam(initialHeading,arrival=null,readDestination=false) {
  if(!state.sceneReady||roamBusy)return false;
  if(roam?.getState().active)return true;
  const generation=++roamGeneration;roamBusy=true;renderRoamUi();
  try {
    const [navigation,tools]=await Promise.all([navigationForMap(),exploreModule]);
    if(generation!==roamGeneration)return false;
    if(!roam){
      minimap=createRoamMinimap($('map-stage'),state.data.coordinateSystem);
      roam=createRoamController({
        scene,camera,canvas:$('scene-canvas'),controls,navigation,collisionMeshes:model.userData.collisionMeshes ?? model.children,
        isCameraPassage:layerId?(position,dir)=>Boolean(tools.seamIntent(layerId,position,dir)):null,
        requestRender,onChange:renderRoamUi,onPoseChange:updateRoamPose,onAltPoint:pickSurface,
        onError:reason=>{if(reason!=='no-ground')toast(t('roamLoadFailed'));}
      });
    }
    if(tools&&!roamTools)roamTools=bindRoamTools(tools,navigation);
    let landing=arrival && dwLayers.landing(navigation,arrival.point);
    if(readDestination && !arrival && (layerId?/^#(pipe|landmark|seam)=/:/^#landmark=/).test(location.hash)){
      const params=new URLSearchParams(location.hash.slice(1));
      landing=roamTools.destination(params);
      if(landing&&!landing.issue){
        const flight=params.get('flight');
        arrival=landing.seam?{mode:'run',direct:true}:{point:landing.point,mode:['fast','fly'].includes(flight)?'fly':'run',fast:flight==='fast',direct:true};
      }else{
        history.replaceState(history.state,'',location.pathname+location.search);
        if(params.has('seam')||params.has('landmark')){
          toast(roamTools.failure(landing?.issue||'section'));
          return false;
        }
        // Keep existing external pipe bookmarks usable on a mismatched map.
        landing=null;
        toast(state.language==='en'?'Pipe unavailable. Starting at the default entrance.':'外管不可用，已从本图默认入口开始漫游。');
      }
    }
    if(outdoor && !arrival && state.selected){
      // Enter at the same checked spot as Locate and M. The initial spawn
      // may fall back to the map entrance, an explicit destination must not.
      landing=roamTools.destination(new URLSearchParams({landmark:state.selected.id}));
      if(landing.issue){toast(roamTools.failure(landing.issue));return false;}
      arrival={point:landing.point,mode:'run',direct:true};
    }
    if(arrival && !landing){
      focusPoint(arrival.point);
      toast(state.language==='en'?'No safe landing nearby. Showing the stop.':'附近没有可站立的位置，已定位到站点。');
      return false;
    }
    const resume=!arrival&&!state.selected&&!Number.isFinite(initialHeading);
    const preferred=validPosition(state.selected?.position)?state.selected.position:manifest?.camera?.target;
    closeDetail();setFiltersOpen(false);lastFrameTime=0;
    if(setGateVisibility && !toggleGate)toggleGate=setGateVisibility(model);
    toggleGate?.(true);
    const result=roam.enter({
      resume,mode:arrival?.mode||'run',position:landing?.position||preferred,
      heading:landing?.heading??initialHeading,pitch:landing?.pitch,inLift:arrival?.point?.elevatorSubtype==='local'
    });
    if(result?.ok===false){toast(t('roamNoSpawn'));return false;}
    if(landing?.seam){
      toast((state.language==='en'?'Entered · ':'已步行进入 · ')+dwLayers.label(layerId,state.language));
    }else if(arrival){
      if(arrival.fast)roam.setInput('fast',true);
      const en=state.language==='en';
      const stop=arrival.point;
      if(!arrival.direct)dwLayers.setTacticalPoint(stop,arrival.fast?'fast':arrival.mode);
      const title=layerId&&stop.type==='portal'?dwLayers.label(layerId,state.language):pointName(stop);
      toast((arrival.direct?roamTools.arrivalText(stop):(en?'Arrived · ':'已到达 · ')+title)+(stop.canDepart===false?(en?' · No return':' · 仅抵达'):''));
    }
    requestRender();return true;
  }catch(error){console.warn('[map-3d] roaming unavailable',error);toast(t('roamLoadFailed'));return false;}
  finally{if(generation===roamGeneration){roamBusy=false;renderRoamUi();}}
}
function stopRoam() {
  cancelSection();
  roamGeneration++;roamBusy=false;
  if(roam?.getState().active)roam.exit({remember:true});
  resetRoamTouch();
  lastFrameTime=0;renderRoamUi();
  if(resetOverview){resetOverview=false;frameOverview();}
}
function resetRoamTouch() {
  for(const element of document.querySelectorAll('[data-roam-input]')){
    const captured=[...(element.roamPointers||[])];element.roamPointers?.clear();
    for(const id of captured)try{if(element.hasPointerCapture(id))element.releasePointerCapture(id);}catch{/* The browser may have already released capture. */}
    roam?.setInput(element.dataset.roamInput,false);if(element.getAttribute('aria-pressed')==='true')element.setAttribute('aria-pressed','false');
  }
}
function setRoamMode(mode) {
  if(!roam?.getState().active)return false;
  const result=roam.setMode(mode);if(result?.ok===false)toast(t(result.reason==='no-ground'?'roamNoGround':'roamLoadFailed'));else{roam.clearInput();resetRoamTouch();}renderRoamUi();requestRender();return result;
}
{
  const syncPins=()=>{if(roamTools)roamTools.reload();};
  window.addEventListener('storage',e=>{if(e.key==='bagel-atlas-local-v1'||e.key===null)syncPins();});
  window.addEventListener('pageshow',e=>{if(e.persisted)syncPins();});
}
window.addEventListener('blur',resetRoamTouch);
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetRoamTouch();});
$('roam-toggle').addEventListener('click',()=>{if(roam?.getState().active)stopRoam();else beginRoam();});
$('roam-mode-run').addEventListener('click',()=>setRoamMode('run'));
$('roam-mode-fly').addEventListener('click',()=>setRoamMode('fly'));
$('roam-exit').addEventListener('click',stopRoam);
$('roam-flight-fast').addEventListener('click',()=>{if(roam?.getState().mode==='fly')roam.setInput('fast',!roam.getState().fastFlight);});
$('roam-flight-fast').addEventListener('keydown',event=>{if(event.code==='Space'||event.code==='Enter'){event.preventDefault();if(!event.repeat)event.currentTarget.click();}});
$('roam-flight-fast').addEventListener('keyup',event=>{if(event.code==='Space'||event.code==='Enter')event.preventDefault();});
for(const button of document.querySelectorAll('[data-roam-input]')) {
  const pointers=new Set();button.roamPointers=pointers;
  const release=event=>{pointers.delete(event.pointerId);roam?.setInput(button.dataset.roamInput,pointers.size>0);button.setAttribute('aria-pressed',String(pointers.size>0));};
  button.addEventListener('pointerdown',event=>{if(!roam?.getState().active)return;event.preventDefault();pointers.add(event.pointerId);button.setPointerCapture(event.pointerId);roam.setInput(button.dataset.roamInput,true);button.setAttribute('aria-pressed','true');});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,release);
  button.addEventListener('keydown',event=>{if(event.code==='Space'||event.code==='Enter'){event.preventDefault();roam?.setInput(button.dataset.roamInput,true);button.setAttribute('aria-pressed','true');}});
  button.addEventListener('keyup',event=>{if(event.code==='Space'||event.code==='Enter'){event.preventDefault();roam?.setInput(button.dataset.roamInput,false);button.setAttribute('aria-pressed','false');}});
  button.addEventListener('blur',()=>{pointers.clear();roam?.setInput(button.dataset.roamInput,false);button.setAttribute('aria-pressed','false');});
}


$('point-search').addEventListener('input',()=>{state.query=$('point-search').value.trim();if(state.data)updateFiltered(false);});
$('floor-filter').addEventListener('change',()=>{state.floor=$('floor-filter').value;updateFiltered();});
$('types-all').addEventListener('click',()=>{if(!state.data)return;state.types=new Set(state.data.types.map(type=>type.id));buildFilters();updateFiltered();});
$('types-none').addEventListener('click',()=>{if(!state.data)return;state.types.clear();buildFilters();updateFiltered();});
for(const id of ['reset-filters','empty-reset'])$(id).addEventListener('click',()=>{if(state.data)resetFilters();});
$('toggle-labels').addEventListener('click',()=>{state.labels=!state.labels;$('toggle-labels').setAttribute('aria-pressed',String(state.labels));$('marker-layer').classList.toggle('show-labels',state.labels);saveFilters();});
$('quality-toggle').addEventListener('click',()=>{state.quality=state.quality==='clear'?'fast':'clear';updateQuality();saveFilters();});
$('reset-view').addEventListener('click',overview);$('top-view').addEventListener('click',topView);$('zoom-in').addEventListener('click',()=>zoom(.78));$('zoom-out').addEventListener('click',()=>zoom(1.28));
$('close-detail').addEventListener('click',closeDetail);$('open-filters').addEventListener('click',()=>setFiltersOpen(true));for(const id of ['close-filters','sidebar-shade'])$(id).addEventListener('click',()=>setFiltersOpen(false));
$('retry-load').addEventListener('click',()=>location.reload());
$('language-toggle').addEventListener('click',async()=>{const next=state.language==='en'?'zh-CN':'en';if(window.DUKE_I18N){const success=await window.DUKE_I18N.setLanguage(next);if(!success)return;}state.language=next;try{localStorage.setItem(LANGUAGE_KEY,state.language);}catch{/* This tab can still switch languages. */}applyLanguage();});
window.addEventListener('storage',event=>{if(event.key===LANGUAGE_KEY){state.language=event.newValue==='en'?'en':'zh-CN';applyLanguage();}});
window.addEventListener('mapvisibilitychange',({detail})=>{
  if((!detail || detail===MAP.id) && state.sceneReady){updateFiltered(false);roamTools?.refreshMap();}
});
window.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.defaultPrevented||event.repeat||event.isComposing)return;
  if(event.target===$('point-search'))return; // Keep the native search clear action.
  if(!$('sidebar-shade').hidden)return setFiltersOpen(false);
  if(!$('point-detail').hidden)return closeDetail();
  stopRoam();
});
const mapApi={getState:()=>({mapId:MAP.id,layerId,placedCount:state.points.filter(p=>validPosition(p.position)).length,unplacedCount:state.points.filter(p=>!validPosition(p.position)).length,ready:state.ready,loadingStage:state.loading.kind,quality:state.quality,pixelRatio:renderer?.getPixelRatio()||0,totalPoints:state.points.length,filteredCount:state.filtered.length,renderedMarkerCount:state.onScreen,selectedId:state.selected?.id||null,typeCounts:Object.fromEntries((state.data?.types||[]).map(type=>[type.id,{total:state.points.filter(p=>p.type===type.id).length,shown:state.filtered.filter(p=>p.type===type.id).length}])),enabledTypes:[...state.types],statusFilters:[...state.statuses],enabledLayers:[...state.layers],roam:roam?.getState()||{active:false,mode:'run'},model:{meshes:state.modelStats?.meshes || model?.children.length || 0,triangles:renderer?.info.render.triangles||0,drawCalls:renderer?.info.render.calls||0,textureCount:state.modelStats?.textures||0},orbitGuard:orbit?.getState(),cameraPosition:(!roam?.active&&orbit?.position)||camera?.position.toArray(),target:controls?.target.toArray(),errors:[...(state.error?[state.error]:[]),...state.textureFailures]}),enterRoam:heading=>beginRoam(heading),exitRoam:stopRoam,setRoamMode,getPoint:id=>state.points.find(p=>p.id===id),focusPoint:id=>{const p=state.points.find(p=>p.id===id);if(p)selectPoint(p,true);},setView:view=>{if(view==='top')topView();else if(['close','beach'].includes(view)&&validPosition(manifest?.camera?.position)&&validPosition(manifest?.camera?.target)){closeView();}else overview();}};
window.dukeMap3D=mapApi;window[MAP.apiName]=mapApi;
$('map-selector').value=MAP.id;$('map-selector').addEventListener('change',()=>{const next=$('map-selector').value;if(MAPS[next]&&next!==MAP.id)location.href=mapUrl(`./${next}-3d.html?v=${VERSION}`);});
const firstReady=start();
if(layerId){
  dwLayers.onSwitch(changeSection);
  window.addEventListener('popstate',event=>{
    const url=new URL(location.href),id=dwLayers.fromSearch(url.search);
    const index=event.state?.dukeSection;
    if(id===layerId){
      if(Number.isSafeInteger(index))sectionIndex=index;
      sectionRequest=null;dwLayers.sync3D(state.language);return;
    }
    const previous=new URL(url);
    previous.searchParams.set('layer',layerId);
    previous.searchParams.set('floor',Number(layerId[6]));
    previous.hash='';
    void changeSection({id,url,back:true,previous,index});
  });
}
