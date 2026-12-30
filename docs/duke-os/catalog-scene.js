/* Layout adapters only. Keep the original controllers, data, dialogs and form nodes. */
(() => {
  'use strict';
  const root=document.documentElement;
  const page=root.dataset.page;
  const get=(s,base=document)=>base.querySelector(s);
  const make=(tag,cls='',...nodes)=>{
    const node=document.createElement(tag);
    node.className=cls;
    node.append(...nodes.filter(Boolean));
    return node;
  };
  const en=()=>window.DUKE_I18N?.language==='en'||root.lang.startsWith('en');
  const tr=(zh,english)=>en()?english:zh;
  function label(zh,english,tag='span'){
    const node=make(tag,'',tr(zh,english));
    node.dataset.i18nEn=english;
    node.dataset.sceneZh=zh;
    return node;
  }
  function translate(){
    document.querySelectorAll('[data-scene-zh]').forEach(n=>{
      const title=tr(n.dataset.sceneZh,n.dataset.i18nEn);
      if(n.textContent!==title)n.textContent=title;
    });
    document.querySelectorAll('[data-scene-title]').forEach(n=>{
      n.setAttribute('aria-label',tr(...n.dataset.sceneTitle.split('|')));
    });
  }
  const motion=()=>!root.hasAttribute('data-reduced')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animate=(node,from)=>{
    if(!motion()||!node.animate)return;
    node.getAnimations().forEach(a=>{if(a.id==='scene')a.cancel()});
    node.animate([from,{opacity:1,transform:'none'}],{id:'scene',duration:420,easing:'cubic-bezier(.18,.81,.23,1)'});
  };
  const observe=(node,handler,config={childList:true})=>new MutationObserver(handler).observe(node,config);
  function arrow(delta){
    const button=make('button','sc-arrow',delta<0?'←':'→');
    button.type='button';
    button.dataset.sceneTitle=delta<0?'上一件|Previous':'下一件|Next';
    return button;
  }
  function track(stage,art){
    stage.addEventListener('pointermove',e=>{
      if(!motion()||e.pointerType!=='mouse')return;
      const r=stage.getBoundingClientRect();
      art.style.setProperty('--sc-x',(e.clientX-r.left)/r.width-.5);
      art.style.setProperty('--sc-y',(e.clientY-r.top)/r.height-.5);
    });
    stage.addEventListener('pointerleave',()=>{
      art.style.removeProperty('--sc-x');
      art.style.removeProperty('--sc-y');
    });
  }
  function swipe(node,step){
    let start,blocked=false;
    node.style.touchAction='pan-y pinch-zoom';
    node.addEventListener('pointerdown',e=>{
      blocked=false;
      start=e.pointerType==='touch'&&e.isPrimary?[e.clientX,e.clientY]:null;
    });
    node.addEventListener('pointercancel',()=>{start=null});
    node.addEventListener('pointerup',e=>{
      if(!start)return;
      const dx=e.clientX-start[0],dy=e.clientY-start[1];start=null;
      if(Math.abs(dx)<38||Math.abs(dx)<Math.abs(dy)*1.3)return;
      blocked=true;
      step(dx<0?1:-1);
    });
    node.addEventListener('click',e=>{
      if(!blocked||!e.detail)return;
      e.preventDefault();e.stopImmediatePropagation();blocked=false;
    },true);
  }
  function wheel(row){
    row.addEventListener('wheel',e=>{
      if(e.ctrlKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)||row.scrollWidth<=row.clientWidth+1)return;
      e.preventDefault();
      row.scrollLeft+=e.deltaY;
    },{passive:false});
  }
  function gallery(main){
    const grid=get('#item-grid'), more=get('#load-more'), notes=get('#season34-materials');
    const intro=get('.intro'), category=get('#category-tabs'), collection=get('.collection');
    const modes=make('div','sc-modes',get('#collection-links'),get('#gallery-versions'));
    const filters=get('.filter-bar'), favorites=get('#favorites-only'), search=get('.search',intro);
    const bar=make('div','sc-shelf-head',search,filters,favorites);
    const expand=make('button','sc-expand');
    expand.type='button';
    expand.setAttribute('aria-expanded','false');
    expand.setAttribute('aria-controls',category.id);
    expand.dataset.sceneTitle='全部分类|All categories';
    expand.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3h5v5H3z M12 3h5v5h-5z M3 12h5v5H3z M12 12h5v5h-5z"/></svg>';
    const strip=make('div','sc-categories',category,expand);
    const shelf=make('div','sc-shelf',grid,get('#empty-state'),get('#load-error'),more);
    const right=make('section','sc-catalog',bar,strip,get('.result-bar'),shelf);
    const coverage=make('div','sc-coverage',get('#coverage'),get('#auction-notice'));
    const title=make('div','sc-case-title',get('#gallery-title'),coverage,modes);
    const archive=make('details','sc-notes',label('图鉴资料','Archive notes','summary'));
    const file=make('div','sc-file',get('.collection-heading'),notes,get('.catalog-extras'),main.querySelector('footer'));
    archive.append(file);
    const footer=make('div','sc-stock-foot',archive);
    const stage=make('button','sc-stage');
    stage.type='button';
    const drawing=make('span','sc-drawing');
    const dial=make('span','sc-dial'),base=make('span','sc-base');
    const image=make('span','sc-exhibit',dial,base,drawing);
    const titleText=make('strong','sc-object-title');
    const kind=make('span','sc-kind-label'), value=make('span','sc-value'), media=make('span','sc-media-label');
    const spec=make('span','sc-spec',kind,value,media);
    const caption=make('span','sc-caption',titleText,spec);
    const serial=make('span','sc-serial');
    const index=make('b','sc-position');
    const prev=arrow(-1), next=arrow(1);
    const open=label('查看详情','View details','button');
    open.className='sc-open';
    open.type='button';
    const deck=make('div','sc-pager',prev,index,next,open);
    stage.append(image,caption);
    const consoleView=make('div','sc-console',stage,deck);
    const left=make('section','sc-case',consoleView,footer);
    const stamp=make('b','sc-stamp');
    image.append(make('span','sc-plate-id',stamp,serial));
    // Preserve class-based styles and any dynamically attached hints from the controller.
    intro.append(...intro.querySelectorAll('.intro-copy > :not(.catalog-title-line)'));
    const extras=[...intro.children].filter(el=>!el.matches('.intro-copy'));
    if(extras.length)bar.append(...extras);
    intro.remove();
    collection.remove();
    main.prepend(title,left,right);
    track(stage,image);
    wheel(category);
    function revealCategory(){
      if(strip.classList.contains('expanded'))return;
      const active=get('[aria-pressed=true]',category);
      if(!active)return;
      const box=category.getBoundingClientRect(), rect=active.getBoundingClientRect();
      if(rect.left<box.left||rect.right>box.right)
        category.scrollBy({left:(rect.left+rect.right-box.left-box.right)/2,behavior:motion()?'smooth':'instant'});
    }
    function unfold(show){
      strip.classList.toggle('expanded',show);
      expand.setAttribute('aria-expanded',String(show));
      if(!show)requestAnimationFrame(revealCategory);
    }
    expand.onclick=()=>unfold(!strip.classList.contains('expanded'));
    category.addEventListener('click',e=>{if(e.target.closest('button'))unfold(false)});
    document.addEventListener('click',e=>{
      if(strip.classList.contains('expanded')&&!strip.contains(e.target))unfold(false);
    });
    strip.addEventListener('focusout',e=>{if(e.relatedTarget&&!strip.contains(e.relatedTarget))unfold(false)});
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&strip.classList.contains('expanded')){unfold(false);expand.focus()}
    });
    observe(category,()=>requestAnimationFrame(revealCategory));
    let current=null, cards=[], id='', icon='', edition, hoverTimer, frameTimer, controller;
    // Both views use the exhibit's native frame zero. Keep detached stills
    // (32 x 256² RGBA = 8 MiB), never live players or whole animation sheets.
    const frames=new Map(), waiting=new Set(), loading=new Map();
    function copyStill(source){
      const canvas=make('canvas');
      canvas.setAttribute('aria-hidden','true');
      canvas.width=source.width;canvas.height=source.height;
      canvas.dataset.frame=source.dataset.frame;
      canvas.getContext('2d').drawImage(source,0,0);
      return canvas;
    }
    async function firstFrame(key,signal){
      const cached=frames.get(key);
      if(cached)return copyStill(cached);
      const canvas=make('canvas');
      const player=await window.itemGallery.previewSprite(key,canvas,signal);
      if(!player)return;
      try{
        if(signal.aborted)return;
        const frame=copyStill(canvas);
        frames.set(key,frame);
        if(frames.size>32)frames.delete(frames.keys().next().value);
        return copyStill(frame);
      }finally{player.dispose()}
    }
    function loadVisible(){
      while(loading.size<2&&waiting.size){
        const card=waiting.values().next().value;
        waiting.delete(card);
        const job=new AbortController();
        loading.set(card,job);
        firstFrame(card.dataset.id,job.signal).then(frame=>{
          if(job.signal.aborted||!card.isConnected)return;
          visible.unobserve(card);
          if(frame)get('.game-item-tile',card).append(frame);
        }).catch(()=>{ /* Keep the static icon if this segment is offline. */ }).finally(()=>{
          loading.delete(card);
          loadVisible();
        });
      }
    }
    const visible=new IntersectionObserver(entries=>{
      for(const {target:card,isIntersecting} of entries){
        if(isIntersecting&&card.isConnected){
          if(!loading.has(card))waiting.add(card);
        }else{
          waiting.delete(card);
          loading.get(card)?.abort();
        }
      }
      loadVisible();
    });
    function stopCards(){
      visible.disconnect();
      waiting.clear();
      for(const job of loading.values())job.abort();
    }
    function watchCards(){
      stopCards();
      if(edition!=='release')return;
      for(const card of cards){
        if(get('.card-motion',card)&&!get('.game-item-tile canvas',card))visible.observe(card);
      }
    }
    function previewArt(source,card){
      clearTimeout(frameTimer);
      controller?.abort();
      if(!source){
        drawing.replaceChildren(label(card?'图像暂缺':'暂无藏品',card?'No image':'No items'));
        return;
      }
      const cached=edition==='release'&&frames.get(id);
      if(cached){
        drawing.replaceChildren(copyStill(cached));
        return;
      }
      const img=new Image();
      img.alt='';img.decoding='async';img.draggable=false;
      img.onload=()=>img.style.maxWidth=Math.min(290,Math.max(img.naturalWidth,img.naturalHeight)*1.48)+'px';
      img.onerror=()=>{if(img.parentNode===drawing)drawing.replaceChildren(label('图像暂缺','No image'))};
      img.src=source;
      drawing.replaceChildren(img);
      if(edition!=='release'||!get('.card-motion',card))return;
      frameTimer=setTimeout(async()=>{
        controller=new AbortController();
        const {signal}=controller;
        try{
          const frame=await firstFrame(id,signal);
          if(frame&&!signal.aborted)drawing.replaceChildren(frame);
        }catch{ /* The thumbnail remains usable if a sprite sheet is unavailable. */ }
      },190);
    }
    const serialNumber=n=>String(n).padStart(2,'0');
    function preview(card,reveal=false){
      const i=cards.indexOf(card);
      const source=card&&get('img',card)?.getAttribute('src');
      const newId=card?.dataset.id||'';
      current?.classList.remove('sc-pick');
      current=card;
      current?.classList.add('sc-pick');
      const version=window.itemGallery?.state.version;
      if(source!==icon||newId!==id||version!==edition){
        icon=source;id=newId;edition=version;
        previewArt(source,card);
        animate(drawing,{opacity:.18,transform:'translateY(9px) rotate(-4deg) scale(.92)'});
      }
      stage.disabled=open.disabled=!card;
      const read=s=>card?get(s,card)?.textContent||'':'';
      titleText.textContent=read('.card-name');
      titleText.dataset.size=titleText.textContent.length>18?'small':titleText.textContent.length>9?'medium':'large';
      consoleView.dataset.rank=card?.dataset.rarity||'';
      stamp.textContent=read('.card-rarity').replace(/\s*级$/,'');
      kind.textContent=read('.card-category');
      value.textContent=read('.card-price > span');
      media.textContent=read('.card-motion')||read('.auction-footprint');
      serial.textContent=id?'NO. '+id:'';
      prev.disabled=i<1;
      next.disabled=!card||(i===cards.length-1&&more.hidden);
      index.textContent=serialNumber(i+1)+' / '+serialNumber(cards.length);
      if(card&&reveal){
        const outer=shelf.getBoundingClientRect(),inner=card.getBoundingClientRect();
        if(inner.top<outer.top||inner.bottom>outer.bottom)
          shelf.scrollBy({top:inner.top-outer.top-16,behavior:motion()?'smooth':'instant'});
      }
    }
    function refresh(){
      const old=cards;
      cards=Array.from(grid.children).filter(n=>n.matches('button.item-card'));
      const same=cards.find(c=>c.dataset.id===id);
      if(!same||old.length>=cards.length&&old[0]?.dataset.id!==cards[0]?.dataset.id)shelf.scrollTop=0;
      preview(same||cards[0]);
      watchCards();
    }
    function move(delta){
      const i=cards.indexOf(current)+delta;
      if(i===cards.length&&!more.hidden){more.click();refresh()}
      if(cards[i])preview(cards[i],true);
    }
    function choose(e){
      const card=e.target.closest('.item-card');
      if(!card||card===current||e.pointerType==='touch')return;
      clearTimeout(hoverTimer);
      if(e.type==='pointerover'){
        hoverTimer=setTimeout(()=>{if(card.isConnected&&card.matches(':hover'))preview(card)},95);
      }else preview(card);
    }
    grid.addEventListener('pointerover',choose);
    grid.addEventListener('focusin',choose);
    grid.addEventListener('click',choose,true);
    stage.onclick=open.onclick=()=>current?.click();
    get('#item-dialog').addEventListener('close',()=>{
      const last=window.itemGallery?.state.selected?.id;
      const card=cards.find(c=>c.dataset.id===String(last));
      if(card)preview(card,true);
    });
    prev.onclick=()=>move(-1);next.onclick=()=>move(1);
    swipe(stage,move);
    left.addEventListener('keydown',e=>{
      if(e.target.closest('.sc-file')||!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();move(e.key==='ArrowLeft'?-1:1);
    });
    observe(grid,refresh);
    window.addEventListener('pagehide',()=>{clearTimeout(frameTimer);controller?.abort();stopCards()});
    window.addEventListener('pageshow',e=>{if(e.persisted){edition=null;refresh()}});
    let openFromSearch=false;
    observe(notes,()=>{
      if(notes.open&&notes.hasAttribute('data-search-open')&&!notes.hidden&&!archive.open){
        archive.open=true;openFromSearch=true;
      }
      if(openFromSearch&&!notes.hasAttribute('data-search-open')){
        archive.open=false;openFromSearch=false;
      }
    },{attributes:true,attributeFilter:['open','hidden','data-search-open']});
    function closeNotes(target){
      if(!archive.contains(target))archive.open=false;
      const notice=get('#auction-notice[open]');
      if(notice&&!notice.contains(target))notice.open=false;
    }
    document.addEventListener('click',e=>closeNotes(e.target));
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!get('dialog[open]'))closeNotes(null)});
    window.addEventListener('dukelanguagechange',()=>requestAnimationFrame(refresh));
    refresh();
  }
  function banners(main){
    const intro=get('section.planner-intro');
    const live=get('.banner-live-layout');
    const current=get('#banner-current');
    const program=get('#banner-program');
    const schedule=get('#season-schedule');
    const poster=make('div','sc-poster');
    const art=make('div','sc-keyart');
    const name=make('strong','sc-lead');
    const tagline=make('span','sc-subtitle');
    const prev=arrow(-1),next=arrow(1);
    const number=make('b','sc-position');
    const caption=make('div','sc-copy',tagline,name);
    const rail=make('div','sc-pager',prev,number,next);
    const headline=make('b','sc-serial'),dates=make('span','sc-period');
    const plate=make('div','sc-plate',art,headline,dates);
    const info=make('div','sc-dates');
    const nextUp=make('div','sc-boost');
    const bottom=make('div','sc-base',nextUp,rail);
    poster.append(plate,caption,info,bottom);
    track(poster,art);
    let selected='', cards=[], archiveId='';
    const artwork=c=>get('.planner-icon',c)?.getAttribute('src')||'';
    function display(artSource,kind,key){
      poster.dataset.kind=kind;
      if(art.firstChild?.dataset.record===key)return;
      const agent=kind==='agent'&&artSource.match(/agent-(\d+)\.webp/);
      const img=new Image();
      img.dataset.record=key;
      img.alt='';img.decoding='async';
      img.onerror=()=>{img.onerror=null;img.src=artSource;img.className='sc-fallback'};
      img.src=agent?'assets/agent-portraits/agent-'+agent[1]+'.webp':artSource;
      art.replaceChildren(img);
      animate(img,{opacity:.05,transform:'translateX(-48px) scale(.93)'});
      animate(caption,{opacity:0,transform:'translateY(15px)'});
    }
    function show(index){
      archiveId='';
      main.querySelectorAll('.sc-history-choice[aria-pressed=true]').forEach(b=>b.setAttribute('aria-pressed','false'));
      if(!cards.length){
        selected='';art.replaceChildren();headline.textContent='';dates.textContent='';
        info.replaceChildren();nextUp.replaceChildren();
        name.textContent=tr('卡池日历','Banner Calendar');tagline.textContent='';number.textContent='—';
        prev.disabled=next.disabled=true;
        return;
      }
      const card=cards[index];
      if(!card)return;
      const icon=artwork(card);
      const h3=get('h3',card);
      const title=get('p',card);
      const read=node=>en()&&node?.dataset.i18nEn||node?.textContent||'';
      name.textContent=read(h3);
      tagline.textContent=[read(get('.pill',card)),read(title)].filter(Boolean).join('  /  ');
      name.dataset.size=name.textContent.length>15?'small':name.textContent.length>8?'medium':'large';
      const group=card.closest('.channel-group');
      headline.textContent=Array.from(group.querySelectorAll('.banner-current-head h2 span'),read).join(' / ');
      const times=Array.from(group.querySelectorAll('.banner-times p'));
      info.replaceChildren(...times.slice(0,2).map(item=>item.cloneNode(true)));
      dates.textContent=get('.banner-times p:nth-child(2) strong',group)?.textContent||'';
      const extra=get('.banner-a',card);
      const zone=times.slice(2).map(item=>item.textContent).join(' / ');
      nextUp.replaceChildren(...(extra?[extra.cloneNode(true),make('small','',zone)]:[make('small','',zone)]));
      number.textContent=String(index+1).padStart(2,'0')+' / '+String(cards.length).padStart(2,'0');
      prev.disabled=index===0;next.disabled=index===cards.length-1;
      cards.forEach((node,i)=>{
        node.classList.toggle('sc-current',i===index);
        const button=get('.sc-tune',node);
        button.setAttribute('aria-pressed',String(i===index));
      });
      selected=icon;
      display(icon,card.dataset.kind,'live-'+icon);
    }
    function sync(){
      cards=Array.from(current.querySelectorAll('.banner-card'));
      for(const [i,card] of cards.entries()){
        const btn=make('button','sc-tune');
        btn.type='button';
        btn.setAttribute('aria-label',tr('切换海报 · ','Show poster · ')+get('h3',card).textContent);
        btn.onclick=()=>show(i);
        card.append(btn);
      }
      if(!archiveId)show(Math.max(0,cards.findIndex(c=>artwork(c)===selected)));
    }
    const history=get('#banner-history');
    const find=make('input','sc-find'),type=make('select','sc-kind');
    find.type='search';find.autocomplete='off';
    const noMatches=label('没有符合条件的频段','No matching channels','p');
    const controls=make('div','sc-filters',find,type);
    history.before(controls,noMatches);
    let matches=[];
    function searchLabels(){
      const filter=type.value;
      find.placeholder=tr('搜索角色、音擎或日期','Name, W-Engine or date');
      find.setAttribute('aria-label',find.placeholder);
      type.setAttribute('aria-label',tr('筛选','Filter'));
      type.replaceChildren(new Option(tr('全部','All'),''),new Option(tr('代理人','Agent'),'agent'),new Option(tr('音擎','W-Engine'),'engine'));
      type.value=filter;
    }
    function recall(node){
      if(!node)return;
      const row=node.closest('.history-row');
      const line=get('p',row).textContent;
      const parts=line.split(' – ');
      const id=matches.indexOf(node);
      archiveId=node.dataset.record;
      const agent=node.dataset.kind==='agent';
      name.textContent=get('span',node).textContent;
      name.dataset.size=name.textContent.length>15?'small':name.textContent.length>8?'medium':'large';
      headline.textContent=get('h3',row).textContent+' / '+tr('往期','Past');
      tagline.textContent=agent?tr('代理人','Agent'):tr('音擎','W-Engine');
      dates.textContent=parts[1]||line;
      info.replaceChildren(...parts.map((t,i)=>make('p','',i?tr('结束','End'):tr('开始','Start'),make('strong','',t))));
      nextUp.replaceChildren(make('small','',get('#banner-region').selectedOptions[0]?.textContent||''));
      number.textContent=String(id+1).padStart(2,'0')+' / '+String(matches.length).padStart(2,'0');
      prev.disabled=id<=0;next.disabled=id>=matches.length-1;
      matches.forEach(entry=>get('.sc-history-choice',entry).setAttribute('aria-pressed',String(entry===node)));
      display(get('img',node).getAttribute('src'),node.dataset.kind,archiveId);
    }
    function searchHistory(){
      const query=find.value.trim().toLowerCase().replaceAll('.','-');
      matches=[];
      for(const row of history.querySelectorAll('.history-row')){
        const date=get('p',row).textContent;
        const version=get('h3',row).textContent;
        let found=false;
        for(const entry of row.querySelectorAll('.history-item')){
          const text=[entry.textContent,get('span',entry)?.dataset.i18nEn||'',date,version].join(' ').toLowerCase().replaceAll('.','-');
          const visible=(!type.value||entry.dataset.kind===type.value)&&text.includes(query);
          let button=get('.sc-history-choice',entry);
          if(!button){
            entry.dataset.record=version+'-'+date+'-'+get('img',entry).getAttribute('src');
            button=make('button','sc-history-choice');
            button.type='button';
            button.setAttribute('aria-label',entry.textContent);
            button.setAttribute('aria-pressed','false');
            button.onclick=()=>recall(entry);
            entry.append(button);
          }
          entry.hidden=!visible;
          if(visible){matches.push(entry);found=true}
        }
        row.hidden=!found;
      }
      noMatches.hidden=matches.length>0||!get('.history-row',history);
      if(archiveId){
        const focused=matches.find(n=>n.dataset.record===archiveId)||matches[0];
        if(focused)recall(focused);
        else show(Math.max(0,cards.findIndex(c=>artwork(c)===selected)));
      }
    }
    find.oninput=type.onchange=searchHistory;
    searchLabels();searchHistory();
    observe(history,searchHistory);
    function step(delta){
      if(archiveId)recall(matches[matches.findIndex(n=>n.dataset.record===archiveId)+delta]);
      else show(cards.findIndex(c=>artwork(c)===selected)+delta);
    }
    prev.onclick=()=>step(-1);
    next.onclick=()=>step(1);
    swipe(plate,step);
    observe(current,sync);
    sync();
    const tabs=make('nav','sc-track');
    const belt=make('div','sc-belt');
    const panels=[
      make('section','sc-screen sc-signal',live),
      make('section','sc-screen sc-events',get('#community-code'),schedule),
      make('section','sc-screen sc-odds',get('#target-expectation',live)),
      make('section','sc-screen sc-news',program,...main.querySelectorAll('[data-reward-reminder]'),get('#training-event')),
      make('section','sc-screen sc-history',get('.banner-history'),get('.planner-footer'))
    ];
    const names=[['当前频段','Channels'],['活动日历','Events'],['抽卡期望','Expected pulls'],['公告福利','News & rewards'],['往期频段','History']];
    const order=(n)=>String(n+1).padStart(2,'0');
    const links=panels.map((panel,i)=>{
      panel.id='sc-screen-'+i;
      const button=make('button','sc-tab',make('b','',order(i)),label(...names[i]));
      button.type='button';
      button.setAttribute('aria-controls',panel.id);
      button.onclick=()=>go(i);
      panel.setAttribute('aria-labelledby','sc-tab-'+i);
      button.id='sc-tab-'+i;
      return button;
    });
    tabs.append(...links);
    belt.append(...panels);
    main.prepend(poster,intro,tabs,belt);
    wheel(tabs);
    const oracle=label('绳匠灵签 ↗','Fortune slips ↗','a');
    oracle.className='sc-oracle-link';
    const langURL=()=>{oracle.href='oracle.html?lang='+tr('zh-CN','en')};
    langURL();
    intro.append(oracle);
    let active=-1;
    function highlight(i){
      if(i===active||!links[i])return;
      if(archiveId&&i!==4)show(Math.max(0,cards.findIndex(c=>artwork(c)===selected)));
      active=i;
      links.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(i===j)));
      const box=tabs.getBoundingClientRect(),btn=links[i].getBoundingClientRect();
      if(btn.left<box.left||btn.right>box.right)
        tabs.scrollBy({left:btn.left-box.left-12,behavior:motion()?'smooth':'instant'});
    }
    function go(i){
      if(!panels[i])return;
      belt.scrollTo({left:i*belt.clientWidth,behavior:'instant'});
      highlight(i);
      animate(panels[i],{opacity:.22,transform:'translateY(14px)'});
    }
    belt.addEventListener('scroll',()=>highlight(Math.round(belt.scrollLeft/belt.clientWidth)),{passive:true});
    function anchor(){
      const target=document.getElementById(location.hash.slice(1));
      const i=panels.findIndex(panel=>panel.contains(target));
      if(i>=0)go(i);
    }
    highlight(0);
    anchor();
    window.addEventListener('hashchange',anchor);
    window.addEventListener('dukelanguagechange',()=>{
      langURL();searchLabels();
      requestAnimationFrame(()=>show(Math.max(0,cards.findIndex(c=>artwork(c)===selected))));
    });
    window.addEventListener('resize',()=>belt.scrollTo({left:active*belt.clientWidth,behavior:'instant'}));
  }

  function oracle(main){
    const heading=get('.oracle-heading'), workspace=get('.oracle-workspace');
    const paper=get('#oracle-paper');
    const book=make('div','sc-book',get('#oracle-locations'),get('#oracle-explanation'),get('.oracle-journal'),get('.oracle-footer'));
    const button=label('我的卦簿  ↓','My readings  ↓','button');
    button.className='sc-journal';
    button.type='button';
    button.onclick=()=>get('.oracle-journal').scrollIntoView({block:'start',behavior:motion()?'smooth':'instant'});
    heading.append(button);
    workspace.append(paper);
    main.append(book);
    const ring=get('#compass');
    if(ring)track(paper,ring);
  }
  function start(){
    const main=get('main');
    if(!root.classList.contains('duke-ui')||!main||!['gallery','oracle','banners'].includes(page))return;
    // Size the horizontal panel track before resolving a deep link.
    main.classList.add('sc-main');
    ({gallery,banners,oracle})[page](main);
    translate();
    window.addEventListener('dukelanguagechange',translate);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
