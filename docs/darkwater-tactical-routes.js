// Only confirmed landmarks, grouped by step. The two hall entrances are alternatives.
const routes=[
  {
    floors:'1F → 2F',
    title:['能源层 → 实验层','Energy → Laboratory'],
    hint:['先开总控电闸，激活跨层电梯。','Activate the master switch to power the elevator.'],
    steps:[
      [['173200154:201','开启总控电闸','Master power switch']],
      [['173200070:201','跨层电梯 · 能源层','Interfloor elevator · Energy']],
      [['173200070:202','跨层电梯 · 实验层','Interfloor elevator · Lab']]
    ]
  },
  {
    floors:'2F → 3F',
    title:['实验层 → 阿塔庄园','Laboratory → Ata Manor'],
    hint:['梯厅入口二选一。通行条件以本局提示为准，庄园到达口不能返程。','Use either hall entrance. Check access requirements in this run. No return from the manor landing.'],
    steps:[
      [['173200099:203','梯厅入口 · 供电中心','Hall via Power Center'],['173200096:203','梯厅入口 · 研究区','Hall via Research Area']],
      [['173200257:201','查看顶层电梯刷卡处','Check the card reader']],
      [['173200257:202','查看专用电梯闸门','Check the elevator gate']],
      [['173200256:202','顶层专用电梯 · 梯厅','Private elevator · Hall']],
      [['173200256:201','阿塔庄园 · 到达口','Ata Manor · Arrival']]
    ]
  }
];

// Use exactly the same verified stops as the built-in guides. Only the
// player can insert a suggestion. Do not infer a reverse trip.
export function routeConnections(from,to,choose) {
  if (!from || !to || from.floor>=to.floor) return [];
  const [energy,manor]=routes;
  const usesManor=to.floor===3;
  const entries=usesManor ? manor.steps[0] : [null];
  const suggestions=[];
  for (const entrance of entries) {
    if (from.floor===2 && entries.some(option=>option[0]===from.id) && entrance[0]!==from.id) continue;
    const path=[];
    if (from.floor===1) path.push(...energy.steps.map(step=>step[0][0]));
    if (usesManor) path.push(entrance[0],...manor.steps.slice(1).map(step=>step[0][0]));
    const end=path.indexOf(to.id);
    const ids=path.slice(path.indexOf(from.id)+1,end<0?undefined:end);
    if (!ids.length || suggestions.some(s=>s.ids.join('|')===ids.join('|'))) continue;
    const via=entrance && ids.includes(entrance[0]) ? choose(entrance[1],entrance[2]) :
      (usesManor ? choose('顶层专用电梯','Private elevator') : choose('跨层电梯','Interfloor elevator'));
    suggestions.push({ids,via});
  }
  return suggestions;
}

function liftInfo(p,other,choose) {
  if (p?.kind!=='elevator' || !other || other.pairId!==p.id) return '';
  if (p.canDepart===false || other.canDepart===false) {
    const [a,b]=p.canDepart===false ? [other,p] : [p,other];
    return choose('单向','One way')+' · '+a.floor+'F → '+b.floor+'F';
  }
  if (p.canDepart && other.canDepart) return choose('双向 · 上下均可乘坐','Two way · Both ends accessible');
  if (p.canDepart || other.canDepart) {
    const [a,b]=p.canDepart ? [p,other] : [other,p];
    return a.floor+'F → '+b.floor+'F · '+choose('返程待确认','Return unconfirmed');
  }
  return choose('仅确认配对 · 方向待确认','Paired stops · Direction unconfirmed');
}

export function createRouteGuide({categories,filters,detail,pointById,choose,select}) {
  const menu=document.createElement('details');
  menu.className='poi-routes poi-category';
  menu.setAttribute('name','tactical-poi-category');
  menu.innerHTML='<summary><span></span><small>1F → 3F</small></summary><div></div>';
  categories.before(menu);
  const mode=document.createElement('div'),nav=document.createElement('nav');
  mode.className='poi-lift-mode';
  nav.className='poi-route-nav';
  mode.hidden=nav.hidden=true;
  detail.querySelector('.poi-room').after(nav,mode);
  let current=null, entrance=null;
  const hidden=()=>window.DUKEPointVisibility.hidden('darkwater');
  const enabled=([id])=>pointById.has(id) && !hidden().has(id);
  function button(route,option,label) {
    const [id,zh,en]=option;
    const btn=document.createElement('button');
    btn.type='button';btn.dataset.step=id;
    btn.disabled=!enabled(option);
    btn.textContent=label+(btn.disabled?choose(' · 已隐藏',' · Hidden'):'');
    btn.title=btn.ariaLabel=label.includes(choose(zh,en)) ? btn.textContent : btn.textContent+' · '+choose(zh,en);
    btn.onclick=()=>{
      if (!enabled(option)) return;
      current=route;
      if (route.steps[0].includes(option)) entrance=id;
      filters.open=false;
      select(pointById.get(id),true);
    };
    return btn;
  }
  function refresh() {
    menu.hidden=!pointById.size;
    if (menu.hidden) return;
    menu.querySelector('span').textContent=choose('跨层路线','Floor routes');
    const options=menu.querySelector('div');
    options.replaceChildren();
    for (const route of routes) {
      const title=document.createElement('strong'),hint=document.createElement('p');
      title.textContent=route.floors+' · '+choose(...route.title);
      hint.textContent=choose(...route.hint);
      options.append(title,hint);
      route.steps.forEach((step,i)=>step.forEach((option,j)=>{
        const prefix=step.length>1 ? (i+1)+(j?'B':'A') : String(i+1);
        options.append(button(route,option,prefix+'　'+choose(option[1],option[2])));
      }));
    }
  }
  function show(p,other) {
    mode.textContent=liftInfo(p,other,choose);
    mode.hidden=!mode.textContent;
    const i=current?.steps.findIndex(step=>step.some(([id])=>id===p.id || (p.kind==='portal' && id===p.pairId))) ?? -1;
    nav.hidden=i<0;
    if (nav.hidden) {current=null;return;}
    nav.replaceChildren();
    nav.ariaLabel=choose('定位路线点位','Locate route markers');
    const count=document.createElement('span');
    count.textContent=current.floors+' · '+(i+1)+'/'+current.steps.length;
    nav.append(count);
    for (const direction of [-1,1]) {
      const step=current.steps[i+direction];
      if (!step) continue;
      const option=step.find(o=>o[0]===entrance && enabled(o)) || step.find(enabled) || step[0];
      const prev=direction<0;
      const btn=button(current,option,prev?choose('‹ 上一步','‹ Prev'):choose('下一步 ›','Next ›'));
      if (prev) nav.prepend(btn);else nav.append(btn);
    }
  }
  return {refresh,show,reset(){current=null;}};
}
