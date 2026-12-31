/* Mounted around the actual map tools. Map projection, hits, progress, route
   editing and all persistence remain owned by their original controllers. */
(() => {
  'use strict';
  const root = document.documentElement;
  const page = root.dataset.page;
  const $ = selector => document.querySelector(selector);
  const body = document.body;
  const inViewer = window !== window.parent && window.frameElement?.id === 'roam-tactical-frame';
  const maps = {
    janus: ['01', '雅努斯幻境', 'Janus Illusion'],
    suburbs: ['02', '城郊幻境', 'Suburbs Illusion'],
    darkwater: ['03', '黑水基地', 'Darkwater Research Center']
  };
  const icon = name => {
    const paths = {
      search:'<circle cx="10" cy="10" r="6.7"/><path d="m15.2 15.2 5.5 5.5"/>',
      down:'<path d="m5 9 7 7 7-7"/>',
      drawer:'<path d="M4 5h16M4 12h16M4 19h16M8 3v4M16 10v4M9 17v4"/>'
    };
    return '<svg class="scene-icon" aria-hidden="true" viewBox="0 0 24 24">'+paths[name]+'</svg>';
  };
  const en = () => root.lang.startsWith('en');
  const text = (zh, english) => en() ? english : zh;
  const make = (tag, name, content='') => {
    const node = document.createElement(tag);
    node.className = name;
    if (tag === 'button') node.type = 'button';
    node.innerHTML = content;
    return node;
  };
  const motion = () => !root.hasAttribute('data-reduced') && !matchMedia('(prefers-reduced-motion:reduce)').matches;
  function listenLang(update) {
    new MutationObserver(update).observe(root,{attributes:true,attributeFilter:['lang']});
    window.addEventListener('dukelanguagechange',update);
  }


  const isMobile=()=>innerWidth<760||innerWidth/innerHeight<.92;
  // The survey paper stays in screen space. In the tactical view keep the
  // original WebGL canvas first for the point, drawing and export controllers.
  function mountBackdrop(host,source,nightOnly=false){
    const bg=make('canvas','scene-grid');
    bg.setAttribute('aria-hidden','true');
    if(nightOnly)host.append(bg);else host.prepend(bg);
    source.then(({grid,contour})=>{
      function backdrop(){
        bg.hidden=nightOnly&&root.dataset.theme!=='dark';
        if(bg.hidden)return;
        const w=innerWidth,h=innerHeight,ratio=Math.min(2,devicePixelRatio);
        bg.width=w*ratio;bg.height=h*ratio;
        const c=bg.getContext('2d');
        c.scale(ratio,ratio);
        const ink=root.dataset.theme==='dark'?'#ddd9ed':'#454249';
        grid(c,w,h,isMobile()?32:42,ink);
        c.globalAlpha=.82;
        contour(c,w*1.01,h*.77,w*.26,.57,ink);
        contour(c,w*.05,h*.81,w*.19,-.73,ink);
        c.fillStyle=ink+'7b';c.font='bold 10px monospace';
        for(let y=126;y<h-60;y+=126)c.fillText(String.fromCharCode(64+y/126),10,y);
        for(let x=168;x<w-30;x+=168)c.fillText(String(x/168).padStart(2,'0'),x,h-8);
      }
      backdrop();window.addEventListener('resize',backdrop);
      new MutationObserver(backdrop).observe(root,{attributes:true,attributeFilter:['data-theme']});
    }).catch(()=>{bg.hidden=true;});
  }

  // The folded sheet and map use exactly the same registered relief and
  // contours. Its full uncropped area is the atlas' normalized image space.
  function createPrintLayer(atlas) {
    const source=import('./survey.js?v=20261231-reel-1');
    const canvas=$('#map-canvas'), ctx=canvas.getContext('2d');
    const paint=ctx.drawImage.bind(ctx);
    const cache=new WeakMap();
    const button=make('button','scene-print');
    button.id='scene-reference';
    button.dataset.i18nSkip='';
    $('#map-view-options').append(button);
    const update=()=>{button.textContent=text('原始底图','Original map');};
    listenLang(update);update();
    let original=false;
    button.setAttribute('aria-pressed','false');
    button.onclick=()=>{
      original=!original;
      button.setAttribute('aria-pressed',String(original));
      atlas.draw();
    };
    // Only the live viewport uses the printed sheet. The source image, clean
    // map, evidence viewer and export contexts are never replaced or changed.
    ctx.drawImage=(image,...args)=>{
      const sheet=cache.get(image);
      paint(sheet && !original && !window.mapTools?.clean ? sheet : image,...args);
    };
    const field=$('#map-stage');
    mountBackdrop($('.workspace'),source);
    const names=make('div','scene-districts');
    names.dataset.i18nSkip='';
    field.append(names);
    const areas={
      street:['六昏街','Six Dusk Street'],construction:['白鸽工地','Dove Street Construction Site'],
      lumina:['光映中心','Lumina Square'],highway:['风蚀公路','Windworn Highway'],
      town:['野人镇','Bunless Bae Town'],beach:['绮梦沙滩','Fantasy Beach'],warehouse:['巴哈姆特仓库','Bahamut Warehouse']
    };
    let previous='';
    function districts() {
      const s=atlas.state;
      const printed=cache.has(s.images[s.map==='janus'?7:8])&&!original&&!window.mapTools?.clean;
      const key=[s.map,s.zoom,s.tx,s.ty,s.rotation,s.w,s.h,s.selected,printed,s.hit.length,root.lang].join(':');
      if(previous===key)return;
      previous=key;
      names.replaceChildren();
      if(!printed||s.zoom>2.25||s.selected)return;
      const small=isMobile(),placed=[], W=s.w,H=s.h;
      const points=atlas.allPoints();
      for(const [id,labels] of Object.entries(areas)){
        const items=points.filter(p=>p.region===id);
        if(items.length<4)continue;
        const mean=k=>items.reduce((v,p)=>v+p[k],0)/items.length;
        const origin=atlas.project({x:mean('x'),y:mean('y')});
        if(origin.x<0||origin.x>W||origin.y<0||origin.y>H)continue;
        const region=labels[Number(en())];
        const hw=region.length*(en()?3.8:8)+10,hh=small?11:14;
        let slot;
        search:for(const r of (small?[44,64,88,112]:[72,97,120,140,170])){
          for(const [a,b] of [[0,1],[0,-1],[1,.64],[-1,-.64],[-1,.64],[1,-.64],[1,0],[-1,0]]){
            const x=origin.x+a*r,y=origin.y+b*r;
            if(x-hw<14||x+hw>W-(small?15:94)||y<(small?135:30)||y>H-30)continue;
            if(small?x+hw>W-64 && y>H-260:x-hw<W*.25 && y<235)continue;
            if(s.hit.some(g=>Math.abs(g.q.x-x)<hw+16&&Math.abs(g.q.y-y)<hh+14))continue;
            if(placed.some(l=>Math.abs(l.x-x)<hw+l.hw+10&&Math.abs(l.y-y)<40))continue;
            slot={x,y,hw};break search;
          }
        }
        if(!slot)continue;
        placed.push(slot);
        const tag=make('span','mm-district'),line=make('i','');
        tag.style.left=slot.x+'px';tag.style.top=slot.y+'px';
        tag.textContent=region;
        line.style.width=Math.hypot(origin.x-slot.x,origin.y-slot.y)+'px';
        line.style.transform='rotate('+Math.atan2(origin.y-slot.y,origin.x-slot.x)+'rad)';
        tag.append(line);names.append(tag);
      }
    }
    new MutationObserver(districts).observe($('#visible-count'),{childList:true});
    listenLang(districts);
    return async zone=>{
      const image=atlas.state.images[zone==='janus'?7:8];
      if(!image)return;
      const pending=!cache.has(image);
      if(pending)root.classList.add('scene-loading');
      try{
        if(!cache.has(image)){
          const {terrain}=await source;
          const land=await terrain(zone);
          if(!land)throw Error('No survey');
          cache.set(image,land.image);
        }
        if(zone===atlas.state.map){
          button.hidden=false;
          root.dataset.survey=zone;
          atlas.draw();
        }
      }catch{
        if(zone===atlas.state.map)button.hidden=true;
      }finally{
        if(zone===atlas.state.map)root.classList.remove('scene-loading');
      }
    };
  }

  function heading(target, tabs, current) {
    const container=make('div','scene-heading');
    const title=make('button','scene-title','<span class="scene-index"><b></b><small></small></span>'+
      '<span class="scene-name"><strong></strong><i>'+icon('down')+'</i></span>');
    title.dataset.i18nSkip='';
    title.setAttribute('aria-controls',tabs.id);
    title.setAttribute('aria-expanded','false');
    title.addEventListener('click',()=>toggle(!container.classList.contains('choosing')));
    container.append(title,tabs);
    target.prepend(container);
    const toggle=open=>{
      container.classList.toggle('choosing',open);
      title.setAttribute('aria-expanded',String(open));
    };
    document.addEventListener('pointerdown',e=>{if(!container.contains(e.target))toggle(false);});
    container.addEventListener('focusout',e=>{if(e.relatedTarget&&!container.contains(e.relatedTarget))toggle(false);});
    container.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&container.classList.contains('choosing')) {
        e.stopPropagation();toggle(false);title.focus();
      }
    });
    tabs.addEventListener('click',()=>{toggle(false);title.focus({preventScroll:true});});
    const update=()=>{
      const zone=current(), [id,zh,english]=maps[zone];
      root.dataset.zone=zone;
      title.querySelector('b').textContent=id;
      title.querySelector('small').textContent=en()?'EXPLORE MAPS':english.toUpperCase();
      title.querySelector('strong').textContent=text(zh,zone==='darkwater'?'Darkwater':english);
      title.title=text('切换地图','Switch map');
      title.setAttribute('aria-label',text(zh+'，切换地图',english+', switch map'));
      tabs.querySelectorAll('button').forEach(b=>{
        const key=b.dataset.map||b.dataset.zone;
        b.setAttribute('aria-current',key===zone?'true':'false');
        if(b.dataset.zone)b.textContent=text(maps[key][1],maps[key][2]);
      });
    };
    listenLang(update);
    update();
    return {container,update};
  }

  // The ring and hand share one animation. Keep the translated link and its hit area intact.
  function installRoamCue() {
    const flight=$('.scene-flight');
    if(!flight || window.top!==window)return;
    const tactical=$('#tactical-map');
    let current, timer;
    const clear=()=>{
      clearTimeout(timer);
      flight.querySelector('.scene-roam-cue')?.remove();
    };
    const show=()=>{
      if(document.hidden || $('#duke-language-boot') || !flight.getClientRects().length)return;
      const zone=tactical ? (tactical.dataset.state==='ready' && 'darkwater')
                          : (window.atlas.state.ready && window.atlas.state.map);
      if(!zone || current===zone)return;
      current=zone;
      clear();
      const cue=make('span','scene-roam-cue',`
        <svg viewBox="0 0 64 54" stroke-linecap="round" stroke-linejoin="round">
          <defs>
            <linearGradient id="scene-mitten" x2="0" y2="1">
              <stop stop-color="#ff7781"/><stop offset=".45" stop-color="#ff3849"/><stop offset="1" stop-color="#ef193d"/>
            </linearGradient>
          </defs>
          <path fill="url(#scene-mitten)" stroke="#fff" stroke-width="3" d="M10 19C17 17 21 4 30 3c6-1 9 5 5 10l-2 2h22c9 0 9 13 0 13H45c5 2 4 8-1 9 2 4 0 8-4 8-1 5-5 6-11 6-9 0-13-2-19-6Z"/>
          <path fill="none" stroke="#c51338" stroke-width="2" d="M45 29h-4m3 8h-3m-1 7-2-.4"/>
          <path fill="none" stroke="#ffb0b6" stroke-width="3" d="M40 19h14M24 12l4-3"/>
          <rect x="2" y="18" width="11" height="30" rx="5.5" fill="#ffd2d5" stroke="#fff" stroke-width="3"/>
          <path stroke="#fff" stroke-width="3" d="M6 24v12"/>
          <g fill="#48142a">
            <ellipse cx="20" cy="28" rx="2.7" ry="3.6"/><ellipse cx="33" cy="28" rx="2.7" ry="3.6"/>
            <path fill="none" stroke="#48142a" stroke-width="2.4" d="M23.5 33q3 5 6 0"/>
          </g>
          <g fill="#ffadb2">
            <ellipse cx="18" cy="34" rx="3.2" ry="2"/><ellipse cx="35" cy="34" rx="3.2" ry="2"/>
          </g>
        </svg>`);
      cue.setAttribute('aria-hidden','true');
      cue.dataset.i18nSkip='';
      flight.append(cue);
      timer=setTimeout(clear,5000);
    };
    if(tactical && tactical.dataset.state!=='ready'){
      const loaded=new MutationObserver(()=>{
        if(tactical.dataset.state!=='ready')return;
        loaded.disconnect();
        show();
      });
      loaded.observe(tactical,{attributes:true,attributeFilter:['data-state']});
    }
    window.addEventListener('atlasmapchange',show);
    // Language initialization removes its loading screen just after the event.
    if($('#duke-language-boot'))window.addEventListener('dukelanguagechange',()=>requestAnimationFrame(show),{once:true});
    document.addEventListener('visibilitychange',show);
    window.addEventListener('pagehide',()=>{clear();current=null;});
    window.addEventListener('pageshow',event=>{if(event.persisted)show();});
    show();
  }

  function outdoor() {
    const atlas=window.atlas, workspace=$('.workspace');
    if(!atlas||!workspace)return;
    const field=$('#map-stage');
    const usePrint=createPrintLayer(atlas);
    const current=()=>atlas.state.map==='suburbs'?'suburbs':'janus';
    const sidebar=$('#map-sidebar'), mode=$('#mobile-filters');
    const toggleDrawer=open=>{
      body.classList.toggle('filters-open',open);
      if(!open)mode.focus({preventScroll:true});
    };
    const tabs=$('#map-tabs');
    const top=heading(workspace,tabs,current);
    const find=make('button','scene-find',icon('search')+'<span></span><kbd>/</kbd>');
    find.dataset.i18nSkip='';
    find.setAttribute('aria-controls','map-sidebar');
    const filters=make('span','scene-filter-icon',icon('drawer'));
    mode.prepend(filters);
    top.container.append(find,$('.stage-tag'));
    const translate=()=>{find.querySelector('span').textContent=text('查找点位','Find a marker');};
    listenLang(translate); translate();
    $('#map-view-options').append($('#export'));
    const roam=$('.map-3d-entry');
    const flight=make('div','scene-flight');
    flight.append(roam);
    workspace.prepend(flight);
    const dock=make('div','scene-dock');
    $('.toolbar').prepend(dock);
    dock.append($('.atlas-layer-tabs'),mode);
    const update=()=>{
      top.update();
      usePrint(current());
      if(motion())top.container.animate([{opacity:.2,translate:'-12px 0'},{opacity:1,translate:'0 0'}],{duration:300,easing:'ease-out'});
    };
    window.addEventListener('atlasmapchange',update);
    if(atlas.state.ready)update();
    mode.addEventListener('click',()=>{sidebar.scrollTop=0;});
    const originalItem=$('#mobile-detail');
    originalItem.dataset.i18nSkip='';
    const describe=()=>{
      originalItem.textContent=originalItem.getAttribute('aria-expanded')==='true'?text('收起详情','Collapse'):text('详情','Details');
    };
    new MutationObserver(describe).observe(originalItem,{attributes:true,attributeFilter:['aria-expanded']});
    listenLang(describe);describe();
    const reflect=()=>{
      const open=body.classList.contains('filters-open');
      mode.setAttribute('aria-expanded',String(open));
      find.setAttribute('aria-expanded',String(open));
    };
    new MutationObserver(reflect).observe(body,{attributes:true,attributeFilter:['class']});
    reflect();
    find.onclick=()=>{
      mode.click();
      requestAnimationFrame(()=>$('#search').focus({preventScroll:true}));
    };
    const sideChange=new MutationObserver(records=>{
      if(!records.some(record=>!record.target.hidden))return;
      if(!matchMedia('(max-width:570px)').matches)toggleDrawer(true);
    });
    for(const name of ['#side-routes','#side-sources']) {
      sideChange.observe($(name),{attributes:true,attributeFilter:['hidden']});
    }
    document.addEventListener('click',e=>{
      if(e.target.closest('#source-route-open,#atlas-source-latest')){
        toggleDrawer(true);
        requestAnimationFrame(()=>{sidebar.scrollTop=0;});
      }
      if(e.target.closest('#map-sidebar [data-side]'))requestAnimationFrame(()=>{sidebar.scrollTop=0;});
    });
    document.addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||$('dialog[open]'))return;
      if(e.key==='Escape'&&body.classList.contains('filters-open'))toggleDrawer(false);
      if(e.key==='/'&&!e.target.closest('input,select,textarea,[contenteditable]')){
        e.preventDefault();find.click();
      }
    });
    // A click on the open map dismisses a desktop drawer without consuming
    // pointer input needed for route editing, dragging or marker placement.
    field.addEventListener('pointerdown',()=>{
      if(!matchMedia('(max-width:570px)').matches)body.classList.remove('filters-open');
    },{capture:true});
    const reset=$('#reset-view');
    reset.title=reset.getAttribute('aria-label')||text('全图','Fit map');
    const bearing=make('button','scene-north','<svg class="scene-icon" viewBox="0 0 24 24"><path d="M12 2 20 22 12 17 4 22Z M12 3v14"/></svg>');
    const compass=()=>{bearing.title=text('恢复正北','North up');bearing.setAttribute('aria-label',bearing.title);};
    listenLang(compass);compass();
    bearing.onclick=()=>$('#map-bearing').click();
    $('.zoom-tools').prepend(bearing);
    const zoom=make('output','scene-scale');
    zoom.setAttribute('aria-hidden','true');
    $('#zoom-out').before(zoom);$('.zoom-tools').append(reset);
    let scale=0;
    const showScale=()=>{
      bearing.firstElementChild.style.transform='rotate('+atlas.state.rotation+'rad)';
      if(scale===atlas.state.zoom)return;
      scale=atlas.state.zoom;
      zoom.textContent=Number(scale.toFixed(1))+'×';
    };
    new MutationObserver(showScale).observe($('#visible-count'),{childList:true});
    showScale();
  }

  function tactical() {
    const main=$('#tactical-map'), selector=$('#map-selector');
    const menu=make('nav','scene-tabs');menu.id='scene-tactical-tabs';
    menu.dataset.i18nSkip='';
    Object.keys(maps).forEach(key=>{
      const button=make('button','');
      button.dataset.zone=key;
      button.onclick=()=>{
        if(key===selector.value)return;
        selector.value=key;
        selector.dispatchEvent(new Event('change',{bubbles:true}));
      };
      menu.append(button);
    });
    const title=heading(main,menu,()=> 'darkwater');
    title.container.append($('.map-heading'));
    const roam=make('div','scene-flight');
    roam.append($('#to-roam'));
    main.prepend(roam);
  }

  function roaming() {
    const tray=make('div','scene-roam-links');
    tray.append($('.site-header .page-title'),$('.site-header .back-link'));
    $('.view-toolbar').prepend(tray);
    const layout=$('.map-layout');
    const narrow=matchMedia('(max-width:720px), (max-height:540px) and (orientation:landscape)');
    const reflect=open=>{
      layout.classList.toggle('scene-drawer',open);
      $('#open-filters').setAttribute('aria-expanded',String(open));
      if(open)$('#close-filters').focus({preventScroll:true});
    };
    $('#open-filters').addEventListener('click',()=>{if(!narrow.matches)reflect(true);});
    $('#close-filters').addEventListener('click',()=>reflect(false));
    $('#filter-panel').addEventListener('click',e=>{
      if(e.target.closest('.search-result'))reflect(false);
    });
    $('.workspace').addEventListener('pointerdown',e=>{
      if(!e.target.closest('#open-filters')&&layout.classList.contains('scene-drawer'))reflect(false);
    });
    document.addEventListener('keydown',e=>{
      if(e.key!=='Escape'||e.defaultPrevented||!layout.classList.contains('scene-drawer'))return;
      if(e.target.id==='point-search'&&e.target.value)return; // Clear native search first.
      // Consume just this Escape before the roaming window shortcut runs.
      e.preventDefault();
      reflect(false);
      $('#open-filters').focus({preventScroll:true});
    });
    narrow.addEventListener('change',()=>reflect(false));
  }

  function start(){
    if(!root.classList.contains('duke-ui'))return;
    if(page==='darkwater-tactical')mountBackdrop($('#tactical-map'),import('./survey.js?v=20261231-reel-1'),true);
    if(inViewer&&page!=='index')return;
    if(page==='index')outdoor();
    else if(page==='darkwater-tactical')tactical();
    else if(page.endsWith('-3d'))roaming();
    else return;
    root.classList.add('proxy-map');
    if(page==='index'||page==='darkwater-tactical')installRoamCue();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
