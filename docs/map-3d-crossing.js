import {neighborOf,seamHint,seamIntent,seamLanding,encodeSeam,decodeSeam} from './map-3d-seams.js?v=20261223-continuity-1';

function direction({heading,input}) {
  const f=Number(input.includes('forward'))-Number(input.includes('backward'));
  const s=Number(input.includes('right'))-Number(input.includes('left'));
  const length=Math.hypot(f,s);
  if(!length)return null;
  const sin=Math.sin(heading),cos=Math.cos(heading);
  return [(s*cos-f*sin)/length,(-f*cos-s*sin)/length];
}

export {seamIntent};
export function seamArrival(id,nav,params,walking=false){
  const route=decodeSeam(id,params.get('seam'));
  const position=route&&seamLanding(nav,route,walking);
  const heading=Number(params.get('yaw')),pitch=Number(params.get('pitch')??.24);
  if(!position||!Number.isFinite(heading)||!Number.isFinite(pitch))return null;
  return {position,heading:Math.atan2(Math.sin(heading),Math.cos(heading)),pitch:Math.min(1.08,Math.max(-.3,pitch)),seam:true};
}

export function createCrossing({id,roam,nav,layers,loadNeighbor,translate:t}){
  const target=neighborOf(id);
  if(!target)return null;
  const hint=document.createElement('div');
  hint.id='roam-crossing';hint.hidden=true;
  hint.setAttribute('role','status');
  document.getElementById('roam-panel').prepend(hint);
  let previous=null,adjacent=null,loading=false,failed=false,leaving=false;
  function message(text=''){
    if(hint.textContent!==text)hint.textContent=text;
    if(hint.hidden!==!text)hint.hidden=!text;
  }
  function clear(){previous=null;failed=false;message();}
  function reset(){leaving=false;clear();}
  const onShow=e=>{
    if(!e.persisted)return;
    reset();
    const current=roam.getState();
    if(current.active)update(...current.position);
  };
  window.addEventListener('pageshow',onShow);
  // Never move from a promise callback. After a slow read the player may
  // have let go, changed direction, opened a map, or started flying.
  async function checkNeighbor(){
    loading=true;
    try{adjacent=await loadNeighbor(target);}
    catch{failed=true;}
    finally{loading=false;}
  }
  function update(x,y,z){
    if(leaving)return;
    const pos=[x,y,z],edge=seamHint(id,pos);
    if(!edge){if(previous||!hint.hidden)clear();return;}
    const pose=roam.getState();
    if(!pose.active||!pose.grounded||pose.paused||pose.altCursor||pose.mode!=='run')return clear();
    const dir=direction(pose);
    const intent=dir&&seamIntent(id,pos,dir,previous);
    previous=pos;
    if(!dir)failed=false;
    const label=layers.label(target,document.documentElement.lang);
    // Start preparing geometry on approach, never on idle or parallel movement.
    if(!adjacent&&!loading&&!failed&&dir){
      const ahead=seamHint(id,[x+dir[0]*.12,y,z+dir[1]*.12]);
      if(intent||ahead&&ahead.distance<edge.distance-.015)void checkNeighbor();
    }
    if(!intent)return message(t('步行可达 · ','Walk to · ')+label);
    if(loading)return message(t('正在确认通路 · ','Checking path · ')+label);
    if(failed)return message(t('通路加载失败，松开后再试','Path unavailable. Release and retry.'));
    // Verify the saved token in both sections, including the history entry.
    const token=encodeSeam(intent);
    const out=decodeSeam(target,token),back=decodeSeam(id,token);
    if(!out||!back||!seamLanding(adjacent,out)||!seamLanding(nav,back))
      return message(t('靠近通道中间再试','Move toward the middle of the passage'));
    leaving=true;
    // The switch resolves outside the movement tick and retains held input.
    layers.crossSection(target,token,pose).then(reason=>{
      if(reason){leaving=false;adjacent=null;failed=true;}
    });
  }
  function dispose(){
    window.removeEventListener('pageshow',onShow);
    hint.remove();
  }
  return {update,reset,dispose};
}
