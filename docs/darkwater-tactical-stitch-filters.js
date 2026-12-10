import {groups,filterSections,subtypeLabels,pointSubtype} from './darkwater-poi-types.js?v=20261210-map-update-1';

const defaults=['exit','elevator','power','portal'];
const storageKey='duke.darkwater.stitch-filters.v1';
const pointKinds=Object.values(filterSections).filter(section=>section!==filterSections.hazards).flatMap(section=>section.kinds);
function keysFor(kind) {
  return subtypeLabels[kind] ? Object.keys(subtypeLabels[kind]).map(type=>kind+'/'+type) : [kind];
}
const allKeys=new Set(pointKinds.flatMap(keysFor));
function pointKey(point) {
  return subtypeLabels[point.kind] ? point.kind+'/'+pointSubtype(point) : point.kind;
}
function readSelection() {
  try {
    const saved=JSON.parse(sessionStorage.getItem(storageKey));
    if (Array.isArray(saved)) return new Set(saved.filter(key=>allKeys.has(key)));
  } catch { /* The current page still supports filtering without storage. */ }
  return new Set(defaults);
}
let applied=readSelection();
const mounted=new WeakMap();
function make(tag,parent,className) {
  const el=document.createElement(tag);
  if (className) el.className=className;
  parent.append(el);
  return el;
}
export function createStitchFilters({host,points,floor,getLanguage,visiblePoint=()=>true,onApply}) {
  mounted.get(host)?.destroy();
  const menu=host.closest('details'), dialog=menu.closest('dialog'), trigger=menu.querySelector(':scope > summary');
  const listeners=new AbortController(), bound={signal:listeners.signal};
  const panel=host.closest('.stitch-filter-panel');
  // The dialogue is content-sized. Its bottom edge can be far above the viewport's bottom.
  let gap=5;
  function fitPanel() {
    const anchor=panel?.offsetParent;
    if (!menu.open || !dialog?.open || !anchor) return;
    const frame=dialog.getBoundingClientRect(), button=anchor.getBoundingClientRect();
    const viewport=window.visualViewport;
    const top=Math.max(frame.top,viewport?.offsetTop||0)+8;
    const bottom=Math.min(frame.bottom,viewport?viewport.offsetTop+viewport.height:innerHeight)-8;
    if (!panel.style.bottom) gap=panel.getBoundingClientRect().top-button.bottom;
    const below=bottom-button.bottom-gap, above=button.top-gap-top;
    const flip=below<145 && above>below;
    panel.style.top=flip?'auto':'';
    panel.style.bottom=flip?'calc(100% + '+gap+'px)':'';
    const room=flip ? panel.getBoundingClientRect().bottom-top : bottom-panel.getBoundingClientRect().top;
    panel.style.setProperty('--stitch-filter-space',Math.max(0,Math.floor(room))+'px');
  }
  const resize=new ResizeObserver(fitPanel);
  if (dialog && panel) {
    resize.observe(dialog);resize.observe(menu.closest('.stitch-controls')||menu);
    dialog.addEventListener('scroll',fitPanel,bound);
    window.addEventListener('resize',fitPanel,bound);
    window.visualViewport?.addEventListener('resize',fitPanel,bound);
    window.visualViewport?.addEventListener('scroll',fitPanel,bound);
  }
  const items=[...new Map(points.map(point=>[point.id,point])).values()];
  const availableKeys=new Set(items.map(pointKey)), counts=new Map();
  let draft=new Set(applied);
  const labels=[], parents=[], children=[];
  const t=(zh,en)=>getLanguage()==='en'?en:zh;
  function translated(node,zh,en) {
    labels.push({node,zh,en});
    return node;
  }
  function action(parent,key,zh,en,fn) {
    const button=translated(make('button',parent),zh,en);
    button.type='button';button.dataset.filterAction=key;
    button.addEventListener('click',fn,bound);
  }
  function checkbox(host,words) {
    const label=make('label',host);
    const input=make('input',label);input.type='checkbox';
    translated(make('span',label),...words);
    make('small',label);
    return input;
  }
  function preset(next) {draft=new Set(next);paint();}
  const actions=make('div',host,'stitch-filter-actions');
  action(actions,'all','全选','Select all',()=>preset(allKeys));
  action(actions,'none','清空','Clear',()=>preset([]));
  action(actions,'reset','恢复默认','Defaults',()=>preset(defaults));
  const sections=make('div',host,'stitch-filter-groups');
  for (const [sectionId,section] of Object.entries(filterSections)) {
    const present=section.kinds.filter(kind=>keysFor(kind).some(key=>availableKeys.has(key)));
    if (!present.length) continue;
    const field=make('fieldset',sections,'stitch-filter-group');field.dataset.group=sectionId;
    translated(make('legend',field),...section.title);
    const rows=make('div',field,'stitch-filter-rows');
    for (const kind of present) {
      const all=keysFor(kind), here=all.filter(key=>availableKeys.has(key));
      const row=make('div',rows,'stitch-filter-kind');row.dataset.kind=kind;
      const input=checkbox(row,groups[kind]);
      input.dataset.kind=kind;
      parents.push({input,here});
      input.addEventListener('change',()=>{
        for (const key of all) if (input.checked) draft.add(key); else draft.delete(key);
        paint();
      },bound);
      if (!subtypeLabels[kind]) continue;
      const types=make('details',row,'stitch-filter-subtypes');types.dataset.kind=kind;
      const summary=translated(make('summary',types),'细分','Types');
      const list=make('div',types,'stitch-filter-children');
      for (const key of here) {
        const type=key.slice(kind.length+1);
        const child=checkbox(list,subtypeLabels[kind][type]);
        child.dataset.parent=kind;child.dataset.subtype=type;
        child.addEventListener('change',()=>{
          if (child.checked) draft.add(key); else draft.delete(key);
          paint();
        },bound);
        children.push({key,input:child});
      }
      labels.push({node:summary,attribute:'aria-label',zh:groups[kind][0]+'细分',en:groups[kind][1]+' by type'});
    }
  }
  const footer=make('div',host,'stitch-filter-footer');
  const status=make('span',footer,'stitch-filter-status');status.setAttribute('role','status');
  function close() {menu.open=false;trigger.focus({preventScroll:true});}
  action(footer,'cancel','取消','Cancel',()=>{draft=new Set(applied);paint();close();});
  action(footer,'apply','应用','Apply',()=>{
    applied=new Set(draft);
    try {sessionStorage.setItem(storageKey,JSON.stringify([...applied]));} catch { /* Retain the selection in memory. */ }
    close();onApply?.();
  });
  function paint() {
    for (const {input,here} of parents) {
      const present=here.filter(key=>counts.has(key));
      const enabled=present.filter(key=>draft.has(key)).length;
      input.disabled=!present.length;
      input.checked=enabled>0 && enabled===present.length;
      input.indeterminate=enabled>0 && enabled<present.length;
      input.parentElement.querySelector('small').textContent=String(present.reduce((n,key)=>n+counts.get(key),0));
    }
    for (const {input,key} of children) {
      input.disabled=!counts.has(key);input.checked=!input.disabled && draft.has(key);
      input.parentElement.querySelector('small').textContent=String(counts.get(key)||0);
    }
    const count=[...counts].reduce((n,[key,total])=>n+(draft.has(key)?total:0),0);
    const total=[...counts.values()].reduce((n,value)=>n+value,0);
    status.textContent=t('已选 '+count+' / '+total+' 个点位',count+' / '+total+' markers selected');
  }
  function refresh() {
    counts.clear();
    for (const p of items) {
      if (!visiblePoint(p)) continue;
      const key=pointKey(p);counts.set(key,(counts.get(key)||0)+1);
    }
    for (const {node,attribute,zh,en} of labels) {
      if (attribute) node.setAttribute(attribute,t(zh,en));
      else node.textContent=t(zh,en);
    }
    if (!menu.open) draft=new Set(applied);
    paint();fitPanel();
  }
  menu.addEventListener('toggle',event=>{
    if (event.target===menu) {draft=new Set(applied);paint();fitPanel();}
  },bound);
  (dialog||menu).addEventListener('keydown',event=>{
    if (menu.open && event.key==='Escape') {
      event.preventDefault();event.stopPropagation();
      draft=new Set(applied);paint();close();
    }
  },bound);
  dialog?.addEventListener('pointerdown',event=>{
    if (menu.open && !menu.contains(event.target)) menu.open=false;
  },bound);
  const self={
    matches:point=>visiblePoint(point) && applied.has(pointKey(point)),
    getSelection:()=>new Set(applied),
    refresh,
    destroy() {
      listeners.abort();resize.disconnect();
      if (mounted.get(host)===self) {
        if (panel) {
          panel.style.removeProperty('--stitch-filter-space');panel.style.top='';panel.style.bottom='';
        }
        menu.open=false;host.replaceChildren();mounted.delete(host);
      }
    }
  };
  mounted.set(host,self);
  host.dataset.floor=String(floor);
  refresh();
  return self;
}
