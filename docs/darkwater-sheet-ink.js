import {normalizeSketches, simplifySketchPoints, createSketchEraser, applySketchErase, drawSketchArrow, drawFreehandTip,
        drawEraserCursor, withSketchWrite, SKETCH_LIMITS} from './map-sketch-data.js?v=20270101-maps-1';

const visibilityKey='duke.darkwater.sheet-personal.v1';
// A closed sheet misses storage events. Recheck both on mount and at export.
let unsavedHidden=false;
function readVisibility(){
  if(unsavedHidden)return false;
  try{return localStorage.getItem(visibilityKey)!=='off';}catch{return false;}
}
const store='bagel-atlas-local-v1', inkKey='duke.darkwater.drawing-color.v1';
const safeColor=c=>/^#[\da-f]{6}$/i.test(c)?c:'#ffb65e';
const node=(tag,parent,props={})=>{const n=Object.assign(document.createElement(tag),props);parent.append(n);return n;};
const btn=(parent,label,fn)=>node('button',parent,{type:'button',textContent:label,onclick:fn});
function read(){
  const d=JSON.parse(localStorage.getItem(store)||'{}');
  if(!d || typeof d!=='object'||Array.isArray(d)||(d.custom!=null&&!Array.isArray(d.custom)))throw Error('Invalid map records');
  return d;
}
// Keep native coordinates in storage. Cropping, zoom and layout are display-only.
function project(panel,p,tactical=false){
  const l=panel.layer;
  return {x:panel.ox+(tactical?l.width/2+(-p.x-l.centerX)*l.scale:p.x*l.width),
          y:panel.oy+(tactical?l.height/2-(p.z-l.centerZ)*l.scale:p.y*l.height)};
}
function inside(panel,p){
  const [x,y,w,h]=panel.crop;
  return p.x>=panel.ox+x && p.x<=panel.ox+x+w && p.y>=panel.oy+y && p.y<=panel.oy+y+h;
}
function normalized(panel,p){
  return {x:(p.x-panel.ox)/panel.layer.width,y:(p.y-panel.oy)/panel.layer.height};
}
function line(ctx,points,color,width,arrow){
  if(points.length<2)return;
  if(arrow){drawSketchArrow(ctx,points[0],points[1],color,width);return;}
  ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
  ctx.lineWidth=width+1.8;ctx.strokeStyle='#101827cb';ctx.stroke();
  ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  drawFreehandTip(ctx,points,color,width);
}
function clip(ctx,p){
  const [x,y,w,h]=p.crop;
  ctx.beginPath();ctx.rect(p.ox+x,p.oy+y,w,h);ctx.clip();
}
function exportMarker(ctx,pin,p){
  ctx.save();
  ctx.font='bold 34px "Microsoft YaHei",system-ui,sans-serif';
  const label=pin.label, color=safeColor(pin.color), max=Math.min(p.panel.w-24,462);
  const w=Math.min(ctx.measureText(label).width+28,max);
  const x=Math.max(p.panel.x+10,Math.min(p.x-w/2,p.panel.x+p.panel.w-10-w));
  const y=p.y-82>p.panel.y+90?p.y-82:p.y+24;
  ctx.fillStyle='#0d1c2e';ctx.strokeStyle=color;ctx.lineWidth=4;
  ctx.beginPath();ctx.roundRect(x,y,w,54,9);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.arc(p.x,p.y,13,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#112134';ctx.stroke();
  ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x+w/2,y+26,w-20);ctx.restore();
}

export function mountSheetInk({board,controls,save,sheets,width,height,en,onEdit}){
  const tr=(zh,english)=>en?english:zh, life=new AbortController(), {signal}=life;
  const buttons=new Map(),history=[];
  let mode='',gesture=null,renderFrame=0,paths=[],pins=[],editor=null,invalid=false;
  const layer=node('div',board,{className:'sheet-ink-layer'}), ink=node('canvas',layer,{className:'sheet-ink'});
  ink.setAttribute('aria-hidden','true');
  const labels=node('div',layer,{className:'sheet-pin-labels'});
  const toggle=btn(controls,tr('标注与绘图','Draw & mark'),()=>expand(bar.hidden));
  toggle.id='sheet-tools';save.before(toggle);
  const bar=node('div',controls,{id:'sheet-draw',hidden:true});
  toggle.setAttribute('aria-controls',bar.id);toggle.setAttribute('aria-expanded','false');
  const modes={
    pan:[tr('平移','Pan'),tr('拖动平移，点个人标记可编辑。','Drag to pan. Select a personal marker to edit.')],
    draw:[tr('手绘','Pen'),tr('在同一张分图内画线，松开自动保存。','Draw on one map. Release to save.')],
    arrow:[tr('箭头','Arrow'),tr('在同一张分图内拖出箭头。','Drag between two points on the same map.')],
    mark:[tr('标记','Marker'),tr('点击分图放置带名称的个人标记。','Tap a map to add a named marker.')],
    erase:[tr('橡皮','Eraser'),tr('擦除路线的局部，碰到箭头会擦除整支。','Erase part of a line or a whole arrow.')]
  };
  for(const [id,[title]] of Object.entries(modes)){
    const b=btn(bar,title,()=>setMode(id==='pan'||mode===id?'':id));
    b.dataset.mode=id;buttons.set(id,b);
  }
  const color=node('input',bar,{type:'color',value:safeColor(null),title:tr('画笔颜色','Ink color')});
  color.setAttribute('aria-label',color.title);
  try{color.value=safeColor(localStorage.getItem(inkKey));}catch{}
  color.onchange=()=>{try{localStorage.setItem(inkKey,color.value);}catch{}};
  const undo=btn(bar,tr('撤销','Undo'),undoLast);undo.id='sheet-undo';
  const check=node('label',bar), show=node('input',check,{type:'checkbox',checked:readVisibility(),id:'sheet-show-mine'});
  check.append(tr('显示并导出我的标注','Show & export my marks'));
  show.onchange=()=>{
    try{localStorage.setItem(visibilityKey,show.checked?'on':'off');unsavedHidden=false;}
    catch{unsavedHidden=!show.checked;}
    if(!show.checked)setMode('');
    sync();
  };
  const done=btn(bar,tr('完成','Done'),()=>expand(false));done.className='sheet-done';
  const hint=node('div',bar,{className:'sheet-draw-hint',role:'status'});
  const inactive=tr('请在同一张分图的地图范围内操作，跨层小窗仅供查看。','Stay within one map. The lift inset is read-only.');
  const saveFail=tr('保存失败，请检查浏览器存储或绘图上限。','Could not save. Check browser storage or drawing limits.');
  const conflict=tr('标注已在其他页面更改，请重新操作。','This item changed elsewhere. Try again.');
  const collapsed=toggle.textContent;
  const engine=board.closest('dialog');
  function help(){
    hint.textContent=invalid?saveFail:!show.checked?
      tr('个人标注已隐藏，下载的 PNG 也不会包含这些内容。','Your marks are hidden and excluded from PNG downloads.'):modes[mode||'pan'][1];
  }
  function expand(open){
    bar.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
    if(open){onEdit();setMode('');}else{setMode('');toggle.focus({preventScroll:true});}
  }
  function cancel(){
    const g=gesture;gesture=null;
    if(g&&ink.hasPointerCapture(g.id))ink.releasePointerCapture(g.id);
    queuePaint();
  }
  function setMode(value){
    cancel();mode=value;layer.dataset.tool=mode;
    labels.inert=Boolean(mode);
    for(const [id,b] of buttons)b.setAttribute('aria-pressed',String((mode||'pan')===id));
    for(const [id,b] of buttons)b.disabled=id!=='pan'&&!show.checked;
    help();
  }
  function sync(){
    if(signal.aborted)return;
    const byId=new Map(sheets().filter(s=>!s.inset).map(s=>[s.id,s]));
    paths=[];pins=[];invalid=false;labels.replaceChildren();
    try{
      const d=read();
      for(const stroke of normalizeSketches(d.sketches)){
        const panel=byId.get(stroke.layer);
        if(stroke.map!=='darkwater'||!panel)continue;
        const points=stroke.points.map(p=>project(panel,p,stroke.view==='tactical'));
        paths.push({panel,points,stroke});
      }
      for(const item of d.custom||[]){
        const panel=byId.get(item?.layer);
        if(!panel||item.map!=='darkwater'||typeof item.label!=='string'||!Number.isFinite(item.x)||!Number.isFinite(item.y))continue;
        const pos=project(panel,item);if(!inside(panel,pos))continue;
        const pin={...item,note:d.notes?.[item.id]??item.note??''};
        pins.push({pin,pos:{...pos,panel}});
        if(!show.checked)continue;
        const b=btn(labels,pin.label,()=>editPin(pin,pin));
        b.dataset.marker=pin.id;b.title=pin.label;b.style.left=100*pos.x/width+'%';b.style.top=100*pos.y/height+'%';
        b.style.setProperty('--pin',safeColor(pin.color));
        b.style.setProperty('--dx',pos.x<width*.16?'-8%':pos.x>width*.84?'-92%':'-50%');
      }
    }catch{invalid=true;}
    const count=pins.length+paths.length;
    toggle.textContent=collapsed+(count&&show.checked?' · '+count:'');
    save.title=show.checked&&count?tr('含可见的个人路线和标记名称，不含备注','Includes visible routes and marker names. Notes are private.'):'';
    undo.disabled=invalid||!show.checked||(!history.length&&!paths.length);
    help();queuePaint();
  }
  function draw(ctx,unit,output){
    if(!show.checked)return;
    for(const {panel,points,stroke} of paths){
      ctx.save();clip(ctx,panel);
      const runs=(!output&&gesture?.eraser?.pieces(stroke.id,points))||[points];
      for(const list of runs)line(ctx,list,stroke.color,stroke.width*unit,stroke.shape==='arrow');
      ctx.restore();
    }
    if(output){for(const {pin,pos} of pins)exportMarker(ctx,pin,pos);return;}
    if(gesture?.eraser){
      ctx.save();ctx.scale(unit,unit);drawEraserCursor(ctx,gesture.eraser.point);ctx.restore();
    }else if(gesture&&mode!=='mark')line(ctx,gesture.points,color.value,4*unit,mode==='arrow');
  }
  function paint(){
    renderFrame=0;
    const w=board.getBoundingClientRect().width;if(!w||signal.aborted)return;
    // Keep the moving overlay bounded even at 16x zoom.
    const px=Math.min(4096,Math.ceil(w*Math.min(2,devicePixelRatio||1))),py=Math.ceil(px*height/width);
    if(ink.width!==px||ink.height!==py){ink.width=px;ink.height=py;}
    const ctx=ink.getContext('2d');ctx.setTransform(px/width,0,0,py/height,0,0);
    ctx.clearRect(0,0,width,height);draw(ctx,width/w,false);
  }
  function queuePaint(){
    if(!renderFrame&&!signal.aborted)renderFrame=requestAnimationFrame(paint);
  }
  const resize=new ResizeObserver(queuePaint);resize.observe(board);

  // Each write is based on the latest snapshot. Never overwrite a drawing that
  // has been removed or changed since the gesture started.
  function change(edit,remember,after){
    withSketchWrite(()=>{
      try{
        const d=read();
        if(!edit(d)){hint.textContent=conflict;return;}
        localStorage.setItem(store,JSON.stringify(d));
        if(!signal.aborted){
          if(remember){history.push(remember);if(history.length>50)history.shift();}
          if(after)after();
          sync();
        }
        window.dispatchEvent(new CustomEvent('darkwatersheetwrite',{detail:{added:remember?.stroke?.id}}));
      }catch{hint.textContent=saveFail;}
    });
  }
  function strokes(edit,record,after){
    change(d=>{
      const result=edit(normalizeSketches(d.sketches,{strict:true}));
      if(!result)return false;
      d.sketches=normalizeSketches(result,{strict:true});return true;
    },record,after);
  }
  function undoLast(){
    cancel();
    const last=history.at(-1);
    const stroke=last?.stroke||paths.at(-1)?.stroke;
    if(!last&&!stroke)return;
    if(!last && !confirm(tr('撤销当前可见分图最近一笔已保存的绘图？','Remove the last saved stroke on the visible maps?')))return;
    const changes=last?.changes;
    const ids=new Set(sheets().map(s=>s.id));
    if((changes||[{before:stroke}]).some(c=>!ids.has(c.before.layer))){hint.textContent=tr('请先显示相关图层。','Show the edited maps first.');return;}
    strokes(list=>changes?applySketchErase(list,changes,true):applySketchErase(list,[{before:stroke,after:[]}]),
      null,()=>{if(last===history.at(-1))history.pop();});
  }
  function editPin(item,original=null){
    if(editor||signal.aborted)return;
    const dlg=node('dialog',engine,{className:'sheet-marker-form'});
    editor=dlg;
    const form=node('form',dlg);
    node('h3',form,{textContent:tr('个人标记','Personal marker')});
    function field(title,tag,props={}){
      const row=node('label',form);node('span',row,{textContent:title});return node(tag,row,props);
    }
    const name=field(tr('名称','Name'),'input',{name:'label',required:true,maxLength:80,value:item.label||''});
    const note=field(tr('备注 · 不导出','Note · not exported'),'textarea',{name:'note',maxLength:2000,value:item.note||''});
    const kind=field(tr('类型','Type'),'select',{name:'type'});
    const kinds=window.DUKEMapSymbols.personalKinds;
    for(const [k,labels] of Object.entries(kinds))kind.add(new Option(labels[+en],k));
    if(item.type&&!Object.hasOwn(kinds,item.type))kind.add(new Option(item.type,item.type));
    kind.value=item.type||'custom';
    const inkColor=field(tr('颜色','Color'),'input',{type:'color',value:safeColor(item.color||color.value)});
    const feedback=node('small',form,{role:'status'});
    const row=node('footer',form);
    function update(remove){
      if(remove&&!confirm(tr('删除这个个人标记？','Delete this personal marker?')))return;
      withSketchWrite(()=>{if(dlg.open)writeMarker(remove);});
    }
    function writeMarker(remove){
      try{
        const d=read(),all=d.custom??=[],found=all.find(v=>v.id===item.id);
        if(original?(!found||JSON.stringify({...found,note:d.notes?.[item.id]??found.note??''})!==JSON.stringify(original)):!!found){
          feedback.textContent=conflict;return;
        }
        if(remove){
          d.custom=all.filter(v=>v.id!==item.id);
          if(d.notes)delete d.notes[item.id];
          if(d.observations)delete d.observations[item.id];
          if(Array.isArray(d.routes?.darkwater))d.routes.darkwater=d.routes.darkwater.filter(id=>id!==item.id);
        }else{
          const next={...item,label:name.value.trim(),note:note.value.trim(),color:inkColor.value,type:kind.value};
          if(!next.label){name.focus();return;}
          if(!original||kind.value!==item.type)next.useTypeIcon=true;
          if(found)Object.assign(found,next);else all.push(next);
          (d.notes??={})[item.id]=next.note;
        }
        localStorage.setItem(store,JSON.stringify(d));dlg.close();sync();
        window.dispatchEvent(new Event('darkwatersheetwrite'));
      }catch{feedback.textContent=saveFail;}
    }
    if(original)btn(row,tr('删除','Delete'),()=>update(true)).className='sheet-delete';
    btn(row,tr('取消','Cancel'),()=>dlg.close());
    node('button',row,{type:'submit',textContent:tr('保存','Save')});
    form.onsubmit=e=>{e.preventDefault();update(false);};
    dlg.onclose=()=>{editor=null;dlg.remove();};
    dlg.showModal();name.focus();
  }
  function pointer(e){
    const r=board.getBoundingClientRect();
    return {x:(e.clientX-r.left)*width/r.width,y:(e.clientY-r.top)*height/r.height};
  }
  function sample(e){
    const g=gesture,p=pointer(e);
    if(!inside(g.panel,p)){g.outside=true;hint.textContent=inactive;return;}
    if(g.outside)return;
    if(g.eraser)g.eraser.move({x:p.x/g.unit,y:p.y/g.unit});
    else if(mode==='arrow')g.points[1]=p;
    else if(mode==='draw'){
      const last=g.points.at(-1);
      if(Math.hypot(p.x-last.x,p.y-last.y)<1.4*g.unit)return;
      if(g.points.length>=SKETCH_LIMITS.maxPointsPerSketch)g.points=g.points.filter((_,i)=>!(i%2));
      g.points.push(p);
    }
    queuePaint();
  }
  ink.onpointerdown=e=>{
    if(!mode||e.button!==0||!e.isPrimary||gesture||invalid)return;
    e.preventDefault();e.stopPropagation();help();
    const p=pointer(e),panel=sheets().find(s=>!s.inset&&inside(s,p));
    if(!panel){hint.textContent=inactive;return;}
    const unit=width/board.getBoundingClientRect().width;
    const g=gesture={id:e.pointerId,unit,panel,points:[p]};
    if(mode==='erase')g.eraser=createSketchEraser(paths.filter(path=>path.panel.id===panel.id).map(({stroke,points})=>({
      stroke,screen:points.map(pt=>({x:pt.x/unit,y:pt.y/unit}))
    })));
    ink.setPointerCapture(e.pointerId);sample(e);
  };
  ink.onpointermove=e=>{if(e.pointerId===gesture?.id)sample(e);};
  ink.onpointerup=e=>{
    const g=gesture;if(g?.id!==e.pointerId)return;
    sample(e);cancel();
    if(g.outside)return;
    const length=Math.hypot(g.points[0].x-pointer(e).x,g.points[0].y-pointer(e).y)/g.unit;
    if(mode==='mark'){
      if(length>7)return;
      // Let the pointer gesture finish before opening the editor.
      const item={id:'U-'+crypto.randomUUID(),map:'darkwater',layer:g.panel.id,personal:true,status:'unknown',
        type:'custom',floors:[],floorEvidence:'user',coordinateSpace:'source-image-normalized',...normalized(g.panel,g.points[0])};
      setTimeout(()=>{if(!signal.aborted&&mode==='mark')editPin(item);},0);
    }else if(g.eraser){
      const changes=g.eraser.changes();
      if(changes.length)strokes(list=>applySketchErase(list,changes),{changes});
    }else{
      if(g.points.length<2||(mode==='arrow'&&length<3))return;
      const pts=g.points.map(p=>normalized(g.panel,p));
      const points=mode==='arrow'?pts:simplifySketchPoints(pts,.45*g.unit/Math.max(g.panel.layer.width,g.panel.layer.height));
      if(points.length<2)return;
      const stroke={id:'D-'+crypto.randomUUID(),map:'darkwater',view:'source',layer:g.panel.id,
        coordinateSpace:'source-image-normalized',color:color.value,width:4,...(mode==='arrow'?{shape:'arrow'}:{}),
        points,createdAt:new Date().toISOString()};
      strokes(list=>[...list,stroke],{stroke});
    }
  };
  ink.onpointercancel=ink.onlostpointercapture=e=>{if(gesture?.id===e.pointerId)cancel();};
  ink.addEventListener('wheel',e=>{if(gesture){e.preventDefault();e.stopPropagation();}},{passive:false});
  window.addEventListener('blur',cancel,{signal});
  function refreshVisibility(){
    const visible=readVisibility();
    if(show.checked===visible)return;
    show.checked=visible;setMode('');sync();
  }
  window.addEventListener('pageshow',refreshVisibility,{signal});
  window.addEventListener('storage',e=>{
    if(e.key===visibilityKey||e.key===null)refreshVisibility();
    if(e.key===store||e.key===null){cancel();history.length=0;sync();}
  },{signal});
  window.addEventListener('atlaspersonalrestore',()=>{history.length=0;sync();},{signal});
  engine.addEventListener('cancel',e=>{
    if(e.target!==engine||bar.hidden||editor||document.getElementById('stitch-filters').open)return;
    e.stopImmediatePropagation();e.preventDefault();expand(false);
  },{capture:true,signal});
  setMode('');sync();
  return {
    sync,
    collapse:()=>{if(!bar.hidden)expand(false);},
    drawExport(ctx){
      // A delayed event must never make a hidden layer appear in the PNG.
      if(!show.checked)return;
      refreshVisibility();
      draw(ctx,2.8,true);
    },
    destroy(){
      life.abort();resize.disconnect();cancelAnimationFrame(renderFrame);cancel();
      if(editor){editor.close();editor.remove();}
      save.title='';bar.remove();layer.remove();toggle.remove();
    }
  };
}
