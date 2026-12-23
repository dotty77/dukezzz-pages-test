// Shared boundary edges in our darkwater navigation.json files. See
// research/roam-seams-20261223/seams.mjs for the extraction and clearance checks.
// Keep segment numbers stable. The normal (-tz, tx) points from first to second.
const RADIUS=.15, TRIGGER=.285, HINT=3.5;
function boundary(first,second,a,b,low,high,ramp=false){
  const length=Math.hypot(b[0]-a[0],b[2]-a[2]);
  // [low,high] is the interval where both sides fit the cylinder. At
  // the V-shaped ramp the two upper ends meet, so a capsule may touch
  // both at once. Retain a hard stop at the other end next to the wall.
  let from=RADIUS,to=length-RADIUS;
  if(ramp){
    from=a[1]>b[1]?-TRIGGER:low*length-.2;
    to=b[1]>a[1]?length+TRIGGER:high*length+.2;
  }
  return {first,second,a,b,low,high,ramp,from,to,length,tx:(b[0]-a[0])/length,tz:(b[2]-a[2])/length};
}
const edges=[
  boundary('layer01-1','layer01-2',[-55.866673,5.937399,39.200001],[-57.196312,7.837397,46.127937],.25,.89,true),
  boundary('layer01-1','layer01-2',[-57.196312,7.837397,46.127937],[-59.066673,5.970732,39.333336],.11,.81,true),
  boundary('layer01-3','layer01-4',[0,28.870733,-44.599998],[0,28.870733,-47.200001],.06,.94),
  boundary('layer01-3','layer01-4',[0,28.870733,-28.266668],[0,28.870733,-30.866669],.06,.94)
];
const sideOf=(edge,id)=>edge.first===id?1:edge.second===id?-1:0;
function validVector(v,n){
  if(!Array.isArray(v)||v.length!==n)return false;
  for(let i=0;i<n;i++)if(!Number.isFinite(v[i]))return false;
  return true;
}
const validFraction=(edge,t)=>Number.isFinite(t)&&t>=edge.low&&t<=edge.high;

export function neighborOf(layerId){
  const edge=edges.find(e=>sideOf(e,layerId));
  return edge?(layerId===edge.first?edge.second:edge.first):null;
}

function project(edge,side,position,limit){
  const {a,b,tx,tz,length}=edge;
  const x=position[0]-a[0],z=position[2]-a[2];
  const d=side*(tz*x-tx*z);
  if(d<0||d>limit)return null;
  const along=tx*x+tz*z;
  const height=a[1]+(b[1]-a[1])*along/length;
  if(Math.abs(height-position[1])>.1+.55*d)return null;
  return {d,along};
}

export function seamHint(layerId,position){
  const target=neighborOf(layerId);
  if(!target||!validVector(position,3))return null;
  let distance=Infinity;
  for(const edge of edges){
    const side=sideOf(edge,layerId);
    const foot=side&&project(edge,side,position,HINT);
    if(!foot)continue;
    const offset=Math.max(0,edge.low*edge.length-foot.along,foot.along-edge.high*edge.length);
    if(!edge.ramp&&(foot.along<edge.from||foot.along>edge.to))continue;
    distance=Math.min(distance,Math.hypot(foot.d,offset));
  }
  return distance<=HINT?{target,distance}:null;
}

// The capsule stops short of the actual line. Project the intended step to
// first contact, before the navigation controller slides along the wall.
export function seamIntent(layerId,position,direction,previous){
  const target=neighborOf(layerId);
  if(!target||!validVector(position,3)||!validVector(direction,2))return null;
  const speed=Math.hypot(...direction);
  if(speed<1e-6||!Number.isFinite(speed))return null;
  const dx=direction[0]/speed,dz=direction[1]/speed;
  let nearest=null,best=Infinity;
  for(const [segment,edge] of edges.entries()){
    const side=sideOf(edge,layerId);
    if(!side)continue;
    const {tx,tz,length,low,high,from,to}=edge;
    const approach=side*(tx*dz-tz*dx);
    // Walking straight uphill on the V has a normal component of only .188.
    if(approach<.16)continue;
    const foot=project(edge,side,position,TRIGGER);
    if(!foot)continue;
    // One frame covers at most .8 m (16 m/s, capped at 50 ms).
    const before=validVector(previous,3)&&project(edge,side,previous,TRIGGER+.8);
    const start=before&&before.d>foot.d&&(before.d-RADIUS)/approach<=.81&&
      Math.hypot(before.along-foot.along,before.d-foot.d)<=.81?before:foot;
    const along=start.along+Math.max(0,start.d-RADIUS)*(tx*dx+tz*dz)/approach;
    if(along<from||along>to||foot.along<from||foot.along>to)continue;
    const gap=foot.d/approach;
    if(gap>=best)continue;
    best=gap;
    nearest={source:layerId,target,segment,t:Math.max(low,Math.min(high,along/length))};
  }
  return nearest;
}

// Tokens carry only a known segment and its unrounded fraction. Either
// endpoint layer may be restored by browser history using the same token.
function resolve(descriptor){
  if(!Number.isInteger(descriptor?.segment))return null;
  const edge=edges[descriptor.segment];
  return edge&&sideOf(edge,descriptor.target)&&descriptor.source===neighborOf(descriptor.target)&&
    validFraction(edge,descriptor.t)?edge:null;
}
export function encodeSeam(descriptor){
  return resolve(descriptor)?descriptor.segment+':'+descriptor.t:null;
}
export function decodeSeam(target,value){
  if(typeof value!=='string'||!/^[0-9]:0\.[0-9]{1,18}$/.test(value))return null;
  const descriptor={source:neighborOf(target),target,segment:Number(value[0]),t:Number(value.slice(2))};
  return resolve(descriptor)?descriptor:null;
}

export function seamLanding(nav,descriptor,walking=false){
  const edge=resolve(descriptor);
  if(!edge||!nav?.findGround||!nav.move)return null;
  const {a,b,tx,tz,length,ramp}=edge;
  const side=sideOf(edge,descriptor.source);
  const nx=-side*tz,nz=side*tx;
  // Some positions at the V-shaped ramp's narrow ends fit only one
  // capsule. Seek clearance on this same edge, at most 96 cm inwards.
  for(let i=0;i<=(ramp?12:0);i++){
    const t=descriptor.t+Math.sign(.5-descriptor.t)*i*.08/length;
    const start=[a[0]+(b[0]-a[0])*t+nx*.18,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t+nz*.18];
    const ground=nav.findGround(start,{maxDrop:.14,maxRise:.14,radius:RADIUS});
    if(!ground)continue;
    // Cross in a short stride while holding a key. A fresh page or history
    // restore keeps the original inset so a stationary viewer has room.
    const amount=ramp||walking ? .16 : 1.02;
    const walk=nav.move(ground,{x:nx*amount,z:nz*amount},{radius:RADIUS,slide:false});
    if(walk.movedDistance<.15)continue;
    const {x,y,z}=walk.location.position;
    const landing=[x,y,z];
    if(ramp&&seamHint(descriptor.target,landing)?.distance<=TRIGGER)continue;
    const check=nav.findGround(landing,{maxDrop:.01,maxRise:.01,radius:RADIUS});
    if(check&&check.component===ground.component)return landing;
  }
  return null;
}
