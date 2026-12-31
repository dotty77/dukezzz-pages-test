import {offenseValue} from './agent-pair-offense.js?v=20261231-builds-1';
import {optimizeRolls} from './agent-roll-optimizer.js?v=20261231-builds-1';
import {setCounts,fourPiece,passiveSetCrit,windowSetCrit,armorerCombat} from './disc-set-effects.js?v=20261231-builds-1';
import {resolveGraduation} from './agent-graduation.js?v=20261231-builds-1';
export const STAT_GROUPS={hp:111,atk:121,def:131,impact:122,sheerForce:123,critRate:201,critDmg:211,penRatio:231,pen:232,energyRegen:305,energyRegenBonus:30502,anomalyProficiency:312,anomalyMastery:314};
const integer=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
// Shared Gachabase UI unlock table; agrees with all 62 release cultivation records.
const CORE_LEVEL_REQUIREMENTS=[1,15,25,35,45,55,60];
const clone=x=>JSON.parse(JSON.stringify(x));
const owns=(table,key)=>table!=null&&Object.hasOwn(table,String(key));
const numericId=value=>(typeof value==='number'||typeof value==='string'&&/^\d+$/.test(value.trim()))&&Number.isSafeInteger(Number(value))&&Number(value)>0?Number(value):null;
const sourceNumber=value=>(typeof value==='number'||typeof value==='string'&&value.trim()!=='')&&Number.isFinite(Number(value))?Number(value):null;
const discRollLimits=(initial,level)=>{
  const upgradeNodes=integer(level,0,15)?Math.floor(level/3):null,known=[3,4].includes(initial)&&upgradeNodes!==null;
  return {upgradeNodes,expectedTotalRolls:known?initial+upgradeNodes:null,expectedTypes:known?Math.min(4,initial+upgradeNodes):null,maxRollsPerStat:known?1+Math.max(0,upgradeNodes-(4-initial)):null};
};
// Counts are the recorded lower bound, not an estimate of combat effectiveness.
// A missing substat type needs its first roll before any remaining rolls can be assigned.
export function inspectDiscRolls(disc,data){
  const d=disc||{},slot=d.slot,limits=discRollLimits(d.initial,d.level),problems=[],problemCodes=[];
  const problem=(code,message)=>{if(!problemCodes.includes(code)){problemCodes.push(code);problems.push(message);}};
  if(numericId(d.mainId)===null||!owns(data.mainBases?.[slot],numericId(d.mainId)))problem('main',`${slot}号位主属性不合法`);
  if(d.setId&&(numericId(d.setId)===null||!owns(data.setProps,d.setId)))problem('set',`${slot}号位套装未收录`);
  if(!integer(d.level,0,15))problem('level',`${slot}号盘等级无效`);
  if(![3,4].includes(d.initial))problem('initial',`${slot}号盘初始副属性数量无效`);
  const hasSubs=Array.isArray(d.subs),subs=hasSubs?d.subs:[],seen=new Set(),recognized=new Set();
  if(!hasSubs||subs.length>4)problem('types',`${slot}号盘副属性数量无效`);
  let rawTotalRolls=hasSubs?0:null;
  const lines=subs.map(s=>{
    const id=numericId(s?.id),rolls=sourceNumber(s?.rolls),known=id!==null&&owns(data.subBases,id),valid=known&&id!==numericId(d.mainId)&&!seen.has(id)&&integer(s?.rolls,1,6);
    if(!valid)problem('substat',`${slot}号盘副属性重复、与主属性冲突或份数无效`);
    if(known)recognized.add(id);seen.add(id);
    if(rolls===null)rawTotalRolls=null;else if(rawTotalRolls!==null)rawTotalRolls+=rolls;
    return {id,rolls,additionalRolls:integer(s?.rolls,1,6)?s.rolls-1:null,valid:valid&&(limits.maxRollsPerStat===null||rolls<=limits.maxRollsPerStat)};
  });
  const recordedTypes=recognized.size,enteredTypes=subs.length;
  const missingTypes=limits.expectedTypes===null?null:Math.max(0,limits.expectedTypes-recordedTypes),minimumReservedRolls=missingTypes;
  const missingRolls=limits.expectedTotalRolls===null||rawTotalRolls===null?null:Math.max(0,limits.expectedTotalRolls-rawTotalRolls);
  const minimumTotalRolls=rawTotalRolls===null||minimumReservedRolls===null?null:rawTotalRolls+minimumReservedRolls;
  if(limits.expectedTotalRolls!==null&&(minimumTotalRolls!==null&&minimumTotalRolls>limits.expectedTotalRolls||lines.some(s=>s.rolls!==null&&s.rolls>limits.maxRollsPerStat)))problem('capacity',`${slot}号盘份数超过当前等级上限（还需为其他副属性保留首次份数）`);
  if(d.absent&&d.locked)problem('absent-locked',`${slot}号位为空，不能锁定保留`);
  if(d.unsupported)problem('unsupported',`${slot}号盘为非S级或未知属性，请先选择S级目标；不把旧盘当成满级金盘`);
  const status=d.absent?'absent':d.unsupported?'unsupported':problems.length?'invalid':missingRolls===0&&missingTypes===0?'complete':'partial';
  return {status,complete:status==='complete',partial:status==='partial',invalid:problems.length>0,rawTotalRolls,recordedTypes,enteredTypes,
    ...limits,initial:[3,4].includes(d.initial)?d.initial:null,missingRolls,missingTypes,minimumReservedRolls,minimumTotalRolls,lines,problems,problemCodes};
}
export function formatProperty(id,value,data){const p=data.properties[id]||{};return `${Number(value/(p.percent?100:p.divisor||1)).toLocaleString('zh-CN',{maximumFractionDigits:2})}${p.percent?'%':''}`;}
export function weaponStats(config,data){
  if(!config.weaponId)return [];
  const w=data.weapons[config.weaponId],l=data.weaponLevels[`${w?.Rarity}:${config.weaponLevel}`],s=data.weaponStars[`${w?.Rarity}:${config.weaponBreak}`];
  if(!w||!l||!s)throw Error('音擎等级资料不完整');
  return ['MainStat','SecondaryStat'].map((k,i)=>({propertyId:w[k].PropertyId,value:Math.floor(w[k].PropertyValue*(10000+(i?s.secondary:l.main+s.main))/10000)}));
}
function validateAgentEquipment(config,data){
  const problems=[];
  if(numericId(config.id)===null||!owns(data.agents,config.id))problems.push('请选择已收录的正式服代理人');
  for(const [k,min,max]of [['level',1,60],['promotion',0,6],['core',0,6],['cinema',0,6],['refinement',1,5],['weaponLevel',0,60],['weaponBreak',0,5]])if(!integer(config[k],min,max))problems.push(`${k} 数值超出范围`);
  if(integer(config.level,1,60)&&integer(config.core,1,6)&&config.level<CORE_LEVEL_REQUIREMENTS[config.core])problems.push(`核心强化 ${'ABCDEF'[config.core-1]} 需要角色达到 ${CORE_LEVEL_REQUIREMENTS[config.core]} 级`);
  if(config.weaponId&&(numericId(config.weaponId)===null||!owns(data.weapons,config.weaponId)))problems.push('音擎未收录');
  if(config.level>10*(config.promotion+1))problems.push('角色突破阶段不足以支持当前等级');
  if(config.weaponId&&config.weaponLevel>10*(config.weaponBreak+1))problems.push('音擎改装阶段不足以支持当前等级');
  return problems;
}
export function validateConfiguration(config,data){
  const problems=validateAgentEquipment(config,data);
  if(!Array.isArray(config.discs)||config.discs.length!==6)return [...problems,'需要六个号位'];
  const seen=new Set();
  for(const d of config.discs){
    if(!integer(d.slot,1,6)||seen.has(d.slot)){problems.push('号位重复或无效');continue;}seen.add(d.slot);
    problems.push(...inspectDiscRolls(d,data).problems);
  }
  return [...new Set(problems)];
}
// The input already represents the equipment screen, including any initial
// stat conversions. Skill and Mindscape effects read it without changing it.
export function applyPanelMechanics(config,baseValues,data){
  const values={...baseValues}, effects=[];
  const agent=data.panelMechanics?.[config.id];
  if(!agent||!integer(config.core,0,6))return {values,effects};
  for(const rule of agent.rules){
    if(rule.minCinema&&!(config.cinema>=rule.minCinema))continue;
    const params=rule.parameters[rule.ranks.length===1?rule.ranks[0]:rule.ranks[config.core]];
    const {group,inputGroup=null}=rule;
    const scope=rule.scope==='passive'?'skill':rule.scope; // Older saved data.
    const inputValue=inputGroup===null?null:baseValues[inputGroup];
    const before=values[group];
    if(!Number.isFinite(before)||(inputGroup!==null&&!Number.isFinite(inputValue)))continue;
    const units=inputGroup===null?1:Math.floor(Math.max(0,inputValue-params.threshold)/params.step);
    let bonus=Math.min(units*params.gain,params.limit??Infinity);
    let {description,descriptionEn}=params;
    if(rule.modifier&&config.cinema>=rule.modifier.minCinema){
      bonus*=rule.modifier.multiplier;
      description+=' '+rule.modifier.description;
      descriptionEn+=' '+rule.modifier.descriptionEn;
    }
    // Preserve half-points and decimal caps in the source; discard binary
    // floating-point noise before display or comparison to a decimal target.
    bonus=Math.round(bonus*1e6)/1e6;
    const after=Math.round((before+bonus)*1e6)/1e6;
    effects.push({group,inputGroup,inputValue,before,bonus,after,scope,description,descriptionEn,
      condition:rule.condition,conditionEn:rule.conditionEn,sourceUrl:agent.sourceUrl,
      minCinema:rule.minCinema,modifierCinema:config.cinema>=rule.modifier?.minCinema?rule.modifier.minCinema:undefined});
  }
  return {values,effects};
}
const panelGroups=[111,121,131,122,123,201,211,231,232,305,312,314,315,316,317,318,319,320,322,323,213,324,325];
// These conversions produce initial equipment stats in the game. They apply
// only when reconstructing stats from items, never to imported final totals.
function equipmentConversions(config,data){
  if(String(config.id)==='1121')return [{input:131,group:121,percent:[40,46,52,60,66,72,80][config.core]}];
  if(data.agents[config.id]?.initialCritDamageToRate)return [{input:211,group:201,percent:data.agents[config.id].initialCritDamageToRate}];
  if(data.agents[config.id].ProfessionType==='Rupture')return [{input:121,group:123,percent:30},{input:111,group:123,percent:10}];
  return [];
}
const conversionGain=(rule,values)=>Math.floor(values[rule.input]*rule.percent/100);
function equipmentValues(props,groups,conversions){
  const values={};
  for(const g of groups){
    const b=props[g*100+1]||0,r=props[g*100+2]||0,f=props[g*100+3]||0;
    values[g]=g===111?b+Math.ceil(b*r/10000)+f:Math.floor(b*(10000+r)/10000)+f;
  }
  for(const rule of conversions)if(rule.group in values)values[rule.group]+=conversionGain(rule,values);
  values[30502]=props[30502]||0;
  return values;
}
// Properties before discs and set bonuses. Percentage ATK/HP/DEF rolls scale
// the corresponding base property, including the character and W-Engine.
export function baseEquipmentProperties(config,data){
  if(!config||!data?.agents||config.weaponId&&!data.weapons||validateAgentEquipment(config,data).length)return null;
  return equipmentProperties(config,data);
}
function equipmentProperties(config,data){
  const a=data.agents[config.id],props={},add=(k,v)=>props[k]=(props[k]||0)+Number(v),promotion=config.promotion?a.PromotionProps?.[config.promotion-1]:{};
  if(!a.BaseProps||!a.GrowthProps||!a.CoreEnhancementProps?.[config.core]||!promotion)return null;
  if(config.weaponId){
    const w=data.weapons[config.weaponId];
    if(!w.MainStat||!w.SecondaryStat||!data.weaponLevels?.[`${w.Rarity}:${config.weaponLevel}`]||!data.weaponStars?.[`${w.Rarity}:${config.weaponBreak}`])return null;
  }
  for(const[k,v]of Object.entries(a.BaseProps))add(k,v+Math.floor((a.GrowthProps[k]||0)*(config.level-1)/10000)+(promotion[k]||0));
  for(const[k,v]of Object.entries(a.CoreEnhancementProps[config.core]))add(k,Math.floor(v));
  for(const s of weaponStats(config,data))add(s.propertyId,s.value);
  return props;
}
export function calculatePanel(config,data,withSources=false){
  const errors=validateConfiguration(config,data);if(errors.length)throw Error(errors.join('；'));
  const props=equipmentProperties(config,data);
  if(!props)throw Error('角色或音擎的基础属性资料不完整');
  // Optional trace uses the same additions, set counts and rounding as the panel.
  const sources=withSources===true?[]:null;
  if(sources){
    const base=equipmentProperties({...config,weaponId:''},data);
    for(const [key,value] of Object.entries(base))if(value)sources.push({kind:'agent',key:Number(key),value});
    for(const {propertyId:key,value} of weaponStats(config,data))sources.push({kind:'weapon',key,value});
  }
  const add=(key,value,kind,id)=>{
    props[key]=(props[key]||0)+Number(value);
    if(sources)sources.push({kind,id,key:Number(key),value:Number(value)});
  };
  const counts=setCounts(config.discs);
  for(const d of config.discs){
    if(d.absent)continue;
    add(numericId(d.mainId),Math.floor(data.mainBases[d.slot][numericId(d.mainId)]*(10000+data.discLevels[`4:${d.level}`])/10000),'main',d.slot);
    for(const s of d.subs)add(numericId(s.id),data.subBases[numericId(s.id)]*s.rolls,'sub',s.rolls);
  }
  for(const[id,n]of Object.entries(counts))if(n>=2)for(const[k,v]of Object.entries(data.setProps[id]))add(k,v,'set',id);
  const conversions=equipmentConversions(config,data);
  const values=equipmentValues(props,panelGroups,conversions);
  if(sources)for(const rule of conversions){
    sources.push({kind:'conversion',key:rule.group*100+3,id:rule.input,percent:rule.percent,value:conversionGain(rule,values)});
  }
  return {...applyPanelMechanics(config,values,data),props,counts,...(sources?{sources}:{})};
}
export function normalizedToConfiguration(agent,data){
  const config={id:String(agent.id),level:sourceNumber(agent.level),promotion:sourceNumber(agent.promotionLevel),core:sourceNumber(agent.coreSkillEnhancement),cinema:sourceNumber(agent.mindscape),
    weaponId:String(agent.weapon?.id||''),weaponLevel:sourceNumber(agent.weapon?.level)??60,weaponBreak:sourceNumber(agent.weapon?.breakLevel)??5,refinement:sourceNumber(agent.weapon?.refinement)??1,discs:[]};
  for(let slot=1;slot<=6;slot++){
    const matches=Array.isArray(agent.discs)?agent.discs.filter(d=>sourceNumber(d?.slot)===slot):[],d=matches[0];
    const defaultMain=Number(Object.keys(data.mainBases[slot])[0]);
    if(!d){config.discs.push({slot,setId:'',mainId:defaultMain,level:15,initial:4,subs:[],locked:false,absent:true,unsupported:false});continue;}
    const reasons=[],countReasons=[],badCounts=message=>{countReasons.push(message);reasons.push(message);};
    if(matches.length!==1)badCounts('同一号位出现多条源盘记录');
    const level=sourceNumber(d.level),rarity=sourceNumber(d.rarity),mainStats=Array.isArray(d.mainStats)?d.mainStats:[],mainStat=mainStats.length===1?mainStats[0]:null,main=numericId(mainStat?.propertyId);
    if(rarity!==4)reasons.push('原盘不是已支持的 S 级盘');
    if(!integer(level,0,15))badCounts('原盘等级缺失或超出 S 级范围');
    if(main===null||!owns(data.mainBases[slot],main)||!Number.isFinite(mainStat?.value)||mainStat.value<=0)reasons.push('原盘主属性缺失、数值无效或不属于该号位');
    if(d.suitId&&!owns(data.setProps,d.suitId))reasons.push('原盘套装未收录');
    const rawSubs=Array.isArray(d.subStats)?d.subStats:[];
    if(!Array.isArray(d.subStats)||rawSubs.length<3||rawSubs.length>4)badCounts('原盘副属性列表不完整，不能推断初始条数');
    const seen=new Set(),subs=rawSubs.map(s=>{
      const id=numericId(s?.propertyId),r=sourceNumber(s?.rollCount),p=sourceNumber(s?.propertyLevel),hasR=s?.rollCount!=null,hasP=s?.propertyLevel!=null;
      if(!hasR&&!hasP||hasR&&!integer(r,1,6)||hasP&&!integer(p,1,6))badCounts('副属性份数缺失或不是合法整数');
      if(hasR&&hasP&&r!==p)badCounts('rollCount 与 propertyLevel 的份数记录冲突');
      const rolls=hasR?r:p;
      if(id===null||!owns(data.subBases,id)||seen.has(id)||id===main)badCounts('副属性编号未知、重复或与主属性冲突');seen.add(id);
      const value=sourceNumber(s?.value),base=sourceNumber(s?.baseValue);
      if(id!==null&&owns(data.subBases,id)&&(value===null||!integer(rolls,1,6)||Math.abs(data.subBases[id]*rolls-value)>1e-7||s?.baseValue!=null&&(base===null||Math.abs(base-data.subBases[id])>1e-7)))badCounts('副属性份数与原始数值不一致');
      return {id:id??0,rolls};
    });
    const upgrades=integer(level,0,15)?Math.floor(level/3):null,total=subs.reduce((n,s)=>n+(integer(s.rolls,1,6)?s.rolls:0),0),inferred=upgrades===null?null:total-upgrades;
    let initial=null;
    if(rarity===4&&countReasons.length===0){
      if(![3,4].includes(inferred))badCounts('副属性总份数与原盘等级不符，无法推断初始三条或四条');
      else if(subs.length!==discRollLimits(inferred,level).expectedTypes||subs.some(s=>s.rolls>discRollLimits(inferred,level).maxRollsPerStat))badCounts('副属性条数或单条份数不符合该等级的强化规则');
      else initial=inferred;
    }
    const unique=[...new Set(reasons)];
    config.discs.push({slot,setId:String(d.suitId||''),mainId:main!==null&&owns(data.mainBases[slot],main)?main:defaultMain,level:level??null,initial,subs,locked:false,absent:false,unsupported:unique.length>0,
      ...(unique.length?{unsupportedReason:unique.join('；'),unsupportedReasons:unique}:{})});
  }
  return config;
}
export function newConfiguration(id,build,equipment,data){
  id=String(id);
  const plan=build.sets?.find(p=>p.fourPieceId===build.featuredFourPieceId)||build.sets?.[0]||{},weaponId=equipment.agents[id]?.signatureEngineId||'';
  return {id,level:60,promotion:6,core:6,cinema:0,weaponId,weaponLevel:60,weaponBreak:5,refinement:1,discs:Array.from({length:6},(_,i)=>({slot:i+1,setId:String(i<4?plan.fourPieceId||'':plan.twoPieceIds?.[0]||''),mainId:Number(i<3?Object.keys(data.mainBases[i+1])[0]:build.mainStatIds[i+1]?.[0]||Object.keys(data.mainBases[i+1])[0]),level:15,initial:4,subs:[],locked:false}))};
}
const keyAliases={attack:'atk',hpMax:'hp',energy:'energyRegen',energyRecovery:'energyRegen',anomaly:'anomalyProficiency',proficiency:'anomalyProficiency',mastery:'anomalyMastery'};
export function resolveTargets(config,agent,profile,equipment,data,tier='small',manualTargets={}){
  if(!profile||!Array.isArray(profile.stats))return {rows:[],thresholds:[],missingProfile:true};
  const signature=String(equipment.agents[config.id]?.signatureEngineId||'');
  const rank=signature&&String(config.weaponId)===signature?config.refinement:0;
  // Thorned Rose checks initial DEF. Never assume its higher tier for an incomplete import.
  const needsDefense=(profile.combatCritTarget||profile.coreCritShare) && config.discs.filter(d=>!d.absent&&!d.unsupported&&String(d.setId)==='34200').length>=4;
  const loadout=needsDefense&&!validateConfiguration(config,data).length
    ? {...config,initialDefense:calculatePanel(config,data).values[131]} : config;
  const resolved=resolveGraduation(agent,profile,equipment,config.cinema,rank,loadout),rows=[];
  for(const raw of resolved.rows){
    const key=keyAliases[raw.key]||raw.key,group=STAT_GROUPS[key];
    if(!group||raw.purpose==='survival-reference')continue;
    const divisor=(data.properties[group]?.percent||data.properties[group]?.divisor===100)?100:1;
    const target=manualTargets[key]!==undefined?manualTargets[key]:tier==='large'&&raw.max!=null&&raw.bound!=='maximum'?raw.max:raw.min;
    const includeOptional=Array.isArray(config.includeOptionalStatKeys)&&config.includeOptionalStatKeys.includes(key);
    const route=config.route==='crit'?'critical':config.route;
    const selected=raw.choiceGroup ? raw.choiceGroup===route : !raw.optional||includeOptional;
    // A zero lower bound describes a range. It cannot confer automatic completion.
    const referenceOnly=target===0&&raw.max>0&&raw.bound==='reference';
    const scope=raw.panelContext||'unspecified';
    if(raw.coreIndependent&&integer(config.core,0,6))raw.evaluatedCore=config.core;
    const corePending=config.core!==6&&(!integer(config.core,0,6)||raw.evaluatedCore!==config.core);
    const active=raw.applicable!==false&&selected&&!referenceOnly&&!corePending&&(tier!=='usable'||raw.bound==='mechanic-threshold');
    const planning=active&&raw.bound!=='maximum'&&Number.isFinite(target)&&target>=0;
    const comparable=active&&scope==='initial';
    rows.push({...raw,key,group,target,targetRaw:target*divisor,planning,comparable,scope,custom:manualTargets[key]!==undefined,
      referenceOnly,corePending,selected,active});
  }
  return {...resolved,rows};
}
function canAdd(d,id){
  if(d.locked||Number(d.mainId)===Number(id))return false;
  const limits=discRollLimits(d.initial,d.level);if(limits.expectedTotalRolls===null)return false;
  const sub=d.subs.find(s=>Number(s.id)===Number(id)),n=d.subs.length+(sub?0:1),sum=d.subs.reduce((n,s)=>n+s.rolls,0)+1;
  return n<=limits.expectedTypes&&sum+(limits.expectedTypes-n)<=limits.expectedTotalRolls&&(sub?.rolls||0)<limits.maxRollsPerStat;
}
function addRoll(d,id){const s=d.subs.find(s=>Number(s.id)===Number(id));if(s)s.rolls++;else d.subs.push({id:Number(id),rolls:1});}
const searchLimit=(value,fallback=8000)=>Number.isFinite(Number(value))?Math.max(1,Math.min(50000,Math.floor(Number(value)))):fallback;
function sameDisc(a,b){
  const normalize=d=>({slot:d.slot,setId:String(d.setId||''),mainId:Number(d.mainId),level:d.level,initial:d.initial,absent:!!d.absent,unsupported:!!d.unsupported,subs:d.subs.map(s=>({id:Number(s.id),rolls:s.rolls})).sort((x,y)=>x.id-y.id)});
  return JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
}
function changesBetween(before,target){
  return target.discs.map(d=>{const old=before.discs.find(x=>x.slot===d.slot),action=sameDisc(old,d)?'keep':old.absent?'fill':'replace';return {slot:d.slot,action,before:clone(old),target:clone(d),reason:action==='keep'?'保持当前录入属性和等级':action==='fill'?'补齐原本空缺的号位':old.level!==d.level?'目标同时调整等级或属性；未把强化当作原样保留':'此号位需要调整为候选目标，不代表必须丢弃原盘'};});
}
function removeRoll(d,id){const s=d.subs.find(x=>Number(x.id)===Number(id));if(--s.rolls===0)d.subs=d.subs.filter(x=>x!==s);}

export function allocateTargets(config,data,rows,build,options={}){
  const {useReference=false}=options,mode=options.mode==='fresh'?'fresh':'improve';
  const planningScope=options.scope==='solo'?'solo':'team';
  const activeRows=rows.filter(r=>planningScope!=='solo'||!r.scopeExcluded),excludedRows=planningScope==='solo'?rows.filter(r=>r.scopeExcluded).map(r=>({...r})):[];
  const scopeResult={planningScope,excludedRows,guidanceOnly:false};
  const combatReference=row=>['in-combat','unspecified-combat-bonus'].includes(row.scope??row.panelContext);
  const canCompare=row=>row.active!==false&&!row.contextBlocked&&!combatReference(row)&&(row.comparable||useReference);
  const eligible=activeRows.filter(row=>row.planning&&canCompare(row));
  const unresolvedRows=activeRows.filter(row=>(row.planning&&!eligible.includes(row))||
    (row.bound==='maximum'&&row.applicable!==false&&combatReference(row))).map(row=>{
      if(combatReference(row))return {...row,reasonCode:'combat-reference',reason:'战斗目标需要实际增益；当前装备数值只供对照。'};
      return {...row,reason:row.contextBlocked?'当前配队未满足或尚未确认该目标的前提':'参考口径与当前装备估算尚未对齐'};
    });
  if(!eligible.length&&unresolvedRows.length&&unresolvedRows.every(row=>row.reasonCode==='combat-reference'))
    return {...scopeResult,guidanceOnly:true,met:false,baselineMet:false,reasonCode:'combat-reference',blocked:'当前目标依赖战斗增益，请在实战中核对。仍可查看逐号位建议。',unresolvedRows};
  if(!eligible.length&&planningScope==='solo')return {...scopeResult,guidanceOnly:true,met:false,baselineMet:false,reasonCode:'no-personal-numeric-targets',blocked:unresolvedRows.some(r=>r.contextBlocked)?'当前个人目标仍有前提待核对，采用参考口径也不能绕过；先查看主属性、套装与逐号位建议。':unresolvedRows.length?'当前个人数值参考的口径尚未对齐；先查看主属性、套装与逐号位建议，明确采用参考口径后再试算。':'当前没有可直接比较的个人数值目标；可继续查看主属性、套装与逐号位建议。',unresolvedRows};
  if(config.level!==60||config.core!==6)return {...scopeResult,blocked:'攻略目标按角色60级、核心F整理；先调整规划等级或只查看逐号位建议。'};
  if(!eligible.length)return {...scopeResult,guidanceOnly:true,met:false,baselineMet:false,reasonCode:'no-comparable-numeric-targets',blocked:unresolvedRows.some(r=>r.contextBlocked)?'当前配队未满足目标的适用条件，不能通过勾选参考口径绕过；请核对队友与目标前提。':'当前没有可直接比较的目标。可选择按攻略参考口径试算，或查看可用档的套装与主属性建议。',unresolvedRows};
  const pool=[...new Set([...(build.effectiveSubstats?.primaryIds||[]),...(build.effectiveSubstats?.secondaryIds||[])].map(Number))].filter(id=>data.subBases[id]);
  const ceilings=activeRows.filter(r=>r.bound==='maximum'&&r.applicable!==false&&canCompare(r)&&Number.isFinite(r.targetRaw));
  const loss=panel=>{
    if(!panel)return Infinity;
    return eligible.reduce((n,r)=>n+(Number.isFinite(panel.values[r.group])&&Number.isFinite(r.targetRaw)?Math.max(0,r.targetRaw-panel.values[r.group])/Math.max(1,r.targetRaw):Infinity),0)+ceilings.reduce((n,r)=>n+Math.max(0,panel.values[r.group]-r.targetRaw)/Math.max(1,r.targetRaw),0);
  };
  const limit=searchLimit(options.maxEvaluations),budget=options._budget||{evaluations:0,maxEvaluations:limit},started=budget.evaluations;
  let truncated=false,migrations=0;const exhaustedChangeCounts=[];
  const evaluate=candidate=>{
    if(budget.evaluations>=budget.maxEvaluations||budget.evaluations-started>=limit){truncated=true;return null;}
    budget.evaluations++;return calculatePanel(candidate,data);
  };
  const validSix=c=>c.discs.length===6&&new Set(c.discs.map(d=>d.slot)).size===6&&c.discs.every(d=>!d.absent&&!d.unsupported);
  // Partial records can certify a met lower bound, but never certify an upper
  // bound: unentered rolls may still increase that stat or a stat converted to it.
  const incompleteCeilingSlots=c=>ceilings.length?c.discs.filter(d=>!d.absent&&inspectDiscRolls(d,data).partial).map(d=>d.slot):[];
  // Unknown source discs may be rebuilt, but a locked unknown disc is never silently replaced.
  if(config.discs.some(d=>d.locked&&(d.absent||d.unsupported)))return {...scopeResult,blocked:'保留的盘为空或属性资料未确认，请先核对该盘；不会自动替换锁定盘。',unresolvedRows};
  let baselinePanel=null;
  if(!config.discs.some(d=>d.unsupported))baselinePanel=evaluate(config);
  const baselineCovered=validSix(config)&&loss(baselinePanel)<1e-8;
  const baselineMet=baselineCovered&&unresolvedRows.length===0&&incompleteCeilingSlots(config).length===0;
  const decorate=state=>{
    const incompleteSlots=incompleteCeilingSlots(state.configuration),incompleteCeilingCheck=incompleteSlots.length>0;
    const ceilingWarnings=ceilings.filter(r=>state.panel.values[r.group]>r.targetRaw).map(r=>({...r,reasonCode:'above-ceiling',reason:'高于攻略所用配置的上限参考，需核对已包含的暴击增益，不判为完成'}));
    const incompleteWarnings=incompleteCeilingCheck?ceilings.filter(r=>state.panel.values[r.group]<=r.targetRaw).map(r=>({...r,reasonCode:'incomplete-ceiling',incompleteSlots:[...incompleteSlots],reason:`${incompleteSlots.join('、')}号位副属性未填全；已录入数值只能作为下界，上限待补齐核对。目标盘未指定的其余属性也可能增加该数值，不判为完成。`})) : [];
    const unresolved=[...unresolvedRows,...ceilingWarnings,...incompleteWarnings],slotChanges=changesBetween(config,state.configuration);
    const changedSlots=slotChanges.filter(x=>x.action!=='keep').map(x=>x.slot),retainedSlots=slotChanges.filter(x=>x.action==='keep').map(x=>x.slot);
    return {...scopeResult,configuration:state.configuration,panel:state.panel,rows:eligible.map(r=>({...r,shortfall:Math.max(0,r.targetRaw-state.panel.values[r.group])})),unresolvedRows:unresolved,
      met:validSix(state.configuration)&&loss(state.panel)<1e-8&&unresolved.length===0,baselineMet,steps:state.steps,mode,changedSlots,retainedSlots,changeCount:changedSlots.length,slotChanges,incompleteCeilingCheck,incompleteCeilingSlots:incompleteSlots,
      provisional:unresolved.length>0||eligible.some(r=>!r.comparable),
      search:{evaluations:budget.evaluations-started,maxEvaluations:limit,truncated,migrations,exhaustedChangeCounts,method:'按换盘号位子集递增，贪心分配后尝试跨盘迁移；子集枚举完成不代表穷尽全部副属性状态'},
      method:mode==='fresh'?'从空白目标重新分配未保留盘；遵守单盘约束，未声称全局最少材料或最大伤害。':
        baselineCovered?(incompleteCeilingCheck?'已录入属性已满足下限目标，保持原盘；部分副属性未录入，上限仍待核对。':'现有六盘已覆盖本次可比较的数值目标，保持原等级和录入属性；未填全的副属性不作补全或猜测。'):
        '从现有六盘出发，先尝试较少换盘；保留锁定盘，有限搜索并尝试迁移属性份数。结果是已找到的参考候选，不保证全局最少材料或最大伤害。'};
  };
  if(mode==='improve'&&baselineCovered)return decorate({configuration:clone(config),panel:baselinePanel,steps:0});
  const overrides=options._mainOverrides||{},unlocked=config.discs.filter(d=>!d.locked).map(d=>d.slot);
  if(config.discs.some(d=>d.locked&&overrides[d.slot]!=null&&Number(overrides[d.slot])!==Number(d.mainId)))return {...scopeResult,blocked:'主属性候选与保留盘冲突，未更改保留盘。',unresolvedRows};
  const mandatory=new Set(config.discs.filter(d=>!d.locked&&(d.absent||d.unsupported||(overrides[d.slot]!=null&&Number(overrides[d.slot])!==Number(d.mainId)))).map(d=>d.slot));
  let best=baselinePanel?{configuration:clone(config),panel:baselinePanel,steps:0,loss:loss(baselinePanel),changeCount:0}:null;
  const covered=s=>validSix(s.configuration)&&s.loss<1e-8;
  const better=(a,b)=>!b||Number(covered(a))>Number(covered(b))||(covered(a)===covered(b)&&(covered(a)?a.changeCount-b.changeCount||a.steps-b.steps:a.loss-b.loss||a.changeCount-b.changeCount||a.steps-b.steps)<0);
  function solve(selected){
    const candidate=clone(config);
    for(const d of candidate.discs)if(selected.has(d.slot)){d.level=15;d.subs=[];if(![3,4].includes(d.initial))d.initial=4;d.unsupported=false;d.absent=false;delete d.unsupportedReason;delete d.unsupportedReasons;if(overrides[d.slot]!=null)d.mainId=Number(overrides[d.slot]);}
    let panel=evaluate(candidate);if(!panel)return null;
    let state={configuration:candidate,panel,loss:loss(panel),steps:0};
    while(state.loss>1e-8&&state.steps<54&&!truncated){
      let next=null;
      const consider=(test,balance,migrated=false)=>{const p=evaluate(test);if(!p)return;const value=loss(p);if(value<state.loss-1e-9&&(!next||value<next.loss-1e-9||Math.abs(value-next.loss)<1e-9&&balance<next.balance))next={configuration:test,panel:p,loss:value,balance,steps:state.steps+1,migrated};};
      for(const d of state.configuration.discs){if(!selected.has(d.slot))continue;for(const id of pool){if(truncated)break;if(!canAdd(d,id))continue;const test=clone(state.configuration);addRoll(test.discs.find(x=>x.slot===d.slot),id);consider(test,d.subs.reduce((n,s)=>n+s.rolls,0));}}
      // Move one already assigned roll without changing the whole-panel totals,
      // then use the freed source capacity for a needed stat. Hard locks are excluded.
      if(!next&&!truncated){
        migration:for(const from of state.configuration.discs){if(!selected.has(from.slot))continue;for(const s of from.subs){for(const to of state.configuration.discs){
          if(!selected.has(to.slot)||from.slot===to.slot||!canAdd(to,s.id))continue;
          const moved=clone(state.configuration),source=moved.discs.find(d=>d.slot===from.slot),dest=moved.discs.find(d=>d.slot===to.slot);removeRoll(source,s.id);addRoll(dest,s.id);
          for(const id of pool){if(truncated)break migration;if(!canAdd(source,id))continue;const test=clone(moved);addRoll(test.discs.find(d=>d.slot===from.slot),id);consider(test,source.subs.reduce((n,x)=>n+x.rolls,0),true);}
        }}}
      }
      if(!next)break;if(next.migrated)migrations++;state=next;
    }
    state.changeCount=changesBetween(config,state.configuration).filter(x=>x.action!=='keep').length;return state;
  }
  if(mode==='fresh')best=solve(new Set(unlocked));
  else {
    // Establish a feasible fallback before spending the budget on small replacement subsets.
    // This matters when a sparse starting loadout needs several discs at once.
    if(unlocked.length){const seed=solve(new Set(unlocked));if(seed&&better(seed,best))best=seed;}
    for(let count=Math.max(1,mandatory.size);count<=unlocked.length&&!truncated;count++){
      for(let mask=1;mask<(1<<unlocked.length)&&!truncated;mask++){
        const selected=new Set(unlocked.filter((_,i)=>mask&(1<<i)));if(selected.size!==count||[...mandatory].some(x=>!selected.has(x)))continue;
        const result=solve(selected);if(result&&better(result,best))best=result;
      }
      if(!truncated)exhaustedChangeCounts.push(count);
      if(best&&covered(best)&&best.changeCount<=count)break;
    }
  }
  if(!best)return {...scopeResult,blocked:truncated?'搜索额度已用完，尚未找到可评估候选；不能据此认定无解。':'尚未找到可评估候选，请核对盘的资料与保留条件。',unresolvedRows,baselineMet:false,search:{evaluations:budget.evaluations-started,maxEvaluations:limit,truncated,migrations,exhaustedChangeCounts}};
  return decorate(best);
}
export function compareDisc(current,target){
  return !current.absent&&Number(current.mainId)===Number(target.mainId)&&String(current.setId)===String(target.setId)&&current.level===15&&!current.unsupported&&target.subs.every(t=>(current.subs.find(s=>Number(s.id)===Number(t.id))?.rolls||0)>=t.rolls);
}

// Only these raw groups can affect a target. Other legal substats still occupy
// slots and receive upgrades in the distribution below.
function farmGroups(conversions,rows){
  const groups=new Set(rows.map(row=>row.group));
  for(const rule of conversions)if(groups.has(rule.group))groups.add(rule.input);
  return groups;
}
const farmGap=(row,values)=>Math.max(0,(row.bound==='maximum'?1:-1)*(values[row.group]-row.targetRaw))/Math.max(1,row.targetRaw);
function comparableDiscTargets(rows,options){
  return rows.filter(row=>!(options.scope==='solo'&&row.scopeExcluded)&&!row.contextBlocked&&row.active!==false&&row.applicable!==false&&
    !['in-combat','unspecified-combat-bonus'].includes(row.scope??row.panelContext)&&(row.comparable||options.useReference)&&
    (row.planning||row.bound==='maximum')&&Number.isFinite(row.targetRaw));
}

/** Compare each equipped disc with an empty slot, holding the other five
 * fixed. Recalculate the whole panel so set breakpoints and nonlinear Core
 * Skill conversions retain their actual in-build marginal contribution. */
export function evaluateDiscContributions(config,data,rows=[],options={}){
  const result={},valid=!validateConfiguration(config,data).length;
  const full=valid?calculatePanel(config,data):null;
  const conversions=valid?equipmentConversions(config,data):[];
  const targets=comparableDiscTargets(rows,options).filter(row=>row.comparable||
    ['initial-reference-unqualified','signature-conditioned'].includes(row.scope??row.panelContext));
  const comparableTargetCount=targets.filter(row=>row.targetRaw>0&&Number.isFinite(full?.values[row.group])).length;
  const partial=config.discs.some(d=>!d.absent&&!inspectDiscRolls(d,data).complete);
  const completeBuild=valid&&!partial&&config.discs.every(d=>!d.absent&&d.setId);
  for(const disc of config.discs){
    const item={status:disc.absent?'absent':valid?'ready':'unknown',partial,completeBuild,comparableTargetCount,targets:[],effects:[],setLoss:null,main:null};
    result[disc.slot]=item;
    if(item.status!=='ready')continue;
    const removed=calculatePanel({...config,discs:config.discs.map(d=>d===disc?{...d,absent:true,locked:false}:d)},data);
    const group=Math.floor(Number(disc.mainId)/100);
    item.main={group,withDisc:full.values[group],withoutDisc:removed.values[group],delta:full.values[group]-removed.values[group]};
    const pieces=full.counts[disc.setId];
    if(pieces===2||pieces===4)item.setLoss={id:disc.setId,pieces};
    for(const row of targets){
      const withDisc=full.values[row.group],withoutDisc=removed.values[row.group];
      if(!Number.isFinite(withDisc)||!Number.isFinite(withoutDisc)||withDisc===withoutDisc)continue;
      const sign=row.bound==='maximum'?1:-1;
      const currentGap=Math.max(0,sign*(withDisc-row.targetRaw)),removedGap=Math.max(0,sign*(withoutDisc-row.targetRaw));
      item.targets.push({group:row.group,key:row.key,bound:row.bound,targetRaw:row.targetRaw,withDisc,withoutDisc,
        closed:Math.max(0,removedGap-currentGap),breakpoint:currentGap<1e-8&&removedGap>1e-8,
        excess:row.bound==='maximum'?Math.max(0,currentGap-removedGap):0});
    }
    for(const rule of conversions){
      const withBonus=conversionGain(rule,full.values),withoutBonus=conversionGain(rule,removed.values);
      if(withBonus!==withoutBonus)item.effects.push({group:rule.group,inputGroup:rule.input,withBonus,withoutBonus,
        withDisc:full.values[rule.group],withoutDisc:removed.values[rule.group],delta:withBonus-withoutBonus});
    }
    const tier=r=>r.excess>0?3:r.breakpoint?2:r.closed>0?1:0;
    item.targets.sort((a,b)=>tier(b)-tier(a)||Number(b.group===group)-Number(a.group===group)||
      (b.closed+b.excess)/Math.max(1,b.targetRaw)-(a.closed+a.excess)/Math.max(1,a.targetRaw));
  }
  return result;
}
const factorial=[1,1,2,6,24,120];
function choose(n,k){
  if(k<0||k>n)return 0;
  let value=1;
  for(let i=1;i<=k;i++)value=value*(n-i+1)/i;
  return value;
}

// For a given actual main, first choose four distinct legal lines. A disc
// starting with three lines gains its fourth before its four random upgrades;
// a four-line start has five upgrades. Marginalise irrelevant lines exactly.
function farmMainDistribution(config,data,disc,mainId,setId,rows,conversions,baselineLoss){
  const trial={...config,discs:config.discs.map(d=>d.slot===disc.slot?
    {...d,mainId,setId,absent:false,level:15,initial:4,subs:[]}:d)};
  const props=calculatePanel(trial,data).props;
  const legal=Object.keys(data.subBases).map(Number).filter(id=>id!==mainId);
  const groups=farmGroups(conversions,rows);
  const active=legal.filter(id=>groups.has(Math.floor(id/100)));
  const inactive=legal.length-active.length,selected=[],groupList=[...groups];
  const totals=[{chance:0,gain:0},{chance:0,gain:0}];
  const divisor=choose(legal.length,4);
  function evaluate(mass3,mass4){
    if(!mass3&&!mass4)return;
    const values=equipmentValues(props,groupList,conversions);
    let loss=0;
    for(const row of rows){
      const gap=farmGap(row,values);
      if(row.met&&gap>1e-10)return;
      loss+=gap;
    }
    const gain=(baselineLoss-loss)/baselineLoss;
    if(!(gain>1e-10))return;
    totals[0].chance+=mass3;totals[0].gain+=mass3*gain;
    totals[1].chance+=mass4;totals[1].gain+=mass4*gain;
  }
  function upgrades(line,used,mass,otherLines){
    if(line===selected.length){
      const tail=draws=>used>draws?0:
        factorial[draws]/(4**draws)*otherLines**(draws-used)/factorial[draws-used];
      evaluate(mass*tail(4),mass*tail(5));
      return;
    }
    const id=selected[line],base=props[id]||0;
    for(let hits=0;hits<=5-used;hits++){
      props[id]=base+(1+hits)*data.subBases[id];
      upgrades(line+1,used+hits,mass/factorial[hits],otherLines);
    }
    props[id]=base;
  }
  function subsets(start){
    const otherLines=4-selected.length,combinations=choose(inactive,otherLines);
    if(combinations)upgrades(0,0,combinations/divisor,otherLines);
    if(otherLines)for(let i=start;i<active.length;i++){
      selected.push(active[i]);subsets(i+1);selected.pop();
    }
  }
  subsets(0);
  for(const result of totals){
    result.chance=Math.min(1,result.chance);
    result.gain=Math.min(1,result.gain);
  }
  return {mainId,initial3:totals[0],initial4:totals[1],chance:Math.min(totals[0].chance,totals[1].chance),gain:Math.min(totals[0].gain,totals[1].gain)};
}

// A panel target cannot price the damage lost by removing a viable PEN or
// elemental DMG main. Keep its unmeasured benefit unless a different damage
// main fills an explicit deficit or its documented condition is unmet.
const damageMains5=new Set([23103,31503,31603,31703,31803,31903,32303]);
function farmMainChoices(disc,build,targets,panel,planned,pinMain){
  const current=Number(disc.mainId),selected=Number(planned?.mainId??current);
  const recommended=(build.mainStatIds?.[disc.slot]||[]).map(Number);
  if(disc.slot!==5)return pinMain?[selected]:[...new Set([...recommended,selected])];
  const conditional=(build.conditionalMainStatIds?.[5]||[]).map(Number);
  const threshold=id=>build.slot5Guide?.conditions?.[id]?.minPanel;
  const measured=id=>targets.some(row=>row.group===Math.floor(id/100));
  let choices=[...new Set([...recommended,...conditional.filter(id=>threshold(id)||measured(id)||(!disc.absent&&id===current))])];
  const needs=threshold(current);
  if(!disc.absent&&choices.includes(current)&&damageMains5.has(current)&&!measured(current)&&
     (!needs||panel[needs.group]>=needs.minimum)){
    choices=choices.filter(id=>id===current||damageMains5.has(id)&&targets.some(row=>
      row.group===Math.floor(id/100)&&row.bound!=='maximum'&&panel[row.group]<row.targetRaw));
  }
  if(!choices.length&&!disc.absent)choices.push(current);
  return pinMain?choices.filter(id=>id===selected):choices;
}

/** Expected fraction of the current normalised panel deficit closed by a
 * single replacement. Compare like-for-like S discs of the selected set.
 * Bounds cover any mixture of three- and four-line starts under uniform
 * main, substat and upgrade draws. They are model results, not game rates.
 */
export function rankFarmSlots(config,data,rows,build,options={},allocation=null){
  const result={status:'no-targets',partial:false,deficits:[],protected:[],priority:null,tuning:null,slots:[]};
  const targets=comparableDiscTargets(rows,options).filter(row=>config.core===6||row.evaluatedCore===config.core);
  if(!targets.length||allocation?.guidanceOnly||config.level!==60)return result;
  if(validateConfiguration(config,data).length){result.status='unknown';return result;}
  if(!config.discs.some(d=>!d.absent&&d.subs.length)){
    result.status='unknown';result.reason='empty-equipment';return result;
  }
  const panel=calculatePanel(config,data).values;
  if(targets.some(row=>!Number.isFinite(panel[row.group]))){result.status='unknown';return result;}
  result.partial=config.discs.some(d=>!d.absent&&!inspectDiscRolls(d,data).complete);
  const constraints=targets.map(row=>({...row,met:farmGap(row,panel)<=1e-10}));
  for(const row of constraints){
    result[row.met?'protected':'deficits'].push({key:row.key,group:row.group,label:row.label,current:panel[row.group],targetRaw:row.targetRaw,bound:row.bound});
  }
  const baselineLoss=constraints.reduce((n,row)=>n+farmGap(row,panel),0);
  if(baselineLoss<=1e-10){
    if(result.partial&&constraints.some(row=>row.bound==='maximum')){
      result.status='unknown';result.reason='partial-ceiling';
    }else result.status='met';
    return result;
  }
  if(config.discs.every(d=>d.locked)){result.status='locked';return result;}
  const conversions=equipmentConversions(config,data);
  const fifth=config.discs.find(d=>d.slot===5&&!d.absent);
  const wornMinimum=build.slot5Guide?.conditions?.[fifth?.mainId]?.minPanel;
  const activeMinimum=wornMinimum&&panel[wornMinimum.group]>=wornMinimum.minimum?wornMinimum:null;
  for(const disc of config.discs){
    if(disc.locked)continue;
    const slot=disc.slot,planned=allocation?.configuration?.discs?.find(d=>d.slot===slot);
    const legalMains=Object.keys(data.mainBases[slot]).map(Number);
    const mainIds=farmMainChoices(disc,build,targets,panel,planned,options.pinFarmMains&&planned);
    const setPlan=build.sets?.[options.planIndex??0];
    const setId=String(planned?.setId||disc.setId||(slot<=4?setPlan?.fourPieceId:setPlan?.twoPieceIds?.[0])||'');
    if(!setId||!owns(data.setProps,setId))continue;
    const mains=mainIds.filter(id=>legalMains.includes(id)).map(id=>{
      const min=slot===5?build.slot5Guide?.conditions?.[id]?.minPanel:activeMinimum;
      if(!min)return farmMainDistribution(config,data,disc,id,setId,constraints,conversions,baselineLoss);
      // A conditional main may only earn gain from rolls whose resulting build
      // still meets its requirement, e.g. Yuzuha's 3,000 ATK sharing cap.
      const guarded=[...constraints,{group:min.group,targetRaw:min.minimum,bound:'minimum',met:true}];
      return farmMainDistribution(config,data,disc,id,setId,guarded,conversions,baselineLoss);
    });
    if(!mains.length)continue;
    // Other main stats do not fit this build. Their probability mass counts
    // as a miss when the main stat is random.
    const mean=(start,key)=>mains.reduce((n,m)=>n+m[start][key],0)/legalMains.length;
    const chances=[mean('initial3','chance'),mean('initial4','chance')];
    const gains=[mean('initial3','gain'),mean('initial4','gain')];
    const slotChance=Math.min(...chances),slotChanceMax=Math.max(...chances);
    const tuningKey=(m,key,reference)=>Math.min(m.initial3[key]-reference[0],m.initial4[key]-reference[1]);
    // Random drops may help with any supported main. Spend a Calibrator on a
    // documented first choice, or a damage main that fills an explicit deficit.
    // An ATK benchmark alone cannot rank ATK above a better PEN or DMG main.
    const top=slot===5?build.slot5Guide?.tiers?.[0]:null;
    const tunable=mains.filter(({mainId})=>{
      if(slot!==5)return true;
      const deficit=damageMains5.has(mainId)&&result.deficits.some(row=>row.group===Math.floor(mainId/100)&&row.bound!=='maximum');
      const conditionalOnly=build.conditionalMainStatIds?.[5]?.includes(mainId)&&!build.mainStatIds?.[5]?.includes(mainId);
      if(conditionalOnly&&!build.slot5Guide?.conditions?.[mainId]?.minPanel&&!deficit)return false;
      return !top?.length||top.includes(mainId)||deficit;
    });
    const main=tunable.sort((a,b)=>tuningKey(b,'gain',gains)-tuningKey(a,'gain',gains)||b.gain-a.gain||b.chance-a.chance)[0];
    result.slots.push({slot,setId,mainId:main?.mainId??null,mains,
      gain:Math.min(...gains),gainMax:Math.max(...gains),randomChance:slotChance/6,randomChanceMax:slotChanceMax/6,slotChance,slotChanceMax,
      mainChance:main?.chance??null,mainChanceMax:main?Math.max(main.initial3.chance,main.initial4.chance):null,
      mainLift:main?tuningKey(main,'chance',chances):null,tuningGain:main?tuningKey(main,'gain',gains):0});
  }
  if(!result.slots.length){result.status='unknown';result.reason='missing-set';return result;}
  // Treat rounding noise as a tie and prefer a slot already changed by the
  // visible plan. Resolve remaining ties by slot so repeated runs are stable.
  const changed=new Set(allocation?.changedSlots||[]);
  const prefer=(a,b)=>Number(changed.has(b.slot))-Number(changed.has(a.slot))||a.slot-b.slot;
  const difference=(a,b)=>Math.abs(b-a)<1e-10?0:b-a;
  result.slots.sort((a,b)=>difference(a.gain,b.gain)||difference(a.gainMax,b.gainMax)||prefer(a,b));
  result.priority=result.slots.find(s=>s.gainMax>1e-10)||null;
  result.tuning=result.slots.filter(s=>s.slot>=4&&s.tuningGain>1e-10)
    .sort((a,b)=>difference(a.tuningGain,b.tuningGain)||prefer(a,b))[0]||null;
  result.status=result.priority?'ready':'no-gain';
  return result;
}
export function compareMainOptions(config,data,rows,build,options={}){
  const choices=[4,5,6].map(slot=>config.discs.find(d=>d.slot===slot).locked?[config.discs.find(d=>d.slot===slot).mainId]:(build.mainStatIds[slot]||[]).filter(id=>data.mainBases[slot]?.[id]));
  const combinations=[];for(const a of choices[0])for(const b of choices[1])for(const c of choices[2])combinations.push({4:Number(a),5:Number(b),6:Number(c)});
  combinations.sort((a,b)=>[4,5,6].filter(slot=>a[slot]!==Number(config.discs.find(d=>d.slot===slot).mainId)).length-[4,5,6].filter(slot=>b[slot]!==Number(config.discs.find(d=>d.slot===slot).mainId)).length);
  const results=[],seen=new Set(),budget={evaluations:0,maxEvaluations:searchLimit(options.maxEvaluations,10000)};
  let mainOptionsEvaluated=0,anyTruncated=false,baselineShortcut=false;
  for(let i=0;i<combinations.length&&budget.evaluations<budget.maxEvaluations;i++){
    const allowance=Math.max(1,Math.floor((budget.maxEvaluations-budget.evaluations)/(combinations.length-i)));
    const result=allocateTargets(config,data,rows,build,{...options,maxEvaluations:allowance,_budget:budget,_mainOverrides:combinations[i]});
    mainOptionsEvaluated++;anyTruncated||=!!result.search?.truncated;
    if(!result.blocked){const key=JSON.stringify(result.configuration.discs);if(!seen.has(key)){seen.add(key);results.push(result);}if(result.baselineMet&&result.mode==='improve'){baselineShortcut=true;break;}}
  }
  const totalEvaluations=budget.evaluations;
  for(const result of results)Object.assign(result.search,{totalEvaluations,totalMaxEvaluations:budget.maxEvaluations,mainOptionsEvaluated,mainOptionsTotal:combinations.length,truncated:!baselineShortcut&&(anyTruncated||mainOptionsEvaluated<combinations.length)});
  const rankLoss=result=>result.rows.reduce((n,r)=>n+r.shortfall/Math.max(1,r.targetRaw),0)+result.unresolvedRows.filter(r=>r.reasonCode==='above-ceiling').reduce((n,r)=>n+Math.max(0,result.panel.values[r.group]-r.targetRaw)/Math.max(1,r.targetRaw),0);
  return results.sort((a,b)=>Number(b.met)-Number(a.met)||(a.met&&b.met?a.changeCount-b.changeCount:0)||rankLoss(a)-rankLoss(b)||a.changeCount-b.changeCount||a.steps-b.steps).slice(0,3);
}

// Archive build benchmarks
// DUKE archive goals. One complete, legal six-disc build per column.
// Only initial stats from the shared calculator enter these comparisons.

export const stages=[
  ['starter','小毕业','Starter',21],
  ['advanced','大毕业','Advanced',31],
  ['peak','极限追求','Peak',39]
];
export const statLabels={
  atk:['攻击力','ATK'],def:['防御力','DEF'],hp:['生命值','HP'],sheerForce:['贯穿力','Sheer Force'],
  critRate:['暴击率','CRIT Rate'],critDmg:['暴击伤害','CRIT DMG'],impact:['冲击力','Impact'],
  anomalyProficiency:['异常精通','Anomaly Proficiency'],anomalyMastery:['异常掌控','Anomaly Mastery'],
  energyRegen:['能量自动回复','Energy Regen'],penRatio:['穿透率','PEN Ratio'],pen:['穿透值','PEN']
};
export const propNames={
  11102:['生命值%','HP%'],11103:['固定生命','Flat HP'],12102:['攻击力%','ATK%'],12103:['固定攻击','Flat ATK'],
  13102:['防御力%','DEF%'],13103:['固定防御','Flat DEF'],20103:statLabels.critRate,21103:statLabels.critDmg,
  23103:statLabels.penRatio,23203:statLabels.pen,31203:statLabels.anomalyProficiency,31402:statLabels.anomalyMastery,
  30502:statLabels.energyRegen,12202:statLabels.impact,31503:['物理伤害','Physical DMG'],31603:['火属性伤害','Fire DMG'],
  31703:['冰属性伤害','Ice DMG'],31803:['电属性伤害','Electric DMG'],31903:['以太伤害','Ether DMG'],32303:['风属性伤害','Wind DMG']
};
const CR=20103,CD=21103,ATK=12102,HP=11102,DEF=13102,AP=31203;
const percentages=[ATK,HP,DEF];
const weighted=(ids,weights)=>Object.fromEntries(ids.map((id,i)=>[id,weights[i]]));
// Attribute-sharing caps use the same skill rank / Mindscape as the guide.
// None of these percentages are added to the equipment screen.
const sharing={
  1131:[ATK,'attack-share-cap','攻击分享','ATK buff'],
  1151:[ATK,'cheer-attack-cap-skill-','加油攻击加成','Cheer On!'],
  1271:[ATK,'shield-cap','护盾量','Shield strength'],
  1311:[ATK,'attack-share-cap-','攻击分享','ATK buff'],
  1341:[HP,'team-damage-cap','帷幕增伤','Veil DMG bonus'],
  1391:[ATK,'roar-crit-damage-share-cap','虎啸暴伤','Tiger’s Roar CRIT DMG'],
  1411:[ATK,'attack-share-cap','攻击分享','ATK buff'],
  1421:[ATK,'sheer-force-share-cap','贯穿力分享','Sheer Force buff'],
  1451:[HP,'sheer-force-share-cap','贯穿力分享','Sheer Force buff'],
  1491:[ATK,'attack-share-cap','攻击分享','ATK buff'],
  1581:[ATK,'triple-anomaly-attack-share-cap','三异常攻击分享','Triple Anomaly ATK buff'],
  1661:[HP,'robin-guardian-aria-hp-cap','守护咏叹防御加成','Guardian Aria DEF buff']
};
function shareBudget(config,thresholds,base,data,count=stages.at(-1)[3]){
  const rule=sharing[config.id];
  if(!rule)return null;
  const [stat,prefix,zh,en]=rule,group=Math.floor(stat/100),flat=stat+1;
  const threshold=thresholds.find(t=>t.key.startsWith(prefix));
  if(!threshold)throw Error('Missing active threshold for '+config.id);
  const cap=threshold.roundedUpInteger??Math.ceil(threshold.value);
  const combined=(pctRolls,flatRolls)=>{
    const pct=(base.props[stat]||0)+pctRolls*data.subBases[stat];
    const amount=(base.props[flat]||0)+flatRolls*data.subBases[flat];
    const raw=base.props[group*100+1];
    return amount+(stat===HP?raw+Math.ceil(raw*pct/10000):Math.floor(raw*(10000+pct)/10000));
  };
  // Minimize rolls first, then the unavoidable rounding surplus. A percentage line
  // cannot be rolled on its own main stat. Consider flat rolls on the other slots.
  const capacity=id=>config.discs.filter(d=>d.mainId!==id).length*6;
  // A pair of useful substats can take seven rolls on a disc, or six
  // where either one is the main stat. Do not invent the remaining ATK
  // on an empty W-Engine slot. Reserve King of the Summit's 50% first.
  const maxPct=capacity(stat),maxFlat=capacity(flat);
  const maxPair=config.discs.reduce((n,d)=>n+([stat,flat].includes(d.mainId)?6:7),0);
  const reserve=config.id==='1391'?Math.max(0,Math.ceil((5000-base.values[201]-(config.cinema?1200:0))/data.subBases[CR])):0;
  const budget=Math.min(maxPair,count-reserve);
  let best=null;
  for(let pct=0;pct<=Math.min(budget,maxPct);pct++){
    const fixed=Math.min(budget-pct,maxFlat,Math.max(0,Math.ceil((cap-combined(pct,0))/data.subBases[flat])));
    const value=combined(pct,fixed),cost=pct+fixed,missing=Math.max(0,cap-value);
    if(!best||missing<best.missing||missing===best.missing&&(cost<best.cost||cost===best.cost&&value<best.value)){
      best={pct,fixed,value,cost,missing};
    }
  }
  return {stat,flat,group,cap,zh,en,base:combined(0,0),...best};
}

// These four kits have a verified CRIT conversion breakpoint in addition to
// ordinary critical hits. Their Peak sample reserves the last necessary roll.
const critConversions={
  1481:['crit-to-impact-cap','暴击转冲击力','CRIT to Impact'],
  1571:['crit-conversion-caps','暴伤与指定招式失衡','CRIT DMG and Daze on specific attacks'],
  1621:['team-crit-sharpcrit-share-cap','浸染或净化后的伤害分享','CRIT buffs after Contamination or Cleanse'],
  1631:['optimal-arrangement-attack-cap','额外能力的攻击加成','Additional Ability ATK bonus']
};
// Only for choosing ordinary CRIT substats. These conditional stat points
// are never added to the initial panel. See research/graduation-20261231.
function critWindow(config,base,limit,r,share,data){
  const {id,cinema:m,weaponId,refinement}=config;
  if(!r.sub.includes(CR)||!r.sub.includes(CD)||critConversions[id]||
    m===6&&['1451','1491','1661'].includes(id)||
    ['1121','1361'].includes(id)||data.agents[id].ProfessionType==='Armorer')return null;
  const active=[];
  const add=(amount,zh,en)=>{if(amount)active.push({amount,zh,en});};
  const set=config.discs[0].setId;
  if(set==='32700'&&base.values[314]>=115)add(30,'折枝剑歌 · 掌控 ≥ 115','Branch & Blade · 115+ Mastery');
  if(set==='34000'&&data.agents[id].ElementTypes.includes('Ether'))add(30,'拂晓行纪 · 以太','4pc set · Ether');
  if(set==='33200')add(30,'山大王 · 触发时暴击 ≥ 50%','King of the Summit · 50% CRIT on trigger');
  if(set==='34400')add(30,'赤翼夜曲 · 装备者','Bloodwing Nocturne · wearer');
  const engine={
    14109:[50,57,65,72,80],14116:[30,34.4,39,43.4,48],14129:[45,51.75,58.5,65.25,72],
    14132:[50,57.5,65,72.5,80],14134:[30,34.5,39,43.5,48],14138:[60,69,78,87,96],14143:[25,28.7,32.5,36.2,40],
    14159:[64,73.6,83.2,92.8,102.4]
  }[weaponId];
  if(engine)add(engine[refinement-1],'专武效果全开','Full signature effect');
  switch(id){
    case '1021':if(m>=6)add(54,'6 影三层','M6, three stacks');break;
    case '1051':add(30,'额外能力 · 生命低于一半','Additional Ability below half HP');if(m>=2)add(40,'2 影','M2');break;
    case '1071':if(m>=6)add(60,'6 影触发后 15 秒','M6, 15s buff');break;
    case '1151':if(m>=4)add(10,'4 影加油','M4 Cheer On!');break;
    case '1191':add(100,'蓄力剪击或急冻普攻','Charged scissor strike or Flash Freeze Basic');break;
    case '1201':add(72,'飞弦·斩 · 锋芒六层','Dash Attack at six stacks');break;
    case '1291':add(25,'暗渊回响','Core buff');if(m>=1)add(30,'1 影决算','M1 Totalize');break;
    case '1311':add(25,'咏叹华彩 · 以特殊技 12 级为基准','Idyllic Cadenza · Lv. 12 Special baseline');break;
    case '1321':if(m>=4)add(40,'4 影持盾','M4 shield');break;
    case '1341':if(m>=4)add(40,'4 影终结技、连携技或最终裁决','M4 Ultimate, Chain Attack or Final Verdict');break;
    case '1371':add(40,'额外能力 · 终结技后 15 秒','Additional Ability, 15s after Ultimate');break;
    case '1391':
      add(20+5*Math.max(0,Math.min(6,Math.floor((share.value-2800)/100))),'虎啸 · 按初始攻击力计算','Tiger’s Roar · initial ATK');
      if(m>=2)add(22,'2 影虎啸','M2 Tiger’s Roar');
      if(m>=4)add(35,'4 影虎啸','M4 Tiger’s Roar');
      break;
    case '1441':add(50,'胧切或支援突击耗血连斩','HP-consuming slashes during Basic or Assist Follow-Up');break;
    case '1451':add(30,'额外能力 · 破暗','Additional Ability during Darkbreaker');break;
    case '1461':add(30,'正兵触发强袭','Onslaught from the other Attack Agent');if(m>=6)add(50,'6 影','M6');break;
    case '1471':add(36,'强化特殊技或支援突击后 30 秒','30s after EX Special or Assist Follow-Up');if(m>=2)add(15,'2 影','M2');break;
    case '1521':add(50,'额外能力 · 毒素生效','Additional Ability with Toxin active');break;
    case '1531':add(90,'动力压制','Special Attack buff');if(m>=4)add(16,'4 影两层','M4, two stacks');break;
    case '1551':add(40,'额外能力','Additional Ability');break;
  }
  const rate=Math.round((100-limit)*100);
  const damage=Math.round(active.reduce((sum,x)=>sum+x.amount,0)*100);
  // The target-bound M1 bonus on Pulchra does not help trigger the set.
  const minimum=['33200','34400'].includes(set)?5000+(id==='1391'?0:rate):['1091','1321'].includes(id)?8000:0;
  return {rate,damage,minimum,active};
}
function distribution(config,r,base,edge,data,share,window){
  const {id,cinema}=config,ids=r.sub;
  const rates=weighted(ids,[40,32,19,9]);
  const crit=ids.includes(CR)&&ids.includes(CD);
  const offense=['Attack','Rupture'].includes(data.agents[id].ProfessionType);
  if(crit&&(offense||[CR,CD].includes(ids[0])||id==='1091')){
    for(const k of ids)rates[k]=k===CR||k===CD?38:percentages.includes(k)?21:3;
  }
  if(ids.includes(AP)&&!crit&&ids.includes(ATK)&&[AP,ATK].includes(ids[0])){
    Object.assign(rates,{[AP]:ids[0]===AP?47:37,[ATK]:ids[0]===AP?36:46,12103:13,23203:4});
  }
  const cap=edge??100;
  const room=Math.max(0,Math.round(cap*100)-base.values[201]);
  const critLimit=Math.floor(room/data.subBases[CR]);
  const set=config.discs[0].setId;
  const activation=['33200','34400'].includes(set)?5000-(id==='1391'&&cinema?1200:0):0;
  const dazeCap=set==='32900'?7800:9000;
  const needed=critConversions[id]?Math.ceil(room/data.subBases[CR]):
    id==='1361'?Math.ceil((dazeCap-base.values[201])/data.subBases[CR]):0;
  const preferCrit=id==='1361'||Boolean(critConversions[id]);
  const guaranteed=cinema===6&&['1451','1491','1661'].includes(id);
  return (k,rolls,total)=>{
    const n=rolls[k]||0;
    if(k===CR&&activation){
      if(base.values[201]+n*data.subBases[CR]<activation)return 500;
      if(ids.includes(AP))return 0;
    }
    // A fixed-size roll can cross the breakpoint. Only use it at Peak,
    // reserving earlier rolls if the final eight alone cannot close the gap.
    if(k===CR&&needed>n&&needed-n>=stages.at(-1)[3]-total)return 1000;
    if(k===CR&&n>=critLimit)return 0;
    if(id==='1481'&&config.weaponId==='14148'&&config.discs[5].setId==='31000'){
      // With Yesterday Calls, keep 99.4% through Advanced and finish the conversion at Peak.
      if(k===CR)return n<9&&total<21?100/(n+1):n<10&&total>=21?100:0;
      if(total>=21&&total<31&&k===ATK&&n>=6)return 0;
      if(k===12103)return 0;
      return (k===CD?70:30)/(n+1);
    }
    let w=rates[k];
    if(share){
      const {stat,flat,pct,fixed}=share;
      // Meet the sharing threshold as soon as the budget permits.
      // A guaranteed-CRIT window has at most six CRIT DMG rolls per
      // eligible disc. Any surplus can still raise personal ATK or HP.
      if(guaranteed&&k===stat&&rolls[CD]>=36)return 1;
      if(k===stat||k===flat){
        return k===stat?(n<pct?250:0):(n<fixed?200:0);
      }
      if(ids.includes(AP))return (k===AP?10:1)/(n+1);
      if(guaranteed&&k===CR)return 0;
    }
    // These caps only close one damage channel. Preserve the value of the
    // remaining channel (Burn, Assault, Frost direct hits) without chasing the cap twice.
    if(id==='1171'||id==='1261'){
      const jane=id==='1261',limit=jane?420:300;
      const reached=base.values[312]+rolls[AP]*data.subBases[AP]>=limit;
      if(k===AP)w=reached?(jane&&cinema===6?44:30):70;
      if(k===ATK)w=reached?52:30;
    }
    if(id==='1121')w=k===DEF?42:k===13103?10:24;
    if(k===CR&&preferCrit)w=id==='1361'&&base.values[201]+n*data.subBases[CR]>=dazeCap?0:76;
    if(window){
      // Fixed non-CRIT budget: the CR x CD product is concave along
      // the remaining integer splits. Each roll picks the larger gain.
      const rate=base.values[201]+rolls[CR]*data.subBases[CR]+window.rate;
      const dmg=base.values[211]+rolls[CD]*data.subBases[CD]+window.damage;
      const frost=id==='1091'&&rate>=8000;
      if(k===CR||k===CD){
        const prefer=rolls[CR]<critLimit&&(rate<window.minimum||dmg*data.subBases[CR]>=rate*data.subBases[CD]);
        return k===(prefer?CR:CD)?(frost?64:76)/(rolls[CR]+rolls[CD]+2):0.001;
      }
      if(frost&&k===ATK)w=33;
    }
    return w/(n+1);
  };
}
// Leave capacity for an unrelated line in each slot. This prevents a partly
// filled example from becoming impossible when the final upgrades are rolled.
function assign(discs,k,prefer){
  let best=null,score=Infinity;
  for(const d of discs){
    if(d.mainId===k)continue;
    const line=d.subs.find(s=>s.id===k);
    const count=d.subs.reduce((sum,s)=>sum+s.rolls,0);
    if((line?.rolls||0)>=6||(!line&&d.subs.length===3)||count+1+4-(d.subs.length+Number(!line))>9)continue;
    // Use a slot that cannot take the other high-priority stat first.
    const cost=count+(line?.rolls||0)*2-(d.mainId===prefer?5:0);
    if(cost<score){best=d;score=cost;}
  }
  if(!best)return false;
  const line=best.subs.find(s=>s.id===k);
  if(line)line.rolls++;else best.subs.push({id:k,rolls:1});
  return true;
}
// A four-piece DEF check can change while spending rolls. Evaluate it
// against each candidate's final DEF, including the empty W-Engine case.
function assignSharp(config,base,critAtDefense,count,data,defCeiling=Infinity){
  const conversion=data.agents[config.id].initialCritDamageToRate;
  const budget=count===stages.at(-1)[3]?count:Math.max(count-defCeiling,Math.round(count*.72));
  const capacity=k=>6*config.discs.filter(d=>d.mainId!==k).length;
  const maxRate=capacity(CR),maxDamage=capacity(CD),maxDef=capacity(DEF);
  const converted=n=>Math.floor((base.values[211]+n*data.subBases[CD])*conversion/100)
    -Math.floor(base.values[211]*conversion/100);
  let best;
  for(let spent=Math.max(0,count-maxDef,count-defCeiling);spent<=budget;spent++){
    const def=count-spent;
    const pct=(base.props[DEF]||0)+def*data.subBases[DEF];
    const defense=Math.floor(base.props[DEF-1]*(10000+pct)/10000)+(base.props[DEF+1]||0);
    const cap=Math.round(critAtDefense(defense).min*100);
    for(let cr=Math.min(spent,maxRate);cr>=Math.max(0,spent-maxDamage);cr--){
      const cd=spent-cr;
      const rate=base.values[201]+cr*data.subBases[CR]+converted(cd);
      const gap=Math.max(0,cap-rate),excess=Math.max(0,rate-cap);
      if(!best||gap<best.gap||gap===best.gap&&spent===best.spent&&excess<best.excess){
        best={gap,excess,spent,rolls:{[CR]:cr,[CD]:cd,[DEF]:def,[DEF+1]:0}};
      }
      if(rate<cap)break;
    }
    if(best.gap===0)break;
  }
  const {rolls}=best;
  for(const disc of config.discs)disc.subs=[];
  for(const k of [CR,DEF,CD].sort((a,b)=>rolls[b]-rolls[a])){
    for(let n=0;n<rolls[k];n++){
      if(!assign(config.discs,k,k===CR?DEF:CR))throw Error('No Armorer stat slot for '+config.id+' / '+k);
    }
  }
  return rolls;
}

// Weights choose how much to spend on a stat. When the flat and percentage
// versions are both available, spend that budget on the stronger legal roll.
// Sharing caps already select an exact mix in shareBudget().
function allocate(config,r,base,priority,data,share){
  const budget=Object.fromEntries(r.sub.map(k=>[k,0])),rolls={...budget};
  const upgrades=new Map();
  if(!share)for(const stat of percentages){
    const flat=stat+1;
    if(r.sub.includes(stat)&&r.sub.includes(flat)&&base.props[stat-1]*data.subBases[stat]>10000*data.subBases[flat]){
      upgrades.set(flat,stat);
    }
  }
  const primary=percentages.find(k=>r.sub.includes(k));
  let total=0;
  // The main flat-stat disc cannot take a flat substat. Put percentage
  // upgrades there first, preserving the other five discs for flat rolls.
  if(share?.fixed&&share.pct){
    const reserved=config.discs.filter(d=>d.mainId===share.flat);
    const otherCapacity=config.discs.reduce((n,d)=>n+(d.mainId===share.flat?0:d.mainId===share.stat?6:7),0);
    const required=Math.max(0,share.cost-otherCapacity);
    while(rolls[share.stat]<required&&assign(reserved,share.stat)){
      rolls[share.stat]++;budget[share.stat]++;total++;
    }
  }
  return count=>{
    while(total<count){
      const order=r.sub.map(k=>[k,priority(k,budget,total)]).filter(([,w])=>w>0).sort((a,b)=>b[1]-a[1]);
      const placed=order.some(([k])=>{
        const stronger=upgrades.get(k);
        let actual=k;
        if(stronger&&assign(config.discs,stronger))actual=stronger;
        else{
          // Leave all five upgrade slots on CR-eligible discs for a
          // high conversion target, using the CR main for other upgrades.
          const prefer=share?(r.sub.includes(AP)&&k===ATK?AP:undefined):
            critConversions[config.id]&&base.values[201]+29*data.subBases[CR]<10000&&k!==CR?CR:primary;
          if(!assign(config.discs,k,prefer))return false;
        }
        budget[k]++;rolls[actual]++;total++;
        return true;
      });
      if(!placed)throw Error('No legal substat slot for '+config.id+' at '+total);
    }
    return {...rolls};
  };
}
function complete(config,r,data){
  const discs=config.discs.map(d=>{
    const subs=d.subs.map(s=>({...s}));
    const excludes=new Set([...r.focus.map(k=>STAT_GROUPS[k]),...r.sub.map(k=>Math.floor(k/100))]);
    if(r.focus.includes('sheerForce')){excludes.add(111);excludes.add(121);}
    if(config.id==='1121')excludes.add(131);
    const spare=Object.keys(data.subBases).map(Number).filter(k=>k!==d.mainId&&!r.sub.includes(k))
      .sort((a,b)=>Number(excludes.has(Math.floor(a/100)))-Number(excludes.has(Math.floor(b/100))));
    while(subs.length<4)subs.push({id:spare.shift(),rolls:1});
    let free=9-subs.reduce((n,s)=>n+s.rolls,0);
    for(let i=0;free>0;i++){
      const s=subs[i%subs.length];
      if(!r.sub.includes(s.id)&&s.rolls<6){s.rolls++;free--;}
    }
    return {...d,subs};
  });
  return {...config,discs};
}

// The goal is the useful input, not the nearest rollable total above it.
// Keep actual totals intact for inspecting and reproducing the six discs.
function comparisonCap(id,share,thresholds,limit,sharp,set){
  if(share)return share;
  if(sharp)return {group:201,cap:Math.round(limit*100),zh:'额外锐暴概率',en:'Laceration chance'};
  if(critConversions[id]){
    const [key,zh,en]=critConversions[id];
    const rule=thresholds.find(entry=>entry.key===key);
    if(!rule||rule.value!==100)throw Error('Check CRIT breakpoint for '+id);
    return {group:201,cap:Math.round(limit*100),zh,en};
  }
  const fields={
    1361:[201,'aftershock-daze-cap','如影满层时的追加失衡','Aftershock Daze at full stacks'],
    1301:[305,'crosshair-attack-share-cap','准星聚焦攻击分享','Crosshair ATK buff'],
    1521:[305,'poison-ignore-defense-cap','毒素无视防御','Poison DEF ignore'],
    1501:[314,'m1-independent-aftershock-crit-cap','异放独立暴击','Independent Abloom CRIT']
  };
  if(!fields[id])return null;
  const [group,key,zh,en]=fields[id],row=thresholds.find(t=>t.key===key);
  if(!row)return null;
  const cap=group===201?Math.round((row.value-(set==='32900'?12:0))*100):group===305?Math.round(row.value*100):row.value;
  return {group,cap,zh,en};
}

// Resolve only documented combinations. Keep all plans available to the editor.
export function equippedPair(build,discs){
  const counts=setCounts(discs);
  const plan=build.sets?.find(p=>counts[p.fourPieceId]>=4);
  return {four:plan?.fourPieceId,two:plan?.twoPieceIds.find(k=>counts[k]>=2)};
}
export function forDiscPlan(build,four){
  if(four==='34400'&&build.id==='1361')return {...build,review:{...build.review,cap:100}};
  // Bloodwing needs a CRIT setup even on a normally Proficiency-based Stunner.
  if(four==='34400'&&build.id==='1511'){
    return {...build,mainStatIds:{...build.mainStatIds,4:[CR,AP]},
      review:{...build.review,sub:[CR,AP,ATK,ATK+1],focus:['anomalyMastery','critRate','anomalyProficiency','atk','impact']},
      effectiveSubstats:{...build.effectiveSubstats,primaryIds:[CR,AP],secondaryIds:[ATK,ATK+1]}};
  }
  return build;
}
// Compare only alternatives that serve the same purpose. An unmodeled
// elemental, PEN or squad bonus must not be given a score of zero.
function rankPair(sample,data){
  const {config,columns,sharp,share,comparison}=sample;
  const {id}=config,[starter,advanced,peak]=columns;
  const score=(kind,...values)=>({kind,values});
  if(sharp){
    if(config.discs[5].setId==='31100')return null;
    return score('sharp',peak.armorer.chance,peak.values[131],advanced.armorer.chance,advanced.values[131]);
  }
  const offense=offenseValue(sample,data);
  if(offense)return score('offense',...offense);
  if(share){
    const {group,cap}=share,hit=starter.targets[group]===cap;
    // A single 4+2 and the same mains must serve all three tiers.
    const stats=[peak.targets[group],advanced.targets[group],starter.targets[group]];
    if(id==='1581')return score('proficiency',...stats,peak.values[312],advanced.values[312]);
    if(id==='1411')return score('mastery',...stats,peak.values[314],-share.cost);
    if(id==='1391')return score('impact',...stats,hit?starter.values[122]:0,-share.cost);
    return score('share',...stats,hit?starter.values[305]:0,-share.cost);
  }
  if(id==='1361')return score('daze',peak.targets[201],advanced.targets[201],starter.targets[201],peak.values[122]);
  if(id==='1631'){
    if(config.discs[5].setId==='31100')return null;
    // At the combat cap, include the 60% CRIT DMG granted by Core F.
    return score('conversion',peak.targets[201],peak.values[121]*(16000+peak.values[211]),advanced.targets[201]);
  }
  if(['1481','1571','1621'].includes(id)){
    return score('stun',peak.targets[201],...(id==='1621'?[peak.values[305]]:[]),
      advanced.targets[201],starter.targets[201],peak.values[305]);
  }
  if(comparison?.group===305)return score('regen',peak.targets[305],peak.values[305]);
  if(id==='1501')return score('mastery',peak.values[314]);
  if(id==='1261'||id==='1171')return score('proficiency',starter.values[312],peak.values[312]);
  return null;
}
function betterPair(candidate,incumbent){
  if(!candidate||candidate.kind!==incumbent?.kind)return false;
  const i=candidate.values.findIndex((value,i)=>value!==incumbent.values[i]);
  return i>=0&&candidate.values[i]>incumbent.values[i];
}
export function samples(build,agent,profile,equipment,data,cinema=0,rank=1,selection={}){
  const plan=build.sets.find(p=>p.fourPieceId===selection.four)||
    build.sets.find(p=>p.fourPieceId===build.featuredFourPieceId)||build.sets[0];
  const pinned=plan.fourPieceId===selection.four&&plan.twoPieceIds.includes(selection.two);
  const model=forDiscPlan(build,plan.fourPieceId);
  const options=[];
  // The four-piece defines the team or playstyle. Optimize the pair and
  // supporting mains within that route, respecting explicit user choices.
  const flexible=sharing[model.id]&&!build.alternativeId&&!['1411','1581'].includes(model.id);
  const mains=flexible?model.mainStatIds[6]:model.mainStatIds[6].slice(0,1);
  for(const two of pinned&&!selection.compare?[selection.two]:plan.twoPieceIds){
    let chosen=null;
    for(const six of mains){
      const input={...model,featuredFourPieceId:plan.fourPieceId,sets:[{...plan,twoPieceIds:[two]}],
        mainStatIds:{...model.mainStatIds,6:[six]}};
      const result=samplePlan(input,agent,profile,equipment,data,cinema,rank);
      result.rating=rankPair(result,data);
      if(!chosen||betterPair(result.rating,chosen.rating))chosen=result;
    }
    options.push(chosen);
  }
  let automatic=options[0];
  for(const current of options.slice(1))if(betterPair(current.rating,automatic.rating))automatic=current;
  const selected=pinned?options.find(x=>x.config.discs[5].setId===selection.two):automatic;
  return {...selected,plan,model,pinned,automatic:automatic.config.discs[5].setId,options};
}
function samplePlan(build,agent,profile,equipment,data,cinema,rank){
  const id=String(build.id),r=build.review;
  const config=newConfiguration(id,build,equipment,data);
  config.cinema=cinema;
  config.refinement=rank||1;
  if(!rank)config.weaponId='';
  let base=calculatePanel(config,data);
  const adjusted=resolveGraduation(agent,profile,equipment,cinema,rank,{...config,initialDefense:base.values[131]});
  const weapon=rank?r.critEngine?.[rank-1]||0:0;
  const mind=Object.entries(r.critCinema||{}).reduce((sum,[min,delta])=>sum+(cinema>=Number(min)?delta:0),0);
  const sharp=data.agents[id].ProfessionType==='Armorer';
  let share=shareBudget(config,adjusted.thresholds,base,data);
  const disc=config.discs[3];
  if(share?.missing&&['1131','1151'].includes(id)&&build.mainStatIds[4].includes(ATK)){
    disc.mainId=ATK;
    base=calculatePanel(config,data);
    share=shareBudget(config,adjusted.thresholds,base,data);
  }
  // Critical windows used by the selected route, excluded from the static panel.
  const extra=id==='1341'?Math.floor(share.value/1000)*1.4*(cinema>=6?1.25:1):
    id==='1311'&&cinema===6?80:id==='1131'?15:id==='1351'&&cinema>=1?10:0;
  const limit=sharp||profile.coreCritShare ? adjusted.rows.find(row=>row.key==='critRate')?.min:
    Number(((r.cap??100)-weapon-mind-extra).toFixed(4));
  // The weapon's advanced stat is already in base. Switch slot 4 if combat bonuses
  // leave too little room for CRIT Rate, or if CRIT DMG leaves the build starved.
  if(!sharp&&r.sub.includes(CR)&&r.sub.includes(CD)&&[CR,CD].includes(disc.mainId)){
    const room=limit-base.values[201]/100;
    if(disc.mainId===CR&&room<9.6&&build.mainStatIds[4].includes(CD))disc.mainId=CD;
    else if(disc.mainId===CD&&room>58&&build.mainStatIds[4].includes(CR))disc.mainId=CR;
    if(disc.mainId!==build.mainStatIds[4][0])base=calculatePanel(config,data);
  }
  const comparison=comparisonCap(id,share,adjusted.thresholds,limit,sharp,config.discs[0].setId);
  const window=critWindow(config,base,limit,r,share,data);
  const byDefense=new Map();
  const critAtDefense=defense=>{
    if(!byDefense.has(defense))byDefense.set(defense,resolveGraduation(agent,profile,equipment,cinema,rank,
      {...config,initialDefense:defense}).rows.find(row=>row.key==='critRate'));
    return byDefense.get(defense);
  };
  // If finishing the second check costs more than 72% of Peak, reserve
  // enough earlier CRIT rolls to keep DEF from dropping in the last column.
  const peakDef=sharp?assignSharp(config,base,critAtDefense,stages.at(-1)[3],data)[DEF]:null;
  const allocateRolls=budget=>allocate(config,r,base,distribution(config,r,base,limit,data,budget,window),data,budget);
  const accumulate=!sharp&&!share&&allocateRolls(null);
  const fill=count=>{
    if(accumulate)return accumulate(count);
    if(sharp)return assignSharp(config,base,critAtDefense,count,data,peakDef);
    // A cheaper tier may need a different mix of flat and percentage rolls.
    // Build it independently so it need not inherit the Peak rounding choice.
    const budget=count===stages.at(-1)[3]?share:shareBudget(config,adjusted.thresholds,base,data,count);
    for(const disc of config.discs)disc.subs=[];
    return allocateRolls(budget)(count);
  };
  const tiers=stages.map(([,,,count])=>{
    const rolls=fill(count);
    return {rolls,sample:complete(config,r,data)};
  });
  let previousRolls=null;
  const columns=stages.map(([key,zh,en,count],i)=>{
    const {rolls,sample}=tiers[i];
    if(window)optimizeRolls(sample,rolls,window,data,base,share,previousRolls,tiers);
    previousRolls=rolls;
    const panel=calculatePanel(sample,data);
    const targets={...panel.values};
    if(window)targets[201]=Math.min(targets[201],10000-window.rate);
    if(comparison&&!sharp)targets[comparison.group]=Math.min(targets[comparison.group],comparison.cap);
    const column={key,zh,en,count,config:sample,rolls,targets,...panel};
    if(sharp){
      const crit=critAtDefense(panel.values[131]);
      const {rate,chance,cap}=armorerCombat(panel,crit);
      targets[201]=Math.min(panel.values[201],cap);
      column.armorer={
        combatRate:rate,crit,cap,chance,
        conversion:Math.floor(panel.values[211]*data.agents[id].initialCritDamageToRate/100)
      };
    }
    return column;
  });
  // CRIT DMG is already credited through CRIT Rate. Neither it nor fixed
  // Laceration DMG is an independent farming requirement for Armorers.
  const focus=sharp?r.focus.filter(key=>key!=='critDmg'):r.focus;
  if(sharp)comparison.cap=columns[1].armorer.cap;
  return {columns,limit:columns[1].armorer?.crit.min??limit,sharp,share,comparison,window,focus,sub:r.sub,config:columns[1].config};
}
// Match the route used by disc scoring, while leaving the player's equipped discs untouched.
export function benchmarkBuild(build,route){
  const id=String(build.id);
  if(['1071','1351'].includes(id)&&route==='anomaly'){
    return {...build,mainStatIds:{...build.mainStatIds,4:[AP]},
      review:{...build.review,sub:[AP,ATK,ATK+1,23203],
        focus:['impact','anomalyProficiency','anomalyMastery','atk']}};
  }
  if(id==='1121'&&build.alternativeId==='damage-dealer'){
    return {...build,review:{...build.review,sub:[CR,CD,ATK,ATK+1],focus:['atk','critRate','critDmg','def']}};
  }
  if(id==='1611'&&build.alternativeId==='rina-pen-ratio'){
    return {...build,review:{...build.review,focus:[...build.review.focus,'penRatio']}};
  }
  return build;
}
// The benchmark keeps the tier's legal main stats and rolls. For custom gear
// swap in the actual sets by slot, never an inferred or missing 4pc/2pc.
// Mechanic breakpoints use the equipped panel, independently of the sample.
function tierReference(c,sample,index,profile,resolved,data,current){
  const column=sample.columns[index],original=column.config;
  const four=fourPiece(current.counts),originalFour=fourPiece(column.counts);
  const sameSets=Object.keys({...column.counts,...current.counts}).every(k=>column.counts[k]===current.counts[k]);
  const custom=!sameSets||String(original.weaponId)!==String(c.weaponId)||
    Boolean(c.weaponId&&(original.weaponLevel!==c.weaponLevel||original.weaponBreak!==c.weaponBreak));
  const raw=custom?calculatePanel({...original,weaponId:c.weaponId,weaponLevel:c.weaponLevel,
    weaponBreak:c.weaponBreak,refinement:c.refinement,discs:original.discs.map(d=>{
      const equipped=c.discs.find(x=>x.slot===d.slot);
      return {...d,setId:equipped&&!equipped.absent&&!equipped.unsupported?String(equipped.setId||''):''};
    })},data).values:column.values;
  const targets={...raw};
  const passive=passiveSetCrit(four,current.values[131]);
  const resolvedCrit=resolved.rows.find(row=>row.key==='critRate');
  const comparison=sample.comparison;
  let cap=column.armorer?.cap??comparison?.cap;
  if(sample.window){
    const role=data.agents[c.id].ProfessionType;
    const oldBonus=windowSetCrit(originalFour,role);
    const unchanged=originalFour===four;
    // Do not assume Burn, Freeze, Veil or stacks when a new set is tried.
    const rate=sample.window.rate+(passive-(unchanged?0:oldBonus))*100;
    targets[201]=Math.min(raw[201],Math.max(0,10000-rate));
  }
  if(comparison){
    const group=comparison.group;
    if(group===201){
      if(sample.sharp||c.id==='1631'||profile.coreCritShare)cap=Math.round(resolvedCrit.min*100);
      else if(c.id==='1361')cap=(90-(four==='32900'?12:passive))*100;
    }
    const achieved=column.targets[group]===(column.armorer?.cap??comparison.cap);
    // Do not grade a different DEF tier against the sample's Thorned Rose
    // buff, even when the player and the example have the same set names.
    const requireCap=group===201&&(achieved||index===stages.length-1&&
      (custom||column.armorer&&cap!==column.armorer.cap));
    targets[group]=requireCap?cap:Math.min(raw[group],cap);
  }
  return {targets,cap,custom,four,resolvedCrit};
}
export function resolveBuildGoals(c,agent,profile,equipment,data,tier,build,panel=null){
  const idx=stages.findIndex(([k])=>k===tier);
  if(idx<0||!build?.review||!profile?.stats)return resolveTargets(c,agent,profile,equipment,data,tier);
  if(!panel&&validateConfiguration(c,data).length)return {rows:[],thresholds:[],invalid:true};
  const current=panel||calculatePanel(c,data);
  const rank=String(equipment.agents[c.id]?.signatureEngineId)===String(c.weaponId)?c.refinement:0;
  const pair=equippedPair(build,c.discs);
  const sample=samples(benchmarkBuild(build,c.route),agent,profile,equipment,data,c.cinema,rank,pair);
  const resolved=resolveGraduation(agent,profile,equipment,c.cinema,rank,{...c,initialDefense:current.values[131]});
  const {targets,cap,custom,four,resolvedCrit}=tierReference(c,sample,idx,profile,resolved,data,current);
  const engine=equipment.engines[c.weaponId],sets=Object.entries(current.counts).sort((a,b)=>b[1]-a[1]);
  const setText=en=>sets.map(([id,n])=>n+'× '+equipment.discs[id][en?'nameEn':'name']).join(' + ');
  const reference=custom?
    ['本档沿用图鉴主副词条，按当前套装和音擎重算。','The tier keeps the archive main stats and rolls, recalculated with your sets and W-Engine. ']:
    ['本档使用图鉴主副词条。','This tier uses the archive main stats and rolls. '];
  const rows=sample.focus.map(key=>{
    const group=STAT_GROUPS[key],targetRaw=targets[group],property=data.properties[group];
    const target=targetRaw/(property.percent?100:property.divisor||1);
    const hit=group===sample.comparison?.group&&targetRaw===cap;
    const lucy=key==='atk'&&c.id==='1151',trigger=key==='critRate'&&c.id==='1361',zhao=key==='hp'&&c.id==='1341';
    const active=c.core===6||lucy;
    const [hint,hintEn]=!hit?['','']:({
      '1151':['按基础特殊技 12 级及当前影画计算加油增益。','Cheer On! assumes base Special Attack Lv. 12 plus the selected Mindscape. '],
      '1341':['需激活额外能力，并处于以太帷幕中。','Requires the Additional Ability and an Ether Veil. '],
      ...(sample.sharp?{[c.id]:[resolvedCrit.note,resolvedCrit.noteEn+' ']}:{}),
      '1621':['按浸染或净化后对应属性及风属性伤害的分享上限计算。','Applies to matching and Wind damage after Contamination or Cleanse. '],
      '1631':['实战暴击率达到 100% 且激活额外能力时，可获得 850 点攻击力。','With the Additional Ability active, 100% combat CRIT Rate grants 850 ATK. '],
      '1361':four!=='32900'?['需激活额外能力，追加攻击在实战暴击率 90% 时达到失衡加成上限。','With the Additional Ability, Aftershock Daze caps at 90% combat CRIT Rate. ']:['需激活额外能力，如影相随四件叠满后，追加攻击按实战暴击率 90% 计算。','Requires the Additional Ability and full 4pc Shadow Harmony stacks for 90% combat CRIT Rate on Aftershocks. '],
      '1581':['个人攻击参考。仅在三异常队且额外能力生效时，攻击分享达到 1,600。','Personal ATK benchmark. The 1,600 buff requires three Anomaly Agents and the Additional Ability. ']
    }[c.id]||[sample.comparison.zh+'的面板门槛，超出部分不计入本项要求。',sample.comparison.en+' stat threshold. Excess stats are optional. ']);
    return {key,group,label:statLabels[key][0],targetRaw,target,min:target,unit:property.percent?'%':'',
      selected:true,active,applicable:true,requirement:null,referenceOnly:false,scope:'initial',panelContext:'initial',
      ...(hit&&c.id==='1581'?{capCheck:'remielle-three-anomaly'}:hit&&c.id==='1631'?{capCheck:'extra-ability'}:{}),
      requiresAdditionalAbility:trigger||zhao,coreIndependent:lucy,comparable:active,planning:active,
      corePending:c.core!==6&&!lucy,bound:hit?'mechanic-threshold':'reference',evaluatedCore:6,
      configurationNote:hint+reference[0]+[engine?.name||'空音擎',setText(false)].filter(Boolean).join(' · '),
      configurationNoteEn:hintEn+reference[1]+[engine?.nameEn||'no W-Engine',setText(true)].filter(Boolean).join(' · ')};
  });
  return {...resolved,rows,custom,critRequirement:sample.sharp?resolvedCrit:null};
}

export const goalTiers=[...stages,['usable','能用','Usable'],['small','攻略下限','Guide min'],['large','攻略上沿','Guide max']];
export const validTier=tier=>goalTiers.some(([id])=>id===tier);
