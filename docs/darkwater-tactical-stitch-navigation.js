// Coordinates supplied to zoomBy are CSS client coordinates, before and after
// each gesture step. panBy receives scroll offsets, opposite the pointer motion.
export function createStitchNavigation({viewport,zoomBy,panBy,fit,onGestureChange}) {
  const win=viewport.ownerDocument.defaultView, listeners=new AbortController();
  const options={signal:listeners.signal}, active=new Map(), blockClicks=new Set(), taps=new Set();
  let dragging=false, blockLegacyClick=false, pinch=null, frame=0;
  const control=node=>node?.closest?.('a[href],button:not(:disabled)');
  function forgetTap(tap) {
    win.clearTimeout(tap.timer);taps.delete(tap);
  }
  function completeTap(tap) {
    if (tap.fired || !taps.has(tap)) return;
    if (!tap.target.isConnected || !viewport.contains(tap.target)) {forgetTap(tap);return;}
    win.clearTimeout(tap.timer);
    tap.fired=true;tap.timer=win.setTimeout(()=>forgetTap(tap),750);
    tap.target.click();
  }
  function awaitNativeClick(e,point) {
    // Chrome can suppress a tap immediately after a pan even on a stable link.
    // Native activation gets the first turn. Only recover a quick, stationary
    // tap whose physical release still hits the exact same enabled control.
    if (!e.isTrusted || point.type!=='touch' || !point.target || e.timeStamp-point.started>500 ||
        e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
        control(viewport.ownerDocument.elementFromPoint(e.clientX,e.clientY))!==point.target) return;
    const tap={id:e.pointerId,target:point.target,fired:false,timer:0};
    taps.add(tap);tap.timer=win.setTimeout(()=>completeTap(tap),40);
  }
  function measurePair() {
    const [a,b]=active.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(b.x-a.x,b.y-a.y)};
  }
  function flushPinch() {
    if (frame) win.cancelAnimationFrame(frame);
    frame=0;
    if (!pinch) return;
    const before=pinch,after=measurePair();pinch=after;
    if (before.x===after.x && before.y===after.y && before.distance===after.distance) return;
    zoomBy(before.distance>=2 && after.distance>=2 ? after.distance/before.distance : 1,before.x,before.y,after.x,after.y);
  }
  function capture(pointerId) {
    try {viewport.setPointerCapture(pointerId);} catch { /* Window listeners still track the pointer. */ }
  }
  function startDrag() {
    if (dragging) return;
    dragging=true;viewport.classList.add('panning');
    for (const id of active.keys()) capture(id);
  }
  function down(e) {
    // A new physical press (including Ctrl/Shift-click) never inherits the
    // compatibility click left pending by a completed drag.
    if (!active.size) {blockClicks.clear();blockLegacyClick=false;}
    if (e.button!==0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.target.closest?.('input,select,textarea,[contenteditable=true]')) return;
    if (e.target===viewport) {
      const rect=viewport.getBoundingClientRect(),x=e.clientX-rect.left-viewport.clientLeft,y=e.clientY-rect.top-viewport.clientTop;
      if (x<0 || x>=viewport.clientWidth || y<0 || y>=viewport.clientHeight) return;
    }
    const first=active.values().next().value;
    if (first && e.pointerType!==first.type) return;
    // Preserve the order of fast consecutive taps, including different pins.
    if (!first && e.pointerType==='touch') for (const tap of taps) completeTap(tap);
    if (listeners.signal.aborted) return;
    active.set(e.pointerId,{type:e.pointerType,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,
      target:control(e.target),started:e.timeStamp});
    if (!first) onGestureChange?.(true);
    // A single tap retains its native click target. Capture only once a drag
    // or a two-finger gesture is established.
    if (active.size>1) {
      if (active.size===2) pinch=measurePair();
      if (dragging) capture(e.pointerId);else startDrag();
    }
  }
  function move(e) {
    const point=active.get(e.pointerId);
    if (point && e.type==='pointermove' && e.pointerType!=='touch' && !(e.buttons&1)) {end(e);return;}
    if (!point || (point.x===e.clientX && point.y===e.clientY)) return;
    const oldX=point.x,oldY=point.y;point.x=e.clientX;point.y=e.clientY;
    if (active.size>1) {
      const [a,b]=active.values();
      if (point!==a && point!==b) return;
      // The two positions arrive in separate pointer events. Commit a single
      // midpoint per frame so stationary pinches do not wobble or hit an edge.
      if (!frame) frame=win.requestAnimationFrame(flushPinch);
    } else if (dragging) {
      panBy(oldX-point.x,oldY-point.y);
    } else {
      const dx=point.x-point.startX,dy=point.y-point.startY;
      if (Math.hypot(dx,dy)<(point.type==='touch'?7:5)) return;
      startDrag();panBy(-dx,-dy);
    }
    if (e.cancelable) e.preventDefault();
  }
  function end(e) {
    if (!active.has(e.pointerId)) return;
    if (e.type==='pointerup') move(e);
    flushPinch();
    if (dragging) {blockClicks.add(e.pointerId);blockLegacyClick=true;}
    else if (e.type==='pointerup' && active.size===1) awaitNativeClick(e,active.get(e.pointerId));
    active.delete(e.pointerId);
    pinch=active.size>1?measurePair():null;
    if (viewport.hasPointerCapture(e.pointerId)) viewport.releasePointerCapture(e.pointerId);
    if (!active.size) {dragging=false;viewport.classList.remove('panning');onGestureChange?.(false);}
  }
  function clear(notify=true) {
    for (const tap of taps) forgetTap(tap);
    const hadPointers=active.size>0;
    if (frame) win.cancelAnimationFrame(frame);
    frame=0;pinch=null;
    for (const id of active.keys()) {
      if (dragging) {blockClicks.add(id);blockLegacyClick=true;}
      if (viewport.hasPointerCapture(id)) viewport.releasePointerCapture(id);
    }
    active.clear();dragging=false;viewport.classList.remove('panning');
    if (notify && hadPointers) onGestureChange?.(false);
  }
  function click(e) {
    if (e.detail===0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const identified=typeof e.pointerId==='number' && e.pointerId>=0;
    if (e.isTrusted && (!e.pointerType || e.pointerType==='touch') && e.sourceCapabilities?.firesTouchEvents!==false) {
      const target=control(e.target);
      const tap=[...taps].find(t=>identified ? t.id===e.pointerId && (t.fired || t.target===target) : t.target===target);
      if (tap) {
        forgetTap(tap);
        if (tap.fired) {e.preventDefault();e.stopImmediatePropagation();}
        return;
      }
    }
    if (identified ? !blockClicks.has(e.pointerId) : !blockLegacyClick) return;
    blockClicks.delete(e.pointerId);blockLegacyClick=false;
    e.preventDefault();e.stopImmediatePropagation();
  }
  viewport.addEventListener('pointerdown',down,options);
  win.addEventListener('pointermove',move,{...options,passive:false});
  win.addEventListener('pointerup',end,options);
  win.addEventListener('pointercancel',end,options);
  viewport.addEventListener('lostpointercapture',e=>{
    // Taking capture away from the link under the first finger also dispatches
    // this event on that link. Only loss of the viewport's own capture ends it.
    if (e.target===viewport && !viewport.hasPointerCapture(e.pointerId)) end(e);
  },options);
  viewport.addEventListener('click',click,{...options,capture:true});
  viewport.addEventListener('contextmenu',()=>{
    for (const point of active.values()) point.target=null;
  },options);
  viewport.addEventListener('dragstart',e=>{
    if (active.size && e.target.closest?.('a,img')) e.preventDefault();
  },options);
  win.addEventListener('blur',()=>clear(),options);
  viewport.ownerDocument.addEventListener('visibilitychange',()=>{
    if (viewport.ownerDocument.hidden) clear();
  },options);
  viewport.addEventListener('wheel',e=>{
    if (!e.deltaY || e.altKey || e.metaKey || e.shiftKey || !e.cancelable) return;
    e.preventDefault();
    const unit=e.deltaMode===1?16:e.deltaMode===2?viewport.clientHeight:1;
    // Pinching on trackpads is commonly reported as small Ctrl+wheel deltas.
    const exponent=-e.deltaY*unit*(e.ctrlKey ? .012 : .0025);
    zoomBy(Math.exp(Math.max(-1.2,Math.min(1.2,exponent))),e.clientX,e.clientY);
  },{...options,passive:false});
  viewport.addEventListener('keydown',e=>{
    if (e.target!==viewport || e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || (e.shiftKey && e.key!=='+')) return;
    const rect=viewport.getBoundingClientRect(),cx=rect.left+viewport.clientLeft+viewport.clientWidth/2,cy=rect.top+viewport.clientTop+viewport.clientHeight/2;
    switch(e.key) {
      case '+': case '=': zoomBy(1.25,cx,cy);break;
      case '-': zoomBy(.8,cx,cy);break;
      case 'ArrowLeft': panBy(-60,0);break;
      case 'ArrowRight': panBy(60,0);break;
      case 'ArrowUp': panBy(0,-60);break;
      case 'ArrowDown': panBy(0,60);break;
      case 'Home': fit();break;
      default:return;
    }
    e.preventDefault();
  },options);
  return ()=>{listeners.abort();clear(false);blockClicks.clear();};
}
