// Keep the entry aligned with the selected 2D map, including direct map links.
(() => {
  const entry = document.querySelector('.map-3d-entry');
  if (!entry) return;
  const update = () => {
    const selected = window.atlas?.state.map || new URLSearchParams(location.search).get('map');
    const map = ['suburbs','darkwater'].includes(selected) ? selected : 'janus';
    const url = new URL(`${map}-3d.html`, location.href);
    url.searchParams.set('v', '20261202-map-layers');
    if (map === 'darkwater') url.searchParams.set('layer', window.darkwaterAtlas.selected);
    const lang = new URLSearchParams(location.search).get('lang');
    if (lang === 'en' || lang === 'zh-CN') url.searchParams.set('lang', lang);
    entry.href = url.href;
  };
  window.addEventListener('atlasmapchange', update);
  document.getElementById('dw-atlas-layer')?.addEventListener('change', update);
  window.addEventListener('atlasready', update);
  window.addEventListener('dukelanguagechange', update);
  update();
})();

// Embedded outdoor route planner. The 3D host projects the player once while
// movement is paused. Only marker IDs can be sent back to request a landing.
(() => {
  const url=new URL(location.href), map=url.searchParams.get('map');
  if(parent===window||url.searchParams.get('roam')!=='1'||!['janus','suburbs'].includes(map))return;
  const host=window.frameElement;
  if(host?.id!=='roam-tactical-frame'||host.dataset.mapId!==map||parent.location.origin!==location.origin)return;
  const pose=host.dataset.pose?.split(',').map(Number);
  if(pose?.length!==3||!pose.every(Number.isFinite))return;
  const [x,y,bearing]=pose;
  const atlas=window.atlas,stage=document.getElementById('map-stage');
  atlas.roamMap=map;
  const t=(zh,en)=>document.documentElement.lang==='en'?en:zh;
  const send=payload=>parent.postMessage({type:'duke:roam',...payload},location.origin);
  url.searchParams.delete('roam');
  history.replaceState(history.state,'',url);
  document.body.classList.add('roam-planner');
  const marker=document.createElement('div'),arrow=document.createElement('i'),locate=document.createElement('button');
  marker.id='roam-position';marker.hidden=true;
  marker.role='img';marker.ariaLabel=t('我的位置','My position');
  marker.append(arrow);
  locate.type='button';locate.id='roam-locate';
  locate.textContent=t('我的位置','Locate me');
  locate.onclick=()=>{if(atlas.state.ready)atlas.focusPoint({x,y});};
  stage.append(marker,locate);
  atlas.paintRoam=()=>{
    if(atlas.state.map!==map){marker.hidden=true;return;}
    const pos=atlas.project({x,y});
    marker.hidden=pos.x<0||pos.y<0||pos.x>atlas.state.w||pos.y>atlas.state.h;
    marker.style.left=pos.x+'px';
    marker.style.top=pos.y+'px';
    arrow.style.transform='rotate('+(bearing+atlas.state.rotation*180/Math.PI)+'deg)';
  };
  if(atlas.state.ready)atlas.resize();
  // The detail panel is rebuilt on each visit, observation and list change.
  // Keep unsaved notes in this frame only, never in the shared saved record.
  const drafts=new Map();
  document.getElementById('detail').addEventListener('input',({target})=>{
    if(target.id!=='point-note'||atlas.state.map!==map)return;
    const id=atlas.state.selected;
    if(target.value===(atlas.personal.notes[id]||''))drafts.delete(id);
    else drafts.set(id,target.value);
  });
  atlas.onRoamNoteSaved=id=>drafts.delete(id);
  let pinChanged=null;
  window.dukeRoamCanLeave=()=>{
    const editing=document.querySelector('#new-point-dialog[open],#map-restore-dialog[open]')||
      pinChanged?.()||drafts.size;
    return !editing||confirm(t('离开路线规划会丢弃未保存的修改，仍要离开吗？','Leave the route planner and discard unsaved edits?'));
  };
  function guardPin(e){
    if(pinChanged?.()&&!confirm(t('丢弃这个标记未保存的修改？','Discard unsaved edits to this marker?'))){
      e.preventDefault();e.stopImmediatePropagation();
    }
  }
  document.getElementById('map-marker-dialog').addEventListener('cancel',guardPin);
  document.getElementById('map-marker-cancel').addEventListener('click',guardPin,true);
  // The site directory would navigate away inside the embedded planner.
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='k'&&
       !e.target.closest?.('input,textarea,select,[contenteditable=true]'))e.preventDefault();
  },true);
  let pending=null;
  function jumpButton(key,personal=false){
    const button=document.createElement('button');
    button.type='button';button.id=personal?'roam-pin-jump':'roam-jump';button.className='primary-button';
    button.dataset.id=key;
    button.textContent=t('传送到附近','Teleport nearby');
    button.onclick=()=>{
      if(pending||atlas.state.map!==map||!window.dukeRoamCanLeave())return;
      pending=button;button.disabled=true;
      send({action:'jump',layer:map,id:key});
    };
    return button;
  }
  atlas.onRoamEdit=(id,changed)=>{
    pinChanged=changed;
    document.getElementById('roam-pin-jump')?.remove();
    if(id)document.getElementById('map-marker-space').after(jumpButton('personal:'+id,true));
  };
  window.addEventListener('atlasselection',({detail})=>{
    const point=detail?.point;
    if(!point?.id||detail.map!==map||point.personal)return;
    const note=document.getElementById('point-note');
    if(note&&drafts.has(point.id)){
      note.value=drafts.get(point.id);
      note.closest('details').open=true;
    }
    document.querySelector('#detail .detail-title')?.after(jumpButton(point.id));
  });
  window.addEventListener('message',event=>{
    const msg=event.data;
    if(!pending||event.origin!==location.origin||event.source!==parent||msg?.type!=='duke:roam'||
        msg.action!=='failed'||msg.id!==pending.dataset.id)return;
    pending.disabled=false;
    pending.textContent=msg.reason==='hidden'?t('请先恢复显示','Restore this marker first'):
      t('没有可用落点','No safe landing');
    pending=null;
  });
  window.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.repeat||
      e.target.closest?.('input,textarea,select,[contenteditable=true]')||document.querySelector('dialog[open]'))return;
    if(e.code==='KeyM'||e.key==='Escape'){e.preventDefault();send({action:'close'});}
  });
})();
