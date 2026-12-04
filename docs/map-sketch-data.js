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
