import {armorerCombat,setCounts} from './disc-set-effects.js?v=20261231-builds-1';
import {goalTiers,validTier,resolveBuildGoals,samples,stages,equippedPair,forDiscPlan,propNames} from './disc-planner-core.js?v=20261231-builds-1';
// Only the published Pages project uses the fixed DUKE API; never read an API host from input.
const API_ROOT=globalThis.location?.origin==='https://dotty77.github.io'&&globalThis.location.pathname.startsWith('/dukezzz-pages-test/')?'https://dukezzz.com':'';
const demoUrl='showcase-demo.json?v=20261117-disc-panel-launch-1';
import {mountExtensionSync} from './disc-extension-sync.js?v=20261230-follow-1';
import {officialToConfiguration} from './official-equipment.js?v=20261231-builds-1';
import {mountVisibleDiscImport} from './disc-visible-import.js?v=20261231-builds-1';
import {scoreEquippedDisc,getDiscScoreProfile,SCORE_RULES,withDiscScoreDefaults} from './disc-score.js?v=20261231-builds-1';
import {newConfiguration,normalizedToConfiguration,validateConfiguration,calculatePanel,formatProperty,inspectDiscRolls,evaluateDiscContributions} from './disc-planner-core.js?v=20261231-builds-1';
import {evaluateContext,assessUsable} from './disc-context.js?v=20261231-builds-1';
import {renderPanelEffects,renderDiscFitScore,standaloneSubstatScore,discFitMethod,formatPanelValue,panelStatName,statBreakdown,renderSetEffects,renderSlotFiveGuide,renderSlotFiveSources} from './disc-panel-display.js?v=20261231-builds-1';
import {applyPlanningScope} from './disc-scope.js?v=20261231-builds-1';
const $=id=>document.getElementById(id),el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
const DEFAULT_TIER='advanced';
let data,builds,equipment,details,graduation,mechanics,abilityCatalog,config,alternative='',planIndex=0,team=['',''],tier=DEFAULT_TIER,busy=false,controller,cacheUntil=0,cacheUid='';
let planningScope='solo',activeImport=null,preferredAgentId='';
let farmWorker=null,farmTimer,farmResult={status:'unknown'};
function scrollToDiscSection(id,focus=false){
  const target=document.getElementById(id);if(!target)return;
  if(focus){target.tabIndex=-1;target.focus({preventScroll:true});}
  target.style.scrollMarginTop=`${Math.ceil(document.querySelector('.site-header')?.getBoundingClientRect().height||74)+16}px`;
  target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
}
// Only the last explicitly chosen official connection follows top-bar selections.
// A restored plan or UID must never start an account read.
let syncGuide=null;
function useSyncGuide(next){
  if(syncGuide!==next)syncGuide?.cancel();
  syncGuide=next;
}
function mountQuickSwitch(){
  const tools=$('disc-head-actions');
  if(!tools)return;
  const trigger=el('button','disc-quick-agent');
  trigger.id='disc-quick-switch';trigger.type='button';
  trigger.setAttribute('popoverTarget','disc-quick-picker');
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-expanded','false');
  const portrait=el('img'),name=el('strong'),arrow=el('i');
  portrait.alt='';arrow.setAttribute('aria-hidden','true');
  trigger.append(portrait,name,arrow);
  const panel=el('div','disc-quick-picker');
  panel.id='disc-quick-picker';panel.setAttribute('popover','auto');
  panel.setAttribute('role','dialog');
  trigger.dataset.i18nSkip=panel.dataset.i18nSkip='';
  const search=el('input'),list=el('div','disc-quick-results');
  search.type='search';search.autocomplete='off';search.spellcheck=false;
  panel.append(search,list);
  tools.prepend(trigger);tools.append(panel);
  const en=()=>document.documentElement.lang==='en';
  const local=(zh,english)=>en()?english:zh;
  const display=a=>en()&&a.nameEn?a.nameEn:a.name;
  function sync(){
    const agent=details.agents[config.id];
    if(portrait.getAttribute('src')!==agent.icon)portrait.src=agent.icon;
    name.textContent=display(agent);
    trigger.title=panel.ariaLabel=local('切换代理人','Switch agent');
    trigger.ariaLabel=trigger.title+' · '+name.textContent;
    search.ariaLabel=search.placeholder=local('搜索代理人或阵营','Search agent or faction');
  }
  let choices=[];
  function render(){
    const query=search.value.trim().toLowerCase();
    const rows=document.createDocumentFragment();
    for(const {agent,id,saved,imported} of choices){
      if(query&&![agent.name,agent.nameEn,agent.fullName,agent.fullNameEn,agent.faction,agent.factionEn,id]
        .some(s=>s?.toLowerCase().includes(query)))continue;
      const row=el('button'),image=el('img'),label=el('span');
      row.type='button';row.dataset.quickId=id;
      row.setAttribute('aria-pressed',String(id===config.id));
      image.src=agent.icon;image.alt='';image.loading='lazy';
      const hint=id===config.id?local('当前','Current'):saved?local('本地配装','Saved build'):
        imported?local('本次导入','Imported'):local(agent.specialty,agent.specialtyEn);
      label.append(el('strong','',display(agent)),el('small','',hint));
      row.append(image,label);
      row.onclick=()=>{
        panel.hidePopover();
        if(id!==config.id){
          if(activeImport?.demo&&imported&&!saved)selectPlannerAgent(id,null,true);
          else selectPlannerAgent(id);
          // Take the request snapshot after loading the local fallback.
          if(!busy)syncGuide?.switchAgent();
        }
        trigger.focus({preventScroll:true});
      };
      rows.append(row);
    }
    if(!rows.childElementCount)rows.append(el('p','',local('未找到代理人','No matching agents')));
    list.replaceChildren(rows);
    list.scrollTop=0;
  }
  function align(){
    const rect=trigger.getBoundingClientRect();
    panel.style.top=Math.round(rect.bottom+8)+'px';
    panel.style.right=Math.max(12,Math.min(innerWidth-rect.right,innerWidth-panel.offsetWidth-12))+'px';
  }
  function refreshChoices(){
    // A remembered UID alone is not an active showcase. Other imports use the full roster.
    const showcase=activeImport?.uid?activeImport.configs:null;
    const last=readPlanAt(SAVED_PLAN_KEY)?.config.id;
    choices=Object.values(details.agents).filter(a=>Object.hasOwn(data.agents,a.id)&&
      (!showcase||showcase.has(String(a.id)))).map(agent=>{
      const id=String(agent.id),saved=id===last||readPlanAt(AGENT_PLAN_PREFIX+id)?.config.id===id;
      const imported=!!activeImport?.configs.has(id);
      return {agent,id,saved,imported,order:id===config.id?0:saved?1:imported?2:3};
    }).sort((a,b)=>a.order-b.order||Number(b.id)-Number(a.id));
    render();
  }
  // A pending import can finish while the picker is already open.
  new MutationObserver(()=>{
    if(panel.matches(':popover-open'))refreshChoices();
  }).observe($('disc-showcase-agents'),{childList:true});
  // Rebuild before the list can be seen or clicked. The toggle event is async.
  panel.addEventListener('beforetoggle',event=>{
    if(event.newState==='open'){search.value='';refreshChoices();}
  });
  panel.addEventListener('toggle',()=>{
    const open=panel.matches(':popover-open');
    trigger.setAttribute('aria-expanded',String(open));
    window.removeEventListener('resize',align);
    if(!open)return;
    align();
    window.addEventListener('resize',align);
    if(matchMedia('(pointer:fine)').matches)search.focus({preventScroll:true});
  });
  search.oninput=render;
  panel.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'){
      e.preventDefault();e.stopPropagation();panel.hidePopover();trigger.focus({preventScroll:true});return;
    }
    if(e.key==='Enter'&&e.target===search){e.preventDefault();list.querySelector('button')?.click();return;}
    if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key))return;
    if(e.target===search&&(e.key==='ArrowLeft'||e.key==='ArrowRight'))return;
    const items=[...list.querySelectorAll('button')];
    const index=items.indexOf(e.target),cols=getComputedStyle(list).gridTemplateColumns.split(' ').length;
    const step={ArrowDown:cols,ArrowUp:-cols,ArrowRight:1,ArrowLeft:-1}[e.key];
    e.preventDefault();
    if(index<0)(step>0?items[0]:items.at(-1))?.focus();
    else if(index+step<0)search.focus();
    else items[index+step]?.focus();
  });
  new MutationObserver(sync).observe($('disc-profile-identity'),{childList:true});
  window.addEventListener('dukelanguagechange',()=>{sync();if(panel.matches(':popover-open'))render();});
  sync();
}
function mountBuildSettings(){
  const dialog=$('disc-character'), trigger=$('disc-settings-open');
  const open=()=>{
    if(dialog.open)return;
    dialog.showModal();
    $('disc-agent').focus({preventScroll:true});
  };
  trigger.disabled=false;
  trigger.addEventListener('click',open);
  dialog.addEventListener('change',({target})=>{
    if(target.id&&!target.isConnected)$(target.id)?.focus({preventScroll:true});
  });
  dialog.addEventListener('close',()=>{
    if(location.hash==='#disc-character')history.replaceState(history.state,'',location.pathname+location.search);
    trigger.focus({preventScroll:true});
  });
  const followLink=()=>{if(location.hash==='#disc-character')open();};
  window.addEventListener('hashchange',followLink);
  followLink();
}
const importToggle=$('disc-import-toggle'),importOptions=$('disc-import-options');
function setImportOptions(open){
  importToggle.setAttribute('aria-expanded',String(open));
  importOptions.hidden=!open;
}
importToggle.addEventListener('click',()=>setImportOptions(importOptions.hidden));
function followImportLink(){
  const section=location.hash;
  if(/^#disc-(visible-import|hoyolab-sync|cn-sync|global-sync|mys-browser-sync|import-options)$/.test(section))setImportOptions(true);
  if(/^#disc-(global-sync|hoyolab-sync)$/.test(section))$('disc-global-sync').open=true;
  if(/^#disc-(cn-sync|mys-browser-sync)$/.test(section))$('disc-cn-sync').open=true;
}
followImportLink();
window.addEventListener('hashchange',followImportLink);
// Section controls stay on this document even with a site-root <base>.
for(const control of document.querySelectorAll('[data-disc-section]')){
  control.addEventListener('click',()=>scrollToDiscSection(control.dataset.discSection,true));
}
const clone=x=>JSON.parse(JSON.stringify(x)),name=id=>data.properties[id]?.name||String(id),fmt=(id,v)=>formatProperty(id,v,data);
function uiText(tag,zh,en,cls=''){const n=el(tag,cls,zh);n.dataset.i18nEn=en;return n;}
function maximumPlanningLevels(value){return {...value,level:60,promotion:6,weaponLevel:60,weaponBreak:5,core:value.core??6};}
function setPlanningTeam(value){
  const entries=Array.isArray(value)?value:[];
  team=[0,1].map(i=>{const id=String(entries[i]??'');return Object.hasOwn(details.agents,id)?id:'';});
  planningScope=team.some(Boolean)?'team':'solo';
}
function setImportStatus(zh,en){$('disc-import-status').replaceChildren(uiText('span',zh,en));}

// Keep the last valid inputs per agent, never account data or credentials.
// The current key stays compatible with older builds and unqualified links.
const AGENT_PLAN_PREFIX='duke-disc-planner-agent-v1-';
const SAVED_PLAN_KEY='duke-disc-planner-current-v1',SAVED_PLAN_LIMIT=16000;
let planStorageReady=false,planStorageFailed=false,archiveTemplate='';
// A blank imported or edited disc can match a default template byte for byte.
// Track ownership separately so changing an engine cannot replace such discs.
let automaticDiscs=false;
function savedPlanStatus(zh='',en=''){
  let status=$('disc-save-status');
  if(!status){status=el('p','disc-muted');status.id='disc-save-status';status.setAttribute('role','status');$('disc-import-status').after(status);}
  status.replaceChildren(...(zh?[uiText('span',zh,en)]:[]));status.hidden=!zh;
}
function savedConfiguration(value){
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const id=v=>typeof v==='string'&&/^\d*$/.test(v)?v:typeof v==='number'&&Number.isSafeInteger(v)&&v>0?String(v):null;
  if(!object(value)||!Array.isArray(value.discs)||value.discs.length!==6)return null;
  const result={};
  for(const key of ['id','weaponId']){result[key]=id(value[key]);if(result[key]===null)return null;}
  for(const key of ['level','promotion','core','cinema','weaponLevel','weaponBreak','refinement'])result[key]=value[key];
  if(value.level!==60||value.promotion!==6||value.weaponLevel!==60||value.weaponBreak!==5)return null;
  if(Object.hasOwn(value,'route')){if(!['','critical','anomaly','crit'].includes(value.route))return null;result.route=value.route;}
  if(value.awakenedAbility===true)result.awakenedAbility=true;
  result.discs=[];
  for(const disc of value.discs){
    if(!object(disc)||!Array.isArray(disc.subs)||disc.subs.length>4||id(disc.setId)===null||typeof disc.locked!=='boolean')return null;
    const next={slot:disc.slot,setId:id(disc.setId),mainId:disc.mainId,level:disc.level,initial:disc.initial,subs:[],locked:disc.locked};
    for(const key of ['absent','unsupported'])if(Object.hasOwn(disc,key)){if(typeof disc[key]!=='boolean')return null;next[key]=disc[key];}
    for(const sub of disc.subs){if(!object(sub))return null;next.subs.push({id:sub.id,rolls:sub.rolls});}
    result.discs.push(next);
  }
  result.discs.sort((a,b)=>a.slot-b.slot);
  return validateConfiguration(result,data).length?null:result;
}
function savedPlan(value){
  if(!value||typeof value!=='object'||value.schema!=='duke-disc-planner-current-1')return null;
  const configuration=savedConfiguration(value.config);if(!configuration)return null;
  if(!Array.isArray(value.team)||value.team.length!==2||value.team.some(id=>typeof id!=='string'||id!==''&&!Object.hasOwn(details.agents,id)))return null;
  if(!validTier(value.tier))return null;
  const alt=mechanics.agents[configuration.id]?.alternatives?.find(a=>a.id===value.alternative);
  if(typeof value.alternative!=='string'||value.alternative!==''&&!alt)return null;
  const plans=alt?.sets||builds.agents[configuration.id]?.sets||[];
  if(!Number.isInteger(value.planIndex)||value.planIndex<0||value.planIndex>=Math.max(1,plans.length))return null;
  const scope=value.team.some(Boolean)?'team':'solo';if(value.scope!==scope)return null;
  // Older releases require this field when restoring a saved build.
  return {schema:'duke-disc-planner-current-1',config:configuration,team:[...value.team],scope,alternative:value.alternative,tier:value.tier,mode:'improve',planIndex:value.planIndex,
    ...(value.tier==='starter'?{tierSelected:true}:{}),
    ...(value.editedBlank===true&&configuration.discs.every(d=>!d.subs.length)?{editedBlank:true}:{})};
}
function readPlanAt(key){
  try{
    const raw=localStorage.getItem(key);
    if(!raw||raw.length>SAVED_PLAN_LIMIT)return null;
    const stored=JSON.parse(raw);
    // Earlier versions auto-saved Starter even if the user never opened Farming.
    if(stored?.tier==='starter'&&stored.tierSelected!==true)stored.tier=DEFAULT_TIER;
    return savedPlan(stored);
  }catch{return null;}
}
function readSavedPlan(id){
  const latest=readPlanAt(SAVED_PLAN_KEY);
  if(!Object.hasOwn(data.agents,id)||latest?.config.id===id)return latest;
  const plan=readPlanAt(AGENT_PLAN_PREFIX+id);
  return plan?.config.id===id?plan:null;
}
function archiveConfiguration(id,cinema=0,rank=1,selection={}){
  const profile=graduation.agents[id],build=builds.agents[id];
  if(!profile||!build?.review){
    const fresh=newConfiguration(id,build,equipment,data);
    return {...fresh,cinema,weaponId:rank?fresh.weaponId:'',refinement:rank||1};
  }
  const {config:sample}=samples(build,details.agents[id],profile,equipment,data,cinema,rank,selection);
  return {...sample,discs:sample.discs.map(d=>({...d,subs:[]}))};
}
function isOldTemplate(plan){
  const c=plan.config;
  if(plan.editedBlank||plan.team.some(Boolean)||plan.alternative||plan.planIndex!==0||
    c.discs.some(d=>d.locked||d.subs.length||d.absent||d.unsupported))return false;
  // Older versions autosaved even a visit. Match the entire untouched six-disc template.
  const rank=String(equipment.agents[c.id]?.signatureEngineId)===c.weaponId?c.refinement:0;
  // Only the exact legacy A-Rank placeholder can be an old rank=0 template.
  // An empty slot is a deliberate choice, as are other non-signature engines.
  if(!rank&&(!c.weaponId||c.weaponId!==builds.agents[c.id]?.review?.alternateEngine))return false;
  const sample=archiveConfiguration(c.id,c.cinema,rank);
  const key=equipmentKey(c);
  if(key===equipmentKey({...sample,weaponId:c.weaponId}))return true;
  // Older auto-saves may have used the first listed pair or raw main stats.
  const build=builds.agents[c.id],first=build.sets[0];
  const old=archiveConfiguration(c.id,c.cinema,rank,{four:first.fourPieceId,two:first.twoPieceIds[0]});
  if(key===equipmentKey({...old,weaponId:c.weaponId}))return true;
  return key===equipmentKey(newConfiguration(c.id,build,equipment,data));
}
function syncPlannerAddress(){
  if(activeImport?.demo)return;
  const url=new URL(location.href),q=url.searchParams;
  if(q.get('agent')!==config.id){
    q.set('agent',config.id);q.delete('cinema');q.delete('rank');q.delete('four');q.delete('two');
  }
  if(q.has('four')||q.has('two')){
    const pair=equippedPair(builds.agents[config.id],config.discs);
    for(const key of ['four','two'])if(pair[key])q.set(key,pair[key]);else q.delete(key);
  }
  if(q.has('tier'))q.set('tier',tier);
  if(q.has('cinema')||q.has('rank')||archiveTemplate&&q.has('tier')){
    q.set('cinema',config.cinema);
    q.set('rank',String(equipment.agents[config.id]?.signatureEngineId)===String(config.weaponId)?config.refinement:0);
  }
  if(url.href!==location.href)history.replaceState(history.state,'',url.pathname+url.search+url.hash);
}
function saveCurrentPlan(acceptShowcase=false,editedBlank=true){
  if(!planStorageReady||activeImport?.demo&&!(acceptShowcase&&activeImport.canSave))return false;
  syncPlannerAddress();
  if(archiveTemplate){
    if(!team.some(Boolean)&&!alternative&&planIndex===equippedPlanIndex(config)&&equipmentKey(config)===archiveTemplate)return;
    archiveTemplate='';
  }
  try{
    const count=currentBuild().sets?.length||1;
    const value=savedPlan({schema:'duke-disc-planner-current-1',config,team,scope:planningScope,alternative,tier,planIndex:Math.min(planIndex,count-1),editedBlank});
    if(!value)return false;
    const raw=JSON.stringify(value);if(raw.length>SAVED_PLAN_LIMIT)return false;
    if(raw===localStorage.getItem(SAVED_PLAN_KEY))return true;
    // Archive only when changing agents. Bound storage to one validated record per roster ID.
    const old=readPlanAt(SAVED_PLAN_KEY);
    if(old&&old.config.id!==value.config.id&&Object.hasOwn(data.agents,old.config.id)){
      localStorage.setItem(AGENT_PLAN_PREFIX+old.config.id,JSON.stringify(old));
    }
    localStorage.setItem(SAVED_PLAN_KEY,raw);
    if(planStorageFailed){planStorageFailed=false;savedPlanStatus();}
    return true;
  }catch{
    planStorageFailed=true;savedPlanStatus('浏览器未能保存配装，离开前可导出方案。','This browser could not save the build. Export it before leaving.');
    return false;
  }
}
// End current-plan persistence.

const PUBLIC_UID_KEY='duke-disc-public-uid-v1';
const validPublicUid=value=>typeof value==='string'&&/^[1-9][0-9]{5,9}$/.test(value);
let lastPublicUid='';
try{const saved=localStorage.getItem(PUBLIC_UID_KEY);if(validPublicUid(saved))lastPublicUid=saved;}catch{}
// Keep only the last successful public roster and the fields needed to rebuild
// its equipment, separate from per-agent edits. Never store the player profile.
const SHOWCASE_KEY='duke-disc-public-showcase-v1';
const showcaseFields=['uid','agents','id','level','promotionLevel','coreSkillEnhancement','mindscape',
  'weapon','breakLevel','refinement','discs','slot','suitId','rarity','mainStats','subStats',
  'propertyId','value','baseValue','rollCount','propertyLevel'];
function clearPublicShowcase(){
  try{localStorage.removeItem(SHOWCASE_KEY);}catch{}
}
function savePublicShowcase(uid,agents){
  try{
    localStorage.setItem(SHOWCASE_KEY,JSON.stringify({uid,agents},showcaseFields));
  }catch{
    clearPublicShowcase();
    savedPlanStatus('展柜仅在本页可用，浏览器未能保存。','Showcase available on this page only. Browser storage failed.');
  }
}
function readPublicShowcase(){
  if(!lastPublicUid)return null;
  try{
    const raw=localStorage.getItem(SHOWCASE_KEY);
    if(!raw||raw.length>60*SAVED_PLAN_LIMIT)return null;
    const result=JSON.parse(raw);
    if(result?.uid!==lastPublicUid)return null;
    const configs=showcaseConfigs(result);
    for(const value of configs.values()){
      // Older or non-S discs can still be displayed as unsupported, just as on a fresh lookup.
      const check=maximumPlanningLevels(value);
      if(!savedConfiguration({...check,discs:check.discs.map(d=>d.unsupported?
        {slot:d.slot,setId:'',mainId:d.mainId,level:15,initial:4,subs:[],locked:false,absent:true}:d)}))return null;
    }
    const notice=['已恢复上次查询的展柜。','Restored the last showcase from this browser.'];
    return {uid:lastPublicUid,configs,notice};
  }catch{return null;}
}
function restorePublicShowcase(){
  const saved=readPublicShowcase();
  if(!saved)return;
  activeImport=saved;
  $('disc-showcase-agents').replaceChildren(...showcaseButtons(saved.configs));
  setImportStatus(...saved.notice);
}
function showPublicUidControls(){
  const refresh=!!lastPublicUid&&$('disc-uid').value.trim()===lastPublicUid;
  $('disc-fetch').replaceChildren(uiText('span',refresh?'更新展柜':'读取展柜',refresh?'Refresh showcase':'Read showcase'));
  $('disc-forget-uid').hidden=!lastPublicUid;
}
function rememberPublicUid(uid){
  lastPublicUid=uid;
  try{if(uid)localStorage.setItem(PUBLIC_UID_KEY,uid);else localStorage.removeItem(PUBLIC_UID_KEY);}catch{}
  showPublicUidControls();
}

function link(url,label){const a=el('a','',label);if(/^https:\/\//.test(url)||/^[\w.-]+\.html(?:[?#].*)?$/.test(url)){a.href=url;if(url.startsWith('https:')){a.target='_blank';a.rel='noopener noreferrer';}}return a;}
function textList(entries){const list=el('ul');for(const t of entries||[])list.append(el('li','',typeof t==='string'?t:t.text||t.note||t.condition||JSON.stringify(t)));return list;}
function selectField(label,entries,value,onchange,id){const l=el('label','disc-field',label),s=el('select');s.setAttribute('aria-label',label);if(id)s.id=id;for(const [v,t,en]of entries){const o=en?uiText('option',t,en):el('option','',t);o.value=v;s.append(o);}s.value=String(value);s.onchange=()=>onchange(s.value);l.append(s);return l;}
function searchableTeammateField(label,agents,value,onchange,id){
  const field=el('div','disc-field'),caption=el('label','',label),wrap=el('div','disc-combo');
  const input=el('input'),toggle=button('⌄',()=>{},'disc-combo-toggle'),list=el('div','disc-combo-list');
  const entries=[{id:'',name:'未选择'},...agents.map(a=>({id:String(a.id),name:a.name,fullName:a.fullName||''}))];
  let selected=String(value||''),matches=[],optionNodes=[],active=-1,opened=false;
  caption.htmlFor=id;input.id=id;input.type='text';input.autocomplete='off';input.spellcheck=false;
  input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
  input.setAttribute('aria-expanded','false');input.setAttribute('aria-controls',`${id}-listbox`);
  list.id=`${id}-listbox`;list.setAttribute('role','listbox');list.setAttribute('aria-label',`${label}候选`);list.hidden=true;
  toggle.tabIndex=-1;toggle.setAttribute('aria-label',`展开${label}候选`);
  const normalize=s=>s.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,'');
  const restore=()=>{input.dataset.i18nValue=selected?entries.find(a=>a.id===selected)?.name||'':'';input.value=window.DUKE_I18N.t(input.dataset.i18nValue);};
  function highlight(index,scroll=false){
    active=index;
    optionNodes.forEach((node,i)=>{node.classList.toggle('is-active',i===active);node.setAttribute('aria-selected',String(i===active));});
    if(optionNodes[active]){input.setAttribute('aria-activedescendant',optionNodes[active].id);if(scroll)optionNodes[active].scrollIntoView({block:'nearest'});}
    else input.removeAttribute('aria-activedescendant');
  }
  function close(){opened=false;list.hidden=true;input.setAttribute('aria-expanded','false');highlight(-1);restore();}
  function choose(entry){const changed=selected!==entry.id;selected=entry.id;close();if(changed)onchange(selected);}
  function show(query=''){
    const q=normalize(query),results=entries.slice(1).filter(a=>!q||window.DUKE_I18N.matches([a.name,a.fullName],q));
    matches=[entries[0],...results];list.replaceChildren();optionNodes=[];
    matches.forEach((entry,index)=>{
      const option=el('div','disc-combo-option',entry.name);option.id=`${id}-option-${index}`;
      option.setAttribute('role','option');option.dataset.value=entry.id;option.classList.toggle('is-selected',entry.id===selected);
      option.onmousedown=e=>e.preventDefault();
      option.onclick=()=>choose(entry);option.onpointermove=e=>{if(e.pointerType==='mouse')highlight(index);};
      list.append(option);optionNodes.push(option);
    });
    if(!results.length){const empty=el('div','disc-combo-empty','没有找到匹配的代理人');empty.setAttribute('role','status');list.append(empty);}
    opened=true;list.hidden=false;input.setAttribute('aria-expanded','true');highlight(q&&results.length?1:-1);list.scrollTop=0;
  }
  input.onfocus=()=>{show();input.select();};
  input.onclick=()=>{if(!opened){show();input.select();}};
  input.oninput=()=>show(input.value);
  input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();if(!opened)show();
      highlight(active<0?(e.key==='ArrowDown'?0:matches.length-1):(active+(e.key==='ArrowDown'?1:-1)+matches.length)%matches.length,true);
    }else if(e.key==='Enter'&&opened){e.preventDefault();if(matches[active])choose(matches[active]);}
    else if(e.key==='Escape'&&opened){e.preventDefault();e.stopPropagation();close();}
  };
  toggle.onpointerdown=e=>e.preventDefault();
  toggle.onclick=()=>{if(opened)close();else{input.focus();show();input.select();}};
  wrap.addEventListener('focusout',e=>{if(!wrap.contains(e.relatedTarget))close();});
  restore();wrap.append(input,toggle,list);field.append(caption,wrap);return field;
}
const range=(n,start=0)=>Array.from({length:n-start+1},(_,i)=>[i+start,String(i+start)]);
function numberField(label,value,min,max,onchange){const l=el('label','disc-field',label),i=el('input');i.type='number';i.min=min;i.max=max;i.value=value;i.setAttribute('aria-label',label);i.onchange=()=>onchange(Number(i.value));l.append(i);return l;}
function checkbox(label,checked,onchange){const l=el('label','disc-check'),i=el('input');i.type='checkbox';i.checked=checked;i.onchange=()=>onchange(i.checked);l.append(i,document.createTextNode(label));return l;}
function button(label,fn,cls=''){const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;}
function sourceDetails(title,texts){const d=el('details','disc-source-details');d.append(el('summary','',title));for(const t of texts||[]){const p=el('p');for(const part of Array.isArray(t)?t:[t])p.append(el('span','',part));d.append(p);}return d;}
function currentBuild(input=config){
  const b=clone(builds.agents[config.id]),alt=mechanics.agents[config.id]?.alternatives?.find(a=>a.id===alternative);
  if(alt){
    b.mainStatIds=alt.mainStatIds;
    b.conditionalMainStatIds=alt.conditionalMainStatIds;
    b.slot5Guide=alt.slot5Guide;
    b.effectiveSubstats={...b.effectiveSubstats,primaryIds:alt.primaryIds,secondaryIds:alt.secondaryIds,mode:alt.primaryIds.length?'core-substats':'supplement-only'};
    b.reasons=[alt.label,...alt.conditions];b.alternativeId=alt.id;b.alternativeSource=alt.sourceUrl;
    b.personalDamageSubstatsAreOptional=!!alt.personalDamageSubstatsAreOptional;
    if(alt.sets)b.sets=alt.sets;
    else{b.setsUnverified=true;b.reasons.push('下方套装沿用原搭配，仅作参考；本流派的套装尚未独立核实，请结合原文选择。');}
  }
  return withDiscScoreDefaults(forDiscPlan(b,equippedPair(b,input.discs).four));
}
function currentContext(input=config){return evaluateContext({config:input,team,scope:planningScope,build:currentBuild(input),profile:graduation.agents[config.id],agent:details.agents[config.id],details,abilityAgents:abilityCatalog?.agents,alternative:mechanics.agents[config.id]?.alternatives?.find(a=>a.id===alternative)});}
function checkList(checks){const root=el('div','disc-context-checks');for(const c of checks){const card=el('details',`disc-context-check is-${c.status}`);card.dataset.check=c.id;card.open=c.status==='unmet';card.append(el('summary','',`${c.status==='met'?'✓ 已确认':c.status==='excluded'?'本次不核对':c.status==='unmet'?'需调整':'待确认'} · ${c.label}`),el('p','',c.reason));root.append(card);}return root;}
function queueFarmRefresh(){
  clearTimeout(farmTimer);
  farmWorker?.terminate();
  farmWorker=null;
  let status='calculating';
  if(validateConfiguration(config,data).length)status='invalid';
  else if(tier==='usable')status='usable';
  else if(!config.discs.some(d=>!d.absent&&d.subs.length))status='unknown';
  farmResult={status};
  updateFarmView();
  if(status==='calculating')farmTimer=setTimeout(estimateFarming,250);
}
function estimateFarming(){
  let worker;
  const finish=result=>{
    if(worker&&worker!==farmWorker)return;
    worker?.terminate();
    farmWorker=null;
    farmResult=result;
    updateFarmView();
  };
  try{
    worker=new Worker(new URL('./disc-planner-worker.js?v=20261231-builds-1',import.meta.url),{type:'module'});
    farmWorker=worker;
    worker.onmessage=({data:message})=>finish(message.result||{status:'unavailable'});
    worker.onerror=event=>{event.preventDefault();finish({status:'unavailable'});};
    worker.onmessageerror=()=>finish({status:'unavailable'});
    worker.postMessage({operation:'farming',config,data,rows:targetRows().rows,build:currentBuild(),options:{scope:planningScope,useReference:true,planIndex}});
  }catch{finish({status:'unavailable'});}
}
function invalidate(){resetSwapUI();updateTargets();updateDiscScores();saveCurrentPlan();queueFarmRefresh();}
function equippedPlanIndex(configuration,plans=builds.agents[configuration.id]?.sets||[]){
  const discs=configuration.discs.filter(d=>!d.absent&&!d.unsupported&&d.setId);
  return Math.max(0,plans.findIndex(p=>discs.filter(d=>String(d.setId)===String(p.fourPieceId)).length>=4));
}
function setAgent(id,imported=null,rememberAgent=true,plan=null,save=true){
  const previousAgent=config?.id;
  if(!data.agents[id])throw Error('该角色尚未收录正式服配装数据');
  if($('disc-slot-dialog').open)$('disc-slot-dialog').close();
  preferredAgentId=rememberAgent?String(id):'';
  automaticDiscs=!imported;
  config=maximumPlanningLevels(imported||archiveConfiguration(id));alternative='';planIndex=equippedPlanIndex(config);setPlanningTeam([]);
  if(plan){
    setPlanningTeam(plan.team);alternative=plan.alternative;tier=plan.tier;
    // A saved plan may deliberately reference a different route (e.g. all
    // slots locked). A new gear import carries settings, not the old route.
    const plans=currentBuild().sets,actual=equippedPair({sets:plans},config.discs).four;
    const keepReference=team.some(Boolean)||config.discs.some(d=>d.locked||d.absent||d.unsupported);
    planIndex=actual&&!keepReference?equippedPlanIndex(config,plans):plan.planIndex??equippedPlanIndex(config,plans);
  }
  if(hasOutputRoutes()){
    if(!alternative&&config.route)alternative=(config.route==='crit'?'critical':config.route)+'-contribution';
    if(alternative||config.route)config.route=routeForPlan();
  }
  $('disc-file-status').textContent='';savedPlanStatus();
  syncPlannerAddress();
  renderAll(save);
  if(config.id!==previousAgent)document.dispatchEvent(new Event('duke:planner-agent-changed'));
}
function renderAvailability(){
  const box=$('disc-availability');if(!box)return;
  const entries=[details.agents[config.id],equipment.engines[config.weaponId]].filter(x=>x?.availability?.status==='announced');
  box.textContent=[...new Set(entries.map(x=>x.availability.label))].join(' · ');box.hidden=!entries.length;
}
// Only an untouched, automatic archive template can follow weapon and
// Mindscape changes. Saved builds, imports and edited or locked discs stay put.
function changeLoadout(update){
  const {id,weaponId,cinema,refinement,discs}=config;
  const signature=String(equipment.agents[id]?.signatureEngineId);
  const {four,two}=equippedPair(builds.agents[id],discs);
  const fresh=automaticDiscs&&!alternative&&two&&(!weaponId||weaponId===signature)&&
    !discs.some(d=>d.locked||d.absent||d.unsupported||d.subs.length)&&
    equipmentKey(config)===equipmentKey(archiveConfiguration(id,cinema,weaponId?refinement:0,{four}));
  Object.assign(config,update);
  if(fresh&&(!config.weaponId||config.weaponId===signature)){
    config.discs=archiveConfiguration(id,config.cinema,config.weaponId?config.refinement:0,{four}).discs;
    renderPlans();renderSlots();
  }
  invalidate();renderEvidence();
}
function renderConfig(){
  const target=$('disc-config-controls');target.replaceChildren();
  target.append(selectField('代理人',Object.values(details.agents).map(a=>[a.id,`${a.name} · ${a.specialty}`]),config.id,selectPlannerAgent, 'disc-agent'),
    selectField('影画',range(6).map(([n])=>[n,`${n} 影画`]),config.cinema,v=>changeLoadout({cinema:Number(v)}),'disc-cinema'));
  const coreField=selectField('核心强化',range(6).map(([n])=>[n,n?'ABCDEF'[n-1]:'基础']),config.core,v=>{config.core=Number(v);invalidate();renderEvidence();},'disc-core');
  coreField.querySelector('select').dataset.i18nAriaLabelEn='Core enhancement';
  target.append(coreField);
  const engines=Object.values(equipment.engines).sort((a,b)=>Number(b.profession===details.agents[config.id].specialty)-Number(a.profession===details.agents[config.id].specialty));
  const syncRefinement=()=>{
    const field=$('disc-refinement');
    field.disabled=!config.weaponId;
    field.value=config.weaponId?String(config.refinement):'';
  };
  target.append(selectField('音擎',[['','不装备音擎','No W-Engine'],...engines.map(w=>[w.id,`${w.name} · ${w.profession}`,`${w.nameEn||w.name} · ${w.professionEn||w.profession}`])],config.weaponId,v=>{changeLoadout({weaponId:v});syncRefinement();renderAvailability();},'disc-weapon'),
    selectField('音擎叠影',range(5,1),config.refinement,v=>changeLoadout({refinement:Number(v)}),'disc-refinement'));
  syncRefinement();
  const availability=el('p','disc-note');availability.id='disc-availability';availability.style.gridColumn='1 / -1';target.append(availability);renderAvailability();
  renderTeamControls();
}
function changeTeammate(slot,id){
  const next=[...team];next[slot]=id;
  const plans=currentBuild().sets||[];
  const suggested=members=>plans.findIndex(p=>p.recommendedWith&&members.some(key=>details.agents[key]?.specialty===p.recommendedWith));
  const before=suggested(team);
  setPlanningTeam(next);
  const after=suggested(team);
  // Switch the reference only. Applying it to unlocked slots is a separate action.
  if(after>=0&&after!==before)planIndex=after;
  else if(before>=0&&after<0&&planIndex===before)planIndex=equippedPlanIndex(config,plans);
  invalidate();renderTeamControls();renderPlans();renderEvidence();
}
function renderTeamControls(){
  const ctx=$('disc-context-controls');ctx.replaceChildren();
  for(let i=0;i<2;i++)ctx.append(searchableTeammateField(`队友 ${i+1}`,Object.values(details.agents).filter(a=>String(a.id)!==String(config.id)),team[i],v=>changeTeammate(i,v),`disc-teammate-${i+1}`));
  if(hasOutputRoutes()){
    const route=routeForPlan();
    ctx.append(selectField('输出方向（有双路线参考时）',[['','按当前机制方案'],['anomaly','异常路线'],['critical','双暴路线']],
      route,v=>choosePlaystyle(v?v+'-contribution':''),'disc-route'));
  }
  const scopeNote=$('disc-scope-note');scopeNote.hidden=planningScope==='solo';scopeNote.replaceChildren(uiText('span','仅核对队伍条件，战斗增益需另行触发。','Team requirements checked. Combat buffs require their own triggers.'));
}
function hasOutputRoutes(){
  return mechanics.agents[config.id]?.alternatives?.some(a=>a.id==='anomaly-contribution');
}
function routeForPlan(){
  return alternative==='anomaly-contribution'?'anomaly':alternative==='critical-contribution'?'critical':'';
}
function choosePlaystyle(value){
  alternative=value;
  if(hasOutputRoutes())config.route=routeForPlan();
  planIndex=equippedPlanIndex(config,currentBuild().sets);
  invalidate();renderTeamControls();renderPlans();renderSlots();renderEvidence();
}
function renderPlans(){
  const root=$('disc-plan-controls'),b=currentBuild(),alts=mechanics.agents[config.id]?.alternatives||[];root.replaceChildren();
  root.append(selectField('玩法',[['','角色机制推荐'],...alts.map(a=>[a.id,a.label])],alternative,choosePlaystyle,'disc-alternative'));
  const plans=b.sets||[];root.append(selectField('四件套方案',plans.map((p,i)=>[i,`${equipment.discs[p.fourPieceId]?.name||'方案'} · ${p.label||i+1}`]),planIndex,v=>{planIndex=Number(v);applySetPlan();},'disc-set-plan'));
  const p=plans[planIndex]||plans[0];
  const equipped=equippedPair(b,config.discs);
  if(p){
    root.append(button('将此套装应用到未保留号位',()=>applySetPlan()));
    if(p.twoPieceIds?.length>1){
      const options=p.twoPieceIds.map(id=>[id,equipment.discs[id]?.name||id,equipment.discs[id]?.nameEn||id]);
      const selected=p.fourPieceId===equipped.four?equipped.two:'';
      if(!selected)options.unshift(['','选择二件套','Choose a pair']);
      const field=selectField('二件套候选',options,selected||'',v=>{if(v)applySetPlan(v);});
      // A 2+2+2 or mixed build has no unique spare pair to replace.
      field.querySelector('select').disabled=p.fourPieceId!==equipped.four;
      root.append(field);
    }
  }
  const advice=p?.recommendedWith&&equippedPlanIndex(config,plans)!==planIndex?['锋御队可选赤翼夜曲四件。应用方案后才会更换未保留的驱动盘。']:[];
  const notes=$('disc-build-notes');
  if(!alternative&&p?.reasonEn){
    const list=el('ul');list.append(uiText('li',p.reason,p.reasonEn));
    if(p.conditions?.length)list.append(uiText('li',p.conditions[0],p.conditionsEn[0]));
    if(p.fourPieceId===equipped.four&&p.fourPieceId==='34400'){
      const [zh,en]=propNames[b.mainStatIds[4][0]];
      list.append(uiText('li','建议 4 号位使用'+zh+'。强化特殊技或连携技发动时需达到 50% 暴击率。',
        'Use '+en+' on Disc 4. Reach 50% CRIT Rate when launching an EX Special or Chain Attack.'));
    }
    notes.replaceChildren(list);
  }else notes.replaceChildren(textList([...advice,...(p?.conditions||[]),...(b.reasons||[])]));
  if(p&&p.fourPieceId!==equipped.four){
    notes.prepend(uiText('p','当前装备与四件套方案不同。可单独编辑任意号位，或先应用方案再选两件套。保留盘和空位不变。',
      'This four-piece plan differs from the equipped discs. Edit individual slots or apply the plan before choosing a pair. Locked and empty slots stay unchanged.','disc-muted'));
  }
  if(p?.recommendedWith&&p.sourceUrl)notes.append(link(p.sourceUrl,'查看此流派原文 ↗'));
  if(b.alternativeSource)notes.append(link(b.alternativeSource,'查看此流派原文 ↗'));
}
// Choose the four and two positions by slot, never by array index. Among
// the 15 partitions prefer a complete four-piece, then the requested pair,
// then minimal edits. Locked, missing and unsupported slots are read-only.
function assignPlannedSets(discs,four,pair,pairOnly,previousFour){
  const slots=[...discs].sort((a,b)=>b.slot-a.slot);
  let best;
  for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
    let core=0,extra=0,preserved=0;
    const edits=[];
    for(const disc of slots){
      const isPair=disc===slots[i]||disc===slots[j];
      const target=isPair?pair:four;
      const blocked=disc.locked||disc.absent||disc.unsupported;
      const matches=!disc.absent&&!disc.unsupported&&String(disc.setId)===target;
      if(!isPair&&previousFour&&disc.setId===previousFour)preserved++;
      const writable=!blocked&&(!pairOnly||isPair);
      if(!matches&&writable)edits.push([disc,target]);
      if(matches||writable){
        if(isPair)extra++;else core++;
      }
    }
    if(!best||core>best.core||core===best.core&&(extra>best.extra||extra===best.extra&&
      (edits.length<best.edits.length||edits.length===best.edits.length&&preserved>best.preserved))){
      best={core,extra,edits,preserved};
    }
  }
  // A pair selection is atomic. Never leave a mismatched 4+1+1 because
  // one of the two requested slots was locked or missing.
  if(pairOnly&&(best.core<4||best.extra<2))return false;
  for(const [disc,set] of best.edits)disc.setId=set;
  return true;
}
function applySetPlan(two){
  const build=currentBuild(),p=build.sets?.[planIndex];
  if(!p)return;
  const equipped=equippedPair(build,config.discs);
  const four=p.fourPieceId;
  const same=four===equipped.four;
  const rank=String(equipment.agents[config.id]?.signatureEngineId)===config.weaponId?config.refinement:0;
  if(two&&!same)return;
  const fresh=automaticDiscs&&!alternative&&equipped.two&&!config.discs.some(d=>d.locked||d.absent||d.unsupported||d.subs.length)&&
    equipmentKey(config)===equipmentKey(archiveConfiguration(config.id,config.cinema,rank,equipped));
  const retained=!fresh&&p.twoPieceIds.find(k=>config.discs.filter(d=>!d.absent&&!d.unsupported&&String(d.setId)===k).length>=2);
  const selected=two||(same&&equipped.two)||retained||'';
  const template=!alternative&&archiveConfiguration(config.id,config.cinema,rank,{four,two:selected});
  const pair=selected||template?.discs[5].setId||p.twoPieceIds?.[0]||'';
  // A new blank template can follow the suggested mains. Never replace a
  // recorded main stat, a locked slot or a player's substats on a set change.
  if(fresh)config.discs=template.discs;
  else if(!assignPlannedSets(config.discs,four,pair,Boolean(two),equipped.four)){
    renderPlans();
    const note=uiText('p','两件套需要两个可用号位。请检查保留盘和空位，原配装未改动。',
      'The pair needs two available slots. Check locked and empty slots. Your discs are unchanged.','disc-warning');
    note.setAttribute('role','status');$('disc-build-notes').prepend(note);
    return;
  }
  invalidate();renderPlans();renderSlots();renderEvidence();
}
function renderTiers(){
  const root=$('disc-tier-controls'),moveFocus=root.contains(document.activeElement);root.replaceChildren();
  for(const [id,title,en] of goalTiers){
    const b=button('',()=>{tier=id;renderTiers();invalidate();},'disc-tier');
    b.dataset.tier=id;b.setAttribute('aria-pressed',String(tier===id));b.append(uiText('strong',title,en));root.append(b);
    if(tier===id&&moveFocus)b.focus({preventScroll:true});
  }
}
function targetRows(input=config,panel=null){
  const alt=mechanics.agents[config.id]?.alternatives?.find(a=>a.id===alternative),c={...input};
  if(alt){const map={11102:'hp',12102:'atk',13102:'def',20103:'critRate',21103:'critDmg',31203:'anomalyProficiency'};c.includeOptionalStatKeys=[...new Set(alt.primaryIds.map(id=>map[id]).filter(Boolean))];if(!c.route)c.route=alt.primaryIds.includes(31203)?'anomaly':alt.primaryIds.includes(20103)||alt.primaryIds.includes(21103)?'critical':'';}
  const recipients=new Set(team.filter(id=>id&&id!==config.id&&details.agents[id]));
  c.recipientRoles=planningScope==='team'&&recipients.size===2?[...recipients].map(id=>details.agents[id].specialty):[];
  const result=resolveBuildGoals(c,details.agents[config.id],graduation.agents[config.id],equipment,data,tier,currentBuild(input),panel),context=currentContext(input);
  const scoped=applyPlanningScope({scope:planningScope,context,rows:result.rows.map(r=>({...r,contextBlocked:context.blockedTargetKeys.includes(r.key)}))});return {...result,...scoped};
}
const targetNumber = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:2, useGrouping:false});
const signedGap = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:2, signDisplay:'exceptZero'});

function targetAssessment(row,delta,partial){
  if(row.applicable===false)return 'inactive';
  if(row.scopeExcluded||row.contextBlocked)return 'pending';
  if(!row.active||(!row.planning&&row.bound!=='maximum'))return 'inactive';
  if(delta===null)return 'pending';
  if(['in-combat','unspecified-combat-bonus'].includes(row.scope))return 'combat';
  if(!row.comparable&&!['initial-reference-unqualified','signature-conditioned'].includes(row.scope))return 'pending';
  if(row.bound==='maximum'){
    if(delta>0)return 'over';
    return partial?'pending':'met';
  }
  return delta<0?'short':'met';
}
function targetGap(row,current,absolute=false){
  const property=data.properties[row.group],scale=property.percent?100:property.divisor||1;
  // The farming worker returns targets in raw property units.
  const target=Object.hasOwn(row,'target')?row.target:row.targetRaw/scale;
  if(!Number.isFinite(current)||!Number.isFinite(target))return {delta:null,zh:'—',en:'—'};
  // Subtract the rounded column values so the gap matches what the player sees.
  const delta=Number(targetNumber.format(current/scale))-Number(targetNumber.format(target));
  const amount=absolute?Math.abs(delta).toLocaleString('zh-CN',{maximumFractionDigits:2}):signedGap.format(delta);
  if(property.percent)return {delta,zh:amount+' 个百分点',en:amount+' pp'};
  if(row.group===305)return {delta,zh:amount+'/秒',en:amount+'/s'};
  return {delta,zh:amount,en:amount};
}
function targetNotes(rows){
  // Show rules shared by several stats once, keeping each stat-specific note named.
  const notes=new Map(),list=el('div','disc-target-notes');
  for(const row of rows){
    const add=(zh,en)=>{
      if(!zh)return;
      if(!notes.has(zh))notes.set(zh,{en,labels:new Set()});
      notes.get(zh).labels.add(row.label);
    };
    if(row.scopeExcluded)add('选择队友后核对队伍目标。','Team targets require selected teammates.');
    else if(row.comparable)add('比较场外面板。','Compares out-of-combat stats.');
    else if(row.scope==='initial')add('场外面板按核心 F 核对。','The out-of-combat target assumes Core F.');
    else if(row.scope==='signature-conditioned')add('参考值适用于专属音擎。','The benchmark assumes the signature W-Engine.');
    else if(row.scope==='initial-reference-unqualified')add('攻略未注明场内或场外，以当前面板对照。','The guide does not specify combat conditions. Comparison uses current stats.');
    else if(['in-combat','unspecified-combat-bonus'].includes(row.scope))add('实战参考不参与场外面板评分。','Combat references are excluded from equipment ratings.');
    else add('攻略未注明比较条件。','The guide does not specify comparison conditions.');
    if(row.contextBlocked&&!row.scopeExcluded)add('配队条件尚未满足或确认。','Team requirements are unmet or unconfirmed.');
    if(row.requirement)add(...row.requirement);
    if(data.agents[config.id]?.initialCritDamageToRate&&row.key==='critRate'&&!row.showInOverview)add('当前值已含暴伤转暴率，战斗增益另计。','Current stats include CRIT DMG conversion before combat buffs.');
    add(row.configurationNote,row.configurationNoteEn);
    if(!row.showInOverview)add(row.note,row.noteEn);
    add(row.scopeExclusionReason);
  }
  for(const [text,{en,labels}] of notes){
    const line=el('p');
    if(labels.size<rows.length){
      let first=true;
      for(const label of labels){
        if(!first)line.append(' / ');
        line.append(el('strong','',label));first=false;
      }
      line.append(' · ');
    }
    line.append(en?uiText('span',text,en):el('span','',text));list.append(line);
  }
  return list;
}
function renderProfileIdentity(){
  const agent=details.agents[config.id],engine=equipment.engines[config.weaponId];
  $('disc-profile-card').dataset.element=String(agent.elementId);
  const identity=$('disc-profile-identity');
  const meta=el('p','disc-profile-meta');
  meta.append(uiText('span',agent.element,agent.elementEn),' · ',uiText('span',agent.specialty,agent.specialtyEn),' · ',
    uiText('span',`规划 Lv.${config.level} · ${config.cinema} 影`,`Plan Lv.${config.level} · M${config.cinema}`));
  identity.replaceChildren(uiText('h2',agent.name,agent.nameEn,'disc-profile-name'),meta);

  const art=$('disc-profile-art');
  if(art.dataset.agent!==config.id){
    art.dataset.agent=config.id;art.alt='';art.hidden=false;art.classList.remove('is-avatar');
    art.onerror=()=>{art.onerror=()=>{art.hidden=true;};art.classList.add('is-avatar');art.src=agent.icon;};
    art.src=`assets/agent-portraits/agent-${agent.id}.webp`;
  }
  for(const control of $('disc-showcase-agents').querySelectorAll('[data-agent-id]')){
    control.setAttribute('aria-pressed',String(control.dataset.agentId===config.id));
  }
  const center=$('disc-profile-engine');center.replaceChildren();
  if(engine){
    const image=el('img');image.alt='';image.src=engine.icon;image.onerror=()=>{image.hidden=true;};
    center.append(image,uiText('strong',engine.name,engine.nameEn||engine.name),
      uiText('small',`Lv.${config.weaponLevel} · 叠影 ${config.refinement}`,`Lv.${config.weaponLevel} · R${config.refinement}`));
  }else center.append(uiText('strong','不装备音擎','No W-Engine'));
  const counts=Object.entries(setCounts(config.discs)).filter(([id])=>equipment.discs[id]);
  const sets=$('disc-profile-sets');
  sets.replaceChildren(...counts.sort((a,b)=>b[1]-a[1]).map(([id,count])=>{
    const set=equipment.discs[id],item=el('span','disc-profile-set');
    item.append(el('b','',`×${count}`),uiText('span',set.name,set.nameEn||set.name));return item;
  }));
  if(!counts.length)sets.append(uiText('span','尚无套装记录','No sets recorded'));
}
function statLabel(tag,group){
  if(Number(group)===213)return uiText(tag,'锐暴伤害','Laceration DMG');
  if(Number(group)===211&&data.agents[config.id]?.ProfessionType==='Armorer')return uiText(tag,'普通暴伤','Initial CRIT DMG');
  return group===30502?uiText(tag,'能量自动回复加成','Energy Regen bonus'):el(tag,'',name(group));
}
function renderProfileStats(panel,targets){
  const stats=$('disc-profile-stats'),old=$('disc-stat-breakdown');
  const open=Boolean(old?.open);
  old?.remove();
  stats.replaceChildren();
  if(!panel){
    stats.append(uiText('div','请先修正装备输入，再计算面板。','Correct the equipment entries to calculate stats.'));
    return;
  }
  const role=details.agents[config.id].specialty;
  const recovery=panel.values[324]>0?324:panel.values[320]>0?320:305;
  // These totals already include the disc main stat, substats and two-piece bonuses.
  const bonuses=[231,232,315,316,317,318,319,322,323,325].filter(id=>panel.values[id]>0);
  const groups=new Set([...targets.rows.filter(row=>row.applicable!==false).map(row=>Number(row.group)),
    ...({'异常':[312,314],'击破':[122],'命破':[123],'锋御':[213]}[role]||[]),121,111,131,201,211,122,312,314,recovery,...bonuses]);
  for(const group of groups){
    if(!Number.isFinite(panel.values[group]))continue;
    const entry=el('div');
    entry.dataset.group=String(group);
    entry.append(statLabel('dt',group),uiText('dd',formatPanelValue(group,panel.values[group]),formatPanelValue(group,panel.values[group],'en-US')));
    stats.append(entry);
  }
  const sheet=el('details','disc-source-details');
  sheet.id='disc-stat-breakdown';
  sheet.append(uiText('summary','查看场外属性来源与套装效果','Stat breakdown and set effects'));
  const populate=()=>{
    if(!sheet.open||sheet.children.length>1)return;
    sheet.append(uiText('p','按已录入的驱动盘计算。四件套战斗效果另列，不叠入场外面板。',
      'Uses the recorded discs. Combat effects from four-piece sets are separate from panel stats.'));
    sheet.append(renderSetEffects(panel,equipment));
    for(const group of groups){
      if(!panelStatName(group)||group===30502||!Number.isFinite(panel.values[group]))continue;
      sheet.append(statBreakdown({...panel,armorer:role==='锋御'},group,panel.sources,data,equipment));
    }
  };
  sheet.ontoggle=populate;
  stats.after(sheet);sheet.open=open;populate();
}
function combatCheck(panel,targets){
  return targets.critRequirement?armorerCombat(panel,targets.critRequirement):null;
}
function updateTargets(){
  renderProfileIdentity();
  const root=$('disc-stat-targets'),overview=$('disc-target-overview'),basisHost=$('disc-target-basis-host');
  const basisOpen=basisHost.firstElementChild?.open||false;
  root.replaceChildren();basisHost.replaceChildren();overview.replaceChildren();overview.hidden=true;
  const errors=validateConfiguration(config,data);
  $('disc-validation').textContent=errors.join('；');
  if(errors.length){renderProfileStats(null);return;}
  const panel=calculatePanel(config,data,true),targets=targetRows(config,panel),rows=targets.rows;
  renderProfileStats(panel,targets);
  const rollChecks=config.discs.map(d=>inspectDiscRolls(d,data)),partial=rollChecks.filter(r=>!r.complete).length;
  const table=el('table','disc-table disc-target-list'),head=table.createTHead().insertRow(),body=table.createTBody();
  const columns=[['属性','Stat'],['当前','Now'],[tier==='usable'?'培养参考':'本档参考','Ref.'],['差额','Gap']];
  for(const [zh,en] of columns){const th=uiText('th',zh,en);th.scope='col';head.append(th);}
  let reached=0,compared=0;
  for(const r of rows){
    const value=panel.values[r.group],gap=targetGap(r,value),state=targetAssessment(r,gap.delta,partial);
    const row=body.insertRow(),stat=el('th','',r.label);
    row.dataset.state=state;stat.scope='row';
    if(r.scopeExcluded)row.dataset.teamConditional='true';
    if(['short','met','over'].includes(state))compared++;
    if(state==='met')reached++;
    const recorded=Number.isFinite(value)?fmt(r.group,value):'—';
    const target=Number.isFinite(r.target)?(r.bound==='maximum'?'≤ ':'')+r.target.toLocaleString('zh-CN',{maximumFractionDigits:2}):'—';
    const perSecond=r.group===305,unit=Number.isFinite(r.target)?r.unit||'':'';
    const canCompare=['short','met','over'].includes(state);
    const gapCell=el('td','disc-target-gap');
    gapCell.append(uiText('span',canCompare?gap.zh:'—',canCompare?gap.en:'—','disc-target-status'));
    const reference=el('td');
    reference.append(uiText('span',target+unit,target+(perSecond&&unit?'/s':unit),'disc-target-value'));
    const tag=(zh,en)=>reference.append(' ',uiText('small',zh,en));
    if(!r.selected)tag('可选','Optional');
    if(r.applicable===false&&r.requirement)tag(...r.requirement);
    else if(['in-combat','unspecified-combat-bonus'].includes(r.scope))tag('实战参考','In combat');
    else if(r.referenceOnly)tag('范围下限','Range minimum');
    else if(r.corePending)tag('核心 F 参考','Core F');
    else if(r.scopeExcluded||r.contextBlocked)tag('需确认配队','Check squad');
    else if(r.capCheck&&r.bound==='reference')tag('个人参考','Personal target');
    row.append(stat,
      uiText('td',recorded+(perSecond&&Number.isFinite(value)?'/秒':''),recorded+(perSecond&&Number.isFinite(value)?'/s':'')),
      reference,gapCell);
  }
  if(compared){
    overview.append(el('strong','disc-target-count',`${reached} / ${compared}`),uiText('span','项达到参考','at benchmark','disc-target-count-label'));
    overview.hidden=false;
  }
  if(!rows.length){
    const row=body.insertRow(),cell=targets.missingProfile
      ?uiText('td','培养资料暂时不可用，请刷新重试。','Build targets unavailable. Refresh to retry.')
      :uiText('td',planningScope==='solo'?'暂无个人面板目标':'暂无队伍面板目标',planningScope==='solo'?'No personal stat targets':'No team stat targets');
    cell.colSpan=4;row.append(cell);
  }
  const wrap=el('div','disc-table-wrap');wrap.append(table);root.append(wrap);
  for(const row of rows)if(row.showInOverview&&row.note)root.append(uiText('p',row.note,row.noteEn,'disc-muted'));
  // The planner starts without the sample's substats. Check the recorded
  // CRIT Rate separately from the archive example and conditional buffs.
  const trigger=['34400','33200'].find(id=>panel.counts[id]>=4);
  if(trigger&&details.agents[config.id].specialty==='击破'){
    const current=panel.values[201],set=equipment.discs[trigger];
    const gap=Math.max(0,5000-current),left=Math.ceil(gap/data.subBases[20103]);
    const text=left?['仅靠场外数值还需 '+left+' 次暴击率词条。','The panel alone needs '+left+' more CRIT Rate '+(left===1?'roll.':'rolls.')]:
      ['场外暴击率已达标。','The stat panel meets the requirement.'];
    root.append(uiText('p',set.name+'四件 · 发动强化特殊技或连携技时需 50% 暴击率。'+text[0],
      '4pc '+set.nameEn+' · Check for 50% CRIT Rate on EX or Chain activation. '+text[1],'disc-muted disc-set-trigger'));
  }
  const actual=combatCheck(panel,targets);
  if(actual){
    const {rate,chance,cap,crit}=actual;
    const formula=fmt(201,panel.values[201])+' + '+fmt(201,20000-cap)+' = '+fmt(201,rate);
    const line=uiText('p','指定招式实战暴击率 '+formula+'，额外锐暴概率 '+fmt(201,chance)+'。',
      'Combat CRIT Rate on the specified attacks · '+formula+'. Extra Laceration chance '+fmt(201,chance)+'.','disc-equipped-crit');
    root.append(line);
    const basis=el('details','disc-equipped-check');
    basis.append(uiText('summary','当前装备的暴击换算','CRIT calculation for equipped gear'),
      uiText('p',crit.note,crit.noteEn));
    if(panel.counts['34200']>=4){
      const def=panel.values[131];
      basis.append(uiText('p','当前初始防御 '+def+'。荆棘玫瑰四件在 1,000 / 1,800 防御时分别提供 8% / 16% 暴击率。',
        'Current initial DEF is '+def+'. 4pc Thorned Rose grants 8% at 1,000 DEF or 16% at 1,800 DEF.'));
    }
    root.append(basis);
  }
  if(targets.custom)root.append(uiText('p','本档参考按当前套装和音擎重算，主副词条沿用图鉴样例。当前列只计算已录入的装备。',
    'Reference values use your sets and W-Engine with the archive main stats and rolls. The current column uses only recorded gear.','disc-muted disc-custom-basis'));
  const empty=rollChecks.filter(r=>r.status==='absent').length;
  const unfinished=partial-empty;
  const missingZh=[],missingEn=[];
  if(unfinished){missingZh.push(unfinished+' 张盘的副属性未录全');missingEn.push('partial substats on '+unfinished+(unfinished===1?' disc':' discs'));}
  if(empty){missingZh.push(`${empty} 个号位为空`);missingEn.push(`${empty} empty ${empty===1?'slot':'slots'}`);}
  if(missingZh.length)root.append(uiText('p',`${missingZh.join('，')}，按已录入数值估算。`,`Estimate uses recorded stats (${missingEn.join(', ')}).`,'disc-muted'));
  if(config.core!==6)root.append(uiText('p','当前核心未到 F，部分目标待核对。','Some targets require Core F.','disc-warning'));
  if(equipment.engines[config.weaponId]&&equipment.engines[config.weaponId].profession!==details.agents[config.id].specialty)root.append(uiText('p','音擎特性不匹配，被动未生效。','The W-Engine passive requires a matching specialty.','disc-warning'));
  const context=currentContext(),checks=(tier==='usable'?assessUsable(config,currentBuild(),data,context):context.checks).filter(c=>c.id!=='extra-ability');
  const basis=el('details','disc-target-basis'),summary=uiText('summary','条件与换算','Conditions & calculations');
  const unmet=checks.filter(c=>c.status==='unmet').length;
  if(unmet){
    const title=uiText('span','条件与换算','Conditions & calculations');
    summary.replaceChildren(title,' · ',uiText('span',`${unmet} 项需调整`,`${unmet} ${unmet===1?'check':'checks'} to review`,'disc-target-needs-check'));
    delete summary.dataset.i18nEn;
  }
  basis.open=basisOpen;
  basis.append(summary);
  if(checks.length)basis.append(checkList(checks));
  basis.append(renderPanelEffects(panel.effects),targetNotes(rows));
  basisHost.append(basis);
}
function renderRollGuide(){
  const root=$('disc-roll-guide');root.replaceChildren();
  root.append(uiText('summary','S 级副词条数值','S-Rank substat values'));
  root.append(uiText('p','总份数 = 副属性数值 ÷ 单份数值。游戏中的 +3 对应 4 份。','Rolls = substat value ÷ value per roll. An in-game +3 counts as four rolls.'));
  const units=el('dl','disc-roll-units');
  for(const [id,value]of Object.entries(data.subBases)){const pair=el('div');pair.append(el('dt','',name(id)),el('dd','',`${fmt(id,value)} / 份`));units.append(pair);}root.append(units);
  root.append(uiText('p','S 级盘每 3 级强化一次。初始三条的满级共 8 份，初始四条的共 9 份。','S-Rank discs gain a roll every three levels. At Lv.15, a three-stat start totals eight rolls and a four-stat start totals nine.'));
  root.append(link('https://www.hoyolab.com/article/34243548','玩家教程：驱动光碟效果与词条介绍 · 第 3.1 节 ↗'));
}
function renderRollSummary(d){
  const count=inspectDiscRolls(d,data),box=el('div','disc-roll-summary');box.dataset.status=count.status;
  if(count.status==='absent'){box.append(el('strong','','空缺号位 · 不计入当前面板'));return box;}
  if(count.status==='unsupported'){box.append(el('strong','','原盘资料待核对 · 暂不统计份数'));return box;}
  box.append(el('strong','',`已填 ${count.rawTotalRolls??'待核对'} 份 · 本级应有 ${count.expectedTotalRolls??'待核对'} 份`));
  if(count.status==='invalid'){box.append(el('p','disc-warning',count.problems.join('；')||'条数或份数不符合当前盘的成长规则，请核对输入。'));return box;}
  const countDetails=sourceDetails('查看计数明细',[`已填 ${count.recordedTypes} 种 / 应有 ${count.expectedTypes} 种副属性。初始 ${count.initial} 份 + ${count.upgradeNodes} 次成长节点 = ${count.expectedTotalRolls} 份；该等级单项最多 ${count.maxRollsPerStat} 份。`]);countDetails.querySelector('summary').dataset.i18nEn='View roll count details';box.append(countDetails);
  if(!count.complete)box.append(el('p','disc-warning',`尚未填全：总份数少于本级应有份数 ${count.missingRolls} 份${count.missingTypes?`，还缺 ${count.missingTypes} 种副属性`:''}。当前只按已填写数值计算。`));
  return box;
}
// Per-agent reference score presentation.
function currentContributions(){
  return evaluateDiscContributions(config,data,tier==='usable'?[]:targetRows().rows,{scope:planningScope,useReference:true});
}
function renderScoreGuide(){
  const box=$('disc-score-guide');if(!box)return;
  const profile=getDiscScoreProfile(currentBuild(),data,config),weights=el('div','disc-score-weights');
  box.replaceChildren(uiText('summary','评分依据','Scoring basis'));
  box.append(discFitMethod());
  box.append(uiText('p','按角色与音擎 60 级及所选核心等级评分。','Rated at agent and W-Engine Lv. 60 with the selected Core level.'));
  for(const [id,weight]of Object.entries(profile.weights||{}).filter(([,weight])=>weight>0).sort((a,b)=>b[1]-a[1]||Number(a[0])-Number(b[0]))){
    const chip=el('span');chip.append(el('span','',name(id)),el('b','',`×${weight}`));weights.append(chip);
  }
  if(weights.childElementCount)box.append(weights);
  const basis=uiText('p',profile.basis.zh,profile.basis.en);box.append(basis);
  if(profile.basis.sourceUrl){const source=link(profile.basis.sourceUrl,'角色或流派依据 ↗');source.dataset.i18nEn='Agent or build reference ↗';box.append(source);}
  if(profile.mode==='supplement-only')box.append(uiText('p','此角色的副词条仅作输出补充；功能属性仍看主词条与装备。','This agent uses substats only for supplemental damage; functional stats still depend on main stats and equipment.'));
  box.append(uiText('p','副词条分按已录入的加权份数，除以同主属性、初始四词条满级 S 盘的最佳加权份数，再乘 100。','The separate substat score divides recorded weighted rolls by the best legal weighted rolls on a max-level four-start S-Rank disc with the same main stat, then multiplies by 100.'));
  const grades=el('p','disc-score-thresholds');grades.append(uiText('span','评级阈值：','Grade thresholds: '),document.createTextNode(SCORE_RULES.grades.map(item=>`${item.grade} ≥ ${item.min}`).join(' · ')));box.append(grades);
  for(const adjustment of profile.adjustments||[]){
    const reason=adjustment.reason==='initial-crit-conversion'?[
      '初始暴击伤害以 0.35 倍转为初始暴击率；每份 4.8% 暴伤折为 1.68% 暴率，所以相对每份 2.4% 暴率按 0.7 权重计入。',
      'The Core Passive converts initial CRIT DMG to initial CRIT Rate at 0.35×. Each 4.8% CRIT DMG roll gives 1.68% CRIT Rate, so it has weight 0.7 against a direct 2.4% CRIT Rate roll.'
    ]:[adjustment.reason,adjustment.reasonEn||`This agent uses weight ${adjustment.weight} for this substat based on its skill conversion.`];
    const line=el('p');line.append(uiText('span',...reason));
    if(adjustment.sourceUrl){const source=link(adjustment.sourceUrl,'机制来源 ↗');source.dataset.i18nEn='Skill source ↗';line.append(document.createTextNode(' '),source);}
    box.append(line);
  }
}
function updateDiscScores(){
  const build=currentBuild(),contributions=currentContributions();
  for(const disc of config.discs){
    const contribution=contributions[disc.slot],score=scoreEquippedDisc(disc,build,data,config,contribution);
    renderOrbitSlot(disc,score);
    if($('disc-slot-dialog').open&&disc.slot===Number($('disc-slot-dialog').dataset.slot)){
      $('disc-slot-content').querySelector('.disc-card-score')?.replaceWith(renderDiscFitScore(score,contribution,'disc-card-score',{showDetails:false}));
    }
  }
  renderProfileRolls(build);renderScoreGuide();
}
// End per-agent reference score presentation.
// Drive Disc cards: presentation only; all values use the existing planner model.
function renderDiscFace(d,build,contribution){
  const set=equipment.discs[d.setId],count=inspectDiscRolls(d,data),face=el('div','disc-card-face');
  const identity=el('div','disc-card-identity'),copy=el('div','disc-card-title');
  const title=el('h3','',set?.name||'未选择');if(set?.nameEn)title.dataset.i18nEn=set.nameEn;
  copy.append(title);
  const meta=el('div','disc-card-meta');
  if(d.absent)meta.append(uiText('span','空缺号位','Empty slot'));
  else if(d.unsupported)meta.append(uiText('span','资料待核对','Unverified'));
  else{meta.append(el('span','disc-card-rank','S'),el('span','',`Lv.${d.level}`));}
  copy.append(meta);identity.append(copy);
  const art=el('div','disc-card-art');art.setAttribute('aria-hidden','true');
  if(/^assets\/[\w/-]+\.(?:webp|png|jpe?g)$/.test(set?.icon||'')){
    const image=el('img');image.src=set.icon;image.alt='';image.width=72;image.height=72;image.loading='lazy';image.decoding='async';
    image.addEventListener('error',()=>{image.remove();art.classList.add('is-empty');},{once:true});art.append(image);
  }else art.classList.add('is-empty');
  const score=scoreEquippedDisc(d,build,data,config,contribution);
  identity.append(art,renderDiscFitScore(score,contribution,'disc-card-score',{showDetails:false}));face.append(identity);
  const main=el('div','disc-card-main');
  const knownMain=!d.absent&&!d.unsupported&&Number.isFinite(data.mainBases[d.slot]?.[d.mainId])&&Number.isFinite(data.discLevels[`4:${d.level}`]);
  main.append(knownMain?el('span','disc-card-main-name',name(d.mainId)):uiText('span','主属性待核对','Main stat unverified','disc-card-main-name'),
    el('strong','disc-card-main-value',knownMain?fmt(d.mainId,Math.floor(data.mainBases[d.slot][d.mainId]*(10000+data.discLevels[`4:${d.level}`])/10000)):'—'));
  face.append(main);
  const primary=new Set((build.effectiveSubstats?.primaryIds||[]).map(Number)),secondary=new Set((build.effectiveSubstats?.secondaryIds||[]).map(Number));
  const subs=el('div','disc-card-substats');
  for(let i=0;i<4;i++){
    const sub=d.subs[i],row=el('div','disc-card-stat');
    if(!sub){row.classList.add('is-empty');row.append(uiText('span','未填写','Not entered','disc-card-stat-name'),el('span','disc-card-stat-value','—'));subs.append(row);continue;}
    const priority=primary.has(Number(sub.id))?'primary':secondary.has(Number(sub.id))?'secondary':'other';
    row.dataset.priority=priority;row.dataset.property=String(sub.id);
    const label=el('span','disc-card-stat-name');label.append(el('span','',name(sub.id)));
    const line=count.lines[i],additional=!d.absent&&!d.unsupported&&!count.invalid&&line?.valid?line.additionalRolls:null;
    if(additional>0){const badge=el('span','disc-card-rolls',`+${additional}`);badge.dataset.additional=String(additional);label.append(badge);}
    const knownSub=!d.absent&&!d.unsupported&&Number.isFinite(data.subBases[sub.id])&&Number.isFinite(sub.rolls);
    row.append(label,el('strong','disc-card-stat-value',knownSub?fmt(sub.id,data.subBases[sub.id]*sub.rolls):'—'));subs.append(row);
  }
  face.append(subs);return face;
}
function renderDiscCountDetails(d){
  const count=inspectDiscRolls(d,data),box=el('details','disc-card-count-details');box.dataset.status=count.status;
  const valid=['complete','partial'].includes(count.status);
  const summary=valid?uiText('summary',`副词条 ${count.rawTotalRolls} / ${count.expectedTotalRolls} 份`,`Substat rolls ${count.rawTotalRolls} / ${count.expectedTotalRolls}`)
    :uiText('summary',count.status==='absent'?'空缺 · 不计入面板':'计数待核对',count.status==='absent'?'Empty · excluded from panel':'Roll count unverified');
  box.append(summary,renderRollSummary(d));return box;
}
// End Drive Disc card presentation.
function renderSlots(){
  updateDiscScores();
  const dialog=$('disc-slot-dialog');
  if(dialog.open)renderSlotDetail(config.discs.find(d=>d.slot===Number(dialog.dataset.slot)));
}
function renderSlotDetail(d){
  const root=$('disc-slot-content'),b=currentBuild();
  const editing=root.querySelector('.disc-slot-editor[open]')?.dataset.slot===String(d.slot);
  const focused=root.contains(document.activeElement)?document.activeElement.getAttribute('aria-label'):null;
  root.replaceChildren();
  const card=el('article','panel disc-slot');card.dataset.slot=d.slot;card.id='disc-card-'+d.slot;
  const head=el('div','disc-section-head disc-card-toolbar');
  const keep=checkbox('保留此盘',d.locked,v=>{d.locked=v;automaticDiscs=false;invalidate();});
  keep.querySelector('input').disabled=!d.locked&&Boolean(d.absent||d.unsupported);
  head.append(keep);
  const trial=uiText('button','试换对比','Try a swap','disc-try-slot');
  trial.type='button';trial.setAttribute('aria-haspopup','dialog');trial.onclick=()=>openDiscTrial(d.slot);
  head.append(trial);
  card.append(head,renderDiscFace(d,b,currentContributions()[d.slot]));
  const slotFiveGuide=d.slot===5&&renderSlotFiveGuide(b);
  if(slotFiveGuide){
    const advice=el('p','disc-slot-main-guide');advice.append(slotFiveGuide);card.append(advice);
  }
  const editor=el('details','disc-slot-editor');editor.dataset.slot=d.slot;editor.open=editing;
  editor.append(activeImport?.canSave?uiText('summary','编辑预览盘 · 尚未保存','Edit preview disc · Unsaved'):
    activeImport?.demo?uiText('summary','编辑示例盘','Edit example disc'):uiText('summary','编辑当前盘 · 自动保存','Edit current disc · Autosave'));
  function changed(kind){
    automaticDiscs=false;
    if(kind==='set'){
      planIndex=equippedPlanIndex(config,currentBuild().sets);
      renderPlans();renderEvidence();
    }
    invalidate();renderSlots();
  }
  if(d.absent)card.append(el('p','disc-warning','展柜未提供此盘。当前不计入面板；下面填写的是待补目标。'),button('加入此号位的目标盘',()=>{d.absent=false;changed('set');}));
  if(d.unsupported)card.append(el('p','disc-warning',d.unsupportedReason||'原盘为非S级或属性资料不一致，未按金盘计算。'),button('改为S级15级空白目标',()=>{d.unsupported=false;delete d.unsupportedReason;delete d.unsupportedReasons;d.absent=false;d.level=15;d.initial=4;d.subs=[];changed('set');}));
  mountDiscFields(editor,d,b,changed);
  card.append(editor,renderDiscCountDetails(d));root.append(card);
  if(focused)Array.from(editor.querySelectorAll('[aria-label]')).find(field=>field.getAttribute('aria-label')===focused)?.focus({preventScroll:true});
}
// Both modes share the same legal sets, main stats, roll values and validation.
function mountDiscFields(editor,d,b,change,trial=false){
  const mainValue=id=>{
    const factor=data.discLevels['4:'+d.level];
    return Number.isFinite(factor)?fmt(id,Math.floor(data.mainBases[d.slot][id]*(10000+factor)/10000)):'—';
  };
  const fields=el('div','disc-slot-fields');fields.append(selectField(`${d.slot}号位套装`,[['','未选择'],...Object.values(equipment.discs).map(s=>[s.id,s.name,s.nameEn])],d.setId,v=>{d.setId=v;change('set');}));
  const recommended=d.slot<=3?Object.keys(data.mainBases[d.slot]).map(Number):(b.mainStatIds[d.slot]||[]).map(Number),conditional=(b.conditionalMainStatIds?.[d.slot]||[]).map(Number);
  fields.append(selectField(`${d.slot}号位主属性`,Object.keys(data.mainBases[d.slot]).map(id=>[id,`${name(id)} ${mainValue(id)}${recommended.includes(Number(id))?' · 推荐':conditional.includes(Number(id))?' · 条件备选':''}`]),d.mainId,v=>{const conflict=d.subs.find(s=>Number(s.id)===Number(v));d.mainId=Number(v);d.subs=d.subs.filter(s=>s!==conflict);change('main',conflict);}),numberField(`${d.slot}号盘等级`,d.level,0,15,v=>{d.level=v;change();}),selectField(`${d.slot}号盘初始副属性`,[...([3,4].includes(d.initial)?[]:[['unknown','未确认 · 请核对原盘']]),[3,'3条 · 满级8份'],[4,'4条 · 满级9份']],[3,4].includes(d.initial)?d.initial:'unknown',v=>{if(v==='unknown')return;d.initial=Number(v);change();}));editor.append(fields);
  const mainNote=d.slot===5&&b.slot5Guide?.tiers?.length?'':`主属性建议：${recommended.map(id=>name(id)).join(' / ')}。`;
  if(!trial){const rec=el('p','disc-slot-recommend',`${mainNote}优先副属性：${(b.effectiveSubstats?.primaryIds||[]).filter(id=>Number(id)!==d.mainId).map(id=>name(id)).join('、')||'按循环与功能判断'}。`);editor.append(rec);}
  const subgrid=el('div','disc-sub-grid'),conversions=[];
  const feedback=el('p','disc-input-error');feedback.setAttribute('role','alert');editor.append(feedback);
  for(let i=0;i<4;i++){
    const sub=d.subs[i],line=el('div','disc-sub-row');
    const statField=selectField(`${d.slot}号盘副属性${i+1}`,[['','未填写'],...Object.keys(data.subBases).filter(id=>Number(id)!==d.mainId).map(id=>[id,name(id)])],sub?.id||'',v=>{
      if(v&&d.subs.some((other,j)=>j!==i&&other.id===Number(v))){
        statField.querySelector('select').value=sub?.id||'';
        feedback.replaceChildren(uiText('span','同一张盘不能有重复副属性。','Each substat must be unique on a disc.'));
        return;
      }
      if(v){d.subs[i]={id:Number(v),rolls:sub?.rolls||1};d.subs=d.subs.filter(Boolean);}
      else d.subs.splice(i,1);
      change();
    });
    line.append(statField,selectField(`${d.slot}号盘副属性${i+1}总份数`,range(6,1).map(([n])=>[n,`${n}份`]),sub?.rolls||1,v=>{if(d.subs[i])d.subs[i].rolls=Number(v);change();}));
    if(!sub)line.lastElementChild.querySelector('select').disabled=true;
    if(trial&&!sub)line.append(el('span','disc-sub-value disc-muted','—'));
    if(sub){
      const raw=data.subBases[sub.id]*sub.rolls;line.append(el('span','disc-sub-value',fmt(sub.id,raw)));
      if(Number.isInteger(sub.rolls)&&sub.rolls>=1&&data.subBases[sub.id])conversions.push(`${fmt(sub.id,raw)} ÷ ${fmt(sub.id,data.subBases[sub.id])} = ${sub.rolls} 份；${sub.rolls===1?'首次出现，尚未追加。':`游戏标记 +${sub.rolls-1}（追加 ${sub.rolls-1} 次）。`}`);
    }subgrid.append(line);
  }
  editor.append(subgrid);if(!trial&&conversions.length){const conversionDetails=sourceDetails('份数换算',conversions);conversionDetails.querySelector('summary').dataset.i18nEn='Roll calculations';editor.append(conversionDetails);}
}
// A swap lives only in this dialog. The saved plan, main panel and farmer stay on the original.
const trialDialog=el('dialog','disc-settings-dialog disc-trial');
trialDialog.id='disc-trial';
trialDialog.setAttribute('aria-labelledby','disc-trial-title');
$('disc-slot-dialog').after(trialDialog);
const trialLaunch=uiText('button','试换对比','Try a swap');
trialLaunch.id='disc-trial-open';trialLaunch.disabled=true;
trialLaunch.type='button';trialLaunch.setAttribute('aria-haspopup','dialog');trialLaunch.setAttribute('aria-controls',trialDialog.id);
trialLaunch.onclick=()=>openDiscTrial();
$('disc-settings-open').after(trialLaunch);
const swapReceipt=el('div','disc-swap-receipt');
swapReceipt.hidden=true;
trialLaunch.closest('.disc-caption-actions').after(swapReceipt);

function trialButton(zh,en,run,cls=''){
  const node=uiText('button',zh,en,cls);
  node.type='button';node.onclick=run;return node;
}
function resetSwapUI(){
  if(trialDialog.open)trialDialog.close();
  swapReceipt.replaceChildren();swapReceipt.hidden=true;
}
function commitSwap(candidate,changed){
  const previous=config.discs,previousPlan=planIndex,previousAuto=automaticDiscs;
  const applied=clone(candidate.discs);
  trialDialog.close();
  if($('disc-slot-dialog').open)$('disc-slot-dialog').close();
  config.discs=applied;
  automaticDiscs=false;
  if(applied.some(d=>{
    const old=previous.find(x=>x.slot===d.slot);
    return d.setId!==old.setId||d.absent!==old.absent||d.unsupported!==old.unsupported;
  }))planIndex=equippedPlanIndex(config,currentBuild().sets);
  renderAll();
  const count=changed.length;
  const note=uiText('span','已更换 '+count+' 张盘',count===1?'1 disc replaced':count+' discs replaced');
  note.setAttribute('role','status');
  const undo=trialButton('撤销','Undo',()=>{
    if(config.discs!==applied)return;
    config.discs=previous;
    planIndex=previousPlan;
    automaticDiscs=previousAuto;
    renderAll();
    trialLaunch.focus({preventScroll:true});
  });
  swapReceipt.replaceChildren(note,undo);swapReceipt.hidden=false;
  undo.focus({preventScroll:true});
  const bounds=swapReceipt.getBoundingClientRect();
  if(bounds.top<(document.querySelector('.site-header')?.offsetHeight||74)||bounds.bottom>innerHeight)
    swapReceipt.scrollIntoView({block:'center',behavior:'instant'});
}

function trialSnapshot(input){
  const errors=validateConfiguration(input,data);
  if(errors.length)return {errors};
  const panel=calculatePanel(input,data),goals=[];
  const partial=input.discs.some(d=>!inspectDiscRolls(d,data).complete);
  const targets=targetRows(input,panel);
  for(const row of targets.rows){
    const gap=targetGap(row,panel.values[row.group],true);
    const state=targetAssessment(row,gap.delta,partial);
    if(!['short','met','over'].includes(state))continue;
    const threshold=(row.bound==='maximum'?'≤ ':'')+row.target.toLocaleString('zh-CN',{maximumFractionDigits:2});
    const unit=row.group===305?['/秒','/s']:[row.unit||'',row.unit||''];
    goals.push({row,state,gap,zh:threshold+unit[0],en:threshold+unit[1]});
  }
  return {panel,goals,partial,combat:combatCheck(panel,targets)};
}
function trialGoalText(goal){
  if(!goal)return ['—','—'];
  const {state,gap}=goal;
  if(state==='over')return ['超上限 '+gap.zh,gap.en+' over'];
  if(state==='short')return ['差 '+gap.zh,gap.en+' short'];
  return ['达标','Met'];
}
function trialChanges(root,before,after,changed){
  root.replaceChildren();
  const heading=el('div','disc-trial-line');
  heading.append(uiText('h3','面板对比','Stat comparison'));
  if(changed.length)heading.append(uiText('span','试换 '+changed.join('、')+' 号位','Slots changed · '+changed.join(', ')));
  root.append(heading);
  if(!before.panel || !after.panel){
    const problems=after.errors||before.errors;
    if(before.errors)root.append(uiText('p','请先核对原配装，再试换驱动盘。','Check the original build before trying a swap.'));
    const warning=el('p','disc-input-error');
    for(const problem of problems)warning.append(el('span','',problem));
    root.append(warning);
    return;
  }
  const targets=new Set([...before.goals,...after.goals].map(g=>Number(g.row.group)));
  const a=before.panel.values,b=after.panel.values;
  const diff=Object.keys(b).map(Number).filter(id=>Number.isFinite(a[id])&&Number.isFinite(b[id])&&a[id]!==b[id]);
  const groups=new Set([...diff.filter(id=>targets.has(id)),...diff,...targets]);
  if(!groups.size)[121,131,201,211].forEach(id=>groups.add(id));
  const table=el('table','disc-trial-table');
  const head=table.createTHead().insertRow(),body=table.createTBody();
  for(const [zh,en] of [['属性','Stat'],['原配装','Current'],['试换后','Trial'],['变化','Change']]){
    const th=uiText('th',zh,en);th.scope='col';head.append(th);
  }
  for(const id of groups){
    const row=body.insertRow(), label=statLabel('th',id);label.scope='row';row.dataset.group=id;
    const cell=(v)=>uiText('td',formatPanelValue(id,v),formatPanelValue(id,v,'en-US'));
    const delta=b[id]-a[id],change=delta?cell(Math.abs(delta)):el('td','','—');
    if(delta){
      const prefix=delta>0?'+':'−';
      change.textContent=prefix+change.textContent.replace(/%$/,' 个百分点');
      change.dataset.i18nEn=prefix+change.dataset.i18nEn.replace(/%$/,' pp');
      change.className=delta>0?'disc-change-up':'disc-change-down';
    }
    row.append(label,cell(a[id]),cell(b[id]),change);
  }
  root.append(table);
  if(before.combat&&after.combat){
    const compare=key=>fmt(201,before.combat[key])+' → '+fmt(201,after.combat[key]);
    root.append(uiText('p','指定招式实战暴击率 '+compare('rate')+'，额外锐暴概率 '+compare('chance')+'。',
      'Combat CRIT Rate on the specified attacks · '+compare('rate')+'. Extra Laceration chance · '+compare('chance')+'.','disc-trial-crit'));
  }
  for(const id of new Set([...Object.keys(before.panel.counts),...Object.keys(after.panel.counts)])){
    const from=before.panel.counts[id]||0,to=after.panel.counts[id]||0,set=equipment.discs[id];
    if(!set||![2,4].some(n=>(from>=n)!==(to>=n)))continue;
    root.append(uiText('p',set.name+' · '+from+' 件 → '+to+' 件',(set.nameEn||set.name)+' · '+from+' → '+to+' pieces','disc-trial-set'));
  }
  const goalKey=g=>[g.row.key,g.row.group,g.row.bound].join('/');
  const start=new Map(before.goals.map(g=>[goalKey(g),g])),end=new Map(after.goals.map(g=>[goalKey(g),g]));
  const keys=new Set([...start.keys(),...end.keys()]);
  const label=goalTiers.find(([id])=>id===tier).slice(1,3);
  if(keys.size)root.append(uiText('h4',label[0]+' · 目标变化',label[1]+' · Targets','disc-trial-goal-title'));
  for(const key of keys){
    const from=start.get(key),to=end.get(key),r=(to||from).row;
    const line=el('div','disc-trial-goal'),subject=el('div');
    subject.append(el('span','',r.label));
    const threshold=lang=>from?.[lang]===to?.[lang]?to[lang]:(from?.[lang]||'—')+' → '+(to?.[lang]||'—');
    subject.append(uiText('small',threshold('zh'),threshold('en')));
    const outcome=el('div','disc-trial-outcome');
    const was=trialGoalText(from),next=trialGoalText(to);
    if(was[0]!==next[0])outcome.append(uiText('span',...was),' → ');
    outcome.append(uiText('strong',...next));
    line.dataset.state=to?.state||'inactive';line.append(subject,outcome);root.append(line);
  }
  if(before.partial||after.partial)root.append(uiText('p','部分盘未录全，仅比较已填属性。','Incomplete discs. Only recorded stats are compared.','disc-muted'));
  if(!keys.size||[...keys].some(k=>!start.has(k)||!end.has(k)))
    root.append(uiText('p','仅比较适用的装备目标，无法比较的目标不计入达标。','Only applicable equipment targets count. A dash means no comparison is available.','disc-muted'));
}
function openDiscTrial(slot){
  if(!config||trialDialog.open)return;
  const candidate=clone(config),before=trialSnapshot(config);
  const get=(items,id)=>items.find(d=>d.slot===id);
  const dirty=d=>JSON.stringify(d)!==JSON.stringify(get(config.discs,d.slot));
  let current=slot||[farmResult.priority?.slot,5,4,6,1,2,3].find(id=>id&&!get(candidate.discs,id).locked)||1;
  const header=el('header','disc-settings-head'),actions=el('div','disc-trial-actions');
  const title=uiText('h2','试换对比','Try a swap');title.id='disc-trial-title';
  const cancel=trialButton('取消','Cancel',()=>trialDialog.close());
  const apply=trialButton('采用试换','Apply',()=>{
    const changed=candidate.discs.filter(dirty).map(d=>d.slot);
    if(!changed.length||!before.panel||validateConfiguration(candidate,data).length)return;
    commitSwap(candidate,changed);
  },'primary-button');
  apply.id='disc-trial-apply';cancel.id='disc-trial-cancel';
  actions.append(cancel,apply);header.append(title,actions);
  const layout=el('div','disc-trial-layout'),left=el('section','disc-trial-edit'),editor=el('div','disc-trial-fields');
  const results=el('section','disc-trial-results'),nav=el('div','disc-trial-slots');
  results.id='disc-trial-results';results.setAttribute('aria-live','polite');
  const tabs=[];
  for(let id=1;id<=6;id++){
    const tab=button(String(id),()=>{current=id;render();});
    tab.dataset.slot=id;tab.setAttribute('aria-controls','disc-trial-fields');
    nav.append(tab);tabs.push(tab);
  }
  editor.id='disc-trial-fields';
  const summary=el('div','disc-trial-line');
  const restore=trialButton('还原此盘','Reset slot',()=>{
    const disc=get(candidate.discs,current);
    candidate.discs[candidate.discs.indexOf(disc)]=clone(get(config.discs,current));
    render();tabs[current-1].focus({preventScroll:true});
  });
  restore.id='disc-trial-reset';
  left.append(nav,summary,editor);
  layout.append(left,results);
  const hint=el('div','disc-trial-hint');
  hint.append(uiText('span','可连续试换多张盘，采用后才会更新配装。','Try several slots together. Only Apply changes your build.'));
  const jump=trialButton('看变化 ↓','Compare ↓',()=>{results.focus({preventScroll:true});results.scrollIntoView({block:'end',behavior:'instant'});});
  jump.classList.add('disc-trial-jump');results.tabIndex=-1;hint.append(jump);
  trialDialog.replaceChildren(header,hint,layout);
  function render(kind,conflict){
    const active=[...editor.querySelectorAll('select,input')].indexOf(document.activeElement);
    const d=get(candidate.discs,current),changed=candidate.discs.filter(dirty).map(d=>d.slot);
    const count=inspectDiscRolls(d,data);
    for(const [i,tab] of tabs.entries()){
      tab.setAttribute('aria-pressed',String(i+1===current));
      tab.classList.toggle('is-changed',changed.includes(i+1));
      tab.classList.toggle('is-invalid',inspectDiscRolls(get(candidate.discs,i+1),data).invalid);
    }
    restore.disabled=!dirty(d);
    const slotLabel=uiText('h3',current+' 号盘','Slot '+current);
    summary.replaceChildren(slotLabel,restore);editor.replaceChildren();
    if(before.errors){
      const issue=config.discs.find(disc=>inspectDiscRolls(disc,data).invalid);
      if(issue)editor.append(trialButton('核对原配装的 '+issue.slot+' 号盘','Check original slot '+issue.slot,()=>{
        trialDialog.close();
        openEntrySlot(issue.slot,trialLaunch);
      },'disc-trial-fix'));
    }else if(d.locked){
      editor.append(uiText('p','此盘已保留。请在原盘详情取消保留后再试换。','This disc is locked. Unlock it in the disc details to try a replacement.','disc-muted'));
    }else if(d.absent){
      editor.append(trialButton('试装此号位','Try a disc here',()=>{d.absent=false;render();}));
    }else{
      mountDiscFields(editor,d,currentBuild(candidate),render,true);
      const grid=editor.querySelector('.disc-sub-grid');
      const columns=el('div','disc-sub-row disc-trial-columns');
      columns.append(uiText('span','副属性','Substat'),uiText('span','总份数','Rolls'),uiText('span','数值','Value'));
      grid.prepend(columns);
      // Keep distinct accessible names while sharing one visible header across all four rows.
      for(const field of grid.querySelectorAll('label.disc-field')){
        field.firstChild.remove();
        const select=field.querySelector('select');
        if(field.previousElementSibling){
          for(const option of select.options)option.textContent=option.value;
        }
      }
      const rollHead=el('div','disc-trial-line disc-trial-rolls');
      const totals=count.rawTotalRolls+' / '+count.expectedTotalRolls;
      rollHead.append(uiText('strong','副词条 '+totals+' 份','Substat rolls '+totals));
      const clear=trialButton('清空副词条','Clear substats',()=>{d.subs=[];render();});
      clear.disabled=!d.subs.length;rollHead.append(clear);grid.before(rollHead);
      if(conflict)editor.append(uiText('p','同名副词条已从试换盘移除，请补填。','A substat conflicts with the new main stat and was removed from the trial disc.','disc-muted'));
    }
    const after=trialSnapshot(candidate);
    apply.disabled=!changed.length||!before.panel||!after.panel;
    trialChanges(results,before,after,changed);
    if(active>=0)editor.querySelectorAll('select,input')[active]?.focus({preventScroll:true});
  }
  render();
  trialDialog.showModal();
  trialDialog.scrollTop=0;tabs[current-1].focus({preventScroll:true});
}
trialDialog.addEventListener('close',()=>{if(!trialDialog.open)trialDialog.replaceChildren();});

function farmChance(low,high){
  const percent=n=>{
    const value=100*Math.max(0,Math.min(1,n));
    if(value>0&&value<0.01)return '<0.01%';
    return Number(value.toFixed(value<1?2:1))+'%';
  };
  const lo=percent(low),hi=percent(high??low);
  return lo===hi?lo:`${lo}–${hi}`;
}
function farmAction(action,entry){
  const row=el('div','disc-farm-row'),title=el('strong'),body=el('div');
  row.dataset.farmAction=action;row.dataset.slot=entry.slot;
  const tune=action==='tuning';
  row.append(tune?uiText('span','调律校音器','Tuning Calibrator','disc-farm-label'):uiText('span','优先刷','Farm first','disc-farm-label'));
  title.append(slotDetailButton(entry.slot));
  const set=equipment.discs[entry.setId];
  if(set?.name)title.append(' · ',uiText('span',set.name,set.nameEn||set.name));
  if(tune)title.append(' · ',el('span','',name(entry.mainId)));
  body.append(title);
  if(tune){
    const slot=farmChance(entry.slotChance,entry.slotChanceMax),main=farmChance(entry.mainChance,entry.mainChanceMax);
    body.append(uiText('p',`预计改善率 · 仅定号位 ${slot} → 再定主属性 ${main}`,`Est. chance to improve · ${slot} with slot only → ${main} with main stat fixed.`));
  }else{
    const chance=farmChance(entry.randomChance,entry.randomChanceMax);
    body.append(uiText('p',`该套装随机 S 盘改善此号位的概率约 ${chance}。`,`Chance per random S-Rank disc from this set to improve this slot: ${chance}.`));
  }
  row.append(body);return row;
}

// Keep a user's comparison open across recalculations without persisting it in their plan.
const farmCompareView={id:null,open:false,mode:'random'};
function farmComparison(farm){
  const rows=farm.slots;
  const tune=rows.filter(s=>s.slot>=4&&s.mainId!=null&&s.tuningGain>1e-10)
    .sort((a,b)=>Math.abs(a.tuningGain-b.tuningGain)<1e-10
      ?Number(b.slot===farm.tuning?.slot)-Number(a.slot===farm.tuning?.slot):b.tuningGain-a.tuningGain);
  if(farmCompareView.id!==config.id)Object.assign(farmCompareView,{id:config.id,open:false,mode:'random'});
  if(!tune.length&&farmCompareView.mode==='main')farmCompareView.mode='random';
  const fold=el('details','disc-farm-compare');
  const summary=uiText('summary','比较各号位收益','Compare slots');
  const modes=el('div','disc-farm-modes'),content=el('div','disc-farm-results');
  modes.setAttribute('role','group');
  summary.id='disc-farm-compare-title';
  modes.setAttribute('aria-labelledby',summary.id);
  const choices=[['random','随机号位','Random'],['slot','指定号位','By slot']];
  if(tune.length)choices.push(['main','定主属性','Main stat']);
  for(const [mode,zh,en] of choices){
    const tab=button('',()=>{farmCompareView.mode=mode;render();});
    tab.dataset.farmMode=mode;
    tab.append(uiText('span',zh,en));
    modes.append(tab);
  }
  let scores;
  function render(){
    const mode=farmCompareView.mode,calibrated=mode==='main',random=mode==='random';
    for(const tab of modes.children)tab.setAttribute('aria-pressed',String(tab.dataset.farmMode===mode));
    const description=random
      ?['随机获得一张对应套装的 S 盘，按平均补回的缺口排序。','Per random S-Rank disc in each set, ranked by average gap closed.']
      :calibrated
      ?['在指定号位的基础上锁定主属性，按额外补回的缺口排序。只列有额外收益的号位。','Fix the main stat as well as the slot. Ranked by extra gap closed over slot-only tuning. Only positive gains are shown.']
      :['已指定套装和号位，主属性随机。按平均补回的缺口排序。','Set and slot fixed, main stat random. Ranked by average gap closed.'];
    if(!scores){
      const context=currentContributions(),build=currentBuild();
      scores=new Map(config.discs.map(d=>[d.slot,scoreEquippedDisc(d,build,data,config,context[d.slot])]));
    }
    const table=el('table','disc-farm-table'),head=table.createTHead().insertRow(),body=table.createTBody();
    for(const labels of [['号位 · 现盘分','Slot · Score'],['改善率','Chance to improve'],calibrated?['额外补回','Extra closed']:['平均补回','Avg. closed']]){
      const th=uiText('th',...labels);th.scope='col';head.append(th);
    }
    // Gain is conditional on the slot. For random drops the other five slots are misses.
    for(const entry of calibrated?tune:rows){
      const row=body.insertRow(),slot=entry.slot,set=equipment.discs[entry.setId],score=scores.get(slot);
      row.dataset.farmSlot=slot;
      const label=el('th');label.scope='row';
      label.append(slotDetailButton(slot));
      if(Number.isFinite(score?.score))label.append(' ',el('small','disc-farm-score',(score.estimatedGrade?'≈':'')+score.score));
      const kind=el('small','disc-farm-kind');
      if(set?.name)kind.append(uiText('span',set.name,set.nameEn||set.name));
      if(calibrated)kind.append(kind.hasChildNodes()?' · ':'',el('span','',name(entry.mainId)));
      label.append(kind);row.append(label);
      const chance=calibrated?farmChance(entry.mainChance,entry.mainChanceMax)
        :random?farmChance(entry.randomChance,entry.randomChanceMax):farmChance(entry.slotChance,entry.slotChanceMax);
      const divisor=random?6:1;
      const gain=calibrated?farmChance(entry.tuningGain):farmChance(entry.gain/divisor,entry.gainMax/divisor);
      row.insertCell().textContent=chance;
      row.insertCell().textContent=gain;
    }
    content.replaceChildren(uiText('p',...description),table,
      uiText('p','现盘分衡量当前盘的适配度。缩小缺口就算改善，平均补回还考虑每次改善的幅度。','Score rates the equipped disc. Improvement includes partial progress. Gap closed also accounts for how much each upgrade helps.'));
    const locked=config.discs.filter(d=>d.locked).map(d=>d.slot);
    if(locked.length)content.append(uiText('p',`${locked.join('、')} 号位已锁定，未参与比较。`,`Locked slots excluded · ${locked.join(', ')}.`));
  }
  fold.append(summary,modes,content);
  fold.addEventListener('toggle',()=>{
    if(!fold.isConnected)return;
    farmCompareView.open=fold.open;
    if(fold.open&&!content.childNodes.length)render();
  });
  fold.open=farmCompareView.open;
  return fold;
}
function farmValues(compared){
  const line=el('p','disc-muted');line.append(uiText('span','当前 → 目标　','Current → target  '));
  compared.forEach((r,i)=>{if(i)line.append(' · ');line.append(el('span','',name(r.group)),' ',fmt(r.group,r.current),' → ',fmt(r.group,r.targetRaw));});
  return line;
}
function farmTargetSummary(farm){
  const line=el('p','disc-farm-targets');
  for(const row of [...farm.deficits,...farm.protected]){
    const gap=targetGap(row,row.current,true);
    if(gap.delta===null)continue;
    const cap=row.bound==='maximum';
    const status=cap&&gap.delta>0?[`超出上限 ${gap.zh}`,` is ${gap.en} above the cap`]
      :cap&&farm.partial?['上限待核对',' cap unconfirmed']
      :!cap&&gap.delta<0?[`还差 ${gap.zh}`,` is ${gap.en} short`]
      :['已达标',' target met'];
    if(line.childNodes.length)line.append(' · ');
    line.append(statLabel('span',row.group),uiText('span',...status));
  }
  return line;
}
function openEntrySlot(slot,trigger){
  if($('disc-slot-dialog').open)displayProfileSlot(slot);
  else showProfileSlot(slot,trigger);
  const content=$('disc-slot-content'),editor=content.querySelector('.disc-slot-editor');
  const action=content.querySelector('.disc-warning + button');
  if(!action)editor.open=true;
  const target=action||editor.querySelector('summary');
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center',behavior:'instant'});
}
function showMissingDiscs(root){
  const checks=config.discs.map(d=>({slot:d.slot,...inspectDiscRolls(d,data)}));
  const missing=checks.filter(c=>!c.complete);
  if(!missing.length)return;
  const progress=el('div','disc-entry-progress');
  const n=checks.length-missing.length;
  progress.append(uiText('strong','已填完整 '+n+' / 6','Complete '+n+' / 6'));
  for(const count of checks){
    const slot=count.slot,control=button(String(slot),event=>openEntrySlot(slot,event.currentTarget));
    control.dataset.entrySlot=slot;
    control.dataset.status=count.status;
    control.setAttribute('aria-haspopup','dialog');
    control.setAttribute('aria-controls','disc-slot-dialog');
    const label=count.complete?['已填完整','Complete']:count.invalid?['需检查','Check input']:['待补录','Enter stats'];
    control.replaceChildren(el('span','',String(slot)),uiText('span',' 号盘 · '+label[0],' · '+label[1],'disc-sr-only'));
    progress.append(control);
  }
  const next=missing.find(c=>c.invalid)||missing[0];
  const jump=trialButton('填写 '+next.slot+' 号盘','Enter slot '+next.slot,()=>progress.querySelector('[data-entry-slot="'+next.slot+'"]').click());
  jump.classList.add('disc-entry-next');progress.append(jump);root.append(progress);
}
function renderFarmAdvice(){
  const root=$('disc-farm-advice'),farm=farmResult,status=farm.status;
  root.replaceChildren();root.hidden=false;
  root.dataset.status=status;
  if(status==='unknown'||status==='invalid'||farm.partial)showMissingDiscs(root);
  if(status==='invalid'){
    const slots=config.discs.filter(d=>inspectDiscRolls(d,data).invalid).map(d=>d.slot);
    root.append(slots.length?uiText('p',`请核对 ${slots.join('、')} 号盘的装备记录。`,`Check the equipment in slot(s) ${slots.join(', ')}.`):
      uiText('p','请核对角色和音擎配置。','Check the agent and W-Engine settings.'));
    return;
  }
  if(farm.deficits?.length){
    root.append(farmTargetSummary(farm));
    if(farm.partial)root.append(uiText('p','部分盘的副属性未录全，按已录入的面板估算。','Some substats are missing. Estimates use the recorded build.','disc-muted'));
  }
  if(status!=='ready'){
    const text={
      calculating:['正在估算优先刷哪个号位…','Estimating farming priorities for this build…'],
      met:farm?.partial?['按已录入属性，本次面板下限已达到，先保留现有盘。','The recorded stats already meet the target minimums. Keep your discs.']:['已达到本次可比较的面板目标，先保留现有盘和校音器。','Your build meets the comparable targets. Keep your discs and save the Calibrator.'],
      locked:['所有可调整号位都已锁定，先保留校音器。','All eligible slots are locked. Save the Calibrator.'],
      'no-targets':['当前条件下没有可比较的面板目标，先按角色建议选择套装和主属性。','There are no comparable stat targets for this setup. Follow the agent’s recommended sets and main stats.'],
      unknown:farm?.reason==='partial-ceiling'?['已录入的面板在参考范围内。补全副属性即可复核上限，再决定是否继续刷。','The recorded stats are within the reference range. Complete the missing substats to check the cap before farming.']:['录入副词条后可估算刷盘收益。','Enter substats to estimate farming gains.'],
      'no-gain':['按本次目标，单换一张盘暂未找到能改善的号位。先保留校音器。','No single replacement improved the current targets in this model. Save the Calibrator.'],
      usable:['能用档先看套装与主属性，暂不需要为面板目标消耗校音器。','For the usable tier, focus on sets and main stats. Save the Calibrator for a stat target.'],
      unavailable:['刷盘建议暂时未能算出。','Farming advice could not be calculated.']
    }[status]||[];
    root.append(uiText('p',text[0]||'',text[1]||''));
    const compared=status==='met'?farm.protected:farm.deficits;
    if(compared?.length){
      const detail=el('details','disc-farm-method');
      detail.append(uiText('summary','面板对照','Stat comparison'),farmValues(compared));
      root.append(detail);
    }
    if(status==='unavailable'){
      const retry=button('',queueFarmRefresh);retry.append(uiText('span','重新估算','Retry estimate'));root.append(retry);
    }
    return;
  }
  if(farm.priority)root.append(farmAction('priority',farm.priority));
  if(farm.tuning)root.append(farmAction('tuning',farm.tuning));
  else root.append(uiText('p','校音器先留着，当前没有适合定向主属性的号位。','Save the Calibrator for now. None of the eligible slots warrants choosing a main stat.'));
  if(farm.slots?.length)root.append(farmComparison(farm));
  const method=el('details','disc-farm-method');
  method.append(uiText('summary','估算依据','How this is estimated'));
  if(farm.deficits?.length)method.append(farmValues(farm.deficits));
  method.append(uiText('p','每次只换一张盘，保留其余五张与已达到的门槛。优先刷能平均补回更多目标缺口的号位，校音器优先给锁定主属性后额外收益最大的号位。','Each estimate changes one disc and keeps the other five and their met thresholds. The farm recommendation prioritizes expected gap reduction. The Calibrator goes where choosing the main stat adds the most expected gain.'),
    uiText('p','按目标套装的满级 S 盘估算，假设同一池内的主属性、副属性与强化落点等可能。分别计算初始三条和四条的结果，显示两者范围。','The model uses max-level S-Rank discs from the target set. Eligible main stats, substats and upgrade destinations are assumed equally likely within their respective pools. Ranges span the three- and four-starting-substat cases.'));
  if(farm.tuning)method.append(uiText('p','额外补回按初始三条和四条分别计算，取较低的平均增益。','Extra gap closed uses the lower average gain across both starting substat counts.'));
  root.append(method);
}
function rollPriority(profile,id){
  if(!(profile.weights[id]>0))return 'other';
  return profile.primaryIds.includes(Number(id))?'primary':'secondary';
}
function slotDetailButton(slot){
  const control=button('',event=>showProfileSlot(slot,event.currentTarget),'disc-slot-link');
  control.append(uiText('span',`${slot}号位`,`Slot ${slot}`));
  control.dataset.detailSlot=slot;
  control.setAttribute('aria-controls','disc-slot-dialog');
  control.setAttribute('aria-haspopup','dialog');
  return control;
}
let slotOpener;
const detailSlots=$('disc-detail-slots');
for(let slot=1;slot<=6;slot++){
  const label=el('label'),radio=el('input');
  radio.type='radio';radio.name='disc-detail-slot';radio.value=String(slot);
  radio.setAttribute('aria-controls','disc-slot-content');
  const number=el('span','disc-detail-number',String(slot));
  number.setAttribute('aria-hidden','true');
  label.append(radio,number,uiText('span',`${slot}号位`,`Slot ${slot}`,'disc-sr-only'));
  detailSlots.append(label);
}
detailSlots.addEventListener('change',event=>{
  if(event.target.checked)displayProfileSlot(Number(event.target.value));
});
function showProfileSlot(slot,trigger){
  const dialog=$('disc-slot-dialog');
  if(dialog.open)return;
  slotOpener=trigger;
  displayProfileSlot(slot);
  dialog.showModal();
  dialog.scrollTop=0;
}
function displayProfileSlot(slot){
  const dialog=$('disc-slot-dialog'),disc=config.discs.find(entry=>entry.slot===slot);
  if(!disc)return;
  for(const guide of dialog.querySelectorAll(':scope > details[open]'))guide.open=false;
  detailSlots.querySelector('input[value="'+slot+'"]').checked=true;
  dialog.dataset.slot=slot;
  $('disc-slot-title').replaceChildren(uiText('span',`${slot}号驱动盘`,`Drive Disc · Slot ${slot}`));
  renderSlotDetail(disc);
  dialog.scrollTop=0;
}
$('disc-slot-dialog').addEventListener('close',()=>{
  const dialog=$('disc-slot-dialog');
  if(dialog.open)return;
  const slot=slotOpener?.dataset.detailSlot||slotOpener?.dataset.jumpSlot||slotOpener?.dataset.entrySlot||dialog.dataset.slot;
  $('disc-slot-content').replaceChildren();
  delete dialog.dataset.slot;
  for(const guide of dialog.querySelectorAll('details[open]'))guide.open=false;
  if(!swapReceipt.hidden){slotOpener=null;return;}
  const farm=slotOpener?.closest('[data-farm-action]')?.dataset.farmAction;
  const fallback=farm?document.querySelector(`[data-farm-action="${farm}"] [data-detail-slot="${slot}"]`):null;
  const input=slotOpener?.dataset.entrySlot&&document.querySelector('[data-entry-slot="'+slot+'"]');
  const origin=slotOpener?.isConnected?slotOpener:fallback||input||document.querySelector(`[data-jump-slot="${slot}"]`);
  if(origin?.getClientRects().length)origin.focus({preventScroll:true});
  else $('disc-view-stats').focus({preventScroll:true});
  slotOpener=null;
});
function renderOrbitSlot(disc,score){
  const index=$('disc-slot-index'),slot=disc.slot;
  let control=index.querySelector(`[data-jump-slot="${slot}"]`);
  if(!control){
    control=button('',event=>showProfileSlot(slot,event.currentTarget));
    control.dataset.jumpSlot=slot;control.setAttribute('aria-controls','disc-slot-dialog');
    control.setAttribute('aria-haspopup','dialog');
    index.append(control);
  }
  const grade=score.grade||score.estimatedGrade||'';
  Object.assign(control.dataset,{grade,status:score.status,gradeType:score.estimatedGrade?'estimated':grade?'final':'none'});
  control.classList.toggle('is-locked',Boolean(disc.locked));
  const icon=disc.absent?'':equipment.discs[disc.setId]?.icon;
  const image=control.querySelector('img')||el('img');
  image.alt='';image.width=52;image.height=52;
  if(icon&&image.getAttribute('src')!==icon)image.src=icon;
  if(!icon)image.removeAttribute('src');
  image.hidden=!icon;
  const label=uiText('span',`${slot}号位`,`Slot ${slot}`,'disc-orbit-label');
  const scoreText=Number.isFinite(score.score)?String(score.score):'—';
  const value=score.estimatedGrade?uiText('span','约 '+scoreText,'Est. '+scoreText,'disc-orbit-score'):el('span','disc-orbit-score',scoreText);
  const gradeLabel=el('span','disc-orbit-grade',grade||'—');
  const standalone=standaloneSubstatScore(score);
  if(standalone!==null){
    gradeLabel.textContent=String(standalone);
    value.replaceChildren(uiText('span','副词条分','Substats'));
  }else if(!grade){
    const reason={absent:['空缺号位','Empty slot'],empty:['待填副词条','Needs substats'],unsupported:['资料待核对','Unverified data'],invalid:['词条有误','Invalid stats']}[score.status]||['暂未评分','Unrated'];
    value.replaceChildren(uiText('span',...reason));
  }
  const stats=el('span','disc-orbit-stats'),count=inspectDiscRolls(disc,data);
  if(!['complete','partial'].includes(count.status)){
    const absent=count.status==='absent';
    stats.append(uiText('span',absent?'空缺号位':'资料待核对',absent?'Empty slot':'Unverified data'));
  }else{
    stats.append(el('span','disc-orbit-main',name(disc.mainId)));
    for(const line of count.lines){
      const row=el('span');row.dataset.priority=rollPriority(score.profile,line.id);
      row.append(el('span','',name(line.id)));
      if(line.additionalRolls>0)row.append(el('b','','+'+line.additionalRolls));
      stats.append(row);
    }
    if(!count.lines.length)stats.append(uiText('span','未录入副词条','No substats entered'));
  }
  control.replaceChildren(image,label,gradeLabel,value,stats);
}
function renderProfileRolls(build){
  const root=$('disc-profile-rolls'),profile=getDiscScoreProfile(build,data,config),totals=new Map();
  let complete=0,recorded=0;
  for(const disc of config.discs){
    const count=inspectDiscRolls(disc,data);
    if(!['complete','partial'].includes(count.status))continue;
    if(count.complete)complete++;
    for(const line of count.lines){
      recorded+=line.rolls;
      if(profile.weights[line.id]>0)totals.set(line.id,(totals.get(line.id)||0)+line.rolls);
    }
  }
  const label=complete===6?['有效词条份数','Effective substat rolls']:['已录入有效词条份数','Recorded effective rolls'];
  root.replaceChildren(uiText('span',...label,'disc-roll-total-label'));
  for(const [id,rolls]of [...totals].sort((a,b)=>b[1]-a[1]||a[0]-b[0])){
    const chip=el('span','disc-roll-chip');chip.dataset.priority=rollPriority(profile,id);
    chip.append(el('b','',String(rolls)),el('span','',name(id)));root.append(chip);
  }
  if(!totals.size){
    if(!recorded)root.append(uiText('span','待录入','No recorded rolls'));
    else if(!profile.available)root.append(uiText('span','暂无角色权重','No agent weights'));
    else root.append(el('b','','0'));
  }
}
function updateFarmView(){
  renderFarmAdvice();
  const priority=farmResult.priority?.slot;
  const label=priority?uiText('span',`优先刷 ${priority} 号位`,`Farm slot ${priority} first`):uiText('span','刷盘建议','Farming advice');
  $('disc-farm-jump').firstElementChild.replaceWith(label);
  for(const control of $('disc-slot-index').querySelectorAll('[data-jump-slot]')){
    control.classList.toggle('is-priority',Number(control.dataset.jumpSlot)===priority);
  }
}
function renderEvidence(){
  const root=$('disc-evidence'),a=details.agents[config.id],m=mechanics.agents[config.id]||{},b=currentBuild();root.replaceChildren();
  root.append(uiText('p','按装备面板估算，技能加成见「条件与换算」。音擎被动、套装战斗效果和队友增益另计。三档参考按当前套装和音擎计算，主副词条使用对应档位样例。攻略下限、上沿可用于查看不同流派的原始参考。','Estimates follow the equipment screen. See Conditions & calculations for skill bonuses. W-Engine passives, combat set effects and team buffs are evaluated separately. Each tier uses your sets and W-Engine with the sample main stats and rolls. Guide min and max show the original references for alternative builds.','disc-muted'));
  const checks=currentContext().checks;
  const teamOnlyThreshold=r=>{
    const check={'triple-anomaly-attack-share-cap':'remielle-three-anomaly','optimal-arrangement-attack-cap':'extra-ability'}[r.key||r.id];
    return check&&(planningScope!=='team'||!checks.some(c=>c.id===check&&c.status==='met'));
  };
  for(const r of targetRows().thresholds)root.append(sourceDetails(`${teamOnlyThreshold(r)?'组队参考 · 本次不参与 · ':''}${r.title||r.stat}${r.value!=null?' · '+(r.roundedUpInteger??r.value)+(r.unit||''):''}`,[r.condition,r.formula,r.note].filter(Boolean)));
  if(m.reviewNotes?.length)root.append(textList(m.reviewNotes));root.append(textList(b.cautions));
  const coreSkills=a.skills.filter(s=>s.category==='核心被动'||/核心|额外能力/.test(s.name));
  root.append(sourceDetails('核心技能与额外能力：按触发条件核对',coreSkills.map(s=>[`${s.name}\n`,...skillText(s)])));
  for(const r of m.rules||[]){if(config.cinema<(r.cinemaMin||0)||config.cinema>(r.cinemaMax??6)||r.engineId&&String(r.engineId)!==String(config.weaponId))continue;
    const v=r.refinementValues?.[config.refinement-1]??r.value;
    root.append(sourceDetails(`${teamOnlyThreshold(r)?'组队参考 · 本次不参与 · ':''}${r.stat||'机制'} · ${r.title||(r.engineId?'当前音擎条件':'技能与影画条件')}${v!=null?' · '+v+(r.unit||''):''}`,[r.condition,r.formula,r.note,r.valueMeaning?.includes('effect')?'此数字是特定效果的增益，不是需要刷到的面板目标。':'此处保留技能机制条件；不自动当作整名角色的毕业线。'].filter(Boolean)));
  }
  const cinema=a.cinema||[];for(const c of cinema)root.append(sourceDetails(`影画 ${c.index} · ${c.name}${c.index<=config.cinema?' · 已解锁':' · 未解锁'}`,[c.description]));
  const w=equipment.engines[config.weaponId];
  if(w){
    const effect=w.refinements?.find(r=>r.level===config.refinement);
    const fold=el('details','disc-source-details');
    fold.append(uiText('summary',`${w.name} · 叠影 ${config.refinement} · 音擎生效条件`,`${w.nameEn||w.name} · R${config.refinement} · W-Engine conditions`),
      uiText('p',w.skillRequirement,w.skillRequirementEn||w.skillRequirement),
      uiText('p',effect?.description||w.skillDescription,effect?.descriptionEn||effect?.description||w.skillDescriptionEn||w.skillDescription));
    root.append(fold);
  }
  const sets=[...new Set(config.discs.map(d=>d.setId))].filter(Boolean);for(const id of sets){const s=equipment.discs[id];if(s)root.append(sourceDetails(`${s.name} · 套装效果`,[`2件：${s.twoPiece}`,`4件：${s.fourPiece}`]));}
  const activeTeam=planningScope==='team'?team.filter(Boolean):[];
  if(activeTeam.length!==new Set(activeTeam).size)root.append(el('p','disc-warning','两位队友重复，请重新选择。'));
  for(const id of activeTeam){const t=details.agents[id];root.append(sourceDetails(`${t.name} · 核心F参考，队友影画与实际等级需另核对`,t.skills.filter(s=>/核心|额外能力/.test(s.name)).map(s=>[`${s.name}\n`,...skillText(s,{core:6,cinema:0})])));}
  root.append(sourceDetails('查看当前角色所有招式依据',a.skills.map(s=>[s.name,' · ',`${s.category}\n`,...skillText(s)])),link(`agents.html#agent=${config.id}`,'打开完整角色资料 ↗'));
  const guideUrl=graduation.agents[config.id]?.source?.url;
  if(guideUrl&&![b.slot5Guide?.sourceUrl,b.slot5Guide?.otherSourceUrl].includes(guideUrl))root.append(link(guideUrl,'逐角色攻略原文 ↗'));
  root.append(renderSlotFiveSources(b.slot5Guide));
}
function skillText(s,context=config){
  const levels=s.levels||s.variants||[];
  if(Array.isArray(levels)&&levels.length){const requested=s.levelType==='核心强化'?context.core+1:12+(context.cinema>=3?2:0)+(context.cinema>=5?2:0),found=levels.find(l=>l.level===requested);if(found)return [`${s.levelType==='核心强化'?`核心${context.core?'ABCDEF'[context.core-1]:'基础'}`:`招式培养12级，影画加成后${requested}级`}：`,found.description||found.text||s.description];return ['当前来源未提供所选等级完整文本；以下为基础说明，精确数值请在完整资料页核对。\n',s.description||''];}
  return [s.description||s.text||'请在完整技能页切换等级查看。'];
}
function renderAll(save=true){resetSwapUI();trialLaunch.disabled=false;renderConfig();renderPlans();renderTiers();renderRollGuide();renderSlots();updateTargets();renderEvidence();if(save)saveCurrentPlan();queueFarmRefresh();}
function setBusy(value){busy=value;$('disc-fetch').disabled=value;$('disc-demo').disabled=value;$('disc-cancel').hidden=!value;}
// The agent dropdown recalls local edits. Explicit import actions always use their own inputs.
function selectPlannerAgent(id,plan=activeImport?.plan,fromImport=false){
  if(!fromImport){
    if(activeImport?.demo){activeImport=null;$('disc-showcase-agents').replaceChildren();}
    const remembered=readSavedPlan(id);
    if(remembered){
      setAgent(id,remembered.config,true,remembered);
      setImportStatus('已恢复这位代理人的本地配装。','Restored this agent’s local build.');
      return;
    }
  }
  const imported=activeImport?.configs.get(id);
  setAgent(id,imported?clone(imported):null,true,imported?plan:null);
  if(imported){
    setImportStatus(...activeImport.notice);
  }else if(activeImport){
    setImportStatus('本次导入没有这位角色的配装，可手动填盘。','This import has no equipment for this agent. Enter their discs manually.');
  }else $('disc-import-status').replaceChildren();
}
function loadSingleAgent(imported,notice,plan=null){
  if(planStorageReady)clearPublicShowcase();
  cacheUid='';cacheUntil=0;$('disc-showcase-agents').replaceChildren();
  activeImport={configs:new Map([[String(imported.id),clone(imported)]]),notice,plan};
  selectPlannerAgent(String(imported.id),plan,true);
  if(planStorageReady)$('disc-import').dispatchEvent(new Event('duke:build-imported'));
}
function equipmentKey(value){
  const leveled=maximumPlanningLevels(value);
  return JSON.stringify(savedConfiguration(leveled)||leveled);
}
// An explicit refresh can repair a saved showcase when only untouched empty slots differ.
function fillsSavedShowcase(agent,incoming,currentKey){
  const missing=new Set(config.discs.filter(d=>d.absent).map(d=>d.slot));
  if(!missing.size||missing.size===config.discs.length)return false;
  const recovered=incoming.discs.filter(d=>missing.has(d.slot));
  if(recovered.some(d=>!d.setId||!inspectDiscRolls(d,data).complete))return false;
  const oldDiscs=agent.discs.filter(d=>!missing.has(Number(d?.slot)));
  const original=normalizedToConfiguration({...agent,discs:oldDiscs},data);
  return equipmentKey(original)===currentKey;
}
function planningInputsKey(){
  return JSON.stringify([config,team,alternative,tier,planIndex,trialDialog.open,Boolean(activeImport?.demo)]);
}
function returnFromDemo(){
  const plan=activeImport?.demo;
  if(!plan)return;
  activeImport=null;$('disc-showcase-agents').replaceChildren();
  setAgent(plan.config.id,plan.config,true,plan,false);
  restorePublicShowcase();
  setImportStatus('已返回原配装。','Restored your original build.');
}
function saveShowcasePreview(){
  if(!activeImport?.canSave)return;
  if(!saveCurrentPlan(true)){
    if(!planStorageFailed)setImportStatus('请先核对当前配装，再保存。','Check the build before saving.');
    return;
  }
  activeImport=null;$('disc-showcase-agents').replaceChildren();
  clearPublicShowcase();
  syncPlannerAddress();renderAll(false);
  setImportStatus('该角色的新配装已保存。','Saved the new build for this agent.');
}
// Conflicting imports can be inspected without replacing the user's saved build.
function previewShowcase(configs,selected,buttons,stage,canSave=false,preview=null){
  const demo=activeImport?.demo||{config:clone(config),team:[...team],tier,planIndex,alternative};
  const notice=preview?.notice||(canSave
    ?['正在预览展柜配装，原配装已保留。保存将替换这位代理人的本地配装。','Previewing showcase gear. Saving replaces this agent’s local build.']
    :['示例配装，修改不会自动保存。','Example build. Changes are not saved automatically.']);
  const back=button('',returnFromDemo,'disc-profile-agent');
  back.id='disc-demo-return';back.append(uiText('span','返回原配装','Back to my build'));buttons.unshift(back);
  if(canSave){
    const save=button('',saveShowcasePreview,'disc-profile-agent');
    save.id='disc-showcase-save';save.append(uiText('span','保存并替换本地配装','Save and replace local build'));buttons.push(save);
  }
  activeImport={configs,notice,uid:'',demo,canSave};$('disc-showcase-agents').replaceChildren(...buttons);
  tier=stage;selectPlannerAgent(selected,preview?.plan,true);
}
function showcaseConfigs(result){
  if(!Array.isArray(result?.agents)||result.agents.length>60)throw Error('展柜资料不完整');
  const agents=result.agents.filter(a=>a&&Object.hasOwn(data.agents,String(a.id)));
  if(!agents.length)throw Error('展柜没有可规划的正式服角色');
  // An empty array represents six empty slots. A missing or malformed list
  // is not an empty build, and must not replace the current import or UID.
  const validSlot=d=>/^[1-6]$/.test(String(d?.slot));
  if(agents.some(a=>!Array.isArray(a.discs)||a.discs.length>6||!a.discs.every(validSlot)||
    new Set(a.discs.map(d=>Number(d.slot))).size!==a.discs.length))throw Error('展柜资料不完整');
  return new Map(agents.map(a=>[String(a.id),normalizedToConfiguration(a,data)]));
}
function showcaseButtons(configs){
  return [...configs.keys()].map(id=>{
    const agent=details.agents[id],control=button('',()=>selectPlannerAgent(id,null,true),'disc-profile-agent'),image=el('img');
    image.src=agent.icon;image.alt='';image.width=36;image.height=36;
    control.append(image,uiText('span',agent.name,agent.nameEn));control.dataset.agentId=id;
    control.setAttribute('aria-pressed',String(config.id===id));return control;
  });
}
function consumeShowcase(result,isDemo,uid,planAtStart){
  const configs=showcaseConfigs(result),buttons=showcaseButtons(configs);
  const agents=result.agents.filter(a=>a&&configs.has(String(a.id)));
  if(isDemo){
    const first=agents.reduce((best,a)=>(a.discs?.length||0)>(best.discs?.length||0)?a:best);
    previewShowcase(configs,String(first.id),buttons,tier);
    return;
  }
  const notice=[`已载入公开配装（UID ${uid}）。`,`Public build loaded for UID ${uid}.`];
  const selected=configs.has(preferredAgentId)?preferredAgentId:String(agents[0].id);
  const sameAgent=selected===String(config.id),current=equipmentKey(config);
  const previous=activeImport?.uid===uid&&activeImport.configs.get(selected);
  const unchangedSource=sameAgent&&previous&&current===equipmentKey(previous);
  const hasLocalPlan=activeImport||current!==equipmentKey(archiveConfiguration(config.id))||
    team.some(Boolean)||alternative||planIndex!==equippedPlanIndex(config)||tier!==DEFAULT_TIER;
  const sameEquipment=sameAgent&&current===equipmentKey(configs.get(selected));
  const fillsMissing=lastPublicUid===uid&&sameAgent&&
    fillsSavedShowcase(agents.find(a=>String(a.id)===selected),configs.get(selected),current);
  const preserve=planAtStart!==planningInputsKey()||hasLocalPlan&&!unchangedSource&&!sameEquipment&&!fillsMissing;
  const settings=sameAgent&&hasLocalPlan?{team:[...team],alternative,tier}:null;
  activeImport={configs,notice,uid};$('disc-showcase-agents').replaceChildren(...buttons);
  if(preserve){
    setImportStatus(`已读取 UID ${uid} 的展柜。选择下方角色可载入展柜配装，当前方案已保留。`,`Showcase for UID ${uid} loaded. Select an agent below to use their showcase gear. Current plan kept.`);
  }else{
    selectPlannerAgent(selected,settings,true);
  }
}
function readHandoff(requested){
  try{
    const key='bagel-disc-planner-handoff',raw=sessionStorage.getItem(key);
    if(!raw)return null;
    sessionStorage.removeItem(key);
    const agent=JSON.parse(raw);
    if(!Object.hasOwn(data.agents,agent?.id)||String(agent.id)!==requested||!Array.isArray(agent.discs)||agent.discs.length>6)return null;
    return agent;
  }catch{return null;}
}
function loadHandoff(agent,remembered){
  const stage=validTier(agent.planningTier)?agent.planningTier:DEFAULT_TIER;
  const incoming=normalizedToConfiguration(agent,data);
  const demo=agent.isDemo===true||agent.demo===true;
  if(demo||remembered&&equipmentKey(incoming)!==equipmentKey(remembered.config)){
    previewShowcase(new Map([[incoming.id,incoming]]),incoming.id,[],stage,!demo);
    return;
  }
  tier=stage;
  loadSingleAgent(incoming,['已载入展柜配装。','Showcase build loaded.'],remembered?{...remembered,tier}:null);
}
function beginImport(){
  syncGuide?.cancel();
  controller?.abort();controller=new AbortController();setBusy(true);return controller;
}
function endImport(request){
  if(controller===request){controller=null;setBusy(false);}
}
function cancelImport(){
  if(controller){controller.abort();endImport(controller);}
}
async function readShowcase(isDemo){
  if(busy)return;
  const uid=$('disc-uid').value.trim();
  if(!isDemo){
    if(!validPublicUid(uid))return;
    if(uid===cacheUid&&Date.now()<cacheUntil){$('disc-import-status').textContent=`上游缓存尚余 ${Math.ceil((cacheUntil-Date.now())/1000)} 秒，稍后再试。`;return;}
  }
  if(!isDemo&&activeImport?.demo)returnFromDemo();
  const planAtStart=planningInputsKey(),request=beginImport(),timer=setTimeout(()=>request.abort(),35000);
  if(!isDemo)$('disc-import-status').textContent='正在读取公开展柜…';
  try{
    const r=isDemo?await fetch(demoUrl,{signal:request.signal}):await fetch(API_ROOT+'/api/showcase',{
      method:'POST',headers:{'Content-Type':'application/json','X-Bagel-Import':'1'},body:JSON.stringify({uid}),
      signal:request.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'
    });
    if(isDemo&&!r.ok)throw Error('示例暂不可用');
    const result=await r.json();
    if(controller!==request)return;
    request.signal.throwIfAborted();
    if(!r.ok)throw Error(result.message||result.error?.message||'展柜读取失败');
    if(!isDemo&&String(result.uid)!==uid)throw Error('展柜UID与请求不一致');
    if(!isDemo&&$('disc-uid').value.trim()!==uid)return;
    consumeShowcase(result,isDemo,uid,planAtStart);
    useSyncGuide(null);
    if(!isDemo){rememberPublicUid(uid);savePublicShowcase(uid,result.agents);}
    $('disc-import').dispatchEvent(new Event('duke:build-imported'));
    cacheUid=isDemo?'':uid;cacheUntil=isDemo?0:Date.now()+Math.max(0,Number(result.ttl)||0)*1000;
  }catch(error){
    if(controller===request)$('disc-import-status').textContent=error.name==='AbortError'?'读取已取消或超时，原方案保留。':`${error.message.replace(/[。！；，.]+$/,'')}，原方案保留。`;
  }finally{clearTimeout(timer);endImport(request);}
}
$('disc-uid-form').onsubmit=e=>{e.preventDefault();return readShowcase(false);};
$('disc-uid').value=lastPublicUid;
showPublicUidControls();
$('disc-uid').oninput=()=>{
  if(busy){cancelImport();setImportStatus('UID 已更改，当前方案已保留。','UID changed. Your current plan is preserved.');}
  showPublicUidControls();
};
$('disc-forget-uid').onclick=()=>{
  cancelImport();if($('disc-uid').value.trim()===lastPublicUid)$('disc-uid').value='';
  if(activeImport?.uid){activeImport=null;$('disc-showcase-agents').replaceChildren();}
  cacheUid='';cacheUntil=0;clearPublicShowcase();rememberPublicUid('');
  setImportStatus('已忘记上次的展柜 UID，当前方案已保留。','The last showcase UID was forgotten. Your current plan is preserved.');
};
$('disc-cancel').onclick=()=>{cancelImport();$('disc-import-status').textContent='读取已取消或超时，原方案保留。';};
$('disc-demo').onclick=()=>readShowcase(true);
$('disc-file-status').after(uiText('p','此浏览器会为每位代理人保留最近一套有效配装。试用示例不会覆盖你的配装。','This browser keeps your latest valid build for each agent. Trying an example does not overwrite your build.','disc-muted'));
$('disc-reset').onclick=()=>{cancelImport();setAgent(config.id);setImportStatus('已重置当前角色。','Current agent reset.');};
$('disc-export').onclick=()=>{
  const errors=validateConfiguration(config,data);
  $('disc-file-status').replaceChildren();
  if(errors.length){
    $('disc-validation').textContent=$('disc-file-status').textContent=errors.join('；');
    return;
  }
  const plan={schema:'bagel-disc-plan-1',config,team,scope:planningScope,alternative,tier,planIndex,mode:'improve'};
  const blob=new Blob([JSON.stringify(plan,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=el('a');
  a.href=url;a.download=`${details.agents[config.id].name}-驱动盘方案.json`;
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('disc-file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';
  const request=beginImport();
  try{
    if(file.size>100000)throw Error('方案文件过大');
    const x=JSON.parse(await file.text());
    if(controller!==request)return;
    if(x?.schema!=='bagel-disc-plan-1'||!Array.isArray(x.config?.discs)||x.config.discs.some(d=>!d))throw Error('不是本站驱动盘方案');
    const candidate=maximumPlanningLevels(x.config),errors=validateConfiguration(candidate,data);
    if(errors.length)throw Error(errors.join('；'));
    // Normalize slot order and missing lock flags before applying a build.
    // Reject malformed values that cannot be saved and restored.
    candidate.discs=candidate.discs.map(d=>({locked:false,...d})).sort((a,b)=>a.slot-b.slot);
    const imported=savedConfiguration(candidate);
    if(!imported)throw Error('不是本站驱动盘方案');
    // Locked discs can differ from the chosen four-piece reference.
    const alt=mechanics.agents[imported.id]?.alternatives?.find(a=>a.id===x.alternative);
    const plans=alt?.sets||builds.agents[imported.id]?.sets||[];
    const plan={team:x.team,alternative:alt?.id||'',tier:validTier(x.tier)?x.tier:DEFAULT_TIER,
      planIndex:Number.isInteger(x.planIndex)&&plans[x.planIndex]?x.planIndex:equippedPlanIndex(imported,plans)};
    useSyncGuide(null);
    loadSingleAgent(imported,['已导入方案。','Plan imported.'],plan);
  }catch(error){
    if(controller===request)$('disc-import-status').textContent=`导入失败：${error.message}`;
  }finally{
    if(controller===request)$('disc-file-status').replaceChildren(...[...$('disc-import-status').childNodes].map(node=>node.cloneNode(true)));
    endImport(request);
  }
};
try{
  const paths=['disc-planner-data.json?v=96364a05a5fa64cd','agent-builds.json?v=20261231-builds-1','agent-equipment.json?v=20261210-map-update-1','agent-details.json?v=20261219-refresh-1','agent-graduation.json?v=20261209-archive-refresh-1','disc-planner-mechanics.json?v=c63894973eee8707'];
  const read=async p=>{const r=await fetch(p);if(!r.ok)throw Error(`资料读取失败：${p}`);return r.json();};
  const abilities=read('team-abilities.json?v=20261210-map-update-1').catch(()=>null);
  const pending=paths.map(p=>p.startsWith('agent-graduation.json')
    ?read(p).then(v=>v?.agents?v:{agents:{}}).catch(()=>({agents:{}})):read(p));
  [data,builds,equipment,details,graduation,mechanics,abilityCatalog]=await Promise.all([...pending,abilities]);
  const query=new URL(location.href).searchParams,requested=query.get('agent'),stage=query.get('tier');
  const remembered=readSavedPlan(requested),handoff=readHandoff(requested),known=Object.hasOwn(data.agents,requested);
  const selection={four:query.get('four'),two:query.get('two')};
  const fromArchive=known&&(selection.four||stages.some(([id])=>id===stage)||query.has('cinema')||query.has('rank'));
  const restore=remembered&&(!known||!isOldTemplate(remembered));
  if(restore){
    if(known&&validTier(stage))remembered.tier=stage;
    const notice=fromArchive?['已保留本地配装，按现有影画、音擎和驱动盘比较所选档位。','Kept your saved Mindscape, W-Engine and Drive Discs. Comparing them at the selected tier.']:
      ['已恢复此浏览器最近的配装。','Restored the last build saved in this browser.'];
    loadSingleAgent(remembered.config,notice,remembered);
  }else if(fromArchive){
    // Use the sample main stats for a new plan. Existing discs stay intact.
    const read=(key,max,fallback)=>{
      const raw=query.get(key);
      return /^\d$/.test(raw)&&Number(raw)<=max?Number(raw):fallback;
    };
    tier=validTier(stage)?stage:DEFAULT_TIER;
    const fresh=archiveConfiguration(requested,read('cinema',6,0),read('rank',5,1),selection);
    setAgent(requested,fresh);
    automaticDiscs=true;
    archiveTemplate=equipmentKey(config);
  }else if(known){
    if(validTier(stage))tier=stage;
    setAgent(requested);
  }else setAgent('1611',null,false);
  if(handoff){
    try{loadHandoff(handoff,remembered);if(!activeImport?.demo)clearPublicShowcase();}
    catch{setImportStatus('展柜配装未能载入，原配装已保留。','Could not load showcase gear. Your original build was kept.');}
  }else restorePublicShowcase();
  planStorageReady=true;
  // A bare link to an unconfigured agent must not replace another agent's last build.
  if(known&&(handoff||restore||!readPlanAt(SAVED_PLAN_KEY)))saveCurrentPlan(false,Boolean(handoff||remembered?.editedBlank));
  mountVisibleDiscImport($('disc-visible-import'),{data,equipment,agents:details.agents,getAgentId:()=>config.id,onApply(discs,agentId){
    if(!Object.hasOwn(data.agents,agentId)||!Array.isArray(discs)||discs.length!==6)throw Error('Invalid drive disc selection');
    const current=!activeImport?.demo&&String(config.id)===String(agentId);
    const remembered=current?null:readSavedPlan(String(agentId));
    const base=current?config:remembered?.config||archiveConfiguration(agentId);
    const imported=maximumPlanningLevels({...base,discs:clone(discs)});
    const errors=validateConfiguration(imported,data);
    if(errors.length)throw Error(errors.join(' / '));
    const notice=['已采用画面中的驱动盘。音擎和影画使用该角色的规划设置。','Drive Discs applied. W-Engine and Mindscape use this agent’s planning settings.'];
    cancelImport();
    useSyncGuide(null);
    if(!current){loadSingleAgent(imported,notice,remembered&&{...remembered,planIndex:undefined});return;}
    clearPublicShowcase();
    config=imported;
    automaticDiscs=false;
    planIndex=equippedPlanIndex(config,currentBuild().sets);
    activeImport={configs:new Map([[String(agentId),clone(imported)]]),notice};
    cacheUid='';cacheUntil=0;$('disc-showcase-agents').replaceChildren();
    renderAll();setImportStatus(...notice);
    $('disc-import').dispatchEvent(new Event('duke:build-imported'));
  }});
  // A quick-sync click applies only to the build on screen when the guide opened.
  // This snapshot stays in this tab. It never goes to the extension or the guide.
  const planSnapshot=planningInputsKey;
  // A quick selection can refresh unchanged synced equipment, but must not
  // silently replace an independently edited local build. No account IDs persist.
  const syncedEquipment=new Map();
  const importOfficial=(agent,meta)=>{
    const imported=maximumPlanningLevels(officialToConfiguration(agent,data));
    if(String(imported.id)!==String(meta.agentId))throw Error('官方返回角色与所选角色不一致');
    const errors=validateConfiguration(imported,data);if(errors.length)throw Error(errors.join('；'));
    cancelImport();
    const provider=meta.source==='hoyolab'?'HoYoLAB':'米游社',providerEn=meta.source==='hoyolab'?'HoYoLAB':'Miyoushe';
    const sameAgent=!activeImport?.demo&&String(config.id)===String(imported.id);
    const customPlan=team.some(Boolean)||alternative||tier!==DEFAULT_TIER||planIndex!==equippedPlanIndex(config);
    const settings=sameAgent&&customPlan?{team:[...team],alternative,tier}:null;
    const key=equipmentKey(imported);
    if(meta.quick&&sameAgent){
      const current=equipmentKey(config);
      if(current!==key&&current!==syncedEquipment.get(config.id)&&
          current!==equipmentKey(archiveConfiguration(config.id))){
        clearPublicShowcase();
        previewShowcase(new Map([[config.id,imported]]),config.id,[],tier,true,{
          plan:settings,notice:[`正在预览${provider}配装，已保留你的本地方案。`,`Previewing ${providerEn} gear. Your local build is kept.`]
        });
        $('disc-import').dispatchEvent(new Event('duke:build-imported'));
        return;
      }
    }
    loadSingleAgent(imported,[`已同步${provider}配装。`,`${providerEn} build synced.`],settings);
    syncedEquipment.set(config.id,key);
  };
  const syncOptions={getAgentId:()=>config.id,getAgentName:id=>details.agents[id]?.name||'',
    onImport:importOfficial,planSnapshot,useSyncGuide,report:setImportStatus};
  mountExtensionSync($('disc-hoyolab-sync'),'global',syncOptions);
  mountExtensionSync($('disc-mys-browser-sync'),'cn',syncOptions);
  mountBuildSettings();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountQuickSwitch,{once:true});
  else mountQuickSwitch();
  // Extension UI v2 retires its observers on pagehide. A new document restarts them.
  // Only reload a recoverable plan, never interrupt a trial, demo, import or undo.
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return;
    const retired=document.querySelectorAll('.duke-ext[data-extension-ui="2"]');
    if(!retired.length)return;
    const stored=readSavedPlan(new URL(location.href).searchParams.get('agent'));
    const current=savedPlan({schema:'duke-disc-planner-current-1',config,team,scope:planningScope,alternative,tier,planIndex,editedBlank:stored?.editedBlank});
    const pristine=!stored&&!activeImport&&!preferredAgentId&&String(config.id)==='1611'
      &&!team.some(Boolean)&&!alternative&&tier===DEFAULT_TIER&&planIndex===equippedPlanIndex(config)
      &&equipmentKey(config)===equipmentKey(archiveConfiguration(config.id));
    const editing=$('disc-uid').value.trim()!==lastPublicUid||document.querySelector('dialog[open]')||!swapReceipt.hidden;
    if(!busy&&!editing&&!activeImport?.demo&&!activeImport?.uid&&
      (pristine||(current&&JSON.stringify(current)===JSON.stringify(stored)))){
      location.reload();
      return;
    }
    for(const row of retired){
      const note=uiText('p','当前编辑已保留。完成编辑后请刷新页面，重新连接同步助手。',
        'Your edits are intact. Finish editing, then refresh the page to reconnect the extension.','disc-note');
      row.hidden=false;
      row.removeAttribute('data-i18n-skip');
      row.replaceChildren(note);
    }
  });
  // End official sync sources mount.
  window.discPlanner={
    getState:()=>({ready:true,agentId:config.id,tier,alternative,busy,scope:planningScope,team:[...team],searching:farmResult.status==='calculating',farmingStatus:farmResult.status}),
    getConfiguration:()=>clone(config),getFarming:()=>clone(farmResult)
  };
}catch(e){$('disc-import-status').textContent=e.message;$('disc-fetch').disabled=true;}
