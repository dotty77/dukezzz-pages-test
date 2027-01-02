import {routeConnections} from './darkwater-tactical-routes.js?v=20261216-routes-1';
import {createRouteData, ROUTE_KEY, ROUTE_LIMITS} from './darkwater-route-data.js?v=20270102-retire-1';
import {createRouteOverlay} from './darkwater-route-overlay.js?v=20261216-routes-1';

const labels={
  speed:['跑刀流','Budget run'], loot:['摸金流','Loot run'],
  key:['红卡速刷','Red keycard'], safe:['低风险撤离','Safe extraction']
};
const problems={
  name:['请填写路线名称，最多 32 个字符。','Enter a name of up to 32 characters.'],
  note:['说明最多 180 个字符。','Notes can contain up to 180 characters.'],
  tags:['路线标签无效。','Invalid route tags.'],
  points:['每条路线可添加 1–80 个点位。','Use 1–80 stops per route.'],
  unknown:['这条路线包含当前地图没有的点位，请核对版本。','A marker is unavailable on this map. Check the version.'],
  invalid:['路线码无效或不完整，请重新复制。','Invalid or incomplete route. Copy the entire code or link.'],
  full:['已存满 100 条路线，请先移除一条。','You have 100 routes. Remove one before saving.'],
  conflict:['这条路线已在其他页面更改，请另存或重新打开。','Another tab changed this route. Save a copy or reopen it.'],
  storage:['无法写入或读取本机路线，请检查浏览器存储空间。','Could not access local routes. Check browser storage.'],
  corrupt:['路线库中存在无效数据，已保留原记录。','Invalid library data. Your stored routes have been kept.']
};
function node(tag,cls,text) {
  const n=document.createElement(tag);
  if (cls) n.className=cls;
  if (text!=null) n.textContent=text;
  return n;
}
function button(action,text,fn,cls='') {
  const b=node('button',cls,text);
  b.type='button'; b.dataset.routeAction=action; b.onclick=fn;
  return b;
}
function input(tag,id,label,limit) {
  const el=node(tag);
  el.id=id; el.ariaLabel=el.placeholder=label; el.maxLength=limit;
  el.autocomplete='off'; el.spellcheck=false;
  return el;
}
const narrow=matchMedia('(max-width:760px)');
const sessionKey='duke.darkwater.route-session.v1';
const blank=()=>({name:'',note:'',tags:[],points:[]});
const fields=({name,note,tags,points})=>({name,note,tags:[...tags],points:[...points]});
const same=(a,b)=>JSON.stringify(fields(a))===JSON.stringify(fields(b));

export function mountRoutePlanner({tools,detail,markers,stage,camera,pointById,visibleFloors,isMapPartVisible,
    select,choose:t,pointName,roomName,submap,invalidate}) {
  const data=createRouteData(pointById);
  const overlay=createRouteOverlay({stage,camera,markers,pointById,visibleFloors,isMapPartVisible,choose:t,
    select:(_,focus,i)=>jump(i)});
  const mapIcon='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="18" r="2.7"/><path d="M8 18h9.5a3 3 0 0 0 0-6h-11a3 3 0 0 1 0-6H16"/><circle cx="19" cy="6" r="2.7"/></svg>';
  const planner=node('details'), trigger=node('summary','map-button'), panel=node('section','dw-panel');
  planner.id='dw-plan'; planner.setAttribute('name','darkwater-map-panels');
  trigger.innerHTML=mapIcon+'<span></span><b hidden></b>';
  const caption=trigger.querySelector('span'), count=trigger.querySelector('b');
  const tabs=node('nav','dw-tabs'), body=node('div','dw-body'), footer=node('footer','dw-foot');
  const notice=node('p','dw-notice'); notice.id='dw-notice'; notice.role='status'; notice.hidden=true;
  const follow=node('nav','dw-follow'); follow.hidden=planner.hidden=true;
  panel.append(tabs,body,notice,footer); planner.append(trigger,panel); tools.prepend(planner,follow);
  const detailRow=node('div','dw-detail');
  const addBtn=button('add','',()=>add(selected)); addBtn.id='dw-add';
  const viewBtn=button('view','',()=>open(preview?'preview':'edit'));
  detailRow.append(addBtn,viewBtn); detail.querySelector('.poi-room').after(detailRow);

  // The editor, shared preview and saved snapshot never share mutable lists.
  let draft=blank(), saved=null, preview=null, copy=null, selected=null, roaming=false, draftAtRisk=false;
  let mode='edit', following=false, index=-1, drawn=true, previewDrawn=true, metaOpen=false, incoming='', query='', lastHash='';
  const active=()=>preview||draft;
  const pathVisible=()=>preview?previewDrawn:drawn;
  const dirty=()=>!same(draft,saved||blank());
  const hidden=id=>window.DUKEPointVisibility.hidden('darkwater').has(id);
  const describe=p=>[p.floor+'F',roomName(p)||submap(p)].filter(Boolean).join(' · ');
  const point=i=>pointById.get(active().points[i]);
  function announce(text,error=false) {
    notice.hidden=!text; notice.textContent=text||''; notice.classList.toggle('dw-error',error);
  }
  function problem(err) { announce(t(...(problems[err.code]||problems.invalid)),true); }
  // A single temporary workspace for this tab. Keep the original revision with
  // edits so a return from 3D cannot turn a stale update into an overwrite.
  function warnOnLeave(e) {
    e.preventDefault(); e.returnValue=true;
  }
  function remember() {
    if (planner.hidden) return;
    const unsaved=dirty();
    draftAtRisk=false;
    window.removeEventListener('beforeunload',warnOnLeave);
    try {
      if (!saved && !preview && !unsaved) {
        sessionStorage.removeItem(sessionKey);
        return;
      }
      const params=new URLSearchParams(location.search);
      sessionStorage.setItem(sessionKey,JSON.stringify({
        draft:data.readDraft(draft),saved,copy,code:preview?data.encode(preview):'',
        linked:!!preview && location.hash.startsWith('#route='),
        selected:params.get('point')||params.get('marker'),
        index,following,drawn:pathVisible(),draftDrawn:drawn,metaOpen,open:planner.open,mode,
        roaming:roaming || stage.hasAttribute('data-roam')
      }));
    } catch {
      // Don't resurrect an older checkpoint after a quota error or a reset.
      try { sessionStorage.removeItem(sessionKey); } catch {}
      draftAtRisk=unsaved;
      if (unsaved) window.addEventListener('beforeunload',warnOnLeave);
    }
  }
  function resume() {
    let state;
    try {
      const raw=sessionStorage.getItem(sessionKey);
      if (!raw || raw.length>32768) return;
      state=JSON.parse(raw);
      draft=data.readDraft(state.draft);
      saved=state.saved?data.record(state.saved):null;
      // Older checkpoints only recorded the currently displayed route.
      drawn=(state.draftDrawn ?? (state.code ? true : state.drawn))!==false;
    } catch { return; }
    const type=performance.getEntriesByType('navigation')[0]?.type;
    const params=new URLSearchParams(location.search);
    // The 3D page sends no referrer. Match our outbound click and its
    // floor/layer return link, without putting any route data in that URL.
    const fromRoam=type==='navigate' && !location.hash && (stage.hasAttribute('data-roam') ||
      (state.roaming===true && params.has('floor') && params.has('layer')));
    // A fresh link gets its own preview. Only a reload, history return, or
    // the map's own 3D return link can continue a guide in progress.
    if (!fromRoam && type!=='reload' && type!=='back_forward') return;
    const hash=state.linked && state.code ? '#route='+state.code : '';
    if (location.hash!==hash && !(fromRoam && !location.hash)) return;
    try {
      if (state.code) preview=data.decode(state.code);
      if (preview && state.copy) copy=data.record(state.copy);
    } catch { preview=copy=null; return; }
    if (hash) {
      if (!location.hash) history.replaceState(history.state,'',new URL(hash, location.href));
      lastHash=hash;
    }
    // Repeated visits to the same marker are distinct stops. Never infer the
    // ordinal from the selected point, which may also be off the route.
    // Dropping retired stops may shift the saved follow index.
    if (Number.isInteger(state.index) && point(state.index) &&
        (preview ? data.encode(preview)===state.code : state.draft.points.length===draft.points.length)) index=state.index;
    following=state.following===true && index>=0;
    previewDrawn=state.drawn!==false; metaOpen=state.metaOpen===true;
    mode=preview?'preview':'edit';
    if (!following && ['library','import'].includes(state.mode)) mode=state.mode;
    if (!preview && state.mode==='share' && draft.name.trim() && draft.points.length) mode='share';
    planner.open=state.open===true && !following;
    const previous=pointById.get(state.selected);
    if (fromRoam && !params.has('point') && !params.has('marker') && previous &&
        previous.layer===params.get('layer') && !hidden(previous.id) &&
        isMapPartVisible(previous.floor,previous.layer)) select(previous,true);
  }
  function headline() {
    const n=active().points.length;
    caption.textContent=t('路线','Routes'); count.hidden=!n; count.textContent=n;
    trigger.title=trigger.ariaLabel=t('路线规划','Route planner')+(n?' · '+n:'');
    addBtn.textContent=t('＋ 加入路线','＋ Add to route');
    addBtn.hidden=!!preview||following;
    addBtn.disabled=draft.points.length>=ROUTE_LIMITS.points;
    viewBtn.hidden=!n;
    viewBtn.textContent=t('查看路线','View route')+' · '+n;
    detailRow.hidden=following;
  }
  function paint() {
    headline();
    overlay.set(pathVisible() ? active().points : [],index);
    invalidate();
    remember();
  }
  function clearHash() {
    if (!location.hash.startsWith('#route=')) return;
    const u=new URL(location.href); u.hash=''; history.replaceState(history.state,'',u);
    lastHash='';
  }
  function open(next,keepStep=false) {
    if (!keepStep) index=-1;
    mode=next; following=false; follow.hidden=true;
    planner.open=true;
    render();
  }
  function edit() {
    preview=copy=null; clearHash(); open('edit');
  }
  function mayReplace() {
    return !dirty() || confirm(t('当前路线尚未保存，放弃修改？','Discard your unsaved route changes?'));
  }
  function load(record) {
    if (!mayReplace()) return;
    saved=record; draft=record?fields(record):blank();
    drawn=record && record===copy ? previewDrawn : true; metaOpen=false; query=''; edit();
  }
  function save(asCopy=false) {
    try {
      const original=asCopy?null:saved;
      const result=data.save({...draft,name:draft.name.trim()},original);
      saved=result; draft=fields(result);
      render(); announce(t('已保存到本机「我的路线」。','Saved in My routes on this device.'));
    } catch (e) {
      problem(e);
      if (e.code==='name') body.querySelector('#dw-name')?.focus();
      if (e.code==='conflict' && !asCopy) notice.append(button('save-as',t('另存副本','Save a copy'),()=>save(true)));
    }
  }
  function saveCopy() {
    try {
      copy=data.save(preview);
      render(); announce(t('副本已保存，原有路线未更改。','Copy saved. Existing routes are unchanged.'));
    } catch (e) { problem(e); }
  }
  function add(p) {
    if (!p || preview || following || hidden(p.id) || draft.points.length>=ROUTE_LIMITS.points) return;
    if (!draft.name.trim() && !draft.points.length) {
      const start=t(pointName(p)+'出发','From '+pointName(p));
      draft.name=start.length<=ROUTE_LIMITS.name ? start : t('黑水基地路线','Darkwater run');
    }
    draft.points.push(p.id);
    query=''; mode='edit'; index=draft.points.length-1;
    if (!narrow.matches || draft.points.length===ROUTE_LIMITS.points) planner.open=true;
    render();
    if (planner.open) {
      body.scrollTop=body.scrollHeight;
      if (draft.points.length===ROUTE_LIMITS.points) announce(t('已达到 80 个点位上限。','Route limit reached (80 stops).'));
    } else {
      addBtn.textContent=t('✓ 已加入 · ','✓ Added · ')+draft.points.length;
    }
  }
  function replaceOrder(i,j) {
    const list=draft.points;
    if (j===null) { list.splice(i,1); index=Math.min(i,list.length-1); }
    else { [list[i],list[j]]=[list[j],list[i]]; index=j; }
    const top=body.scrollTop;
    render(); body.scrollTop=top;
    body.querySelector('[data-route-index="'+index+'"] .dw-locate')?.focus({preventScroll:true});
  }
  function transition(p,q) {
    if (!q) return '';
    const pair=p.pairId===q.id && q.pairId===p.id;
    if (p.floor===q.floor && !pair) return '';
    if (!pair) return t('跨层未连接，请补充电梯或通道','Floor change • Add a lift or passage');
    if (p.canDepart===false) return t('此处单向，无法从这端出发','One way • Cannot leave from this end');
    if (p.kind==='portal' || p.canDepart===true || q.canDepart===false) return '';
    return t('乘坐方向待确认','Check direction in game');
  }
  function jump(i) {
    const p=point(i);
    if (!p) return;
    index=i;
    if (following) showFollow();
    else {
      if (narrow.matches && !hidden(p.id)) planner.open=false;
      body.querySelectorAll('[data-route-index]').forEach(n=>n.classList.toggle('dw-current',Number(n.dataset.routeIndex)===index));
    }
    paint();
    if (!hidden(p.id)) select(p,true);
    else if (!following) {
      planner.open=true; announce(t('此点位已隐藏，可在点位筛选中恢复。','This marker is hidden. Restore it under Map markers.'),true);
    }
  }
  function showFollow() {
    const n=active().points.length, p=point(index);
    follow.hidden=false; follow.replaceChildren();
    follow.ariaLabel=t('路线跟随','Route guide');
    const prev=button('prev','‹',()=>jump(index-1)), next=button('next','›',()=>jump(index+1));
    prev.ariaLabel=prev.title=t('上一步','Previous stop'); next.ariaLabel=next.title=t('下一步','Next stop');
    prev.disabled=index===0; next.disabled=index===n-1;
    const current=button('locate','',()=>jump(index),'dw-current-stop');
    current.title=t('定位当前点','Focus this stop');
    current.append(node('small','', (index+1)+' / '+n+'   ·   '+describe(p)),node('strong','',pointName(p)));
    const stop=button('stop',t('结束','End'),()=>open(preview?'preview':'edit',true));
    follow.append(prev,current,next,stop);
    const warning=hidden(p.id)?t('此点位已隐藏，请在点位筛选中恢复。','Hidden stop. Restore it in Map markers.'):
      transition(p,point(index+1));
    if (warning) follow.append(node('small','dw-alert',warning));
  }
  function start() {
    if (!active().points.length) return;
    planner.open=false; following=true;
    // An expanded notes or bridge section inside the closed editor would
    // otherwise count as an open map panel and hide the guide.
    body.replaceChildren();
    jump(0);
  }
  function suggest(row,i) {
    const p=point(i), q=point(i+1);
    const options=routeConnections(p,q,t).filter(({ids})=>ids.every(id=>pointById.has(id) && !hidden(id)));
    if (!options.length) return;
    const details=node('details','dw-bridge');
    details.append(node('summary','',t('补齐跨层路线','Add floor connections')));
    for (const {ids,via} of options) {
      const stops=ids.map(id=>pointName(pointById.get(id))).join(' → ');
      const b=button('bridge','',()=>{
        const top=body.scrollTop;
        draft.points.splice(i+1,0,...ids);
        index=i+1;
        render();body.scrollTop=top;
        announce(t('已加入 '+ids.length+' 个途经点。',ids.length+' stops inserted.'));
        notice.append(button('undo-bridge',t('撤销','Undo'),()=>{
          draft.points.splice(i+1,ids.length);
          index=i; render();body.scrollTop=top;
        },'dw-text'));
      });
      b.disabled=draft.points.length+ids.length>ROUTE_LIMITS.points;
      b.append(node('strong','',via+'  +'+ids.length),
        node('small','',b.disabled?t('超过 80 个点位上限','Exceeds 80 stops'):stops));
      details.append(b);
    }
    row.append(details);
  }
  function showRows(editable) {
    const steps=node('ol','dw-stops');
    active().points.forEach((id,i,list)=>{
      const p=point(i), row=node('li','dw-stop'+(i===index?' dw-current':''));
      row.dataset.routeIndex=i;
      const locate=button('locate','',()=>jump(i),'dw-locate');
      const label=node('span','dw-stop-name');
      const info=hidden(id)?t('已隐藏','Hidden'):describe(p);
      label.append(node('strong','',pointName(p)),node('small','',info));
      locate.append(node('b','',i+1),label);
      locate.title=pointName(p)+' · '+info;
      row.append(locate);
      if (editable) {
        const up=button('up','↑',()=>replaceOrder(i,i-1)),down=button('down','↓',()=>replaceOrder(i,i+1));
        const del=button('remove','×',()=>replaceOrder(i,null));
        up.disabled=i===0; down.disabled=i===list.length-1;
        for (const [b,name] of [[up,t('上移','Move up')],[down,t('下移','Move down')],[del,t('移除','Remove')]]) {
          b.title=b.ariaLabel=name+' · '+(i+1); row.append(b);
        }
      }
      const warning=transition(p,point(i+1));
      if (warning) row.append(node('small','dw-alert',warning));
      if (editable && warning && p.floor<point(i+1).floor) suggest(row,i);
      steps.append(row);
    });
    body.append(steps);
  }

  function actionBar() {
    const shown=pathVisible();
    const visible=button('visibility',shown?t('隐藏连线','Hide path'):t('显示连线','Show path'),()=>{
      if (preview) previewDrawn=!shown; else drawn=!shown;
      const top=body.scrollTop; render(); body.scrollTop=top;
    },'dw-text');
    visible.setAttribute('aria-pressed',String(shown));
    const row=node('div','dw-section');
    const floors=[...new Set(active().points.map(id=>pointById.get(id).floor))];
    row.append(node('b','',t(active().points.length+' 个点位',active().points.length+' stops')+
      '  ·  '+floors.map(n=>n+'F').join(' / ')),visible);
    body.append(row);
    showRows(!preview);
    const n=active().points.length, last=point(n-1);
    const other=pointById.get(last.pairId);
    if (!preview && other?.pairId===last.id && last.canDepart!==false && !hidden(other.id) &&
        other.id!==draft.points[n-2] && n<ROUTE_LIMITS.points && !transition(last,other)) {
      body.append(button('pair',t('＋ 加入另一端','＋ Add other end')+' · '+other.floor+'F '+pointName(other),
        ()=>add(other),'dw-text dw-add-pair'));
    }
    body.append(node('p','dw-help',t('虚线表示点位顺序，通行条件以本局为准。','Lines show stop order. Check access in game.')));
  }
  function search() {
    const box=input('input','dw-search',t('搜索点位或房间，点选加入','Find a marker or room to add'),80);
    box.type='search'; box.value=query;
    const hits=node('div','dw-hits');
    function find() {
      hits.replaceChildren();
      query=box.value;
      const q=query.trim().toLowerCase();
      if (!q) return;
      const matches=[];
      for (const p of pointById.values()) {
        if (hidden(p.id)) continue;
        const name=[p.name,p.nameEn,p.id].join(' ').toLowerCase();
        if (name.includes(q) || describe(p).toLowerCase().includes(q)) matches.push(p);
      }
      if (!matches.length) hits.append(node('p','dw-help',t('未找到点位。','No matches.')));
      for (const p of matches) {
        const b=button('result','',()=>add(p));
        b.dataset.routeAdd=p.id;
        b.append(node('span','',pointName(p)),node('small','',describe(p)),node('b','','＋'));
        hits.append(b);
      }
    }
    box.oninput=find;
    box.onkeydown=e=>{ if (e.key==='Enter' && !e.isComposing && hits.childElementCount===1) hits.querySelector('button')?.click(); };
    find(); body.append(box,hits);
  }
  function syncSelected() {
    const intro=body.querySelector('.dw-intro');
    if (!intro) return;
    intro.querySelector('button')?.remove();
    if (selected && !detail.hidden) intro.append(button('add-selected',t('加入当前点 · ','Add selected · ')+pointName(selected),()=>add(selected),'dw-text'));
  }
  function editor() {
    const title=input('input','dw-name',t('路线名称','Route name'),ROUTE_LIMITS.name);
    title.value=draft.name;
    title.oninput=()=>{draft.name=title.value;remember();};
    const meta=node('details','dw-meta');
    const heading=node('summary'), tags=node('div','dw-tags');
    function updateHeading() {
      heading.textContent=draft.tags.map(k=>t(...labels[k])).join(' · ')||t('添加标签和说明','Tags and notes');
    }
    updateHeading(); meta.open=metaOpen;
    meta.ontoggle=()=>{if(meta.isConnected && metaOpen!==meta.open){metaOpen=meta.open;remember();}};
    for (const [key,words] of Object.entries(labels)) {
      const tag=button('tag',t(...words),()=>{
        if (draft.tags.includes(key)) draft.tags=draft.tags.filter(k=>k!==key); else draft.tags.push(key);
        tag.setAttribute('aria-pressed',String(draft.tags.includes(key))); updateHeading(); remember();
      });
      tag.dataset.tag=key;
      tag.setAttribute('aria-pressed',String(draft.tags.includes(key))); tags.append(tag);
    }
    const note=input('textarea','dw-note',t('路线说明，分享时会一起发出','Notes are included when sharing'),ROUTE_LIMITS.note);
    note.value=draft.note; note.rows=3; note.oninput=()=>{draft.note=note.value;remember();};
    meta.append(heading,tags,note);
    const row=node('div','dw-title');
    row.append(title,button('new',t('＋ 新建','＋ New'),()=>load(null),'dw-text'));
    body.append(row,meta);
    if (draft.points.length<ROUTE_LIMITS.points) search();
    if (draft.points.length) actionBar();
    else {
      const intro=node('div','dw-intro');
      intro.append(node('strong','',t('先选一个起点','Choose a starting point')),
        node('p','dw-help',t('可直接搜索，也可在地图上点选标记，再点「加入路线」。','Search above or select a map marker and tap Add to route.')));
      body.append(intro); syncSelected();
    }
    footer.append(button('save',saved?t('保存修改','Update'):t('保存','Save'),()=>save()),
      button('share',t('分享','Share'),()=>share(true)),
      button('follow',t('开始跟随','Follow'),start,'dw-primary'));
    if (!draft.points.length) for (const b of footer.children) b.disabled=true;
  }
  function library() {
    const line=node('div','dw-section');
    line.append(node('strong','',t('保存在此浏览器','Saved in this browser')),
      button('new',t('＋ 新建','＋ New'),()=>load(null),'dw-text'));
    body.append(line);
    try {
      const list=data.list();
      if (!list.length) body.append(node('p','dw-help',t('还没有保存路线。选好点位后点「保存」，或导入朋友分享的路线。','Save a route from the planner or import one from a friend.')));
      for (const entry of list) {
        const row=node('div','dw-saved'), view=button('open','',()=>load(entry));
        const n=entry.points.length;
        view.append(node('strong','',entry.name),node('small','',[
          t(n+' 个点位',n+' stops'),...entry.tags.map(k=>t(...labels[k]))].join(' · ')));
        const remove=button('delete',t('删除','Delete'),()=>{
          if (!confirm(t('删除本机路线「'+entry.name+'」？','Delete “'+entry.name+'” from this browser?'))) return;
          try {
            data.remove(entry);
            if (saved?.id===entry.id) {
              if (!dirty()) draft=blank();
              saved=null;
            }
            if (copy?.id===entry.id) copy=null;
            render();
          } catch(e) { problem(e); }
        });
        row.append(view,remove); body.append(row);
      }
    } catch(e) { problem(e); }
  }
  function accept(value,fromHash=false) {
    try {
      const parsed=data.decode(value);
      if (!fromHash) clearHash();
      preview=parsed; copy=null; previewDrawn=true;
      incoming=''; open('preview');
    } catch (e) {
      if (fromHash) {preview=copy=null;clearHash();open('import');}
      problem(e);
    }
  }
  function importer() {
    const entry=input('textarea','dw-input',t('粘贴分享链接或 DW1. 路线码','Paste a shared link or DW1. code'),4096);
    entry.rows=4; entry.value=incoming;
    entry.oninput=()=>{incoming=entry.value; announce('');};
    body.append(node('strong','',t('导入路线','Import route')),entry,
      node('p','dw-help',t('先预览，再保存副本。不会合并个人标记或改动已有路线。','Preview before saving a copy. Your markers and routes stay separate.')));
    footer.append(button('preview',t('预览路线','Preview route'),()=>accept(entry.value),'dw-primary'));
  }
  function shared() {
    body.append(node('small','dw-kicker',copy?t('已保存副本','Copy saved'):t('分享预览 · 尚未保存','Preview · Not saved')),
      node('h3','',preview.name));
    if (preview.tags.length) {
      const tags=node('div','dw-tags');
      for (const key of preview.tags) tags.append(node('span','',t(...labels[key])));
      body.append(tags);
    }
    if (preview.note) body.append(node('p','dw-description',preview.note));
    actionBar();
    footer.append(button('exit-preview',t('退出','Exit'),edit),
      copy ? button('edit-copy',t('编辑副本','Edit copy'),()=>load(copy)) : button('copy-save',t('保存副本','Save copy'),saveCopy),
      button('follow',t('开始跟随','Follow'),start,'dw-primary'));
  }
  async function copyValue(el) {
    try {
      await navigator.clipboard.writeText(el.value);
      if (el.isConnected) announce(el.id==='dw-code'?t('路线码已复制。','Route code copied.'):t('分享链接已复制。','Link copied.'));
    } catch {
      if (!el.isConnected) return;
      el.focus();el.select();
      announce(t('浏览器未允许复制，请手动复制选中的内容。','Copy the selected text manually.'));
    }
  }
  function share(autoCopy=false) {
    let code;
    try {code=data.encode({...draft,name:draft.name.trim()});}
    catch (e) {problem(e); return;}
    if (mode!=='share') {
      mode='share'; render();
      if (autoCopy) void copyValue(body.querySelector('#dw-link'));
      return;
    }
    const url=new URL(location.origin+location.pathname);
    url.hash='route='+code;
    body.append(node('strong','',draft.name),node('p','dw-help',t(
      '仅分享名称、标签、说明和点位顺序。个人记录与其他路线不会发出。',
      'Includes the name, tags, notes and ordered stops. Personal records and other routes stay private.')));
    for (const [kind,value,label] of [['link',url.href,t('分享链接','Link')],['code',code,t('路线码','Route code')]]) {
      const field=input('input','dw-'+kind,label,4096);
      field.readOnly=true;field.value=value;field.onfocus=()=>field.select();
      const row=node('div','dw-copy');
      row.append(field,button('copy-'+kind,t('复制'+label,'Copy '+label.toLowerCase()),()=>copyValue(field)));
      body.append(row);
    }
    if (['127.0.0.1','localhost'].includes(location.hostname)) body.append(node('p','dw-help',
      t('本地预览链接仅本机可用。','Preview links work on this device only.')));
    footer.append(button('back',t('返回规划','Back to planner'),edit,'dw-primary'));
  }
  function render() {
    paint(); announce('');
    if (following) {showFollow();return;}
    tabs.replaceChildren();body.replaceChildren();footer.replaceChildren();
    tabs.ariaLabel=t('路线工具','Route tools');
    const choices=[[preview?'preview':'edit',preview?t('预览','Preview'):t('规划','Plan')],[ 'library',t('我的路线','My routes')],['import',t('导入','Import')]];
    for (const [id,label] of choices) {
      const tab=button(id==='preview'?'preview-tab':id,label,()=>open(id,true));
      if (mode===id || id==='edit' && mode==='share') tab.setAttribute('aria-current','page');
      tabs.append(tab);
    }
    const dismiss=button('close','×',()=>{planner.open=false;trigger.focus();});
    dismiss.title=dismiss.ariaLabel=t('收起路线','Close planner');tabs.append(dismiss);
    if (mode==='edit') editor();
    if (mode==='library') library();
    if (mode==='import') importer();
    if (mode==='preview') shared();
    if (mode==='share') share();
    body.scrollTop=0;
  }
  function readLink() {
    if (!pointById.size || lastHash===location.hash) return;
    lastHash=location.hash;
    if (lastHash.startsWith('#route=')) accept(location.href,true);
    else if (preview) edit();
  }
  planner.addEventListener('toggle',()=>{
    remember();
    if (!planner.open) return;
    if (following) open(preview?'preview':'edit',true);
    else if (mode==='library') render();
    else if (mode==='edit') syncSelected();
  });
  planner.addEventListener('keydown',e=>{
    if (e.key==='Escape' && !e.isComposing) {
      e.preventDefault();e.stopPropagation();planner.open=false;trigger.focus();
    }
  });
  stage.addEventListener('pointerdown',e=>{
    if (planner.open && !planner.contains(e.target) && !follow.contains(e.target) &&
      (narrow.matches || e.target.closest('.map-dock,#tactical-filters'))) planner.open=false;
  });
  window.addEventListener('hashchange',readLink);
  document.getElementById('to-roam')?.addEventListener('click',e=>{
    roaming=!e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  });
  window.addEventListener('pageshow',()=>{roaming=false;});
  window.addEventListener('pagehide',remember);
  window.addEventListener('storage',e=>{
    if (e.key===ROUTE_KEY && mode==='library' && planner.open) render();
  });
  return {
    ready() {
      if (planner.hidden) {resume();planner.hidden=false;render();readLink();}
    },
    select(p) {
      selected=p;headline();syncSelected();
    },
    refresh() {if (!planner.hidden) render();},
    get draftAtRisk(){return draftAtRisk;},
    update:overlay.update, clear:overlay.clear
  };
}
