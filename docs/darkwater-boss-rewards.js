export const bossRewardTitle=['赭石碎片怪（候选）','Hematite Shard candidates'];
export const bossGroups={
  boss_reward:bossRewardTitle,
  boss_encounter:['首领与强敌','Bosses & elites'],
  boss_contract:['委托目标','Contract targets']
};
export const investmentCondition=[
  '高危调查时向大富豪投资至少 50 万齿轮硬币，击败敌人或开箱有机会获得赭石碎片。',
  'Invest at least 500,000 Gear Coins with the Tycoon Investor in a High-Risk Investigation for a chance to find Hematite Shards from enemies or containers.'
];
export const shardDropStatus=['可能刷怪，碎片不保证掉落。','Spawns and shard drops vary by run.'];

export function bossSourceLink(point, language) {
  if (!/^https:\/\/www\.bilibili\.com\/video\/BV[A-Za-z0-9]{10}\/(?:\?t=\d+)?$/.test(point.sourceUrl || '')) return null;
  const a=document.createElement('a');
  a.className='boss-source-link';
  a.href=point.sourceUrl;
  a.target='_blank';
  a.rel='noopener noreferrer';
  a.textContent=(language==='en' ? point.sourceLabelEn || 'Watch the guide' : point.sourceLabel || '查看实战攻略')+' ↗';
  return a;
}

export function rallyContainerHint(language){
  const row=document.createElement('div');row.className='boss-rally-hint';
  const icon=new Image(32,32);icon.src='assets/map-symbols/PointIconGem.png';icon.alt='';
  const caption=document.createElement('span');
  caption.textContent=language==='en'?'In Rally mode, look for this icon on the in-game map. It marks a defeated enemy’s Reverb Vessel containing shards.':
    '拉力模式下，击败敌人后认准游戏地图上的这个图标。它表示残响容器里有碎片。';
  row.append(icon,caption);return row;
}
