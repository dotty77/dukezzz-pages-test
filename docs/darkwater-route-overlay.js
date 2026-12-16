import {Vector3} from 'three';

// Segments show stop order only. Never bridge unrelated floors or imply an
// unconfirmed return trip between landings.
function connection(a,b) {
  if (a.id===b.id) return '';
  // Floors can contain several separate image sections. Show the planned
  // order across sections on the same floor, without implying a lift.
  if (a.floor===b.floor && a.pairId!==b.id) return 'leg';
  if (a.pairId!==b.id || b.pairId!==a.id || a.canDepart===false) return '';
  if (a.kind==='portal' || a.canDepart===true || b.canDepart===false) return 'transfer';
  return '';
}

const offsets = [[1,-1],[-1,-1],[1,1],[-1,1],[0,-1],[0,1],[1,0],[-1,0]];

// Keep the original pins clickable. A visit on the way back has its own badge
// and step index, even when it lands on exactly the same projected coordinate.
function position(stop,occupied,w,h) {
  const rx=stop.edge?22:14, ry=14;
  for (const gap of [4,21,39]) {
    for (const [dx,dy] of offsets) {
      const x=stop.x+dx*(rx+13+gap), y=stop.y+dy*(ry+13+gap);
      if (x<rx+2 || y<ry+2 || x>w-rx-2 || y>h-ry-2) continue;
      if (!occupied.some(p=>Math.abs(x-p.x)<rx+p.rx+3 && Math.abs(y-p.y)<ry+p.ry+3)) {
        return {x,y,rx,ry};
      }
    }
  }
}

function arrow(a,b) {
  const dx=b.x-a.x, dy=b.y-a.y, length=Math.hypot(dx,dy);
  if (length<38) return '';
  const ux=dx/length, uy=dy/length;
  // Returning along a segment gives two offset arrows instead of a cross.
  const distance=length/2+Math.min(length*.12,10);
  const x=a.x+ux*distance, y=a.y+uy*distance;
  const tip=(u,v)=>Math.round(x+u*ux-v*uy)+','+Math.round(y+u*uy+v*ux);
  return 'M'+tip(-4,5)+'L'+tip(3,0)+'L'+tip(-4,-5);
}

export function createRouteOverlay({stage,camera,pointById,visibleFloors,isMapPartVisible,select,choose,markers=[]}) {
  const ns='http://www.w3.org/2000/svg';
  const layer=document.createElement('div');
  layer.className='dw-route-overlay';
  layer.hidden=true;
  const lines=document.createElementNS(ns,'svg');
  lines.setAttribute('aria-hidden','true');
  lines.setAttribute('width','100%');
  lines.setAttribute('height','100%');
  layer.append(lines);
  const path=(name)=>{
    const node=document.createElementNS(ns,'path');
    node.setAttribute('class',name);
    lines.append(node);
    return d=>{ if(node.getAttribute('d')!==d) node.setAttribute('d',d); };
  };
  const paint={};
  for (const name of ['leader','leg','transfer','current','arrow','anchor']) {
    const halo=path(name+' halo'), ink=path(name);
    paint[name]=d=>{halo(d);ink(d);};
  }
  // Place the non-interactive strokes below the site's native markers.
  stage.querySelector('#tactical-canvas').after(layer);
  const badges=document.createElement('div');
  badges.className='dw-route-badges';
  stage.querySelector('#tactical-labels').after(badges);
  let stops=[], order=[], cursor=-1;
  const projected=new Vector3();

  function makeStop(id,i,ids) {
    const button=document.createElement('button');
    button.type='button';
    button.className='dw-route-stop';
    button.hidden=true;
    button.dataset.step=i;
    const edge=i===0?'start':i===ids.length-1?'end':'';
    if (edge) button.dataset.edge=edge;
    const stop={id,i,button,edge};
    button.onclick=()=>{ if (!button.hidden && stop.point) select(stop.point,true,i); };
    return stop;
  }
  function clear() {
    layer.hidden=true;
    for (const {button} of stops) button.hidden=true;
  }
  function set(ids,index=-1) {
    if (ids.length!==stops.length || ids.some((id,i)=>id!==stops[i].id)) {
      stops=ids.map(makeStop);
      badges.replaceChildren(...stops.map(s=>s.button));
    }
    cursor=index;
    for (const {button,i} of stops) {
      if (i===index) button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
    // In a dense group, reserve a space for the current stop first.
    const rank=s=>s.i===cursor ? -2 : s.edge ? -1 : Math.abs(s.i-cursor);
    order=stops.slice().sort((a,b)=>rank(a)-rank(b));
    update();
  }

  function update(onlyFloor) {
    if (!stops.length || !visibleFloors.size) {
      if (!layer.hidden) clear();
      return;
    }
    const w=stage.clientWidth,h=stage.clientHeight;
    const hidden=window.DUKEPointVisibility.hidden('darkwater');
    const lang=choose('zh','en');
    const occupied=[];
    for (const m of markers) {
      if (!m.node.hidden) occupied.push({x:m.x,y:m.y,rx:m.point.kind==='elevator'?19:13,ry:13});
    }
    const drawing={leader:'',leg:'',transfer:'',current:'',arrow:'',anchor:''};
    for (const stop of stops) {
      const p=pointById.get(stop.id);
      stop.visible=false;
      if (!p || (onlyFloor && p.floor!==onlyFloor) || !visibleFloors.has(p.floor) ||
          hidden.has(p.id) || !isMapPartVisible(p.floor,p.layer)) continue;
      const {x,y,z}=p.world;
      projected.set(-x,y*1.5+visibleFloors.get(p.floor),z).project(camera);
      if (Math.abs(projected.z)>1) continue;
      const {button,i,edge}=stop;
      if (stop.point!==p || stop.language!==lang) {
        stop.language=lang;
        const label=edge==='start'?choose('起','S'):edge==='end'?choose('终','E'):'';
        button.textContent=(label?label+' ':'')+(i+1);
        button.ariaLabel=button.title=choose('第 '+(i+1)+' 站','Stop '+(i+1))+' · '+p.floor+'F · '+choose(p.name,p.nameEn||p.name);
      }
      stop.point=p;
      stop.x=Math.round((1+projected.x)*w/2);
      stop.y=Math.round((1-projected.y)*h/2);
      stop.visible=true;
      stop.onScreen=stop.x>=0 && stop.y>=0 && stop.x<=w && stop.y<=h;
      if (stop.onScreen) {
        occupied.push({x:stop.x,y:stop.y,rx:9,ry:9});
        drawing.anchor+='M'+stop.x+','+stop.y+'h.1';
      }
      const prev=stops[i-1];
      if (!prev?.visible) continue;
      const type=connection(prev.point,p);
      if (!type) continue;
      const key=type==='leg' && i===cursor+1 ? 'current' : type;
      drawing[key]+='M'+prev.x+','+prev.y+'L'+stop.x+','+stop.y;
      drawing.arrow+=arrow(prev,stop);
    }
    for (const stop of order) {
      const badge=stop.visible && stop.onScreen && position(stop,occupied,w,h);
      if (stop.button.hidden!==!badge) stop.button.hidden=!badge;
      if (!badge) continue;
      occupied.push(badge);
      stop.button.style.transform='translate('+badge.x+'px,'+badge.y+'px) translate(-50%,-50%)';
      drawing.leader+='M'+stop.x+','+stop.y+'L'+badge.x+','+badge.y;
    }
    for (const name in drawing) paint[name](drawing[name]);
    if (layer.hidden) layer.hidden=false;
  }
  return {set,update,clear};
}
