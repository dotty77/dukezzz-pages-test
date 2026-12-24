import {nearPoint} from './map-3d-navigation.js?v=20261223-continuity-1';

// The two open maps each have a single world. IDs below identify directed
// config links, never an inferred reverse edge or a colour match.
const sources={
  janus:'./research/lumina-elevator-links.json?v=20260919-along-1',
  suburbs:'./research/suburbs-transit-links.json?v=20260919-transit-1'
};
const portals={
  'suburbs-portal-171200272-202':['S-P01','S-P08'],
  'suburbs-portal-171200271-201':['S-P07','S-P02'],
  'suburbs-portal-171200142-201':['S-P04','S-P06'],
  'suburbs-portal-171200383-201':['S-P05','S-P03']
};
const floors={201:['下层','Lower'],202:['一层','1F'],203:['二层','2F'],204:['顶层','Roof']};
const xyz=({x,y,z})=>[-x,y,z];
const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);

function directedLink(map,link){
  if(!valid(link?.start)||!valid(link.end))return;
  if(map==='suburbs'){
    const gate=portals[link.id];
    if(!gate||link.type!=='hollow_portal')return;
    return {...link,kind:'portal',from:gate[0],to:gate[1]};
  }
  if(link.direction!=='source-start-to-end-only')return;
  const lift=/^lumina-elevator-(20[1-4])-(20[1-4])$/.exec(link.id);
  if(lift&&link.mechanism==='lumina_elevator'){
    const [,from,to]=lift, [zh,en]=floors[from];
    return {...link,kind:'elevator',from:'J-L'+from,to:'J-L'+to,
      label:'光映中心电梯 · '+zh,labelEn:'Lumina elevator · '+en};
  }
  if(/^lumina-door-20[12]$/.test(link.id)&&link.mechanism==='interact_door'){
    const out=link.id.endsWith('1');
    return {...link,kind:'door',from:out?'J-D201':'J-D202',to:out?'J-D202':'J-D201',
      label:out?'光映中心二层门 · 出楼':'光映中心二层门 · 进楼',
      labelEn:out?'Lumina 2F door · Exit':'Lumina 2F door · Enter'};
  }
}

export async function loadOutdoor(map,readJson){
  let configured=[],unavailable=false;
  try{
    const data=await readJson(sources[map],AbortSignal.timeout(6000));
    if(data.map!==map||data.coordinateSpace!=='source-world'||!Array.isArray(data.links)||
        (map==='suburbs'&&data.directionPolicy!=='source-start-to-end-only'))throw Error('Invalid transfer records');
    configured=data.links.map(link=>directedLink(map,link)).filter(Boolean);
  }catch{
    // The optional route file must not prevent exploration of the base scene.
    unavailable=true;
  }
  const links=[...configured,...extraLinks[map]];
  return {configure:(data,points)=>configureStops(map,links,unavailable,data,points)};
}

function configureStops(map,links,unavailable,data,points){
  const regions={'S-L18':'highway','S-L25':'warehouse','S-L95':'warehouse','S-L143':'beach','J-L61':'street'};
  const sides={'S-L18U':'town','S-L95L':'beach'};
  const index=new Map(points.map(p=>[p.id,p]));
  const stops=new Map();
  const addType=(id,label,labelEn,color)=>{
    if(!data.types.some(t=>t.id===id))data.types.push({id,label,labelEn,color});
  };
  // Keep the preference available even when the optional file fails.
  if(map==='janus')addType('door','通行门','Passage doors','#eeaa7c');
  for(const link of links){
    const {kind,from,to,label,labelEn,start}=link;
    let point=index.get(from);
    if(kind==='portal'){
      const end=index.get(to);
      if(point?.sourceRecord?.portalDirection!=='outgoing'||end?.sourceRecord?.portalDirection!=='incoming'||
         point.region!==link.fromRegion||end.region!==link.toRegion)continue;
      // Keep the reference icon and its ID. Use the more precise world
      // configuration for F and display the actual offset on arrival.
      point.transit=true;
      point.travelLabel=label;point.travelLabelEn=labelEn;
    }else if(!point){
      const door=kind==='door',platform=kind==='platform';
      if(!door)addType('elevator','电梯与升降台','Elevators and lifts','#67e8fe');
      const level=/^J-L20[23]$/.test(from)?[Number(from.at(-1))-1]:door?[2]:[];
      point={id:from,map,transit:true,name:label,nameEn:labelEn,layer:'transit',status:'conditional',
        region:sides[from]||regions[from.slice(0,-1)]||(map==='janus'?'lumina':null),
        type:door?'door':'elevator',elevatorSubtype:!door&&!platform?'local':undefined,
        floors:level,position:xyz(start),positionStatus:'original-world',heightStatus:'original-world',
        note:platform?'按同一升降台的上下召梯开关模拟通行。实际开放情况以本局为准。':'靠近后按 F 或点提示模拟通行。实际开放情况以本局为准。',
        noteEn:platform?'Simulated travel between call switches on the same lift. In-game access varies.':'Press F nearby or tap the prompt to simulate travel. In-game access varies.'};
      points.push(point);index.set(from,point);
    }
    if(!stops.has(from))stops.set(from,{point,start:xyz(start),links:[]});
    stops.get(from).links.push(link);
  }
  data.layers.push({id:'transit',label:'漫游通行点',labelEn:'Roam stops'});
  const areaIds=new Set(['highway','town','warehouse','beach','street','construction','lumina']);
  const areas=new Map(data.regions.filter(r=>areaIds.has(r.id)).map(r=>[r.id,r]));
  const landmarks=points.filter(p=>p.position&&areas.has(p.region));
  return {bind:(nav,cs)=>bindStops(nav,cs,{stops,index,areas,landmarks,unavailable})};
}

function bindStops(nav,cs,{stops,index,areas,landmarks,unavailable}){
  const entries=new Map(),arrivals=new Map();
  for(const [key,stop] of stops){
    const source=outdoorLanding(nav,cs,stop.start,true);
    if(!source)continue;
    const exits=[];
    for(const link of stop.links){
      const target=index.get(link.to);
      if(!target)continue;
      const end=xyz(link.end),key=link.to+'@'+end.join(',');
      if(!arrivals.has(key)){
        const landing=outdoorLanding(nav,cs,end,true);
        arrivals.set(key,landing&&standClear(nav,landing,target));
      }
      const landing=arrivals.get(key);
      if(landing)exits.push({point:target,kind:link.kind,landing});
    }
    if(!exits.length)continue;
    const triggers=[source];
    // The reference icon may be several metres from the precise gate.
    // Only accept a second trigger on the same, directly walkable floor.
    if(stop.point.type==='portal'){
      const marker=outdoorLanding(nav,cs,stop.point.position,true);
      const [x,y,z]=source.position;
      if(marker?.component===source.component){
        const [mx,my,mz]=marker.position;
        if(Math.abs(y-my)<.4&&Math.hypot(mx-x,mz-z)>2.5&&
            !nav.move(nav.findGround(source.position),{x:mx-x,z:mz-z},{slide:false}).blocked)triggers.push(marker);
      }
    }
    entries.set(key,{point:stop.point,triggers,arrival:standClear(nav,source,stop.point),exits});
  }
  // A nearby region name is an estimate, not a room boundary. Avoid
  // assigning an unrelated area out in the gaps between districts.
  let previous=null,area=null;
  function nearbyArea(x,y,z){
    if(previous&&Math.hypot(previous.x-x,previous.y-y,previous.z-z)<2)return area;
    previous={x,y,z};area=null;
    let best=65**2;
    for(const p of landmarks){
      const [px,py,pz]=p.position,d=(px-x)**2+(py-y)**2+(pz-z)**2;
      if(d<best){best=d;area=areas.get(p.region);}
    }
    return area;
  }
  return {unavailable,nearbyArea,
    landing:point=>entries.get(point.id)?.arrival||outdoorLanding(nav,cs,point.position),
    nearby(x,y,z,hide){
      // The two sides of the Lumina door are less than a metre apart.
      // Check connectivity at the player's feet, including during flight.
      for(const stop of entries.values())for(const {position:[sx,sy,sz],component} of stop.triggers){
        if(Math.abs(y-sy)>2.3||Math.hypot(x-sx,z-sz)>2.5||hide(stop.point))continue;
        const feet=nav.findGround({x,y,z},{maxDrop:2.3,maxRise:.35});
        if(feet?.component!==component||stop.exits.every(end=>hide(end.point)))continue;
        const route=nav.move(feet,{x:sx-x,z:sz-z},{slide:false});
        if(!route.blocked&&Math.abs(route.location.position.y-sy)<.4)return stop;
      }
      return null;
    }
  };
}

// Look out of the cabin or away from the door after a transfer. Score
// neighboring rays together so a narrow gap is not preferred to an exit.
function exitHeading(nav,ground){
  const n=16;
  const rays=Array.from({length:n},(_,i)=>{
    const a=i*2*Math.PI/n;
    return nav.move(ground,{x:-6.5*Math.sin(a),z:-6.5*Math.cos(a)},{slide:false}).movedDistance;
  });
  let best=0,score=-1;
  for(let i=0;i<n;i++){
    const value=3*rays[i]+rays[(i+n-1)%n]+rays[(i+1)%n];
    if(value>score){best=i;score=value;}
  }
  return best*2*Math.PI/n;
}

// Call switches can sit flush against the rear wall. Keep the switch as
// the F trigger, and step onto clear floor within reach for the camera.
function standClear(nav,landing,point){
  if(point.type!=='elevator'&&point.type!=='door')return landing;
  const ground=nav.findGround(landing.position);
  const dx=Math.sin(landing.heading),dz=Math.cos(landing.heading);
  const rear=nav.move(ground,{x:dx*3,z:dz*3},{slide:false}).movedDistance;
  const shift=Math.min(2.1,3-rear);
  if(shift<.4)return landing;
  const path=nav.move(ground,{x:-dx*shift,z:-dz*shift},{slide:false});
  const {x,y,z}=path.location.position;
  if(path.blocked||Math.abs(y-landing.position[1])>.4||Math.hypot(x-point.position[0],z-point.position[2])>8)return landing;
  return {...landing,position:[x,y,z]};
}

// Preserve the wider, same-floor search for markers on the edge of a building.
// No default spawn. Configured transit must remain on its original floor.
export function outdoorLanding(nav,cs,position,strict=false){
  if(!position?.every(Number.isFinite))return null;
  const [x,y,z]=position;
  if(y<cs.minY||y>cs.maxY)return null;
  const close=nearPoint(nav,x,y,z);
  const direct=close&&(!strict||Math.abs(close.y-y)<=.55);
  const target=direct?close:nav.getSpawn(position,{maxDistance:8,maxVerticalDistance:.55,allowFallback:false})?.position;
  if(!target||target.y<cs.minY||target.y>cs.maxY)return null;
  const ground=nav.findGround(target,{maxRise:.3,maxDrop:1.8});
  if(!ground)return null;
  return {position:[target.x,target.y,target.z],component:ground.component,
    heading:strict?exitHeading(nav,ground):direct?undefined:Math.atan2(target.x-x,target.z-z)};
}

// Unity world coordinates from zenkov-groups/TextAsset/Group_<id>.json. See check-extra-links.mjs.
// Elevators use named destinations. Platforms simulate travel between same-lift call switches.
// Availability is conditional. These links describe the preview, not actual in-game unlocks.
const extraLinks={
  janus:[
    {"id":"171300061-201-202","from":"J-L61L","to":"J-L61U","start":{"x":-224.47266,"y":-13.781324,"z":-70.20302},"end":{"x":-224.23,"y":8.615498,"z":-69.811325},"label":"六昏街电梯 · 下层","labelEn":"Six Dusk Street elevator · Lower","kind":"elevator"},
    {"id":"171300061-202-201","from":"J-L61U","to":"J-L61L","start":{"x":-224.23,"y":8.615498,"z":-69.811325},"end":{"x":-224.47266,"y":-13.781324,"z":-70.20302},"label":"六昏街电梯 · 上层","labelEn":"Six Dusk Street elevator · Upper","kind":"elevator"},
    {"id":"171300063-201-202","from":"J-L63L","to":"J-L63U","start":{"x":147.70047,"y":64.21,"z":349.07858},"end":{"x":147.60945,"y":71.257454,"z":349.92236},"label":"光映中心南楼电梯 · 下层","labelEn":"Lumina south elevator · Lower","kind":"elevator"},
    {"id":"171300063-202-201","from":"J-L63U","to":"J-L63L","start":{"x":147.60945,"y":71.257454,"z":349.40237},"end":{"x":147.60945,"y":64.00746,"z":349.07858},"label":"光映中心南楼电梯 · 上层","labelEn":"Lumina south elevator · Upper","kind":"elevator"},
    {"id":"171300064-201-202","from":"J-L64L","to":"J-L64U","start":{"x":190.67139,"y":35.17246,"z":260.14648},"end":{"x":191.22917,"y":64.076454,"z":262.60876},"label":"光映中心西北电梯 · 下层","labelEn":"Lumina northwest elevator · Lower","kind":"elevator"},
    {"id":"171300064-202-201","from":"J-L64U","to":"J-L64L","start":{"x":191.22917,"y":64.076454,"z":262.66086},"end":{"x":190.67139,"y":35.17246,"z":260.0103},"label":"光映中心西北电梯 · 上层","labelEn":"Lumina northwest elevator · Upper","kind":"elevator"},
  ],
  suburbs:[
    {"id":"171200018-203-204","from":"S-L18L","to":"S-L18U","start":{"x":-1.8838222,"y":52.65902,"z":-29.736622},"end":{"x":-2.501033,"y":66.063286,"z":-42.70491},"label":"公路升降台 · 下层","labelEn":"Highway platform · Lower","kind":"platform"},
    {"id":"171200018-204-203","from":"S-L18U","to":"S-L18L","start":{"x":-2.501033,"y":66.063286,"z":-42.70491},"end":{"x":-1.8838222,"y":52.65902,"z":-29.736622},"label":"公路升降台 · 上层","labelEn":"Highway platform · Upper","kind":"platform"},
    {"id":"171200025-201-202","from":"S-L25U","to":"S-L25L","start":{"x":-197.77783,"y":66.27684,"z":-7.314577},"end":{"x":-197.62038,"y":50.464687,"z":-6.734385},"label":"仓库电梯 · 上层","labelEn":"Warehouse elevator · Upper","kind":"elevator"},
    {"id":"171200025-202-201","from":"S-L25L","to":"S-L25U","start":{"x":-197.62038,"y":50.464687,"z":-6.734385},"end":{"x":-197.77783,"y":66.27684,"z":-7.314577},"label":"仓库电梯 · 下层","labelEn":"Warehouse elevator · Lower","kind":"elevator"},
    {"id":"171200095-203-204","from":"S-L95L","to":"S-L95U","start":{"x":-93.634056,"y":20.140957,"z":95.33828},"end":{"x":-93.940865,"y":40.15117,"z":88.561775},"label":"仓库西升降台 · 下层","labelEn":"West warehouse platform · Lower","kind":"platform"},
    {"id":"171200095-204-203","from":"S-L95U","to":"S-L95L","start":{"x":-93.940865,"y":40.15117,"z":88.561775},"end":{"x":-93.634056,"y":20.140957,"z":95.33828},"label":"仓库西升降台 · 上层","labelEn":"West warehouse platform · Upper","kind":"platform"},
    {"id":"171200143-203-204","from":"S-L143L","to":"S-L143U","start":{"x":38.918335,"y":20.140957,"z":118.89919},"end":{"x":49.38172,"y":33.231014,"z":109.68724},"label":"沙滩升降台 · 下层","labelEn":"Beach platform · Lower","kind":"platform"},
    {"id":"171200143-204-203","from":"S-L143U","to":"S-L143L","start":{"x":49.38172,"y":33.231014,"z":109.68724},"end":{"x":38.918335,"y":20.140957,"z":118.89919},"label":"沙滩升降台 · 上层","labelEn":"Beach platform · Upper","kind":"platform"},
  ],
};
