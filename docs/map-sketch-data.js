// Old atlas drawings store image or planar coordinates. Tactical drawings keep model-space XYZ.
export const SKETCH_LIMITS=Object.freeze({maxSketches:200,maxPointsPerSketch:1500,maxTotalPoints:50000,minPoints:2,minWidth:2,maxWidth:8,maxWorldCoordinate:100000});
// Both atlas and tactical tabs edit the same collection in localStorage.
export function withSketchWrite(change){
  return navigator.locks?navigator.locks.request('bagel-atlas-local-v1:sketches',change):change();
}
const hasOwn=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const uuid=/^D-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const color=/^#[0-9a-f]{6}$/i;
const spaces={source:'source-image-normalized',native:'source-world-planar',tactical:'tactical-model-local'};
function fail(message){throw new TypeError(`Invalid map sketch: ${message}`);}
function field(value,key){if(!hasOwn(value,key))fail(`missing ${key}`);const descriptor=Object.getOwnPropertyDescriptor(value,key);if(!hasOwn(descriptor,'value'))fail(`${key} must be a data field`);return descriptor.value;}
function timestamp(value){
  // Keep timestamps unambiguous; accept UTC ISO seconds with optional milliseconds.
  if(typeof value!=='string')fail('createdAt must be an ISO UTC timestamp');
  const match=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if(!match)fail('createdAt must be an ISO UTC timestamp');
  const canonical=`${match[1]}.${(match[2]||'').padEnd(3,'0')}Z`,parsed=new Date(canonical);
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString()!==canonical)fail('createdAt is not a real date');
  return canonical;
}
function point(value,view){
  if(!record(value))fail('each point must be an object');
  if(view==='tactical'){
    const x=field(value,'x'),y=field(value,'y'),z=field(value,'z');
    if(![x,y,z].every(n=>Number.isFinite(n)&&Math.abs(n)<=SKETCH_LIMITS.maxWorldCoordinate))fail('invalid tactical map coordinates');
    return {x,y,z};
  }
  const key=view==='source'?'y':'z',x=field(value,'x'),second=field(value,key);
  if(typeof x!=='number'||typeof second!=='number'||!Number.isFinite(x)||!Number.isFinite(second))fail('point coordinates must be finite numbers');
  if(view==='source'&&(x<0||x>1||second<0||second>1))fail('source coordinates must be between 0 and 1');
  if(view==='native'&&(Math.abs(x)>SKETCH_LIMITS.maxWorldCoordinate||Math.abs(second)>SKETCH_LIMITS.maxWorldCoordinate))fail('native coordinates exceed the planar range');
  return view==='source'?{x,y:second}:{x,z:second};
}
function sketch(value){
  if(!record(value))fail('each sketch must be an object');
  const rawId=field(value,'id'),match=typeof rawId==='string'?uuid.exec(rawId):null;
  if(!match)fail('id must use D-UUID format');
  const map=field(value,'map'),view=field(value,'view');
  if(map!=='janus'&&map!=='suburbs'&&map!=='darkwater')fail('unknown map');
  if(!hasOwn(spaces,view)||(view==='tactical'&&map!=='darkwater'))fail('unknown view');
  const layer=map==='darkwater'?field(value,'layer'):null;
  if(map==='darkwater'&&(view==='native'||typeof layer!=='string'||!/^layer0(?:1-[1-4]|2-[1-3]|3-[12])$/.test(layer)))fail('unknown Darkwater layer');
  const coordinateSpace=field(value,'coordinateSpace');
  if(coordinateSpace!==spaces[view])fail('coordinateSpace does not match view');
  const rawColor=field(value,'color'),width=field(value,'width');
  if(typeof rawColor!=='string'||!color.test(rawColor))fail('color must be a six-digit hex value');
  if(typeof width!=='number'||!Number.isFinite(width)||width<SKETCH_LIMITS.minWidth||width>SKETCH_LIMITS.maxWidth)fail('width must be between 2 and 8');
  const rawPoints=field(value,'points');
  if(!Array.isArray(rawPoints)||rawPoints.length<SKETCH_LIMITS.minPoints||rawPoints.length>SKETCH_LIMITS.maxPointsPerSketch)fail('point count must be between 2 and 1500');
  const arrow=hasOwn(value,'shape');
  if(arrow && (field(value,'shape')!=='arrow'||rawPoints.length!==2))fail('an arrow requires exactly two endpoints');
  const points=[];for(const entry of rawPoints)points.push(point(entry,view));
  if(arrow && Object.keys(points[0]).every(axis=>points[0][axis]===points[1][axis]))fail('arrow endpoints must differ');
  return {id:`D-${match[1].toLowerCase()}`,map,view,...(map==='darkwater'?{layer}:{}),coordinateSpace,color:rawColor.toLowerCase(),width,...(arrow?{shape:'arrow'}:{}),points,createdAt:timestamp(field(value,'createdAt'))};
}

// A freehand head is a decoration, never a second stroke. Use the projected
// tail so turns follow camera rotation and the last tiny pointer jitter is ignored.
export function drawFreehandTip(ctx,points,color,width){
  if(points.length<2)return;
  const end=points.at(-1);
  let length=0,angle=0;
  for(let i=points.length-2;i>=0;i--){
    const dx=end.x-points[i].x,dy=end.y-points[i].y;
    const distance=Math.hypot(dx,dy);
    if(distance>length){length=distance;angle=Math.atan2(dy,dx);}
    if(length>=width*3)break;
  }
  if(!Number.isFinite(length)||length<width*.75)return;
  const head=Math.min(width*4,length*1.2),half=head*.52;
  ctx.save();
  ctx.translate(end.x,end.y);ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(width*.5,0);
  ctx.lineTo(-head*.88,-half);
  ctx.lineTo(-head*.66,0);
  ctx.lineTo(-head*.88,half);
  ctx.closePath();
  // Keep the chosen ink readable over both pale concrete and dark rooms.
  const rim=Math.min(width,head*.31);
  ctx.lineJoin='round';
  ctx.strokeStyle='#fff';ctx.lineWidth=rim*1.4;ctx.stroke();
  ctx.strokeStyle='#11121c';ctx.lineWidth=rim*.85;ctx.stroke();
  ctx.fillStyle=color;ctx.fill();ctx.restore();
}

// Project both endpoints before drawing so the tip stays legible at every zoom and rotation.
export function drawSketchArrow(ctx,start,end,color,width){
  const dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy);
  if(!Number.isFinite(length)||length<.5)return;
  const head=Math.min(width*3.5,length*.65),base=length-head;
  const shaftRadius=Math.min(width/2,head*.23),headRadius=head*.52;
  ctx.save();
  ctx.translate(start.x,start.y);ctx.rotate(Math.atan2(dy,dx));
  ctx.beginPath();ctx.moveTo(0,-shaftRadius);ctx.lineTo(base,-shaftRadius);
  ctx.lineTo(base,-headRadius);ctx.lineTo(length,0);ctx.lineTo(base,headRadius);
  ctx.lineTo(base,shaftRadius);ctx.lineTo(0,shaftRadius);ctx.closePath();
  ctx.lineJoin='round';ctx.lineWidth=Math.min(2.5,shaftRadius);ctx.strokeStyle='#121628';
  ctx.fillStyle=color;ctx.stroke();ctx.fill();ctx.restore();
}

export const ERASER_RADIUS=12;
// Intersect a projected stroke segment AB with the round brush swept from P to Q.
// The two end discs and the strip between them form a convex capsule.
function brushInterval(a,b,p,q,radius){
  const dx=b.x-a.x,dy=b.y-a.y,xx=dx*dx+dy*dy,ux=q.x-p.x,uy=q.y-p.y,len=Math.hypot(ux,uy);
  let first=1,last=0;
  const include=(lo,hi)=>{lo=Math.max(0,lo);hi=Math.min(1,hi);if(hi>lo){first=Math.min(first,lo);last=Math.max(last,hi);}};
  function cap(center){
    const x=a.x-center.x,y=a.y-center.y;
    if(xx<1e-12){if(x*x+y*y<=radius*radius)include(0,1);return;}
    const at=-(x*dx+y*dy)/xx,cross=x*dy-y*dx;
    const span=radius*radius/xx-(cross/xx)**2;
    if(span>0){const h=Math.sqrt(span);include(at-h,at+h);}
  }
  cap(p);
  if(len>1e-6){
    cap(q);
    const x=(a.x-p.x)/len,y=(a.y-p.y)/len;
    let lo=0,hi=1;
    function clip(start,delta,min,max){
      if(Math.abs(delta)<1e-9){if(start<min||start>max)hi=-1;return;}
      const t=(min-start)/delta,u=(max-start)/delta;
      lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
    }
    clip(x*ux+y*uy,(dx*ux+dy*uy)/len,0,len);
    clip(x*uy-y*ux,(dx*uy-dy*ux)/len,-radius,radius);
    include(lo,hi);
  }
  return last>first?[first,last]:null;
}
// Fractional indices refer to the original vertices. The same cut can therefore
// be applied to both saved coordinates and their on-screen representation.
function slicePoints(points,lo,hi){
  function at(t){
    const i=Math.floor(t),f=t-i;
    if(!f)return points[i];
    const a=points[i],b=points[i+1];
    const coords={x:a.x+f*(b.x-a.x)};
    for(const axis of ['y','z'])if(axis in a)coords[axis]=a[axis]+f*(b[axis]-a[axis]);
    return coords;
  }
  return [at(lo),...points.slice(Math.floor(lo)+1,Math.ceil(hi)),at(hi)];
}

export function createSketchEraser(entries,canEraseArrow){
  const shapes=entries.map(({stroke,screen})=>{
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(const p of screen){left=Math.min(left,p.x);right=Math.max(right,p.x);top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);}
    return {stroke,screen,left,right,top,bottom,runs:[[0,screen.length-1]]};
  });
  let previous=null;
  const updated=new Map();
  function move(p){
    const q=previous||p;previous=p;
    for(const s of shapes){
      const radius=ERASER_RADIUS+s.stroke.width/2;
      if(!s.runs.length||s.left>Math.max(p.x,q.x)+radius||s.right<Math.min(p.x,q.x)-radius||
         s.top>Math.max(p.y,q.y)+radius||s.bottom<Math.min(p.y,q.y)-radius)continue;
      const kept=[];let hit=false;
      for(const [lo,hi] of s.runs){
        let from=lo;
        for(let i=Math.floor(lo);i<hi;i++){
          const cut=brushInterval(s.screen[i],s.screen[i+1],p,q,radius);
          if(!cut)continue;
          const begin=Math.max(from,i+cut[0]),end=Math.min(hi,i+cut[1]);
          if(end<=begin+1e-8)continue;
          if(s.stroke.shape==='arrow' && canEraseArrow && !canEraseArrow(s.stroke.id,begin,end))continue;
          hit=true;
          if(s.stroke.shape==='arrow')break;
          if(begin>from+1e-8)kept.push([from,begin]);
          from=end;
        }
        if(from<hi-1e-8)kept.push([from,hi]);
      }
      if(hit){s.runs=s.stroke.shape==='arrow'?[]:kept;updated.set(s.stroke.id,s);}
    }
  }
  return {move,get point(){return previous;},
    pieces(id,points){
      const s=updated.get(id);
      return s?s.runs.map(([lo,hi])=>slicePoints(points,lo,hi)):null;
    },
    changes(){
      return [...updated.values()].map(s=>({before:s.stroke,after:s.runs.map(([lo,hi],i)=>({
        ...s.stroke,id:i?'D-'+crypto.randomUUID():s.stroke.id,points:slicePoints(s.stroke.points,lo,hi)
      }))}));
    }
  };
}
// Apply one gesture atomically against the latest storage snapshot. A different
// edit or deletion in a sibling tab must never be overwritten by an undo.
export function applySketchErase(current,changes,reverse=false){
  const next=[...current],same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  for(const change of changes){
    const remove=reverse?change.after:[change.before],add=reverse?[change.before]:change.after;
    if(remove.some(s=>!same(current.find(p=>p.id===s.id),s)))return null;
    if(add.some(s=>current.some(p=>p.id===s.id)&&!remove.some(p=>p.id===s.id)))return null;
    if(!reverse)change.index=current.findIndex(s=>s.id===change.before.id);
  }
  for(const change of [...changes].sort((a,b)=>a.index-b.index)){
    const remove=reverse?change.after:[change.before],add=reverse?[change.before]:change.after;
    const at=remove.length?next.findIndex(s=>s.id===remove[0].id):Math.min(change.index,next.length);
    for(const s of remove)next.splice(next.findIndex(p=>p.id===s.id),1);
    next.splice(at,0,...add);
  }
  return next;
}

export function drawEraserCursor(ctx,p){
  if(!p)return;
  ctx.save();ctx.setLineDash([]);ctx.beginPath();ctx.arc(p.x,p.y,ERASER_RADIUS,0,Math.PI*2);
  ctx.strokeStyle='#1b2031';ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=1.4;ctx.stroke();ctx.restore();
}

/**
 * Copy only permitted fields into a bounded collection.
 * Missing sketches in an old backup are valid. Strict imports reject the whole
 * collection on any invalid record; local recovery skips invalid/over-limit
 * records and keeps later records that fit, in their original order.
 */
export function normalizeSketches(input,{strict=false}={}){
  if(input===undefined)return [];
  if(!Array.isArray(input)){if(strict)fail('collection must be an array');return [];}
  if(strict&&input.length>SKETCH_LIMITS.maxSketches)fail('collection exceeds 200 sketches');
  const output=[],ids=new Set();let total=0;
  for(const entry of input){
    if(!strict&&output.length===SKETCH_LIMITS.maxSketches)break;
    try{
      const normalized=sketch(entry);
      if(ids.has(normalized.id))fail('duplicate id');
      if(total+normalized.points.length>SKETCH_LIMITS.maxTotalPoints)fail('collection exceeds 50000 total points');
      ids.add(normalized.id);total+=normalized.points.length;output.push(normalized);
    }catch(error){if(strict)throw error;}
  }
  return output;
}

/**
 * Iterative Ramer-Douglas-Peucker simplification in coordinate-space units.
 * Source tolerance is normalized image distance. Native uses planar world
 * distance, while tactical also measures changes in height.
 * Empty/single-point samples are supported; positive-length endpoints survive.
 */
export function simplifySketchPoints(points,tolerance,{view='source'}={}){
  if(!hasOwn(spaces,view))fail('unknown simplification view');
  if(!Array.isArray(points)||points.length>SKETCH_LIMITS.maxPointsPerSketch)fail('simplification requires at most 1500 points');
  if(typeof tolerance!=='number'||!Number.isFinite(tolerance)||tolerance<0)fail('tolerance must be a finite nonnegative number');
  const clean=[];for(const entry of points)clean.push(point(entry,view));
  if(clean.length<3||tolerance===0)return clean;
  const key=view==='native'?'z':'y',depth=p=>view==='tactical'?p.z:0,keep=new Uint8Array(clean.length),stack=[[0,clean.length-1]];
  keep[0]=1;keep[clean.length-1]=1;
  while(stack.length){
    const [first,last]=stack.pop(),a=clean[first],b=clean[last],dx=b.x-a.x,dy=b[key]-a[key],dz=depth(b)-depth(a),length=dx*dx+dy*dy+dz*dz;
    let farthest=-1,distance=tolerance;
    for(let i=first+1;i<last;i++){
      const p=clean[i],pz=depth(p)-depth(a);
      const fraction=length?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p[key]-a[key])*dy+pz*dz)/length)):0;
      const deviation=Math.hypot(p.x-a.x-fraction*dx,p[key]-a[key]-fraction*dy,pz-fraction*dz);
      if(deviation>distance){distance=deviation;farthest=i;}
    }
    if(farthest!==-1){keep[farthest]=1;stack.push([first,farthest],[farthest,last]);}
  }
  return clean.filter((_,index)=>keep[index]);
}
