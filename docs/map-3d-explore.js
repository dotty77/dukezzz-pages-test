import {nearPoint} from './map-3d-navigation.js?v=20261223-continuity-1';
import {failureText,landingNote,pointIssue} from './map-3d-arrival.js?v=20261223-continuity-1';
import {createPipeIcons} from './map-3d-pipe-icons.js?v=20261223-continuity-1';
import {createCrossing,seamArrival,seamIntent} from './map-3d-crossing.js?v=20261223-continuity-1';
import {createMinimapProjection} from './map-3d-minimap-data.js?v=20261202-darkwater';

import {createPins} from './map-3d-pins.js?v=20261225-program-1';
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
export function nearbyStop(stops,x,y,z,arrivalOnly=false) {
  let best=null, distance=Infinity;
  for (const stop of stops) {
    const {point,landing}=stop;
    if ((point.canDepart===false)!==arrivalOnly) continue;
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

export {seamIntent};
export {gateVisibility} from './map-3d-passages.js?v=20261223-roam-1';

export function resolveDestination({id,nav,layers,points,hide,params,walking}){
  if(params.has('seam'))return seamArrival(id,nav,params,walking);
  const outer=pipeStops(id,nav);
  if(params.has('landmark')){
    const key=params.get('landmark'),pipes=new Map([...ductStops(id,nav),...outer]);
    const point=points.find(p=>p.id===key)||pipes.get(key)?.point;
    const issue=pointIssue(point,hide,key);
    if(issue)return {issue};
    const landing=markerLanding(nav,layers,pipes,point);
    return landing?{...landing,point}:{issue:point.pairId?'lift':'floor'};
  }
  const end=outer.get(params.get('pipe'));
  if(!end||hide(end.point))return {issue:end?'hidden':'missing'};
  return {point:end.point,position:end.landing,heading:end.heading};
}

export function createExploreMap({cs,nav,roam,atlasMap,layerLabel,room,markers,pointName,pointIcon,landing,translate:t,teleport,jump,resumeLook}) {
  const projection=createMinimapProjection(cs);
  const {width,height}=projection;
  const dialog=element('dialog','explore-dialog');
  dialog.id='roam-explore';
  dialog.setAttribute('aria-labelledby','explore-title');
  const head=element('header'), title=element('strong'), section=element('span'), close=element('button','explore-close','×');
  title.id='explore-title';
  const switchMap=element('button','explore-switch');
  close.id='roam-tactical-close';
  let frame=null,checking=null;
  // Single-world maps have no Darkwater tactical layers. A stop picker
  // separates lift floors and doors that overlap in the overhead image.
  const transit=atlasMap?element('select','explore-transit'):null;
  head.append(title,section);
  if(transit)head.append(transit);
  head.append(switchMap,close);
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
    const center=chosen?.point?.position;
    focus(center?projection.project(center[0],center[2]):player,Math.max(min,Math.max(.44,Math.min(.83,Math.max(viewport.clientWidth/width,viewport.clientHeight/height)*1.35))));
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
    if(transit)transit.value=point?.transit?point.id:'';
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
      tip.textContent=point?failureText(point.pairId?'lift':'floor',t):t('请选择地图内的可行走区域。','Pick a walkable area on this map.');
      return;
    }
    const region=window.darkwaterRegions?.roomAt(-ground.x,ground.y+.7,ground.z,cs.id)?.[t('zh','en')];
    if(!point && region)selection.textContent=region;
    const distance=Math.round(Math.hypot(ground.x-roam.getState().position[0],ground.z-roam.getState().position[2]));
    const offset=point?landingNote(point,preferred,t):t('传送至圆环处','Land at the ring');
    tip.textContent=(region && point ? region+' · ':'')+t('距你 '+distance+' 米',distance+' m away')+' · '+offset;
  }
  function pipesLabel(point) {
    return pointName(point).split(' ').pop();
  }
  function choose(pin) {
    const pos=projection.project(pin.point.position[0],pin.point.position[2]);
    showTarget(pos.x/width,pos.y/height,pin);
  }
  function open(key) {
    const pose=roam.getState(), [x,,z]=pose.position;
    player=projection.project(x,z);
    place(you,player);
    compass.style.transform='rotate('+projection.bearing(pose.heading)+'deg)';
    title.textContent=t('探索地图','Exploration map');
    switchMap.id='roam-tactical';
    switchMap.textContent=atlasMap?t('路线规划','Routes'):t('战术图','Tactical map');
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
    if(typeof key==='string'){
      const pin=Array.from(pins.children).find(el=>el.point.id===key);
      if(pin){
        const [x,,z]=pin.point.position;
        focus(projection.project(x,z),scale);choose(pin);pin.focus({preventScroll:true});
      }
    }
  }
  function resetSelection() {
    dest=chosen=null;target.hidden=go.disabled=true;
    if(transit)transit.value='';
    selection.textContent=room();
    tip.textContent=t('点选地标或地面后传送，拖动或缩放地图。','Pick a marker or floor to teleport. Drag or zoom to explore.');
  }
  if(transit)transit.onchange=()=>{
    const pin=Array.from(pins.children).find(el=>el.point.id===transit.value);
    if(!pin)return;
    const [x,,z]=pin.point.position;
    focus(projection.project(x,z),Math.max(scale,1.35));
    choose(pin);viewport.focus({preventScroll:true});
  };
  function renderPins() {
    const fragment=document.createDocumentFragment();
    if(transit){
      const hint=element('option','',t('选择站点','Select stop'));
      hint.value='';hint.disabled=true;
      transit.setAttribute('aria-label',hint.textContent);
      transit.replaceChildren(hint);
    }
    for(const point of markers()) {
      const pin=element('button','explore-pin');
      pin.dataset.id=point.id;
      pin.point=point;
      pin.setAttribute('aria-label',pin.title=pointName(point));
      pin.classList.toggle('important',Boolean(point.passage||point.personal||['elevator','portal','exit','spawn'].includes(point.type)));
      if(transit&&point.transit){
        pin.classList.add('transit-stop','important');
        const option=element('option','',point.travelLabel?t(point.travelLabel,point.travelLabelEn):pointName(point));
        option.value=point.id;transit.append(option);
      }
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
    if(transit){transit.hidden=transit.options.length<2;transit.value='';}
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
    checking?.abort();checking=null;
    // Removing a focused iframe directly can leave Chrome with no focused
    // document, even while this tab is still in front.
    if(frame&&document.activeElement===frame)close.focus({preventScroll:true});
    frame?.remove();
    frame=null;
    dialog.classList.remove('with-tactical');
  }
  function finish(travelled=false) {
    pointers.clear();
    clearFrame();
    dialog.close();
    roam.setPaused(false);
    if(travelled)resumeLook?.();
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
    const url=new URL(atlasMap?'./':'darkwater-tactical.html',location.href);
    url.search=new URLSearchParams(atlasMap?{map:atlasMap,lang:document.documentElement.lang,roam:1}:{
      floor:Number(cs.id.slice(5,7)),layer:cs.id,lang:document.documentElement.lang,
      roam:1,at:[...pose.position,pose.heading].join(',')
    });
    title.textContent=atlasMap?t('路线规划','Routes'):t('战术地图','Tactical map');
    switchMap.id='roam-tactical-back';
    switchMap.textContent=t('← 快速地图','← Quick map');
    dialog.classList.add('with-tactical');
    frame=element('iframe');
    frame.id='roam-tactical-frame';
    frame.title=title.textContent;
    if(atlasMap){
      const pos=projection.project(pose.position[0],pose.position[2]);
      frame.dataset.mapId=atlasMap;
      frame.dataset.pose=[pos.x/width,pos.y/height,projection.bearing(pose.heading)].join(',');
    }
    frame.src=url.href;
    dialog.append(frame);
    frame.focus();
  };
  const receive=async event=>{
    if(!frame || event.origin!==location.origin || event.source!==frame.contentWindow)return;
    const msg=event.data;
    if(msg?.type!=='duke:roam')return;
    if(msg.action==='close')return cancel();
    if(msg.action==='cancelJump'){checking?.abort();checking=null;return;}
    if(checking || msg.action!=='jump' || typeof msg.id!=='string' || !msg.id || msg.id.length>256)return;
    const request=checking=new AbortController();
    const timer=setTimeout(()=>request.abort(),10000);
    let reason;
    try{reason=await jump(msg.layer,msg.id,request.signal);}
    catch{reason=request.signal.aborted?'timeout':'network';}
    finally{clearTimeout(timer);}
    if(checking!==request||!frame||event.source!==frame.contentWindow)return;
    checking=null;
    if(!reason)finish(true);
    else event.source.postMessage({type:'duke:roam',action:'failed',id:msg.id,reason},location.origin);
  };
  window.addEventListener('message',receive);
  close.onclick=cancel;
  dialog.oncancel=e=>{e.preventDefault();cancel();};
  dialog.onclick=e=>{if(e.target===dialog)cancel();};
  go.onclick=()=>{
    if(!dest)return;
    const reason=teleport(dest,chosen?.point);
    if(!reason)return finish(true);
    tip.textContent=failureText(reason,t);
    target.hidden=go.disabled=true;
  };
  center.onclick=()=>focus(player,Math.max(scale,.65));
  fit.onclick=()=>focus(player,min);
  zoomIn.onclick=()=>zoom(1.45);zoomOut.onclick=()=>zoom(1/1.45);
  const observer=new ResizeObserver(resize);
  observer.observe(viewport);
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
  function dispose(){
    observer.disconnect();window.removeEventListener('message',receive);
    clearFrame();dialog.close();dialog.remove();
  }
  return {open,cancel,refresh,dispose,canLeave,get visible(){return dialog.open;}};
}

export function createRoamTools({roam,nav,outdoor,loadNeighbor,checkTarget,cs,layers,state,pointName,transferLabel,pointIcon,hide,toast,travel,prepare,onLocalTravel,refreshPins,sightEnabled,changeSight}) {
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
  const arrival=element('div'),announcement=element('span');
  arrival.id='roam-arrival';arrival.hidden=true;
  announcement.id='roam-announcement';
  announcement.setAttribute('role','status');
  announcement.setAttribute('aria-live','polite');
  announcement.setAttribute('aria-atomic','true');
  $('roam-panel').prepend(interact,arrival);
  document.body.append(announcement);
  const crossing=layers&&createCrossing({id,roam,nav,layers,loadNeighbor,translate:t});
  const outer=layers?pipeStops(id,nav):new Map();
  const pipes=layers?new Map([...ductStops(id,nav),...outer]):new Map(),stations=new Map();
  for (const point of state.points) {
    if(!layers||!point.pairId)continue;
    const landing=layers.landing(nav,point)?.position;
    if (landing) stations.set(point.id,{point,landing,stop:layers.departure(point,id)});
  }
  const stops=[...Array.from(stations.values()).filter(s=>s.stop),...pipes.values()];
  const terminals=Array.from(stations.values()).filter(s=>s.point.canDepart===false);
  const label=()=>layers?layers.label(id,state.language):t(state.data.name,state.data.nameEn);
  const areaLabel=$('roam-area');
  const room=()=>areaLabel?.textContent||$('roam-room')?.textContent||label();
  const roomFor=stop=>{
    const [x,y,z]=stop.landing;
    const region=window.darkwaterRegions?.roomAt(-x,y+.7,z,id);
    return region?.[t('zh','en')] || label();
  };
  let near,terminal,explore,chooser,restoreLook=false;
  // Only successful travel restores a lock that the dialog had to release.
  function pauseForTravel(){
    restoreLook=roam.locked;
    reset();roam.setPaused(true);
  }
  function resumeLook(){
    if(!restoreLook)return;
    restoreLook=false;
    if(roam.active&&!roam.locked&&!document.hidden&&document.hasFocus())void toggleLock();
  }
  const pipeIcons=createPipeIcons({outer,roam,state,layers,hide,nav,translate:t,
    nearest:()=>near,interact:use,locate:map});
  function reset() {
    prepare();
    $('roam-help').open=false;
    $('toast').hidden=true;
  }
  function arrive([x,y,z],heading,point) {
    reset();
    const inLift=point?.elevatorSubtype==='local';
    const rise=roam.getState().mode==='fly'?(inLift?.45:1.5):0;
    if(!roam.teleport([x,y+rise,z],heading,inLift).ok){
      toast(t('当前落点不可用','Cannot land here'));
      return false;
    }
    // A local landing also supersedes a lift that is still loading.
    onLocalTravel();
    layers?.setTacticalPoint(null,'',true);
    const url=new URL(location.href);
    if(/^#(stop|pipe|landmark|seam)=/.test(url.hash))url.hash='';
    url.searchParams.delete('point');url.searchParams.delete('marker');
    history.replaceState(history.state,'',url);
    toast(point?arrivalText(point):t('已传送 · ','Teleported · ')+room());
    return true;
  }
  function arrivalText(point){
    return t('已到达 · ','Arrived · ')+pointName(point)+' · '+landingNote(point,roam.getState().position,t);
  }
  const pins=createPins({roam,cs,map:state.data.map,translate:t,points:()=>state.points,pauseForTravel,resumeLook,refresh:refreshPins,toast,
    visit(point){
      const place=resolveLanding(point);
      return place&&arrive(place.position,place.heading,point);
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
      if(!end.layer||end.layer===id)return arrive(end.landing,end.heading,end.point);
      reset();roam.clearInput();
      toast(t('穿过外管前往','Travelling through outer pipe to ')+layers.label(end.layer,state.language)+'…');
      layers.moveToSection(end.layer,'pipe',end.point.id,roam.getState(),pipe.point.id);
    };
    if(pipe.exits.length===1)return send(pipe.exits[0]);
    chooseExit(t('选择管道出口','Choose a vent exit'),pipe.exits,send,(button,end)=>{
      const dist=Math.round(Math.hypot(end.landing[0]-pipe.landing[0],end.landing[2]-pipe.landing[2]));
      button.append(element('b','',end.code),element('span','',roomFor(end)),element('small','',dist+' m'));
    });
  }
  let floorOptions=null;
  function closeFloors(){
    floorOptions?.remove();floorOptions=null;
  }
  function useTransit(stop){
    if(floorOptions)return closeFloors();
    const send=end=>{
      if(hide(stop.point)||hide(end.point)){
        toast(failureText('hidden',t));
        return false;
      }
      const {position,heading}=end.landing;
      if(!arrive(position,heading,end.point))return false;
      if(end.kind==='door')toast(pointName(stop.point));
      return true;
    };
    if(stop.exits.length===1)return send(stop.exits[0]);
    // Keep native pointer lock throughout a multi-floor ride. The keyboard
    // and the Alt cursor can operate this inline list without opening a modal.
    if(roam.locked){
      roam.clearInput();
      floorOptions=element('div','roam-floor-options');
      floorOptions.setAttribute('role','group');
      floorOptions.setAttribute('aria-label',t('选择楼层','Select floor'));
      stop.exits.forEach((end,i)=>{
        const button=element('button');
        button.dataset.stop=end.point.id;
        button.setAttribute('aria-keyshortcuts',String(i+1));
        button.disabled=hide(end.point);
        button.append(element('kbd','',String(i+1)),element('span','',pointName(end.point).split(' · ').at(-1)));
        button.onclick=()=>{closeFloors();send(end);};
        floorOptions.append(button);
      });
      interact.after(floorOptions);
      return;
    }
    chooseExit(t('选择楼层','Select floor'),stop.exits,send,(button,end)=>{
      button.dataset.stop=end.point.id;
      button.disabled=hide(end.point);
      button.textContent=pointName(end.point);
    },t('模拟乘梯，实际开放楼层以本局为准。','Simulated lift. Available floors vary in game.'));
  }
  function chooseExit(name,exits,send,render,hint){
    pauseForTravel();
    const dialog=element('dialog','duct-dialog');
    chooser=dialog;
    dialog.setAttribute('aria-label',name);
    dialog.append(element('strong','',name));
    if(hint)dialog.append(element('div','transit-hint',hint));
    for(const end of exits){
      const button=element('button');
      render(button,end);
      button.onclick=()=>{
        dialog.close();
        const travelled=send(end)===true;
        finish();
        if(travelled)resumeLook();
      };
      dialog.append(button);
    }
    const back=element('button','',t('取消','Cancel'));
    function finish(){
      if(chooser!==dialog)return;
      chooser=null;dialog.remove();roam.setPaused(false);
    }
    back.onclick=()=>dialog.close();
    dialog.onclose=finish;
    dialog.append(back);document.body.append(dialog);dialog.showModal();
  }
  function map(key) {
    if(explore?.visible)return explore.cancel();
    if(chooser)return;
    pauseForTravel();
    explore??=createExploreMap({resumeLook,cs,nav,roam,atlasMap:outdoor?state.data.map:null,layerLabel:label,room,pointName,pointIcon,translate:t,
      markers:()=>{
        const list=state.filtered.filter(p=>p.position?.length===3).map(p=>pipes.get(p.id)?.point||p);
        if(state.types.has('door') && state.layers.has('config') && !state.query){
          for(const {point} of pipes.values()){
            if(!state.markers.has(point.id)&&(!point.largePipe||pipeIcons.enabled()&&!hide(point)))list.push(point);
          }
        }
        return list;
      },
      landing:p=>resolveLanding(p)?.position,
      async jump(layer,key,signal){
        if(outdoor)return layer===state.data.map?moveHere(key):'section';
        if(!layers.valid(layer))return 'section';
        if(layer===id)return moveHere(key);
        // Don't discard the current view for a deleted pin or an unusable
        // landing. The destination will resolve this ID again on its own map.
        const target=await checkTarget(layer,key,signal);
        if(signal.aborted)return 'timeout';
        const issue=pointIssue(target.point,hide,key);
        if(issue)return issue;
        const stops=new Map([...ductStops(layer,target.nav),...pipeStops(layer,target.nav)]);
        if(!markerLanding(target.nav,layers,stops,target.point))return target.point.pairId?'lift':'floor';
        return layers.moveToSection(layer,'landmark',key,roam.getState(),'',{signal,prepared:target,resumeLook});
      },
      teleport:({x,y,z},point)=>point?moveHere(point.id):arrive([x,y,z])?null:'floor'
    });
    explore.open(key);
  }
  function actionLabel(next) {
    if(outdoor){
      if(next.exits.length>1)return pointName(next.point)+t(' · 选择楼层',' · Select floor');
      if(next.point.travelLabel)return t('单向 · ','One way · ')+t(next.point.travelLabel,next.point.travelLabelEn);
      if(next.point.type==='door')return pointName(next.point);
      return t('前往','Go to ')+pointName(next.exits[0].point);
    }
    if(next.stop)return transferLabel(next.point,next.stop);
    if(next.point.largePipe){
      const to=next.exits[0];
      return t('外管 ','Pipe ')+next.code+' → '+to.code+(to.layer!==id?' · '+layers.label(to.layer,state.language):'');
    }
    return next.exits.length===1?t('穿过管道','Take vent')+'  '+next.code+' → '+next.exits[0].code:t('选择管道出口','Choose vent exit')+' · '+next.code;
  }
  function pose(x,z,heading,y,refresh=false) {
    crossing?.update(x,y,z);
    if(outdoor){
      const area=outdoor.nearbyArea(x,y,z);
      const name=area?t(area.label,area.labelEn):label();
      if(areaLabel.textContent!==name)areaLabel.textContent=name;
    }
    let next=outdoor?outdoor.nearby(x,y,z,hide):nearbyStop(stops,x,y,z);
    if(next && hide(next.point))next=null;
    if(next?.point.largePipe && (!pipeIcons.enabled()||!pipeIcons.reachable(next,x,y,z)))next=null;
    const end=(!next&&terminals.length)?nearbyStop(terminals,x,y,z,true):null;
    const only=end&&!hide(end.point)?end:null;
    if(floorOptions&&(next!==near||!roam.locked||refresh))closeFloors();
    if(next===near&&terminal===only&&!refresh)return;
    near=next;terminal=only;
    interact.hidden=!near;
    const label=near?actionLabel(near):'';
    const info=terminal?pointName(terminal.point)+t(' · 仅抵达，无法返回',' · No return'):'';
    const action=label?t('按 F 或点按 · ','Press F or tap · ')+label:'';
    if(interact.lastChild.textContent!==label)interact.lastChild.textContent=label;
    if(action){
      interact.setAttribute('aria-label',action);
      interact.title=action;
    }else{
      interact.removeAttribute('aria-label');interact.removeAttribute('title');
    }
    arrival.hidden=!terminal;
    if(arrival.textContent!==info)arrival.textContent=info;
    // Do not announce movement, camera refreshes or tiny distance changes.
    const notice=action||info;
    if(announcement.textContent!==notice)announcement.textContent=notice;
  }
  function sync(current) {
    pins.sync();syncSight();
    if(!current.active){
      closeFloors();crossing?.reset();
      if(explore?.visible)explore.cancel();
      chooser?.close();
      near=terminal=null;
      interact.hidden=arrival.hidden=true;
      if(announcement.textContent)announcement.textContent='';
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
    if(outdoor){
      if(!near||hide(near.point))return toast(outdoor.unavailable?
        t('部分通行数据未加载，请刷新后重试。','Some stop data is unavailable. Reload to retry.'):
        t('请靠近通行点，按 M 可选择站点。','Move closer to a stop. Select one with M.'));
      return useTransit(near);
    }
    if(terminal&&!hide(terminal.point))return toast(arrival.textContent);
    if(!near || hide(near.point) || (near.point.largePipe&&!pipeIcons.enabled()))return toast(t('请靠近电梯、升降台、梯厅或管道口','Move closer to a lift, hall or vent'));
    if(near.exits)return pipeAction(near);
    travel(near.point);
  }
  async function toggleLock() {
    if(roam.locked)return roam.unlockView();
    if(!await roam.lockView() && roam.active && !roam.getState().paused && document.hasFocus())
      toast(t('浏览器未开启鼠标锁定，可按住左键拖动环视。','Mouse lock unavailable. Left-drag to look around.'));
  }
  const onKey=e=>{
    if(!roam.active || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing)return;
    if(pins.visible){
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)pins.dismiss();}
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
    // Marker checkboxes use Space themselves, but F/V/M/P still belong to roam.
    if(e.target.closest?.('input:not([type="checkbox"][data-filter]),textarea,select,[contenteditable=true]') || !$('sidebar-shade').hidden || chooser)return;
    if(floorOptions&&/^(Digit|Numpad)[1-3]$/.test(e.code)){
      e.preventDefault();
      if(!e.repeat)floorOptions.children[Number(e.code.at(-1))-1]?.click();
      return;
    }
    const action={KeyM:map,KeyV:toggleLock,KeyF:use,KeyP:()=>pins.create(roam.getState().position)}[e.code];
    if(!action || (explore?.visible && action!==map))return;
    e.preventDefault();
    if(!e.repeat)action();
  };
  window.addEventListener('keydown',onKey,true);
  show.onclick=map;
  lock.onclick=toggleLock;
  interact.onclick=use;
  // Resolve from this section's own markers and navigation. A message or
  // fragment can name a marker but cannot supply a world-space destination.
  function resolveLanding(point){
    return !point||hide(point)?null:outdoor?outdoor.landing(point):markerLanding(nav,layers,pipes,point);
  }
  function landmark(key){
    const point=state.points.find(p=>p.id===key)||pipes.get(key)?.point;
    const issue=pointIssue(point,hide,key);
    if(issue)return {issue};
    const landing=resolveLanding(point);
    return landing?{...landing,point}:{issue:point.pairId?'lift':'floor'};
  }
  function moveHere(key){
    if(key.startsWith('personal:'))refreshPins();
    const to=landmark(key);
    if(to.issue)return to.issue;
    return arrive(to.position,to.heading,to.point)?null:'floor';
  }
  function destination(params){
    return outdoor?landmark(params.get('landmark')):resolveDestination({id,nav,layers,points:state.points,hide,params});
  }
  function dispose(){
    window.removeEventListener('keydown',onKey,true);
    closeFloors();chooser?.remove();explore?.dispose();pins.dispose();crossing?.dispose();pipeIcons.dispose?.();
    for(const node of [tools,interact,sight,arrival,announcement])node.remove();
  }
  function focusHere(point){
    const issue=moveHere(point.id);
    if(issue)toast(failureText(issue,t));
  }
  return {sync,pose,destination,dispose,focusHere,canLeave:()=>!pins.visible&&(!explore?.visible||explore.canLeave()),arrivalText,failure:reason=>failureText(reason,t),projectPipes:pipeIcons.project,reload:refreshPins,refreshMap:()=>explore?.refresh(),pinsChanged(){pins.changed();explore?.refresh();},pinAt:pos=>pins.create(pos),activate(point){
    if(point.personal&&roam.active){pins.edit(point);return true;}
    const pipe=pipes.get(point.id);
    if(!pipe || !roam.active)return false;
    if(pipe.point.largePipe){
      if(near===pipe)use();
      else if(pipeIcons.enabled())map(pipe.point.id);
    }else pipeAction(pipe);
    return true;
  }};
}
