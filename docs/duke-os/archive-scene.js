// Recompose the archive in place. All cards, tab panels, filters and media stay native.
(() => {
  const $=s=>document.querySelector(s);
  const main=$('.agents-main'), directory=$('.agent-directory'),grid=$('#agent-grid');
  const media=$('#agent-version-media'), detail=$('#agent-dialog'),hero=$('#agent-dialog-hero');
  const toggle=$('#agent-filter-toggle'),filters=$('#agent-filter-options');
  const arrow='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12H21M13 4L21 12L13 20" stroke="currentColor" stroke-width="2.6"/></svg>';
  const en=()=>document.documentElement.lang.startsWith('en');
  const t=(zh,english)=>en()?english:zh;
  const pad=n=>String(n).padStart(2,'0');
  const make=(tag,cls,html)=>{
    const node=document.createElement(tag);
    node.className=cls;
    node.dataset.i18nSkip='';
    if(html)node.innerHTML=html;
    return node;
  };
  const poster=make('article','file-preview',
    '<div class="file-print"><div class="file-visual"></div>'+
    '<div class="file-serial"></div><div class="file-rank"></div></div>'+
    '<div class="file-body"><div class="file-meta"></div><h2 class="file-name"></h2>'+
    '<div class="file-specs"></div><div class="file-actions"><button type="button" class="file-open"></button>'+
    '<div class="file-turn"><button type="button">'+arrow+'</button><strong></strong><button type="button">'+arrow+'</button></div></div></div>');
  main.prepend(poster);
  const label=make('span','file-label','03');
  label.setAttribute('aria-hidden','true');
  $('#agents-title').before(label);
  const art=$('.file-visual'),readout=$('.file-body'),open=$('.file-open');
  const next=$('.file-turn button:last-child'),prev=$('.file-turn button:first-child');
  const foot=make('div','file-foot');
  main.append(foot);
  if(media)foot.append(media);
  const credits=$('.agents-footer');
  if(credits)foot.append(credits);
  foot.removeAttribute('data-i18n-skip');
  const tune=make('span','file-tune','<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><path d="M2 7h6m4 0h10M2 17h10m4 0h6"/><circle cx="10" cy="7" r="2.5"/><circle cx="14" cy="17" r="2.5"/></svg>');
  toggle.prepend(tune);
  const detailPicture=make('div','file-dossier-art');
  detail.prepend(detailPicture);
  const closeMedia=make('button','file-media-close','×');
  closeMedia.type='button';
  media.append(closeMedia);
  closeMedia.onclick=()=>{media.open=false;media.querySelector('summary').focus();};
  let data,current=-1,activeId='1601',raf=0;
  let figures={};
  // Horizontal focal points on the original transparent portraits. Weapons,
  // capes and companions can push the agent far off the image midpoint.
  const portraitX={
    1011:69,1021:60,1031:75,1041:53,1051:39,1061:59,1071:58,
    1111:52,1121:39,1131:60,1141:53,1151:60,1161:56,1171:58,1181:54,1191:62,
    1201:53,1211:41,1221:34,1241:52,1251:52,1261:49,1271:55,1281:39,1291:62,
    1301:26,1311:44,1321:58,1331:63,1341:39,1351:44,1361:44,1371:58,1381:48,1391:33,
    1401:44,1411:55,1421:47,1441:47,1451:37,1461:54,1471:47,1481:47,1491:56,
    1501:54,1511:68,1521:59,1531:53,1541:48,1551:56,1561:54,1571:40,1581:51,1591:32,
    1601:57,1611:65,1621:48,1631:55,1641:34,1661:56
  };
  // Keep heads near the top edge visible on short, wide screens. For poses
  // with tall weapons or an umbrella, use some of the extra crop above.
  const portraitY={1041:10,1191:6,1241:8,1281:20,1331:31,1351:29,1391:25,1411:28,1491:10,1531:10,1571:14,1611:10};
  const original=item=>item&&figures[item.id]?{...item,portrait:figures[item.id].src}:item;
  const cards=()=>Array.from(grid.children);
  const posed=()=>data?.rows[current];
  function choose(i,force=false){
    if(!data||!force&&current===i)return;
    const item=data.rows[i];
    current=i;
    activeId=item?.id;
    poster.classList.toggle('file-missing',!item);
    for(const [j,child] of cards().entries())child.classList.toggle('file-chosen',i===j);
    poster.toggleAttribute('data-preview',!!item?.officialPreview);
    const id=figures[item?.id] && item.id;
    art.style.setProperty('--file-center',(portraitX[id] ?? 50)+'%');
    art.style.setProperty('--file-crop',(portraitY[id] ?? 0)+'%');
    data.showArt(art,original(item));
    if(!item){
      poster.style.removeProperty('--agent-color');
      return;
    }
    const localized=k=>en()?item[k+'En']||window.DUKE_I18N.t(item[k]):item[k];
    const card=grid.children[i],rank=card.dataset.rank;
    poster.style.setProperty('--agent-color',card.style.getPropertyValue('--agent-color')||'#8791c9');
    $('.file-rank').textContent=rank||'';
    $('.file-serial').textContent='No. '+(item.beta?.id||item.id);
    $('.file-meta').textContent=localized('faction')||t('代理人档案','Agent archive');
    const name=localized('name')||item.englishName;
    $('.file-name').textContent=name;
    $('.file-name').classList.toggle('file-long',name.length>(en()?13:6));
    $('.file-name').classList.toggle('file-extra',name.length>(en()?23:10));
    const facts=$('.file-specs');
    facts.replaceChildren();
    const version=item.officialPreview?t('官方预告','Preview'):item.introducedVersion?.replace(/\.0$/,'')||'—';
    for(const [key,value] of [[t('属性','Attribute'),localized('element')],[t('特性','Specialty'),localized('specialty')],[t('版本','Version'),version]]){
      const unit=make('div','file-pair');
      const heading=make('span',''),val=make('b','');
      heading.textContent=key;val.textContent=value||'—';
      unit.append(heading,val);facts.append(unit);
    }
    $('.file-turn strong').textContent=pad(i+1)+' / '+pad(data.rows.length);
    prev.disabled=i<=0;next.disabled=i===data.rows.length-1;
    if(!force&&!document.documentElement.hasAttribute('data-reduced')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      readout.getAnimations().forEach(a=>a.cancel());
      readout.animate([{opacity:.72,translate:'4px 0'},{opacity:1,translate:'0'}],{duration:210,easing:'ease-out'});
    }
  }
  function follow(step){
    const i=current+step;
    if(!data.rows[i])return;
    choose(i);
    grid.children[i].scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function refresh(){
    data=grid.archiveSelection;
    if(!data)return;
    for(const field of filters.querySelectorAll('select'))field.classList.toggle('file-set',!!field.value);
    const stored=data.rows.findIndex(row=>row.id===activeId);
    choose(stored>=0?stored:0,true);
    grid.scrollTop=0;
    // Keep the newest previews visible at the start of a fresh list.
  }
  function localize(){
    prev.setAttribute('aria-label',t('预览上一位','Preview previous agent'));
    next.setAttribute('aria-label',t('预览下一位','Preview next agent'));
    open.textContent=t('查看档案','Open dossier');
    closeMedia.setAttribute('aria-label',t('关闭素材','Close media'));
    if(data)choose(current,true);
  }
  grid.addEventListener('duke:roster',refresh);
  grid.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse'||!data)return;
    const card=e.target.closest('.agent-card');
    if(!card||card.contains(e.relatedTarget))return;
    clearTimeout(raf);
    raf=setTimeout(()=>{if(card.matches(':hover')&&card.isConnected)choose(cards().indexOf(card));},74);
  });
  grid.addEventListener('focusin',e=>{const card=e.target.closest('.agent-card');if(card&&data)choose(cards().indexOf(card));});
  grid.addEventListener('keydown',e=>{
    const i=cards().indexOf(e.target.closest('.agent-card'));
    if(i<0)return;
    const line=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const move={ArrowLeft:-1,ArrowRight:1,ArrowUp:-line,ArrowDown:line}[e.key];
    if(move){e.preventDefault();grid.children[i+move]?.focus();}
  });
  prev.onclick=()=>follow(-1);
  next.onclick=()=>follow(1);
  open.onclick=()=>grid.children[current]?.click();
  art.onclick=open.onclick;
  function filterState(){
    directory.classList.toggle('file-filtering',toggle.getAttribute('aria-expanded')==='true');
  }
  new MutationObserver(filterState).observe(toggle,{attributes:true,attributeFilter:['aria-expanded']});
  filterState();
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('dialog[open],:popover-open'))return;
    if(media.open)closeMedia.click();
    else if(directory.classList.contains('file-filtering')){toggle.click();toggle.focus();}
  });
  function syncDetail(){
    if(!data)return;
    if(!detail.open){data.showArt(detailPicture,null);return;}
    const id=window.agentArchive?.getState().selected||new URLSearchParams(location.hash.slice(1)).get('agent');
    const i=data.rows.findIndex(row=>row.id===String(id));
    if(i>=0&&activeId!==id)choose(i);
    // A shared URL can name an agent outside the current search results.
    const row=original(i>=0?posed():data.findById(id));
    data.showArt(detailPicture,row?.officialPreview&&row.cardPortrait?{...row,portrait:row.cardPortrait}:row);
    detailPicture.hidden=false;
  }
  new MutationObserver(syncDetail).observe(hero,{childList:true});
  new MutationObserver(syncDetail).observe(detail,{attributes:true,attributeFilter:['open']});
  window.addEventListener('dukelanguagechange',localize);
  window.addEventListener('pageshow',e=>{if(e.persisted){localize();syncDetail();}});
  localize();
  refresh();
  fetch('agent-portraits.json').then(r=>r.json()).then(manifest=>{
    figures=manifest.images||{};
    if(data)choose(current,true);
    if(detail.open)syncDetail();
  }).catch(()=>{}); // Native archive artwork remains available offline.
})();
