const maps=[
  {id:'janus',zh:'雅努斯幻境',en:'Janus Illusion'},
  {id:'suburbs',zh:'城郊幻境',en:'Suburbs Illusion'},
  {id:'darkwater',zh:'黑水基地',en:'Darkwater Research Center'}
];
import {sleeve} from './sleeves.js?v=20261230-os-1';
import {makeAtlas,prepareAtlas} from './atlas.js?v=20261230-os-1';

const route=()=>location.hash==='#showcase'?'discs':location.hash.slice(1)||'shelf';
let sheet, serial=0;
const $ = s => document.querySelector(s);
const root = document.documentElement;
const library = $('#library'), stage = $('#stage');
const quick = $('#quick'), prefs = $('#prefs'), query = $('#query');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const portrait = matchMedia('(max-aspect-ratio: 9/10)');
const tapes = [
  ['maps', '探索地图', 'Explore', 'Map archive', '选择地图', 'Select map'],
  ['gallery', '物资图鉴', 'Items', 'Item index', '查看图鉴', 'Browse items'],
  ['agents', '代理人资料', 'Agents', 'Agent archive', '进入档案', 'Open archive'],
  ['banners', '卡池日历', 'Calendar', 'Signal calendar', '查看日历', 'View dates'],
  ['discs', '驱动盘规划', 'Discs', 'Drive disc lab', '开始规划', 'Plan discs'],
  ['team', '配队合轴', 'Teams', 'Team builder', '检查配队', 'Build team'],
  ['materials', '养成材料', 'Materials', 'Material planner', '计算材料', 'Plan materials'],
  ['oracle', '绳匠灵签', 'Fortune', 'Proxy fortune', '抽取灵签', 'Draw a slip'],
  ['tuning', '抽卡期望', 'Pulls', 'Expected pulls', '计算期望', 'Check odds'],
];
// All routes beyond the selector run the original full tools in the same origin.
const destinations = {
  gallery:'gallery.html', agents:'agents.html', banners:'banners.html',
  discs:'disc-planner.html', team:'team.html',
  materials:'materials.html', tuning:'banners.html#target-expectation', oracle:'oracle.html',
  janus:'index.html?map=janus', suburbs:'index.html?map=suburbs', darkwater:'darkwater-tactical.html',
  'janus-3d':'janus-3d.html','suburbs-3d':'suburbs-3d.html','darkwater-3d':'darkwater-3d.html',
};
const directory=[
  ...tapes,
  ...maps.map(m=>[m.id,m.zh,m.en]),
  ['janus-3d','雅努斯 3D 漫游','Janus 3D roam'],
  ['suburbs-3d','城郊 3D 漫游','Suburbs 3D roam'],
  ['darkwater-3d','黑水基地漫游','Darkwater 3D roam']
];
const keywords={
  gallery:'物资 图鉴 蓝图 拍卖行 武备 秘闻 gallery collection loot gear',
  team:'配队与合轴 合轴跟练 队伍 rotations',agents:'代理人资料 角色',
  discs:'驱动盘规划 刷盘 换盘 配装 展柜 毕业度 showcase graduation disc planner',tuning:'保底 概率 pity gacha odds',
  materials:'养成计算 材料计算 养成计算器 升级 素材 farming upgrade',oracle:'求签 抽签 运势 fortune slip',
  maps:'搜打撤 贝果计划 2D 地图 operation bagel',
  darkwater:'黑水 分层 立体 战术 能源层 实验层 阿塔庄园 floor map',banners:'卡池 日历 banner'
};
const count = tapes.length;
library.style.setProperty('--tape-count',count);
$('#total').textContent=String(count).padStart(2,'0');
const wrap = k => (k % count + count) % count;
const number = i => String(wrap(i) + 1).padStart(2,'0');
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k,v) => { try { localStorage.setItem('duke-os-' + k, v); } catch {} };
const setting = k => read('duke-os-' + k);
let lang = (new URLSearchParams(location.search).get('lang') || read('duke-language-v1') ||
  setting('lang') || 'zh-CN').startsWith('en') ? 'en' : 'zh-CN';
let reduce = setting('motion') === null ? motion.matches : setting('motion') === 'true';
const clickSound=(deep=false)=>window.dukeSound?.play(deep);
let position = history.state?.tape ?? Math.max(0,Math.min(count-1,(parseInt(new URL(location.href).searchParams.get("tape"),10)||1)-1)), onShelf = false, model, pending;
const text = (zh, en) => lang === 'en' ? en : zh;
function url(file){
  if(file==='maps')return '#maps';
  const u=new URL(destinations[file],location.href);
  u.searchParams.set('lang',lang);
  return u.href;
}
function setPreference(key,value){
  try{localStorage.setItem(key,value);}catch{}
}
function appearance(){
  return read('bagel-theme-v1')==='light' ? 'studio' : 'night';
}

function syncSound() {
  const audio=window.dukeSound?.enabled===true;
  $('#audio').checked = audio;
  $('#sound use').setAttribute('href',audio?'#i-sound':'#i-off');
  $('#sound').setAttribute('aria-pressed',String(audio));
}
function changeSound() {
  window.dukeSound?.setEnabled(!window.dukeSound.enabled);
  syncSound();
}
$('#sound').onclick = $('#audio').onchange = changeSound;
function applyMotion() {
  $('#reduced').checked=reduce;
  root.toggleAttribute('data-reduced',reduce);
  model?.motion(reduce);
  sheet?.motion(reduce);
}
$('#reduced').onchange = e => { reduce=e.target.checked; save('motion',reduce); applyMotion(); };
motion.onchange = () => { if (setting('motion') === null) { reduce=motion.matches; applyMotion(); } };
$('#theme').value = root.dataset.tone = appearance();
$('#theme').onchange = e => {
  root.dataset.tone = e.target.value;
  setPreference('bagel-theme-v1',root.dataset.tone==='night'?'dark':'light');
  model?.refresh();
  sheet?.refresh();
};
function search() {
  const list = $('#list');
  list.replaceChildren();
  const filter = query.value.trim().toLowerCase();
  directory.forEach(([file,zh,en,sub])=>{
    const terms=[zh,en,sub,file,keywords[file]].join(' ').toLowerCase();
    if (!filter.split(/\s+/).every(term=>terms.includes(term))) return;
    const item = document.createElement('a'), more = document.createElement('small');
    item.href = url(file);
    more.textContent = text(sub || en,zh);
    item.append(text(zh,en),more,$('#next svg').cloneNode(true));
    list.append(item);
  });
  if (!list.children.length) {
    const info = document.createElement('p');
    info.textContent = text('未找到工具，试试其他关键词。','No results. Try a different keyword.');
    list.append(info);
  }
  list.scrollTop = 0;
}
function showTools() {
  query.value = '';
  search();
  quick.showModal();
  query.focus();
}
$('#tools').onclick = showTools;
$('#settings').onclick = () => prefs.showModal();
query.oninput = search;
query.onkeydown = e => {
  if (e.isComposing) return;
  if (e.key === 'Escape') {e.preventDefault();quick.close();return;}
  if (e.key === 'Enter') $('#list a')?.click();
};
quick.addEventListener('keydown',e=>{
  if(e.isComposing||e.altKey||e.metaKey||e.ctrlKey||!['ArrowDown','ArrowUp'].includes(e.key))return;
  const links=[...quick.querySelectorAll('#list a')];
  const index=links.indexOf(document.activeElement);
  if(!links.length||(index<0&&e.target!==query))return;
  e.preventDefault();
  if(e.key==='ArrowDown')links[(index+1)%links.length].focus();
  else if(index===0)query.focus();
  else links.at(index<0?-1:index-1).focus();
});
for (const dialog of [quick,prefs]) {
  dialog.querySelector('.close').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    const {left,right,top,bottom} = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX<left || e.clientX>right || e.clientY<top || e.clientY>bottom)) dialog.close();
  });
}

const steps = tapes.map(()=>$('.ruler').appendChild(document.createElement('i')));
const slots = tapes.map((t,i)=>{
  const button = document.createElement('button');
  const badge=document.createElement('span');
  badge.textContent=number(i);
  button.append(badge,document.createElement('b'));
  button.onclick=()=>{
    const step=i-wrap(position);
    select(position+(Math.abs(step)>count/2 ? step-Math.sign(step)*count : step));
  };
  button.onfocus=()=>reveal(i);
  $('#reel').append(button);
  return button;
});
// On short screens keep full-sized, tappable rows and slide whole rows into view.
const rail=$('#reel'), viewport=$('#window');
let visible=count, firstRow=0;
function reveal(i) {
  if(visible===count)return;
  const row=viewport.clientHeight/visible;
  // Base a reversal on the last destination, even during a smooth scroll.
  firstRow=Math.min(i,Math.max(firstRow,i-visible+1));
  viewport.scrollTo({top:row*firstRow,behavior:reduce?'instant':'smooth'});
}
function fitRail(){
  if(!viewport.clientHeight)return;
  visible=Math.min(count,Math.max(1,Math.floor(viewport.clientHeight/30)));
  rail.style.height=(100*count/visible)+'%';
  firstRow=Math.max(0,wrap(position)-visible+1);
  viewport.scrollTop=firstRow*viewport.clientHeight/visible;
}
new ResizeObserver(fitRail).observe(viewport);
function layout() {
  const i=wrap(position);
  reveal(i);
  slots.forEach((button,index)=>{
    const distance=Math.min(4,Math.abs(index-i));
    button.style.setProperty('--depth',distance);
    button.setAttribute('aria-current',String(index === i));
    steps[index].classList.toggle('passed',index<i);
    steps[index].classList.toggle('current',index===i);
  });
  const title = $('#titles h1');
  const short = lang === 'en' ? [4.45,6.3,5.45,3.95,6.05,5.85,3.48,4.2,6.05][i] : 26.2/title.textContent.length;
  title.style.setProperty('--size',portrait.matches?'min('+(short*2.83)+'vw, 9dvh)': 'min('+short+'vw, 16dvh)');
}
function describe(animate=0) {
  const i=wrap(position);
  const [file,zh,en,sub,enter,open]=tapes[i];
  $('#num').textContent=number(i);
  $('#titles h1').textContent = text(zh,en.toUpperCase());
  $('#titles p').textContent=text(sub,zh);
  $('#open').href = url(file);
  $('#open span').textContent = text(enter,open);
  layout();
  if (!reduce && animate) {
    for (const el of document.querySelectorAll('.hubs circle')){
      el.getAnimations().forEach(a=>a.cancel());
      el.animate([{rotate:'0deg'},{rotate:(animate*180)+'deg'}],{duration:470,easing:'ease-out'});
    }
    for (const [el,travel] of [[$('#titles'),16],[$('#num'),10],[$('#open span'),7]]) {
      el.getAnimations().forEach(a=>a.cancel());
      el.animate([{opacity:.25,transform:'translateY('+(animate*travel)+'px) rotateX('+(-animate*22)+'deg)'},{opacity:1,transform:'none'}],
        {duration:330,easing:'cubic-bezier(.16,.85,.2,1)'});
    }
  }
}
function localize() {
  root.lang = $('#lang').value = lang;
  window.dispatchEvent(new Event('dukelanguagechange'));
  document.title = text('DUKE · PROXY OS','DUKE · Proxy OS');
  document.querySelectorAll('[data-zh]').forEach(el=>el.textContent=text(el.dataset.zh,el.dataset.en));
  const labels = {
    '#prev':['上一盘','Previous tape'], '#next':['下一盘','Next tape'], '#settings':['终端设置','Preferences'],
    '#sound':['操作音效','Sound effects'], '.close':['关闭','Close'], '#home':['返回首页','Home'],
    '#library':['录像带架','Tape shelf'], '#library nav':['选择录像带','Select tape'],
    '#query':['搜索工具','Search tools']
  };
  for (const [selector,words] of Object.entries(labels)) {
    document.querySelectorAll(selector).forEach(el=>el.setAttribute('aria-label',text(...words)));
  }
  $('#tools').setAttribute('aria-label',text('全部工具','All tools'));
  query.placeholder=text('搜索工具或地图…','Search tools or maps…');
  slots.forEach((btn,i)=>btn.lastElementChild.textContent=text(tapes[i][1],tapes[i][2]));
  describe();
}
function applyLanguage(value){
  lang=value;
  const u = new URL(location.href);
  u.searchParams.set('lang',lang);
  history.replaceState(history.state,'',u);
  localize();
  renderView(true);
  if(quick.open)search();
}
$('#lang').onchange=e=>{
  setPreference('duke-language-v1',e.target.value);
  applyLanguage(e.target.value);
};
function remember() {
  history.replaceState({...history.state,tape:position},'');
}
function select(k) {
  if (!onShelf || k===position || document.body.classList.contains('leaving')) return;
  const direction = Math.sign(k-position);
  position = k;
  remember();
  describe(direction);
  model?.select(position);
  clickSound();
}
$('#prev').onclick = ()=>select(position-1);
$('#next').onclick = ()=>select(position+1);
function loadShelf() {
  pending ??= import('./shelf.js?v=20261230-os-1').then(async ({createShelf})=>{
    model=await createShelf(stage,position,reduce,count);
    if (onShelf) model.show(position);
  }).catch(()=>{
    // Keep the catalogue navigable when 3D is unavailable.
    stage.classList.add('poster');
    const cover=document.createElement('div');
    stage.append(cover);
    model={ show:draw,select:draw,refresh(){},motion(){},hide(){},pick(x,y){return cover.contains(document.elementFromPoint(x,y))?position:null;},tilt(){} };
    const posters=new Map();
    let current;
    function draw(k) {
      const i=current=wrap(k);
      if(!posters.has(i))posters.set(i,sleeve(i));
      posters.get(i).then(canvas=>{ if(i===current)cover.replaceChildren(canvas); });
    }
    draw(position);
  });
}

const atlas=$('#atlas');
function go(key) {
  quick.close();
  prefs.close();
  if (key===route()) return;
  clickSound(true);
  const u=new URL(location.href);
  u.hash=key==='maps'?'maps':'';
  history.pushState({tape:position},'',u);
  renderView();
}
function back(){ go('shelf'); }
function renderView(rebuilding=false) {
  const key=route();
  document.body.classList.remove('leaving');
  ++serial;
  // Keep old preview bookmarks working, including the three map links.
  if(Object.hasOwn(destinations,key)){
    location.replace(url(key));
    return;
  }
  onShelf=key!=='maps';
  root.dataset.view=onShelf?'shelf':'atlas';
  library.hidden=!onShelf;
  atlas.hidden=onShelf;
  $('#return b').textContent=text('首页','Home');
  document.title='DUKE · '+(onShelf?'PROXY OS':text('探索地图','Explore'));
  if(!rebuilding && !reduce){
    (onShelf?library:atlas).animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],
      {duration:390,easing:'cubic-bezier(.2,.74,.2,1)'});
  }
  if (onShelf) {
    sheet?.hide();
    position=history.state?.tape ?? position;
    describe(); remember();
    if(model) model.show(position); else loadShelf();
    return;
  }
  model?.hide();
  sheet??=makeAtlas(atlas,maps,{
    sound:clickSound, open:k=>location.assign(url(maps[k].id)),
    remember:n=>history.replaceState({...history.state,map:n},'')
  });
  const requested=new URL(location.href).searchParams.get('sheet');
  sheet.show(history.state?.map??(/^[012]$/.test(requested)?Number(requested):sheet.selected()),lang,reduce);
}
$('#return').onclick=back;
$('#home').onclick=back;
window.addEventListener('hashchange',()=>renderView());
window.addEventListener('resize',layout);
// A tool may change preferences in another tab or while the shelf is in
// back/forward cache. Keep the active tape or map and its outgoing URLs.
function restorePreferences(key){
  if(!key||key==='bagel-theme-v1'){
    $('#theme').value=root.dataset.tone=appearance();
    model?.refresh();
    sheet?.refresh();
  }
  if(!key||key==='duke-os-motion'){
    const stored=setting('motion');
    reduce=stored===null?motion.matches:stored==='true';
    applyMotion();
  }
  if(!key||key==='duke-os-audio'){
    syncSound();
  }
  if(!key||key==='duke-language-v1'){
    const saved=read('duke-language-v1');
    if((saved==='zh-CN'||saved==='en')&&saved!==lang)applyLanguage(saved);
    else if(!key)renderView(true);
  }
}
window.addEventListener('storage',e=>restorePreferences(e.key));
window.addEventListener('pageshow',e=>{
  if(!e.persisted)return;
  quick.close();prefs.close();
  restorePreferences();
});
document.addEventListener('click',e=>{
  if(e.isTrusted&&e.target.closest('#tools,#settings,dialog .close'))clickSound();
  const link=e.target.closest('#open,#list a');
  if(!link||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.defaultPrevented)return;
  quick.close();
  const toMaps=link.getAttribute('href')==='#maps';
  if(document.body.classList.contains('leaving')){e.preventDefault();return;}
  if(onShelf && !reduce && link.id==='open'){
    e.preventDefault();
    const before=++serial;
    const href=link.href;
    document.body.classList.add('leaving');
    model?.approachTape?.();
    if(!toMaps)clickSound(true);
    setTimeout(()=>{
      if(before!==serial)return;
      if(toMaps)go('maps');
      else location.assign(href);
    },245);
  }else if(toMaps){
    e.preventDefault();
    go('maps');
  }else clickSound(true);
});
window.addEventListener('keydown',e=>{
  if(e.defaultPrevented || e.altKey || e.isComposing || prefs.open) return;
  if(document.body.classList.contains('leaving')){
    if(e.key==='Escape')renderView(true);
    return;
  }
  if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='k'){
    e.preventDefault();
    return quick.open?quick.close():showTools();
  }
  if(quick.open||e.ctrlKey||e.metaKey) return;
  if(e.key==='Escape' && !onShelf) return back();
  if(e.target.matches('input,select,textarea,[contenteditable]')) return;
  if(root.dataset.view==='atlas') return sheet.key(e);
  if(!onShelf) return;
  if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)) {
    e.preventDefault();
    select(position+(['ArrowRight','ArrowDown'].includes(e.key)?1:-1));
    if(slots.includes(document.activeElement)) slots[wrap(position)].focus({preventScroll:true});
  }
  if(e.key==='Enter' && document.activeElement===document.body) $('#open').click();
});
let lastWheel=-Infinity, previous=-Infinity, delta=0, wheelDirection=0, peak=0;
library.addEventListener('wheel',e=>{
  if (e.ctrlKey || e.metaKey || !onShelf || quick.open || prefs.open) return;
  const dx=e.deltaX,dy=e.deltaY;
  const amount=Math.abs(dx)>Math.abs(dy)?dx:dy;
  if(!amount)return;
  e.preventDefault();
  const now=performance.now(), direction=Math.sign(amount), gap=now-previous;
  const fresh=gap>115 || direction!==wheelDirection;
  previous=now;
  wheelDirection=direction;
  if(fresh){delta=0;peak=0;}
  // A wheel detent is a command, even if the previous cassette is still moving.
  // Integrate finer touchpad deltas and ignore the decaying tail of a swipe.
  const distance=Math.abs(amount);
  const tick=e.deltaMode!==0 || (!dx && Math.abs(e.wheelDeltaY)===120 && gap>=36) ||
    (distance>=48 && gap>=62);
  if(!tick){
    peak=Math.max(distance,peak);
    if(!fresh && now-lastWheel<125 || distance<peak*.26 && distance<10)return;
    delta+=distance;
    if(delta<(now-lastWheel>155 || fresh?10:36))return;
  }
  select(position+direction);
  delta=0;
  lastWheel=now;
},{passive:false});

// Taps and swipes on the canvas are handled by pointer events. Cancel the
// synthetic gesture so Chrome also accepts a tap immediately after a swipe.
stage.addEventListener('touchstart',e=>{
  if (e.touches.length===1 && e.cancelable) e.preventDefault();
},{passive:false});
let slide;
rail.onpointerdown=e=>{
  if(e.button || !e.isPrimary)return;
  slide={y:e.clientY,at:position,dragging:false};
};
rail.onpointermove=e=>{
  if(!slide||!e.isPrimary)return;
  const dy=slide.y-e.clientY;
  if(!slide.dragging && Math.abs(dy)>9){
    slide.dragging=true;
    rail.setPointerCapture(e.pointerId);
  }
  if(slide.dragging)select(slide.at+Math.round(dy/(rail.offsetHeight/count)));
};
window.addEventListener('pointerup',()=>{slide=null;});
window.addEventListener('pointercancel',()=>{slide=null;});
let drag;
stage.onpointerdown=e=>{
  if (e.button || !e.isPrimary) return;
  drag={x:e.clientX,y:e.clientY,at:position,moved:false};
  stage.setPointerCapture(e.pointerId);
};
stage.onpointermove=e=>{
  if (!e.isPrimary) return;
  const x=e.clientX,y=e.clientY;
  if (!drag) {
    if (e.pointerType==='mouse') model?.tilt(x,y);
    return;
  }
  const dx=drag.x-x,dy=drag.y-y;
  const d=Math.abs(dx)>Math.abs(dy)?dx:dy;
  if (Math.abs(d)>8) drag.moved=true;
  if (drag.moved) {
    const step=Math.max(92,Math.min(innerWidth*.18,186));
    select(drag.at+Math.round(d/step));
  }
};
stage.onpointerleave=()=>model?.tilt();
stage.onlostpointercapture=()=>{drag=null;};
stage.onpointerup=e=>{
  if (!drag || !e.isPrimary) return;
  const wasTap=!drag.moved;
  drag=null;
  if (!wasTap) return;
  const hit=model?.pick(e.clientX,e.clientY);
  if (hit==null) return;
  if (hit===position) $('#open').click(); else select(hit);
};

applyMotion();
syncSound();
localize();
renderView();
if(onShelf)prepareAtlas(maps);
