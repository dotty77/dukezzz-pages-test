/* Retail Zenkov map sprites and atlas symbols. Coordinates and hit targets belong to the atlas. */
(() => {
 'use strict';
 const nativeFiles={
  keyroom:'assets/map-symbols/PointIconZenkovKey.png',
  electronic:'assets/map-symbols/PointIconZenkovSafebox.png',
  exit:'assets/map-symbols/PointIconEvacuate.png',
  encounterExit:'assets/map-symbols/Zenkov_MapIcon33.png',
  trial_table:'assets/map-symbols/Zenkov_MapIcon03.png',
  fissure:'assets/map-symbols/Zenkov_MapIcon12.png',
  portal:'assets/map-symbols/Zenkov_MapIcon27.png',
  finalBattlePortal:'assets/map-symbols/PointIconBoss03.png',
  power:'assets/map-symbols/Zenkov_MapIcon13.png',
  destructibleDoor:'assets/map-symbols/Zenkov_MapIcon31.png'
 };
 const personalKinds={
  custom:['个人位置','Personal location'],spawn:['出生点','Spawn'],exit:['撤离点','Evacuation point'],
  elevator:['电梯 / 升降台','Elevator / lift'],stairs:['楼梯','Stairs'],
  electronic:['电子保险箱','Electronic safe'],mechanical:['机械保险箱','Mechanical safe'],gear:['武备箱','Gear crate'],
  server_rack:['存盘机柜','Server Rack'],data_chassis:['数据机箱','Data Chassis'],keyroom:['门禁房（钥匙）','Keycard room'],
  door_reader:['刷卡处','Card reader'],door_keyed:['刷卡门','Keycard door'],door_breakable:['可破坏门','Destructible door'],
  medical:['医疗站','Medical station'],briefcase:['公文包','Briefcase'],trash:['垃圾桶','Trash can'],
  enemy:['敌人点位','Enemy'],power:['电闸','Power switch'],portal:['传送门','Portal'],fissure:['跨区裂隙','Cross-area fissure'],
  trial_table:['古怪战术台','Spookies Tactics Table'],spooky_box:['古怪卜卜箱','Spookies Carrot Container'],withdraw_beacon:['弃考信标','Abandoned Exam Beacon'],
  encounterExit:['撤离锚点·奇遇','Evacuation Anchor: Encounter'],finalBattlePortal:['撤离锚点·终结之役','Evacuation Anchor: Final Battle']
 };
 function nativeIcon(type,point) {
  if(point?.personal){
   if(point.useTypeIcon!==true||!Object.hasOwn(personalKinds,type))return null;
   // A user's free-form name must never reclassify their chosen type.
   point=undefined;
  }
  const name=point?.name||point?.label;
  if(type==='server_rack')return nativeFiles.electronic;
  if(type==='door_reader')return nativeFiles.keyroom;
  if(type==='door_breakable')return nativeFiles.destructibleDoor;
  if(type==='door'){
   if(name==='刷卡处'||name==='顶层电梯刷卡处')return nativeFiles.keyroom;
   const id=point?.viewObjectId;
   if(id>=2001628&&id<=2001636)return nativeFiles.destructibleDoor;
  }
  if(type==='container'&&(name==='电子保险箱'||point?.viewObjectId===2001654))return nativeFiles.electronic;
  if(type==='exit'&&name==='撤离锚点·奇遇')return nativeFiles.encounterExit;
  if(type==='portal'&&point?.mapIconId===160404)return nativeFiles.finalBattlePortal;
  return Object.hasOwn(nativeFiles,type)?nativeFiles[type]:null;
 }
 const images=new Map();
 const ready=Promise.all(Object.values(nativeFiles).map(src=>{
  const image=new Image();
  images.set(src,image);
  image.src=src;
  return image.decode().catch(()=>images.delete(src));
 })).then(()=>window.atlas?.draw());
 function drawNative(ctx,src,x,y,w,h) {
  const image=images.get(src);
  if(!image?.complete||!image.naturalWidth)return false;
  ctx.drawImage(image,x,y,w,h);
  return true;
 }
 const colors={door:'#eeaa7c',container:'#a4b3d9',dw_spooky:'#ecaf73',power:'#ebcc70',spawn:'#b7ed83',exit:'#67d8b3',electronic:'#bbb0eb',mechanical:'#e7a267',gear:'#ecebe4',medical:'#f08092',briefcase:'#c5975d',trash:'#80a6df',enemy:'#da6597',phantom:'#58b6f0',gem_enemy:'#b79aff',trial_table:'#a69df5',spooky_box:'#efaa66',withdraw_beacon:'#60d4ca',ore_boss:'#da6597',keyroom:'#efcc60',portal:'#68c8d0',fissure:'#62d6cf',custom:'#a7b5fa'};
 const darkwaterTypes = {
  "workstation":["工程电脑","Engineering Workstations","#70dafa","container"],
  "luggage":["提包与行李箱","Handbags & Suitcases","#f5bd72","container"],
  "cabinet":["文件柜、储物柜与单斗柜","File Cabinets, Lockers & Drawers","#a8dd9d","container"],
  "crates":["纸箱、板条箱与工具箱","Boxes, Crates & Toolboxes","#e4a887","container"],
  "medical":["医疗站","Medical Stations","#f08092","container"],
  "trash":["垃圾桶","Trash Cans","#80a6df","container"],
  "black_market":["邦布黑市","Bangboo Black Market","#ffcf62","facility"],
  "med_pod":["紧急医疗舱","Emergency Medical Pod","#75efbd","facility"],
  "peril_cache":["危境秘藏","Perilous Cache","#ff946b","facility"],
  "fissure":["跨区裂隙","Cross-Area Fissure","#62d6cf","facility"],
  "encounter_rift":["未知裂隙·奇遇","Unknown Fissure: Encounter","#bf9cff","facility"],
  "hound_den":["猎犬巢穴","Hound's Den","#fb829e","facility"],
  "event_beacon":["事件信标","Event Beacon","#85c6ff","facility"],
  "collectie":["小拾遗","Collectie","#ffe69a","facility"],
  "laser_grid":["激光电网","Laser Security Grid","#ff7175","facility"]
 };
 for(const [type,entry] of Object.entries(darkwaterTypes))colors[type]=entry[2];
 const candidateTypes=new Set(['event_beacon_candidate','gem_enemy','trial_table','spooky_box','withdraw_beacon']);
 const paths={
  power:'M1-7L-4 1H0L-1 7L5-2H1Z',door:'M-5 6V-6H5V6 M-2 6V-3H3V6 M0 1H1',container:'M-6-4H6V5H-6Z M-6-1H6 M-2 2H2',dw_spooky:'M-5-4H5V5H-5Z M-5-1H5 M-2 2H-1 M1 2H2',
  electronic:'M-5-5H5V5H-5Z M-5-2H5 M-2 1H2 M0-1V3',
  mechanical:'M-5-4H5V5H-5Z M-5-1H5 M-2-4V-6H2V-4 M-1 1H1V3H-1Z',
  gear:'M-6-3H6V5H-6Z M-3-3V-5H3V-3 M-6 0H6 M-2 0V2H2V0',
  workstation:'M-6-5H6V3H-6Z M0 3V6 M-3 6H3 M-3-2L-1 0L-3 1',
  luggage:'M-5-3H5V5H-5Z M-2-3V-6H2V-3 M-2 0V3 M2 0V3 M-3 5V7 M3 5V7',
  cabinet:'M-5-6H5V6H-5Z M-5 0H5 M-1-4H1 M-1 2H1',
  crates:'M-6-5H6V5H-6Z M-6-5L6 5 M-6 5L6-5',
  medical:'M-2-6H2V-2H6V2H2V6H-2V2H-6V-2H-2Z',
  briefcase:'M-6-3H6V5H-6Z M-2-3V-5H2V-3 M-6 0H6',
  trash:'M-4-3H4L3 6H-3Z M-6-5H6 M-2-5V-7H2V-5 M-1-1V3 M2-1V3',
  keyroom:'M-1 0H6 M3 0V3 M6 0V2',
  spawn:'M0-6L5 5L0 2L-5 5Z',
  exit:'M0-6H-5V6H0 M-1 0H7 M4-3L7 0L4 3',
  portal:'M-2-6L5-2L2 5L-5 2Z',
  fissure:'M-3-6L-6-1L-3 5 M3-5L6 1L3 6 M1-6L-2 0H1L-1 6',
  black_market:'M-7-1L-5-5H5L7-1Q5 2 3-1Q0 2-3-1Q-5 2-7-1Z M-5 1V6H5V1 M-1 6V3H2V6',
  med_pod:'M-5-3Q-5-6-2-6H2Q5-6 5-3V3Q5 6 2 6H-2Q-5 6-5 3Z M-2 0H2 M0-2V2',
  peril_cache:'M-6-2L-3-5H3L6-2V5H-6Z M-6-1H-3 M3-1H6 M0-2V0 M0 3H.1',
  encounter_rift:'M-4-6L-7 0L-4 6 M4-6L7 0L4 6 M-2-3C-2-6 2-6 2-3S0-1 0 1 M0 4H.1',
  hound_den:'M-6-6L-2-3H2L6-6L5 2L2 6H-2L-5 2Z M-3 0L-2 1 M3 0L2 1 M-1 3H1',
  event_beacon:'M-5-6Q-9-2-5 2 M5-6Q9-2 5 2 M-2-4Q-4-2-2 0 M2-4Q4-2 2 0 M0-2V6 M-3 6H3',
  collectie:'M-4-3L-5-7L-2-6L-1-3 M4-3L5-7L2-6L1-3 M-6 1Q-6-3-2-3H2Q6-3 6 1V2Q6 6 2 6H-2Q-6 6-6 2Z M-2 0V2 M2 0V2',
  laser_grid:'M-6-5V5 M6-5V5 M-6-3H6 M-6 0H6 M-6 3H6',
  custom:'M0-6V6 M-6 0H6',
  gem_enemy:'M0-6L4-2L3 4L0 6L-3 4L-4-2Z M-4-2H4 M0-6V6',
  trial_table:'M-5-4H5V2H-5Z M-3 2L-4 6 M3 2L4 6 M-2-1H2 M0-3V1',
  spooky_box:'M-5-4H5V5H-5Z M-5-1H5 M-2 2H-1 M1 2H2 M-2-4L0-6L2-4',
  withdraw_beacon:'M-4 6V-6L5-4L1-1L-4-2 M-6 6H-1',
  enemy:'M-6-5L-2-3H2L6-5V5H-6Z M-4-1L-1 1 M4-1L1 1',
  elite:'M0-6C1-2 6-2 5 2C5 7-5 7-5 2C-6-2-1-2 0-6Z M-2 1H-1 M1 1H2',
  phantom:'M0-7L7 0L0 7L-7 0Z M-3-1V2 M3-1V2',
  doppelganger:'M-5-5L-3-3C-8 3-4 6 0 6C4 6 8 3 3-3L5-5 M-3-3H3'
 };
 colors.boss_reward='#ff91ae';colors.boss_encounter='#ffc078';colors.boss_contract='#81c9ff';
 paths.boss_reward='M-7-2L-4-6H4L7-2L0 6Z M-7-2H7 M-3-2L0 6L3-2';
 paths.boss_encounter=paths.enemy;
 paths.boss_contract='M-4-6H4Q6-6 6-4V-2H3 M3-4V5Q3 7 1 7H-5 M-5-6V3 M-7 3H1V5Q1 7 3 6 M-7 3V5Q-7 7-5 7 M-2-2H1 M-2 0H0';
 colors.elevator='#67e8fe';colors.stairs='#a5ef81';
 paths.elevator='M-7-7H7V7H-7Z M-3 4V-4 M-5-2L-3-4L-1-2 M3-4V4 M1 2L3 4L5 2';
 paths.stairs='M-7 6H-3V2H1V-2H5V-6H7 M-7 0L-1-6 M-5-6H-1V-2';
 colors.data_chassis='#93c9dc';colors.server_rack='#b9a1f0';colors.door_keyed='#eedc90';
 paths.event_beacon_candidate=paths.event_beacon;
 colors.event_beacon_candidate='#acafd2';
 paths.data_chassis='M-5-6H5V6H-5Z M-3-3H3 M-3 0H3 M-3 3H-1';
 paths.door_keyed='M-5 6V-6H5V6 M-2 5V-3H3V5 M0 0V2';
 const enemySymbol=type=>type==='ore_boss';
 const key=p=>p.type==='door'&&p.doorSubtype==='keyed'?'door_keyed':candidateTypes.has(p.type)?p.type:p.enemyClass==='phantom'?'phantom':p.enemyClass==='elite'?'elite':p.enemyClass==='doppelganger'?'doppelganger':enemySymbol(p.type)?'enemy':p.type;
 const color=p=>p.personal?(p.color||colors[p.type]||colors.custom):candidateTypes.has(p.type)?colors[p.type]:p.enemyClass==='phantom'?'#58b6f0':p.cacophonyDisappears?'#46bdc9':p.enemyClass==='doppelganger'?'#eb6b73':colors[p.type]||colors.custom;
 function symbol(ctx,p,x,y,r){
  const size=r*2.4;
  if(drawNative(ctx,nativeIcon(p.type,p),x-size/2,y-size/2,size,size)){
   if(p.personal){
    ctx.save();ctx.strokeStyle=color(p);ctx.lineWidth=2;ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(x,y,r+2,0,2*Math.PI);ctx.stroke();ctx.restore();
   }
   if(p.sourceLayer==='client33'){
    ctx.save();ctx.strokeStyle=color(p);ctx.setLineDash([1.5,2]);ctx.lineWidth=1.2;
    ctx.beginPath();ctx.arc(x,y,r+1,0,2*Math.PI);ctx.stroke();ctx.restore();
   }
   return;
  }
  const k=key(p),c=color(p);ctx.save();ctx.translate(x,y);ctx.scale(r/8,r/8);ctx.lineJoin='round';ctx.lineCap='round';
  ctx.strokeStyle='#20222c';ctx.lineWidth=4;const path=new Path2D(paths[k]||paths.custom);ctx.stroke(path);
  ctx.fillStyle='#252631';if(['enemy','elite','doppelganger','electronic','mechanical','briefcase','gear'].includes(k)||candidateTypes.has(k))ctx.fill(path);
  ctx.strokeStyle=c;ctx.lineWidth=1.9;ctx.stroke(path);
  if(k==='enemy'){ctx.strokeStyle='#f7eafa';ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(-3.6,-.8);ctx.lineTo(-1.4,.7);ctx.moveTo(3.6,-.8);ctx.lineTo(1.4,.7);ctx.stroke();}
  if(k==='keyroom'){ctx.beginPath();ctx.arc(-3,0,3,0,Math.PI*2);ctx.fill();ctx.stroke();}
  if(k==='portal'){ctx.beginPath();ctx.arc(0,0,2,0,Math.PI*2);ctx.stroke();}
  if(p.sourceLayer==='client33'||p.type==='event_beacon_candidate'){ctx.lineWidth=1;ctx.globalAlpha=.8;ctx.setLineDash([1.4,2.2]);ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2);ctx.stroke();}
  ctx.restore();
 }
 function svg(type,point){
  const icon=nativeIcon(type,point);
  const candidate=!point?.personal&&candidateTypes.has(type);
  if(icon)return `<img class="map-native-symbol${candidate?' map-native-candidate':''}" src="${icon}" width="18" height="18" alt="" aria-hidden="true">`;
  const k=type==='door'&&point?.doorSubtype==='keyed'?'door_keyed':enemySymbol(type)?'enemy':type,c=point?.personal&&/^#[\da-f]{6}$/i.test(point.color||'')?point.color:colors[type]||colors.custom;
  return `<svg viewBox="-9 -9 18 18" width="18" height="18" aria-hidden="true" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]||paths.custom}"/>${k==='keyroom'?'<circle cx="-3" cy="0" r="3"/>':''}${k==='portal'?'<circle r="2"/>':''}${candidate?'<circle r="8" stroke-width="1" stroke-dasharray="1.4 2.2" opacity=".8"/>':''}</svg>`;
 }
 function draw(ctx,points,{project,state,literal}){
  const placed=[],reserved=[],labels=[];state.hit=[];
  for(const p of points){
   const q=project(p);if(q.x<-24||q.y<-24||q.x>state.w+24||q.y>state.h+24)continue;
   const selected=p.id===state.selected,hovered=p.id===state.hover,r=selected?10:state.zoom>=2?8.5:7;
   // Visuals stay small at full-map scale; mouse/touch targets do not shrink.
   state.hit.push({p,q,r:Math.max(r,10)});reserved.push({x:q.x-r-2,y:q.y-r-2,w:r*2+4,h:r*2+4});
   if(selected||hovered){ctx.save();ctx.strokeStyle=selected?'#657bff':'#e9edff';ctx.lineWidth=selected?2:1;ctx.beginPath();ctx.arc(q.x,q.y,r+6,0,Math.PI*2);ctx.stroke();ctx.restore();}
   symbol(ctx,p,q.x,q.y,r);
   if(p.status==='random_source'||p.status==='unknown'||p.status==='conditional'){
    ctx.save();ctx.fillStyle='#20222c';ctx.strokeStyle=color(p);ctx.lineWidth=1.2;const sx=q.x+r-1,sy=q.y-r+1;
    if(p.status==='unknown'){ctx.font='bold 8px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=3;ctx.strokeStyle='#20222c';ctx.strokeText('?',sx,sy);ctx.fillStyle=color(p);ctx.fillText('?',sx,sy)}
    else {ctx.beginPath();if(p.status==='conditional'){ctx.moveTo(sx,sy-3);ctx.lineTo(sx+3,sy);ctx.lineTo(sx,sy+3);ctx.lineTo(sx-3,sy);ctx.closePath()}else ctx.arc(sx,sy,2.7,0,Math.PI*2);ctx.fill();ctx.stroke();}ctx.restore();
   }
   const floors=p.floors||[];
   if(p.gradeChange&&state.zoom>=1.7){ctx.save();ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#20222c';ctx.strokeText(p.gradeChange==='upgrade'?'↑':'↓',q.x-r-3,q.y);ctx.fillStyle='#fff';ctx.fillText(p.gradeChange==='upgrade'?'↑':'↓',q.x-r-3,q.y);ctx.restore();}
   if(!selected&&!hovered&&!state.labels&&state.zoom>=1.7&&floors.length){
    ctx.save();ctx.font='bold 9px "Segoe UI",sans-serif';ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.lineWidth=3;ctx.strokeStyle='#20222c';ctx.strokeText(floors.map(f=>f===-1?'B1':f+'F').join('/'),q.x+r,q.y-r+3);ctx.fillStyle='#fff';ctx.fillText(floors.map(f=>f===-1?'B1':f+'F').join('/'),q.x+r,q.y-r+3);ctx.restore();
   }
   if(state.labels||selected||hovered)labels.push({p,q,r,selected,hovered});
  }
  const intersects=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
  labels.sort((a,b)=>Number(b.selected)-Number(a.selected)||Number(b.hovered)-Number(a.hovered));
  for(const {p,q,r,selected,hovered} of labels){
   const full=selected||hovered;let label=full?(p.sourceLayer==='client33'&&window.DUKE_I18N?.language==='en'&&p.labelEn?p.labelEn:p.label):p.sourceKind==='community_boss'?'#'+p.activeBossNumbers.join('/'):p.id;
   ctx.save();ctx.font='11px "Segoe UI","Microsoft YaHei",sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
   if(label.length>34)label=label.slice(0,33)+'…';const w=ctx.measureText(label).width+14,h=22;
   const candidates=[{x:q.x-w/2,y:q.y+r+8,w,h},{x:q.x-w/2,y:q.y-r-h-8,w,h},{x:q.x+r+9,y:q.y-h/2,w,h},{x:q.x-r-w-9,y:q.y-h/2,w,h}];
   const valid=a=>a.x>=4&&a.y>=4&&a.x+a.w<=state.w-4&&a.y+a.h<=state.h-4;
   const a=candidates.find(a=>valid(a)&&![...reserved,...placed].some(b=>intersects(a,b)))||(full?candidates.find(valid):null);
   if(a){ctx.fillStyle='#202331ee';ctx.beginPath();ctx.roundRect(a.x,a.y,w,h,5);ctx.fill();ctx.fillStyle='#f4f5fb';const paint=()=>ctx.fillText(label,a.x+7,a.y+h/2);p.personal?literal(ctx,paint):paint();placed.push(a);}
   ctx.restore();
  }
  state.renderedLabelCount=placed.length;
 }
 const markerPalette=[
  ['#ffb65e','橙色','Orange'],['#ffe864','黄色','Yellow'],['#9de969','绿色','Green'],['#50e6ce','青色','Teal'],
  ['#6ebeff','蓝色','Blue'],['#bb9cff','紫色','Purple'],['#ff93d4','粉色','Pink'],['#ff737d','红色','Red']
 ];
 const markerDefaults={
  custom:0,spawn:2,exit:3,elevator:4,stairs:1,electronic:5,mechanical:0,gear:1,server_rack:6,data_chassis:3,
  keyroom:1,door_reader:4,door_keyed:2,door_breakable:7,medical:7,briefcase:2,trash:4,enemy:7,power:1,
  portal:5,fissure:3,trial_table:4,spooky_box:0,withdraw_beacon:6,encounterExit:3,finalBattlePortal:7
 };
 const markerColor=type=>markerPalette[markerDefaults[type]]?.[0]||markerPalette[0][0];
 // Browsers with customizable selects show icons in the menu. Native mobile pickers
 // still expose the same names and values, with a live icon next to the control.
 function personalKindPicker(select,ink){
  select.classList.add('personal-kind-select');select.dataset.i18nSkip='';
  const wrap=document.createElement('span');wrap.className='personal-kind-control';
  select.before(wrap);wrap.append(select);
  const preview=document.createElement('span');preview.className='personal-kind-preview';preview.setAttribute('aria-hidden','true');wrap.prepend(preview);
  select.replaceChildren();
  for(const [value,[name]] of Object.entries(personalKinds)){
   const option=new Option('',value);
   option.innerHTML=svg(value,{personal:true,useTypeIcon:true,color:markerColor(value)});
   const text=document.createElement('span');text.textContent=name;option.append(text);select.add(option);
  }
  const panel=document.createElement('div');
  panel.className='personal-marker-colors'; panel.dataset.i18nSkip=''; panel.setAttribute('role','group');
  ink.before(panel);
  panel.innerHTML='<span></span><button type="button" class="marker-auto-color"></button><label><span></span></label><div class="marker-swatches"></div>';
  const [title,auto,custom,swatches]=panel.children;
  custom.append(ink);
  const buttons=markerPalette.map(([color])=>{
   const button=document.createElement('button');
   button.type='button';button.style.setProperty('--swatch',color);
   button.onclick=()=>{ink.value=color;reset(false);};
   swatches.append(button);return button;
  });
  // Automatic color is a creation aid. Existing markers retain their saved color until explicitly changed.
  let automatic=false;
  function reset(followType){
   automatic=followType;
   if(automatic)ink.value=markerColor(select.value);
   auto.setAttribute('aria-pressed',String(automatic));
   buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(ink.value===markerPalette[i][0])));
   preview.style.setProperty('--marker-color',ink.value);
   preview.innerHTML=svg(select.value,{personal:true,useTypeIcon:true,color:ink.value});
  }
  auto.onclick=()=>reset(!automatic);
  ink.addEventListener('input',()=>reset(false));
  ink.addEventListener('change',()=>reset(false));
  select.addEventListener('change',()=>reset(automatic));
  function language(en){
   title.textContent=en?'Color':'标记颜色';
   panel.setAttribute('aria-label',title.textContent);
   auto.textContent=en?'By type':'随类型';
   auto.title=en?'Match color to marker type':'切换图标时自动配色';
   custom.firstElementChild.textContent=en?'Custom':'自选';
   buttons.forEach((button,i)=>button.title=button.ariaLabel=markerPalette[i][en?2:1]);
   for(const option of select.options){
    if(Object.hasOwn(personalKinds,option.value))option.lastElementChild.textContent=personalKinds[option.value][en?1:0];
   }
  }
  reset(true);return {reset,language};
 }
 window.DUKEMapSymbols={draw,svg,color,nativeIcon,drawNative,drawSymbol:symbol,darkwaterTypes,personalKinds,personalKindPicker,ready,
  iconPath:type=>Object.hasOwn(paths,type)?paths[type]:null};
})();
