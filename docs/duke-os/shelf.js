import {sleeve} from './sleeves.js?v=20261230-os-1';
import * as THREE from '../vendor/three/three.module.js';

const W=5.1, H=3.35, D=.72, pitch=.9;
const clamp = THREE.MathUtils.clamp;

// Seven upright spines fit next to the cases. Pack the remaining spines sideways
// underneath, using the same transform for the artwork and the mesh UVs.
function spine(j,active) {
  return j<7 ? [1,0,0,1,1040+j*144,680*active]
             : [0,1,-1,0,680*(j-6),1680+155*active];
}

// One texture sheet for all injection-moulded parts, so each spine number can be batched.
function shellTexture(total) {
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=2048;
  const c=sheet.getContext('2d');
  const rect=(x,y,w,h,r,fill,stroke,line=1)=>{
    c.beginPath();c.roundRect(x,y,w,h,r);
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.lineWidth=line;c.strokeStyle=stroke;c.stroke();}
  };
  const circle=(x,y,r,fill,stroke,line=1)=>rect(x-r,y-r,2*r,2*r,r,fill,stroke,line);
  const grad=(x,y,x2,y2,colors)=>{
    const g=c.createLinearGradient(x,y,x2,y2);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
    return g;
  };
  function word(s,x,y,w,h,color='#24232a') {
    c.save();
    c.font='1000 100px "Arial Black",Arial,sans-serif';
    c.translate(x,y+h);
    c.scale(w/c.measureText(s).width,h/74);
    c.fillStyle=color;c.fillText(s,0,0);
    c.restore();
  }
  function screw(x,y,r) {
    circle(x,y+1,r+3,'#0d0b2980','#fff9',2);
    circle(x,y,r,grad(x-r,y-r,x+r,y+r,['#655457','#fff4e0','#96807d','#d1beba']));
    c.save();c.translate(x,y);c.rotate(x*.066);
    rect(-2,-r*.65,4,r*1.3,1,'#151418');
    rect(-r*.65,-2,r*1.3,4,1,'#151418');c.restore();
  }
  function stripe(x,y,w,h) {
    c.save();c.translate(x,y);
    rect(0,0,w,h,0,'#fff7eb');
    let seed=14;
    for(let a=4; a<w-7; a+=2+(seed%3)) {
      seed=(seed*953+31)%1237;
      const size=1+seed%6;
      rect(a,4,size,h-8,0,'#242029');
      a+=size;
    }
    c.restore();
  }
  function spool(x) {
    c.save();
    const left=x<500?62:652;
    rect(left,130,310,396,28,'#161525','#ffffff8c',7);
    c.clip();
    const y=327;
    circle(x,y,208,grad(x-70,y-150,x+70,y+175,['#13111a','#393340','#17161d']));
    for (let r=116;r<=208;r+=3) circle(x,y,r,null,'#b5a7a62b',1);
    circle(x,y,114,'#161422','#655853',4);
    circle(x,y,97,'#d4c9c1','#a6a3ae',6);
    c.save();c.translate(x,y);
    for (let i=0;i<16;i++) {
      c.rotate(Math.PI/8);
      rect(-11,-90,22,28,3,'#786f77');
    }
    c.restore();
    circle(x,y,53,'#ac9ea0','#ebe2dc',5);
    circle(x,y,29,'#272431','#655b61',5);
    rect(left,130,310,396,28,grad(left,130,left+150,430,['#111021e6','#28235433','#fff3','#342d741a','#fff2']),'#110821b3',9);
    c.restore();
  }
  for(let blue=0;blue<=1;blue++) {
    const base=blue?'#686aff':'#f0e3db', edge=blue?'#2627a8':'#b89f91';
    const stops=blue?['#443cd2','#827efc','#4b4af3','#3e3ec6','#171666']:['#fff9f3','#f6eee9','#eedfd4','#d2bbb1','#ac9893'];
    c.save();c.translate(0,680*blue);
    rect(0,0,1024,672,0,grad(0,0,0,657,stops));
    for(let k=10;k<668;k+=5) rect(14,k,996,1,0,'#ffffff4d');
    for(let k=10;k<1015;k+=6) rect(k,20,2,632,0,'#2b1f530f');
    rect(15,15,994,642,20,null,'#fdfbff7a',4);
    rect(25,26,974,620,16,null,'#130e394d',3);
    rect(125,10,774,83,3,'#ffffff1f','#120d415c',3);
    rect(0,96,1024,6,0,'#20194055');
    rect(0,103,1024,3,0,'#fff8');
    for(const x of [47,977]) for(const y of [49,623]) screw(x,y,16);
    rect(819,34,90,42,2,'#fff7',edge,2);
    word('VHS',825,41,78,28);
    word('DUKE   /   TYPE  01',148,48,170,17,'#1e1c3eaa');
    spool(277);spool(747);
    rect(239,116,546,423,12,edge,'#fff6',3);
    rect(247,122,530,404,11,'#e9dcd2');
    word('DUKE',353,285,318,83);
    for (const x of [92,932]) circle(x,602,16,'#121120','#ede7fe9c',3);
    rect(274,600,476,22,5,'#12113266','#e1e4ff88',3);
    c.restore();

    c.save();c.translate(0,1360+blue*155);
    rect(0,0,1024,148,0,grad(0,0,0,148,[edge,base,base,base,base,edge]));
    rect(4,72,1016,3,0,'#251f5555');
    rect(4,75,1016,2,0,'#fff9');
    rect(17,12,990,124,10,null,'#fcf7ffbf',3);
    rect(75,15,866,116,5,'#ffffff2e','#18103433',2);
    for(const x of [135,458,774]) {
      rect(x,29,92,49,4,'#18103422','#ffffffaa',2);
      rect(x+5,34,82,16,3,'#18103433');
    }
    if(!blue) {
      rect(226,32,566,85,3,'#fffff9c7','#ffffff82',2);
      stripe(512,44,250,57);
      word('DUKE',255,55,131,33,'#83809b');
      rect(400,55,73,32,2,'#e6ed26');
    }
    c.restore();
    for(let j=0;j<total;j++) {
      c.save();c.transform(...spine(j,blue));
      rect(0,0,144,672,0,grad(0,0,0,672,stops));
      rect(8,9,128,651,10,null,'#fef9efb3',2);
      rect(12,14,120,636,10,null,'#1912294d',2);
      rect(15,70,114,476,4,blue?'#f2e7d4':'#fffbf84d','#c0a99c',2);
      if(blue)rect(16,126,112,135,1,'#ffed12');
      rect(35,81,74,37,0,null,'#22202b',2);
      word('VHS',39,85,66,28);
      word(String(j+1).padStart(2,'0'),30,149,84,86);
      c.save();c.translate(34,273);c.transform(1,0,-.42,1,0,0);
      for(let i=0;i<3;i++)rect(i*31,0,26,33,1,blue?'#181826':'#5050d7');
      c.restore();
      stripe(24,471,96,60);
      for(const x of [31,113]) for(const y of [42,623])screw(x,y,11);
      rect(0,0,144,672,0,grad(0,0,144,0,['#18103455','#fff1','#fff0','#fff0','#fff0','#1e183123']));
      c.restore();
    }
  }
  const pixels=c.getImageData(0,0,sheet.width,sheet.height);
  for(let n=0;n<pixels.data.length;n+=4) {
    const grain=(Math.random()-.5)*13;
    for(let k=n;k<n+3;k++) pixels.data[k]+=grain;
  }
  c.putImageData(pixels,0,0);
  const map=new THREE.CanvasTexture(sheet);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Bevel the edges while keeping the UVs in the flat centre uniform.
function caseGeometry(j,active) {
  const g=new THREE.BoxGeometry(W,H,D,6,6,6);
  const {position:p,normal:n,uv}=g.attributes;
  const [a,b,c,d,tx,ty]=spine(j,active);
  const r=.083, v=new THREE.Vector3(), q=new THREE.Vector3(), normal=new THREE.Vector3();
  const size=new THREE.Vector3(W,H,D).multiplyScalar(.5);
  const edge=size.clone().subScalar(r), low=edge.clone().negate();
  for(let i=0;i<p.count;i++) {
    const face=Math.floor(i/49);
    v.fromBufferAttribute(p,i);
    for (const k of ['x','y','z']) {
      const step=Math.round(Math.abs(v[k])/size[k]*3);
      v[k]=step ? Math.sign(v[k])*(size[k]-(3-step)*r/2) : 0;
    }
    q.copy(v).clamp(low,edge);
    normal.subVectors(v,q).normalize();
    v.copy(q).addScaledVector(normal,r);
    p.setXYZ(i,v.x,v.y,v.z);
    n.setXYZ(i,normal.x,normal.y,normal.z);
    let x,y;
    if(face<2) {
      const u=2+140*(.5+(face===0?-1:1)*v.z/D);
      const vRow=2+668*(.5-v.y/H);
      x=tx+a*u+c*vRow;
      y=ty+b*u+d*vRow;
    } else if(face<4) {
      x=2+1020*(.5+v.x/W);
      y=1360+155*active+2+144*(.5+v.z/D);
    } else {
      x=2+1020*(.5+v.x/W);
      y=680*active+2+668*(.5-v.y/H);
    }
    uv.setXY(i,x/2048,1-y/2048);
  }
  g.clearGroups();
  return g;
}
// Each tape has its own damped vertical motion, distinct from the travel of the rack.
function spring(x) {
  return {x,v:0,to:x, advance(dt,speed,snap) {
    if(!snap) {
      const offset=this.x-this.to;
      const decay=Math.exp(-speed*dt);
      const slope=this.v+speed*offset;
      this.x=this.to+(offset+slope*dt)*decay;
      this.v=(this.v-speed*slope*dt)*decay;
      if(Math.abs(this.x-this.to)+Math.abs(this.v)>.0008) return true;
    }
    this.x=this.to;this.v=0;
    return false;
  }};
}
export function createShelf(container,start,reduced,total) {
  const wrap = k=>(k%total+total)%total;
  const surface=document.createElement('canvas');
  const gl=surface.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!gl) throw Error('WebGL 2');
  const renderer=new THREE.WebGLRenderer({canvas:surface,context:gl,alpha:true,antialias:true});
  renderer.setClearColor(0,0);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(22,1,.3,60);
  const key=new THREE.DirectionalLight(0xfff6f3,1.83);
  key.position.set(-4,4,8);
  const rim=new THREE.DirectionalLight(0xfff5ef,.82);
  rim.position.set(4,3,-4);
  scene.add(key,rim,new THREE.HemisphereLight(0xfffcff,0xd7b9bf,1.51));
  scene.fog=new THREE.Fog(0xf9f0e9,18.85,31.85);
  const plastic=new THREE.MeshPhongMaterial({map:shellTexture(total),specular:0x444048,shininess:32});
  const records=[], batches=[], solids=[], place=new THREE.Object3D(), shade=new THREE.Color();
  const raycaster=new THREE.Raycaster();
  const rack=spring(start), pan=spring(0), pitchView=spring(0), zoom=spring(0), approach=spring(0);
  let target=start, visible=false, width=0,height=0,mobile=false, dirty=0, last=0;
  // Use a distinct material per tape so an earlier image decode cannot replace a later selection.
  const papers=Array.from({length:total},()=>new THREE.MeshBasicMaterial({visible:false}));
  function loadLabel(j) {
    const paper=papers[j];
    if(paper.userData.requested)return;
    paper.userData.requested=true;
    sleeve(j).then(canvas=>{
      paper.map=new THREE.CanvasTexture(canvas);
      paper.map.colorSpace=THREE.SRGBColorSpace;
      paper.map.anisotropy=4;
      paper.visible=true;
      paper.needsUpdate=true;
      if(visible)request();
    });
  }
  const sideLanes=2, reach=17;
  const capacity=(sideLanes*2+1)*Math.ceil(2*reach/total);
  for(let j=0;j<total;j++){
    const body=new THREE.InstancedMesh(caseGeometry(j,0),plastic,capacity);
    body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    body.frustumCulled=false;
    body.userData.keys=[];
    const raised=new THREE.Mesh(caseGeometry(j,1),plastic);
    const face=new THREE.PlaneGeometry(2.64,2.015);
    const label=new THREE.Mesh(face,papers[j]);
    label.position.set(0,.053,D/2+.002);
    raised.add(label);
    scene.add(body,raised);
    solids.push(body,raised);
    batches.push({body,raised,lift:spring(0)});
  }
  for(let lane=-sideLanes;lane<=sideLanes;lane++) for(let slot=-reach;slot<reach;slot++) {
    records.push({lane,slot});
  }
  const focus=new THREE.Vector3(0,3.15,0);
  function cameraPose() {
    const yaw=-.69+pan.x*.075+approach.x*.19;
    const angle=.456+pitchView.x*.04-approach.x*.12;
    const radius=16.5+(1-zoom.x)*1.85-approach.x*3.2;
    const aspect=width/height;
    const span=mobile?Math.max(8.6/aspect,9.2):Math.max(13.55/aspect,6.75);
    camera.aspect=aspect;
    camera.fov=2*Math.atan(span/33)*180/Math.PI;
    camera.position.set(radius*Math.cos(angle)*Math.sin(yaw),radius*Math.sin(angle),
      radius*Math.cos(angle)*Math.cos(yaw)).add(focus);
    camera.lookAt(focus);
    camera.updateProjectionMatrix();
    // Shift the optical centre without skewing the model or its hit testing.
    camera.projectionMatrix.elements[8]=(1-2*(mobile ? .325 : .237))*(1-.38*approach.x);
    camera.projectionMatrix.elements[9]=(2*(mobile ? .34 : .515)-1)*(1-.44*approach.x);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  function pose() {
    for(const {body,raised} of batches) { body.count=0; raised.visible=false; }
    for(const {lane,slot} of records) {
      const k=Math.round(rack.x)+slot, j=wrap(k+lane*2);
      const {body,raised,lift}=batches[j];
      const hot=lane===0 && k===raised.userData.key && lift.x>.001;
      const x=(k-rack.x)*pitch+lane*.23, z=lane*5.45-1.38;
      if (hot) {
        // Clear the neighbouring cases first, turn to face the reader, then settle.
        const turn=THREE.MathUtils.smoothstep(lift.x,.68,1);
        const up=THREE.MathUtils.smoothstep(lift.x,.015,.68);
        const y=3.48*up+.14*Math.sin(Math.PI*turn);
        raised.visible=true;
        raised.position.set(x,y,z+1.38*turn);
        raised.rotation.set(-.036*turn, -Math.PI*.5*(1-turn)+.026*pan.x*turn,.025*turn);
        continue;
      }
      place.position.set(x,lane>0?-2.85:.18*Math.abs(lane),z);
      place.rotation.y=-Math.PI/2;
      place.updateMatrix();
      const ao=lane===0?zoom.x*Math.max(0,1-Math.abs(x)/4.2):0;
      body.setColorAt(body.count,shade.setRGB(.96-.4*ao,.93-.37*ao,.9-.21*ao));
      body.setMatrixAt(body.count,place.matrix);
      body.userData.keys[body.count++]=k+lane*2;
    }
    for(const {body} of batches) {
      body.instanceMatrix.needsUpdate=true;
      body.instanceColor.needsUpdate=true;
      body.boundingSphere=null;
    }
  }
  function render(now) {
    dirty=0;
    const dt=last?Math.min(.075,(now-last)/1000):1/60;
    last=now;
    let moving=rack.advance(dt,14,reduced);
    for (const axis of [pan,pitchView,zoom]) moving=axis.advance(dt,10,reduced)||moving;
    for(const {lift} of batches) moving=lift.advance(dt,lift.to?11:10,reduced)||moving;
    moving=approach.advance(dt,14,reduced)||moving;
    cameraPose();pose();
    renderer.render(scene,camera);
    if (moving) request(); else last=0;
  }
  function request() {
    if(!dirty) dirty=requestAnimationFrame(render);
  }
  function refresh() {
    width=container.clientWidth;
    height=container.clientHeight;
    mobile=matchMedia('(max-aspect-ratio: 9/10)').matches;
    const night=document.documentElement.dataset.tone==='night';
    scene.fog.color.set(night?0x18191e:0xf9f0e9);
    key.intensity=night?1.05:1.83;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio,Math.sqrt(3200000/(width*height))));
    renderer.setSize(width,height,false);
    if(visible) request();
  }
  function select(k) {
    rack.to=target=k;
    const index=wrap(k);
    if(visible) loadLabel(index);
    // Track the actual slot as the rack wraps or jumps several tapes at once.
    batches[index].raised.userData.key=k;
    batches.forEach(({lift},j)=>lift.to=visible && j===index?1:0);
    request();
  }
  function approachTape() {
    approach.to=1;
    request();
  }
  function show(k) {
    approach.x=approach.v=approach.to=0;
    if(!visible) {
      rack.x=k; rack.v=0;
      visible=true;
      zoom.to=1;
      refresh();
    }
    select(k);
  }
  function hide() {
    visible=false;
    approach.x=approach.v=approach.to=0;
    zoom.to=pan.to=pitchView.to=0;
    select(target);
  }
  function tilt(x,y) {
    if(reduced || mobile || !visible) return;
    pan.to=x==null?0:clamp((x/width-.275)*3.4,-1,1);
    pitchView.to=y==null?0:clamp((.5-y/height)*2,-1,1);
    request();
  }
  function pick(x,y) {
    if(!visible || (mobile?y>height*.57:x>width*.48)) return null;
    raycaster.setFromCamera({x:2*x/width-1,y:1-2*y/height},camera);
    const hit=raycaster.intersectObjects(solids.filter(m=>m.visible),false)[0];
    if(!hit) return null;
    return hit.object.userData.key ?? hit.object.userData.keys[hit.instanceId];
  }
  function motion(value) {
    reduced=value;
    if(value) pan.to=pitchView.to=0;
    if(visible) request();
  }
  window.addEventListener('resize',()=>{ if(visible) refresh(); });
  surface.addEventListener('webglcontextrestored',refresh);
  container.append(surface);
  return {show,hide,refresh,tilt,select,pick,motion,approachTape};
}
