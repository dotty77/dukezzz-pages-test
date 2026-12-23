// Only reason codes cross the iframe boundary. All visible text is local.
export function failureText(reason,t){
  switch(reason){
    case 'section':return t('分图不可用，请重选','Section unavailable. Pick another.');
    case 'missing':return t('标记已失效，请重选','Marker unavailable. Pick another.');
    case 'deleted':return t('标记已删除，未找到安全落点','Pin removed. No safe landing.');
    case 'hidden':return t('标记已隐藏，请先恢复显示','Marker hidden. Show it first.');
    case 'position':return t('标记缺少位置或高度','Marker position or height missing.');
    case 'floor':return t('附近没有同层落脚点','No walkable ground on this level.');
    case 'lift':return t('站台落点不可用','Lift landing unavailable.');
    case 'timeout':return t('定位超时，点击重试','Timed out. Tap to retry.');
    case 'network':return t('分图数据加载失败，点击重试','Map data unavailable. Tap to retry.');
    default:return t('未找到安全落点，请重选','No safe landing. Try another marker.');
  }
}

export function pointIssue(point,hidden,key){
  if(!point)return key?.startsWith('personal:')?'deleted':'missing';
  if(hidden(point))return 'hidden';
  if(point.position?.length!==3||!point.position.every(Number.isFinite))return 'position';
  return null;
}

// Lift shafts and pipes can require an offset to their walkable apron.
// Measure the horizontal gap to the symbol, excluding flight altitude.
export function landingNote(point,position,t){
  const gap=Math.hypot(position[0]-point.position[0],position[2]-point.position[2]);
  if(gap<.05)return t('标记处','At marker');
  return t('距标记 '+gap.toFixed(1)+' 米',gap.toFixed(1)+' m from marker');
}
