import {bossMapURL} from './darkwater-author-data.js?v=20261212-planner-1';

export const bossRewardTitle=['赭石碎片怪（候选）','Hematite Shard candidates'];
export const bossGroups={
  boss_reward:bossRewardTitle,
  boss_encounter:['首领与强敌','Bosses & elites'],
  boss_contract:['委托目标','Contract targets'],
  gem_enemy:['拟态单质目标','Mimic Substance targets']
};
export const investmentCondition=[
  '高危调查时向大富豪投资至少 50 万齿轮硬币，击败敌人或开箱有机会获得赭石碎片。',
  'Invest at least 500,000 Gear Coins with the Tycoon Investor in a High-Risk Investigation for a chance to find Hematite Shards from enemies or containers.'
];
export const shardDropStatus=['可能刷怪，碎片不保证掉落。','Spawns and shard drops vary by run.'];

function bossSourceLink(point, language) {
  if (!/^https:\/\/www\.bilibili\.com\/video\/BV[A-Za-z0-9]{10}\/(?:\?t=\d+)?$/.test(point.sourceUrl || '')) return null;
  const a=document.createElement('a');
  a.className='boss-source-link';
  a.href=point.sourceUrl;
  a.target='_blank';
  a.rel='noopener noreferrer';
  a.textContent=(language==='en' ? point.sourceLabelEn || 'Watch the guide' : point.sourceLabel || '查看实战攻略')+' ↗';
  return a;
}

export function battleEvidence(point, language) {
  const en = language === 'en';
  const wrap = document.createElement('div');
  wrap.className = 'poi-battle-evidence';
  if (point.variants?.length) {
    const details = document.createElement('details');
    const title = document.createElement('summary');
    title.textContent = en ? 'Possible enemies · one appears per encounter' : '可能出现的敌人 · 每次一名';
    const list = document.createElement('ul');
    for (const enemy of point.variants) {
      const item = document.createElement('li');
      item.textContent = en ? enemy.nameEn : enemy.name;
      list.append(item);
    }
    details.append(title, list);
    const note = document.createElement('p');
    note.textContent = en ? 'Hematite Shards are allocated separately for each run.' : '赭石碎片另按当局分配，击败单质目标不保证获得碎片。';
    wrap.append(details,note);
  }
  if (point.authorMarker === 'kelzero-f3-01') {
    const link = document.createElement('a');
    link.className = 'boss-source-link';
    const onTactical = Boolean(document.getElementById('tactical-tools'));
    link.href = (onTactical ? '' : './darkwater-tactical.html?floor=3&point=shard%3A173200148') + '#kelzero-f3-01';
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '52'); svg.setAttribute('height', '36');
    svg.setAttribute('viewBox', '2267 622 56 44');
    svg.setAttribute('aria-hidden', 'true');
    const source = document.createElementNS(ns, 'image');
    source.setAttribute('href', bossMapURL);
    source.setAttribute('width', '2658'); source.setAttribute('height', '1676');
    svg.append(source);
    link.append(svg, document.createTextNode(en ? 'KELZERO · Manor boss with downgrade arrows' : 'KELZERO 原图 · 庄园首领与降阶箭头'));
    wrap.append(link);
  }
  for (const source of [point, ...(point.sourceLinks || [])]) {
    const link = bossSourceLink(source, language);
    if (link) {
      const row = document.createElement('div');
      row.append(link);
      wrap.append(row);
    }
  }
  return wrap.childElementCount ? wrap : null;
}

export function rallyContainerHint(language){
  const row=document.createElement('div');row.className='boss-rally-hint';
  const icon=new Image(32,32);icon.src='assets/map-symbols/PointIconGem.png';icon.alt='';
  const caption=document.createElement('span');
  caption.textContent=language==='en'?'In Rally mode, this icon appears on the in-game map when a defeated enemy’s Reverb Vessel contains shards. Among searchable containers, only Electronic Strongboxes can hold shards.':
    '拉力调查中，这个游戏内图标表示被击败敌人的残响容器里确有赭石碎片。搜箱时，只有电子保险箱可能含有碎片。';
  row.append(icon,caption);return row;
}
