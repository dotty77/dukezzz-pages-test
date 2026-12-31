// Some personal goals also cap a team effect. Only the latter requires teammates.
function personalNote(row,check){
  if(row.capCheck==='remielle-three-anomaly'){
    const rate=check?.sharePercent;
    if(rate){
      const atk=row.target.toLocaleString('en-US'),bonus=row.target*rate/100;
      return [`当前按个人攻击力比较。本队可分享 ${rate}% 初始攻击力，${atk} 点对应全队各提升 ${bonus} 点攻击力。`,
        `Personal ATK target. This squad shares ${rate}% of initial ATK, so ${atk} ATK grants each Agent ${bonus} ATK.`];
    }
    return ['当前仅比较个人攻击力，不按三异常队的分享上限判定。','Only personal ATK is compared. The three-Anomaly buff cap does not apply to this comparison.'];
  }
  return ['当前仅比较个人暴击率，不计入额外能力的攻击加成。','Only personal CRIT Rate is compared. The Additional Ability’s ATK bonus is excluded.'];
}

/** Personal planning leaves teammates unspecified; it is not a solo-combat
 * simulation. Only explicitly reviewed exclusions can remove a target.
 */
export function applyPlanningScope({scope='team',rows=[],context={}}={}){
  const planningScope=scope==='solo'?'solo':'team',exclusions=new Map();
  for(const entry of context.excludedTargets||[]){
    const key=typeof entry==='string'?entry:entry?.key;
    if(key!=null)exclusions.set(String(key),typeof entry==='string'?{}:entry);
  }
  for(const key of context.excludedTargetKeys||[])if(!exclusions.has(String(key)))exclusions.set(String(key),{});
  const mapped=rows.map(row=>{
    const next={...row};
    // A fresh team evaluation must also clear a prior personal annotation.
    delete next.scopeExcluded;delete next.scopeExclusionReason;delete next.scopeExclusionSource;
    if(row.capCheck){
      const check=planningScope==='team'?context.checks?.find(c=>c.id===row.capCheck):null;
      if(check?.status==='met'){
        next.bound='mechanic-threshold';
        if(row.bound==='reference'){delete next.note;delete next.noteEn;}
      }else{
        next.bound='reference';
        [next.note,next.noteEn]=personalNote(row,check);
      }
    }
    // New build tiers can introduce a conditional cap that is absent from the old guide.
    const needsTeam=row.requiresAdditionalAbility&&
      context.checks?.find(check=>check.id==='extra-ability')?.status!=='met';
    if(row.requiresAdditionalAbility)next.contextBlocked=planningScope==='team'&&needsTeam;
    const exclusion=planningScope==='solo'?(exclusions.get(String(row.key))||
      (needsTeam?{reason:'该门槛需先确认额外能力的配队条件。'}:undefined)):undefined;
    if(exclusion){
      next.scopeExcluded=true;
      next.scopeExclusionReason=exclusion.reason||'该目标依赖本次未绑定的特定队伍条件，个人配装中单列参考。';
      if(exclusion.source)next.scopeExclusionSource=exclusion.source;
    }
    return next;
  });
  return {scope:planningScope,rows:mapped,excludedRows:mapped.filter(row=>row.scopeExcluded)};
}
