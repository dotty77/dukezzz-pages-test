// Local, opt-in UI sounds shared by the shelf and its tools. Browser playback
// permission is per document and is independent of the saved preference.
(() => {
  'use strict';
  const key='duke-os-audio';
  const Context=window.AudioContext||window.webkitAudioContext;
  const hint=document.getElementById('sound-hint');
  const playing=new Set();
  let enabled=false,ctx,pending,lastResume=-Infinity;
  function stop(){
    pending=null;
    if(hint)hint.hidden=true;
    for(const source of playing)source.stop();
    playing.clear();
  }
  function restore(){
    try{enabled=localStorage.getItem(key)==='true';}catch{}
    if(!enabled)stop();
  }
  function setEnabled(value){
    enabled=!!value;
    try{localStorage.setItem(key,String(enabled));}catch{}
    if(enabled)play();
    else stop();
  }

  // A pair of short filtered noise bursts for the latch and plastic stops.
  function tick(deep){
    const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.11),ctx.sampleRate);
    const noise=buffer.getChannelData(0);
    for(let i=0;i<noise.length;i++)noise[i]=Math.random()*2-1;
    for(const [delay,hz,amp] of [[0,2400,.14],[deep ? .09 : .035,deep ? 390 : 740,.31]]){
      const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      src.buffer=buffer;
      filter.type='lowpass';
      filter.frequency.value=hz;
      const start=ctx.currentTime+delay;
      gain.gain.setValueAtTime(amp,start);
      gain.gain.exponentialRampToValueAtTime(.0001,start+(deep ? .11 : .066));
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.onended=()=>playing.delete(src);
      src.start(start);
      playing.add(src);
    }
  }
  function ready(){
    if(ctx?.state!=='running')return;
    if(hint)hint.hidden=true;
    const last=pending;
    pending=null;
    if(last&&enabled&&!document.hidden&&performance.now()-last.time<160)tick(last.deep);
  }
  function prepare(gesture){
    if(!enabled||!Context||document.hidden)return;
    try{
      if(!ctx||ctx.state==='closed'){
        ctx=new Context();
        lastResume=-Infinity;
        ctx.onstatechange=ready;
      }
      if(ctx.state==='running')ready();
      else if(gesture&&performance.now()-lastResume>40){
        // Pointer, click and control callbacks can all run in the same gesture.
        lastResume=performance.now();
        ctx.resume().then(ready,()=>{pending=null;});
      }
    }catch{pending=null;} // An unavailable output device must not block navigation.
  }
  function play(deep=false){
    if(!enabled||document.hidden)return;
    const activated=navigator.userActivation?.hasBeenActive!==false;
    prepare(activated);
    if(ctx?.state==='running')tick(deep);
    // A wheel alone might not unlock Web Audio. Never enqueue inaudible
    // sources or play those earlier wheel ticks after a later click.
    else if(ctx&&activated)pending={deep,time:performance.now()};
    else if(ctx&&hint)hint.hidden=false;
  }
  function unlock(e){
    if(!e.isTrusted||e.repeat||ctx?.state==='running')return;
    if(e.type==='pointerdown'&&e.pointerType!=='mouse')return;
    if(e.type==='pointerup'&&e.pointerType==='mouse')return;
    prepare(true);
  }
  for(const event of ['pointerdown','pointerup','keydown','click']){
    document.addEventListener(event,unlock,{capture:true,passive:true});
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',e=>{if(e.persisted)restore();});
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null)restore();});
  restore();
  window.dukeSound={get enabled(){return enabled;},setEnabled,play};
})();
