// These IDs come from the same equipment catalog as the six discs. A two-piece
// effect counts once per set, even for four, five or six copies.
export function setCounts(discs=[]){
  const counts={};
  for(const d of discs)if(!d.absent&&!d.unsupported&&d.setId){
    const id=String(d.setId);
    if(/^\d+$/.test(id))counts[id]=(counts[id]||0)+1;
  }
  return counts;
}
export const fourPiece=counts=>Object.keys(counts).find(k=>counts[k]>=4)||'';

// Combat bonuses are never part of the equipment panel. Other sets need
// combat events or stacks and are not assumed on a custom loadout.
export function passiveSetCrit(set,defense){
  if(set==='34300')return 12;
  if(set==='34200')return defense>=1800?16:defense>=1000?8:0;
  return 0;
}

// These four bonuses are already included in the archived CRIT windows.
// On changing the set, remove the original window before applying a new one.
export function windowSetCrit(set,role){
  if(['32700','32900','33100'].includes(set))return 12;
  if(set==='33500')return role==='Attack'?20:10;
  return 0;
}

// All raw rates are hundredths of a percentage point. An Armorer gets a
// second check for the portion above 100%, guaranteed from 200% onwards.
export function armorerCombat(panel,crit){
  const cap=Math.round(crit.min*100),rate=panel.values[201]+20000-cap;
  const chance=Math.min(10000,Math.max(0,rate-10000));
  return {rate,chance,cap,crit};
}
