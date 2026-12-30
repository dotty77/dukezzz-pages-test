const styles={
  janus:{ink:'#1937e3',dark:'#0d1b71',light:'#7793fe',accent:'#edff13',label:'JANUS',abbr:'JAN',serial:'01'},
  suburbs:{ink:'#fc5323',dark:'#86270e',light:'#f4a475',accent:'#ffee73',label:'SUBURBS',abbr:'SUB',serial:'02'},
  darkwater:{ink:'#505368',dark:'#242739',light:'#b9bbd2',accent:'#edff13',label:'DARKWATER',abbr:'DWR',serial:'03'}
};
const cache=new Map();
export const theme=id=>styles[id];
const make=(w,h)=>{
  if(typeof document==='undefined')return new OffscreenCanvas(w,h);
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  return canvas;
};
const get=async url=>{
  const r=await fetch(url);
  if(!r.ok) throw Error(url);
  return r.json();
};
function geography(id) {
  if(!cache.has(id)){
    const base=new URL('../assets/maps3d/'+id+(id==='darkwater'?'/layers/layer01-1/':'/'),import.meta.url).href;
    cache.set(id,Promise.all([get(base+'navigation.json'),get(base+'points.json').then(d=>d.coordinateSystem)]));
  }
  return cache.get(id);
}

// Project Three's XZ navigation triangles to the same normalized plane as the source points.
// Keep only the three front sheets. A map already drawn in the picker
// can move straight into the reader without re-rasterizing the geometry.
const prints=new Map();
export function terrain(id,layerId) {
  if(id==='darkwater' && layerId && layerId!=='layer01-1')return buildTerrain(id,layerId);
  if(!prints.has(id))prints.set(id,buildTerrain(id,layerId));
  return prints.get(id);
}
async function buildTerrain(id,layerId) {
  const [nav,config]=await geography(id);
  const layer=config.layers?.find(v=>v.id===layerId)||config;
  const [[a,b],[d,e],[x0,z0]]=layer.sourceImageToThreeXZ;
  const [w,h]=layer.sourceImageDimensions;
  const k=1920/Math.max(w,h);
  const W=Math.round(w*k),H=Math.round(h*k);
  const v=nav.vertices,t=nav.triangles, det=a*e-b*d;
  const levels=Array.from({length:7},()=>new Path2D());
  const bounds=[W,H,0,0],outline=[];
  let count=0;
  const edges=new Map();
  function addEdge(i,j){
    const key=Math.min(i,j)*v.length+Math.max(i,j);
    if(!edges.delete(key))edges.set(key,[i,j]);
  }
  for(let i=0;i<t.length;i+=3){
    const A=t[i]*3,B=t[i+1]*3,C=t[i+2]*3;
    const height=(v[A+1]+v[B+1]+v[C+1])/3;
    if(height<(layer.minY??-70) || height>(layer.maxY??150)) continue;
    const altitude=id==='darkwater'?(height-layer.minY)/(layer.maxY-layer.minY):id==='suburbs'?(height-38)/34:(height+5)/42;
    const path=levels[Math.max(0,Math.min(6,Math.floor(altitude*7)))];
    for (const j of [A,B,C]){
      const u=v[j]-x0, z=v[j+2]-z0;
      const X=(e*u-d*z)/det*W, Y=(a*z-b*u)/det*H;
      if(j===A && X>=0 && X<=W && Y>=0 && Y<=H)outline.push([X/W,Y/H]);
      if(j===A)path.moveTo(X,Y);else path.lineTo(X,Y);
      bounds[0]=Math.min(bounds[0],X);bounds[1]=Math.min(bounds[1],Y);
      bounds[2]=Math.max(bounds[2],X);bounds[3]=Math.max(bounds[3],Y);
    }
    addEdge(A,B);addEdge(B,C);addEdge(C,A);
    path.closePath();count++;
  }
  const land=make(W,H),ctx=land.getContext('2d');
  const {ink,dark,light}=theme(id);
  ctx.lineJoin='round';
  ctx.lineWidth=2.4;
  const path=new Path2D();
  levels.forEach(p=>path.addPath(p));
  ctx.fillStyle=ctx.strokeStyle=ink;
  ctx.fill(path);ctx.stroke(path);
  levels.forEach((p,i)=>{
    ctx.globalAlpha=.38*Math.abs(i-3)/3;
    ctx.fillStyle=i<3?dark:light;ctx.fill(p);
  });
  ctx.globalAlpha=1;
  ctx.globalCompositeOperation='source-atop';
  ctx.strokeStyle='#ffffff22';ctx.lineWidth=1;
  for(let x=-H;x<W;x+=9){
    ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+H,H);ctx.stroke();
  }
  ctx.globalCompositeOperation='source-over';
  const paper=make(W,H),c=paper.getContext('2d');
  // A cut-paper relief. The extra outlines follow actual level geometry.
  const border=new Path2D();
  for(const [i,j] of edges.values()){
    const u=v[i]-x0,z=v[i+2]-z0,u2=v[j]-x0,z2=v[j+2]-z0;
    border.moveTo((e*u-d*z)/det*W,(a*z-b*u)/det*H);
    border.lineTo((e*u2-d*z2)/det*W,(a*z2-b*u2)/det*H);
  }
  const shadow=make(W,H),s=shadow.getContext('2d');
  s.lineCap='round';
  s.lineJoin='round';
  function drawEdge(color,size) {
    s.clearRect(0,0,W,H);
    s.strokeStyle=s.fillStyle=color;s.lineWidth=size;s.stroke(border);
  }
  for(const [color,line,off] of [[dark+'30',70,1],[dark+'26',45,2],[dark+'48',27,4],[dark,11,9],['#fffdf3',6,0]]){
    drawEdge(color,line);c.drawImage(shadow,0,off);
  }
  c.drawImage(land,0,0);
  if(!count) return null;
  return {image:paper,outline,box:bounds.map((v,i)=>Math.max(0,Math.min(1,v/(i%2?H:W))))};
}

export function grid(c,w,h,unit,ink) {
  c.save();
  c.fillStyle=ink+'13';
  for(let y=0;y<h;y+=unit) c.fillRect(0,y,w,1);
  for(let x=0;x<w;x+=unit) c.fillRect(x,0,1,h);
  c.fillStyle=ink+'58';
  for(let x=0;x<w;x+=unit*4)for(let y=0;y<h;y+=unit*4){
    c.fillRect(x-5,y,11,1.4);c.fillRect(x,y-5,1.4,11);
  }
  c.restore();
}
export function contour(c,x,y,size,rotation,ink) {
  c.save();c.translate(x,y);c.rotate(rotation);
  c.strokeStyle=ink+'21';c.lineWidth=1.2;
  for(let i=4;i<32;i++){
    const r=size*i/32;
    c.beginPath();
    for(let j=0;j<=150;j++){
      const a=j*Math.PI/75;
      const d=r*(1+.11*Math.sin(5*a+rotation)+.095*Math.cos(3*a+.3)+.06*Math.sin(7*a+i/8));
      c.lineTo(d*Math.cos(a),.78*d*Math.sin(a));
    }
    c.stroke();
  }
  c.restore();
}
function type(c,str,x,y,size,color,maxWidth=1450) {
  c.fillStyle=color;
  c.font='900 '+size+'px "Arial Black",Arial,sans-serif';
  c.fillText(str,x,y,maxWidth);
}
export function printPixels(m,index,survey) {
  const sheet=make(1600,950),c=sheet.getContext('2d',{willReadFrequently:true});
  const {ink,dark,accent,label,abbr,serial}=theme(m.id);
  c.fillStyle='#f5eddc';c.fillRect(0,0,1600,950);
  grid(c,1600,950,38,dark);
  contour(c,240,946,550,-.8,ink);
  contour(c,1480,58,460,-.4,ink);
  c.save();c.beginPath();c.rect(25,25,1550,900);c.clip();
  if(survey){
    const {image,box:[x1,y1,x2,y2]}=survey;
    const w=image.width*(x2-x1),h=image.height*(y2-y1);
    c.translate(956,480);
    c.rotate([.59,-.24,.86][index]);
    const scale=[1.27,1.13,1.31][index]*Math.min(1170/w,966/h);
    c.scale(scale,scale);
    c.drawImage(image,-(x1+x2)/2*image.width,-(y1+y2)/2*image.height);
  }
  c.restore();
  c.fillStyle=ink;c.fillRect(23,24,354,900);
  c.save();c.translate(305,855);c.rotate(-Math.PI/2);c.transform(1,0,-.12,1,0,0);
  type(c,label,0,0,177,'#fffbe9',615);c.restore();
  c.fillStyle=accent;c.fillRect(22,24,355,196);
  type(c,serial,58,184,175,'#151514');
  type(c,'N',1468,135,41,'#0e1022');
  c.fillStyle='#141526';
  c.beginPath();c.moveTo(1487,152);c.lineTo(1519,244);c.lineTo(1487,217);c.lineTo(1455,244);c.fill();
  c.fillStyle='#13131a';c.fillRect(1165,798,406,126);
  type(c,'DUKE   /   MAP  '+serial,1198,852,32,'#fff');
  c.fillStyle=accent;
  for(let x=1201;x<1548;x+=8) c.fillRect(x,873,(x*31)%7+1,26);
  type(c,'N.E.   /   '+abbr,423,113,31,dark);
  const stops=[[[689,675],[860,295],[1285,285]],[[654,560],[932,676],[1200,267]],[[728,700],[953,442],[1275,345]]][index];
  for(const [i,[x,y]] of stops.entries()){
    const n='ABC'[i];
    c.beginPath();c.arc(x,y,39,0,2*Math.PI);
    c.fillStyle='#171719';c.fill();c.strokeStyle='#fffdf0';c.lineWidth=7;c.stroke();
    type(c,n,x-16,y+15,43,accent);
  }
  c.strokeStyle='#171719';c.lineWidth=3;c.strokeRect(23,24,1550,900);
  c.fillStyle='#14141a';
  for(let x=404;x<1113;x+=25)c.fillRect(x,886,2,(x-404)%100===0?34:17);
  c.fillStyle='#4936190c';
  if(survey)for(let i=0;i<64000;i++) c.fillRect(Math.random()*1600,Math.random()*950,2,2);
  // The home page may retain this print long after the worker is gone.
  // A transferred GPU-backed ImageBitmap can become transparent by then.
  return c.getImageData(0,0,sheet.width,sheet.height);
}

// This module also runs as the atlas print worker. Render one image at a time
// to keep the terrain paths and paper grain off the animation thread.
if(typeof document==='undefined'){
  self.onmessage=async ({data:maps})=>{
    for(const [index,map] of maps.entries()){
      try{
        const land=await terrain(map.id);
        const print=land && printPixels(map,index,land);
        self.postMessage({index,print},print?[print.data.buffer]:[]);
      }catch{
        self.postMessage({index,print:null});
      }
    }
  };
}
