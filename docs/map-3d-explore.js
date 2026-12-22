import {createMinimapProjection} from './map-3d-minimap-data.js?v=20261202-darkwater';

import {createPins} from './map-3d-pins.js?v=20261223-roam-1';
import {ductStops,pipeStops} from './map-3d-passages.js?v=20261223-roam-1';

// This is the inverse of the minimap's projection. Only standable polygons
// on the currently loaded section count. Never fall back to the default spawn.
export function mapGround(cs,nav,u,v,referenceY=cs.maxY) {
  if (![u,v].every(n=>Number.isFinite(n)&&n>=0&&n<=1)) return null;
  const [[a,b],[c,d],[ox,oz]]=cs.sourceImageToThreeXZ;
  const x=ox+a*u+c*v, z=oz+b*u+d*v;
  const y=Math.min(cs.maxY,Math.max(cs.minY,referenceY));
  return nav.findGround({x,y,z},{maxDrop:y-cs.minY+.1,maxRise:cs.maxY-y+.1,radius:.15})?.position || null;
}

// An open elevator shaft may put the safe arrival up to five metres from
// the marker. Check both the door and its verified landing on this floor.
export function nearbyStop(stops,x,y,z) {
  let best=null, distance=Infinity;
  for (const stop of stops) {
    const {point,landing}=stop;
    if (point.canDepart===false) continue;
    for (const pos of [point.position,landing]) {
      if (!pos) continue;
      const dy=Math.abs(y-pos[1]), d=(x-pos[0])**2+(z-pos[2])**2;
      if (dy>2.6 || d>3.4**2 || d+dy*dy>=distance) continue;
      best=stop;
      distance=d+dy*dy;
    }
  }
  return best;
}

// No default spawn or switch to a different elevation for off-mesh markers.
function nearPoint(nav,x,y,z){
  for(const radius of [0,.25,.5,.75,1,1.5,2]){
    for(let i=0;i<(radius?16:1);i++){
      const a=i*Math.PI/8;
      const hit=nav.findGround({x:x+Math.cos(a)*radius,y,z:z+Math.sin(a)*radius},
        {maxDrop:2.2,maxRise:2,radius:.15});
      if(hit)return hit.position;
    }
  }
  return null;
}

export function markerLanding(nav,layers,pipes,point) {
  if(!point?.position)return null;
  const pipe=pipes.get(point.id);
  if(pipe)return {position:pipe.landing,heading:pipe.heading};
  if(point.pairId)return layers.landing(nav,point);
  const spot=nearPoint(nav,...point.position);
  return spot && {position:[spot.x,spot.y,spot.z]};
}

function element(tag,cls='',label='') {
  const el=document.createElement(tag);
  el.className=cls;
  el.textContent=label;
  if (tag==='button') el.type='button';
  return el;
}

export function createExploreMap({cs,nav,roam,layerLabel,room,markers,pointName,pointIcon,landing,translate:t,teleport,jump}) {
  const projection=createMinimapProjection(cs);
  const {width,height}=projection;
  const dialog=element('dialog','explore-dialog');
  dialog.id='roam-explore';
  dialog.setAttribute('aria-labelledby','explore-title');
  const head=element('header'), title=element('strong'), section=element('span'), close=element('button','explore-close','×');
  title.id='explore-title';
  const switchMap=element('button','explore-switch');
  close.id='roam-tactical-close';
  let frame=null;
  head.append(title,section,switchMap,close);
  const viewport=element('div','explore-viewport'), sheet=element('div','explore-sheet');
  viewport.tabIndex=0;
  const image=element('img'), pins=element('div','explore-pins');
  image.draggable=false;
  image.alt='';
  image.src=projection.image;
  const you=element('div','explore-you'), compass=element('i'), here=element('span');
  you.append(compass,here);
  const target=element('div','explore-target');
  sheet.append(image,pins,you,target);
  viewport.append(sheet);
  const rail=element('div','explore-tools');
  const fit=element('button','explore-fit'), zoomIn=element('button','','+'), zoomOut=element('button','','−');
  const center=element('button','explore-center');
  rail.append(center,fit,zoomIn,zoomOut);
  const box=element('div','explore-box');
  box.append(viewport,rail);
  const foot=element('footer'), info=element('div'), selection=element('strong'), tip=element('div'), go=element('button','explore-go');
  info.setAttribute('role','status');
  info.append(selection,tip);
  foot.append(info,go);
  dialog.append(head,box,foot);
  document.body.append(dialog);

  let scale=1, min=1, left=0, top=0, player, dest=null, chosen=null;
  const pointers=new Map();
  const clamp=(value,low,high)=>Math.max(low,Math.min(value,high));
  const place=(el,{x,y})=>{
    el.style.left=(100*x/width)+'%';
    el.style.top=(100*y/height)+'%';
  };
  function draw() {
    const w=width*scale,h=height*scale, vw=viewport.clientWidth,vh=viewport.clientHeight;
    // Keep the image reachable with a small gutter for labels at the edges.
    left=w<=vw-40?(vw-w)/2:clamp(left,vw-w-30,30);
    top=h<=vh-40?(vh-h)/2:clamp(top,vh-h-30,30);
    sheet.style.width=w+'px';sheet.style.height=h+'px';
    sheet.style.transform='translate3d('+left+'px,'+top+'px,0)';
    sheet.dataset.detail=scale>=.57?'full':scale>=.31?'mid':'low';
    zoomIn.disabled=scale>=min*10;
    zoomOut.disabled=scale<=min;
  }
  function focus(point,factor) {
    scale=clamp(factor,min,min*10);
    left=viewport.clientWidth/2-point.x*scale;
    top=viewport.clientHeight/2-point.y*scale;
    draw();
  }
  function resize() {
    if (!dialog.open || frame || viewport.clientWidth<=24 || viewport.clientHeight<=24) return;
    min=Math.min((viewport.clientWidth-24)/width,(viewport.clientHeight-24)/height);
    focus(player,Math.max(min,Math.max(.44,Math.min(.83,Math.max(viewport.clientWidth/width,viewport.clientHeight/height)*1.35))));
  }
  function zoom(factor,x=viewport.clientWidth/2,y=viewport.clientHeight/2) {
    const next=clamp(scale*factor,min,min*10);
    left=x-(x-left)*next/scale;
    top=y-(y-top)*next/scale;
    scale=next;draw();
  }
  function showTarget(u,v,pin) {
    const point=pin?.point;
    chosen?.classList.remove('chosen');
    chosen=pin;
    pin?.classList.add('chosen');
    const preferred=point && landing(point);
    const ground=point
      ? preferred && {x:preferred[0],y:preferred[1],z:preferred[2]}
      : mapGround(cs,nav,u,v,roam.getState().position[1]);
    dest=ground;
    target.hidden=!ground;
    go.disabled=!ground;
    if(ground)place(target,projection.project(ground.x,ground.z));
    selection.textContent=point ? pointName(point) : ground ? t('已选位置','Destination') : t('无法在这里落脚','No walkable ground here');
    if (!ground) {
      tip.textContent=t('请选择本分图内的可行走区域。','Pick a walkable area on this section.');
      return;
    }
    const region=window.darkwaterRegions?.roomAt(-ground.x,ground.y+.7,ground.z,cs.id)?.[t('zh','en')];
    if(!point && region)selection.textContent=region;
    const distance=Math.round(Math.hypot(ground.x-roam.getState().position[0],ground.z-roam.getState().position[2]));
    const offset=point && Math.hypot(ground.x-point.position[0],ground.z-point.position[2])>.15;
    tip.textContent=(region && point ? region+'  ·  ':'')+distance+' m  ·  '+(offset?t('传送至附近的落脚点','Land nearby'):t('传送至标记位置','Land at the ring'));
  }
  function pipesLabel(point) {
    return pointName(point).split(' ').pop();
  }
  function choose(pin) {
    const pos=projection.project(pin.point.position[0],pin.point.position[2]);
    showTarget(pos.x/width,pos.y/height,pin);
  }
  function open() {
    const pose=roam.getState(), [x,,z]=pose.position;
    player=projection.project(x,z);
    place(you,player);
    compass.style.transform='rotate('+projection.bearing(pose.heading)+'deg)';
    title.textContent=t('探索地图','Exploration map');
    switchMap.id='roam-tactical';
    switchMap.textContent=t('战术图','Tactical map');
    section.textContent=layerLabel();
    here.textContent=t('我','You');
    center.textContent=t('我的位置','Locate me');
    fit.textContent=t('全图','Fit map');
    for(const [button,label] of [[close,t('返回漫游','Back to roam')],[fit,t('全图','Fit map')],[zoomIn,t('放大','Zoom in')],[zoomOut,t('缩小','Zoom out')]]) {
      button.title=label;button.setAttribute('aria-label',label);
    }
    go.textContent=t('传送','Teleport');
    resetSelection();
    renderPins();
    if(!dialog.open)dialog.showModal();
    viewport.focus({preventScroll:true});
    resize();
  }
  function resetSelection() {
    dest=chosen=null;target.hidden=go.disabled=true;
    selection.textContent=room();
    tip.textContent=t('点选地标或地面后传送，拖动或缩放地图。','Pick a marker or floor to teleport. Drag or zoom to explore.');
  }
  function renderPins() {
    const fragment=document.createDocumentFragment();
    for(const point of markers()) {
      const pin=element('button','explore-pin');
      pin.dataset.id=point.id;
      pin.point=point;
      pin.setAttribute('aria-label',pin.title=pointName(point));
      pin.classList.toggle('important',Boolean(point.passage||point.personal||['elevator','portal','exit','spawn'].includes(point.type)));
      place(pin,projection.project(point.position[0],point.position[2]));
      pin.append(pointIcon(point));
      if(point.passage) {
        pin.classList.add('explore-duct');
        if(point.largePipe)pin.classList.add('outer-pipe');
        pin.dataset.vent=point.id;
        pin.textContent=pipesLabel(point);
      }
      pin.addEventListener('click',e=>{if(e.detail===0)choose(pin);});
      pin.addEventListener('focus',()=>{if(pin.matches(':focus-visible'))focus(projection.project(point.position[0],point.position[2]),scale);});
      fragment.append(pin);
    }
    pins.replaceChildren(fragment);
  }
  function refresh() {
    if(!dialog.open || frame)return;
    const id=chosen?.point.id;
    pointers.clear();
    renderPins();
    if(id){
      const pin=Array.from(pins.children).find(el=>el.point.id===id);
      if(pin)choose(pin);
      else resetSelection();
    }
  }
  function canLeave() {
    return !frame || frame.contentWindow?.dukeRoamCanLeave?.()!==false;
  }
  function clearFrame() {
    frame?.remove();
    frame=null;
    dialog.classList.remove('with-tactical');
  }
  function finish() {
    pointers.clear();
    clearFrame();
    dialog.close();
    roam.setPaused(false);
  }
  function cancel() { if(canLeave())finish(); }
  switchMap.onclick=()=>{
    if(frame){
      if(!canLeave())return;
      clearFrame();
      open();
      return;
    }
    pointers.clear();
    const pose=roam.getState();
    const url=new URL('darkwater-tactical.html',location.href);
    url.search=new URLSearchParams({
      floor:Number(cs.id.slice(5,7)),layer:cs.id,lang:document.documentElement.lang,
      roam:1,at:[...pose.position,pose.heading].join(',')
    });
    title.textContent=t('战术地图','Tactical map');
    switchMap.id='roam-tactical-back';
    switchMap.textContent=t('← 快速地图','← Quick map');
    dialog.classList.add('with-tactical');
    frame=element('iframe');
    frame.id='roam-tactical-frame';
    frame.title=title.textContent;
    frame.src=url.href;
    dialog.append(frame);
    frame.focus();
  };
  window.addEventListener('message',event=>{
    if(!frame || event.origin!==location.origin || event.source!==frame.contentWindow)return;
    const msg=event.data;
    if(msg?.type!=='duke:roam')return;
    if(msg.action==='close')return cancel();
    if(msg.action!=='jump' || typeof msg.id!=='string' || !msg.id || msg.id.length>256)return;
    if(jump(msg.layer,msg.id))finish();
    else event.source.postMessage({type:'duke:roam',action:'failed',id:msg.id},location.origin);
  });
  close.onclick=cancel;
  dialog.oncancel=e=>{e.preventDefault();cancel();};
  dialog.onclick=e=>{if(e.target===dialog)cancel();};
  go.onclick=()=>{if(dest && teleport(dest))cancel();};
  center.onclick=()=>focus(player,Math.max(scale,.65));
  fit.onclick=()=>focus(player,min);
  zoomIn.onclick=()=>zoom(1.45);zoomOut.onclick=()=>zoom(1/1.45);
  new ResizeObserver(resize).observe(viewport);
  viewport.addEventListener('wheel',e=>{
    e.preventDefault();
    const r=viewport.getBoundingClientRect();
    zoom(e.deltaY<0?1.2:1/1.2,e.clientX-r.left,e.clientY-r.top);
  },{passive:false});
  // Distinguish taps from panning and pinch gestures. Pointer capture
  // prevents a release on a nearby marker from changing the selection.
  const span=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y);};
  viewport.onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();
    viewport.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pin:e.target.closest('.explore-pin')});
    if(pointers.size>1)for(const point of pointers.values())point.drag=true;
  };
  viewport.onpointermove=e=>{
    const point=pointers.get(e.pointerId);
    if(!point)return;
    const dx=e.clientX-point.x,dy=e.clientY-point.y;
    if(!point.drag && Math.hypot(dx,dy)<5)return;
    const prev=pointers.size===2 && span();
    Object.assign(point,{x:e.clientX,y:e.clientY,drag:true});
    if(prev){
      const [a,b]=pointers.values(),r=viewport.getBoundingClientRect();
      zoom(span()/prev,(a.x+b.x)/2-r.left,(a.y+b.y)/2-r.top);
    }else{left+=dx;top+=dy;draw();}
  };
  viewport.onpointercancel=viewport.onlostpointercapture=e=>pointers.delete(e.pointerId);
  viewport.onpointerup=e=>{
    const point=pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if(!point || point.drag)return;
    if(point.pin)return choose(point.pin);
    const r=sheet.getBoundingClientRect();
    showTarget((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,null);
  };
  return {open,cancel,refresh,get visible(){return dialog.open;}};
}

export function createRoamTools({roam,nav,cs,layers,state,pointName,pointIcon,hide,toast,travel,prepare,refreshPins,sightEnabled,changeSight}) {
  const id=cs.id, $=key=>document.getElementById(key);
  const t=(zh,en)=>state.language==='en'?en:zh;
  const tools=element('div','roam-shortcuts'), interact=element('button','roam-interact');
  const keyButton=(key,name)=>{
    const button=element('button');button.id='roam-'+name;
    button.setAttribute('aria-keyshortcuts',key);
    button.append(element('kbd','',key),element('span'));
    tools.append(button);
    return button;
  };
  const show=keyButton('M','map'), lock=keyButton('V','lock');
  show.setAttribute('aria-haspopup','dialog');
  interact.append(element('kbd','','F'),element('span'));
  interact.id='roam-interact';interact.setAttribute('aria-keyshortcuts','F');
  interact.hidden=true;
  $('roam-exit').before(tools);
  $('roam-panel').prepend(interact);
  const outer=pipeStops(id,nav);
  const pipes=new Map([...ductStops(id,nav),...outer]),stations=new Map();
  for (const point of state.points) {
    if(!point.pairId)continue;
    const landing=layers.landing(nav,point)?.position;
    if (landing) stations.set(point.id,{point,landing,stop:layers.departure(point,id)});
  }
  const stops=[...Array.from(stations.values()).filter(s=>s.stop),...pipes.values()];
  const label=()=>layers.label(id,state.language);
  const room=()=> $('roam-room').textContent||label();
  const roomFor=stop=>{
    const [x,y,z]=stop.landing;
    const region=window.darkwaterRegions?.roomAt(-x,y+.7,z,id);
    return region?.[t('zh','en')] || label();
  };
  let near,explore,chooser;
  function reset() {
    prepare();
    $('roam-help').open=false;
    $('toast').hidden=true;
  }
  function arrive([x,y,z],heading,pipe) {
    reset();
    if(!roam.teleport([x,y+(roam.getState().mode==='fly'?1.5:0),z],heading).ok){
      toast(t('当前落点不可用','Cannot land here'));
      return false;
    }
    // A move within this section supersedes the old lift arrival.
    layers.setTacticalPoint(null,'',true);
    const url=new URL(location.href);
    if(/^#(stop|pipe|landmark)=/.test(url.hash))url.hash='';
    url.searchParams.delete('point');url.searchParams.delete('marker');
    history.replaceState(history.state,'',url);
    toast((pipe?pointName(pipe.point):t('已传送','Teleported'))+' · '+room());
    return true;
  }
  const pins=createPins({roam,cs,translate:t,points:()=>state.points,prepare:reset,refresh:refreshPins,toast,
    visit(point){
      const [x,y,z]=point.position;
      const place=nearPoint(nav,x,y,z);
      return place && arrive([place.x,place.y,place.z]);
    }
  });
  const sight=element('button','pin-sight');
  sight.id='roam-sight';
  $('roam-pins').after(sight);
  function syncSight(){
    sight.setAttribute('aria-pressed',String(sightEnabled));
    sight.textContent=sightEnabled?t('遮挡过滤','Occlusion'):t('显示全部','Show all');
    sight.title=sightEnabled?t('已隐藏墙后点位，点击显示全部','Obstructed markers hidden. Show all'):t('点击隐藏墙后点位','Hide obstructed markers');
    sight.ariaLabel=sight.title;
  }
  sight.onclick=()=>{sightEnabled=changeSight();syncSight();};
  function pipeAction(pipe) {
    const send=end=>{
      if(!end.layer||end.layer===id)return arrive(end.landing,end.heading,end);
      reset();roam.unlockView();roam.clearInput();
      toast(t('穿过外管前往','Travelling through outer pipe to ')+layers.label(end.layer,state.language)+'…');
      layers.moveToSection(end.layer,'pipe',end.point.id,roam.getState(),pipe.point.id);
    };
    if(pipe.exits.length===1)return send(pipe.exits[0]);
    reset();roam.setPaused(true);
    const dialog=element('dialog','duct-dialog');
    chooser=dialog;
    const title=element('strong','',t('选择管道出口','Choose a vent exit'));
    dialog.setAttribute('aria-label',title.textContent);
    dialog.append(title);
    for(const end of pipe.exits){
      const button=element('button');
      const dist=Math.round(Math.hypot(end.landing[0]-pipe.landing[0],end.landing[2]-pipe.landing[2]));
      button.append(element('b','',end.code),element('span','',roomFor(end)),element('small','',dist+' m'));
      button.onclick=()=>{dialog.close();send(end);};
      dialog.append(button);
    }
    const back=element('button','',t('取消','Cancel'));
    back.onclick=()=>dialog.close();
    dialog.onclose=()=>{chooser=null;dialog.remove();roam.setPaused(false);};
    dialog.append(back);document.body.append(dialog);dialog.showModal();
  }
  function map() {
    if(explore?.visible)return explore.cancel();
    if(chooser)return;
    reset();roam.setPaused(true);
    explore??=createExploreMap({cs,nav,roam,layerLabel:label,room,pointName,pointIcon,translate:t,
      markers:()=>{
        const list=state.filtered.filter(p=>p.position?.length===3).map(p=>pipes.get(p.id)?.point||p);
        if(state.types.has('door') && state.layers.has('config') && !state.query){
          for(const {point} of pipes.values())if(!state.markers.has(point.id))list.push(point);
        }
        return list;
      },
      landing:p=>resolveLanding(p)?.position,
      jump(layer,key){
        if(!layers.valid(layer))return false;
        if(layer!==id){
          layers.moveToSection(layer,'landmark',key,roam.getState());
          return true;
        }
        if(key.startsWith('personal:'))refreshPins();
        const to=landmark(key);
        return !!to && arrive(to.position,to.heading);
      },
      teleport:({x,y,z})=>arrive([x,y,z])
    });
    explore.open();
  }
  function actionLabel(next) {
    if(next.stop)return pointName(next.point)+' '+next.stop.arrow+' '+layers.label(next.stop.other,state.language);
    if(next.point.largePipe){
      const to=next.exits[0];
      return t('外管 ','Pipe ')+next.code+' → '+to.code+(to.layer!==id?' · '+layers.label(to.layer,state.language):'');
    }
    return next.exits.length===1?t('穿过管道','Take vent')+'  '+next.code+' → '+next.exits[0].code:t('选择管道出口','Choose vent exit')+' · '+next.code;
  }
  function pose(x,z,heading,y,refresh=false) {
    let next=nearbyStop(stops,x,y,z);
    if(next && hide(next.point))next=null;
    if(next===near && !refresh)return;
    near=next;
    interact.hidden=!near;
    interact.lastChild.textContent=near?actionLabel(near):'';
  }
  function sync(current) {
    pins.sync();syncSight();
    if(!current.active){
      if(explore?.visible)explore.cancel();
      chooser?.close();
      near=null;
      return;
    }
    const [x,y,z]=current.position;
    pose(x,z,current.heading,y,true);
    show.lastChild.textContent=t('探索地图','Map');
    lock.lastChild.textContent=current.locked?t('释放鼠标','Unlock'):t('锁定鼠标','Mouse look');
    lock.setAttribute('aria-pressed',String(current.locked));
    lock.title=t('鼠标控制视角，按 V 或 Esc 解锁','Mouse look. Press V or Esc to release.');
  }
  function use(){
    if(!near || hide(near.point))return toast(t('请靠近电梯、升降台、梯厅或管道口','Move closer to a lift, hall or vent'));
    if(near.exits)return pipeAction(near);
    roam.unlockView();
    travel(near.point);
  }
  async function toggleLock() {
    if(roam.locked)return roam.unlockView();
    if(!await roam.lockView() && roam.active && !roam.getState().paused && document.hasFocus())
      toast(t('浏览器未开启鼠标锁定，可按住左键拖动环视。','Mouse lock unavailable. Left-drag to look around.'));
  }
  window.addEventListener('keydown',e=>{
    if(!roam.active || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing)return;
    if(pins.visible){
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();pins.dismiss();}
      return;
    }
    if(e.key==='Escape'){
      if(!e.repeat && !explore?.visible && !chooser && !roam.locked)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.repeat)return;
      if(explore?.visible)explore.cancel();
      else if(chooser)chooser.close();
      else roam.unlockView();
      return;
    }
    if(e.target.closest?.('input,textarea,select,[contenteditable=true]') || !$('sidebar-shade').hidden || chooser)return;
    const action={KeyM:map,KeyV:toggleLock,KeyF:use,KeyP:()=>pins.create(roam.getState().position)}[e.code];
    if(!action || (explore?.visible && action!==map))return;
    e.preventDefault();
    if(!e.repeat)action();
  },true);
  show.onclick=map;
  lock.onclick=toggleLock;
  interact.onclick=use;
  // Resolve from this section's own markers and navigation. A message or
  // fragment can name a marker but cannot supply a world-space destination.
  function resolveLanding(point){
    return !point || hide(point)?null:markerLanding(nav,layers,pipes,point);
  }
  function landmark(key){
    const point=state.points.find(p=>p.id===key);
    const landing=resolveLanding(point);
    return landing && {...landing,point};
  }
  function destination(params){
    if(params.has('landmark'))return landmark(params.get('landmark'));
    const end=outer.get(params.get('pipe'));
    if(!end)return null;
    return {point:end.point,position:end.landing,heading:end.heading};
  }
  return {sync,pose,destination,reload:refreshPins,pinsChanged(){pins.changed();explore?.refresh();},pinAt:pos=>pins.create(pos),activate(point){
    if(point.personal&&roam.active){pins.edit(point);return true;}
    const pipe=pipes.get(point.id);
    if(!pipe || !roam.active)return false;
    pipeAction(pipe);
    return true;
  }};
}
