import * as THREE from 'three';
import {normalizeSketches, simplifySketchPoints, SKETCH_LIMITS} from './map-sketch-data.js?v=20261202-continuous-ink';

const store = 'bagel-atlas-local-v1';
const safeColor = value => /^#[\da-f]{6}$/i.test(value) ? value : '#ffb65e';
const kinds = {custom:['个人位置','Personal'], spawn:['出生点','Spawn'], exit:['撤离点','Exit'],
  electronic:['电子保险箱','Electronic safe'], mechanical:['机械保险箱','Mechanical safe'], gear:['武备箱','Gear crate'],
  medical:['医疗站','Medical station'], briefcase:['公文包','Briefcase'], trash:['垃圾桶','Trash can'],
  enemy:['敌人点位','Enemy'], keyroom:['门禁房','Keycard room'], portal:['传送门','Portal']};
const words = {
  title:['我的标记与手绘','My markers & drawings'], add:['添加标记','Add marker'], draw:['手绘路线','Draw a route'],
  empty:['暂无个人记录','No personal records yet'], strokes:['笔手绘','strokes'],
  undo:['撤销','Undo'], clear:['全部撤销','Undo all'], cancel:['取消','Cancel'], save:['保存','Save'], remove:['删除','Delete'],
  marker:['个人标记','Personal marker'], name:['名称','Name'], note:['备注','Note'], color:['颜色','Color'], type:['类型','Type'],
  move:['移动位置','Move marker'], tap:['点击地图放置标记','Tap the map to place the marker'], stroke:['按住拖动绘制，松开保存','Drag to draw, release to save'],
  failed:['无法保存个人记录','Could not save personal data'], loading:['无法读取楼层坐标，点按钮重试','Floor coordinates unavailable. Select the tool to retry.']
};
function element(tag, parent, attributes={}) {
  const node = document.createElement(tag);
  Object.assign(node,attributes);
  parent.append(node);
  return node;
}
function readStore() {
  const data = JSON.parse(localStorage.getItem(store) || '{}');
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid personal data');
  return data;
}
function sublayerPoint(slice,x,z) {
  return {x:.5+(-x-slice.centerX)*slice.scale/slice.width, y:.5-(z-slice.centerZ)*slice.scale/slice.height};
}
// Legacy drawings have X/Z and a sublayer. Sample the walkable face nearest that
// sublayer's centre, indexing triangles once so long drawings do not stall a floor change.
function floorHeightLookup(mesh) {
  mesh.updateWorldMatrix(true,false);
  const {position} = mesh.geometry.attributes, indices = mesh.geometry.index.array, cells = new Map();
  const vertices = Array.from({length:position.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
  const normal = new THREE.Vector3(), cell = value=>Math.floor(value/10);
  for(let i=0;i<indices.length;i+=3){
    const face=[vertices[indices[i]],vertices[indices[i+1]],vertices[indices[i+2]]];
    if(THREE.Triangle.getNormal(...face,normal).y<=.2)continue;
    const xs=face.map(p=>p.x), zs=face.map(p=>p.z);
    for(let x=cell(Math.min(...xs));x<=cell(Math.max(...xs));x++){
      for(let z=cell(Math.min(...zs));z<=cell(Math.max(...zs));z++){
        const key=x+','+z;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(face);
      }
    }
  }
  const ray = new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0)), at = new THREE.Vector3();
  return (x,z,low,high)=>{
    const mid=(low+high)/2;
    let nearest=mid, distance=Infinity;
    ray.origin.set(x,high+.35,z);
    for(const face of cells.get(cell(x)+','+cell(z))||[]){
      if(!ray.intersectTriangle(...face,false,at) || at.y<low-.35)continue;
      const d=Math.abs(mid-at.y);
      if(d<distance){nearest=at.y;distance=d;}
    }
    return nearest;
  };
}

export function createPersonalMapTools({stage,camera,getLanguage,getFloorMesh,getFloorOffset,selectFloor,canvas,invalidate}) {
  const host = document.getElementById('tactical-personal-tools');
  const panel = element('details',host,{className:'tactical-notes'});
  const strings = [];
  const t = key => words[key][getLanguage()==='en' ? 1 : 0];
  const label = (node,key) => {strings.push([node,key]);node.textContent=t(key);return node;};
  const button = (parent,key,fn) => {
    const node=label(element('button',parent,{type:'button'}),key);
    node.addEventListener('click',fn);return node;
  };
  label(element('summary',panel),'title');
  const shortcuts=document.querySelector('#tactical-actions .tactical-personal-shortcuts');
  const markerTool=button(shortcuts,'add',()=>toggleMode('marker'));
  const routeTool=button(shortcuts,'draw',()=>toggleMode('draw'));
  const undo=button(shortcuts,'undo',()=>removeStrokes(false));
  const clearButton=button(shortcuts,'clear',()=>removeStrokes(true));
  for(const [node,tool] of [[markerTool,'marker'],[routeTool,'draw'],[undo,'undo'],[clearButton,'clear']])node.dataset.tool=tool;
  const list=element('div',panel,{className:'tactical-note-list'});
  const message=element('div',stage,{className:'tactical-note-message',hidden:true});
  message.setAttribute('role','status');
  const status=element('span',message);
  button(message,'cancel',cancelMode);

  const overlay=element('canvas',stage,{className:'tactical-note-canvas'});
  overlay.setAttribute('aria-hidden','true');
  const context=overlay.getContext('2d');
  const pins=element('div',stage,{className:'tactical-note-pins'});
  const dialog=element('dialog',stage,{className:'tactical-note-dialog'});
  const form=element('form',dialog);
  label(element('h2',form),'marker');
  const field=(key,tag,props={})=>{
    const row=element('label',form);label(element('span',row),key);return element(tag,row,props);
  };
  const name=field('name','input',{maxLength:80,required:true}), note=field('note','textarea',{maxLength:2000});
  const type=field('type','select'), color=field('color','input',{type:'color'});
  for(const [key,labels] of Object.entries(kinds)) type.add(new Option(labels[0],key));
  const actions=element('div',form,{className:'tactical-note-actions'});
  const remove=button(actions,'remove',()=>{
    if (!editing) return;
    const {id}=editing;
    if(!commit(data=>{
      data.custom=(data.custom||[]).filter(p=>p.id!==id);
      if(data.notes) delete data.notes[id];
      if(data.observations) delete data.observations[id];
      if(data.routes?.darkwater) data.routes.darkwater=data.routes.darkwater.filter(p=>p!==id);
    })) return;
    dialog.close();refresh();
  });
  const move=button(actions,'move',()=>{const point=edited();dialog.close();void begin('marker',point);});
  button(actions,'cancel',()=>dialog.close());
  label(element('button',actions,{type:'submit'}),'save');
  let floor=null, slices=[], meta, load, editing=null, mode='', moving=null, draft=null, pointer=null, lastScreen=null;
  let markers=[], paths=[], pendingPin=null, painted=false, toolVersion=0;
  const positions=new Map(), heights=new Map();
  const ray=new THREE.Raycaster(), clip=new THREE.Vector2(), projected=new THREE.Vector3();
  function setMessage(key) {message.hidden=!key;status.textContent=key ? t(key) : '';}
  function syncToolButtons() {
    markerTool.setAttribute('aria-pressed',String(mode==='marker'));
    routeTool.setAttribute('aria-pressed',String(mode==='draw'));
  }
  function toggleMode(next) {
    if(mode===next)stop();
    else void begin(next);
  }
  function cancelMode() {
    const previous=mode==='draw' ? routeTool : markerTool;
    stop();previous.focus({preventScroll:true});
  }
  function stop() {
    toolVersion++;
    if(pointer!==null && overlay.hasPointerCapture(pointer)) overlay.releasePointerCapture(pointer);
    pointer=null;draft=null;lastScreen=null;moving=null;mode='';syncToolButtons();overlay.classList.remove('editing');setMessage();invalidate();
  }
  function commit(fn) {
    try {const data=readStore();fn(data);localStorage.setItem(store,JSON.stringify(data));return true;}
    catch {setMessage('failed');return false;}
  }
  function removeStrokes(all) {
    if(!Number.isInteger(floor)||!paths.length)return;
    const ids=new Set((all?paths:paths.slice(-1)).map(stroke=>stroke.id));
    if(all){
      const name=document.querySelector('#floor-switcher [aria-pressed="true"]').textContent;
      const prompt=getLanguage()==='en'
        ? `Remove all ${ids.size} drawing strokes on ${name}?`
        : `撤销「${name}」的全部 ${ids.size} 笔手绘？`;
      if(!window.confirm(prompt))return;
    }
    const layersOnFloor=new Set(slices.map(slice=>slice.id));
    if(commit(data=>{
      data.sketches=(data.sketches||[]).filter(s=>
        !(s.map==='darkwater'&&layersOnFloor.has(s.layer)&&ids.has(s.id)));
    })){stop();refresh();}
  }
  function edited() {return {...editing,label:name.value.trim(),note:note.value.trim(),color:color.value,type:type.value};}
  function open(point) {
    stop();editing=point;
    name.value=point.label||'';note.value=point.note||'';color.value=safeColor(point.color);
    type.querySelector('[data-legacy]')?.remove();
    if(point.type && !Object.hasOwn(kinds,point.type)){
      const original=new Option(point.type,point.type);
      original.dataset.legacy='';type.add(original);
    }
    type.value=point.type || 'custom';
    remove.hidden=move.hidden=!markers.some(p=>p.id===point.id);
    dialog.showModal();name.focus();
  }
  form.onsubmit=event=>{
    event.preventDefault();const point=edited();if(!point.label)return;
    if(!commit(data=>{
      data.custom||=[];data.notes||={};
      const index=data.custom.findIndex(p=>p.id===point.id);
      if(index<0)data.custom.push(point);else data.custom[index]=point;
      data.notes[point.id]=point.note;
    }))return;
    dialog.close();refresh();
  };
  async function layers() {
    if(!load)load=fetch('research/darkwater-minimap-3.4.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json();})
      .then(data=>meta=data.layers).catch(e=>{load=null;throw e;});
    return load;
  }
  async function begin(next,point=null) {
    if(!Number.isInteger(floor))return;
    stop();mode=next;moving=point;syncToolButtons();
    const version=toolVersion;
    try {await layers();} catch {
      if(version===toolVersion){stop();setMessage('loading');}
      return;
    }
    if(version!==toolVersion)return;
    slices=meta.filter(s=>s.group===floor);
    overlay.classList.add('editing');
    setMessage(mode==='marker' ? 'tap' : 'stroke');
  }
  function mapPosition(point,slice) {
    const key=slice.id+'/'+point.x+'/'+point.y;
    if(positions.has(key))return positions.get(key);
    const x=-(slice.centerX+(point.x-.5)*slice.width/slice.scale);
    const z=slice.centerZ-(point.y-.5)*slice.height/slice.scale;
    const offset=getFloorOffset(slice.group);
    const low=slice.minY*1.5+offset, high=slice.maxY*1.5+offset;
    if(!heights.has(slice.group)) {
      const mesh=getFloorMesh(slice.group);
      if(mesh)heights.set(slice.group,floorHeightLookup(mesh));
    }
    const heightAt=heights.get(slice.group);
    const y=heightAt ? heightAt(x,z,low,high) : (low+high)/2;
    const result=new THREE.Vector3(x,y+.12,z);positions.set(key,result);return result;
  }
  function refresh() {
    markers=[];paths=[];list.replaceChildren();pins.replaceChildren();undo.disabled=clearButton.disabled=true;
    if(!floor||!slices.length){invalidate();return;}
    const records=new Map(slices.map(s=>[s.id,s]));
    try {
      const data=readStore();
      markers=(data.custom||[]).filter(p=>p.map==='darkwater' && records.has(p.layer) && Number.isFinite(p.x) && Number.isFinite(p.y))
        .map(p=>({...p,note:data.notes?.[p.id]??p.note}));
      paths=normalizeSketches(data.sketches).filter(s=>s.map==='darkwater' && records.has(s.layer)).map(s=>{
        const slice=records.get(s.layer),offset=getFloorOffset(slice.group);
        const points=s.view==='tactical' ? s.points.map(p=>new THREE.Vector3(p.x,p.y+offset,p.z)) : s.points.map(p=>mapPosition(p,slice));
        return {id:s.id,floor:slice.group,color:s.color,width:s.width,points};
      });
    } catch {setMessage('failed');}
    for(const point of markers){
      const slice=records.get(point.layer);
      const select=()=>{
        if(floor===slice.group) {open(point);return;}
        pendingPin={id:point.id,floor:slice.group};
        selectFloor(slice.group);
      };
      const markerButton=element('button',pins,{type:'button',textContent:point.label,className:'personal-map-pin'});
      markerButton.style.setProperty('--pin-color',safeColor(point.color));
      markerButton.onclick=select;markerButton._position=mapPosition(point,slice);
      const title=floor==='all' ? slice.group+'F · '+point.label : point.label;
      element('button',list,{type:'button',textContent:title,onclick:select});
    }
    if(floor==='all'){
      for(const group of new Set(paths.map(p=>p.floor))){
        const count=paths.filter(p=>p.floor===group).length;
        const unit=getLanguage()==='en' && count===1 ? 'stroke' : t('strokes');
        element('button',list,{type:'button',textContent:group+'F · '+count+' '+unit,onclick:()=>selectFloor(group)});
      }
    }
    if(floor!=='all' && paths.length) {
      const unit=getLanguage()==='en' && paths.length===1 ? 'stroke' : t('strokes');
      element('small',list,{textContent:paths.length+' '+unit});
    }
    if(!markers.length && !paths.length)element('small',list,{textContent:t('empty')});
    undo.disabled=clearButton.disabled=!paths.length;invalidate();
  }
  function update() {
    if(!painted && !pins.childElementCount && !paths.length && !draft)return;
    if(overlay.width!==canvas.clientWidth)overlay.width=canvas.clientWidth;
    if(overlay.height!==canvas.clientHeight)overlay.height=canvas.clientHeight;
    const {width,height}=overlay;
    if(painted)context.clearRect(0,0,width,height);
    painted=Boolean(paths.length||draft);
    const project=point=>{projected.copy(point).project(camera);return [(1+projected.x)*width/2,(1-projected.y)*height/2];};
    for(const pin of pins.children){
      const [x,y]=project(pin._position);
      pin.hidden=projected.z< -1||projected.z>1||x<0||y<0||x>width||y>height;
      pin.style.left=x+'px';pin.style.top=y+'px';
    }
    for(const path of draft ? [...paths,draft] : paths){
      context.beginPath();context.lineWidth=path.width;context.strokeStyle=path.color;context.lineJoin=context.lineCap='round';
      path.points.forEach((p,i)=>{const [x,y]=project(p);if(i)context.lineTo(x,y);else context.moveTo(x,y);});
      context.stroke();
    }
  }
  function surfacePoint(event) {
    const rect=overlay.getBoundingClientRect(),mesh=getFloorMesh(floor);if(!mesh)return;
    clip.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(clip,camera);
    return ray.intersectObject(mesh,false).find(h=>h.face?.normal.y>.2)?.point;
  }
  function sourceLocation(point) {
    if(!point)return;
    const y=(point.y-getFloorOffset(floor))/1.5;
    for(const slice of slices){
      if(y<slice.minY-.35||y>slice.maxY+.35)continue;
      const coord=sublayerPoint(slice,point.x,point.z);
      if(coord.x>=0 && coord.x<=1 && coord.y>=0 && coord.y<=1)return {slice,coord,point};
    }
  }
  function sample(event) {
    if(lastScreen && Math.hypot(event.clientX-lastScreen.x,event.clientY-lastScreen.y)<2)return true;
    if(!slices.length)return false;
    let point=surfacePoint(event);
    if(!point){
      // Continue across holes and beyond the model on a horizontal plane at the last sample.
      const start=slices[0],y=draft?.points.at(-1)?.y ?? ((start.minY+start.maxY)*.75+getFloorOffset(floor));
      point=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-y),new THREE.Vector3());
      if(!point)return false;
    }
    if(!draft)draft={points:[],layer:(sourceLocation(point)?.slice||slices[0]).id,color:'#ffb65e',width:4};
    if(draft.points.length===SKETCH_LIMITS.maxPointsPerSketch){
      // Retain the gesture and its endpoints when a long drag fills the sampling buffer.
      const plain=draft.points.map(({x,y,z})=>({x,y,z}));
      let tolerance=.05,reduced=plain;
      while(reduced.length>plain.length*.8){
        reduced=simplifySketchPoints(plain,tolerance,{view:'tactical'});
        tolerance*=2;
      }
      draft.points=reduced.map(({x,y,z})=>new THREE.Vector3(x,y,z));
    }
    lastScreen={x:event.clientX,y:event.clientY};
    draft.points.push(point);invalidate();return true;
  }
  overlay.onpointerdown=event=>{
    if(!mode||!event.isPrimary||event.button!==0)return;
    if(mode==='marker'){
      const at=sourceLocation(surfacePoint(event));if(!at)return;
      open({...moving,id:moving?.id||'U-'+crypto.randomUUID(),map:'darkwater',personal:true,status:'unknown',type:moving?.type||'custom',
        floors:moving?.floors||[],floorEvidence:'user',coordinateSpace:'source-image-normalized',layer:at.slice.id,...at.coord});
    } else if(sample(event)){pointer=event.pointerId;overlay.setPointerCapture(pointer);}
  };
  function endStroke() {
    const line=draft;stop();
    if(!line||line.points.length<2)return;
    const offset=getFloorOffset(floor);
    const points=simplifySketchPoints(line.points.map(p=>({x:p.x,y:p.y-offset,z:p.z})),.05,{view:'tactical'});
    if(points.length<2)return;
    const stroke={id:'D-'+crypto.randomUUID(),map:'darkwater',view:'tactical',layer:line.layer,coordinateSpace:'tactical-model-local',
      color:line.color,width:line.width,points,createdAt:new Date().toISOString()};
    if(commit(data=>{const all=[...(data.sketches||[]),stroke];normalizeSketches(all,{strict:true});data.sketches=all;}))refresh();
  }
  overlay.onpointermove=event=>{if(pointer===event.pointerId)sample(event);};
  overlay.onpointerup=event=>{if(pointer===event.pointerId){sample(event);endStroke();}};
  overlay.onpointercancel=()=>stop();
  window.addEventListener('keydown',event=>{if(mode && event.key==='Escape')cancelMode();});
  window.addEventListener('storage',event=>{if(event.key===store||event.key===null)refresh();});
  window.addEventListener('atlaspersonalrestore',refresh);
  function clear() {
    floor=null;slices=[];positions.clear();heights.clear();stop();if(dialog.open)dialog.close();shortcuts.hidden=panel.hidden=true;refresh();
  }
  function setFloor(value) {
    clear();
    floor=value;
    if(pendingPin && pendingPin.floor!==floor)pendingPin=null;
    shortcuts.hidden=!Number.isInteger(floor);panel.hidden=false;
    layers().then(data=>{
      if(floor!==value)return;
      slices=floor==='all' ? data : data.filter(s=>s.group===floor);
      refresh();
      if(pendingPin){
        const point=markers.find(p=>p.id===pendingPin.id);pendingPin=null;
        if(point)open(point);
      }
    }).catch(()=>{if(floor===value)setMessage('loading');});
  }
  function setLanguage() {
    for(const [node,key] of strings)node.textContent=t(key);
    undo.title=getLanguage()==='en'?'Undo the last stroke on this floor':'撤销本层最近一笔';
    clearButton.title=getLanguage()==='en'?'Remove every drawing on this floor':'撤销当前楼层的全部手绘';
    for(const option of type.options)if(Object.hasOwn(kinds,option.value))option.textContent=kinds[option.value][getLanguage()==='en'?1:0];
    refresh();
    if(mode)setMessage(mode==='marker'?'tap':'stroke');
  }
  clear();setLanguage();
  return {clear,setFloor,update,setLanguage};
}
