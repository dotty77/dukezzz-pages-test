// A short radius alone would allow travel through a wall or from another floor.
// Check the avatar's route to the lip or apron, independent of camera occlusion.
export function canReachPipe(nav,stop,x,y,z) {
  const feet=nav.findGround({x,y,z},{maxDrop:2.6,maxRise:2.6});
  return !!feet && [stop.landing,stop.point.position].some(([tx,ty,tz])=>{
    if(Math.abs(ty-y)>2.6 || Math.hypot(tx-x,tz-z)>3.4)return false;
    const path=nav.move(feet,{x:tx-x,z:tz-z},{slide:false});
    return !path.blocked && Math.abs(path.location.position.y-ty)<.25;
  });
}

// Outer pipes are section-local navigation aids, separate from collected points.
export function createPipeIcons({outer,roam,state,layers,hide,nav,translate:t,nearest,interact,locate}) {
  if(!outer.size)return {project(){},reachable:()=>false,enabled:()=>false};
  const host=document.createElement('div');
  host.className='roam-pipe-layer';
  host.hidden=true;
  document.getElementById('marker-layer').after(host);

  let last;
  function reachable(stop,x,y,z) {
    if(last?.stop===stop && x===last.x && y===last.y && z===last.z)return last.ok;
    const ok=canReachPipe(nav,stop,x,y,z);
    last={stop,x,y,z,ok};
    return ok;
  }

  const enabled=()=>roam.active && state.sceneReady && state.types.has('door') &&
    state.layers.has('config') && state.statuses.has('conditional') &&
    (state.floor==='all'||state.floor==='2') && !state.query;
  const icons=[];
  for(const stop of outer.values()){
    const {code,point,exits:[end]}=stop;
    const button=document.createElement('button'),glyph=document.createElement('span');
    const route=document.createElement('b'),details=document.createElement('small');
    button.type='button';button.className='roam-pipe';button.hidden=true;
    button.dataset.pipe=point.id;
    glyph.setAttribute('aria-hidden','true');
    glyph.textContent='⇄';
    route.textContent=code+' → '+end.code;
    button.append(glyph,route,details);
    button.onclick=()=>{
      if(!enabled() || host.hidden || button.hidden || hide(point) || roam.getState().paused)return;
      if(nearest()===stop && button.classList.contains('in-range'))interact();
      else locate(point.id);
    };
    host.append(button);
    icons.push({stop,button,details});
  }

  // Use the existing marker render pass. No timer or animation loop of our own.
  let projected,previous;
  function project(camera,width,height,useSight,changed=true) {
    if(!enabled()){
      if(!host.hidden)host.hidden=true;
      return;
    }
    const near=nearest();
    if(!host.hidden && !changed && previous===near)return;
    host.hidden=false;
    previous=near;
    projected??=camera.position.clone();
    const [x,y,z]=roam.getState().position;
    for(const icon of icons){
      const {stop,button,details}=icon,{point,exits:[end]}=stop;
      const close=near===stop;
      if(hide(point)){if(!button.hidden)button.hidden=true;continue;}
      // On arrival the camera can sit inside the rim. Use its walkable apron
      // as an alternate anchor for the nearby action, never a screen-edge pin.
      let anchor=null;
      for(const target of close?[point.position,stop.landing]:[point.position]){
        projected.set(target[0],target[1]+1.46,target[2]);
        if(camera.position.distanceToSquared(projected)<.4)continue;
        projected.project(camera);
        if(Math.max(Math.abs(projected.x),Math.abs(projected.y),Math.abs(projected.z))>1)continue;
        if(useSight){
          if(icon.target!==target || icon.eye.distanceToSquared(camera.position)>.09){
            icon.visible=roam.canSee(target[0],target[1]+1.46,target[2]);
            icon.eye??=camera.position.clone();
            icon.eye.copy(camera.position);
            icon.target=target;
          }
          if(!icon.visible)continue;
        }
        anchor=target;break;
      }
      if(!anchor){if(!button.hidden)button.hidden=true;continue;}
      let u=(1+projected.x)*width/2, v=(1-projected.y)*height/2;
      // Leave room for the character and the bottom F prompt.
      if(close && Math.abs(u-width/2)<100 && Math.abs(v-height/2)<120){
        u=width/2+Math.min(125,width*.28);
        v=height/2-12;
      }
      const left=Math.round(Math.max(62,Math.min(width-62,u)));
      const top=Math.round(Math.max(26,Math.min(height-26,v)));
      if(icon.left!==left || icon.top!==top){
        button.style.transform='translate3d('+left+'px,'+top+'px,0)';
        icon.left=left;icon.top=top;
      }
      const [px,py,pz]=point.position, distance=Math.hypot(x-px,y-py,z-pz);
      const meters=(distance<10?distance.toFixed(1):Math.round(distance))+' m';
      const action=close?t('穿过','Travel'):t('定位','Locate');
      const text=meters+' · '+action;
      if(details.textContent!==text)details.textContent=text;
      const destination=end.code+(stop.layer===end.layer?'':' · '+layers.label(end.layer,state.language));
      const label=t('大型外管 ','Outer pipe ')+stop.code+' → '+destination+' · '+meters+' · '+
        (close?t('穿过外管 (F)','Take pipe (F)'):t('在探索地图上定位入口','Locate entrance on map'));
      if(button.title!==label){button.title=label;button.setAttribute('aria-label',label);}
      button.classList.toggle('in-range',close);
      button.hidden=false;
    }
  }
  return {project,reachable,enabled,dispose:()=>host.remove()};
}
