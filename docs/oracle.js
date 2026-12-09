import {timeline, serverInstant, preferredRegion, REGION_STORAGE} from './banner-core.js?v=20261128-official-agents-1';
import {buildOracle, dailyKey, validateBirth, validateHexagrams, hexagramLines} from './oracle-core.js?v=dc0d33b70aae70c4';

const $ = id => document.getElementById(id);
const en = () => window.DUKE_I18N?.language === 'en';
const t = (zh, english) => en() ? english : zh;
const local = value => window.DUKE_I18N?.t(value) ?? value;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const label = x => en() ? x.nameEn || x.name : x.name;
const title = sign => t(sign.title,sign.nameEn);
const txt = (id, value) => { $(id).textContent = value; };
const status = value => txt('oracle-status',value);
const link = (url, caption) => /^https:\/\//.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(caption)} ↗</a>` : '';
const selectedCities = () => [...document.querySelectorAll('#oracle-cities input:checked')].map(el=>el.value);
const JOURNAL = 'duke-oracle-yi-journal-v1';
const trigramNames = {乾:'Heaven',坤:'Earth',震:'Thunder',巽:'Wind',坎:'Water',离:'Fire',艮:'Mountain',兑:'Lake'};
let signs, readings, spots, calendar, agents = new Map(), picked = '', result, journal = [];
let ready = false, busy = false, run = 0, shownDay = '', openedEntry = null, catalogId = 0, featured = [];
const getSign = id => signs.find(sign=>sign.id===Number(id));
const aliases = new Map();
const canonicalId = id => aliases.get(String(id)) || String(id);
const byId = id => agents.get(canonicalId(id));
const target = () => byId(picked);
const targetLabel = id => byId(id) ? label(byId(id)) : id ? t('代理人 ','Agent ')+id : t('不指定代理人','No specific Agent');
const toggle = (id, visible) => { $(id).hidden = !visible; };

function glyph(sign, small=false) {
  const lines = hexagramLines(sign).slice().reverse();
  return `<span class="yi-glyph${small?' small':''}" aria-hidden="true">${lines.map((v,i)=>`<i class="${v?'yang':'yin'}" style="--row:${5-i}"></i>`).join('')}</span>`;
}
function heading(sign, main=false) {
  return `<div class="yi-heading">${glyph(sign)}<div>
    <div class="yi-meta">${t('周易 · 第 '+sign.id+' 卦','I Ching · Hexagram '+sign.id)}</div>
    <h2${main?' id="sign-title" tabindex="-1"':''}>${esc(title(sign))}</h2>
    <span class="yi-trigrams">${t('上'+sign.upper+' · 下'+sign.lower,trigramNames[sign.upper]+' over '+trigramNames[sign.lower])}</span></div></div>`;
}
function interpretation(sign) {
  const r=readings[sign.id];
  return `<div class="yi-text"><span class="mini-label">${t('卦辞','Original Chinese text')}</span>
    <p lang="zh-CN" class="yi-classic">${esc(sign.text)}</p>
    <span class="mini-label">${t('白话卦意','In plain words')}</span><p>${esc(t(r.summary,r.summaryEn))}</p>
    <div class="yi-advice"><b>${t('绳匠小笺','Proxy note')}</b> ${esc(t(r.advice,r.adviceEn))}</div></div>`;
}
function compass() {
  // Earlier Heaven order, with Qian at the top. This is decoration, not the daily result.
  const rings = ['乾','巽','坎','艮','坤','震','离','兑'].map((name,i)=>{
    const lines=hexagramLines({lower:name,upper:name}).slice(0,3).reverse();
    return `<g transform="rotate(${45*i} 160 160)">${lines.map((v,n)=>
      `<path d="M141 ${45+n*8} ${v?'h38':'h16m6 0h16'}" stroke-width="5"/>`).join('')}
      <text x="160" y="85" stroke="none" fill="currentColor" text-anchor="middle" font-family="serif" font-size="12">${name}</text></g>`;
  }).join('');
  $('compass').innerHTML=`<svg viewBox="0 0 320 320" fill="none" stroke="currentColor">
    <circle cx="160" cy="160" r="147" opacity=".55"/><circle cx="160" cy="160" r="139" stroke-width="7" stroke-dasharray="1 5.065" opacity=".5"/>
    <circle cx="160" cy="160" r="129" opacity=".5"/><circle cx="160" cy="160" r="67" opacity=".45"/>
    <g class="orbit">${rings}</g><g class="taiji">
    <circle cx="160" cy="160" r="53" fill="var(--o-paper)"/>
    <path d="M160 107a53 53 0 0 1 0 106a26.5 26.5 0 0 0 0-53a26.5 26.5 0 0 1 0-53" fill="currentColor"/>
    <circle cx="160" cy="133.5" r="7" fill="var(--o-paper)"/><circle cx="160" cy="186.5" r="7" fill="currentColor"/>
    </g></svg>`;
}
function collectAgents(directory) {
  for(const agent of directory?.directory?.agents||[]){
    const id=String(agent.id);
    agents.set(id,{...agent,id,icon:agent.icon||agent.cardPortrait||agent.portrait});
  }
  // Preserve old links and saved entries when an announcement gains a release ID.
  for(const a of directory?.agents||[]){
    const id=String(a.id);
    const released=agents.get(String(a.supersededBy))||agents.get(id)||
      [...agents.values()].find(v=>v.name===a.name||(a.fullName&&v.fullName===a.fullName));
    if(released)aliases.set(id,released.id);
    else if(a.status==='announced'){
      agents.set(id,{...a,id,icon:a.cardPortrait||a.icon||a.portrait,nameEn:a.nameEn||a.englishName||a.name});
    }
  }
}
let region, phaseTimer;
function syncFeatured() {
  clearTimeout(phaseTimer);
  featured=[];
  if(!calendar)return;
  const now=Date.now(), regionId=preferredRegion(calendar.regions);
  region=calendar.regions.find(r=>r.id===regionId);
  if(!region)return;
  let next=Infinity;
  const add=(id,start,end)=>{
    id=canonicalId(id);
    if(!byId(id)||!Number.isFinite(start)||!Number.isFinite(end))return;
    if(start>now)next=Math.min(next,start);
    else if(now<end){
      next=Math.min(next,end);
      if(!featured.includes(id))featured.push(id);
    }
  };
  const announced=calendar.upcoming, listed=new Set();
  for(const {phase,span} of timeline(calendar,regionId)){
    for(const banner of phase.banners){
      if(banner.kind!=='agent')continue;
      for(const id of banner.featuredS||[]){
        if(phase.version===announced?.version)listed.add(canonicalId(id));
        add(id,span.startAt,span.endAt+1);
      }
    }
  }
  // Collaboration and rerun channels may overlap the main phase and end separately.
  if(announced?.confirmed){
    const instant=(value,seconds)=>serverInstant(value?.length===16?value+seconds:value,region.timezone);
    for(const phase of announced.phases||[]){
      if(!phase.start||!phase.end)continue;
      for(const {id} of phase.agents||[]){
        if(!listed.has(canonicalId(id)))add(id,instant(phase.start,':00'),instant(phase.end,':59')+1000);
      }
    }
  }
  if(Number.isFinite(next))phaseTimer=setTimeout(checkDate,Math.min(next-now,2147483647));
}
function face(agent) {
  return agent.icon ? `<img alt="" src="${esc(agent.icon)}" width="54" height="54">` :
    `<span class="no-target" aria-hidden="true">${esc(label(agent).slice(0,1))}</span>`;
}
function targetButton(id) {
  const a=byId(id);
  return `<button type="button" class="target-button" aria-pressed="${picked===id}" data-target="${esc(id)}">
    ${face(a)}<span>${esc(label(a))}</span></button>`;
}
const elementTrigrams = new Map([
  ['火属性','离'],['燎源','离'],['流明','离'],['冰属性','坎'],['烈霜','坎'],
  ['电属性','震'],['风属性','巽'],['物理','坤'],['以太','兑'],['玄墨','坎'],['凛刃','乾'],
]);
const trigramImages={乾:'天',坤:'地',震:'雷',巽:'风',坎:'水',离:'火',艮:'山',兑:'泽'};
const trigramLabel=key=>t(key+'为'+trigramImages[key],trigramNames[key]);
const agentTrigrams = {
  '1601': {lower:'乾',zh:'挽昼三人并肩守护罗斯凯利法，取乾卦刚健不息之意。',en:'The three members of Sunbringer stand together to protect their home. Heaven represents their resolve.'},
  '1661': {lower:'离',zh:'知更鸟在聚光灯下歌唱，取离卦照亮舞台之意。',en:'Robin sings in the spotlight. Fire evokes the light that fills her stage.'},
};
function targetBasis(){
  const a=target();
  if(!a)return null;
  const symbol=agentTrigrams[picked];
  if(symbol)return {lower:symbol.lower,source:t(symbol.zh,symbol.en)};
  const lower=elementTrigrams.get(a.element);
  if(lower)return {lower,source:t('本站按'+a.name+'的'+a.element+'取象，对应「'+trigramLabel(lower)+'」。',
    'DUKE pairs '+label(a)+'’s '+(a.elementEn||a.element)+' attribute with '+trigramLabel(lower)+'.')};
  return {lower:'坤',source:t('暂无对应资料，本站暂用坤卦，取大地承载万物之意。','Pending further details, DUKE uses Earth as a symbol of support.')};
}
function readingBasis(sign,birth){
  const basis=targetBasis();
  if(!basis)return '';
  const total=birth?t('日期与生辰之和','Date + birth details'):result.day.split('-').map(Number).join(' + ');
  const origin='('+total+') ÷ 8 '+t('余 ','remainder ')+result.upperRemainder;
  return `<div class="reading-basis">
    <div><b>${t('上卦','Upper')}</b><span>${origin} → ${trigramLabel(sign.upper)}</span></div>
    <div><b>${t('下卦','Lower')}</b><span>${esc(label(target()))} → ${trigramLabel(sign.lower)}</span></div>
    <p>${esc(basis.source)}</p></div>`;
}
function renderTargets() {
  const a=target();
  txt('oracle-region',region?t(region.label,region.labelEn)+' ↗':t('卡池日历 ↗','Calendar ↗'));
  const empty=calendar&&agents.size?t('当前暂无 UP 代理人，可以先起一卦。','No featured Agents right now. You can still cast a reading.'):
    t('暂时无法载入当期名单，可以先起一卦。','Featured Agents are unavailable. You can still cast a reading.');
  $('quick-targets').innerHTML=featured.length?featured.map(targetButton).join(''):`<p class="oracle-field-note">${empty}</p>`;
  const detail=$('target-detail');
  detail.hidden=!a;
  detail.innerHTML=a?`<div class="target-line"><b>${esc(label(a))} · ${t('下卦','Lower')} ${trigramLabel(targetBasis().lower)}</b><a href="agents.html#agent=${encodeURIComponent(picked)}">${t('图鉴','Profile')} ↗</a></div>`:'';
  renderPrompt();
}
function renderPrompt() {
  const birth=$('birth-fields').hidden===false;
  const basis=targetBasis();
  const source=birth?t('日期和生辰','The date and your birth details'):t('当天日期','Today’s date');
  const hint=basis?t(label(target())+'定下卦「'+basis.lower+'」，'+source+'定上卦。',label(target())+' sets the lower trigram ('+trigramNames[basis.lower]+'). '+source+(birth?' set':' sets')+' the upper trigram.'):
    t(source+'决定六爻。',source+(birth?' set':' sets')+' all six lines.');
  txt('mode-hint',hint+t('同一天、相同输入，卦象不变。',' Identical inputs give the same reading today.'));
  if(!busy)txt('draw-button',result?t('查看今日卦','View reading'):t('静心起卦','Cast a hexagram'));
  const a=target();
  $('waiting-copy').innerHTML=`<h2>${a?esc(t('愿与'+a.name+'相逢','A wish for '+label(a))):t('心有所念，静候一卦','A quiet moment for your wish')}</h2>
    <p>${t('周易 · 六十四卦','I Ching · 64 hexagrams')}</p>`;
}
function setTargetUrl(id){
  const url=new URL(location.href);
  if(id)url.searchParams.set('agent',id);else url.searchParams.delete('agent');
  url.searchParams.delete('guide');
  history.replaceState(null,'',url);
}
function pick(id) {
  checkDate();
  if(!featured.includes(id)||picked===id||busy)return;
  picked=id;setTargetUrl(id);
  clearResult();renderTargets();
}
function readBirth(){
  if(document.querySelector('input[name="mode"]:checked').value==='general')return null;
  const number=id=>$(id).value.trim()===''?NaN:Number($(id).value);
  return {calendar:$('birth-calendar').value,year:number('birth-year'),month:number('birth-month'),day:number('birth-day'),hour:$('birth-time-known').checked?number('birth-hour'):null,minute:$('birth-time-known').checked?number('birth-minute'):0,leap:$('birth-calendar').value==='lunar'&&$('birth-leap').checked};
}
function syncForm(){
  const general=document.querySelector('input[name="mode"]:checked').value==='general';
  const known=$('birth-time-known').checked;
  $('birth-fields').hidden=general;
  $('leap-field').hidden=$('birth-calendar').value!=='lunar';
  $('birth-time-fields').hidden=!known;
  $('birth-hour').disabled=$('birth-minute').disabled=!known;
}

function showCities() {
  txt('oracle-city-selection',t('已选 '+selectedCities().length+' 个街区',selectedCities().length+' districts selected'));
  txt('oracle-city-coverage',t(spots.cities.length+' 个街区 · '+spots.spots.length+' 处地标',spots.cities.length+' districts · '+spots.spots.length+' landmarks'));
}
function clearResult() {
  ++run; result=null; busy=false;
  $('oracle-form').inert=false;
  $('draw-button').disabled=!ready;
  $('oracle-paper').classList.remove('is-drawing','just-revealed');
  for(const id of ['oracle-result','oracle-locations','oracle-explanation'])toggle(id,false);
  for(const id of ['oracle-result','location-cards','oracle-reasons'])$(id).replaceChildren();
  toggle('oracle-waiting',true);
  if(ready){status('');renderPrompt();}
}
function eraseBirth() {
  for(const id of ['birth-year','birth-month','birth-day','birth-hour','birth-minute'])$(id).value='';
  $('birth-calendar').value='solar';
  $('birth-leap').checked=$('birth-time-known').checked=false;
  document.querySelector('input[name="mode"][value="general"]').checked=true;
  syncForm(); clearResult();
}
function locationName(spot) {
  const c=local(spot.city),n=local(spot.name);
  return n.includes(c)?n:c+' · '+n;
}
function locationHTML(spot, scores=[]) {
  return `<p class="location-direction">${esc(local(spot.orientation))}</p>
    <ol>${spot.approach.map(s=>'<li>'+esc(local(s))+'</li>').join('')}</ol>
    <details><summary>${t('地点说明与来源','About this place')}</summary>
    <p>${esc(local(spot.rationale))}</p>${scores.map(s=>'<p>'+esc(s)+'</p>').join('')}
    <div class="location-sources">${spot.sourceUrls.map((u,i)=>link(u,t('地标资料 ','Source ')+(i+1))).join(' ')}</div></details>`;
}
function renderLocations() {
  const list=result.spotRecommendations;
  toggle('oracle-locations',list.length>0);
  $('location-cards').innerHTML=list.map(({spot,scoreReasons,scoreReasonsEn},i)=>
    `<article class="location-card"><div class="location-heading"><span class="mini-label">${i?t('备选 ','Option ')+(i+1):t('今日主荐','Today’s pick')} · ${esc(local(spot.city))}</span><h3>${esc(local(spot.name))}</h3></div>
    <div class="location-body">${locationHTML(spot,t(scoreReasons,scoreReasonsEn))}</div></article>`).join('');
}
function renderRules() {
  const chart=result.birthChart;
  let birth='';
  if(chart) {
    const keys=[['year','年柱','Year'],['month','月柱','Month'],['day','日柱','Day'],['hour','时柱','Hour']];
    birth='<div class="pillar-grid">'+keys.map(([key,zh,eng])=>
      `<div class="pillar-cell">${t(zh,eng)}<b lang="zh-CN">${esc(chart.pillars[key]||chart.possiblePillars[key]?.join(' / ')||'—')}</b></div>`).join('')+'</div>'+
      `<p>${esc(chart.solar.text)} · ${esc(chart.lunar.text)} · ${t('日干','Day stem')} ${esc(chart.dayStem)}（${esc(local(chart.element))}）</p>`+
      chart.warnings.map(w=>'<p>'+esc(local(w))+'</p>').join('');
  }
  $('oracle-reasons').innerHTML=birth+'<dl>'+result.rules.map(r=>
    `<dt>${esc(t(r.title,r.titleEn))}</dt><dd>${esc(t(r.text,r.textEn))}</dd>`).join('')+'</dl>';
  toggle('oracle-explanation',true);
}
const sameEntry=(a,b)=>a.day===b.day&&a.id===b.id&&a.targetId===b.targetId;
function entry() {
  return {day:result.day,id:result.sign.id,targetId:result.targetId,spotIds:result.spotRecommendations.map(r=>r.spot.id)};
}
function readJournal() {
  try{
    const raw=JSON.parse(localStorage.getItem(JOURNAL)||'[]');
    if(!Array.isArray(raw))return [];
    const validSpots=new Set(spots.spots.map(x=>x.id));
    return raw.filter(v=>v&&/^\d{4}-\d{2}-\d{2}$/.test(v.day)&&Number.isInteger(v.id)&&getSign(v.id)&&typeof v.targetId==='string'&&v.targetId.length<=64&&(!v.targetId||/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.targetId))&&Array.isArray(v.spotIds))
      .slice(0,30).map(v=>({day:v.day,id:v.id,targetId:canonicalId(v.targetId),spotIds:v.spotIds.filter(id=>validSpots.has(id)).slice(0,3)}));
  }catch{return [];}
}
function refreshSave() {
  if(!$('save-sign')||!result)return;
  const current=entry(), prior=journal.find(v=>sameEntry(v,current));
  txt('save-sign',prior?(prior.spotIds.join()===current.spotIds.join()?t('已收入卦簿','Saved'):t('更新卦簿','Update saved')):t('收入卦簿','Save reading'));
}
function renderJournal() {
  toggle('clear-journal',journal.length>0);
  $('oracle-journal').innerHTML=journal.length?'<div class="journal-grid">'+journal.map((v,i)=>
    `<button type="button" class="journal-entry" data-entry="${i}">${glyph(getSign(v.id),true)}<span><small>${v.day} · ${esc(targetLabel(v.targetId))}</small><b>${esc(title(getSign(v.id)))}</b></span></button>`).join('')+'</div>':
    `<p class="oracle-field-note">${t('还没有收藏。起卦后可以把卦象和地点收在这里。','Save a reading to revisit the hexagram and locations here.')}</p>`;
  refreshSave();
}
function writeJournal(list) {
  try{
    if(list.length)localStorage.setItem(JOURNAL,JSON.stringify(list));else localStorage.removeItem(JOURNAL);
    journal=list;renderJournal();return true;
  }catch{status(t('无法保存到本机，请检查浏览器存储权限。','Browser storage is unavailable.'));return false;}
}
async function exportEntry(v,button) {
  const sign=getSign(v.id),target=byId(v.targetId),s=spots.spots.find(item=>item.id===v.spotIds[0]);
  const spot=s?{city:local(s.city),name:local(s.name),orientation:local(s.orientation)}:null;
  const english=en();
  button.disabled=true;
  try{
    const {saveReadingCard}=await import('./oracle-card.js?v=25e83b994294cfe6');
    await saveReadingCard({sign,lines:hexagramLines(sign),day:v.day,target,reading:readings[sign.id],spot,english});
    button.textContent=t('已生成卦卡','Card ready');
  }catch{button.textContent=t('生成失败，重试','Try again');}
  finally{button.disabled=false;}
}
function showResult(reveal=false) {
  const {sign,day,spotRecommendations:locations}=result;
  const spot=locations[0]?.spot;
  $('oracle-result').innerHTML=`<div class="reading-top"><span>${esc(targetLabel(result.targetId))} · ${t(result.birthChart?'生辰卦':'今日卦',result.birthChart?'Birth reading':'Daily')}</span><time>${day}</time></div>
    ${heading(sign,true)}${readingBasis(sign,result.birthChart)}${interpretation(sign)}
    ${spot?`<button class="first-spot" type="button" id="spot-jump"><span>${t('今日去处','Today’s spot')}</span><b>${esc(locationName(spot))} ↓</b></button>`:''}
    <div class="sign-actions"><button id="save-sign" type="button"></button><button type="button" id="share-sign">${t('保存卦卡 ↓','Download card ↓')}</button></div>
    <div class="sign-source-line">${link(sign.sourceUrl,t('查看《周易》原文','I Ching source'))}</div>`;
  toggle('oracle-waiting',false);toggle('oracle-result',true);
  refreshSave();renderLocations();renderRules();renderPrompt();
  if(reveal)$('oracle-paper').classList.add('just-revealed');
}
function focusReading(){
  $('sign-title')?.focus({preventScroll:true});
  $('oracle-paper').scrollIntoView({block:innerWidth<=700?'start':'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function compute() {
  return buildOracle({birth:readBirth(),targetId:picked,targetLower:targetBasis()?.lower,signs,spots:spots.spots,selectedCities:selectedCities()});
}
async function draw(event){
  event.preventDefault();
  if(!ready){location.reload();return;}
  if(busy)return;
  checkDate();
  if(result){focusReading();return;}
  const birth=readBirth();
  if(birth){const validation=validateBirth(birth);if(!validation.valid){status(local(validation.errors[0]));return;}}
  let next;
  try{next=compute();}catch{status(t('起卦失败，请检查日期与历法。','Check the date and calendar.'));return;}
  const token=++run;busy=true;$('oracle-form').inert=true;$('draw-button').disabled=true;
  $('oracle-paper').classList.add('is-drawing');
  status(t('六爻渐成…','Forming six lines…'));
  await new Promise(resolve=>setTimeout(resolve,matchMedia('(prefers-reduced-motion: reduce)').matches?0:720));
  if(token!==run)return;
  busy=false;$('oracle-form').inert=false;$('draw-button').disabled=false;
  $('oracle-paper').classList.remove('is-drawing');
  result=next;showResult(true);status('');focusReading();
}
function changeCities(){
  showCities();
  if(result){checkDate();if(!result)return;result=compute();showResult();status(t('地点已更新，卦象不变。','Locations updated. The hexagram stays the same.'));}
}
function renderCatalog() {
  const q=$('catalog-search').value.trim().toLowerCase().replace(/\s/g,'');
  const found=signs.filter(s=>String(s.id)===q||[s.name,s.title,s.nameEn,s.text,'第'+s.id+'卦'].some(a=>a.toLowerCase().replace(/\s/g,'').includes(q)));
  $('catalog-list').innerHTML=found.map(s=>`<button type="button" data-sign="${s.id}">${glyph(s,true)}<small>${String(s.id).padStart(2,'0')}</small><span>${esc(title(s))}</span></button>`).join('')||
    `<p>${t('未找到匹配的卦。','No matching hexagrams.')}</p>`;
  for(const id of ['catalog-search','catalog-list'])toggle(id,!catalogId);
  toggle('catalog-detail',!!catalogId);
  if(!catalogId)return;
  const sign=getSign(catalogId),v=openedEntry;
  const destinations=v?.spotIds.map(id=>spots.spots.find(s=>s.id===id)).filter(Boolean)||[];
  $('catalog-detail').innerHTML=`<button type="button" class="text-button" id="catalog-back">← ${t('全部六十四卦','All hexagrams')}</button>
   ${v?`<div class="reading-top">${v.day} · ${esc(targetLabel(v.targetId))}</div>`:''}
   ${heading(sign)}${interpretation(sign)}${link(sign.sourceUrl,t('查看《周易》原文','I Ching source'))}
   ${destinations.map(s=>`<details class="saved-route"><summary>${esc(locationName(s))}</summary>${locationHTML(s)}</details>`).join('')}
   ${v?`<div class="sign-actions"><button id="entry-export" type="button">${t('保存卦卡 ↓','Download card ↓')}</button><button id="entry-remove" type="button">${t('删除这一卦','Delete reading')}</button></div>`:''}`;
}
function checkDate(){
  if(!ready)return;
  const day=dailyKey(),initial=!shownDay;
  if(!initial&&day!==shownDay){
    clearResult();status(t('已跨日，可以重新起卦。','A new reading is available today.'));
  }
  shownDay=day;
  txt('oracle-day',day+t(' · 当地日期',' · Local date'));
  const before=JSON.stringify([region?.id,...featured]);
  syncFeatured();
  if(initial||before!==JSON.stringify([region?.id,...featured])){
    if(!featured.includes(picked)){
      const previous=picked;
      picked=featured[0]||'';
      if(previous!==picked&&!initial)clearResult();
      if(!initial)setTargetUrl('');
    }
    renderTargets();
  }
}
function updateLanguage() {
  if(!ready)return;
  checkDate();showCities();renderTargets();renderJournal();
  if(result)showResult();
  txt('catalog-title',t('周易六十四卦','64 hexagrams'));
  const f=$('catalog-search'), hint=t('查找卦序、卦名或卦辞','Number, name or Chinese text');
  f.placeholder=hint;f.setAttribute('aria-label',hint);
  for(const b of document.querySelectorAll('[data-close]'))b.textContent=t('关闭 ×','Close ×');
  if($('catalog-dialog').open)renderCatalog();
}
async function init() {
  const get=async src=>{const r=await fetch(src,{cache:'no-cache',credentials:'omit'});if(!r.ok)throw Error('Missing '+src);return r.json();};
  try{
    const [book,notes,places,directory,events]=await Promise.all([
      get('oracle-signs.json?v=b35054400a7dc1fa'),get('assets/oracle/readings.json?v=110113d9da6fea92'),
      get('oracle-spots.json?v=20261202-upper-sanctum'),get('agent-previews.json?v=20261209-archive-refresh-1').catch(()=>null),
      get('banner-calendar.json?v=20261209-archive-refresh-1').catch(()=>null)
    ]);
    validateHexagrams(book.signs);
    if(book.signs.some(s=>notes[s.id]?.name!==s.name||!s.text||!notes[s.id].summaryEn)||!places.spots.length)throw Error('Invalid oracle data');
    signs=book.signs;readings=notes;spots=places;calendar=events;
    collectAgents(directory);
    const params=new URL(location.href).searchParams,id=params.get('agent');
    const requested=id?canonicalId(id):'';
    picked=requested;
    $('oracle-cities').innerHTML=spots.cities.map(c=>`<label><input type="checkbox" value="${esc(c.id)}" checked>${esc(c.name)}</label>`).join('');
    compass();journal=readJournal();ready=true;
    for(const id of ['oracle-cities-all','oracle-cities-none','catalog-open','draw-button'])$(id).disabled=false;
    updateLanguage();
    const valid=requested&&requested===picked;
    if((id&&!valid)||params.has('guide'))setTargetUrl(valid?picked:'');
  }catch(error){
    console.warn('Oracle initialization failed',error);
    ready=false;txt('draw-button',t('重新载入卦谱','Reload hexagrams'));$('draw-button').disabled=false;
    status(t('卦谱暂时无法载入，请重试。','Could not load the hexagrams. Please retry.'));
  }
}
$('birth-hour').innerHTML='<option value="">选择小时</option>'+Array.from({length:24},(_,i)=>`<option value="${i}">${String(i).padStart(2,'0')} 时</option>`).join('');
$('oracle-form').addEventListener('submit',draw);
$('oracle-form').addEventListener('input',event=>{
  if(event.target.closest('#oracle-cities')){changeCities();return;}
  syncForm();clearResult();
});
for(const value of ['all','none'])$('oracle-cities-'+value).onclick=()=>{
  for(const input of document.querySelectorAll('#oracle-cities input'))input.checked=value==='all';
  changeCities();
};
for(const button of document.querySelectorAll('[data-close]'))button.onclick=()=>button.closest('dialog').close();
$('quick-targets').onclick=event=>{
  const b=event.target.closest('[data-target]');if(b)pick(b.dataset.target);
};
$('quick-targets').addEventListener('error',event=>{
  if(event.target.tagName!=='IMG')return;
  const a=byId(event.target.closest('[data-target]').dataset.target);
  if(a){a.icon='';event.target.outerHTML=face(a);}
},true);
$('catalog-open').onclick=()=>{
  catalogId=0;openedEntry=null;$('catalog-search').value='';renderCatalog();$('catalog-dialog').showModal();$('catalog-dialog').scrollTop=0;
};
$('catalog-search').oninput=renderCatalog;
$('catalog-list').onclick=e=>{
  const b=e.target.closest('[data-sign]');if(!b)return;
  catalogId=Number(b.dataset.sign);renderCatalog();$('catalog-dialog').scrollTop=0;$('catalog-back').focus();
};
$('catalog-detail').onclick=e=>{
  if(e.target.id==='catalog-back'){catalogId=0;openedEntry=null;renderCatalog();$('catalog-search').focus();}
  if(e.target.id==='entry-export')exportEntry(openedEntry,e.target);
  if(e.target.id==='entry-remove'&&confirm(t('从本机卦簿删除这条记录？','Delete this reading from this browser?'))&&writeJournal(journal.filter(v=>!sameEntry(v,openedEntry))))$('catalog-dialog').close();
};
$('oracle-journal').onclick=e=>{
  const b=e.target.closest('[data-entry]');if(!b)return;
  openedEntry=journal[Number(b.dataset.entry)];catalogId=openedEntry.id;
  $('catalog-search').value='';renderCatalog();$('catalog-dialog').showModal();$('catalog-dialog').scrollTop=0;
};
$('clear-journal').onclick=()=>{
  if(confirm(t('清空本机卦簿？清空后无法恢复。','Clear saved readings on this device? This cannot be undone.')))writeJournal([]);
};
$('oracle-result').onclick=e=>{
  if(!result)return;
  const b=e.target.closest('button');
  if(b?.id==='save-sign'){
    const v=entry();if(writeJournal([v,...journal.filter(item=>!sameEntry(item,v))].slice(0,30)))status(t('卦象与地点已保存在本机，未记录生辰。','Saved on this device without birth details.'));
  }
  if(b?.id==='share-sign')exportEntry(entry(),b);
  if(b?.id==='spot-jump')$('oracle-locations').scrollIntoView({block:'start'});
};
window.addEventListener('dukelanguagechange',updateLanguage);
window.addEventListener('storage',e=>{
  if(!ready)return;
  if(!e.key||e.key===JOURNAL){journal=readJournal();renderJournal();}
  if(!e.key||e.key===REGION_STORAGE)checkDate();
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkDate();});
setInterval(()=>{if(!document.hidden)checkDate();},60000);
window.addEventListener('pagehide',eraseBirth);
window.addEventListener('pageshow',e=>{if(e.persisted){eraseBirth();checkDate();}});
eraseBirth();init();
