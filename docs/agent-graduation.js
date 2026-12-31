const node = (tag, cls = '', text = '') => {
  const n = document.createElement(tag); n.className = cls; n.textContent = text; return n;
};
const contexts = {initial:'初始 / 场外', 'in-combat':'战斗中', 'signature-conditioned':'专武方案', 'initial-reference-unqualified':'培养参考 · 口径未详述', 'unspecified-combat-bonus':'战斗增益口径待明确'};
const fmt = n => Number(n).toLocaleString('zh-CN', {maximumFractionDigits:2});
export function formatTarget(stat) {
  const unit = stat.unit || '';
  if(stat.bound === 'maximum')return `≤ ${fmt(stat.max ?? stat.min)}${unit}`;
  return `${fmt(stat.min)}${stat.max != null && stat.max !== stat.min ? `–${fmt(stat.max)}` : ''}${stat.upperOpen ? '+' : ''}${unit}`;
}
// Translate the in-combat goal back to the equipment screen. All initial
// stats (including CRIT DMG conversion and W-Engine advanced stats) are already there.
function resolveCombatCrit(row, rule, equipment, engine, refinement, loadout) {
  const {core, discs, initialDefense} = loadout;
  const coreBonus = rule.coreBonus ? rule.coreBonus[core] : 0;
  if (!Number.isFinite(coreBonus)) return;
  const setId = discs ? Object.keys(rule.setBonuses || {}).find(id =>
    discs.filter(d => !d.absent && !d.unsupported && String(d.setId) === id).length >= 4
  ) : rule.defaultSet;
  const defense = discs ? initialDefense : (initialDefense ?? rule.defaultDefense);
  const setBonus = rule.setBonuses?.[setId]?.find(([threshold]) => !threshold || defense >= threshold)?.[1] || 0;
  const rank = refinement || loadout.refinement;
  const weaponBonus = rule.engineBonuses[engine?.id]?.[rank - 1] || 0;
  const target = Number((row.min - coreBonus - setBonus - weaponBonus).toFixed(2));
  const zh = [], en = [];
  if (coreBonus) {
    zh.push(`${rule.coreLabel?.[0] || '极昼'} +${coreBonus}%`);
    en.push(`${rule.coreLabel?.[1] || 'Eternal Day'} +${coreBonus}%`);
  }
  if (setBonus) {
    const set = equipment.discs[setId];
    zh.push(`${set.name}四件 +${setBonus}%`);
    en.push(`4pc ${set.nameEn} +${setBonus}%`);
  }
  if (weaponBonus) {
    const triggered = String(engine.id) === '13022';
    zh.push(`${engine.name}${triggered ? '（强化特殊技后 40 秒）' : ''} +${weaponBonus}%`);
    en.push(`${engine.nameEn}${triggered ? ' (40s after EX Special)' : ''} +${weaponBonus}%`);
  }
  if (!rule.coreBonus) {
    const bonusZh=weaponBonus ? `已扣除${engine.name}的 ${weaponBonus}% 常驻暴击。` : '未计入临时暴击增益。';
    const bonusEn=weaponBonus ? `Includes ${weaponBonus}% passive CRIT Rate from ${engine.nameEn}.` : 'Temporary CRIT buffs are excluded.';
    Object.assign(row, {panelContext:'initial', evaluatedCore:core, min:target,
      note:`实战目标 ${row.min}%。${bonusZh}`,
      noteEn:`Aim for ${row.min}% in combat. ${bonusEn}`,
      configurationNote:engine?'攻略专武参考为 79.4%。一阶禁罪囚笼提供 20% 暴击率，满百需要 80% 场外暴击率。音擎高级属性已计入面板。':'不装备音擎时，未计入音擎属性与被动暴击。',
      configurationNoteEn:engine?'The guide suggests 79.4% with the signature. Its R1 passive adds 20%, so 80% on the stat screen reaches 100%. The advanced stat is already included.':'No W-Engine stats or passive CRIT bonuses are included.'});
    return;
  }
  Object.assign(row, {
    panelContext:'initial', evaluatedCore:core, min:target,
    note:`实战目标 ${row.min}%。按${zh.join('、')}换算。${rule.condition || ''}`,
    noteEn:`Aim for ${row.min}% CRIT Rate in combat with ${en.join(', ')}.${rule.conditionEn ? ' '+rule.conditionEn : ''}`,
    configurationNote:rule.guideNote || '面板已含初始暴伤转暴击。队友增益和其他临时套装效果另计。',
    configurationNoteEn:rule.guideNoteEn || 'Initial CRIT DMG conversion is already included. Squad buffs and other temporary set effects are excluded.'
  });
}
function applyEquipmentTargets(rows, profile, equipment, engine, refinement, loadout) {
  const core = loadout.core, roles = loadout.recipientRoles || [];
  const crit = rows.find(row => row.key === 'critRate');
  if (crit && profile.combatCritTarget) resolveCombatCrit(crit, profile.combatCritTarget, equipment, engine, refinement, loadout);
  const share = profile.coreCritShare;
  if (crit && share?.effectiveCritCaps[core]) {
    const [ordinary, sharp] = share.effectiveCritCaps[core];
    const sharpTeam = roles.length === 2 && roles.every(role => role === '锋御');
    const cap = sharpTeam ? sharp : Math.max(ordinary, sharp);
    const bonus = refinement ? share.signatureCrit[refinement - 1] : 0;
    const target = Number((cap - bonus).toFixed(2));
    const note = `浸染或净化后，对应属性及风属性伤害享受分享，持续 50 秒。${ordinary !== sharp ? `普通队友在 ${ordinary}%、锋御队友在 ${sharp}% 生效暴击率时封顶。` : ''}`;
    Object.assign(crit, {min: target, max: null, upperOpen: false, bound: 'mechanic-threshold',
      panelContext: 'initial', contextExplicit: true, evaluatedCore: core, note,
      noteEn: `The share applies to matching and Wind damage for 50s after Contamination or Cleanse. Effective CRIT caps: ${ordinary}% for other agents, ${sharp}% for Armorers.`,
      configurationNote: `分享封顶所需生效暴击率 ${cap}% − 专武暴击 ${bonus}% = 面板 ${target}%。`,
      configurationNoteEn: `Effective CRIT cap ${cap}% − signature CRIT ${bonus}% = ${target}% on the equipment screen.`});
  }
  const combat = profile.combatCritLoadout;
  if (crit && combat && refinement) {
    const pieces = loadout.discs?.filter(d => !d.absent && !d.unsupported && String(d.setId) === combat.fourPiece).length;
    if (pieces === undefined || pieces >= 4) {
      const bonus = combat.signatureCrit[refinement - 1] + combat.setBonus;
      const equivalent = `${crit.min - bonus}–${crit.max - bonus}%`;
      crit.configurationNote = `${combat.setName}四件叠满 ${combat.stacks} 层时，搭配当前专武对应面板 ${equivalent}；实战目标仍按战斗中的暴击率核对。`;
      crit.configurationNoteEn = `With ${combat.stacks} stacks of 4-piece ${combat.setNameEn} and the selected signature, the equipment equivalent is ${equivalent}. The reference applies in combat.`;
    }
  }
  const coreReference = profile.coreCritReference;
  if (crit && coreReference && Number.isFinite(coreReference.bonus[core])) {
    const bonus = coreReference.bonus[core];
    Object.assign(crit, {min: crit.min - bonus, max: crit.max - bonus, panelContext: 'initial',
      contextExplicit: true, evaluatedCore: core, note: coreReference.condition, noteEn: coreReference.conditionEn,
      configurationNote: `战斗参考扣除当前核心的 ${bonus}% 暴击，不含队友与其他暴击增益。`,
      configurationNoteEn: `Combat reference less the current Core's ${bonus}% CRIT Rate. Other CRIT buffs are excluded.`});
  }
  for (const variant of profile.sourceVariants || []) {
    const property = variant.appliesWhen?.enginePropertyId;
    if (!property || engine?.stats?.[1]?.propertyId !== property) continue;
    const row = rows.find(s => s.key === variant.key);
    if (row) Object.assign(row, {min: variant.min, max: variant.max, configurationNote: variant.condition,
      configurationNoteEn: 'The equipped W-Engine has an Anomaly Proficiency advanced stat.'});
  }
}
// Keep the guide value readable even when it cannot be used to grade or optimize this build.
function checkRequirements(row, equipment, loadout, refinement) {
  const setIds = row.requiredFourPieceSetIds || (row.requiredFourPieceSetId ? [String(row.requiredFourPieceSetId)] : []);
  const missing = [], required = [];
  if (row.requiresSignature) {
    const signature = ['专武','signature W-Engine'];
    required.push(signature);
    if (!refinement) missing.push(signature);
  }
  if (setIds.length) {
    const sets = setIds.map(id=>equipment.discs?.[id]);
    const set = [sets.map((s,i)=>s?.name||setIds[i]).join('或')+'四件', '4pc '+sets.map((s,i)=>s?.nameEn||setIds[i]).join(' or ')];
    required.push(set);
    if (loadout.discs && !setIds.some(id=>loadout.discs.filter(d=>!d.absent&&!d.unsupported&&String(d.setId)===id).length>=4)) missing.push(set);
  }
  if (row.requiredCore!=null && !(loadout.core>=row.requiredCore)) missing.push(['核心强化','Core upgrade']);
  if (!required.length&&!missing.length) return;
  const parts=missing.length&&(loadout.discs||!required.length)?missing:required;
  row.requirement=['需'+parts.map(p=>p[0]).join('和'),'Requires '+parts.map(p=>p[1]).join(' and ')];
  row.applicable=!missing.length;
}
export function resolveGraduation(agent, profile, equipment, cinema = 0, refinement = 1, loadout = {core:6}) {
  profile ??= {};
  if(!Number.isInteger(cinema) || cinema < 0 || cinema > 6 || !Number.isInteger(refinement) || refinement < 0 || refinement > 5)throw new RangeError('配置超出 00～65');
  const engineId = String(equipment.agents?.[agent.id]?.signatureEngineId || agent.signatureEngineId || '');
  const equippedId = Object.hasOwn(loadout,'weaponId') ? loadout.weaponId : refinement ? engineId : '';
  const engine = equipment.engines?.[equippedId] ?? null;
  const thresholds = (profile.mechanics?.thresholds || []).filter(t => cinema >= (t.cinemaMin || 0) && cinema <= (t.cinemaMax ?? 6));
  const rows = (profile.stats || []).map(stat => ({...stat, applicable:!stat.requiresSignature || refinement > 0,
    configurationNote:stat.requiresSignature && !refinement ? '此行采用专武方案；当前未装备专武，不能直接套用。' : stat.assumedSignatureRank && refinement!==stat.assumedSignatureRank ? `原参考假定 ${stat.assumedSignatureRank} 阶专武；所选叠影效果见下方。` : stat.requiresSignature && refinement > 1 ? '来源专武方案参考；高叠影增益见下方，请勿重复加算。' : ''}));
  const adjustment=profile.weaponAdjustment, range=adjustment?.ranges?.find(r=>r.refinement===refinement);
  if (range) {
    const row = rows.find(r => r.key === adjustment.statKey);
    if (row) {
      Object.assign(row, {min:range.min, max:range.max, configurationNote:adjustment.conditions.join('；'),
        configurationNoteEn:adjustment.conditionsEn});
      if (refinement > 1) {
        const delta = Number((adjustment.ranges[0].min - range.min).toFixed(2));
        row.note = `较一阶多 ${delta} 个百分点专武暴击，所需面板相应降低。`;
        row.noteEn = `${delta} pp more CRIT from the W-Engine than at R1 lowers the equipment target by that amount.`;
        row.assumedSignatureRank = refinement;
      }
    }
  }
  applyEquipmentTargets(rows, profile, equipment, engine, refinement, loadout);
  for(const row of rows)checkRequirements(row,equipment,loadout,refinement);
  // Skill-derived breakpoints take precedence over an author range that assumes another cinema.
  if(agent.id === '1311') {
    const t = thresholds.find(t => t.key.startsWith('attack-share-cap'));
    if(t){const row=rows.find(r=>r.key==='atk');if(row)Object.assign(row,{min:Math.ceil(t.value),max:null,upperOpen:false,bound:'mechanic-threshold',panelContext:'initial',note:t.condition,configurationNote:'按当前影画的核心 F 满增益门槛换算。'});}
  }
  if(agent.id === '1151') {
    const t = thresholds.find(t => t.key.startsWith('cheer-attack-cap'));
    if(t)rows.unshift({key:'atk',label:'初始攻击力',min:t.roundedUpInteger,max:null,unit:'',bound:'mechanic-threshold',panelContext:'initial',applicable:true,coreIndependent:true,note:`特殊技练至 12 级，影画加成后为 ${t.effectiveSkillLevel} 级；达到加油攻击增益上限。`});
  }
  return {code:`${cinema}${refinement}`,cinema,refinement,rows,thresholds,
    unlocked:(agent.cinema || []).filter((entry,i)=>(entry.index || i+1)<=cinema),
    engine,engineEffect:refinement ? engine?.refinements?.find((entry,i)=>Number(entry.level || i+1)===refinement)?.description || '' : '',
    skillLevel:12+(cinema>=3?2:0)+(cinema>=5?2:0),
    statEffects:(profile.mechanics?.statEffects || []).filter(e=>e.cinemaMin<=cinema)};
}
function sourceLink(url, label) {
  const a=node('a','',label);
  if(/^https:\/\//.test(url || '')){a.href=url;a.target='_blank';a.rel='noreferrer';}
  return a;
}
function ui(tag, cls, zh, en) {
  const element=node(tag,cls,zh);element.dataset.i18nEn=en;return element;
}
function disclosure(cls, zh, en) {
  const element=node('details',cls);element.append(ui('summary','',zh,en));return element;
}
function graduationLink(url, urlEn, zh, en) {
  const link=sourceLink(url,zh);link.dataset.i18nEn=en;
  if(link.href){link.dataset.sourceZh=url;if(urlEn)link.dataset.sourceEn=urlEn;
    if(window.DUKE_I18N?.language==='en'&&urlEn)link.href=urlEn;}
  return link;
}
export function renderGraduation(agent, profile, equipment, options=null) {
  const root=node('section','graduation-panel');
  root.append(ui('h3','','毕业面板','Build targets'));
  if(!Array.isArray(profile?.stats)){root.append(ui('p','agent-source-note','培养参考暂未读取成功，请刷新重试。','Build references could not be loaded. Please refresh.'));return root;}
  root.append(ui('p','graduation-baseline','角色 60 级 · 机制按核心 F · 未激活潜能觉醒','Agent Lv. 60 · Core Skill F for mechanics · Potential awakening inactive'));
  const controls=node('div','graduation-controls'),selectors=[];
  for(const [zh,en,max,id] of [['影画等级','Mindscape level',6,'graduation-cinema'],['专属音擎','Signature W-Engine',5,'graduation-refinement']]){
    const label=node('label'),select=node('select');label.append(ui('span','',zh,en));select.id=id;
    select.setAttribute('aria-label',zh);select.dataset.i18nAriaLabelEn=en;
    for(let i=0;i<=max;i++){
      const cinema=id==='graduation-cinema';
      const option=ui('option','',cinema?`${i} 影画`:i?`${i} 阶专武`:'不装备音擎',cinema?`M${i}`:i?`Signature R${i}`:'No W-Engine');
      option.value=i;select.append(option);
    }
    select.value=String(id==='graduation-cinema'?(options?.state.cinema??0):(options?.state.rank??1));
    label.append(select);controls.append(label);selectors.push(select);
  }
  root.append(controls);
  const body=node('div','graduation-body');root.append(body);
  const render=()=>{
    const config=resolveGraduation(agent,profile,equipment,Number(selectors[0].value),Number(selectors[1].value));
    root.dataset.configuration=config.code;body.replaceChildren();
    if(options)Object.assign(options.state,{cinema:config.cinema,rank:config.refinement});
    const mainRows=config.rows.filter(s=>s.purpose!=='survival-reference'&&!s.optional&&!s.choiceGroup);
    const optionalRows=config.rows.filter(s=>s.purpose!=='survival-reference'&&(s.optional||s.choiceGroup));
    const survival=config.rows.filter(s=>s.purpose==='survival-reference');
    const renderRows=rows=>{
      const grid=node('div','graduation-grid');
      for(const stat of rows){
        const mechanism=stat.bound==='mechanic-threshold';
        const card=node('article',`graduation-stat${stat.applicable?'':' is-conditional'}${formatTarget(stat).length>11?' is-wide-target':''}`);card.dataset.stat=stat.key;card.dataset.applicable=String(stat.applicable);
        card.append(node('div','graduation-stat-label',stat.label),ui('span','graduation-kind',mechanism?'技能门槛':'作者参考',mechanism?'Skill breakpoint':'Guide reference'));
        card.append(node('strong','graduation-target',formatTarget(stat)));
        card.append(node('span','graduation-context',contexts[stat.panelContext]||'机制参考'));
        if(stat.requirement)card.append(ui('p','graduation-condition',...stat.requirement));
        if(stat.optional||stat.choiceGroup)card.append(ui('p','graduation-condition','可选目标','Optional target'));
        else if(stat.assumedSignatureRank&&stat.assumedSignatureRank!==config.refinement)card.append(ui('p','graduation-condition',`原参考按 ${stat.assumedSignatureRank} 阶专武`,`Reference assumes signature R${stat.assumedSignatureRank}`));
        const matchingThreshold=config.thresholds.find(t=>(t.stat===stat.label||t.stat===`初始${stat.label}`)&&Number(t.roundedUpInteger??t.value)===stat.min&&t.condition);
        if(matchingThreshold&&!stat.showInOverview)card.append(node('p','graduation-condition',matchingThreshold.condition));
        if((stat.noteImportant||mechanism)&&stat.note&&stat.note!==matchingThreshold?.condition)card.append(stat.noteEn?ui('p','graduation-condition',stat.note,stat.noteEn):node('p','graduation-condition',stat.note));
        const more=disclosure('graduation-stat-details','条件与依据','Conditions & evidence');
        if(stat.configurationNote)more.append(stat.configurationNoteEn?ui('p','graduation-stat-note',stat.configurationNote,stat.configurationNoteEn):node('p','graduation-stat-note',stat.configurationNote));
        if(stat.note&&!stat.noteImportant&&!mechanism)more.append(stat.noteEn?ui('p','graduation-stat-note',stat.note,stat.noteEn):node('p','graduation-stat-note',stat.note));
        if(stat.sourceValue)more.append(ui('p','graduation-original',`原文：${stat.sourceValue}`,`Source: ${stat.sourceValue}`));
        if(stat.contextExplicit===false)more.append(ui('p','','原攻略未逐项注明场内外口径；按原配装条件使用。','The guide does not specify each stat’s context. Use it with the original build assumptions.'));
        if(stat.choiceGroup)more.append(ui('p','',stat.choiceGroup==='anomaly'?'可选异常路线':'可选双暴路线',stat.choiceGroup==='anomaly'?'Optional Anomaly route':'Optional CRIT route'));
        if(more.childElementCount>1)card.append(more);
        grid.append(card);
      }
      return grid;
    };
    const planner=node('a','graduation-planner');planner.href='disc-planner.html?'+new URLSearchParams({agent:agent.id,cinema:config.cinema,rank:config.refinement});
    planner.append(ui('strong','','在驱动盘规划中对比 ↗','Compare in the Drive Disc planner ↗'),ui('span','','已有配装会保留，按规划页的当前装备比较。','Existing builds are kept. Targets follow your gear in the planner.'));
    if(options)body.append(options.render(config,planner));
    body.append(planner);
    const reference=options?disclosure('graduation-extra','攻略区间与条件换算','Guide ranges and conditional targets'):body;
    if(mainRows.length){
      const heading=node('div','graduation-heading');heading.append(ui('h4','','主要目标','Primary targets'));
      reference.append(heading,ui('p','graduation-reading','参考范围不等于达标判定；先核对每项适用条件。','Reference ranges are not pass/fail ratings. Check the conditions for each stat.'),renderRows(mainRows));
    }else if(!options&&profile.status==='mechanics-only'){
      const notice=node('div','graduation-empty');notice.append(ui('strong','','暂缺作者培养区间','Guide ranges not yet available'),ui('p','','以下仅展示已知技能机制。','Only known skill mechanics are shown below.'));body.append(notice);
    }
    if(options&&mainRows.length)body.append(reference);
    if(optionalRows.length){
      if(!mainRows.length)body.append(ui('h4','','可选培养目标','Optional build targets'),renderRows(optionalRows));
      else {const box=disclosure('graduation-extra','可选输出方向','Optional damage routes');box.append(renderRows(optionalRows));body.append(box);}
    }
    if(survival.length){const box=disclosure('graduation-extra','生存属性参考','Survival references');box.append(ui('p','graduation-reading','无需为凑齐这些数值牺牲核心词条。','Do not sacrifice core stats just to reach these values.'),renderRows(survival));body.append(box);}
    if(config.thresholds.length){
      const box=node('section','graduation-thresholds');box.append(ui('h4','','技能机制','Skill mechanics'),ui('p','graduation-reading','特定效果的触发或封顶条件，不是整名角色的属性上限。','Triggers or caps for specific effects, not overall Agent stat caps.'));
      for(const threshold of config.thresholds){
        const item=node('details','graduation-threshold'),summary=node('summary');summary.append(node('span','',threshold.stat),' · ',threshold.title?node('span','',threshold.title):ui('span','','机制条件','Mechanic condition'));
        if(threshold.value!=null)summary.append(` · ${fmt(threshold.roundedUpInteger??threshold.value)}${threshold.unit||''}`);item.append(summary);
        if(threshold.condition)item.append(node('p','',threshold.condition));
        if(threshold.formula)item.append(node('p','graduation-formula',threshold.formula));
        if(threshold.note)item.append(node('p','',threshold.note));
        if(profile.status==='mechanics-only')item.open=true;
        box.append(item);
      }
      body.append(box);
    }
    const assumptions=disclosure('graduation-extra graduation-assumptions','攻略条件与其他参考','Guide assumptions & alternatives');
    if(profile.notes?.length){const list=node('ul','graduation-notes');for(const text of profile.notes)list.append(node('li','',text));assumptions.append(list);}
    if(profile.baselineConfiguration?.note)assumptions.append(node('p','graduation-reading',profile.baselineConfiguration.note));
    if(profile.sourceVariants?.length){for(const variant of profile.sourceVariants){
      const prefix=variant.specialLevel?`特殊技 ${variant.specialLevel} 级`:variant.sourceCoreLevel?`核心等级 ${variant.sourceCoreLevel}`:variant.condition||'场外换算';
      assumptions.append(node('p','',`${prefix}：${variant.key==='atk'?'攻击力':variant.key==='critRate'?'暴击率':'异常精通'} ${formatTarget(variant)}${variant.derivation?`；${variant.derivation}`:''}`));
    }}
    if(assumptions.childElementCount>1)body.append(assumptions);
    const benefits=disclosure('graduation-extra graduation-benefits','当前配置的影画与音擎效果','Mindscape & W-Engine effects');
    benefits.append(ui('p','graduation-reading',`技能练至 12 级，影画加成后为 ${config.skillLevel} 级；核心强化独立计算。`,`Skills trained to Lv. 12 become Lv. ${config.skillLevel} with Mindscapes; Core Skill enhancement is separate.`));
    for(const entry of config.unlocked){const box=disclosure('graduation-effect',`影画 ${entry.index} · ${entry.name}`,`M${entry.index} · ${entry.nameEn||window.DUKE_I18N?.english(entry.name)||entry.name}`);const text=node('p','agent-prose',entry.description);if(entry.descriptionEn)text.dataset.i18nEn=entry.descriptionEn;box.append(text);benefits.append(box);}
    if(!config.unlocked.length)benefits.append(ui('p','graduation-reading','0 影画：基础技能机制。','M0: base skill mechanics.'));
    const weapon=node('div','graduation-weapon');weapon.append(ui('h4','',config.refinement?`${config.engine?.name||'专属音擎'} · ${config.refinement} 阶`:'不装备音擎',config.refinement?`${config.engine?.nameEn||window.DUKE_I18N?.english(config.engine?.name||'专属音擎')||'Signature W-Engine'} · R${config.refinement}`:'No W-Engine'));
    if(config.refinement)weapon.append(node('p','agent-prose',config.engineEffect||'此阶音擎效果暂未读取成功。'));
    else weapon.append(ui('p','agent-prose','三档配装均不计音擎的基础属性、高级属性和被动效果。','All three tiers exclude W-Engine base stats, advanced stats and passive effects.'));
    benefits.append(weapon,ui('p','graduation-reading','请勿重复计入目标已包含的战斗增益。','Do not add combat bonuses already included in a target.'));body.append(benefits);
    const sources=disclosure('graduation-extra graduation-sources','来源、版本与日期','Sources, versions & dates');
    if(profile.source?.kind==='original-theorycraft-guide'){
      sources.append(ui('p','',`作者培养参考 · ${profile.source?.title||'逐角色攻略'}`,`Guide-author targets · ${profile.source?.titleEn||profile.source?.title||'Character guide'}`));
      sources.append(ui('p','',`攻略更新时间：${profile.source?.updatedAt||'未注明'} · 资料读取：${profile.source?.retrievedAt||'未注明'}`,`Guide updated: ${profile.source?.updatedAt||'unspecified'} · Retrieved: ${profile.source?.retrievedAt||'unspecified'}`));
      if(profile.source?.url)sources.append(graduationLink(profile.source.url,profile.source.urlEn,'查看作者攻略 ↗','View author guide ↗'));
    }
    const source=profile.mechanicsSource;
    if(source||profile.mechanics?.sourceUrl){
      sources.append(ui('p','',`技能机制 · ${source?.provider||'游戏技能'} ${source?.version||profile.gameVersion} 正式服${source?.revision?` · D/R ${source.revision}`:''}`,`Skill mechanics · ${source?.provider||'Game skills'} ${source?.version||profile.gameVersion} release${source?.revision?` · D/R ${source.revision}`:''}`));
      if(source?.checkedAt)sources.append(ui('p','',`机制核对：${source.checkedAt}`,`Mechanics checked: ${source.checkedAt}`));
      sources.append(graduationLink(source?.url||profile.mechanics.sourceUrl,source?.urlEn,'查看技能数据 ↗','View skill data ↗'));
    }
    body.append(sources);
  };
  selectors.forEach(select=>select.addEventListener('change',render));render();return root;
}
