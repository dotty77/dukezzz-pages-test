import {theme,terrain,printSheet} from './survey.js?v=20261230-os-1';

const bound=(x,low,high)=>Math.max(low,Math.min(high,x));
export function prepareAtlas(maps){
  // Warm the cards one at a time, letting the first WebGL animation finish first.
  const queue=maps.slice();
  function idle(){
    if(!queue.length||document.hidden)return;
    terrain(queue.shift().id).then(()=>setTimeout(idle,180)).catch(console.error);
  }
  setTimeout(idle,1200);
}
const arrow='<svg class="ico"><use href="#i-next"/></svg>';
const num=i=>'0'+(i+1);
const title=(m,lang)=>lang==='en'?m.en:m.zh;

export function makeAtlas(host,maps,actions) {
  host.innerHTML='<div class="fold-area"><div class="sheet-center"></div></div>'+
    '<div class="atlas-caption"><div class="atlas-no"></div><div class="atlas-name" aria-live="polite"><h1></h1><p></p></div>'+
    '<button id="unfold"><i></i><span></span></button></div>'+
    '<nav class="atlas-nav"><button id="last-sheet">'+arrow+'</button><div></div><button id="next-sheet">'+arrow+'</button></nav>';
  const el=s=>host.querySelector(s);
  let index=0, current=0, target=0, velocity=0, active=false, reduce=false, lang;
  let drag, frame=0,last=0,openStart=0, tiltX=0,tiltY=0,tiltAimX=0,tiltAimY=0;
  const stage=el('.fold-area'),mount=el('.sheet-center'),prev=el('#last-sheet'),next=el('#next-sheet');
  const items=maps.map((map,i)=>{
    const solid=document.createElement('div');
    solid.className='paper-sheet';
    solid.dataset.index=i;
    solid.setAttribute('aria-hidden','true');
    const slices=[];
    for(let k=0;k<6;k++){
      const leaf=document.createElement('div');
      leaf.className='sheet-leaf';
      const canvas=document.createElement('canvas');
      canvas.width=269;canvas.height=950;
      leaf.append(canvas);solid.append(leaf);slices.push(leaf);
    }
    mount.append(solid);
    const tab=document.createElement('button');
    tab.onclick=()=>select(i);
    el('.atlas-nav>div').append(tab);
    const draw=land=>{
      const texture=printSheet(map,i,land);
      slices.forEach((leaf,k)=>{
        const c=leaf.firstChild.getContext('2d');
        c.drawImage(texture,k*1600/6,0,1600/6,950,0,0,269,950);
      });
    };
    draw();
    terrain(map.id).then(draw).catch(console.error);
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
  function ask(){if(!frame && active)frame=requestAnimationFrame(tick);}
  function tick(now) {
    frame=0;
    const dt=last?Math.min(.048,(now-last)/1000):.016;
    last=now;
    if(!drag) {
      const f=17,err=current-target, slope=velocity+f*err;
      current=target+(err+dt*slope)*Math.exp(-f*dt);
      velocity=(velocity-slope*f*dt)*Math.exp(-f*dt);
    }
    tiltX+=(tiltAimX-tiltX)*(1-Math.exp(-9*dt));
    tiltY+=(tiltAimY-tiltY)*(1-Math.exp(-9*dt));
    const progress=openStart?bound((now-openStart)/565,0,1):0;
    const spread=progress**2*(3-2*progress);
    if(reduce){current=target;velocity=tiltX=tiltY=0;}
    const width=mount.clientWidth, mobile=matchMedia('(max-aspect-ratio:9/10)').matches;
    items.forEach(({solid,slices},i)=>{
      const distance=i-current, far=Math.min(1,Math.abs(distance));
      const fold=(.49+.55*far)*(1-spread);
      // Meeting edges share both X and Z. Adjacent paper panels have opposite normals.
      const stride=width/6*Math.cos(fold), crest=width/6*Math.sin(fold);
      const dx=(distance*(mobile ? .704 : .84)+(current-1)*(mobile ? .044 : .16))*width;
      const rz=((mobile?-6:-5)+distance*7+tiltX*1.3)*(1-spread);
      const scale=1-far*.16+spread*(mobile?1.45:1.13);
      solid.style.transform='translate3d('+dx+'px,'+(far*3+spread*7)+'vh,'+(-far*width*.24)+'px) '+
        'rotateZ('+rz+'deg) rotateX('+((16+tiltY*4)*(1-spread))+'deg) rotateY('+((-11+tiltX*5-distance*9)*(1-spread))+'deg) scale('+scale+')';
      solid.style.opacity=1-far*(.57+.43*spread);
      solid.style.zIndex=String(100-Math.round(far*80));
      solid.style.setProperty('--fold-shadow',fold.toFixed(3));
      slices.forEach((leaf,k)=>{
        const side=(k%2)*2-1;
        leaf.style.transform='translate3d('+((k-3)*stride)+'px,0,'+(side*crest*.5)+'px) rotateY('+(side*fold)+'rad)';
      });
    });
    if(progress>=1) {openStart=0;actions.open(index);return;}
    if(openStart || !reduce && !drag && (Math.abs(velocity)+Math.abs(current-target)+Math.abs(tiltX-tiltAimX)+Math.abs(tiltY-tiltAimY)>.002)) ask();
    else last=0;
  }
  function select(i,force=false) {
    if(openStart)return;
    const dest=bound(i,0,2);
    const diff=dest-index;
    index=target=dest;
    if(diff || force) {
      actions.remember(index);display();
      if(diff)actions.sound();
      if(diff&&!reduce)el('.atlas-name').animate([{opacity:0,translate:(diff*16)+'px 0'},{opacity:1,translate:'0 0'}],{duration:330});
    }
    ask();
  }
  function open() {
    if(openStart)return;
    actions.sound(true);
    if(reduce){actions.open(index);return;}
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
    if(e.button || !e.isPrimary || openStart)return;
    drag={x:e.clientX,y:e.clientY,at:index,hit:e.target.closest('.paper-sheet')?.dataset.index};
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove=e=>{
    if(!e.isPrimary)return;
    if(!drag){
      if(e.pointerType==='mouse'){tiltAimX=e.clientX/innerWidth*2-1;tiltAimY=e.clientY/innerHeight*2-1;ask();}
      return;
    }
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.delta=Math.abs(dx)>Math.abs(dy)?dx:dy;
    if(!reduce) current=bound(drag.at-drag.delta/(mount.clientWidth*.72),0,2);
    velocity=0;ask();
  };
  stage.onpointerleave=()=>{tiltAimX=tiltAimY=0;ask();};
  stage.onpointerup=e=>{
    if(!drag||!e.isPrimary)return;
    const {delta=0,at,hit}=drag;drag=null;
    if(Math.abs(delta)>28) select(at-Math.sign(delta));
    else if(Math.abs(delta)<9 && hit!=null) Number(hit)===index?open():select(Number(hit));
    else select(at);
  };
  stage.onlostpointercapture=()=>{if(drag){drag=null;select(index);}};
  let lastWheel=-Infinity,sum=0;
  host.addEventListener('wheel',e=>{
    if(e.ctrlKey || e.metaKey)return;
    e.preventDefault();
    const now=performance.now();
    if(now-lastWheel<325)return;
    sum+=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode?32:1);
    if(Math.abs(sum)>24){select(index+Math.sign(sum));lastWheel=now;sum=0;}
  },{passive:false});
  const observer=new ResizeObserver(ask);
  observer.observe(mount);
  return {
    show(i,language,lessMotion) {
      lang=language;reduce=lessMotion;active=true;velocity=0;index=target=current=bound(i,0,2);
      host.classList.remove('expanding');
      display();ask();
      if(!reduce)mount.animate([{opacity:0,translate:'0 8vh'},{opacity:1,translate:'none'}],{duration:540,easing:'cubic-bezier(.16,.82,.2,1)'});
    },
    hide(){active=false;drag=null;cancelAnimationFrame(frame);frame=last=openStart=0;},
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
