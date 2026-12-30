// Reuse the tactical map's checkboxes, results, route guide and records.
// Only the standalone map gets the shelf controls. The roam overlay has its own tool layout.
export function mountFilterDrawer({stage,filters,choose,applyPreset}) {
  const heading=stage.querySelector('.scene-heading');
  if(!heading || stage.hasAttribute('data-roam'))return null;
  const panel=filters.querySelector('.poi-filter-panel');
  const summary=filters.querySelector('summary');
  const search=panel.querySelector('.poi-search');
  const categories=panel.querySelector('.poi-categories');
  const routes=panel.querySelector('.poi-routes');
  const info=panel.querySelector('.poi-references');
  const copy=[];
  function make(tag,name,labels){
    const el=document.createElement(tag);
    el.className=name;
    if(tag==='button')el.type='button';
    if(labels)copy.push([el,labels]);
    return el;
  }
  const dock=make('div','scene-dock');
  dock.id='dw-filter-dock';
  dock.setAttribute('role','group');
  const presets=[
    ['all','综合','All','spawn'],['loot','资源','Loot','mechanical'],
    ['combat','敌人','Enemies','enemy'],['doors','卡房','Cards','keyroom']
  ];
  for(const [key,zh,en,icon] of presets) {
    const button=make('button','dw-preset');
    button.dataset.preset=key;
    button.innerHTML='<span class="atlas-layer-icon" aria-hidden="true">'+window.DUKEMapSymbols.svg(icon)+'</span>';
    button.append(make('span','',[zh,en]));
    button.onclick=()=>{filters.open=false;applyPreset(key);};
    dock.append(button);
  }
  dock.append(filters);
  stage.querySelector('.map-dock').append(dock);
  const sliders='<svg class="scene-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h16M4 12h16M4 19h16M8 3v4M16 10v4M9 17v4"/></svg>';
  const lens='<svg class="scene-icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.7"/><path d="m15.2 15.2 5.5 5.5"/></svg>';
  summary.innerHTML=sliders;
  summary.append(make('span','',['筛选','Filters']));
  const find=make('button','scene-find');
  find.innerHTML=lens;
  find.append(make('span','',['查找点位','Find a marker']));
  const key=make('kbd','');key.textContent='/';find.append(key);
  heading.append(find);
  panel.id='dw-filter-panel';
  find.setAttribute('aria-controls',panel.id);
  summary.setAttribute('aria-controls',panel.id);

  const back=make('button','dw-filter-back',['←  返回地图','←  Back to map']);
  const title=make('h2','',['黑水基地','Darkwater']);
  const count=make('div','dw-filter-count');
  const tabs=make('div','dw-filter-tabs');
  const scroll=make('div','dw-filter-content');
  const points=make('section','dw-filter-points');
  const itinerary=make('section','dw-filter-routes');
  const sources=make('section','dw-filter-info');
  const typeHead=make('div','dw-types-head');
  const selectAll=make('button','',['全选','Select all']);
  const clear=make('button','',['清空','Clear']);
  selectAll.onclick=()=>applyPreset('everything');
  clear.onclick=()=>applyPreset('none');
  typeHead.append(make('strong','',['点位类型','Marker types']),selectAll,clear);
  const searchWrap=panel.querySelector('.poi-search-wrap');
  searchWrap.insertAdjacentHTML('afterbegin',lens);
  points.append(searchWrap,panel.querySelector('.poi-results'),panel.querySelector('.poi-load-state'),
    typeHead,categories,panel.querySelector('.poi-hidden-points'));
  // The first rows are the common containers, including briefcases.
  categories.prepend(categories.querySelector('[data-category=loot]'));
  for(const group of [...categories.children,routes]){
    group.removeAttribute('name');
    group.open=true;
  }
  categories.querySelector('.poi-container-types').open=true;
  const plan=make('button','dw-filter-plan',['规划路线 ↗','Plan route ↗']);
  plan.onclick=()=>{
    const planner=stage.querySelector('#dw-plan');
    filters.open=false;
    planner.open=true;
    planner.querySelector('summary').focus({preventScroll:true});
  };
  itinerary.append(plan,routes);
  info.open=true;
  sources.append(info);
  scroll.append(points,itinerary,sources);
  panel.replaceChildren(back,title,count,tabs,scroll);
  function switchPane(name){
    for (const button of tabs.children) {
      const active=button.dataset.pane===name;
      button.setAttribute('aria-pressed',String(active));
      document.getElementById(button.getAttribute('aria-controls')).hidden=!active;
    }
    scroll.scrollTop=0;
  }
  for(const [name,pane,labels] of [
    ['points',points,['点位','Markers']],['routes',itinerary,['路线','Routes']],['info',sources,['资料','Info']]
  ]){
    const button=make('button','',labels);
    pane.id='dw-filter-'+name;
    button.dataset.pane=name;
    button.setAttribute('aria-controls',pane.id);
    button.onclick=()=>switchPane(name);
    tabs.append(button);
  }
  switchPane('points');
  function close(){
    filters.open=false;
    summary.focus({preventScroll:true});
  }
  back.onclick=close;
  const sync=()=>{
    find.setAttribute('aria-expanded',String(filters.open));
    summary.setAttribute('aria-expanded',String(filters.open));
  };
  filters.addEventListener('toggle',()=>{
    sync();
    if(!filters.open){
      switchPane('points');
      if(search.value){
        search.value='';
        search.dispatchEvent(new Event('input'));
      }
    }
  });
  sync();
  find.onclick=()=>{
    if(filters.hidden)return;
    filters.open=true;
    switchPane('points');
    search.focus({preventScroll:true});
  };
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape' && filters.open){e.preventDefault();close();}
    if(e.key==='/'&&!e.target.closest('input,textarea,select,[contenteditable]')){
      e.preventDefault();find.click();
    }
  });
  stage.addEventListener('pointerdown',e=>{
    if(filters.open&&!dock.contains(e.target)&&!find.contains(e.target))filters.open=false;
  },true);
  panel.querySelector('.poi-results').addEventListener('click',e=>{
    if(e.target.closest('button'))filters.open=false;
  });
  function translate(){
    for(const [node,labels] of copy)node.textContent=choose(...labels);
    dock.setAttribute('aria-label',choose('点位筛选','Marker filters'));
    search.placeholder=choose('搜索点位名称、编号','Search marker name or ID');
  }
  function refresh(total,visible,mode){
    count.textContent=total==null ? '…' : choose('显示 '+visible+' / '+total+' 个点位',visible+' / '+total+' markers shown');
    for(const button of dock.querySelectorAll('[data-preset]')){
      button.setAttribute('aria-pressed',String(mode===button.dataset.preset));
      button.disabled=total==null;
    }
    clear.disabled=selectAll.disabled=total==null;
  }
  return {translate,refresh};
}
