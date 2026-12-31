// Compare within one agent, four-piece set, Mindscape, engine and route.
// Scores use the equipped panel and the declared combat CRIT window only.
// A null result leaves other roles, utility, elemental DMG, PEN and any
// unmodeled two-piece effects outside this comparison.
export function offenseValue(sample,data){
  const {config,columns,window,share}=sample;
  if(!window||share)return null;
  const role=data.agents[config.id].ProfessionType;
  const rupture=role==='Rupture';
  if(!rupture&&role!=='Attack'&&config.id!=='1091')return null;

  // samplePlan builds four pieces followed by two. The panel has already
  // applied this set once, including HP and ATK conversion to Sheer Force.
  const pair=config.discs[5].setId;
  const stats=Object.keys(data.setProps[pair]||{});
  if(!stats.length||!stats.every(k=>k==='20103'||k==='21103'||k==='12102'||rupture&&k==='11102'))return null;

  // Lexicographic priority: Peak, Advanced, Starter. Keep both CRIT stats
  // in hundredths of a percent to avoid rounding away small differences.
  const scores=[];
  for(let i=columns.length-1;i>=0;i--){
    const {values}=columns[i];
    const rate=values[201]+window.rate;
    if(rate<window.minimum)return null;
    const damage=values[211]+window.damage;
    scores.push(values[rupture?123:121]*(1e8+Math.min(10000,rate)*damage));
  }
  return scores;
}
