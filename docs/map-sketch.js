import {normalizeSketches,simplifySketchPoints,drawSketchArrow,drawFreehandTip,createSketchEraser,applySketchErase,drawEraserCursor,withSketchWrite,SKETCH_LIMITS} from './map-sketch-data.js?v=20270101-maps-1';

// Personal sketches describe drawing positions, never traversable game paths.
const atlas=window.atlas,$=id=>document.getElementById(id),workspace=document.querySelector('.workspace');
const tr=(zh,en)=>window.DUKE_I18N?.language==='en'?en:zh;
const view=()=>atlas.state.source2d,map=()=>atlas.state.map,key=()=>`${map()}:${view()}:${map()==='darkwater'?atlas.state.darkwaterLayer:''}`;
const adapter=()=>window.mapToolAdapters?.[view()];
const colors=[['#a397ff','紫色','Purple'],['#ffc470','金色','Gold'],['#61d9ed','蓝色','Cyan'],['#ff8198','粉色','Pink']];
let active=false,shown=true,color=colors[0][0],shape='freehand',draft=null,pendingFrame=false,status='';
const inkKey='duke.atlas.drawing-color.v1';
try{
 const saved=localStorage.getItem(inkKey);
 if(/^#[\da-f]{6}$/i.test(saved))color=saved.toLowerCase();
}catch{/* Color selection also works without storage. */}
function selectColor(value){
 color=value;
 try{localStorage.setItem(inkKey,value);}catch{/* Keep using the color for this session. */}
 sync();
}
const histories=new Map();
atlas.personal.sketches=normalizeSketches(atlas.personal.sketches);
const strokes=()=>atlas.personal.sketches||[];
const inScope=(s,m=map(),v=view())=>s.map===m&&s.view===v&&(m!=='darkwater'||s.layer===atlas.state.darkwaterLayer);
const own=()=>strokes().filter(s=>inScope(s));
function history(scope=key()){
 if(!histories.has(scope))histories.set(scope,{undo:[],redo:[]});
 return histories.get(scope);
}
// Only drawings present when this tab loaded (or restored a backup) may seed undo.
// Do not treat another tab's later strokes as edits made in this tab.
function rememberSaved(){
 histories.clear();
 for(const stroke of strokes()){
  if(stroke.map==='darkwater')continue;
  const {undo}=history(stroke.map+':'+stroke.view+':');
  undo.push({kind:'add',stroke});
  if(undo.length>50)undo.shift();
 }
}
rememberSaved();

const button=document.createElement('button');button.id='map-sketch-toggle';button.type='button';button.setAttribute('data-i18n-skip','');
button.setAttribute('aria-controls','map-sketch-tools');$('map-add-marker').after(button);
const panel=document.createElement('section');panel.id='map-sketch-tools';panel.hidden=true;panel.setAttribute('data-i18n-skip','');
panel.innerHTML='<div class="sketch-actions"><div id="map-sketch-colors" class="sketch-colors" role="group"></div><button id="map-sketch-undo" type="button"></button><button id="map-sketch-redo" type="button"></button><button id="map-sketch-clear" type="button"></button><label class="sketch-visibility"><input id="map-sketch-visible" type="checkbox" checked><span></span></label><button id="map-sketch-done" type="button"></button></div><div class="sketch-caption"><span id="map-sketch-hint"></span><span id="map-sketch-status" role="status" aria-live="polite"></span></div>';
$('map-tools-help').after(panel);
const shapeTools=document.createElement('div');shapeTools.className='sketch-shapes';shapeTools.setAttribute('role','group');
panel.querySelector('.sketch-actions').prepend(shapeTools);
for(const name of ['freehand','arrow','erase']){
 const b=document.createElement('button');b.type='button';b.dataset.sketchShape=name;
 b.onclick=()=>{cancelDraft();shape=name;sync();};shapeTools.append(b);
}
for(const [value,zh,en] of colors){const b=document.createElement('button');b.type='button';b.dataset.sketchColor=value;b.style.setProperty('--sketch-color',value);b.dataset.labelZh=zh;b.dataset.labelEn=en;b.onclick=()=>selectColor(value);$('map-sketch-colors').append(b);}
const customColorLabel=document.createElement('label');
customColorLabel.className='sketch-custom-color';
const colorPicker=document.createElement('input');
colorPicker.type='color';colorPicker.id='map-sketch-custom-color';
const customColorText=document.createElement('span');
customColorLabel.append(colorPicker,customColorText);
$('map-sketch-colors').append(customColorLabel);
function useCustomColor(){selectColor(colorPicker.value);}
colorPicker.oninput=useCustomColor;
colorPicker.onchange=useCustomColor;

function sync(){
 const count=own().length,h=history();
 button.textContent=active?tr('✓ 完成绘制','✓ Finish drawing'):tr('✎ 手绘路线','✎ Draw route');
 button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));button.setAttribute('aria-expanded',String(active));
 panel.hidden=!active;panel.setAttribute('aria-label',tr('手绘路线工具','Route drawing tools'));
 $('map-tools-help').hidden=active;$('view-note').hidden=active;
 shapeTools.setAttribute('aria-label',tr('绘制方式','Drawing mode'));
 const names={freehand:tr('自由手绘','Freehand'),arrow:tr('直线箭头','Straight arrow'),erase:tr('橡皮擦','Eraser')};
 for(const b of shapeTools.children){b.textContent=names[b.dataset.sketchShape];b.setAttribute('aria-pressed',String(b.dataset.sketchShape===shape));}
 $('map-sketch-colors').setAttribute('aria-label',tr('路线颜色','Route color'));
 if(colorPicker.value!==color)colorPicker.value=color;
 customColorText.textContent=tr('自选颜色','Custom color');
 for(const b of panel.querySelectorAll('[data-sketch-color]')){b.setAttribute('aria-label',tr(b.dataset.labelZh,b.dataset.labelEn));b.title=b.getAttribute('aria-label');b.setAttribute('aria-pressed',String(b.dataset.sketchColor===color));}
 for(const [id,zh,en,disabled] of [['undo','撤销','Undo',!h.undo.length],['redo','重做','Redo',!h.redo.length],['clear','清空本图','Clear this view',!count]]){const b=$('map-sketch-'+id);b.textContent=tr(zh,en);b.disabled=disabled;}
 $('map-sketch-done').textContent=tr('完成','Done');$('map-sketch-visible').checked=shown;
 panel.querySelector('.sketch-visibility span').textContent=tr('显示路线','Show drawings');
 $('map-sketch-hint').textContent=shape==='erase'?tr('点按或拖动擦除局部路线，碰到直线箭头会擦除整支','Tap or drag to erase part of a route. Touch an arrow to erase it.'):shape==='arrow'?tr('从起点拖到箭头终点，松开保存','Drag from the start to the arrow tip and release to save'):tr('按住拖动画线 · Esc 退出 · 自动保存到本机','Drag to draw · Esc to exit · Saved on this device');
 const scope=tr(map()==='darkwater'?'黑水基地':map()==='janus'?'雅努斯':'城郊',map()==='darkwater'?'Darkwater':map()==='janus'?'Janus':'Suburbs')+' · '+tr(view()==='source'?'资料图':'坐标图',view()==='source'?'Source map':'World map');
 // Keep the caption stable during a stroke so mobile wrapping cannot resize
 // the canvas and change its projection underneath the pointer.
 $('map-sketch-status').textContent=status==='failed'?tr('未能保存，请先导出备份后重试','Could not save. Export a backup and try again.'):status==='limit'?tr('绘制数量已达上限，请先备份并清理','Drawing limit reached. Back up and clear drawings first.'):`${scope} · ${count} ${tr('笔','strokes')}`;
 for(const canvas of [$('map-canvas'),$('native-map-canvas')]){
  if(!canvas)continue;
  const editing=active&&canvas===adapter()?.canvas;
  canvas.classList.toggle('is-sketching',editing);
  canvas.classList.toggle('drawing-route',editing&&shape!=='erase');
 }
}
function redraw(){if(pendingFrame)return;pendingFrame=true;requestAnimationFrame(()=>{pendingFrame=false;atlas.draw();});}
function releaseDraft(){const d=draft;draft=null;if(d?.canvas.hasPointerCapture(d.pointerId))d.canvas.releasePointerCapture(d.pointerId);return d;}
function cancelDraft(){if(!draft)return;releaseDraft();status='';sync();redraw();}
function setActive(value){
 if(value&&!adapter()?.ready()){atlas.toast(tr('地图正在加载，请稍后再试','The map is loading. Try again shortly.'));return;}
 cancelDraft();active=!!value;status='';
 if(active){window.mapTools?.cancelPlacement?.();atlas.state.adding=false;$('map-canvas').classList.remove('adding');shown=true;}
 sync();redraw();
}
function persist(action,reverse=false){
 atlas.refreshPersonal();
 const current=strokes();let next;
 if(action.kind==='erase'){
  next=applySketchErase(current,action.changes,reverse);
  if(!next){atlas.toast(tr('路线已在其他页面更改','This route changed in another tab'));return false;}
 }else{
  const affected=action.kind==='add'?[action.stroke]:action.strokes,adding=(action.kind==='add')!==reverse;
  const latest=new Map(current.map(s=>[s.id,s]));
  if(affected.some(s=>adding?latest.has(s.id):JSON.stringify(latest.get(s.id))!==JSON.stringify(s))){
   atlas.toast(tr('路线已在其他页面更改','This route changed in another tab'));return false;
  }
  const ids=new Set(affected.map(s=>s.id));
  next=adding?[...current,...affected]:current.filter(s=>!ids.has(s.id));
 }
 let clean;try{clean=normalizeSketches(next,{strict:true});}catch{status='limit';sync();atlas.toast(tr('手绘路线超出保存上限，请先备份并清理','Drawing storage limit reached. Back up and clear drawings first.'));return false;}
 const previous=atlas.personal.sketches;atlas.personal.sketches=clean;
 if(!atlas.save()){atlas.personal.sketches=previous;status='failed';sync();redraw();return false;}
 status='';sync();redraw();return true;
}
function commit(action){
 const h=history();
 return withSketchWrite(()=>{
  if(!persist(action))return;
  h.undo.push(action);if(h.undo.length>50)h.undo.shift();h.redo=[];sync();
 });
}
function changeHistory(reverse){
 cancelDraft();const h=history();
 return withSketchWrite(()=>{
  const from=reverse?h.undo:h.redo,to=reverse?h.redo:h.undo;
  const action=from.at(-1);if(!action||!persist(action,reverse))return;
  from.pop();to.push(action);sync();
 });
}
const undo=()=>changeHistory(true),redo=()=>changeHistory(false);
function clear(){
 cancelDraft();
 const removed=own();
 if(!removed.length)return;
 const zone=$('map-name').textContent;
 if(window.confirm(tr('清空「'+zone+'」当前视图的全部 '+removed.length+' 笔手绘？',
   'Clear all '+removed.length+' drawings in the current view of '+zone+'?')))commit({kind:'clear',strokes:removed});
}
function screenPoint(event,canvas){const r=canvas.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};}
function projectionStamp(a,v){
 const s=a.state,fields=v==='source'?['map','rotation','zoom','tx','ty','baseScale','w','h']:['map','loadedMap','rotation','zoom','panX','panY','scale','width','height','viewSign'];
 return fields.map(k=>s[k]).join('|');
}
function mapPoint(screen,a,v,arrowStart){
 const p=a.unproject(screen.x,screen.y),axis=v==='source'?'y':'z';
 if(!Number.isFinite(p.x)||!Number.isFinite(p[axis]))return null;
 if(v==='source'&&(p.x<0||p.x>1||p.y<0||p.y>1)){
  if(!arrowStart)return null;
  // Clip along the drag direction at the first image edge it crosses.
  let t=1;
  for(const k of ['x','y']){
   if(p[k]>=0&&p[k]<=1)continue;
   const edge=p[k]<0?0:1;
   t=Math.min(t,(edge-arrowStart[k])/(p[k]-arrowStart[k]));
  }
  const at=k=>Math.max(0,Math.min(1,arrowStart[k]+t*(p[k]-arrowStart[k])));
  return {x:at('x'),y:at('y')};
 }
 if(v==='native'&&(Math.abs(p.x)>100000||Math.abs(p.z)>100000))return null;
 return v==='source'?{x:p.x,y:p.y}:{x:p.x,z:p.z};
}
function intercept(event){event.preventDefault();event.stopImmediatePropagation();}
function begin(event){
 const a=adapter();if(!active||event.target!==a?.canvas)return;
 intercept(event);
 // Drawing owns the entire pointer gesture; do not leave a background rotate
 // gesture waiting for move/up events that this tool consumes.
 if(event.button!==0){if(draft)cancelDraft();return;}
 if(draft||event.isPrimary===false||!a.ready())return;
 const screen=screenPoint(event,a.canvas);
 const base={canvas:a.canvas,pointerId:event.pointerId,view:view(),map:map(),layer:atlas.state.darkwaterLayer,adapter:a,projection:projectionStamp(a,view()),shape};
 if(shape==='erase'){
  const eraser=createSketchEraser(own().map(stroke=>({stroke,screen:stroke.points.map(p=>a.project(p))})));
  eraser.move(screen);draft={...base,eraser};
 }else{
  const p=mapPoint(screen,a,view());if(!p)return;
  const u=a.unproject(screen.x+1,screen.y),axis=view()==='source'?'y':'z',unit=Math.hypot(u.x-p.x,u[axis]-p[axis]);
  draft={...base,points:[p],startScreen:screen,lastScreen:screen,pixels:0,tolerance:unit*.75,color};
 }
 shown=true;
 a.canvas.setPointerCapture(event.pointerId);status='drawing';$('tooltip').hidden=true;sync();redraw();
}
function addSample(event,force=false){
 const d=draft;if(!d||d.pointerId!==event.pointerId)return;
 if(d.projection!==projectionStamp(d.adapter,d.view)){cancelDraft();return;}
 const screen=screenPoint(event,d.canvas);
 if(d.eraser){d.eraser.move(screen);return;}
 const distance=Math.hypot(screen.x-d.lastScreen.x,screen.y-d.lastScreen.y);
 if(!force&&distance<2)return;
 const p=mapPoint(screen,d.adapter,d.view,d.shape==='arrow'?d.points[0]:null);
 // End the stroke at the image edge instead of joining across blank space.
 if(!p){finishDraft();return;}
 if(distance<.05)return;
 if(d.shape==='arrow'){
  const tip=d.adapter.project(p);
  d.points[1]=p;d.pixels=Math.hypot(tip.x-d.startScreen.x,tip.y-d.startScreen.y);d.lastScreen=screen;return;
 }
 d.points.push(p);d.pixels+=distance;d.lastScreen=screen;
 if(d.points.length>=SKETCH_LIMITS.maxPointsPerSketch)finishDraft();
}
function move(event){
 if(!active||event.target!==adapter()?.canvas)return;intercept(event);
 if(!draft||draft.pointerId!==event.pointerId)return;
 const events=event.getCoalescedEvents?.();for(const sample of events?.length?events:[event]){if(!draft)break;addSample(sample);}
 redraw();
}
function finishDraft(){
 const d=releaseDraft();if(!d)return;status='';
 if(d.eraser){
  const changes=d.eraser.changes();
  if(inScope(d)&&changes.length)commit({kind:'erase',changes});
  sync();redraw();return;
 }
 if(!inScope(d)||d.points.length<2||d.pixels<4){sync();redraw();return;}
 const points=d.shape==='arrow'?d.points:simplifySketchPoints(d.points,d.tolerance,{view:d.view});
 const stroke={id:'D-'+crypto.randomUUID(),map:d.map,view:d.view,...(d.map==='darkwater'?{layer:d.layer}:{}),coordinateSpace:d.view==='source'?'source-image-normalized':'source-world-planar',color:d.color,width:4,...(d.shape==='arrow'?{shape:'arrow'}:{}),points,createdAt:new Date().toISOString()};
 commit({kind:'add',stroke});sync();redraw();
}
function end(event){if(!active||event.target!==adapter()?.canvas)return;intercept(event);if(!draft||draft.pointerId!==event.pointerId)return;addSample(event,true);finishDraft();}
// Keep touch drawing from swallowing the next tap on a tool. Leave normal
// map gestures, placement taps and interactions outside the canvas alone.
workspace.addEventListener('touchstart',event=>{
 if(active && event.target===adapter()?.canvas && event.touches.length===1 && event.cancelable)event.preventDefault();
},{capture:true,passive:false});
workspace.addEventListener('pointerdown',begin,true);
workspace.addEventListener('pointermove',move,true);
workspace.addEventListener('pointerup',end,true);
workspace.addEventListener('pointercancel',event=>{if(draft?.pointerId===event.pointerId){intercept(event);cancelDraft();}},true);
workspace.addEventListener('lostpointercapture',event=>{if(draft?.pointerId===event.pointerId)cancelDraft();},true);
workspace.addEventListener('wheel',event=>{if(draft&&event.target===draft.canvas)intercept(event);},{capture:true,passive:false});
window.addEventListener('blur',cancelDraft);window.addEventListener('resize',cancelDraft);
document.addEventListener('fullscreenchange',cancelDraft);
document.addEventListener('keydown',event=>{
 if(!active||event.target.closest?.('input,textarea,select,[contenteditable=true],dialog'))return;
 if(event.key==='Escape'){event.preventDefault();setActive(false);button.focus();}
 else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();event.shiftKey?redo():undo();}
 else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='y'){event.preventDefault();redo();}
});
function draw(ctx,project,v,{exporting=false}={}){
 if(!exporting&&draft?.view===v&&draft.projection!==projectionStamp(draft.adapter,v))cancelDraft();
 if(!shown)return false;let items=strokes().filter(s=>inScope(s,map(),v));
 const current=!exporting&&draft&&inScope(draft,map(),v)?draft:null;
 if(current?.eraser){
  items=items.flatMap(s=>{const pieces=current.eraser.pieces(s.id,s.points);return pieces?pieces.map(points=>({...s,points})):[s];});
 }else if(current)items.push({...current,width:4});
 let painted=false;ctx.save();ctx.setLineDash([]);ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowBlur=0;ctx.globalAlpha=1;
 for(const s of items){
  if(s.points.length<2)continue;const points=s.points.map(project);if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))continue;
  painted=true;
  if(s.shape==='arrow'){drawSketchArrow(ctx,points[0],points[1],s.color,s.width);continue;}
  for(const [stroke,width] of [['#121628d9',s.width+3],[s.color,s.width]]){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();}
  const start=points[0];ctx.fillStyle=s.color;ctx.beginPath();ctx.arc(start.x,start.y,3.5,0,Math.PI*2);ctx.fill();
  drawFreehandTip(ctx,points,s.color,s.width);
 }
 if(current?.eraser)drawEraserCursor(ctx,current.eraser.point);
 ctx.restore();return painted;
}
button.onclick=()=>setActive(!active);$('map-sketch-done').onclick=()=>{setActive(false);button.focus();};
$('map-sketch-undo').onclick=undo;$('map-sketch-redo').onclick=redo;$('map-sketch-clear').onclick=clear;
$('map-sketch-visible').onchange=event=>{cancelDraft();shown=event.target.checked;sync();redraw();};
for(const event of ['atlasmapchange','atlassourcechange'])window.addEventListener(event,()=>{setActive(false);sync();});
for(const event of ['dukelanguagechange','dukelanguageready'])window.addEventListener(event,sync);
window.addEventListener('atlasready',()=>{sync();redraw();});
window.mapSketch={draw,setActive,normalizeSketches,activeFor:v=>active&&view()===v,
 onExternalChange(){sync();redraw();},
 onPersonalRestored(){cancelDraft();rememberSaved();status='';shown=true;sync();redraw();},
 getState:()=>({active,shown,map:map(),view:view(),shape,color,count:own().length,drawing:!!draft,undo:history().undo.length,redo:history().redo.length,status})};
sync();redraw();
