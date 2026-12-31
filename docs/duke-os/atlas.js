import {theme,terrain,printPixels} from './survey.js?v=20261231-reel-1';

const bound=(x,low,high)=>Math.max(low,Math.min(high,x));
function ease(start,end,time){
  const t=bound((time-start)/(end-start),0,1);
  return t*t*(3-2*t);
}

// The shelf can preprint the maps, or a direct #maps visit can request them.
// Keep one worker for the three sheets and release it when the queue drains.
let prints;
function preparePrints(maps){
  if(prints)return prints;
  const ready=[];
  prints=maps.map((_,i)=>new Promise(resolve=>{ready[i]=resolve;}));
  let worker;
  function fallback(){
    worker?.terminate();
    ready.forEach(done=>done(null));
  }
  try{
    if(typeof OffscreenCanvas==='undefined')fallback();
    else{
      worker=new Worker(new URL('./survey.js?v=20261231-reel-1',import.meta.url),{type:'module'});
      worker.onerror=worker.onmessageerror=fallback;
      worker.onmessage=({data:{index,print}})=>{
        ready[index](print);
        if(index===maps.length-1)worker.terminate();
      };
      worker.postMessage(maps);
    }
  }catch{fallback();}
  return prints;
}
export function prepareAtlas(maps){
  setTimeout(()=>{if(!document.hidden)preparePrints(maps);},1200);
}

// All six panels have opaque paper. Reject empty or partial preprints before
// replacing the cover. The middle panels also contain the coloured relief.
function printed(pixels){
  if(!(pixels instanceof ImageData) || pixels.width!==1600 || pixels.height!==950)return false;
  const {data,width,height}=pixels;
  if(data.length!==width*height*4)return false;
  let ink=0;
  for(let y=16;y<height;y+=32)for(let x=16;x<width;x+=32){
    const pos=(y*width+x)*4;
    if(data[pos+3]!==255)return false;
    if(x>560 && x<1060 && y>160 && y<780 && data[pos+1]<160)ink++;
  }
  return ink>12;
}

// Build both halves outwards from the middle crease. Each panel begins at the
// previous panel's projected edge, even when their angles differ mid-unfold.
function pleat(slices,step,distance,arrival,spread){
  const angles=[],x=[0],z=[0];
  for(let k=0;k<3;k++){
    const closed=ease(.06,.98, distance+k*.09);
    const restingAngle=.32+k*.065;
    const rest=restingAngle+(.99-restingAngle)*closed;
    const lift=ease(.025+k*.095,.74+k*.115,arrival);
    const flat=ease(.025+k*.086,.53+k*.104,spread);
    const angle=(1.25+(rest-1.25)*lift)*(1-flat);
    const pitch=k%2?-angle:angle;
    angles.push(pitch);
    x.push(x[k]+step*Math.cos(pitch));
    z.push(z[k]-step*Math.sin(pitch));
  }
  const center=(2*z[1]+2*z[2]+z[3])/6;
  for(let k=0;k<3;k++){
    const shade=Math.min(1,Math.abs(angles[k])*.94).toFixed(3);
    for(const side of [-1,1]){
      const leaf=slices[side===1?3+k:2-k],edge=side===1?k:k+1;
      leaf.style.transform='translate3d('+side*x[edge]+'px,0,'+(z[edge]-center)+'px) rotateY('+side*angles[k]+'rad)';
      leaf.style.setProperty('--fold-shadow',shade);
    }
  }
}
const arrow='<svg class="ico"><use href="#i-next"/></svg>';
const num=i=>'0'+(i+1);
const title=(m,lang)=>lang==='en'?m.en:m.zh;

// Both rails accept small hand movements. Once a swipe starts, coming
// back to the starting point cancels it without turning it into a tap.
export function beginSlide(e,at,hit){
  const {clientX:x,clientY:y,pointerId}=e;
  const slop=e.pointerType==='touch'?16:12;
  let axis;
  return {
    pointerId,at,hit,
    read(event){
      const dx=x-event.clientX,dy=y-event.clientY;
      if(!axis&&Math.max(Math.abs(dx),Math.abs(dy))>slop)axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
      return axis==='x'?dx:axis==='y'?dy:null;
    }
  };
}

export function makeAtlas(host,maps,actions) {
  host.innerHTML='<div class="fold-area"><div class="sheet-center"></div></div>'+
    '<div class="atlas-caption"><div class="atlas-no"></div><div class="atlas-name" aria-live="polite"><h1></h1><p></p></div>'+
    '<button id="unfold"><i></i><span></span></button></div>'+
    '<nav class="atlas-nav"><button id="last-sheet">'+arrow+'</button><div></div><button id="next-sheet">'+arrow+'</button></nav>';
  const el=s=>host.querySelector(s);
  let index=0, current=0, target=0, velocity=0, active=false, reduce=false, lang;
  let drag, frame=0,last=0,openStart=0, tiltX=0,tiltY=0,tiltAimX=0,tiltAimY=0;
  const stage=el('.fold-area'),mount=el('.sheet-center'),prev=el('#last-sheet'),next=el('#next-sheet');
  const textures=preparePrints(maps);
  let entryIndex=0;
  const items=maps.map((map,i)=>{
    const solid=document.createElement('div');
    solid.className='paper-sheet';
    solid.dataset.index=i;
    solid.setAttribute('aria-hidden','true');
    const slices=[];
    for(let k=0;k<6;k++){
      const leaf=document.createElement('div');
      leaf.className='sheet-leaf';
      solid.append(leaf);slices.push(leaf);
    }
    mount.append(solid);
    const tab=document.createElement('button');
    tab.onclick=()=>select(i);
    el('.atlas-nav>div').append(tab);
    const draw=pixels=>{
      // Integer source boundaries keep the six panels contiguous without
      // stretching a GPU texture or depending on a worker-owned canvas.
      const panels=slices.map((_,k)=>{
        const left=Math.round(k*pixels.width/slices.length);
        const canvas=document.createElement('canvas');
        canvas.width=Math.round((k+1)*pixels.width/slices.length)-left;
        canvas.height=pixels.height;
        const context=canvas.getContext('2d',{willReadFrequently:true});
        const paint=()=>context.putImageData(pixels,-left,0,left,0,canvas.width,canvas.height);
        paint();
        canvas.addEventListener('contextrestored',paint);
        return canvas;
      });
      slices.forEach((leaf,k)=>{
        const canvas=panels[k],cover=leaf.firstChild;
        leaf.append(canvas);
        if(!cover)return;
        if(reduce || !active)cover.remove();
        else canvas.animate([{opacity:0},{opacity:1}],{duration:180}).onfinish=()=>cover.remove();
      });
    };
    const pending=setTimeout(()=>draw(printPixels(map,i)),0);
    textures[i].then(async print=>{
      if(!printed(print)){
        const land=await terrain(map.id);
        print=printPixels(map,i,land);
        if(!printed(print))throw new Error('Incomplete atlas print: '+map.id);
      }
      draw(print);
      clearTimeout(pending);
    }).catch(console.error);
    return {solid,slices,tab};
  });
  function display() {
    const map=maps[index], en=lang==='en';
    const colors=theme(map.id);
    host.style.setProperty('--zone',map.id==='darkwater'?'var(--blue)':colors.ink);
    el('.atlas-no').textContent=num(index);
    el('.atlas-name h1').textContent=en?colors.label:map.zh;
    el('.atlas-name p').textContent=en?map.zh:map.en.toUpperCase();
    el('#unfold span').textContent=en?'Open map':'展开地图';
    prev.disabled=index===0;next.disabled=index===maps.length-1;
    prev.setAttribute('aria-label',en?'Previous map':'上一张地图');
    next.setAttribute('aria-label',en?'Next map':'下一张地图');
    items.forEach(({tab},i)=>{
      tab.innerHTML='<span>'+num(i)+'</span><b>'+ (en?theme(maps[i].id).label:title(maps[i],lang))+'</b>';
      tab.setAttribute('aria-current',String(index===i));
    });
  }
  const mobileLayout=matchMedia('(max-aspect-ratio:9/10)');
  let arrivalStart=0,openingDuration=0,width=0;
  function ask(){if(!frame && active)frame=requestAnimationFrame(tick);}
  function tick(now) {
    frame=0;
    if(!active || (host.classList.contains('expanding') && !openStart))return;
    const dt=last?bound((now-last)/1000,0,.064):.016;
    last=now;
    if(!drag){
      // Critically damped, so a second click continues from the current pose.
      const f=openStart?20:15,err=current-target,slope=velocity+f*err,decay=Math.exp(-f*dt);
      current=target+(err+dt*slope)*decay;
      velocity=(velocity-slope*f*dt)*decay;
    }
    tiltX+=(tiltAimX-tiltX)*(1-Math.exp(-9*dt));
    tiltY+=(tiltAimY-tiltY)*(1-Math.exp(-9*dt));
    if(reduce){current=target;velocity=tiltX=tiltY=arrivalStart=0;}
    if(!width)width=mount.clientWidth;
    const mobile=mobileLayout.matches;
    const progress=openStart?(reduce?1:bound((now-openStart)/openingDuration,0,1)):0;
    const align=ease(0,.68,progress),depart=ease(.02,.48,progress);
    const zoom=ease(.4,1,progress);
    const fill=bound(Math.max(innerWidth*1.19,innerHeight*1.79)/width,1.6,3.35);
    const landing=arrivalStart?(now-arrivalStart)/740:2;
    if(landing>1.24)arrivalStart=0;
    items.forEach(({solid,slices},i)=>{
      const distance=i-current,abs=Math.abs(distance),far=ease(0,1,abs);
      const chosen=i===index,level=chosen?align:0,exit=chosen?0:depart;
      const arrive=bound(landing-Math.abs(i-entryIndex)*.095,0,1);
      const lift=1-ease(0,.87,arrive);
      const offset=distance*(mobile ? .79 : .84)+(current-1)*(mobile ? .015 : .16);
      const dx=(offset*(1-level)+Math.sign(i-index)*exit*.24-(chosen?zoom*.076*fill:0))*width;
      const dy=far*3+lift*6+exit*5+level*(mobile?14:8);
      const depth=-width*(far*.24+lift*.13+exit*.31);
      const rz=((mobile?-6:-5)+distance*7+tiltX*1.3-lift*5)*(1-level);
      const rx=(15+tiltY*4+lift*9)*(1-level);
      // Turn the side sheets towards the camera so the end folds stay legible.
      const facing=Math.atan2(-dx,(mobile?960:1450)-depth)*180/Math.PI;
      const ry=((-10+tiltX*5)*(1-far)+facing*far*.88)*(1-level)*(1-lift*.8);
      const scale=1-far*.16-lift*.08-exit*.1+level*.12+(chosen?zoom*(fill-1.12):0);
      solid.style.transform='translate3d('+dx+'px,'+dy+'vh,'+depth+'px) rotateZ('+rz+'deg) rotateX('+rx+'deg) rotateY('+ry+'deg) scale('+scale+')';
      // Opacity on the parent flattens preserve-3d in the middle of a turn.
      const visibility=(1-far*.55)*(1-exit)*ease(0,.2,arrive);
      solid.style.setProperty('--presence',visibility.toFixed(3));
      solid.style.zIndex=String(100-Math.round(far*80));
      if(visibility>0)pleat(slices,width/6,abs,arrive,chosen?progress:0);
    });
    if(progress>=1){
      // Keep the unfolded map visible while the next document loads.
      openStart=0;
      host.classList.add('awaiting-map');
      actions.open(index);
      return;
    }
    if(openStart || arrivalStart || !reduce && !drag &&
        Math.abs(velocity)+Math.abs(current-target)+Math.abs(tiltX-tiltAimX)+Math.abs(tiltY-tiltAimY)>.002)ask();
    else last=0;
  }
  function select(i,force=false) {
    if(host.classList.contains('expanding'))return;
    const dest=bound(i,0,items.length-1);
    const diff=dest-index;
    index=target=dest;
    if(diff || force) {
      actions.remember(index);display();
      if(diff)actions.sound();
      if(diff&&!reduce){
        const name=el('.atlas-name');
        name.getAnimations().forEach(a=>a.cancel());
        name.animate([{opacity:0,translate:(Math.sign(diff)*16)+'px 0'},{opacity:1,translate:'0 0'}],
          {duration:320,easing:'cubic-bezier(.2,.7,.2,1)'});
      }
    }
    ask();
  }
  function open() {
    if(host.classList.contains('expanding'))return;
    actions.sound(true);
    if(reduce){actions.open(index);return;}
    drag=null;
    openingDuration=760+Math.min(1,Math.abs(target-current))*110;
    openStart=performance.now();
    host.classList.add('expanding');ask();
  }
  prev.onclick=()=>select(index-1);
  next.onclick=()=>select(index+1);
  el('#unfold').onclick=open;
  stage.addEventListener('touchstart',e=>{
    if (e.touches.length===1 && e.cancelable) e.preventDefault();
  },{passive:false});
  stage.onpointerdown=e=>{
    if(!e.isPrimary){drag=null;select(index);return;}
    if(e.button || host.classList.contains('expanding'))return;
    drag=beginSlide(e,index,e.target.closest('.paper-sheet')?.dataset.index);
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove=e=>{
    if(!e.isPrimary || openStart)return;
    if(!drag){
      if(e.pointerType==='mouse'){tiltAimX=e.clientX/innerWidth*2-1;tiltAimY=e.clientY/innerHeight*2-1;ask();}
      return;
    }
    if(e.pointerId!==drag.pointerId)return;
    const delta=drag.read(e);
    if(delta===null)return;
    if(!reduce) current=bound(drag.at+delta/(mount.clientWidth*.72),0,items.length-1);
    velocity=0;ask();
  };
  stage.onpointerleave=()=>{tiltAimX=tiltAimY=0;ask();};
  stage.onpointerup=e=>{
    if(!drag||e.pointerId!==drag.pointerId)return;
    const {at,hit}=drag,delta=drag.read(e);
    drag=null;
    if(at!==index){ask();return;}
    if(delta!==null){
      select(Math.abs(delta)>=28?at+Math.sign(delta):at);
      return;
    }
    const released=document.elementFromPoint(e.clientX,e.clientY)?.closest('.paper-sheet')?.dataset.index;
    if(hit!=null && hit===released)Number(hit)===index?open():select(Number(hit));
    else ask();
  };
  stage.onpointercancel=stage.onlostpointercapture=e=>{
    if(drag?.pointerId===e.pointerId){drag=null;select(index);}
  };
  let lastWheel=-Infinity,sum=0;
  host.addEventListener('wheel',e=>{
    if(e.ctrlKey || e.metaKey)return;
    e.preventDefault();
    const now=performance.now();
    if(now-lastWheel<325)return;
    sum+=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode?32:1);
    if(Math.abs(sum)>24){select(index+Math.sign(sum));lastWheel=now;sum=0;}
  },{passive:false});
  const observer=new ResizeObserver(([entry])=>{width=entry.contentRect.width;ask();});
  observer.observe(mount);
  return {
    show(i,language,lessMotion) {
      const entering=!active;
      lang=language;reduce=lessMotion;active=true;velocity=0;
      index=target=current=bound(i,0,items.length-1);
      last=openStart=arrivalStart=0;drag=null;
      host.classList.remove('expanding','awaiting-map');
      if(entering){
        entryIndex=index;
        tiltAimX=tiltAimY=tiltX=tiltY=0;
        arrivalStart=reduce?0:performance.now();
      }
      display();ask();
    },
    hide(){
      host.classList.remove('expanding','awaiting-map');
      active=false;drag=null;cancelAnimationFrame(frame);
      frame=last=openStart=arrivalStart=0;
    },
    motion(v){reduce=v;ask();},refresh:ask,
    selected:()=>index,restore(i){index=i;},
    key(e){
      if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp','Home','End'].includes(e.key)){
        e.preventDefault();
        select(e.key==='Home'?0:e.key==='End'?2:index+(['ArrowRight','ArrowDown'].includes(e.key)?1:-1));
      }else if(e.key==='Enter' && e.target===document.body)open();
    }
  };
}
