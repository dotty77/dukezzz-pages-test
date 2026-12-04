export const bossRewardTitle=['赭石碎片 · 首领奖励候选','Hematite Shards · Boss reward candidates'];
export const investmentCondition=[
  '高危调查投资 50 万齿轮硬币及以上时，消灭敌人或开启容器有概率获得赭石碎片。',
  'After investing at least 500,000 Gear Coins in a high-risk investigation, defeating enemies or opening containers can yield Hematite Shards.'
];
export const shardDropStatus=['该首领的赭石碎片掉落待实测。','Hematite Shard drops from this boss await in-game verification.'];

export function rallyContainerHint(language){
  const row=document.createElement('div');row.className='boss-rally-hint';
  const icon=new Image(32,32);icon.src='assets/map-symbols/PointIconGem.png';icon.alt='';
  const caption=document.createElement('span');
  caption.textContent=language==='en'?'In Rally Exploration Mode, this map icon marks a Reverb Vessel that contains Hematite Shards.':
    '拉力模式中，含有赭石碎片的残响容器会在游戏地图上显示此图标。';
  row.append(icon,caption);return row;
}
