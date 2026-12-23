import * as THREE from 'three';

const ACTIONS=new Set(['forward','backward','left','right','up','down','fast']);
const KEY_ACTIONS={KeyW:'forward',ArrowUp:'forward',KeyS:'backward',ArrowDown:'backward',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'up',ControlLeft:'down',ControlRight:'down',KeyC:'down',ShiftLeft:'fast',ShiftRight:'fast'};
const clamp=THREE.MathUtils.clamp;
const asPosition=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite)?new THREE.Vector3(...value):value&&[value.x,value.y,value.z].every(Number.isFinite)?new THREE.Vector3(value.x,value.y,value.z):null;
const markerFilter=target=>target?.matches?.('input[type="checkbox"][data-filter]');
const editing=target=>!markerFilter(target)&&Boolean(target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]'));
const togglesFilter=event=>event.code==='Space'&&markerFilter(event.target);

function makeExplorer(){
  const root=new THREE.Group();root.name='DUKE placeholder explorer';root.visible=false;
  const blue=new THREE.MeshStandardMaterial({color:0x6479ed,roughness:.78,metalness:.06});
  const purple=new THREE.MeshStandardMaterial({color:0x8d6cdb,roughness:.75});
  const light=new THREE.MeshStandardMaterial({color:0xe3e8f9,roughness:.72});
  const dark=new THREE.MeshStandardMaterial({color:0x252e50,roughness:.85});
  const visor=new THREE.MeshStandardMaterial({color:0x71e6fa,emissive:0x296e93,emissiveIntensity:.4,roughness:.3});
  const geometries=[],materials=[blue,purple,light,dark,visor];
  function part(geometry,material,parent=root,position=[0,0,0]){geometries.push(geometry);const mesh=new THREE.Mesh(geometry,material);mesh.position.set(...position);mesh.castShadow=false;mesh.receiveShadow=false;parent.add(mesh);return mesh;}
  const body=new THREE.Group();root.add(body);
  part(new THREE.CapsuleGeometry(.25,.34,4,10),blue,body,[0,1.12,0]);
  part(new THREE.BoxGeometry(.34,.35,.15),purple,body,[0,1.13,.26]);
  part(new THREE.CylinderGeometry(.09,.09,.14,8),dark,body,[0,1.52,0]);
  part(new THREE.SphereGeometry(.25,14,10),light,body,[0,1.76,0]);
  const face=part(new THREE.SphereGeometry(.205,12,8),visor,body,[0,1.78,-.14]);face.scale.set(1,.48,.65);
  const arms=[],legs=[];
  for(const side of [-1,1]){
    const arm=new THREE.Group();arm.position.set(side*.34,1.37,0);body.add(arm);arms.push(arm);
    part(new THREE.CapsuleGeometry(.075,.36,3,8),blue,arm,[0,-.24,0]);
    part(new THREE.SphereGeometry(.095,10,7),light,arm,[0,-.5,0]);
    const leg=new THREE.Group();leg.position.set(side*.145,.76,0);body.add(leg);legs.push(leg);
    part(new THREE.CapsuleGeometry(.095,.42,3,8),dark,leg,[0,-.30,0]);
    part(new THREE.BoxGeometry(.2,.15,.32),purple,leg,[0,-.64,-.055]);
  }
  const shadowMaterial=new THREE.MeshBasicMaterial({color:0x10162c,transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide});materials.push(shadowMaterial);
  const shadowGeometry=new THREE.CircleGeometry(.43,24);geometries.push(shadowGeometry);
  const shadow=new THREE.Mesh(shadowGeometry,shadowMaterial);shadow.name='Explorer contact shadow';shadow.rotation.x=-Math.PI/2;shadow.visible=false;shadow.renderOrder=2;
  return {root,body,arms,legs,shadow,dispose(){for(const geometry of geometries)geometry.dispose();for(const material of materials)material.dispose();}};
}

// Cache local bounds for contiguous triangle ranges. Only blocks that overlap
// the camera path count towards the per-frame budget, even on merged meshes.
function cameraBlocks(geometry){
  const {index,attributes:{position},drawRange}=geometry;
  const blocks=[],point=new THREE.Vector3();
  const end=Math.min(index?.count??position.count,drawRange.start+drawRange.count);
  const groups=geometry.groups.length?geometry.groups:[{start:0,count:end,materialIndex:0}];
  for(const group of groups){
    const limit=Math.min(end,group.start+group.count);
    for(let start=Math.max(drawRange.start,group.start);start<limit;start+=96*3){
      const stop=Math.min(limit,start+96*3),bounds=new THREE.Box3();
      for(let i=start;i<stop;i++)bounds.expandByPoint(point.fromBufferAttribute(position,index?index.getX(i):i));
      blocks.push({start,stop,materialIndex:group.materialIndex,bounds});
    }
  }
  return blocks;
}

// Clip each triangle to the rectangle swept by the camera near plane. The
// nearest surviving depth also catches thin edges between the usual five rays.
// Alternating scratch polygons avoid allocating per triangle.
function makeCameraSweep(){
  const polygon=()=>Array.from({length:8},()=>new THREE.Vector3());
  const a=polygon(),b=polygon();
  function clip(input,output,n,axis,sign,extent){
    let count=0,previous=input[n-1],d0=extent-sign*previous[axis];
    for(let i=0;i<n;i++){
      const current=input[i],d1=extent-sign*current[axis];
      if((d0<0)!==(d1<0))output[count++].lerpVectors(previous,current,d0/(d0-d1));
      if(d1>=0)output[count++].copy(current);
      previous=current;d0=d1;
    }
    return count;
  }
  return function sweep(geometry,block,toCamera,w,h,closest){
    const {index,attributes:{position}}=geometry;
    for(let i=block.start;i+2<block.stop;i+=3){
      for(let j=0;j<3;j++)a[j].fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(toCamera);
      const p=a[0],q=a[1],r=a[2];
      if(Math.min(p.z,q.z,r.z)>=closest||Math.max(p.z,q.z,r.z)<=0||
         Math.min(p.x,q.x,r.x)>w||Math.max(p.x,q.x,r.x)<-w||
         Math.min(p.y,q.y,r.y)>h||Math.max(p.y,q.y,r.y)<-h)continue;
      let n=clip(a,b,3,'x',1,w);if(!n)continue;
      n=clip(b,a,n,'x',-1,w);if(!n)continue;
      n=clip(a,b,n,'y',1,h);if(!n)continue;
      n=clip(b,a,n,'y',-1,h);
      let near=closest,far=0;
      for(let j=0;j<n;j++){near=Math.min(near,a[j].z);far=Math.max(far,a[j].z);}
      if(far>0)closest=Math.max(0,near);
    }
    return closest;
  };
}

const solid=material=>material&&material.visible!==false&&!material.transparent&&material.opacity>.1;
function makeCameraGuard(meshes){
  const entries=[],cells=new Map(),large=[],cellSize=24;
  const matrix=new THREE.Matrix4(),instance=new THREE.Matrix4();
  const key=(x,z)=>`${x}:${z}`;
  function insert(mesh,worldMatrix){
    const geometry=mesh.geometry;if(!geometry?.attributes.position)return;
    const material=mesh.material;
    if(!(Array.isArray(material)?material.some(solid):solid(material)))return;
    if(!geometry.boundingSphere)geometry.computeBoundingSphere();
    const sphere=geometry.boundingSphere.clone().applyMatrix4(worldMatrix);if(!(sphere.radius>.01)||!Number.isFinite(sphere.radius))return;
    const entry={geometry,material,matrix:worldMatrix.clone(),sphere,id:entries.length};entries.push(entry);
    const minX=Math.floor((sphere.center.x-sphere.radius)/cellSize),maxX=Math.floor((sphere.center.x+sphere.radius)/cellSize),minZ=Math.floor((sphere.center.z-sphere.radius)/cellSize),maxZ=Math.floor((sphere.center.z+sphere.radius)/cellSize);
    if((maxX-minX+1)*(maxZ-minZ+1)>64){large.push(entry);return;}
    for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){const id=key(x,z);if(!cells.has(id))cells.set(id,[]);cells.get(id).push(entry);}
  }
  for(const mesh of meshes||[]){
    if(!mesh?.isMesh||mesh.visible===false)continue;mesh.updateWorldMatrix(true,false);
    if(mesh.isInstancedMesh){for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,instance);matrix.multiplyMatrices(mesh.matrixWorld,instance);insert(mesh,matrix);}}
    else insert(mesh,mesh.matrixWorld);
  }
  const offset=new THREE.Vector3(),direction=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3();
  const groupedGeometry=new WeakMap(),localRay=new THREE.Ray(),bounds=new THREE.Box3();
  const cameraBasis=new THREE.Matrix4(),toCamera=new THREE.Matrix4(),sweep=makeCameraSweep();
  let lastStats={candidates:0,raycastMeshes:0,triangles:0,skipped:0};
  function blocksFor(geometry){
    if(!groupedGeometry.has(geometry))groupedGeometry.set(geometry,cameraBlocks(geometry));
    return groupedGeometry.get(geometry);
  }
  function candidatesFor(origin,destination,length,padding=0){
    direction.subVectors(destination,origin).multiplyScalar(1/length);
    const candidates=[],seen=new Set();
    const minX=Math.floor((Math.min(origin.x,destination.x)-padding)/cellSize),maxX=Math.floor((Math.max(origin.x,destination.x)+padding)/cellSize);
    const minZ=Math.floor((Math.min(origin.z,destination.z)-padding)/cellSize),maxZ=Math.floor((Math.max(origin.z,destination.z)+padding)/cellSize);
    function consider(entry){
      if(seen.has(entry.id))return;seen.add(entry.id);
      offset.copy(entry.sphere.center).sub(origin);
      const along=offset.dot(direction),radius=entry.sphere.radius+padding,nearest=clamp(along,0,length);
      if(offset.lengthSq()+nearest*nearest-2*nearest*along>radius*radius)return;
      const perpendicular=Math.max(0,offset.lengthSq()-along*along);
      candidates.push({entry,near:Math.max(0,along-Math.sqrt(Math.max(0,radius*radius-perpendicular)))});
    }
    // Very distant pins should never generate an unbounded grid walk.
    if((maxX-minX+1)*(maxZ-minZ+1)>cells.size){
      for(const entry of entries)consider(entry);
    }else{
      for(const entry of large)consider(entry);
      for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++)for(const entry of cells.get(key(x,z))||[])consider(entry);
    }
    candidates.sort((a,b)=>a.near-b.near);
    return candidates;
  }
  // Sight tests share the static spatial index but never call distance().
  // A thin, double-sided ray needs no camera padding, boom clamp or stats.
  const point=new THREE.Vector3(),end=new THREE.Vector3(),hit=new THREE.Vector3();
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  function withinSegment(box,limitSq){
    return box.containsPoint(localRay.origin)||(localRay.intersectBox(box,hit)&&localRay.origin.distanceToSquared(hit)<=limitSq);
  }
  function canSee(camera,x,y,z){
    const origin=camera.position,length=origin.distanceTo(point.set(x,y,z));
    // Allow an icon to sit directly on the surface that anchors it.
    const stop=length-.12;
    if(!Number.isFinite(length)||stop<=camera.near)return true;
    for(const {entry,near} of candidatesFor(origin,point,length)){
      if(near>stop)break;
      const {geometry,material}=entry;
      const inverse=entry.inverse??=entry.matrix.clone().invert();
      localRay.set(origin,direction).applyMatrix4(inverse);
      // Transform both endpoints so the test also works for scaled instances.
      const scale=end.copy(point).applyMatrix4(inverse).distanceTo(localRay.origin)/length;
      const limitSq=(stop*scale)**2,nearSq=(camera.near*scale)**2;
      if(geometry.boundingBox&&!withinSegment(geometry.boundingBox,limitSq))continue;
      const {index,attributes:{position}}=geometry;
      for(const block of blocksFor(geometry)){
        if(Array.isArray(material)&&!solid(material[block.materialIndex]))continue;
        if(!withinSegment(block.bounds,limitSq))continue;
        for(let i=block.start;i+2<block.stop;i+=3){
          a.fromBufferAttribute(position,index?index.getX(i):i);
          b.fromBufferAttribute(position,index?index.getX(i+1):i+1);
          c.fromBufferAttribute(position,index?index.getX(i+2):i+2);
          if(!localRay.intersectTriangle(a,b,c,false,hit))continue;
          const d=localRay.origin.distanceToSquared(hit);
          if(d>nearSq&&d<limitSq)return false;
        }
      }
    }
    return true;
  }
  function distance(origin,destination,camera,verticalPadding=0){
    const length=origin.distanceTo(destination);if(length<.01)return length;
    const half=camera.near*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/camera.zoom;
    const w=half*camera.aspect,h=half+verticalPadding,padding=Math.hypot(w+.012,h+.012);
    const candidates=candidatesFor(origin,destination,length,padding);
    right.crossVectors(camera.up,direction).normalize();up.crossVectors(direction,right);
    cameraBasis.makeBasis(right,up,direction).setPosition(origin).invert();
    let closest=length,triangles=0,count=0,skipped=0;
    for(const {entry,near} of candidates){
      if(near>closest||!closest)break;
      if(count>=24||triangles>=140000){skipped++;continue;}
      const {geometry,material}=entry;
      const inverse=entry.inverse??=entry.matrix.clone().invert();
      localRay.set(origin,direction).applyMatrix4(inverse);
      const margin=padding*inverse.getMaxScaleOnAxis();
      if(geometry.boundingBox&&!localRay.intersectsBox(bounds.copy(geometry.boundingBox).expandByScalar(margin)))continue;
      toCamera.multiplyMatrices(cameraBasis,entry.matrix);
      let tested=false;
      for(const block of blocksFor(geometry)){
        if(Array.isArray(material)&&!solid(material[block.materialIndex]))continue;
        if(!localRay.intersectsBox(bounds.copy(block.bounds).expandByScalar(margin)))continue;
        const size=(block.stop-block.start)/3;
        if(triangles+size>140000){skipped++;break;}
        tested=true;triangles+=size;
        closest=sweep(geometry,block,toCamera,w+.012,h+.012,closest);
        if(!closest)break;
      }
      if(tested)count++;
    }
    lastStats={candidates:candidates.length,raycastMeshes:count,triangles,testedTriangles:triangles,skipped};
    return closest<length?Math.max(.025,closest-Math.min(.2,closest*.35)):length;
  }
  return {distance,canSee,getState:()=>({...lastStats,entries:entries.length})};
}

// OrbitControls owns its requested zoom and damping. Shorten the arm only
// while drawing so walls closer than minDistance never fight those limits.
export function createOrbitGuard(camera,controls){
  const saved=new THREE.Vector3(),pivot=new THREE.Vector3(),focusTarget=new THREE.Vector3();
  const direction=new THREE.Vector3(),start=new THREE.Vector3(),drawn=new THREE.Vector3();
  const last=new THREE.Vector3(),candidate=new THREE.Vector3(),endpoint=new THREE.Vector3();
  let source,guard,focused=false,chooseSide=false,applied=false,corrected=false,dirty=true;
  let projection='',length=0,safe=0,distance=0,sweeps=0;
  function restore(){
    if(!applied)return;
    camera.position.copy(saved);camera.updateMatrixWorld();applied=false;
  }
  function reset(){
    restore();dirty=true;focused=chooseSide=corrected=false;distance=length=safe=0;
  }
  function focus(){focused=chooseSide=dirty=true;focusTarget.copy(controls.target);}
  function clearance(axis){
    // Omit the contact patch of the floor, crate or wall holding the marker.
    // A sweep starting inside solid geometry has no usable clearance.
    const offset=Math.max(.8,camera.near+.3);
    start.copy(pivot).addScaledVector(axis,offset);
    endpoint.copy(pivot).addScaledVector(axis,length);
    const hit=guard.distance(start,endpoint,camera);sweeps++;
    return hit<=.025?0:Math.min(length,offset+hit);
  }
  function apply(meshes,dt){
    if(meshes!==source){source=meshes;guard=null;dirty=true;corrected=false;}
    const target=controls.target;
    if(focused&&focusTarget.distanceToSquared(target)>4)focused=chooseSide=false;
    length=camera.position.distanceTo(target);
    // A building between two distant endpoints shouldn't swallow a survey view.
    if(length>(focused?80:40)||length<=camera.near+1){
      dirty=true;corrected=focused=chooseSide=false;distance=safe=length;return false;
    }
    const lens=[camera.fov,camera.aspect,camera.near,camera.zoom].join('/');
    if(dirty||last.distanceToSquared(camera.position)>1e-10||pivot.distanceToSquared(target)>1e-10||lens!==projection){
      guard??=makeCameraGuard(meshes);
      pivot.copy(target);projection=lens;dirty=false;
      direction.subVectors(camera.position,pivot).normalize();
      safe=clearance(direction);
      // Only a new point focus may pick another azimuth, never a user drag.
      // Prefer the first side with room to see the object and its surroundings.
      if(chooseSide&&safe<2){
        candidate.copy(direction);
        if(Math.abs(candidate.y)>.99)candidate.set(0,.8,.6);
        for(let i=0;i<3&&safe<4;i++){
          candidate.applyAxisAngle(camera.up,Math.PI/2);
          const room=clearance(candidate);
          if(room>safe){safe=room;direction.copy(candidate);}
        }
        // In a narrow recess, try looking down from above the rim. Reject
        // candidates whose short initial sweep skipped an intervening ledge.
        if(safe>0&&safe<1.5){
          candidate.set(0,.99,Math.sqrt(1-.99**2));
          for(let i=0;i<4;i++){
            const room=clearance(candidate);
            if(room>=1.5&&room>safe){
              endpoint.copy(pivot).addScaledVector(candidate,room);
              if(guard.canSee({position:endpoint,near:.01},pivot.x,pivot.y,pivot.z)){
                safe=room;direction.copy(candidate);
              }
            }
            candidate.applyAxisAngle(camera.up,Math.PI/2);
          }
        }
        camera.position.copy(pivot).addScaledVector(direction,length);
        camera.lookAt(pivot);
      }
      chooseSide=false;last.copy(camera.position);
      if(!safe)safe=length;
    }
    // Move in immediately, ease out only when leaving an obstruction, and
    // snap the last few millimeters so the idle render loop can actually stop.
    distance=corrected&&safe>distance?safe-(safe-distance)*Math.exp(-14*dt):safe;
    const settling=safe-distance>.005;
    if(!settling)distance=safe;
    corrected=length-distance>.0001;
    if(corrected){
      saved.copy(camera.position);drawn.copy(pivot).addScaledVector(direction,distance);
      camera.position.copy(drawn);applied=true;
    }
    return settling;
  }
  return {reset,focus,apply,restore,get position(){return corrected?drawn.toArray():null;},
    getState:()=>({focused,corrected,distance,requested:length,safe,sweeps})};
}

// Resolve a button's icon and text to one control. A real pointer capture
// can outlive its initial target, so perform this hit test again on release.
function roamTarget(x,y,canvas){
  const node=document.elementFromPoint(x,y);
  if(node===canvas)return canvas;
  let control=node?.closest('button,summary,label,input,select,textarea,a[href]');
  if(control?.matches('label'))control=control.control;
  if(!control||control.closest('[inert],[aria-disabled="true"]')||control.matches(':disabled,input[type="hidden"]'))return null;
  return control;
}

// Pointer lock keeps dispatching real pointer events to the canvas. Track a
// temporary, viewport-relative pointer while Alt is held, with its hotspot
// at the tip. Keep it out of hit testing and out of the accessibility tree.
function makeRoamCursor(canvas){
  const ns='http://www.w3.org/2000/svg';
  const cursor=document.createElementNS(ns,'svg'),tip=document.createElementNS(ns,'path');
  cursor.id='roam-alt-cursor';
  cursor.setAttribute('aria-hidden','true');
  cursor.setAttribute('viewBox','0 0 24 28');
  cursor.style.cssText='position:fixed;top:0;left:0;width:24px;height:28px;pointer-events:none;z-index:2147483647;filter:drop-shadow(0 1px 2px #0009)';
  tip.setAttribute('d','M2 2 L21 15 L12.5 15.5 L8 24 Z');
  tip.setAttribute('stroke-linejoin','round');
  tip.setAttribute('stroke-width','2');
  tip.setAttribute('stroke','#162348');
  tip.setAttribute('fill','#ecfaff');
  cursor.append(tip);
  const rect=canvas.getBoundingClientRect();
  const point={x:rect.left+rect.width/2,y:rect.top+rect.height/2};
  function move(dx,dy){
    point.x=clamp(point.x+dx,0,window.innerWidth-1);
    point.y=clamp(point.y+dy,0,window.innerHeight-1);
    cursor.style.transform='translate3d('+(point.x-2)+'px,'+(point.y-2)+'px,0)';
  }
  let highlighted=null;
  function paint(target,pressed=false){
    const next=target===canvas?null:target?.closest('label')||target;
    if(highlighted!==next){
      highlighted?.removeAttribute('data-roam-alt');
      highlighted=next;
    }
    const action=pressed?'pressed':'hover';
    if(highlighted&&highlighted.dataset.roamAlt!==action)highlighted.dataset.roamAlt=action;
    const style=highlighted||pressed?action:'';
    if(cursor.dataset.action!==style)cursor.dataset.action=style;
  }
  function refresh(down=null){
    const target=roamTarget(point.x,point.y,canvas);
    paint(target,!!target&&(down===true||down===target));
    return target;
  }
  move(0,0);
  document.body.append(cursor);refresh();
  return {point,move,refresh,remove(){paint(null);cursor.remove();}};
}

/** Third-person local preview controller. All positions use the existing Three world space. */
export function createRoamController({scene,camera,canvas,controls,navigation=null,collisionMeshes=[],isCameraPassage=null,requestRender=()=>{},onChange=()=>{},onPoseChange=()=>{},onError=()=>{},onAltPoint=null}={}){
  if(!scene||!camera||!canvas||!controls)throw new Error('The roam controller needs scene, camera, canvas and orbit controls.');
  const explorer=makeExplorer();scene.add(explorer.root,explorer.shadow);
  const heldKeys=new Set(),touchActions=new Set(),position=new THREE.Vector3(),lookTarget=new THREE.Vector3(),desiredCamera=new THREE.Vector3(),cameraOffset=new THREE.Vector3(),movement=new THREE.Vector3();
  const forward=new THREE.Vector3(),right=new THREE.Vector3(),guardOrigin=new THREE.Vector3();
  let active=false,fastFlight=false,mode='run',snapshot=null,navLocation=null,yaw=0,pitch=.24,facing=0,gait=0,limbAmount=0,guardDistance=9,boomDistance=9;
  let pointerId=null,lastPointerX=0,lastPointerY=0,disposed=false,guard=null,grounded=false,lastReason=null,lastMoved=0;
  let landingOrigin=null,paused=null;
  let inputPaused=false,viewLocked=false,pendingLock=null;
  let cursor=null,pick=null;
  let poseRevision=0,guardRevision=-1,guardAspect=0;
  const followDistance=9,runSpeed=16,flySpeed=7,fastFlySpeed=16,eyeHeight=1.43;
  const navOptions={radius:.15,maxStep:.75};
  // Each cached section owns its static mesh list. Reuse its spatial index on
  // a return trip without keeping an evicted section or its geometry alive.
  const guards=new WeakMap();
  function guardFor(meshes){
    let value=guards.get(meshes);
    if(!value){
      value=makeCameraGuard(meshes);
      if(meshes)guards.set(meshes,value);
    }
    return value;
  }
  const notify=()=>onChange(getState());
  function result(ok,reason){return {ok,...(reason?{reason}:{}),mode,position:position.toArray()};}
  function releaseDrag(){
    if(pointerId===null)return;
    try{if(canvas.hasPointerCapture?.(pointerId))canvas.releasePointerCapture(pointerId);}catch{/* Capture may already be released. */}
    pointerId=null;
  }
  function endCursor(){
    cursor?.remove();cursor=null;pick=null;
  }
  function clearInput(){pick=null;cursor?.refresh();heldKeys.clear();touchActions.clear();releaseDrag();if(active)requestRender();}
  const ownsPointer=()=>document.pointerLockElement===canvas;
  function lockChanged(){
    const next=ownsPointer()&&active&&!inputPaused&&!disposed;
    if(ownsPointer()&&(!next||(!viewLocked&&!pendingLock))){document.exitPointerLock();return;}
    if(next===viewLocked)return;
    viewLocked=next;
    if(next){releaseDrag();pendingLock?.finish(true);}
    else{endCursor();clearInput();}
    notify();
  }
  function lockView(){
    if(!active||inputPaused||disposed||document.hidden||!canvas.requestPointerLock||!document.exitPointerLock)return Promise.resolve(false);
    if(viewLocked&&ownsPointer())return Promise.resolve(true);
    if(pendingLock)return pendingLock.promise;
    releaseDrag();
    // Some browsers signal success/error only via events. Others also return
    // a promise. Keep the gesture synchronous and settle each request once.
    let resolve;
    const promise=new Promise(done=>{resolve=done;});
    function finish(ok){
      if(pendingLock?.finish!==finish)return;
      document.removeEventListener('pointerlockerror',fail);
      pendingLock=null;resolve(ok);
    }
    const fail=()=>finish(false);
    pendingLock={promise,finish};
    document.addEventListener('pointerlockerror',fail);
    try{
      canvas.requestPointerLock()?.then(()=>{
        if(ownsPointer())lockChanged();
      },fail);
    }catch{fail();}
    return promise;
  }
  function unlockView(){
    endCursor();
    pendingLock?.finish(false);
    if(ownsPointer())document.exitPointerLock();
    if(viewLocked){viewLocked=false;clearInput();notify();}
  }
  function setPaused(value){
    if(!active||inputPaused===Boolean(value))return;
    inputPaused=Boolean(value);
    if(inputPaused){clearInput();unlockView();}
    notify();requestRender();
  }
  function blur(){clearInput();unlockView();}
  function mousemove(event){
    if(!viewLocked||!ownsPointer())return;
    if(cursor){
      cursor.move(event.movementX,event.movementY);
      if(pick&&Math.hypot(cursor.point.x-pick.x,cursor.point.y-pick.y)>6)pick=null;
      cursor.refresh(pick?.target);
    }else rotate(event.movementX,event.movementY);
  }
  function pressed(action){if(touchActions.has(action))return true;for(const code of heldKeys)if(KEY_ACTIONS[code]===action)return true;return false;}
  function setInput(action,down){if(action==='boost')action='fast';if(!ACTIONS.has(action)||!active||inputPaused)return false;if(action==='fast'){if(mode!=='fly')return false;fastFlight=Boolean(down);notify();requestRender();return true;}down?touchActions.add(action):touchActions.delete(action);requestRender();return true;}
  function rotate(dx,dy){if(!active||inputPaused||!Number.isFinite(dx)||!Number.isFinite(dy)||(!dx&&!dy))return;yaw-=dx*.004;pitch=clamp(pitch+dy*.004,-.3,1.08);poseRevision++;requestRender();}
  function setAvatarPosition(){
    explorer.root.position.copy(position);explorer.root.position.y+=.025;
    explorer.root.rotation.y=facing;
    onPoseChange(position.x,position.z,yaw,position.y);
  }
  function capture(){return {position:camera.position.clone(),quaternion:camera.quaternion.clone(),up:camera.up.clone(),fov:camera.fov,near:camera.near,far:camera.far,zoom:camera.zoom,target:controls.target.clone(),enabled:controls.enabled,enableDamping:controls.enableDamping};}
  function restore(){
    if(!snapshot)return;
    const reset=()=>{camera.position.copy(snapshot.position);camera.quaternion.copy(snapshot.quaternion);camera.up.copy(snapshot.up);camera.fov=snapshot.fov;camera.near=snapshot.near;camera.far=snapshot.far;camera.zoom=snapshot.zoom;camera.updateProjectionMatrix();controls.target.copy(snapshot.target);};
    // Flush OrbitControls' residual damping before restoring the exact saved view.
    controls.enableDamping=false;reset();controls.update();reset();controls.update();reset();controls.enableDamping=snapshot.enableDamping;controls.enabled=snapshot.enabled;camera.updateMatrixWorld(true);snapshot=null;
  }
  function groundAt(point,options){return navigation?.findGround?.({x:point.x,y:point.y,z:point.z},options)||null;}
  function enter(options={}){
    if(disposed)return result(false,'disposed');
    const requested=options.mode==='fly'?'fly':'run';
    if(active)return setMode(requested);
    if(options.resume&&paused){
      // Only this controller owns the pose and the lift camera limit. Reuse its
      // exact walkable polygon or flight altitude without resolving a new spawn.
      navLocation=paused.navLocation;fastFlight=paused.fastFlight;
    }else{
      const preferred=asPosition(options.position)||controls.target.clone();
      const start=navigation?.getSpawn?.({x:preferred.x,y:preferred.y,z:preferred.z})||null;
      if(requested==='run'&&!start){lastReason='navigation-unavailable';return result(false,lastReason);}
      const direction=camera.position.clone().sub(controls.target);yaw=Number.isFinite(options.heading)?options.heading:Math.atan2(direction.x,direction.z);pitch=Number.isFinite(options.pitch)?clamp(options.pitch,-.3,1.08):.24;facing=yaw;mode=requested;navLocation=start;fastFlight=false;
      if(start)position.copy(asPosition(start.position));else position.copy(preferred);
      if(mode==='fly')position.y+=options.inLift ? .45 : 1.5;
      landingOrigin=options.inLift ? position.clone() : null;
    }
    paused=null;snapshot=capture();controls.enabled=false;clearInput();
    grounded=mode==='run';lastReason=null;active=true;gait=0;limbAmount=0;
    if(!guard)guard=guardFor(collisionMeshes);
    explorer.root.visible=true;explorer.shadow.visible=grounded;camera.fov=58;camera.near=.08;camera.updateProjectionMatrix();setAvatarPosition();updateCamera(0,true);notify();requestRender();return result(true);
  }
  // Swap the world under the same avatar, camera and pointer-locked canvas.
  // A transfer requires the verified floor itself, never getSpawn's fallback.
  function switchSection(options={}){
    if(!active||disposed)return result(false,'inactive');
    const {navigation:next,collisionMeshes:meshes,walking=false,inLift=false}=options;
    if(typeof next?.findGround!=='function'||typeof next.move!=='function'||!Array.isArray(meshes))return result(false,'navigation-unavailable');
    const target=asPosition(options.position);
    if(!target||!target.toArray().every(Number.isFinite))return result(false,'invalid-position');
    const requested=options.mode??mode;
    if(requested!=='run'&&requested!=='fly')return result(false,'invalid-mode');
    if(walking&&(!grounded||requested!=='run'||inputPaused))return result(false,'inactive');
    const ground=next.findGround(target,{maxDrop:.01,maxRise:.01,radius:navOptions.radius});
    const landed=asPosition(ground?.position);
    if(!landed||target.distanceTo(landed)>.01)return result(false,'no-ground');
    const nextGuard=guardFor(meshes);

    navigation=next;collisionMeshes=meshes;guard=nextGuard;
    paused=null;inputPaused=false;mode=requested;grounded=mode==='run';
    fastFlight=!grounded&&Boolean(options.fastFlight);
    navLocation=grounded?ground:null;
    position.copy(landed);
    if(!grounded)position.y+=inLift ? .45 : 1.5;
    landingOrigin=inLift?position.clone():null;
    if(Number.isFinite(options.heading))yaw=options.heading;
    pitch=Number.isFinite(options.pitch)?clamp(options.pitch,-.3,1.08):walking?pitch:.24;
    if(!walking){
      clearInput();facing=yaw;gait=limbAmount=0;
      for(const limb of [...explorer.legs,...explorer.arms])limb.rotation.x=0;
      explorer.body.rotation.x=0;
    }
    lastReason=null;lastMoved=0;poseRevision++;
    explorer.shadow.visible=grounded;
    if(grounded)explorer.shadow.position.set(position.x,position.y+.035,position.z);
    updateCamera(0,!walking);setAvatarPosition();notify();requestRender();
    return result(true);
  }
  function exit({remember=false}={}){
    if(!active)return result(true);
    paused=remember?{navLocation,fastFlight}:null;
    unlockView();inputPaused=false;clearInput();active=false;fastFlight=false;navLocation=null;grounded=false;explorer.root.visible=false;explorer.shadow.visible=false;restore();lastReason=null;notify();requestRender();return result(true);
  }
  function setMode(next){
    if(next==='walk')next='run';
    if(next!=='run'&&next!=='fly')return result(false,'invalid-mode');
    if(!active)return enter({mode:next});
    if(mode===next)return result(true);
    if(next==='run'){
      const ground=groundAt(position,{maxDrop:1.8,maxRise:.3,radius:.15});
      if(!ground){lastReason=navigation?'no-ground':'navigation-unavailable';onError(lastReason);notify();return result(false,lastReason);}
      navLocation=ground;position.copy(asPosition(ground.position));grounded=true;
    }else{grounded=false;navLocation=null;}
    mode=next;clearInput();lastReason=null;poseRevision++;setAvatarPosition();updateCamera(0,true);notify();requestRender();return result(true);
  }
  function teleport(value,heading,inLift=false){
    const target=asPosition(value);if(!active||!target||!target.toArray().every(Number.isFinite))return result(false,'invalid-position');
    if(mode==='run'){const ground=groundAt(target,{maxDrop:1.8,maxRise:.3,radius:.15});if(!ground)return result(false,'no-ground');navLocation=ground;position.copy(asPosition(ground.position));}
    else position.copy(target);
    if(Number.isFinite(heading)){yaw=facing=heading;pitch=.24;}
    poseRevision++;landingOrigin=inLift ? position.clone() : null;clearInput();setAvatarPosition();updateCamera(0,true);notify();requestRender();return result(true);
  }
  function updateCamera(dt,instant=false){
    // Filter small vertical steps only. Planar motion, user rotation and
    // deliberate flight retain their exact response. Never filter the avatar.
    const previousY=lookTarget.y,eyeY=position.y+eyeHeight;
    let lag=instant||mode!=='run'?0:clamp((previousY-eyeY)*Math.exp(-26*dt),-.16,.16);
    if(Math.abs(lag)<.001)lag=0;
    lookTarget.set(position.x,eyeY+lag,position.z);
    cameraOffset.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
    if(instant||previousY!==lookTarget.y||guardRevision!==poseRevision||guardAspect!==camera.aspect){
      guardRevision=poseRevision;guardAspect=camera.aspect;
      // Include both the undamped and the displayed eye path in one sweep.
      // The lag projects onto the camera's local vertical and depth axes.
      const depth=Math.abs(lag*cameraOffset.y);
      guardOrigin.copy(lookTarget).addScaledVector(cameraOffset,-depth/2);
      guardOrigin.y-=lag/2;
      desiredCamera.copy(guardOrigin).addScaledVector(cameraOffset,followDistance+depth);
      const hit=guard.distance(guardOrigin,desiredCamera,camera,Math.abs(lag*Math.cos(pitch))/2);
      guardDistance=clamp(hit-depth,.025,followDistance);
      if(mode==='run'&&navLocation&&navigation?.move){
        // Navigation edges supplement the scene geometry for nearby walkable surfaces.
        const horizontal=Math.hypot(cameraOffset.x,cameraOffset.z),traceLength=Math.min(4,guardDistance*horizontal);
        if(horizontal>.01){
          const trace=navigation.move(navLocation,{x:cameraOffset.x/horizontal*traceLength,z:cameraOffset.z/horizontal*traceLength},{radius:.05,maxStep:.75,slide:false});
          if(trace?.blocked){
            // A walkable section boundary ends this navmesh but isn't a wall.
            // Ignore only its extra navigation cap, keeping the geometry sweep.
            const foot=trace.location?.position;
            const passage=foot&&isCameraPassage?.([foot.x,foot.y,foot.z],[cameraOffset.x/horizontal,cameraOffset.z/horizontal]);
            if(!passage)guardDistance=Math.min(guardDistance,Math.max(.7,(trace.movedDistance-.18)/horizontal));
          }
        }
      }
    }
    // After a map transfer the normal boom can extend through the back of a small lift.
    const limit=landingOrigin ? 3.95+position.distanceTo(landingOrigin) : followDistance;
    if(limit>=followDistance)landingOrigin=null;
    const distance=Math.min(limit,followDistance,guardDistance);
    // Interpolate only the boom length, never a chord across an untested corner.
    // Move in immediately, and extend smoothly as the obstruction moves away.
    if(instant||boomDistance>=distance)boomDistance=distance;
    else boomDistance+=(distance-boomDistance)*(1-Math.exp(-dt*9));
    if(distance-boomDistance<.005)boomDistance=distance;
    camera.position.copy(lookTarget).addScaledVector(cameraOffset,boomDistance);
    camera.lookAt(lookTarget);camera.updateMatrixWorld(true);controls.target.copy(lookTarget);
    explorer.root.visible=active&&boomDistance>.75;
    return lag!==0||boomDistance!==distance;
  }
  function update(dt=1/60){
    if(!active||inputPaused||disposed)return false;dt=Number.isFinite(dt)?clamp(dt,0,.05):0;
    const horizontal=(pressed('right')?1:0)-(pressed('left')?1:0),vertical=(pressed('forward')?1:0)-(pressed('backward')?1:0),lift=(pressed('up')?1:0)-(pressed('down')?1:0);
    forward.set(-Math.sin(yaw),0,-Math.cos(yaw));right.set(Math.cos(yaw),0,-Math.sin(yaw));movement.set(0,0,0).addScaledVector(forward,vertical).addScaledVector(right,horizontal);
    if(movement.lengthSq()>1)movement.normalize();
    if(mode==='fly')movement.y=lift;
    if(mode==='fly'&&movement.lengthSq()>1)movement.normalize();
    const speed=mode==='run'?runSpeed:(fastFlight?fastFlySpeed:flySpeed),inputMoving=movement.lengthSq()>0;
    movement.multiplyScalar(speed*dt);lastMoved=0;
    if(mode==='run'&&navLocation&&inputMoving){
      const moved=navigation.move(navLocation,{x:movement.x,z:movement.z},navOptions);
      if(moved?.location){navLocation=moved.location;const next=asPosition(navLocation.position);lastMoved=position.distanceTo(next);position.copy(next);grounded=true;}
    }else if(mode==='fly'&&inputMoving){
      const before=position.clone();position.add(movement);
      // Free flight has no invented wall physics. Do not let a downward step
      // slip just below a known nearby navigation floor, however.
      const floor=movement.y<0?groundAt(position,{maxDrop:.12,maxRise:-movement.y+.06,radius:0}):null;
      if(floor&&before.y>=floor.position.y-.02&&floor.position.y>position.y)position.y=floor.position.y;
      lastMoved=position.distanceTo(before);grounded=false;
    }
    if(lastMoved>0)poseRevision++;
    if(inputMoving&&Math.hypot(movement.x,movement.z)>.00001){const desired=Math.atan2(-movement.x,-movement.z);facing+=Math.atan2(Math.sin(desired-facing),Math.cos(desired-facing))*(1-Math.exp(-dt*14));}
    const targetAmount=mode==='run'&&lastMoved>.001?1:0;limbAmount+=(targetAmount-limbAmount)*(1-Math.exp(-dt*15));gait+=lastMoved*2.8;
    const swing=Math.sin(gait)*.55*limbAmount;
    explorer.legs[0].rotation.x=swing;explorer.legs[1].rotation.x=-swing;explorer.arms[0].rotation.x=-swing-(mode==='fly'?.2:0);explorer.arms[1].rotation.x=swing-(mode==='fly'?.2:0);explorer.body.rotation.x=mode==='fly'&&inputMoving?-.08:0;
    setAvatarPosition();
    if(mode==='run'){explorer.shadow.visible=true;explorer.shadow.position.set(position.x,position.y+.035,position.z);}else explorer.shadow.visible=false;
    const cameraMoving=updateCamera(dt);
    return inputMoving||cameraMoving||Math.abs(limbAmount-targetAmount)>.002;
  }
  function getState(){return {active,locked:viewLocked&&ownsPointer(),altCursor:!!cursor,paused:inputPaused,mode,fastFlight,position:position.toArray(),heading:yaw,pitch,grounded,avatarVisible:explorer.root.visible,navigationReady:Boolean(navigation),navigationPolygon:navLocation?.polygon??null,lastReason,input:[...new Set([...touchActions,...[...heldKeys].map(code=>KEY_ACTIONS[code])])],cameraDistance:camera.position.distanceTo(lookTarget),lastMoved,cameraGuard:guard?.getState()||null};}
  const altKey=event=>event.code==='AltLeft'||event.code==='AltRight';
  function cursorKeys(event){
    if(!cursor)return;
    if(event.key==='Escape'){
      event.preventDefault();event.stopImmediatePropagation();unlockView();
    }else if(event.metaKey||event.ctrlKey)endCursor();
  }
  function keydown(event){
    if(!active||inputPaused||event.defaultPrevented)return;
    if(editing(event.target)){clearInput();return;}
    if(altKey(event)&&viewLocked&&ownsPointer()&&!event.ctrlKey&&!event.metaKey){
      event.preventDefault();
      if(!cursor&&!event.repeat){clearInput();cursor=makeRoamCursor(canvas);}
      return;
    }
    if(event.altKey||event.metaKey||togglesFilter(event))return;
    const action=KEY_ACTIONS[event.code];if(!action)return;
    if(action==='fast'){if(mode==='fly'){event.preventDefault();if(!event.repeat)setInput('fast',!fastFlight);}return;}
    if(mode==='run'&&(action==='up'||action==='down'))return;
    event.preventDefault();if(!event.repeat&&!heldKeys.has(event.code)){heldKeys.add(event.code);requestRender();}
  }
  function keyup(event){
    if(altKey(event)){
      if(cursor)event.preventDefault();
      if(!event.altKey)endCursor();
    }
    if(heldKeys.delete(event.code)&&active){if(!editing(event.target)&&!togglesFilter(event))event.preventDefault();requestRender();}
  }
  function pointerdown(event){
    if(!active||inputPaused||pointerId!==null||!(event.pointerType==='touch'||event.button===0))return;
    if(event.ctrlKey||event.metaKey)return;
    event.preventDefault();
    // Cancelling pointerdown also prevents the browser from blurring the
    // search field. Hand keyboard input back to the player on a scene press.
    const focused=document.activeElement;
    if(editing(focused))focused.blur();
    if(event.pointerType==='mouse'&&(cursor||(!viewLocked&&event.altKey&&onAltPoint))){
      const x=cursor?.point.x??event.clientX,y=cursor?.point.y??event.clientY;
      const target=cursor?cursor.refresh(true):canvas;
      if(!target)return;
      pick={x,y,id:event.pointerId,target};
      if(!cursor)canvas.setPointerCapture?.(event.pointerId);
      return;
    }
    if(viewLocked||pendingLock||ownsPointer())return;
    pointerId=event.pointerId;lastPointerX=event.clientX;lastPointerY=event.clientY;canvas.setPointerCapture?.(pointerId);
  }
  function pointermove(event){
    if(!cursor&&pick&&pick.id===event.pointerId&&Math.hypot(event.clientX-pick.x,event.clientY-pick.y)>6)pick=null;
    if(!active||inputPaused||viewLocked||event.pointerId!==pointerId)return;
    event.preventDefault();rotate(event.clientX-lastPointerX,event.clientY-lastPointerY);
    lastPointerX=event.clientX;lastPointerY=event.clientY;
  }
  function pointerup(event){
    if(event.pointerId===pointerId)releaseDrag();
    if(!pick||pick.id!==event.pointerId)return;
    const {x,y,target}=pick;
    pick=null;
    if(event.type!=='pointerup'||event.button!==0||event.ctrlKey||event.metaKey||!event.altKey||!active||inputPaused){cursor?.refresh();return;}
    const current=cursor?cursor.refresh():roamTarget(event.clientX,event.clientY,canvas);
    if(!target||target!==current||!target.isConnected)return;
    if(!cursor&&Math.hypot(event.clientX-x,event.clientY-y)>6)return;
    if(target===canvas){onAltPoint?.(x,y);return;}
    if(!cursor||!ownsPointer())return;
    if(target.matches('select,textarea,input:not([type="checkbox"])')){
      unlockView();target.focus();
      if(target.matches('select'))try{target.showPicker?.();}catch{/* The user can now interact normally. */}
    }else{
      target.click();cursor?.refresh();
    }
  }
  function focus(event){
    if(editing(event.target))blur();
    else if(markerFilter(event.target)&&heldKeys.delete('Space'))requestRender();
  }
  const refreshCursor=()=>cursor?.refresh(pick?.target);
  const contextmenu=event=>{if(active&&!inputPaused)event.preventDefault();},visibility=()=>{if(document.hidden)blur();};
  const listeners=[
    [window,'keydown',cursorKeys,true],[window,'keydown',keydown],[window,'keyup',keyup],[window,'blur',blur],
    [document,'visibilitychange',visibility],[document,'focusin',focus],
    [document,'scroll',refreshCursor,true],[window,'resize',refreshCursor],
    [document,'pointerlockchange',lockChanged],[document,'mousemove',mousemove],
    [canvas,'pointerdown',pointerdown],[canvas,'pointermove',pointermove],[canvas,'pointerup',pointerup],
    [canvas,'pointercancel',pointerup],[canvas,'lostpointercapture',pointerup],[canvas,'contextmenu',contextmenu]
  ];
  for(const [target,type,listener,capture] of listeners)target.addEventListener(type,listener,capture);
  function dispose(){
    if(disposed)return;
    exit();disposed=true;
    for(const [target,type,listener,capture] of listeners)target.removeEventListener(type,listener,capture);
    scene.remove(explorer.root,explorer.shadow);explorer.dispose();
  }
  const canSee=(x,y,z)=>!active||!guard||guard.canSee(camera,x,y,z);
  return {get active(){return active;},get locked(){return viewLocked&&ownsPointer();},enter,exit,switchSection,setMode,update,getState,setInput,rotate,teleport,clearInput,lockView,unlockView,setPaused,canSee,dispose};
}
