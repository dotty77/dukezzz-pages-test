// Equipment-only comparison of normal, critical hits at the selected combat
// window. Rates and CRIT DMG are in hundredths of a percentage point. Team
// buffs and temporary changes to ATK or Sheer Force are outside this model.
const RATE=20103,DAMAGE=21103,HEALTH=11102,ATTACK=12102;

// Allow every eligible slot to start with one copy of a desired substat.
// A line consumes no upgrades until its second copy. For the three changing
// stats, the first copies leave a slot for filler on every disc.
function distribute(discs,counts,data,rupture){
  const active=Object.keys(counts).map(Number).filter(id=>counts[id]>0);
  const slots=discs.map(d=>({main:d.mainId,lines:[],free:5}));
  const pending=[];
  for(const id of active.sort((a,b)=>counts[b]-counts[a])){
    const choices=slots.filter(s=>s.main!==id).sort((a,b)=>a.lines.length-b.lines.length);
    const seeds=choices.slice(0,counts[id]);
    for(const s of seeds)s.lines.push({id,rolls:1});
    if(counts[id]>seeds.length)pending.push({id,slots:seeds,extra:counts[id]-seeds.length});
  }
  // Fill discs without spare lines first, then spread the upgrades. When a
  // slot is full, an earlier upgrade can move to another eligible disc.
  pending.sort((a,b)=>a.slots.length-b.slots.length);
  function upgrade(job,seen){
    const choices=job.slots.filter(s=>!seen.has(s)).sort((a,b)=>
      Number(b.lines.length===4)-Number(a.lines.length===4)||b.free-a.free);
    for(const s of choices){
      seen.add(s);
      if(!s.free){
        const prev=s.lines.find(line=>line.rolls>1&&line.id!==job.id&&
          upgrade(pending.find(q=>q.id===line.id),seen));
        if(!prev)continue;
        prev.rolls--;
      }else s.free--;
      s.lines.find(line=>line.id===job.id).rolls++;
      return true;
    }
    return false;
  }
  for(const job of pending){
    for(let k=0;k<job.extra;k++)if(!upgrade(job,new Set()))return false;
  }
  const filler=Object.keys(data.subBases).map(Number).filter(id=>
    !(id in counts)&&(!rupture||id!==ATTACK&&id!==ATTACK+1));
  for(const s of slots){
    const first=s.lines.length;
    if(s.free&&first===4)return false;
    for(const id of filler){
      if(s.lines.length===4)break;
      if(s.main===id)continue;
      s.lines.push({id,rolls:1});
    }
    if(s.lines.length!==4)return false;
    for(let k=0;k<s.free;k++)s.lines[first+k%(4-first)].rolls++;
  }
  discs.forEach((d,i)=>{d.subs=slots[i].lines;});
  return true;
}

// The input is a complete six-disc sample. The old distribution allocates
// support caps and utility rolls. Optimize only the remaining budget for
// those kits. Attack, Rupture and Miyabi can also trade power for CRIT.
export function optimizeRolls(config,rolls,window,data,base,share,previousRolls=null,tiers=null){
  const {id,discs}=config;
  const profession=data.agents[id].ProfessionType;
  const rupture=profession==='Rupture';
  const joint=!share&&(rupture||profession==='Attack'||id==='1091');
  const power=rupture?HEALTH:ATTACK;
  const steps=data.subBases,p=base.props;
  const room=k=>6*discs.filter(d=>d.mainId!==k).length;
  const minRate=previousRolls?.[RATE]||0,minDamage=previousRolls?.[DAMAGE]||0;
  const minPower=joint?(previousRolls?.[power]||0):0;
  const rate0=base.values[201]+window.rate,damage0=base.values[211]+window.damage;
  const first=Math.max(minRate,Math.ceil((window.minimum-rate0)/steps[RATE]));
  // A small overcap may be better than discarding the entire final CRIT roll.
  const last=Math.min(room(RATE),Math.max(0,Math.ceil((10000-rate0)/steps[RATE])));
  const damageRoom=room(DAMAGE);
  const roomPower=joint?room(power):0;
  function candidates(old){
    const oldPower=joint?old[power]:0;
    const count=oldPower+old[RATE]+old[DAMAGE];
    const choices=[];
    // For these Lv. 60 routes a percentage roll beats a flat roll.
    // Preserve any existing flat lines and the fixed utility budget.
    function scale(n){
      if(!joint)return 1;
      const pct=(p[power]||0)+n*steps[power],raw=p[power-1];
      const flat=(p[power+1]||0)+old[power+1]*steps[power+1];
      return rupture?base.values[123]-Math.floor(base.values[111]/10)
        +Math.floor((raw+Math.ceil(raw*pct/10000)+flat)/10)
        :Math.floor(raw*(10000+pct)/10000)+flat;
    }
    const multiplier=(cr,cd)=>1e8+Math.min(rate0+cr*steps[RATE],10000)*(damage0+cd*steps[DAMAGE]);
    const baseline=scale(oldPower)*multiplier(old[RATE],old[DAMAGE]);
    const cap=Math.min(roomPower,count-minRate-minDamage);
    for(let n=minPower;n<=cap;n++){
      const powerValue=scale(n),remaining=count-n;
      const stop=Math.min(last,remaining-minDamage);
      for(let cr=Math.max(first,remaining-damageRoom);cr<=stop;cr++){
        const cd=remaining-cr,score=powerValue*multiplier(cr,cd);
        if(score>=baseline)choices.push({score,n,cr,cd});
      }
    }
    return choices.sort((a,b)=>b.score-a.score||b.cr-a.cr);
  }

  // Optimize Peak first, subject to a feasible lower-tier path that never
  // scores below the old allocations. Otherwise low-budget ATK-heavy splits
  // can force a weaker Peak, or a Peak-first choice can starve Starter.
  const start=joint&&tiers?tiers.findIndex(t=>t.rolls===rolls):-1;
  const options=start<0?[candidates(rolls)]:tiers.slice(start).map(t=>candidates(t.rolls));
  function choose(index,ceiling){
    for(const row of options[index]){
      if(ceiling&&(row.n>ceiling.n||row.cr>ceiling.cr||row.cd>ceiling.cd))continue;
      if(index===0)return row;
      const lower=choose(index-1,row);
      if(lower)return lower;
    }
  }
  const best=choose(options.length-1);
  if(!best||best.cr===rolls[RATE]&&best.cd===rolls[DAMAGE])return;
  const counts={...rolls,[RATE]:best.cr,[DAMAGE]:best.cd};
  if(joint)counts[power]=best.n;
  if(distribute(discs,counts,data,rupture))Object.assign(rolls,counts);
}
