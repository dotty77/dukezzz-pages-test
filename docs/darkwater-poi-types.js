import {bossGroups} from './darkwater-boss-rewards.js?v=20261212-planner-1';

export const groups = {
  spawn:['出生点','Spawns'], exit:['撤离点','Exits'], power:['电闸','Power switches'],
  portal:['传送','Portals'], elevator:['电梯','Elevators'], door:['门禁','Doors'], container:['容器','Containers'],
  facility:['设施与事件','Facilities & events'], ...bossGroups,
  alert:['警戒区','Alert zones'], burn:['燃烧区','Burn zones']
};
export const filterSections = {
  travel: {title:['通行','Navigation'], kinds:['spawn','exit','elevator','portal','power','door']},
  loot: {title:['搜集','Loot & facilities'], kinds:['container','facility']},
  combat: {title:['战斗','Combat'], kinds:Object.keys(bossGroups)},
  hazards: {title:['危险区','Hazards'], kinds:['alert','burn']}
};
export const containerIcons = {'电子保险箱':'electronic','机械保险箱':'mechanical','公文包':'briefcase','武备箱':'gear','古怪卜卜箱':'dw_spooky'};
export const extraTypes = window.DUKEMapSymbols.darkwaterTypes;
const labelsFor = kind => Object.fromEntries(Object.entries(extraTypes)
  .filter(([,v])=>v[3]===kind).map(([k,v])=>[k,v.slice(0,2)]));
export const facilityTypes = labelsFor('facility'), extraBoxes = labelsFor('container');
export const boxTypes = {
  electronic:['电子保险箱','Electronic strongboxes'], mechanical:['机械保险箱','Mechanical strongboxes'],
  briefcase:['公文包','Briefcases'], gear:['武备箱','Gear Box'],
  data_chassis:['数据机箱','Data Chassis'], server_rack:['存盘机柜','Server Rack'],
  dw_spooky:['古怪卜卜箱','Spooky boxes'], ...extraBoxes, container:['其他容器','Other containers']
};
export const doorTypes = {reader:['刷卡处','Card readers'],keyed:['刷卡器关联门','Doors linked to card readers'],breakable:['可破坏门','Destructible doors'],other:['其他门与通道','Other doors and passages']};

export const subtypeLabels={container:boxTypes,facility:facilityTypes,door:doorTypes};
export function pointSubtype(point) {
  if (point.kind==='door') return point.doorSubtype || 'other';
  return point.type;
}
