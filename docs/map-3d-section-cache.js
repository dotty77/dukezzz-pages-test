import {loadMapScene} from './map-3d-loader.js?v=20261223-continuity-1';

// The culling pass swaps two subtrees, so a single traversal only sees half
// the GPU objects. Geometry and textures are shared inside a section.
function releaseGroup(group){
  group.removeFromParent();
  const meshes=new Set(group.userData.collisionMeshes);
  const collect=object=>{if(object.isMesh)meshes.add(object);};
  for(const enabled of [true,false]){
    group.userData.setRoamCulling?.(enabled);
    group.traverse(collect);
  }
  const resources=new Set();
  for(const mesh of meshes){
    if(mesh.isInstancedMesh)resources.add(mesh);
    resources.add(mesh.geometry);
    for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
      if(resources.has(material))continue;
      resources.add(material);
      for(const value of Object.values(material))if(value?.isTexture)resources.add(value);
    }
  }
  for(const resource of resources)resource.dispose();
}

// Keep just the visible section and one previous or approaching section.
// Preparing a new neighbour never removes the visible group. Only activate()
// promotes it, once the caller has checked the landing and changed the scene.
export function createSectionCache({renderer,url,load,onRender}){
  const slots=new Map();
  let current;
  function remove(slot,reason){
    if(slots.get(slot.id)!==slot)return;
    slots.delete(slot.id);
    slot.controller?.abort(reason);
    if(slot.entry.group)releaseGroup(slot.entry.group);
  }
  function prime(id,entry){
    if(current)throw new Error('The first map is already registered.');
    entry.finished=Promise.resolve(entry);
    current={id,entry,ready:entry.finished,complete:true};
    slots.set(id,current);
  }
  function get(id,timeoutMs=10000,prepared){
    const cached=slots.get(id);
    if(cached)return cached.ready;
    if(!current||!/^layer\d{2}-\d$/.test(id))return Promise.reject(new Error('Unknown section'));
    for(const other of slots.values())if(other!==current)remove(other);

    const controller=new AbortController(),{signal}=controller;
    const entry={stats:null,failedTextures:[]};
    const slot={id,entry,controller};
    slots.set(id,slot);

    // Let the player through when both geometry and navigation are ready.
    // Texture jobs continue in the background without changing the loading UI.
    const geometry=new Promise((resolve,reject)=>{
      entry.finished=loadMapScene(url(id),{
        renderer,signal,
        onGeometry(group,manifest){
          entry.group=group;
          if(manifest.mapId!=='darkwater'||manifest.layerId!==id)
            throw new Error('Unexpected map section');
          entry.manifest=manifest;
          resolve();
        },
        onRender(){if(current===slot)onRender?.();}
      }).then(result=>{
        if(signal.aborted)return null;
        Object.assign(entry,result);
        return entry;
      },error=>{reject(error);return null;});
    });
    const timeout=setTimeout(()=>controller.abort(new DOMException('Section timed out','TimeoutError')),timeoutMs);
    const cancelled=new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
    const metadata=Promise.resolve().then(()=>{
      signal.throwIfAborted();
      return load(id,signal,prepared);
    });
    slot.ready=Promise.race([Promise.all([geometry,metadata]),cancelled])
      .then(([,extra])=>{
        signal.throwIfAborted();
        slot.complete=true;
        return Object.assign(entry,extra);
      })
      .catch(error=>{remove(slot,error);throw error;})
      .finally(()=>clearTimeout(timeout));
    return slot.ready;
  }
  function activate(id){
    const slot=slots.get(id);
    if(!slot?.complete)return false;
    current=slot;
    return true;
  }
  function cancelPending(id){
    const slot=slots.get(id);
    if(slot&&!slot.complete)remove(slot);
  }
  function dispose(){
    current=null;
    for(const slot of slots.values())remove(slot);
  }
  return {get,prime,activate,cancelPending,has:id=>slots.has(id),dispose};
}
