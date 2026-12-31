const {carryBuildState,loadTrainingUI,loadBundledGear}=(()=>{
// The URL is authoritative on reload and on shared links, including hash-only navigation.
const tiers=['starter','advanced','peak'];
const selectionKeys=['cinema','rank','tier','gains','playstyle','four','two'];
const remembered=new Map();
function buildState(id){
  const query=new URLSearchParams(location.hash.slice(1));
  const own=query.get('agent')===String(id);
  if(own)remembered.set(String(id),query);
  const pick=(name,max,fallback)=>{
    const raw=query.get(name);
    return own&&/^\d$/.test(raw)&&Number(raw)<=max?Number(raw):fallback;
  };
  const index=own?tiers.indexOf(query.get('tier')):-1;
  const setId=key=>own&&/^\d{5}$/.test(query.get(key))?query.get(key):'';
  return {four:setId('four'),two:setId('two'),cinema:pick('cinema',6,0),rank:pick('rank',5,1),stage:index<0?1:index,
    delta:own&&query.get('gains')==='1',alt:own&&query.get('playstyle')==='alt'};
}
function syncBuildState(id,state){
  const params=new URLSearchParams(location.hash.slice(1));
  if(params.get('agent')!==String(id))return;
  const values=[state.cinema,state.rank,tiers[state.stage],state.delta?'1':null,state.alt?'alt':null,state.four||null,state.two||null];
  for(const [i,key] of selectionKeys.entries()){
    if(values[i]!=null)params.set(key,values[i]);else params.delete(key);
  }
  remembered.set(String(id),params);
  history.replaceState(history.state,'',location.pathname+location.search+'#'+params);
}
function carryBuildState(params){
  const current=new URLSearchParams(location.hash.slice(1));
  const id=params.get('agent');
  const from=current.get('agent')===id?current:remembered.get(id);
  for(const key of selectionKeys)if(from?.has(key))params.set(key,from.get(key));
}
function loadTrainingUI(){
// DUKE editorial routes, based on the release skill descriptions in agent-details.json.
// IDs match the in-game categories: 5 Core, 0 Basic, 1 Special, 3 Chain/Ultimate,
// 6 Assist, 2 Dodge/Dash. Skills in the same group have no fixed internal order.
// Select the last entry with min <= Mindscape. An alternate route shares that range.
// Level comparisons use unmodified Lv. 1 and 12 unless a Core rank is specified.
const skillPriorities = {
  '1011': [
    {min:0, groups:[[5,0,1],[2,3],[6]], style:['前场三段接落雷','On-field Thunderbolt'],
      reason:['普攻第三段后，落雷和特殊技都吃核心的失衡加成。没能量时也能靠落雷打失衡。','Core boosts Daze from Thunderbolt and Specials after the third Basic hit. Thunderbolt keeps the combo going without Energy.']}
  ],
  '1021': [
    {min:0, groups:[[5,0,1],[2,3],[6]], style:['前场闪反接普攻','On-field counters'],
      reason:['闪避反击或快速支援命中后，核心提供 6 秒增伤。用普攻填满这段时间，攒好能量再接强化特殊技。','A Dodge Counter or Quick Assist hit starts a 6s Core damage buff. Spend that window on Basics and EX Specials.'],
      alt:{groups:[[5,1],[3,6],[0,2]], style:['强击后速切','Quick swap after Assault'],
        reason:['额外能力生效时，队友打出强击后用快速支援入场，接强化特殊技。少站场就后补普攻。','With the Additional Ability active, swap in via Quick Assist after an ally triggers Assault and use EX Special. Basics see little use here.']}}
  ],
  '1031': [
    {min:0, groups:[[5],[1,3],[6,0,2]], style:['速切减防','Quick-swap DEF reduction'],
      reason:['减防幅度看核心，F 级为 40%。强化特殊技和连携技都能放能量场，升这两项主要补妮可本人的伤害。','Core F gives 40% DEF reduction. EX Special and Chain Attack both deploy a field. Their levels mainly improve Nicole’s own damage.'],
      tip:['减防只持续 3.5 秒，把能量场留给队友爆发。6 影的暴击率靠能量场命中叠加。','DEF reduction lasts 3.5s. Time the field for the team’s burst. At M6, field hits also stack CRIT Rate.']}
  ],
  '1041': [
    {min:0, groups:[[5,0],[1,3,2],[6]], style:['火力镇压连段','Fire Suppression combos'],
      reason:['普攻是火力镇压的主力，核心也强化触发镇压的冲刺攻击。强化特殊技可保证后续普攻触发镇压。','Basics are the main source of Fire Suppression. Core also buffs suppressed Dash Attacks. EX Special guarantees suppression on follow-up Basics.']}
  ],
  '1051': [
    {min:0, groups:[[5,0],[1,3],[6,2]], style:['耗血蓄力锤击','Charged hammer strikes'],
      reason:['三段蓄力锤击归普通攻击，耗血也会提高核心增伤。常用极寒重碾收尾时再补特殊技。','The three-stage hammer strike scales with Basic Attack. Spending HP builds the Core damage bonus. Upgrade Special for the follow-up slam.']}
  ],
  '1061': [
    {min:0, groups:[[5,1,3],[0,6],[2]], style:['失衡期长按电锯','Stun-window chainsaw'],
      reason:['核心强化长按电锯的持续斩击。失衡窗口内以强化特殊技和终结技为主，普攻按站场时间补。','Core boosts sustained chainsaw slashes. Prioritize EX Special and Ultimate during Stun, then Basics if Corin stays on field.']}
  ],
  '1071': [
    {min:0, groups:[[5,1],[6,3],[0,2]], style:['护盾与格挡','Shield and parry'],
      reason:['核心决定护盾和持盾攻击加成。特殊技的攻防转换从 1 到 12 级把临时冲击加成从 9% 提到 20%。','Core determines shield strength and the shielded ATK buff. Special levels 1–12 raise the temporary Impact bonus from 9% to 20%.'],
      tip:['对持盾敌人常用终结技时，连携技也值得早升。','Move Chain Attack up if you often use the Ultimate against shielded targets.']},
    {min:6, groups:[[5,1,6],[3,0],[2]], style:['格挡反击输出','Parry burst'],
      reason:['6 影让超强力盾击和支援突击必暴。两招分别跟特殊技、支援技成长，核心仍管盾量和攻击加成。','M6 guarantees CRITs on the enhanced shield bash and Assist Follow-Up. Raise Special and Assist alongside Core for shielding and ATK.']}
  ],
  '1081': [
    {min:0, groups:[[5,0],[3,1],[2,6]], style:['蹲姿持续射击','Crouching shots'],
      reason:['蹲姿射击归普攻，核心提高蹲姿下的伤害。先练稳定连射，再补连携和终结技爆发。','Crouching shots use Basic Attack, and Core boosts damage in that stance. Build sustained fire first, then Chain and Ultimate burst.']}
  ],
  '1091': [
    {min:0, groups:[[5,0],[1,3],[6,2]], style:['霜月蓄力','Charged Shimotsuki'],
      reason:['霜月归普通攻击，核心提高烈霜积蓄效率和霜灼·破伤害。强化特殊技与终结技穿插在蓄力之间。','Shimotsuki uses Basic Attack. Core strengthens Frost buildup and Frostburn - Break. Weave EX Special and Ultimate between charged attacks.']},
    {min:6, groups:[[5,0],[3,1],[6,2]], style:['持续霜月架势','Extended Shimotsuki stance'],
      reason:['6 影提高霜月伤害，消耗落霜时还能自动拔刀。先练普通攻击，连携与特殊技按使用频率补。','M6 boosts Shimotsuki and adds automatic slashes when spending Fallen Frost. Prioritize Basic Attack and upgrade the other burst skills as used.']}
  ],
  '1101': [
    {min:0, groups:[[5,1,0],[3,6],[2]], style:['熔炉升温击破','Furnace Fire Stun'],
      reason:['强化特殊技与消耗熔炉升温的普攻都受核心失衡加成。打完强化特殊技后记得接强化普攻。','Core increases Daze from EX Special and Basics that consume Furnace Fire. Follow EX Special with the enhanced Basic.']}
  ],
  '1111': [
    {min:0, groups:[[5,0],[1,3],[2,6]], style:['爆发状态电钻','Burst Mode drill'],
      reason:['核心分别提高打桩和电钻伤害。强化特殊技开爆发后，主要靠强化普攻连续钻击。','Core improves pile driver and drill attacks. EX Special starts Burst Mode, then enhanced Basics deliver repeated drills.']},
    {min:6, groups:[[5,0],[2,1,3],[6]], style:['爆发状态闪反','Burst Mode counters'],
      reason:['6 影打桩暴击会强化爆发普攻和过载钻击。常用闪反时把闪避提前，普通攻击仍优先。','At M6, pile driver CRITs buff Burst Basics and the drill Dodge Counter. Upgrade Dodge earlier if you counter often.']}
  ],
  '1121': [
    {min:0, groups:[[5,1],[3,6],[0,2]], style:['挡反套盾','Counter and shield'],
      reason:['核心把防御转为攻击并提高全队护盾，强化特殊技的追击负责套盾和反打。','Core converts DEF to ATK and strengthens the team shield. The EX Special follow-up grants the shield and deals the counter hit.']},
    {min:6, groups:[[5,1,0],[2,3],[6]], style:['反击后站场击破','Post-counter Stun'],
      reason:['6 影发动强化特殊技攻击后，普攻、冲刺攻击和闪避反击的失衡值提高 20%，持续 12 秒。站场时提早升普攻和闪避。','At M6, EX Special hits give Basics, Dash Attacks and Dodge Counters 20% more Daze for 12s. Raise Basic and Dodge earlier for field time.']}
  ],
  '1131': [
    {min:0, groups:[[5],[1,3],[0,6,2]], style:['展旗传攻','Fly the Flag support'],
      reason:['展旗传给队友的攻击加成随核心成长。消耗涡流可翻倍，F 级最多传 1,000 攻击，特殊技和连携技按出场频率补。','Core sets the ATK passed on by Fly the Flag. Spending Vortex doubles the buff, up to 1,000 ATK at Core F. Level Special and Chain for personal damage.'],
      alt:{groups:[[5,0],[1,2,3],[6]], style:['冰属性站场','On-field Ice damage'],
        reason:['进入霜染刃旗后靠强化普攻持续输出，冲刺攻击也受强化，常用就提早练闪避。','Frosted Banner strengthens Basics and Dash Attacks. Prioritize Basic Attack and raise Dodge if you dash often.']}},
    {min:6, groups:[[5],[1,3],[0,6,2]], style:['展旗传攻','Fly the Flag support'],
      reason:['6 影强化的是自身冰属性连击。展旗后立即切人的打法仍优先核心，传攻上限不随普攻等级提高。','M6 boosts Soukaku’s own Ice attacks. If you swap out after Fly the Flag, Core remains the priority for sharing ATK.'],
      alt:{groups:[[5,0,2],[1,3],[6]], style:['霜染刃旗站场','Frosted Banner carry'],
        reason:['6 影把强化普攻和强化冲刺的可用次数提高到 12 次，伤害提升 45%。冲刺攻击归闪避。','M6 allows 12 enhanced Basic or Dash Attacks and boosts their damage by 45%. Dash Attacks scale with Dodge.']}}
  ],
  '1141': [
    {min:0, groups:[[5,0],[1,6,3],[2]], style:['蓄力普攻击破','Charged Basic Stun'],
      reason:['蓄满普攻可吃核心的失衡加成。强化特殊技和支援突击都能触发核心减冰抗，按切人频率补强。','Fully charged Basics benefit from Core’s Daze bonus. Both EX Special and Assist Follow-Up trigger the Core Ice RES reduction.']}
  ],
  '1151': [
    {min:0, groups:[[1],[5,0],[3,6,2]], style:['加油传攻','Cheer On! support'],
      reason:['加油的攻击加成看特殊技等级。1 到 12 级由初始攻击的 13.8% 加 44 提高到 22.6% 加 88，最高 600。小猪招式归普攻。','Special levels 1–12 raise Cheer On! from 13.8% of initial ATK + 44 to 22.6% + 88, capped at 600. Guard Boar attacks use Basic Attack.']},
    {min:2, groups:[[1],[3,5,0],[6,2]], style:['连携续加油','Chain-assisted Cheer On!'],
      reason:['2 影起连携或终结也能施加 10 秒加油。增攻数值仍看特殊技，补连携是为了招式伤害。','From M2, Chain Attack or Ultimate applies Cheer On! for 10s. Special still sets the ATK bonus. Chain levels improve the hit itself.'],
      tip:['基础特殊技练至 12 级后，3 影和 5 影分别按 14、16 级计算。','With base Special at Lv. 12, M3 and M5 bring the effective level to 14 and 16 respectively.']}
  ],
  '1161': [
    {min:0, groups:[[5,0],[1,3,6],[2]], style:['士气喷发击破','Morale Burst Stun'],
      reason:['士气喷发的刺拳连击和终结一击都在第五段普攻里。核心强化士气循环，再补常用的特殊和连携。','Morale Burst jabs and the finisher are part of Basic hit five. Core supports the Morale cycle. Raise Special and Chain next.']}
  ],
  '1171': [
    {min:0, groups:[[5,1],[0,3],[6,2]], style:['后台余烬','Off-field Afterburn'],
      reason:['余烬的伤害倍率来自核心，强化特殊技消耗能量补燃点。余烬虽算支援攻击，优先升级核心。','Afterburn uses the Core multiplier even though it counts as Assist damage. EX Special spends Energy to replenish Heat.']}
  ],
  '1181': [
    {min:0, groups:[[5,1],[0,3],[2,6]], style:['满电投雷','Full-Zap grenades'],
      reason:['普攻和冲刺攻击叠电能，满层后靠特殊技投雷。核心提高满电投雷的积蓄，先升它和特殊技。','Basics and Dash Attacks build Zap. Core increases buildup when Special spends a full stack, so focus on Core and Special.']}
  ],
  '1191': [
    {min:0, groups:[[5,0],[2,1,3],[6]], style:['急冻充能普攻','Flash Freeze Basics'],
      reason:['消耗急冻充能的普攻和蓄力剪击都受核心暴伤加成。蓄力剪击归闪避，常用就与普攻一起升。','Core boosts CRIT DMG on Flash Freeze Basics and charged scissor strikes. Charged scissors scale with Dodge, so raise it alongside Basic if used often.']},
    {min:6, groups:[[5,0,2],[1,3],[6]], style:['盛宴蓄力剪击','Charged Dash Attack'],
      reason:['6 影攒满 3 层盛宴后，冲刺攻击的蓄力剪击伤害提升 250%。这次重击跟闪避成长。','At M6, three stacks of The Feast Begins raise charged Dash Attack damage by 250%. Upgrade Dodge for this hit.']}
  ],
  '1201': [
    {min:0, groups:[[5,2],[0,1,3],[6]], style:['飞弦连斩','Dash Attack chains'],
      reason:['飞弦·斩属于冲刺攻击，升级闪避提高这段输出。核心同时提供专属暴击率和锋芒暴伤。','The enhanced slash is a Dash Attack, so it scales with Dodge. Core adds CRIT Rate and stacking CRIT DMG for these slashes.']}
  ],
  '1211': [
    {min:0, groups:[[5],[1,3],[0,6,2]], style:['派出邦布分享穿透','PEN Ratio support'],
      reason:['派出任一邦布便可分享穿透率，分享比例看核心。两个邦布都回来时增益结束，特殊技与连携主要补自身伤害。','Sending out either Bangboo activates the Core PEN Ratio buff. It ends when both return. Special and Chain levels mainly improve Rina’s personal damage.']}
  ],
  '1221': [
    {min:0, groups:[[5,1,3],[0],[6,2]], style:['极性紊乱爆发','Polarity Disorder burst'],
      reason:['强化特殊技下落与终结技落雷都能打极性紊乱。两招从 1 到 12 级，额外精通倍率均从 725% 提到 3,200%。','The EX plunge and Ultimate lightning both trigger Polarity Disorder. Their extra Anomaly Proficiency multipliers each rise from 725% to 3,200% at levels 1–12.'],
      tip:['先让敌人进入属性异常，再用这两招。连携技与终结技共用等级。','Inflict an Anomaly first. The Ultimate shares its skill level with Chain Attack.'],
      alt:{groups:[[5,1,0],[3],[2,6]], style:['前场持续感电','On-field Shock'],
        reason:['常驻前场时，强化特殊技后频繁从第三段普攻起手，普攻可以提早练。终结技仍有独立的极性紊乱收益。','Frequent on-field combos restart from Basic hit three after EX Special, making Basics an earlier investment. Ultimate retains its own Polarity Disorder scaling.']}}
  ],
  '1241': [
    {min:0, groups:[[5,0,3],[1,6],[2]], style:['失衡压制','Stun-window suppression'],
      reason:['压制模式下的强化霰弹是普攻。核心让霰弹对失衡目标再吃一层增伤，终结技适合放在同一窗口。','Enhanced shots in Suppressive Mode use Basic Attack. Core gives them extra damage against Stunned targets. Use Ultimate in the same window.']}
  ],
  '1251': [
    {min:0, groups:[[5,0],[1,3],[6,2]], style:['前场叠羁服','On-field Subjugation'],
      reason:['醉花月云转靠普攻终结一击叠羁服，核心把每层失衡易伤从 2% 提到 4%。先练核心和普攻。','The Basic finisher applies Subjugation. Core upgrades raise the Stun DMG Multiplier per stack from 2% to 4%.']}
  ],
  '1261': [
    {min:0, groups:[[5],[0,2,1,3],[6]], style:['强击与闪避反击','Assault and counters'],
      reason:['啮咬让强击可以暴击，核心同时提高基础暴击率和精通转化比例。再按前场普攻、闪反和大招的使用频率补招式。','Core lets Assault CRIT against Gnawed targets and raises both its base chance and Proficiency scaling. Raise direct attacks according to use.']}
  ],
  '1271': [
    {min:0, groups:[[5],[6,0,1],[3,2]], style:['换人传盾','Shield handoff'],
      reason:['护盾倍率和持盾精通跟核心成长。支援突击与感电普攻都能让上一位队友快速支援接盾，常用哪招先补哪招。','Core raises shield strength and the Proficiency bonus. Both Assist Follow-Up and the enhanced Basic let the previous ally Quick Assist in for the shield.']},
    {min:6, groups:[[5],[6,0,1],[3,2]], style:['换人传盾','Shield handoff'],
      reason:['6 影强化感电普攻的终结一击。只传盾仍先升核心，再补常用的交接招式。','M6 buffs the enhanced Basic finisher. For shield handoffs, keep Core first and then level the moves you use to pass the shield.'],
      alt:{groups:[[5,0],[1,6,3],[2]], style:['感电重击输出','Enhanced Basic burst'],
        reason:['6 影让感电普攻的终结一击必暴并追加伤害，输出玩法提早练普攻。影画追加的 500% 攻击倍率单独结算。','M6 guarantees a CRIT on the enhanced Basic finisher. Level Basic for the hit itself. The extra 500% ATK comes from the Mindscape.']}}
  ],
  '1281': [
    {min:0, groups:[[5,1],[3,0],[6,2]], style:['旋转叠动力','Spinning for Power'],
      reason:['强化特殊技和终结技的旋转斩击都能叠动力。每层物理积蓄效率由核心提高，优先练常用的连续旋转。','EX Special and Ultimate spins build Power. Core raises Physical buildup per stack. Special covers the repeatable spins.']}
  ],
  '1291': [
    {min:0, groups:[[5,1,3],[0],[6,2]], style:['失衡后决算','Totalize burst'],
      reason:['连携命中后用强化特殊技或终结技打决算。核心提高决算倍率，越早结算，能利用的剩余失衡时间越多。','After a Chain hit, use EX Special or Ultimate for Totalize. Core raises its multiplier, and early activation captures more remaining Stun time.']}
  ],
  '1301': [
    {min:0, groups:[[5,1],[3],[0,6,2]], style:['后台激光追击','Off-field laser follow-ups'],
      reason:['后台自动发动的蚀光一闪和灼红旋涡都归特殊技。核心提高追加攻击伤害和准星聚焦的攻击加成。','Both automatic off-field attacks use Special. Core increases Aftershock damage and the ATK buff from the targeting effect.']}
  ],
  '1311': [
    {min:0, groups:[[5,1],[3],[0,6,2]], style:['咏叹华彩支援','Idyllic Cadenza support'],
      reason:['核心负责分享攻击。特殊技从 1 到 12 级，全队增伤由 9% 提到 20%，暴伤由 8.5% 提到 25%。','Core shares ATK. Special levels 1–12 raise team DMG from 9% to 20% and CRIT DMG from 8.5% to 25%.'],
      tip:['需要治疗时提早练连携，终结技 1 到 12 级的全队回复量由 200 提至 2,950。','For healing, raise Chain earlier. Ultimate healing rises from 200 to 2,950 HP at levels 1–12.']},
    {min:6, groups:[[5,1],[0,3],[6,2]], style:['精准支援追击','Precise Assist follow-ups'],
      reason:['6 影精准支援会追加蓄满的第三段普攻，并给这一击 80% 暴击率。提早练普攻，核心和特殊技仍优先保全队增益。','M6 Precise Assists trigger a fully charged third Basic hit with 80% extra CRIT Rate. Move Basic up while keeping Core and Special first for team buffs.']}
  ],
  '1321': [
    {min:0, groups:[[5,3],[0,1],[6,2]], style:['绞勒式转连携','Chain conversion'],
      reason:['攒满 3 点燎索点后，下一次绞勒式会变成连携技。先练连携与终结，核心同时提高牵缠禁制期间的暴击率。','At three points, the next enhanced Basic becomes a Chain Attack. Raise Chain and Ultimate together. Core increases CRIT Rate while bound to a target.']}
  ],
  '1331': [
    {min:0, groups:[[5],[0,1,3],[6,2]], style:['后台异放','Off-field Abloom'],
      reason:['落羽生花归普攻，但它触发的异放按核心倍率和精通结算。先练核心，再补普攻直伤与补羽招式。','The feather strike is a Basic, but its Abloom damage scales with Core and Anomaly Proficiency. Upgrade Core first, then Basic hits and feather-generating attacks.']}
  ],
  '1341': [
    {min:0, groups:[[5,1],[0,3,6],[2]], style:['帷幕与治疗','Veil and healing'],
      reason:['核心提高开帷幕后的攻击加成。特殊技从 1 到 12 级，每秒治疗从最大生命的 1.06% 提到 1.72%，持续 5 秒。','Core raises the Veil ATK buff. Special levels 1–12 raise healing per second from 1.06% to 1.72% of Max HP for 5s.'],
      alt:{groups:[[5,0],[1,3,6],[2]], style:['后台蓄力斩','Off-field charging'],
        reason:['最终裁决每秒蓄力的额外伤害随普攻等级成长，1 到 12 级由最大生命的 13% 提到 24%。连携和支援突击也能消耗蓄力。','Basic levels 1–12 raise the bonus per second charged from 13% to 24% of Max HP. Chain and Assist Follow-Up can also spend the charge.']}},
    {min:6, groups:[[5,0],[1,3,6],[2]], style:['持续蓄力输出','Sustained charged strikes'],
      reason:['6 影提高生命转暴击的收益，蓄力额外伤害达到原来的 140%，攻击也不再消耗蓄力时长。核心与普攻优先。','M6 strengthens HP-to-CRIT conversion and raises charged bonus damage to 140% of its original value. Hits no longer spend charge time.'],
      alt:{groups:[[5,1],[0,3,6],[2]], style:['治疗优先','Healing first'],
        reason:['队伍更需要续航时先升特殊技，提高消耗生命后 5 秒内的全队治疗量。','Raise Special earlier if the squad needs stronger healing over the 5s after spending HP.']}}
  ],
  '1351': [
    {min:0, groups:[[5,1],[6,3],[0,2]], style:['后台猎步追击','Off-field Hunter’s Gait'],
      reason:['核心提高猎步期间的失衡值。队友触发的噩梦袭影归特殊技，支援突击只是进入猎步的方式之一。','Core raises Daze during Hunter’s Gait. The follow-up triggered by allies uses Special. Assist Follow-Up is one way to enter the stance.'],
      tip:['常用回避支援接支援突击时，可把支援技提到第一组。','Move Assist up if you frequently use Evasive Assist into Assist Follow-Up.']}
  ],
  '1361': [
    {min:0, groups:[[5,0],[1,3],[6,2]], style:['后台协奏狙杀','Off-field sniping'],
      reason:['两种协奏狙杀都是普通攻击。核心提高追加攻击命中后的失衡易伤，F 级达到 35%，敌人尚未失衡时也有效。','Both versions of Harmonizing Shot use Basic Attack. Core F adds 35% to the Stun DMG Multiplier after an Aftershock hit, even before Stun.']}
  ],
  '1371': [
    {min:0, groups:[[5,1,3],[0],[6,2]], style:['闪能转双终结','Two-Ultimate rotation'],
      reason:['强化特殊技消耗闪能攒术法值，符法千重和青溟云影都归终结技。核心同时强化两种终结和后续玄墨极阵。','EX Special spends Adrenaline to build Technique Points. Both Ultimates share the Chain category, and Core buffs them and the follow-up Basic.']}
  ],
  '1381': [
    {min:0, groups:[[5,1],[0,3,2],[6]], style:['白雷追加攻击','White Thunder Aftershocks'],
      reason:['苍光消耗白雷，雷殛也归特殊技。核心提升对银星目标的伤害，并把自身暴伤转为追加攻击暴伤。','Both the White Thunder spender and its follow-up use Special. Core increases damage against marked enemies and turns personal CRIT DMG into Aftershock CRIT DMG.']}
  ],
  '1391': [
    {min:0, groups:[[5,3],[1,6],[0,2]], style:['后台虎啸','Off-field Tiger’s Roar'],
      reason:['虎威攒足威风后，后台自动发动的是连携技。虎啸的团队增益由核心提高，连携等级提升攻击本身。','With enough momentum, the off-field strike is a Chain Attack. Core improves the team buffs from Tiger’s Roar. Chain levels improve the strike.']}
  ],
  '1401': [
    {min:0, groups:[[5,0],[1,3],[6,2]], style:['三段蓄力强击','Triple-charge Assault'],
      reason:['三段蓄力的星芒圆舞曲是普攻。极性强击由终结一击触发，核心提高触发强击后的物理积蓄效率。','The three-stage charged Basic triggers Polarity Assault on its final hit. Core increases Physical buildup after Assault.']}
  ],
  '1411': [
    {min:0, groups:[[5,1,0],[3],[6,2]], style:['异常积蓄与持续覆盖','Anomaly buildup and uptime'],
      reason:['核心提高攻击分享上限。1 到 12 级，特殊技把甜蜜惊吓从 18 秒延长到 40 秒，普攻把彩糖花火的积蓄效率加成从 8.5% 提到 25%。','Core raises the ATK buff cap. At levels 1–12, Special extends the mark from 18s to 40s and Basic raises the firework buildup bonus from 8.5% to 25%.'],
      alt:{groups:[[5,3],[1,0],[6,2]], style:['队友缺能量','Team Energy support'],
        reason:['终结技 1 到 12 级为其他队友回复的能量由 8.5 提至 25。甜蜜惊吓能稳定刷新时，优先把连携技练起来。','Ultimate levels 1–12 restore 8.5 to 25 Energy to other teammates. Raise Chain first once you can reliably refresh the mark.']}}
  ],
  '1421': [
    {min:0, groups:[[5],[1,3],[6,0,2]], style:['速切分享贯穿力','Sheer Force support'],
      reason:['强化特殊技命中后接快速支援或连携传递通窍。分享比例随核心从初始攻击的 9% 提到 18%，连携等级主要影响终结治疗。','After EX Special, swap via Quick Assist or Chain. Core raises the Sheer Force buff from 9% to 18% of initial ATK. Chain levels help Ultimate healing.'],
      alt:{groups:[[5,3],[1],[6,0,2]], style:['持续治疗','Team sustain'],
        reason:['终结技从 1 到 12 级，即时治疗由 160 提到 820，后续 8 秒每秒回复由 0.85% 提到 1.4%。','Ultimate levels 1–12 raise direct healing from 160 to 820 and healing over the next 8s from 0.85% to 1.4% per second.']}}
  ],
  '1431': [
    {min:0, groups:[[5,0],[1,3,6],[2]], style:['明心境剑连段','Enlightened sword combos'],
      reason:['核心提高合道的暴击率与增伤。明心境内多段剑击归普攻，再补进入明心境和收尾用的招式。','Core strengthens the entry CRIT Rate and DMG bonuses. Raise Basic for the stance’s repeated sword hits, then the entry and finishing skills.']},
    {min:6, groups:[[5,0,3],[1,6],[2]], style:['明灯愿转终结','Extra Ultimate rotation'],
      reason:['6 影攒满 3 层明灯愿时，强化特殊技归尘会被终结技斩妄开天替换。提早升连携，覆盖这次额外终结。','At M6, three stacks replace the EX finisher with an Ultimate. Move Chain up to improve this extra Ultimate.']}
  ],
  '1441': [
    {min:0, groups:[[5,0,6],[1,3],[2]], style:['熔锋耗血连斩','HP-consuming slashes'],
      reason:['核心强化耗血连斩的暴伤。胧切归普攻，招架后的断獠归支援，两个连斩入口都常用时一起升。','Core boosts CRIT DMG on slashes that spend HP. Raise Basic for the main combo and Assist for the repeated slashes after a parry.'],
      tip:['6 影对失衡目标用归烬，按普攻键能直接接支援突击，伤害仍归支援。','At M6, use Special against a Stunned target and press Basic to launch an Assist Follow-Up. That hit still scales with Assist.']}
  ],
  '1451': [
    {min:0, groups:[[5,1],[3,0],[6,2]], style:['合唱分享贯穿力','Harmony support'],
      reason:['特殊技从 1 到 12 级，合唱提供的贯穿力上限从 636 提到 900。核心另管巡梦童谣的团队增伤。','Special levels 1–12 raise the Sheer Force buff cap from 636 to 900. Core increases the team DMG buff from Dreamer’s Nursery Rhyme.'],
      tip:['缺治疗时提早升连携，终结技留下的区域按卢西娅最大生命回复前场角色。','Move Chain up for healing. The Ultimate’s field heals the active agent based on Lucia’s Max HP.']},
    {min:6, groups:[[5,1,3],[0],[6,2]], style:['帷幕内合唱爆发','Harmony burst in a Veil'],
      reason:['6 影在帷幕内让合唱必暴并额外提高 30% 暴伤。强化特殊技与终结技都是合唱，输出路线提早练连携。','At M6, Harmony in an Ether Veil always CRITs with 30% extra CRIT DMG. EX Special and Ultimate both count as Harmony, so raise Chain earlier.']}
  ],
  '1461': [
    {min:0, groups:[[5,0],[1,3],[6,2]], style:['双强攻轮换','Dual-Attack rotation'],
      reason:['核心让两名强攻交替用强化特殊技互相增益。落华·重戮与落华·崩坠都归普攻，先练实际打伤害的两招。','Core rewards alternating EX Specials with another Attack agent. Both heavy flower strikes use Basic Attack, making it the priority for personal damage.']}
  ],
  '1471': [
    {min:0, groups:[[5,1,0],[3],[6,2]], style:['怒相连段','EX combo and finisher'],
      reason:['怒相中连续使用多种强化特殊技，收尾的倾山却归普攻。核心、特殊技和普攻能覆盖整套连段。','The combo strings several EX Specials into a finisher that uses Basic Attack. Raise Special and Basic alongside Core to cover the sequence.']}
  ],
  '1481': [
    {min:0, groups:[[5,1],[3,0,6],[2]], style:['猜拳击破与终结接力','Stun and Ultimate relay'],
      reason:['核心提高暴击转冲击的效率和「布！」的失衡易伤。石头、剪刀、布和长按普攻键发动的「送客！」都归特殊技。','Core improves CRIT-to-Impact conversion and the Stun multiplier from Paper. Rock, Scissors, Paper and Get Lost! all use Special. Hold Basic to use Get Lost!'],
      tip:['穿插的「猜拳把戏」归普攻。接力入场的队友使用自己的终结技，要提高那一击就练队友的连携技。','The follow-up between EX moves uses Basic Attack. The incoming ally uses their own Ultimate, so raise their Chain Attack for that hit.']},
    {min:6, groups:[[5,1],[3,0,6],[2]], style:['终结接力与余音','Ultimate relay and Aftertone'],
      reason:['6 影队友接力后可触发最多 12 次余音，每次按琉音 480% 攻击力结算。升特殊技强化石头、剪刀、布和送客，余音倍率由影画给出。','M6 adds up to 12 Aftertone hits at 480% of Dialyn’s ATK each. Special levels improve the EX combo and Get Lost! The Mindscape sets Aftertone’s multiplier.']}
  ],
  '1491': [
    {min:0, groups:[[5],[1,3],[0,6,2]], style:['天使协律支援','Team ATK support'],
      reason:['团队攻击加成由核心决定。强化特殊技挂猫的凝视，终结技还负责治疗，1 到 12 级全队回复由 200 到 2,950。','Core sets the team ATK buff. EX Special applies the mark. Ultimate levels 1–12 raise team healing from 200 to 2,950 HP.']},
    {min:6, groups:[[5,1,0],[3],[6,2]], style:['潜心创作站场','On-field CRIT window'],
      reason:['6 影用强化特殊技开启 8 秒必暴窗口，期间千夏可自己触发猫的凝视。留场打普攻时把它提到第一组。','M6 EX Special starts an 8s guaranteed-CRIT window in which Sunna can trigger her own mark. Raise Basic early if she stays on field.'],
      alt:{groups:[[5],[1,3],[0,6,2]], style:['速切支援','Quick-swap support'],
        reason:['挂标记后立即离场时，普攻占比很低。先保攻击分享，再按输出和治疗需求补特殊技和连携。','Swap out after applying the mark. Prioritize the Core ATK buff, then Special for damage and Chain for healing.']}}
  ],
  '1501': [
    {min:0, groups:[[5,0],[1,3],[6,2]], style:['三段普攻异放','Third-hit Abloom'],
      reason:['绝对音准第三段重击能触发异放。核心管精通与异放结算，普攻等级提高招式本身的伤害。','The third heavy Basic hit triggers Abloom. Core supplies Proficiency and defines Abloom damage. Basic levels improve the direct strike.']},
    {min:6, groups:[[5,0,3],[1],[6,2]], style:['常驻妄想时刻','Extended burst stance'],
      reason:['6 影进入妄想时刻后不再退出，强化版绝对音准和终结技的以太伤害都提高 40%。连携与普攻一起练。','M6 keeps the enhanced state active and boosts Ether damage from the enhanced Basic and Ultimate by 40%. Raise Chain alongside Basic.']}
  ],
  '1511': [
    {min:0, groups:[[5,0,1],[3],[6,2]], style:['重击刷新团队增伤','Heavy-hit team buffs'],
      reason:['飞天撞和强化特殊技都能刷新核心增益。核心 F 让这两招命中后全队增伤 25%，持续 30 秒。','Both the diving Basic and EX Special refresh the Core buffs. At Core F, either hit grants 25% team DMG for 30s.']}
  ],
  '1521': [
    {min:0, groups:[[5,0],[1,3],[6,2]], style:['续毒与蚀骨','Venom upkeep'],
      reason:['核心强化电伤无视防御和蚀骨额外伤害。强化特殊技后接吐信第四段，再用蛇吻，两段都归普攻。','Core improves Electric DEF ignore and the extra venom damage. Both the fourth hit after EX Special and the following bite use Basic Attack.']}
  ],
  '1531': [
    {min:0, groups:[[5,1,0],[3,2],[6]], style:['耗血马力爆发','HP-spending burst'],
      reason:['动力压制触发的暴伤增益随核心成长。特殊技负责连段，最高马力星光归普攻，两个输出类别都要练。','Core strengthens the CRIT DMG buff from spending HP. Level Special for the combo and Basic for the full-throttle finisher.']},
    {min:6, groups:[[5,0,3],[1,2],[6]], style:['骑士飞踢爆发','Rider kick burst'],
      reason:['6 影让骑士飞踢与最高马力星光的贯穿伤害都提高 18%。以这两招收尾时，把连携和普攻提前。','M6 boosts Sheer DMG from the Ultimate kick and full-throttle Basic by 18%. Prioritize Chain and Basic when finishing with both.']}
  ],
  '1541': [
    {min:0, groups:[[5,1],[3,0],[6,2]], style:['霜刑异放','Abloom execution'],
      reason:['绝裁归强化特殊技，发动时消耗霜刑，末击命中异常目标触发异放。核心提高异放倍率，再补用于衔接的普攻与终结技。','The EX finisher spends a charge on use. Its last hit triggers Abloom on a target with an Anomaly. Core raises the Abloom multiplier.']}
  ],
  '1551': [
    {min:0, groups:[[5,3,0],[1],[6,2]], style:['分支终结与天光','Branching Ultimates'],
      reason:['多条终结技分支共用连携等级。上分支进入阳炎后，天光第四段能接回第三段，普攻也有持续收益。','All Ultimate branches share Chain levels. In the upper branch’s buffed state, Basic hit four can loop back to hit three for sustained damage.']}
  ],
  '1561': [
    {min:0, groups:[[5,1],[3,0],[6,2]], style:['双气旋异放','Cyclone Abloom'],
      reason:['气旋消散时命中风异常目标才触发异放。核心从基础到 F，微域气旋倍率由 85% 提至 145%，广域气旋由 135% 提至 255%。','Expiring cyclones trigger Abloom on targets with a Wind Anomaly. Base to Core F raises Condensed Cyclone from 85% to 145% and Sweeping Cyclone from 135% to 255%.'],
      tip:['风暴眼归特殊技，可主动召唤广域气旋。终结技额外异放的 680% 来自额外能力，需满足配队和命中条件。','The EX Special can summon a Sweeping Cyclone. The Ultimate’s extra 680% Abloom requires the Additional Ability and a heavy hit on a target with a Wind Anomaly.']}
  ],
  '1571': [
    {min:0, groups:[[5,1],[3,6],[0,2]], style:['高暴击特殊技击破','High-CRIT Stun'],
      reason:['核心把超过 50% 的初始暴击率转成暴伤，并强化特殊技、强化特殊技和终结技的失衡。先练频繁使用的特殊技。','Core converts initial CRIT Rate above 50% into CRIT DMG and extra Daze for Specials, EX Specials and Ultimate. Upgrade the frequent Specials first.']}
  ],
  '1581': [
    {min:0, groups:[[5,1],[6,3,0],[2]], style:['三异常团队增伤','Triple Anomaly support'],
      reason:['进入相变时流可为全队增伤 60 秒。特殊技转辉从 1 到 12 级把加成从 1.5% 提到 18%，核心同时强化异化与耀变。','Entering Phase Flow buffs team damage for 60s. Special levels 1–12 raise the buff from 1.5% to 18%. Core also improves Refringe and Luminize.'],
      alt:{groups:[[5,6,0,3],[1],[2]], style:['个人耀变爆发','Personal Luminize burst'],
        reason:['1 到 12 级，花羽轮舞和惊鸿的耀变倍率均由 210% 提至 320%，终结技由 220.5% 提至 336%。按常用收尾招式投入。','At levels 1–12, Luminize rises from 210% to 320% on Flower & Feather Dance and Fleeting Grace, and from 220.5% to 336% on Ultimate. Prioritize your usual finisher.']}},
    {min:6, groups:[[5,1,0],[6,3],[2]], style:['团队增伤与双耀变','Team buff and double Luminize'],
      reason:['6 影垂虹和惊鸿各触发两次耀变，普攻进入第一组。团队路线仍优先保证转辉的 60 秒增伤。','At M6, Rainbow’s End and Fleeting Grace each trigger Luminize twice. Raise Basic alongside Core and Special to retain the 60s squad buff.'],
      alt:{groups:[[5,0],[6,3,1],[2]], style:['个人双耀变','Personal double Luminize'],
        reason:['第四段普攻命中可补特殊虚曜，垂虹与惊鸿均触发双耀变。主要靠长按普攻收尾时优先核心和普攻。','Basic hit four supplies special Voidflare. Both charged Basic finishers trigger Luminize twice, so prioritize Core and Basic for this rotation.']}}
  ],
  '1591': [
    {min:0, groups:[[5,0],[1,3,2],[6]], style:['出枪接敛枪','Spear follow-ups'],
      reason:['不同出枪式命中后都能获得敛枪式机会。敛枪式归普攻，核心负责巡空枪势的暴击加成。','Several opening moves unlock Converging Spear. Raise Basic for this follow-up and Core for the stance’s CRIT bonus.']}
  ],
  '1601': [
    {min:0, groups:[[5,1,3],[0,6],[2]], style:['积攒烬痕后烬灭','Emberburst'],
      reason:['永昼之炬和重塑万象的终结一击可以消耗烬痕。分别练特殊技与连携技，覆盖两种收尾方式。','The EX and Ultimate finishers can consume accumulated Embermark. Raise Special and Chain to cover both finishers.'],
      tip:['常靠队友触发毁伤再快速支援入场时，提早练普攻。执旌·聚锋归普通攻击。','Raise Basic earlier if you Quick Assist after an ally triggers Maim. The resulting Gathering Blades strike uses Basic Attack.']}
  ],
  '1611': [
    {min:0, groups:[[5,1],[3,0,6],[2]], style:['猩红铭刻输出','Crimson Inscription burst'],
      reason:['核心提高猩红铭刻期间的暴击与残痕积蓄。特殊技主打爆发，连携还能延长铭刻 2 秒。','Core raises CRIT Rate and Gash buildup during Crimson Inscription. Use Special for burst and Chain to extend the state by 2s.']},
    {min:6, groups:[[5,1,3],[0,6],[2]], style:['连携触发毁伤','Chain and Ultimate burst'],
      reason:['6 影让连携技和终结技重击命中时直接触发一次单体毁伤。把连携提前，强化这两招本身的伤害。','M6 lets heavy hits from Chain and Ultimate trigger an extra single-target Maim without spending Gash. Prioritize Chain to improve both attacks.']}
  ],
  '1621': [
    {min:0, groups:[[5,1],[3,6],[0,2]], style:['净化与团队暴伤','Cleanse support'],
      reason:['核心决定回能转攻击和冲击的上限，也提高团队暴伤与锐暴分享上限。特殊技恕不远送命中风化目标可触发净化。','Core raises the ATK and Impact caps from Energy Regen and enhances team CRIT buffs. Special triggers Cleanse on a Windswept target.']},
    {min:6, groups:[[5,1],[3,6],[0,2]], style:['连续引爆风眼','Repeated vortex detonations'],
      reason:['6 影用恕不远送引爆风眼后可追加两次巨型风旋。风眼和引爆招式都在特殊技类别，核心继续负责团队增益。','At M6, detonating the eye adds two more giant vortices. Both the eye and detonation use Special. Keep Core high for team buffs.']}
  ],
  '1631': [
    {min:0, groups:[[5,0],[3,1,6],[2]], style:['闪避接烈旋','Dodge into Basic'],
      reason:['疾锋前三段避开攻击后自动发动烈旋，消耗流息的苍风影猎也归普攻。常靠普攻闪避时，先练核心和普攻。','Evading with the first three Basic hits launches another Basic. The resource-spending finisher also uses Basic, so prioritize it alongside Core.']}
  ],
  '1641': [
    {min:0, groups:[[5,0,3],[1],[6,2]], style:['焚罪与换入异放','Charged and swap-in Abloom'],
      reason:['1 到 12 级，焚罪异放倍率从 225% 提至 445%，烬火追魂从 300% 提至 597%。后者即使由支援换入触发，也跟连携与终结技成长。','Levels 1–12 raise Abloom from 225% to 445% on Purifying Flame and from 300% to 597% on Soul-Searching Blaze. The latter uses Chain levels even on an Assist entry.'],
      tip:['烬火追魂需先进入生竭，终结一击命中已有属性异常的敌人才会触发异放。','Soul-Searching Blaze needs its post-Ultimate state and a final hit on a target affected by an Anomaly to trigger Abloom.']}
  ],
  '1651': [
    {min:0, groups:[[5,1,0],[3],[6,2]], style:['多轮宣叙接失序回响','Recitative into Discordant Echo'],
      reason:['宣叙按普攻键发动，倍率归特殊技。1 到 12 级，宣叙掣电的额外精通倍率由 1,120% 升至 2,000%，长按普攻的极性紊乱由 1,535% 升至 2,800%。','Recitative uses the Basic button but scales with Special. Levels 1–12 raise its Lightning Surge Proficiency multiplier from 1,120% to 2,000% and the held Basic’s from 1,535% to 2,800%.'],
      alt:{groups:[[5,0,3],[1],[6,2]], style:['长按普攻与终结爆发','Charged Basic and Ultimate burst'],
        reason:['常用失序回响和终结技收尾时，先升普攻与连携。两招都能打极性紊乱，12 级各自额外附加 2,800% 异常精通伤害。','Discordant Echo and Ultimate both trigger Polarity Disorder. At Lv. 12 each adds 2,800% of Anomaly Proficiency as damage, so level Basic and Chain early.']}},
    {min:6, groups:[[5,1,3],[0],[6,2]], style:['终结接六段强化特殊技','Ultimate into six EX Specials'],
      reason:['6 影可连续发动六次强化特殊技，终结后六次强化特殊技能耗减半。宣叙和对应掣电还能无视 30% 防御。','M6 allows six consecutive EX Specials. Ultimate halves the Energy cost of the next six, and Recitative and its Lightning Surge ignore 30% DEF.'],
      tip:['若每轮仍用失序回响收尾，普攻也可和连携一起升。','If you still finish every rotation with Discordant Echo, raise Basic alongside Chain.']}
  ],
  '1661': [
    {min:0, groups:[[5,1],[6,3],[0,2]], style:['幕后协奏与守护咏叹','Backstage team support'],
      reason:['核心提高获盾后的团队增伤。守护咏叹看特殊技，1 到 12 级的防御加成上限从 470 提到 800，均在 26,000 初始生命封顶。','Core improves the team DMG buff on shielding. Special levels 1–12 raise the Guardian Aria DEF cap from 470 to 800. Both cap at 26,000 initial HP.']},
    {min:4, groups:[[5,1],[6,3],[0,2]], style:['幕后协奏与免费追加','Backstage and free EX'],
      reason:['4 影让未升级的弦歌相和每 60 秒可免费升级一次。震律齐鸣和守护咏叹都随特殊技成长，获盾后的团队增伤看核心。','At M4, an unenhanced Special can upgrade for free once every 60s. Special levels improve Seismic Chorus and Guardian Aria. Core boosts team DMG after shielding.']},
    {min:6, groups:[[5,1],[3,6],[0,2]], style:['震律齐鸣必暴','Guaranteed Seismic Chorus CRIT'],
      reason:['6 影让震律齐鸣必暴，生命带来的额外重击伤害翻倍。特殊技还管守护咏叹，核心负责获盾后的团队增伤。','M6 guarantees a CRIT on Seismic Chorus and doubles the HP-based heavy-hit bonus. Special also improves Guardian Aria. Core raises team DMG after shielding.']}
  ]
};

const categories={
  5:['核心技','Core Skill','M12 2 21 7v10l-9 5-9-5V7z M12 7l4 5-4 5-4-5z'],
  1:['特殊技','Special Attack','M14 2 4 14h7l-1 8 10-13h-7z'],
  0:['普通攻击','Basic Attack','M8 13 18 3h3v3L11 16 M6 11l7 7 M8 16l-5 5 M3 18l3 3'],
  3:['连携与终结技','Chain & Ultimate','M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2'],
  6:['支援技','Assist','M12 2 3 6v5q0 7 9 11 9-4 9-11V6z M12 8v7 M8.5 11.5h7'],
  2:['闪避','Dodge','M3 8h7 M2 12h5 M3 16h4 M10 5l6 7-6 7 M16 5l6 7-6 7']
};
const headings=[['优先培养','First priority'],['其次提升','Next'],['按需补强','As needed']];
function el(tag,cls='',zh='',en=''){
  const node=document.createElement(tag);node.className=cls;node.textContent=zh;
  if(en)node.dataset.i18nEn=en;
  return node;
}
function button(cls,...copy){
  const node=el('button',cls,...copy);node.type='button';return node;
}
function icon(id){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',categories[id][2]);svg.append(path);
  return svg;
}
function jump(node,id){
  const name=id===5?'核心被动':categories[id][0];
  const skills=[...node.closest('#agent-detail-content').querySelectorAll('details.agent-skill')];
  const matches=skills.filter(item=>item.dataset.category===name);
  if(!matches.length)return;
  for(const item of matches)item.open=true;
  const target=matches[0];
  target.querySelector('summary').focus({preventScroll:true});
  target.scrollIntoView({block:'start',inline:'nearest'});
}
function groupCard(ids,index){
  const card=el('section','training-group'),heading=el('h4'),list=el('div','training-links');
  heading.append(el('b','','0'+(index+1)),el('span','',...headings[index]));
  for(const id of ids){
    const link=button('training-skill');
    link.dataset.skill=id;
    link.append(icon(id),el('span','',...categories[id].slice(0,2)));
    link.onclick=()=>jump(link,id);list.append(link);
  }
  card.append(heading,list);return card;
}
function renderTraining(agent){
  const state=buildState(agent.id),entries=skillPriorities[agent.id];
  const source=agent.skillCultivationRecommendation;
  const root=el('section','training'),header=el('div','training-header'),control=el('label','training-cinema');
  header.append(el('h3','','培养建议分组','Skill priorities'));
  const select=el('select');select.id='training-cinema';
  for(let i=0;i<=6;i++){
    const option=el('option','',i+' 影画','M'+i);option.value=i;select.append(option);
  }
  select.value=state.cinema;control.append(el('span','','影画等级','Mindscape'),select);header.append(control);
  const routes=el('div','training-routes'),body=el('div','training-body');
  body.setAttribute('aria-live','polite');
  const footer=el('div','training-footer'),compare=el('details','training-original');
  const sourceRows=el('div','training-source');
  compare.append(el('summary','','查看游戏内分组','In-game groups'),sourceRows);
  footer.append(el('span','','同组内顺序不限，点选技能查看详情。','Skills in a group are tied. Select a skill for details.'),compare);
  root.append(header,routes,body,footer);
  function update(focusRoute=false){
    const entry=entries.filter(item=>item.min<=state.cinema).at(-1);
    if(!entry.alt)state.alt=false;
    const route=state.alt?entry.alt:entry;
    root.dataset.cinema=state.cinema;
    routes.replaceChildren(el('span','training-label','打法','Playstyle'));
    if(!entry.alt)routes.append(el('strong','',...entry.style));
    else for(const opt of [entry,entry.alt]){
      const tab=button('training-option',...opt.style);
      tab.setAttribute('aria-pressed',String(route===opt));
      tab.onclick=()=>{
        state.alt=opt===entry.alt;
        update(true);syncBuildState(agent.id,state);
      };
      routes.append(tab);
    }
    const columns=el('div','training-groups'),copy=el('div','training-why');
    route.groups.forEach((ids,i)=>columns.append(groupCard(ids,i)));
    copy.append(el('p','',...route.reason));
    if(route.tip)copy.append(el('p','training-tip',...route.tip));
    body.replaceChildren(columns,copy);
    const game=source.variants.find(opt=>opt.applicableMindscapes.includes(state.cinema));
    sourceRows.replaceChildren();
    for(const g of game?.groups||source.groups){
      const row=el('p');
      row.append(el('b','','0'+g.order),el('span','',g.skillNames.join(' · '),g.skillNamesEn.join(' · ')));
      sourceRows.append(row);
    }
    if(focusRoute)routes.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  }
  select.onchange=()=>{
    state.cinema=Number(select.value);state.alt=false;
    update();syncBuildState(agent.id,state);
  };
  update();
  return root;
}
return Promise.resolve({renderTraining});
}
let pendingGear;
function loadBundledGear(){
return pendingGear??=import('./disc-planner-core.js?v=20261231-builds-1').then(({samples,propNames,statLabels,stages,STAT_GROUPS,formatProperty,calculatePanel})=>{
const stateFor=buildState;

const el=(tag,cls='',zh='',en='')=>{
  const node=document.createElement(tag);node.className=cls;node.textContent=zh;
  if(en)node.dataset.i18nEn=en;
  return node;
};
const btn=(cls,...text)=>{const b=el('button',cls,...text);b.type='button';return b;};
const label=(pair,cls='')=>el('span',cls,...pair);
const subName=(id,sharp)=>sharp&&id===21103?['普通暴伤','Initial CRIT DMG']:propNames[id];
function plannerLink(gear,state){
  const query=new URLSearchParams({agent:gear.id,tier:stages[state.stage][0],cinema:state.cinema,rank:state.rank,
    four:gear.discs[0].setId,two:gear.discs[5].setId});
  const lang=new URLSearchParams(location.search).get('lang');
  if(lang)query.set('lang',lang);
  return 'disc-planner.html?'+query;
}
const formatRate=raw=>Number((raw/100).toFixed(2))+'%';
function triggerNote(column,short=false){
  const c=column.config;
  if(c.discs[0].setId!=='34400')return null;
  const extra=c.id==='1391'&&c.cinema>0;
  const rolls=column.rolls[20103],rate=Number((column.values[201]/100).toFixed(2));
  if(short){
    const base=formatRate(column.values[201]-rolls*240),formula=base+' + '+rolls+' × 2.4% = '+rate+'%';
    return el('p','gear-window','暴击率 · '+formula+(extra?'，1 影入场另加 12%':''),
      'CRIT Rate · '+formula+(extra?' plus 12% from M1 on entry':''));
  }
  return el('p','gear-window',
    '暴击率词条 × '+rolls+'，场外 '+rate+'%'+(extra?'，1 影入场另加 12%':'')+'。发动强化特殊技或连携技时暴击率需达 50%，才能为全队提供 8% 锐化增伤，持续 25 秒。',
    rolls+' CRIT Rate rolls give '+rate+'% on the stat screen'+(extra?' plus 12% from M1 on entry':'')+'. At 50% CRIT Rate or more, EX Specials and Chain Attacks grant the squad 8% Sharp DMG for 25s.');
}
function slots(ids){
  const box=el('div','gear-slots');
  ids.forEach((id,i)=>{
    const item=el('div','gear-slot');
    item.append(el('b','','0'+(i+4)),label(propNames[id]));box.append(item);
  });
  return box;
}
function setBadge(disc,count,picture){
  const tag=el('span','gear-set');
  tag.append(picture(disc.icon),el('b','',count+'×'),el('span','',disc.name,disc.nameEn));
  return tag;
}
const summary=(zh,en)=>{
  const box=el('details','gear-more');box.append(el('summary','',zh,en));return box;
};
function sourceSheet(sample,column,sources,data,equipment){
  const sheet=summary('查看场外属性来源','Stat panel breakdown');
  sheet.classList.add('gear-source-sheet');
  const groups=sample.focus.map(key=>STAT_GROUPS[key]);
  if(sample.sharp)groups.push(211,213);
  const pair=equipment.discs[column.config.discs[5].setId];
  sheet.append(el('p','gear-fine','两件套 · '+pair.name+' · '+pair.twoPiece,'2pc '+pair.nameEn+' · '+pair.twoPieceEn));
  for(const group of groups)sheet.append(statBreakdown(column,group,sources,data,equipment));
  sheet.append(el('p','gear-fine','以上为实装数值。生命的百分比加成向上取整，其他基础属性及各项转化分别向下取整。战斗增益另计。',
    'These are the actual equipped stats. Percentage HP gains round up. Other base calculations and individual conversions round down. Combat buffs are separate.'));
  return sheet;
}
function allocation(sample,column){
  const box=el('div','gear-allocation');
  const header=el('div','gear-mark'),bar=el('div','gear-bar'),legend=el('div','gear-rolls');
  header.append(el('strong','',column.zh+' · 副词条分配',column.en+' · Substats'),
    el('span','',column.count+' 次有效词条（含初始）',column.count+' useful rolls incl. starting lines'));
  bar.setAttribute('aria-hidden','true');
  sample.sub.forEach(id=>{
    const n=column.rolls[id];
    if(!n)return;
    const item=el('span','gear-roll'),dot=el('i'),segment=el('i');
    item.append(dot,label(subName(id,sample.sharp)),el('b','','× '+n));legend.append(item);
    segment.style.flex=String(n);bar.append(segment);
  });
  const sheet=summary('查看六张盘的词条','Inspect all six discs');
  for(const d of column.config.discs){
    const row=el('div','gear-exact');
    row.append(el('b','','0'+d.slot),label(d.slot<4?[['生命值','HP'],['攻击力','ATK'],['防御力','DEF']][d.slot-1]:propNames[d.mainId]));
    const lines=el('div');
    d.subs.forEach(s=>{
      const tag=el('span',sample.sub.includes(s.id)?'is-useful':'');
      tag.append(label(subName(s.id,sample.sharp)),' ×'+s.rolls);lines.append(tag);
    });
    row.append(lines);sheet.append(row);
  }
  sheet.append(el('p','gear-fine','六张 S 级 +15 盘，每张初始四条、强化五次。灰色词条用于补全盘位，实际可换。','Six S-Rank +15 discs with four starting stats and five upgrades each. Muted filler stats are interchangeable.'));
  box.append(header,bar,legend);
  if(column.config.id==='1481'||column.config.id==='1571'){
    const dialyn=column.config.id==='1481',effect=column.effects.find(e=>e.group===(dialyn?122:211));
    if(effect){
      const bonus=dialyn?effect.bonus:effect.bonus/100;
      box.append(el('p','gear-window',dialyn?
        '入场转化 · 冲击力 '+effect.before+' + '+bonus+' = '+effect.after:
        '核心转化 · 暴击伤害额外提升 '+bonus+'%',
        dialyn?'On entry · Impact '+effect.before+' + '+bonus+' = '+effect.after:
          'Core conversion · +'+bonus+'% CRIT DMG'));
    }
  }
  // Combat-only effects are annotated next to the exact build. Keep the
  // equipment table and planner comparison in their original stat units.
  const id=column.config.id,v=column.values;
  const effect=(zh,en)=>box.append(el('p','gear-window',zh,en));
  const trigger=triggerNote(column);
  if(trigger)box.append(trigger);
  if(sample.window&&v[201]>column.targets[201]){
    const actual=formatRate(v[201]),combat=formatRate(v[201]+sample.window.rate);
    effect('配装实际暴击率 '+actual+'，指定招式实战 '+combat+'。超过 100% 的部分不计收益，表内只列所需值。',
      'Actual CRIT Rate is '+actual+' on the stat screen and '+combat+' for the specified attacks. The table excludes excess above 100% in combat.');
  }
  const bonus=group=>column.effects.filter(x=>x.group===group).reduce((n,x)=>n+x.bonus,0);
  if(['1501','1511','1541','1641','1651'].includes(id)){
    const mastery=id==='1651'?90:bonus(312);
    if(mastery)effect('核心与影画 · 异常精通 +'+mastery+'，未计入场外值。','Core and Mindscape · +'+mastery+' Anomaly Proficiency outside the stat panel.');
  }
  if(id==='1511')effect('初始掌控 '+v[314]+'，核心另加 '+bonus(122)+' 冲击力。','Initial Mastery '+v[314]+' grants '+bonus(122)+' additional Impact via the Core.');
  if(id==='1561')effect('核心转化 · 异常掌控 +'+bonus(314),'Core conversion · +'+bonus(314)+' Anomaly Mastery');
  if(id==='1651'){
    if(column.config.cinema>=2)effect('2 影 · 狩猎序曲期间异常精通另加 35 点，退出后保留 20 秒。','M2 · +35 more Proficiency during the hunting state and for 20s afterward.');
    const am=Math.min(140,10*Math.max(0,Math.floor((v[305]-120)/12)));
    effect('额外能力触发后，异常掌控 +'+am+'，持续 30 秒。','On Additional Ability trigger, +'+am+' Anomaly Mastery for 30s.');
  }
  if(id==='1621')effect('回能转化 · 攻击力 +'+bonus(121)+'，冲击力 +'+bonus(122)+'。','Regen conversion · +'+bonus(121)+' ATK and +'+bonus(122)+' Impact.');
  if(id==='1301'){
    const buff=Math.min(700,280+20*Math.max(0,Math.floor((v[305]-160)/10)));
    effect('准星聚焦生效时，全队攻击力 +'+buff+'。','While the Core buff is active, squad ATK +'+buff+'.');
  }
  if(id==='1521'){
    const ignore=Math.min(25,6+Math.max(0,Math.floor((v[305]-140)/12)));
    effect('毒素生效时，电属性伤害无视 '+ignore+'% 防御力。','With Toxin active, Electric DMG ignores '+ignore+'% DEF.');
  }
  box.append(sheet);
  return box;
}
// Keep the rollable panel separate from the capped benchmark used by the planner.
function armorerSummary(column,data,equipment,sources){
  const box=el('aside','gear-ceiling gear-armorer');
  const {combatRate,chance,conversion,crit,cap}=column.armorer;
  const fmt=n=>formatProperty(201,n,data);
  const title=el('div','gear-cap-title'),gap=cap-column.values[201];
  title.append(el('strong','','实战暴击率 '+fmt(combatRate),'Combat CRIT Rate '+fmt(combatRate)),
    el('span',gap<=0?'is-capped':'','额外锐暴概率 '+fmt(chance),'Laceration chance '+fmt(chance)));
  const amount=Math.abs(gap)/100;
  const goal='场外暴击目标 '+crit.min+'%',goalEn='Panel CRIT target '+crit.min+'%';
  const line=el('p','gear-sharp-goal',
    goal+(gap>0?'，还差 '+amount+' 个百分点。':gap<0?'，溢出 '+amount+' 个百分点。':'，正好达标。'),
    goalEn+(gap>0?' · '+amount+' pp short.':gap<0?' · '+amount+' pp over.':' · Exact match.'));
  const base=el('p','gear-sharp-conversion',
    '普通暴伤 '+fmt(column.values[211])+' 已折算为 '+fmt(conversion)+' 暴击率。锐化攻击暴击时使用锐暴伤害。',
    fmt(column.values[211])+' initial CRIT DMG already adds '+fmt(conversion)+' CRIT Rate. Sharp hits use Laceration DMG on a CRIT.');
  const rules=summary('查看暴击换算与触发条件','CRIT calculation and triggers');
  const trigger=column.config.id==='1601'?
    ['接战获得极昼，持续 20 秒。强化特殊技或执旌·聚锋可刷新。','Eternal Day lasts 20s from battle start. Refresh with an EX Special or Gathering Blades.']:
    ['荆棘玫瑰四件按初始防御判定。达到 1,000 时暴击率提升 8%，达到 1,800 时改为 16%。','4pc Thorned Rose grants 8% CRIT Rate at 1,000 initial DEF or 16% at 1,800.'];
  const additional=column.config.id==='1601'?
    ['队内有击破、防护或另一位锋御时，众愿一心使锐暴伤害从 150% 提至 175%，持续 45 秒。','With a Stun, Defense or another Armorer teammate, the Additional Ability raises Laceration DMG from 150% to 175% for 45s.']:
    ['队内有击破、同属性或另一位锋御时，自身或队友触发毁伤可使锐暴伤害从 150% 提至 175%，持续 40 秒。','With a Stun, same-attribute or another Armorer teammate, triggering the Additional Ability raises Laceration DMG from 150% to 175% for 40s.'];
  const pair=equipment.discs[column.config.discs[5].setId],bonus=combatRate-column.values[201];
  const equation=fmt(column.values[201])+' + '+fmt(bonus)+' = '+fmt(combatRate);
  rules.append(statBreakdown(column,201,sources,data,equipment),
    el('p','gear-pair-effect','两件套 · '+pair.name+' · '+pair.twoPiece,'2pc '+pair.nameEn+' · '+pair.twoPieceEn),
    el('strong','', '实战暴击率 · '+equation,'Combat CRIT Rate · '+equation),
    el('p','gear-combat-bonuses',crit.note,crit.noteEn),el('p','',...trigger),
    el('p','','每 1% 初始暴伤转为 0.35% 暴击率。实战暴击率超过 100% 的部分决定额外锐暴概率，达到 200% 时必定触发。场外面板未计队友和额外能力增益。',
      'Every 1% of initial CRIT DMG gives 0.35% CRIT Rate. The portion above 100% is the chance of an extra Laceration, guaranteed at 200%. The stat panel excludes squad and Additional Ability buffs.'),el('p','',...additional));
  box.append(title,line,base,rules);
  return box;
}
function capSummary(sample,column,data,alternative){
  const box=el('aside','gear-ceiling');
  const {group,cap,zh,en}=sample.comparison;
  const value=column.values[group],reached=value>=cap;
  const fmt=n=>formatProperty(group,n,data);
  const conditional=['1151','1341','1361','1581','1621','1631'].includes(column.config.id);
  const title=el('div','gear-cap-title'),status=el('span',reached?'is-capped':'',
    reached?(conditional?'面板已达门槛':'已封顶'):'还差 '+fmt(cap-value),
    reached?(conditional?'Stat threshold met':'Cap reached'):fmt(cap-value)+' to cap');
  const key=Object.keys(statLabels).find(k=>STAT_GROUPS[k]===group);
  const [stat,statEn]=group===305?['回能 / 秒','Regen/s']:statLabels[key];
  title.append(el('strong','',zh+' · '+stat+' '+fmt(cap),en+' · '+statEn+' '+fmt(cap)),status);
  const actual=el('div','gear-cap-total');
  actual.append(el('span','',column.zh+'配装实值',column.en+' sample'),el('b','',fmt(value)));
  const share=sample.share;
  if(group===201&&['1621','1631'].includes(column.config.id)&&cap<10000){
    actual.append(el('span','','专武另加 '+fmt(10000-cap)+' 暴击率','Signature grants a further '+fmt(10000-cap)+' CRIT Rate'));
  }
  if(share){
    const n=column.rolls[share.stat]+column.rolls[share.flat];
    const units=group===111?['生命','HP']:['攻击','ATK'];
    actual.append(el('span','','未计副词条 '+fmt(share.base)+' ＋ '+n+' 次'+units[0]+'词条',
      'Before substats '+fmt(share.base)+' + '+n+' '+units[1]+' rolls'));
  }
  box.append(title,actual);
  if(!reached&&share?.missing)box.append(el('p','',
    '不装备音擎时，这套主属性在 39 次有效词条内达不到该门槛。表内按实际配装比较。',
    'Without a W-Engine, 39 useful rolls cannot reach the cap with these main stats. Targets use the actual disc stats.'));
  if(reached&&share&&alternative?.values[group]>=cap){
    const cost=col=>col.rolls[share.stat]+col.rolls[share.flat];
    const saved=cost(alternative)-cost(column);
    if(saved>0){
      const zh=group===111?'生命':'攻击',en=group===111?'HP':'ATK';
      box.append(el('p','gear-savings',
        '同档仍是 '+column.count+' 次有效词条。比不装备音擎少用 '+saved+' 次'+zh+'词条，其余属性可以提高。',
        'Still '+column.count+' useful rolls. The signature frees '+saved+' '+en+' rolls compared with an empty W-Engine slot.'));
    }
  }
  if(reached){
    const note={
      '1151':['按基础特殊技 12 级计算，影画额外等级已计入。等级不足时，加油增益会降低。','Assumes base Special Attack Lv. 12 plus Mindscape levels. Lower levels reduce the buff.'],
      '1341':['队内有强攻、异常或支援代理人，且照处于以太帷幕中时，全队增伤才达到 40%。','The 40% squad bonus requires an Attack, Anomaly or Support teammate and an active Ether Veil.'],
      '1581':['三名异常代理人组队且额外能力生效时，可分享 1,600 攻击力。剩余词条优先给异常精通。','With three Anomaly Agents and the Additional Ability, this grants 1,600 ATK. Favor Anomaly Proficiency next.'],
      '1661':['守护咏叹的防御加成上限随特殊技等级变化，生命门槛固定。额外生命仍能提高护盾上限。','Special level changes Guardian Aria’s DEF cap. The HP threshold stays fixed. Extra HP can still improve shields.'],
      '1621':['触发浸染或净化后，对应属性和风属性伤害可享受分享，持续 50 秒。普通队友最多获得 40% 暴伤，锋御队友最多获得 20% 锐暴伤害。','For 50s after Contamination or Cleanse, matching and Wind damage benefit from up to 40% CRIT DMG or 20% Laceration DMG for Armorers.'],
      '1631':['暴击转攻击需要支援、击破或同阵营队友激活额外能力。','CRIT converts to ATK with a Support, Stun or same-faction teammate.'],
      '1361':sample.plan.fourPieceId==='34400'?['额外能力激活时，实战暴击达到 90% 即可吃满追加失衡。','With the Additional Ability, Aftershock Daze caps at 90% combat CRIT Rate.']:['按如影相随三层和额外能力激活计算，达标后优先补暴伤和攻击。','Assumes three Shadow Harmony stacks and the Additional Ability. Favor CRIT DMG and ATK next.']
    }[column.config.id];
    if(note)box.append(el('p','',...note));
    else if(value>cap&&group===201)box.append(el('p','',
      '暴击副词条每次提升 2.4%。超过门槛的部分不计入达标要求。',
      'Each CRIT Rate roll adds 2.4%. Excess points are optional.'));
    else if(value>cap)box.append(el('p','',
      share?(share.base>=cap?'基础配装已经达标，无需再堆这项属性。':'副词条按整次强化，超出部分不计入达标要求。'):'主属性和套装按固定数值生效，超出部分不计入达标要求。',
      share?(share.base>=cap?'The main build already reaches the cap.':'Substats come in whole rolls. Excess points are optional.'):'Main stats and set bonuses come in fixed amounts. Excess points are optional.'));
  }
  return box;
}
const pairReasons={
  sharp:['极限档先比较额外锐暴概率，再选防御力高的搭配。穿透收益取决于敌方防御。','At Peak, compare extra Laceration chance first, then DEF. PEN depends on enemy DEF.'],
  offense:['同类输出套先比较极限档的攻击力或贯穿力 × 暴击期望。同分再比较大毕业和小毕业。属性增伤、穿透和回能需另看敌人与循环。','Compare ATK or Sheer Force × the expected CRIT multiplier at Peak. Advanced and Starter break ties. Elemental DMG, PEN and Regen need a separate matchup or rotation check.'],
  share:['先看各档能否达到分享或护盾门槛。小毕业就能达标时，优先回能，再看还剩多少词条。','Check the buff or shield cap at each tier. If Starter already meets it, favor Energy Regen, then spare rolls.'],
  impact:['先保虎啸分享和套装所需的暴击率。小毕业就能达标时，优先冲击力。','Meet Tiger’s Roar and set requirements first. If Starter meets both, favor Impact.'],
  daze:['先比较各档的追加失衡门槛，均达标时优先冲击力。','Compare each tier against the Aftershock Daze cap, then favor Impact.'],
  regen:['优先保证回能转化，回能相同的套装可按词条质量选择。','Prioritize the Energy Regen conversion. If Regen is equal, choose the better substats.'],
  conversion:['极限档优先满暴，再比较攻击与含核心 F 60% 暴伤的期望。未计队友或额外能力的攻击加成。','Aim for full combat CRIT at Peak, then compare ATK and CRIT including 60% CRIT DMG from Core F. Squad and Additional Ability ATK buffs are excluded.'],
  stun:['优先满足极限档暴击转化。洛克茜同时看回能转化，其他角色再看前两档暴击率。','Prioritize the Peak CRIT conversion. Also check Regen conversion for Roxy, or CRIT at lower tiers for other Stunners.'],
  proficiency:['先保分享门槛，再看异常精通。循环和异常触发频率会改变实际收益。','Prioritize any share cap, then Anomaly Proficiency. Actual results depend on the rotation and Anomaly frequency.'],
  mastery:['优先考虑技能需要的攻击与异常掌控，临时掌控增益另计。','Prioritize ATK and Anomaly Mastery requirements. Temporary Mastery buffs are separate.'],
  route:['沿用当前打法的推荐顺序。实际收益还取决于配队、敌人或技能循环，可按下方实装值选择。','This order follows the selected playstyle. Squad, enemy and rotation can change the result. Compare the equipped stats below.']
};
// Both tabs expose the same pairs and recommendation. Choose a reviewed
// pair to rebuild all tiers, unlike the fixed-roll trial below the panel.
function pairPicker(plan,preferred,active,equipment,picture,onPick){
  const choices=el('div','gear-options');
  if(plan.twoPieceIds.length<2)return choices;
  const title=el('span','','选择二件套','Select a pair');
  choices.setAttribute('role','group');
  choices.setAttribute('aria-label','选择二件套');
  choices.dataset.i18nAriaLabelEn='Select a pair';
  choices.append(title);
  for(const id of plan.twoPieceIds){
    const disc=equipment.discs[id],option=btn('gear-choice');
    option.dataset.id=id;
    option.setAttribute('aria-pressed',String(id===active));
    option.append(picture(disc.icon),el('span','',disc.name,disc.nameEn));
    if(id===preferred)option.append(el('small','','推荐','Auto'));
    option.onclick=()=>onPick(id);
    choices.append(option);
  }
  return choices;
}
function pairComparison(sample,index,data,equipment,choose){
  const preferred=equipment.discs[sample.automatic],active=sample.config.discs[5].setId;
  const auto=sample.options.find(x=>x.config.discs[5].setId===sample.automatic);
  const mode=auto.rating?.kind||'route';
  const box=summary('对比两件套 · 推荐'+preferred.name,'Compare pairs · Recommended '+preferred.nameEn);
  box.classList.add('gear-comparison');
  box.append(el('p','gear-fine',...pairReasons[mode]));
  const column=sample.columns[index];
  const basis=el('div','gear-pair-basis');
  basis.append(el('strong','',column.zh+' · '+column.count+' 次有效词条',column.en+' · '+column.count+' useful rolls'));
  if(sample.pinned){
    const reset=btn('gear-back','恢复自动选择','Use automatic selection');
    reset.onclick=()=>choose('');
    basis.append(reset);
  }
  box.append(basis);
  for(const option of sample.options){
    const c=option.columns[index],id=c.config.discs[5].setId,set=equipment.discs[id];
    const button=btn('gear-candidate');
    button.dataset.id=id;
    button.setAttribute('aria-pressed',String(active===id));
    const name=el('strong','',set.name,set.nameEn);
    const kind=id===active?(sample.pinned?['手选','Manual']:['当前','Current']):id===sample.automatic?['推荐','Auto']:['试用','Try'];
    const header=el('span','gear-pair-basis');
    header.append(name,label(kind));
    const detail=i=>{
      const stats=option.focus.map(key=>statLabels[key][i]+' '+formatProperty(STAT_GROUPS[key],c.values[STAT_GROUPS[key]],data));
      if(c.armorer)stats.push(['实战暴击 ','Combat CRIT '][i]+formatRate(c.armorer.combatRate));
      if(mode==='offense'&&option.rating){
        const relative=100*(option.rating.values[2-index]/auto.rating.values[2-index]-1);
        const delta=relative===0?'0%':Math.abs(relative)<.01?'<0.01%':(relative>0?'+':'')+Number(relative.toFixed(2))+'%';
        stats.push(['同档期望差 ','vs. auto at this tier '][i]+delta);
      }
      return stats.join(' · ');
    };
    const main=i=>c.config.discs.slice(3).map(d=>propNames[d.mainId][i]).join(' / ');
    button.append(header,el('span','',set.twoPiece+' · '+main(0),set.twoPieceEn+' · '+main(1)),
      el('span','gear-pair-stats',detail(0),detail(1)));
    button.onclick=()=>choose(id);
    box.append(button);
  }
  return box;
}
// Trial changes only the set IDs. Keep the sample immutable and separate
// from both the planner save and the optimized 4+2 recommendations.
function trialSets(trial,sample,column,agent,profile,equipment,data){
  const view=summary('试换任意套装','Try other Drive Disc sets');
  view.classList.add('gear-custom');
  const original=column.config;
  const defaults=original.discs.map(d=>d.setId);
  const patterns=[[4,2],[2,2,2],[1,1,1,1,1,1]];
  const controls=el('div','gear-patterns'),picks=el('div','gear-picks'),out=el('div','gear-result');
  out.setAttribute('aria-live','polite');
  const reset=btn('gear-restore','恢复本档','Reset');
  const tabs=patterns.map((pattern,i)=>{
    const tab=i===2?btn('','逐盘','By slot'):btn('',pattern.join(' + '));
    tab.onclick=()=>{trial.mode=i;selectors();};
    return tab;
  });
  reset.onclick=()=>{trial.ids=null;selectors();render();};
  controls.append(...tabs,reset);
  function selectors(){
    const ids=trial.ids||defaults;
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(trial.mode===i)));
    let offset=0;
    picks.replaceChildren();
    const groups=patterns[trial.mode];
    picks.dataset.count=groups.length;
    for(const length of groups){
      const start=offset,end=offset+=length;
      const slots='0'+(start+1)+(length===1?'':'–0'+end);
      const field=el('label'),select=el('select');
      const id=ids.slice(start,end).every(k=>k===ids[start])?ids[start]:'';
      if(!id){
        const mixed=el('option','','混搭','Mixed');mixed.value='';mixed.disabled=true;select.append(mixed);
      }
      for(const [key,set] of Object.entries(equipment.discs)){
        const item=el('option','',set.name,set.nameEn);item.value=key;select.append(item);
      }
      select.value=id;
      select.onchange=()=>{
        trial.ids=(trial.ids||defaults).slice();
        trial.ids.fill(select.value,start,end);
        select.querySelector('option[disabled]')?.remove();
        render();
      };
      field.append(el('span','',slots),select);picks.append(field);
    }
  }
  function render(){
    const ids=trial.ids||defaults;
    const c={...original,discs:original.discs.map(d=>({...d,setId:ids[d.slot-1]}))};
    const panel=calculatePanel(c,data,true);
    const groups=new Set(sample.focus.map(k=>STAT_GROUPS[k]));
    if(sample.sharp){groups.add(213);groups.add(211);}
    for(const g of Object.keys(panel.values).map(Number)){
      if(g!==30502&&panel.values[g]!==column.values[g]&&panelStatName(g))groups.add(g);
    }
    const table=el('table','gear-trial-table'),header=table.createTHead().insertRow(),body=table.createTBody();
    for(const pair of [['场外属性','Stat'],['原配装','Original'],['试换后','Trial'],['变化','Change']]){
      const th=el('th','',...pair);th.scope='col';header.append(th);
    }
    const math=summary('试换后的属性来源','Trial stat breakdown');
    math.open=Boolean(out.querySelector('details')?.open);
    for(const g of groups){
      const row=body.insertRow(),before=column.values[g],after=panel.values[g],delta=after-before;
      const th=el('th','',...panelStatName(g,sample.sharp));th.scope='row';row.dataset.stat=g;row.append(th);
      for(const [i,n] of [before,after,delta].entries()){
        const cell=row.insertCell(),fmt=lang=>i===2&&!n?'—':(i===2&&n>0?'+':'')+formatPanelValue(g,n,lang);
        cell.append(el('span','',fmt('zh-CN'),fmt('en-US')));
      }
      math.append(statBreakdown({...panel,armorer:sample.sharp},g,panel.sources,data,equipment));
    }
    out.replaceChildren(table);
    if(sample.sharp){
      const resolved=resolveGraduation(agent,profile,equipment,c.cinema,c.weaponId?c.refinement:0,
        {...c,initialDefense:panel.values[131]});
      const crit=resolved.rows.find(row=>row.key==='critRate');
      const {rate,chance,cap}=armorerCombat(panel,crit);
      const formula=formatRate(panel.values[201])+' + '+formatRate(20000-cap)+' = '+formatRate(rate);
      out.append(el('p','gear-trial-crit',
        '实战暴击率 '+formula+'，额外锐暴概率 '+formatRate(chance)+'。场外目标 '+formatRate(cap)+'。',
        'Combat CRIT Rate '+formula+'. Extra Laceration chance '+formatRate(chance)+'. Panel target '+formatRate(cap)+'.'),
        el('p','gear-fine',crit.note,crit.noteEn));
    }
    out.append(renderSetEffects(panel,equipment),math);
  }
  function init(){
    if(view.children.length>1)return;
    view.append(el('p','gear-fine',column.zh+' · 只更换套装，保留当前音擎和六张盘的主副词条。百分比变化按百分点计算。试换不写入存档。',
      column.en+' · Test set bonuses with the same W-Engine, main stats and rolls. Changes to % stats are in percentage points. Your saved build stays unchanged.'),
      controls,picks,out);
    selectors();render();
  }
  view.open=trial.open;
  if(view.open)init();
  view.ontoggle=()=>{if(view.isConnected){trial.open=view.open;if(view.open)init();}};
  return view;
}
function graduationOptions(agent,build,profile,equipment,data,picture,navigate){
  const state=stateFor(agent.id);
  let firstRender=true;
  let compareOpen=false;
  const trial={mode:0,open:false,ids:null};
  return {state,render(config,planner,rerender){
    if(!firstRender)syncBuildState(agent.id,state);
    firstRender=false;
    const sample=samples(build,agent,profile,equipment,data,config.cinema,config.refinement,{...state,compare:true});
    const {columns,focus}=sample,gear=sample.config;
    // The legacy guide renders below this view. Match its equipment assumption
    // to the real six discs instead of inferring a high DEF set bonus.
    if(sample.sharp){
      const chosen=columns[state.stage];
      Object.assign(config.rows.find(row=>row.key==='critRate'),chosen.armorer.crit,{
        configurationNote:'按本套驱动盘的实际防御力计算，初始暴伤转化已计入场外暴击率。',
        configurationNoteEn:'Uses the DEF of these discs. Initial CRIT DMG conversion is already included in panel CRIT Rate.'
      });
    }
    const alternative=sample.share&&config.refinement?samples(build,agent,profile,equipment,data,config.cinema,0,state).columns:null;
    const root=el('div','gear-view'),info=el('div','gear-info'),engine=equipment.engines[gear.weaponId];

    info.append(el('span','gear-engine',engine?'专武 · '+engine.name+' '+gear.refinement+' 阶':'未装备音擎',
      engine?'Signature · '+engine.nameEn+' R'+gear.refinement:'No W-Engine equipped'));
    const delta=btn('gear-delta','显示提升','Show gains');
    info.append(delta);
    const table=el('table','gear-table'),head=table.createTHead().insertRow(),body=table.createTBody();
    const initial=el('th','',...(sample.sharp?['场外面板','Stat panel']:['场外目标','Stat goal']));initial.scope='col';head.append(initial);
    const toolbar=el('div','gear-action'),jump=btn('gear-link');
    jump.append(setBadge(equipment.discs[gear.discs[0].setId],4,picture),el('span','gear-plus','+'),
      setBadge(equipment.discs[gear.discs[5].setId],2,picture),el('span','gear-arrow','配盘依据 →','Build notes →'));
    jump.onclick=()=>navigate('discs');
    if(sample.options.length>1){
      const picker=pairPicker(sample.plan,sample.automatic,gear.discs[5].setId,equipment,picture,two=>{
        if(two===gear.discs[5].setId)return;
        const host=root.parentElement;
        const focus=picker.contains(document.activeElement);
        selectPair(two);
        if(focus)host?.querySelector('.gear-options [aria-pressed=true]')?.focus({preventScroll:true});
      });
      toolbar.append(picker);
    }
    toolbar.append(jump,slots(gear.discs.slice(3).map(d=>d.mainId)));
    const capBox=el('div');capBox.setAttribute('aria-live','polite');
    const details=el('div','gear-selection');details.setAttribute('aria-live','polite');
    const comparisons=el('div','gear-comparison-host'),trialHost=el('div');
    const buttons=columns.map((column,i)=>{
      const th=el('th'),button=btn('gear-stage');th.scope='col';
      const bars=el('span','gear-signal');
      bars.setAttribute('aria-hidden','true');
      for(let j=0;j<=i;j++)bars.append(el('i'));
      button.append(bars,el('span','',column.zh,column.en));
      button.onclick=()=>choose(i);
      button.onkeydown=e=>{
        if(['ArrowLeft','ArrowRight'].includes(e.key)){
          e.preventDefault();const next=(i+(e.key==='ArrowRight'?1:2))%3;choose(next);buttons[next].focus({preventScroll:true});
        }
      };
      th.append(button);head.append(th);return button;
    });
    function selectPair(two){
      state.four=(two||sample.plan!==build.sets[0])?sample.plan.fourPieceId:'';
      state.two=two;
      compareOpen=Boolean(comparisons.querySelector('details')?.open);
      rerender();
    }
    function choose(index,initial=false){
      state.stage=index;
      if(!initial)syncBuildState(agent.id,state);
      table.dataset.stage=columns[index].key;
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
      const open=details.querySelector('details')?.open;
      const keepSources=details.querySelector('.gear-source-sheet')?.open;
      const sources=calculatePanel(columns[index].config,data,true).sources;
      const sheet=sourceSheet(sample,columns[index],sources,data,equipment);
      sheet.open=Boolean(keepSources);
      details.replaceChildren(allocation(sample,columns[index]),sheet);
      if(sample.sharp){
        const open=capBox.querySelector('details')?.open;
        capBox.replaceChildren(armorerSummary(columns[index],data,equipment,sources));
        capBox.querySelector('details').open=Boolean(open);
      }else if(sample.comparison)capBox.replaceChildren(capSummary(sample,columns[index],data,alternative?.[index]));
      details.querySelector('details').open=Boolean(open);
      trialHost.replaceChildren(trialSets(trial,sample,columns[index],agent,profile,equipment,data));
      planner.href=plannerLink(gear,state);
      if(sample.options.length>1){
        const open=comparisons.querySelector('details')?.open??compareOpen;
        const view=pairComparison(sample,index,data,equipment,selectPair);
        comparisons.replaceChildren(view);
        view.open=open;
        compareOpen=open;
        view.ontoggle=()=>{if(view.isConnected)compareOpen=view.open;};
      }
    }
    function renderNumbers(){
      delta.setAttribute('aria-pressed',String(state.delta));
      body.replaceChildren();
      const rows=focus.map(key=>[STAT_GROUPS[key],key==='energyRegen'?['回能 / 秒','Regen/s']:statLabels[key]]);
      if(sample.sharp)rows.push([213,['锐暴伤害','Laceration DMG']],[211,['普通暴伤','Initial CRIT DMG']]);
      for(const [g,names] of rows){
        const row=body.insertRow(),th=el('th','',...names);
        row.dataset.stat=String(g);
        th.scope='row';row.append(th);
        columns.forEach((col,i)=>{
          const field=sample.sharp?'values':'targets';
          const td=row.insertCell(),n=col[field][g],diff=n-columns[0][field][g],compare=state.delta&&i;
          const value=compare?(diff>0?'+':'')+formatProperty(g,diff,data):formatProperty(g,n,data);
          td.append(el('span','',compare&&!diff?'—':value));
          td.onclick=()=>choose(i);
        });
      }
    }
    delta.onclick=()=>{state.delta=!state.delta;syncBuildState(agent.id,state);renderNumbers();};
    renderNumbers();choose(state.stage,true);
    const frame=el('div','gear-frame');frame.append(table);
    root.append(info,frame,el('p','gear-fine','点选一列查看配装。提升以小毕业为基准，百分比按百分点计算。','Select a column to inspect the build. Gains are relative to Starter, in percentage points for % stats.'));
    if(sample.comparison)root.append(capBox);
    if(config.cinema===6&&['1451','1491','1661'].includes(agent.id)){
      const windowName={'1451':['帷幕内的合唱','Chorus in the Veil'],'1491':['潜心创作期间的攻击','attacks in the 8s EX window'],'1661':['震律齐鸣','the enhanced EX Special']}[agent.id];
      root.append(el('p','gear-callout','6 影下，'+windowName[0]+'必定暴击。此方案优先暴伤，其他招式仍看暴击率。',
        'M6 guarantees a CRIT for '+windowName[1]+'. This build favors CRIT DMG. Other hits still use CRIT Rate.'));
    }else if(!sample.sharp&&sample.comparison?.group!==201&&focus.includes('critRate')&&sample.limit<100){
      root.append(el('p','gear-callout','按指定招式和增益全覆盖估算，面板暴击留到 '+Number(sample.limit.toFixed(2))+'% 即可。覆盖不足时可提高。','With full trigger coverage, budget '+Number(sample.limit.toFixed(2))+'% CRIT Rate on the stat screen. Allow more for lower uptime.'));
    }
    root.append(toolbar,comparisons,trialHost,details);
    const mechanism=el('div','gear-advice');
    if(agent.id!=='1661'&&!sample.sharp&&sample.plan.conditions?.[0]){
      mechanism.append(el('p','',sample.plan.conditions[0],sample.plan.conditionsEn[0]));
      root.append(mechanism);
    }
    const method=summary('三档目标怎么算','How the tiers work');
    if(sample.sharp)method.append(el('p','',
      '自动配装先比较极限档的额外锐暴概率，概率相同时优先防御更高的两件套。小毕业和大毕业保留防御词条，极限追求优先保证额外锐暴。先用最少词条达标，同样次数下尽量少溢出，其余分配给防御。规划器只看所需暴击率和防御，不单独要求普通暴伤。',
      'Auto selection compares CRIT and DEF pairs by Peak Laceration chance, then DEF. Starter and Advanced reserve DEF rolls. Peak prioritizes guaranteed Laceration with the fewest rolls, then the least excess. Remaining rolls go to DEF. The planner counts the conversion once and sets no separate CRIT DMG goal.'));
    else if(sample.comparison?.group===201&&agent.id!=='1361')method.append(el('p','',
      '极限追求优先达到转化门槛。表中只列所需暴击率，所选配装的实际数值见表下方。',
      'Peak prioritizes the conversion cap. The table shows the required CRIT Rate. The selected build’s actual value appears below.'));
    if(sample.window){
      const bonuses=sample.window.active;
      method.append(el('p','',
        '先满足技能与套装条件。普通暴击期望倍率为 1 + 实战暴击率（最多 100%）× 实战暴伤。只估算指定招式，不计队友增益。',
        'After skill and set requirements, compare 1 + combat CRIT Rate (capped at 100%) × combat CRIT DMG. Applies to the listed attacks without squad buffs.'));
      if(['Attack','Rupture'].includes(data.agents[agent.id].ProfessionType)||agent.id==='1091')method.append(el('p','',
        '在主属性不变的前提下，比较场外攻击力或贯穿力乘以暴击期望的结果，分配输出词条。实战中额外的攻击力或贯穿力会改变最合适的分配。',
        'With main stats fixed, compare initial ATK or Sheer Force × the expected CRIT multiplier. Extra ATK or Sheer Force in combat can shift the best split.'));
      if(bonuses.length)method.append(el('p','',
        '分配时计入的实战暴伤为 '+bonuses.map(x=>x.zh+' +'+x.amount+'%').join('、')+'。这些增益不计入场外值。',
        'Combat CRIT DMG used for allocation only · '+bonuses.map(x=>x.en+' +'+x.amount+'%').join(', ')+'.'));
    }
    if(sample.share)method.append(el('p','','优先用最少词条达到分享门槛。若该档无法达标，按本套主属性下能达到的数值计算。','Meet share caps with as few rolls as possible. When out of reach, use the best achievable value for this tier and these main stats.'));
    method.append(el('p','','DUKE 在所选 4 + 2 上分别分配 21、31、39 次有效副词条，包含初始词条。三档分别模拟成型、进阶和高投入配装，极限追求代表高投入样例。','DUKE allocates 21, 31 and 39 useful rolls including starting lines to the selected 4 + 2. Peak is a high-investment example.'),
      el('p','','角色与所选专武均为 60 级。不装备音擎时不计任何音擎属性或效果。场外值包含初始转化，触发增益只影响词条分配。冲击力、回能等没有副词条的属性可保持相同。','Agent and signature are Lv. 60. An empty W-Engine slot grants no stats or effects. Initial conversions are included. Conditional buffs inform roll choices only. Stats without substats, such as Impact and Energy Regen, can stay fixed.'),
      el('p','gear-fine','技能与套装依据 · Gachabase 正式服 · 面板复核 2026-12-31','Skills and sets · Gachabase release · Panels reviewed 2026-12-31'));
    root.append(method);
    return root;
  }};
}

function renderBuild(agent,build,equipment,tools){
  const {picture,sourceLink,renderSlotFiveGuide,renderSlotFiveSources,navigate}=tools;
  const root=el('section','gear-view gear-build');
  const state=stateFor(agent.id);
  const header=el('div','gear-title'),go=btn('gear-back','查看此方案面板 →','View build stats →');
  const recommendation=el('div','gear-recommendation'),link=el('a','graduation-planner');
  recommendation.setAttribute('aria-live','polite');
  const calculate=(four,two)=>tools.profile?
    samples(build,agent,tools.profile,equipment,tools.panelData,state.cinema,state.rank,{four,two}):null;
  go.onclick=()=>navigate('graduation');
  header.append(el('h3','','驱动盘搭配','Drive Discs'),go);
  const planList=el('div','gear-switch'),stage=el('div','gear-sets');
  root.append(header,planList,stage);
  function card(id,n){
    const disc=equipment.discs[id],part=el('article','gear-piece');
    part.append(setBadge(disc,n,picture));
    const effect=(count,zh,en)=>{
      const line=el('p','gear-effect');
      line.append(el('b','gear-count',count+' 件',count+'pc'),el('span','',zh,en));part.append(line);
    };
    effect(2,disc.twoPiece,disc.twoPieceEn);
    if(n===4)effect(4,disc.fourPiece,disc.fourPieceEn);
    if(disc.source?.provider==='Gachabase')part.append(sourceLink(disc.source));
    return part;
  }
  function preview(index,initial=false){
    const plan=build.sets[index];
    [...planList.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));
    const copy=el('div','gear-reason');
    copy.append(el('p','',plan.reason,plan.reasonEn));
    if(plan.conditions?.length)copy.append(el('p','gear-note',plan.conditions[0],plan.conditionsEn[0]));
    const group=el('div','gear-pair'),two=el('div','gear-two');
    two.setAttribute('aria-live','polite');
    const automatic=calculate(plan.fourPieceId);
    const preferred=automatic?.config.discs[5].setId||plan.twoPieceIds[0];
    const pinned=initial&&plan.fourPieceId===state.four&&plan.twoPieceIds.includes(state.two);
    function choose(id,manual=true){
      const sample=id===preferred?automatic:calculate(plan.fourPieceId,id);
      recommend(sample,plan,id);
      if(manual||!initial){
        state.four=manual||index?plan.fourPieceId:'';
        state.two=manual?id:'';
        syncBuildState(agent.id,state);
      }
      for(const b of choices.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.id===id));
      const part=card(id,2);
      if(id!==preferred){
        const prev=equipment.discs[preferred];
        const trade=el('div','gear-trade');
        trade.append(el('span','','换下 '+prev.name,'Replaces '+prev.nameEn),
          el('span','',prev.twoPiece,prev.twoPieceEn));
        part.append(trade);
      }
      two.replaceChildren(part);
    }
    const selected=pinned?state.two:preferred;
    const choices=pairPicker(plan,preferred,selected,equipment,picture,choose);
    group.append(card(plan.fourPieceId,4),two);choose(selected,false);
    stage.replaceChildren(copy,choices,group);
  }
  if(build.sets.length>1){
    build.sets.forEach((plan,i)=>{
      const disc=equipment.discs[plan.fourPieceId];
      const button=btn('gear-choice',(i?plan.recommendedWith?'锋御队 · ':'备选 · ':'首选 · ')+disc.name,
        (i?plan.recommendedWith?'Armorer · ':'Option · ':'First · ')+disc.nameEn);
      button.onclick=()=>preview(i);planList.append(button);
    });
  }
  function recommend(sample,plan,id){
    const model=sample?.model||build,gear=sample?.config;
    const main=gear?gear.discs.slice(3).map(d=>d.mainId):[4,5,6].map(i=>model.mainStatIds[i][0]);
    const sub=el('div','gear-priorities'),primary=model.effectiveSubstats.primaryIds.length;
    sub.append(el('strong','',primary?'副词条优先级':'补充个人输出',primary?'Substat priority':'Personal damage only'));
    const guaranteed=state.cinema===6&&['1451','1491','1661'].includes(agent.id);
    const priority=model.review.sub.filter(k=>!guaranteed||k!==20103);
    priority.forEach((key,i)=>{
      const item=el('span','gear-prio');item.append(el('b','',String(i+1)),label(subName(key,sample?.sharp)));sub.append(item);
    });
    const extra=summary('主词条备选与取舍','Main stat alternatives');
    extra.open=Boolean(recommendation.querySelector('details')?.open);
    for(const slot of [4,5,6]){
      const ids=model.mainStatIds[slot].filter(key=>key!==main[slot-4]),guide=slot===5&&renderSlotFiveGuide(model);
      if(!ids.length&&!guide)continue;
      const line=el('p');line.append(el('strong','',slot+' 号位  ','Slot '+slot+'  '));
      if(guide)line.append(guide);
      else ids.forEach((key,i)=>{if(i)line.append(' / ');line.append(label(propNames[key]));});
      extra.append(line);
    }
    if(guaranteed)extra.append(el('p','gear-fine','6 影指定招式必定暴击，优先补暴伤。其他招式仍看暴击率。','At M6, favor CRIT DMG for guaranteed critical hits. Other moves still use CRIT Rate.'));
    else if(priority.includes(20103)&&!sample?.sharp)extra.append(el('p','gear-fine','满足技能和套装的暴击率要求后，优先补其他有效属性。','After meeting skill and set CRIT Rate requirements, invest in other useful stats.'));
    recommendation.replaceChildren(el('h4','','推荐主词条','Recommended main stats'),slots(main),sub);
    if(sample){
      const column=sample.columns[state.stage],trigger=triggerNote(column,true);
      if(trigger)recommendation.append(trigger);
      if(sample.sharp){
        const rate=formatRate(column.armorer.combatRate);
        recommendation.append(el('p','gear-fine',column.zh+' · 防御 '+column.values[131]+'，指定招式实战暴击率 '+rate+'。额外锐暴在 200% 时必定触发。',
          column.en+' · '+column.values[131]+' DEF and '+rate+' combat CRIT Rate on the specified attacks. The second Laceration check is guaranteed at 200%.'));
      }else if(!trigger&&main[0]!==model.mainStatIds[4][0]&&!guaranteed){
        recommendation.append(el('p','gear-fine','4 号主词条已按当前影画、音擎和套装调整。','Disc 4 accounts for the selected Mindscape, W-Engine and sets.'));
      }
    }
    if(extra.children.length>1)recommendation.append(extra);
    link.href=plannerLink(gear||{id:agent.id,discs:{0:{setId:plan.fourPieceId},5:{setId:id}}},state)+'#disc-farming';
  }
  const first=build.sets.findIndex(p=>p.fourPieceId===state.four);
  preview(Math.max(0,first),true);
  root.append(recommendation);
  const proof=summary('技能依据与延伸阅读','Skill details and further reading');
  if(build.mechanicsSource)proof.append(sourceLink(build.mechanicsSource));
  for(const record of build.evidence||[]){
    if(record.name)proof.append(el('h4','',record.name,record.nameEn));
    proof.append(el('p','agent-prose',record.text,record.textEn));
  }
  if(build.slot5Guide)proof.append(el('p','gear-fine','外部攻略供延伸阅读。上方排序由 DUKE 按技能和套装效果评估。','External guides are provided for context. DUKE ranks the builds using skills and set effects.'),renderSlotFiveSources(build.slot5Guide));
  link.append(el('strong','','查看刷盘建议 ↗','View farming advice ↗'),el('span','','按现有配装找出更值得替换的号位','Identify the best slots to improve with your current gear'));
  root.append(proof,link);
  return root;
}
return {graduationOptions,renderBuild};
}).catch(error=>{pendingGear=null;throw error;});
}
return {carryBuildState,loadTrainingUI,loadBundledGear};
})();
import portraitAssets from './agent-card-portraits.js?v=20261107-refresh-launch-1';
import {armorerCombat} from './disc-set-effects.js?v=20261231-builds-1';
import {resolveGraduation,renderGraduation} from './agent-graduation.js?v=20261231-builds-1';
import {statBreakdown,panelStatName,formatPanelValue,renderSetEffects,renderSlotFiveGuide,renderSlotFiveSources} from './disc-panel-display.js?v=20261231-builds-1';
import {betaTabsFor,previewLabel,renderBetaTab,renderSkills as renderLeveledSkills,statsTable} from './agent-beta.js?v=20261202-pages-live34-1';
const $ = id => document.getElementById(id);
const el = (tag, cls = '', text = '') => { const node = document.createElement(tag); node.className = cls; node.textContent = text; return node; };
const tabs = [['intro','角色介绍'],['graduation','毕业面板'],['skills','技能'],['cinema','影画'],['engine','专属音擎'],['discs','驱动盘']];
const agentTabs = agent => [...(agent.officialPreview ? [tabs[0]] : tabs),...(agent.beta ? betaTabsFor(agent.beta) : [])];
const rankLabel = agent => agent.rank ? `${agent.rank} 级` : '';
const filterRank = agent => agent.rank || agent.beta?.rank || '';
const previewFilter = 'official-preview';
const betaFilter = 'beta';
const bilingual = (tag,cls,zh,en) => {const node=el(tag,cls,zh);node.dataset.i18nEn=en;return node;};
// Archive links use X.Y.0, while preview dossiers may store X.Y.
function debutVersion(value) {
  const match = /^(\d+\.\d+)(?:\.\d+)?$/.exec(value || '');
  return match ? match[1] + '.0' : '';
}
function matchesVersion(agent,value) {
  if(!value)return true;
  if(value==='released')return !agent.officialPreview;
  if(value===previewFilter)return !!agent.officialPreview;
  if(value===betaFilter)return !!agent.beta;
  return debutVersion(agent.introducedVersion || agent.beta?.debutBetaVersion) === value;
}
const colors = {物理:'#b59b64',火:'#d97657',燎源:'#d97657',冰:'#63acbc',电:'#9578c4',以太:'#b677a8',烈霜:'#67a1bd',玄墨:'#8266b3',风:'#67ad91',流明:'#c5a56a'};
let roster = [], equipment = {}, builds = {}, catalog = {}, selected = null, selectedTab = 'intro', opener = null;
let version = '', graduation = {}, detailsBytes = 0, detailGeneration = 0, previewDiscNames = {};
let gearUI,panelData;
const loadGearUI=()=>loadBundledGear();
const assets = {
  panel:'disc-planner-data.json?v=96364a05a5fa64cd',
  directory:'agent-previews.json?v=20261230-program-1',
  details:'agent-details.json?v=20261219-refresh-1',
  equipment:'agent-equipment.json?v=20261210-map-update-1',
  builds:'agent-builds.json?v=20261231-builds-1',
  graduation:'agent-graduation.json?v=20261209-archive-refresh-1',
  beta:'agent-beta.json?v=20261225-program-1',
};
const downloads = new Map(), failures = new Set();
const dialog = $('agent-dialog');
const text = value => typeof value === 'string' ? value : value == null ? '' : String(value);
const color = agent => colors[agent.elementKey] || '#8791c9';
function localized(tag,cls,zh,en) {
  const node=el(tag,cls);setLocalizedText(node,zh,en);return node;
}
function setLocalizedText(node,zh,en) {
  if(typeof en==='string' && en.trim())node.dataset.i18nEn=en;else delete node.dataset.i18nEn;
  node.textContent=text(zh);
}
const prose = (value,valueEn) => localized('p','agent-prose',text(value),valueEn);
function sourceLink(source) {
  const link=localized('a','agent-beta-link','查看 Gachabase 原文 ↗','View Gachabase source ↗');
  for(const [key,value] of [['sourceZh',source?.url],['sourceEn',source?.urlEn]]) {
    try{const url=new URL(value);if(url.protocol==='https:' && url.hostname==='zzz.gachabase.net')link.dataset[key]=url.href;}catch{}
  }
  if(!link.dataset.sourceZh)return new DocumentFragment();
  link.href=window.DUKE_I18N.language==='en' && link.dataset.sourceEn ? link.dataset.sourceEn : link.dataset.sourceZh;
  link.target='_blank';link.rel='noopener noreferrer';return link;
}
function releaseSource(source) {
  const box=el('div','agent-release-source');
  if(source?.provider!=='Gachabase')return box;
  box.append(localized('strong','',`Gachabase · ${source.version} 正式服`,`Gachabase · ${source.version} release`));
  const revision=`${source.version} · D ${source.revision} / R ${source.resourceRevision}`;
  const details=el('details','agent-source-fold');details.append(localized('summary','','来源与修订','Source and revision'),localized('p','agent-source-note',`${revision} · 核对：${source.checkedAt}`,`${revision} · Checked: ${source.checkedAt}`),sourceLink(source));box.append(details);
  return box;
}
const note = value => el('p', 'agent-section-note', value);
const values = value => Array.isArray(value) ? value : value ? [value] : [];
// Lossless preview assets: byte ranges are verified before becoming browser URLs.
let previewBundles = null;
const packedPictures = new Map(), packedImageCache = new Map();
let packedImageBytes = 0;
const packedImageLimit = 24 * 1024 * 1024;
const packedImageObserver = new IntersectionObserver(entries => {
  for(const entry of entries)if(entry.isIntersecting){
    packedImageObserver.unobserve(entry.target);
    packedPictures.get(entry.target)?.start();
  }
}, {rootMargin:'120px'});
function installPreviewBundles(index) {
  index={version:index?.version??1,bundles:[...(index?.bundles||[]),...portraitAssets.bundles],assets:{...(index?.assets||{}),...portraitAssets.assets}};
  const validHash=value=>/^[a-f0-9]{64}$/.test(value || '');
  if(index.version!==1 || !Array.isArray(index.bundles) || !index.assets || typeof index.assets!=='object')throw new Error('Invalid media index');
  const packs=new Map();
  for(const pack of index.bundles){
    if(!/^assets\/agent-previews\/bundles\/[\w-]+\.bin$/.test(pack.path || '') || packs.has(pack.path) || !Number.isSafeInteger(pack.bytes) || pack.bytes<=0 || pack.bytes>24*1024*1024 || !validHash(pack.sha256))throw new Error('Invalid media container');
    packs.set(pack.path,pack);
  }
  for(const [path,asset] of Object.entries(index.assets)){
    if(!/^assets\/agent-previews\/[\w/-]+\.(?:png|jpe?g|webp|gif|mp4)$/.test(path) || !Number.isSafeInteger(asset.bytes) || asset.bytes<=0 || asset.bytes>64*1024*1024 || !validHash(asset.sha256) || !Array.isArray(asset.parts) || !asset.parts.length || !['image/png','image/jpeg','image/webp','image/gif','video/mp4'].includes(asset.mimeType))throw new Error('Invalid media asset');
    let size=0;
    for(const part of asset.parts){
      const pack=packs.get(part.bundle);
      if(!pack || !Number.isSafeInteger(part.offset) || part.offset<0 || !Number.isSafeInteger(part.length) || part.length<=0 || part.offset+part.length>pack.bytes || !validHash(part.sha256))throw new Error('Invalid media range');
      size+=part.length;
    }
    if(size!==asset.bytes)throw new Error('Invalid media size');
  }
  previewBundles={...index,packs};
}
async function mediaHash(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
async function fetchMediaPart(part,signal) {
  const pack=previewBundles.packs.get(part.bundle),end=part.offset+part.length-1;
  const response=await fetch(part.bundle+'?v='+pack.sha256,{headers:{Range:`bytes=${part.offset}-${end}`},signal});
  const partial=response.status===206;
  const reject=async message=>{await response.body?.cancel().catch(()=>{});throw new Error(message);};
  if(!partial && response.status!==200)return reject('Media request failed');
  if(partial && response.headers.get('Content-Range')!==`bytes ${part.offset}-${end}/${pack.bytes}`)return reject('Unexpected media range');
  const expectedBody=partial ? part.length : pack.bytes,declared=response.headers.get('Content-Length');
  if(declared!==null && Number(declared)!==expectedBody)return reject('Unexpected media length');
  if(!response.body)throw new Error('Missing media stream');
  const reader=response.body.getReader(),bytes=new Uint8Array(part.length),start=partial ? 0 : part.offset,stop=start+part.length;
  let cursor=0,written=0;
  try {
    while(true){
      signal?.throwIfAborted();
      const {done,value}=await reader.read();
      if(done)break;
      const next=cursor+value.byteLength;
      if(next>expectedBody)throw new Error('Oversized media response');
      const from=Math.max(cursor,start),to=Math.min(next,stop);
      if(to>from){bytes.set(value.subarray(from-cursor,to-cursor),written);written+=to-from;}
      cursor=next;
      // A server ignoring Range may send a whole pack. Stop at the requested
      // segment instead of reading later videos while displaying an image.
      if(!partial && cursor>=stop){await reader.cancel();break;}
    }
    if(written!==part.length || (partial && cursor!==part.length))throw new Error('Truncated media response');
  } finally {await reader.cancel().catch(()=>{});reader.releaseLock();}
  signal?.throwIfAborted();
  if(await mediaHash(bytes)!==part.sha256)throw new Error('Media range verification failed');
  signal?.throwIfAborted();
  return bytes;
}
async function loadPackedMedia(path,signal) {
  const asset=previewBundles?.assets[path];
  if(!asset)throw new Error('Media asset is not indexed');
  const cached=packedImageCache.get(path);
  if(cached){packedImageCache.delete(path);packedImageCache.set(path,cached);signal?.throwIfAborted();return cached;}
  const bytes=new Uint8Array(asset.bytes);let offset=0;
  for(const part of asset.parts){const chunk=await fetchMediaPart(part,signal);bytes.set(chunk,offset);offset+=chunk.length;}
  if(await mediaHash(bytes)!==asset.sha256)throw new Error('Media verification failed');
  signal?.throwIfAborted();
  const blob=new Blob([bytes],{type:asset.mimeType});
  if(asset.mimeType.startsWith('image/') && blob.size<=packedImageLimit){
    const old=packedImageCache.get(path);if(old)packedImageBytes-=old.size;
    packedImageCache.delete(path);packedImageCache.set(path,blob);packedImageBytes+=blob.size;
    while(packedImageBytes>packedImageLimit || packedImageCache.size>8){const [key,value]=packedImageCache.entries().next().value;packedImageCache.delete(key);packedImageBytes-=value.size;}
  }
  return blob;
}
function releasePackedPicture(node) {
  const state=packedPictures.get(node);if(!state)return;
  packedPictures.delete(node);packedImageObserver.unobserve(node);state.controller.abort();
  if(state.url)URL.revokeObjectURL(state.url);
  node.removeAttribute(state.property);
}
function releasePackedPicturesIn(container) {
  for(const node of packedPictures.keys())if(node===container || container.contains(node))releasePackedPicture(node);
}
function setPictureSource(node,path,property='src') {
  releasePackedPicture(node);
  if(/^https:\/\/(?:upload-bbs\.miyoushe\.com|upload-os-bbs\.hoyolab\.com)\/upload\/[\w/-]+\.(?:png|jpe?g|webp)(?:\?x-oss-process=image\/resize,w_\d{1,4}\/format,webp)?$/.test(path || '')){
    node.referrerPolicy='no-referrer';node.hidden=false;node[property]=path;return;
  }
  if(!/^assets\/[\w/-]+\.(?:webp|png|jpe?g|gif)$/.test(path || '')){node.removeAttribute(property);return;}
  if(!previewBundles?.assets[path]){node[property]=path;return;}
  node.removeAttribute(property);node.hidden=false;
  const state={controller:new AbortController(),url:null,property,started:false};
  state.start=async()=>{
    if(state.started || packedPictures.get(node)!==state)return;
    state.started=true;
    try {
      const blob=await loadPackedMedia(path,state.controller.signal);
      if(packedPictures.get(node)!==state || !node.isConnected)return;
      state.url=URL.createObjectURL(blob);node[property]=state.url;
    } catch(error){if(error.name!=='AbortError' && packedPictures.get(node)===state){if(property==='src')node.hidden=true;}}
  };
  packedPictures.set(node,state);
  requestAnimationFrame(()=>{
    if(packedPictures.get(node)!==state)return;
    if(!node.isConnected){releasePackedPicture(node);return;}
    if(node.tagName==='IMG' && node.loading==='lazy')packedImageObserver.observe(node);else state.start();
  });
}

function picture(path, name = '', cls = '') {
  const image = el('img', cls); image.alt = name; image.decoding = 'async';
  setPictureSource(image,path);
  image.addEventListener('error', () => { image.hidden = true; }, {once:true});
  return image;
}
function portrait(agent, cls) {
  const card=cls==='agent-card-portrait';
  const square=agent.cardPortrait ?? portraitAssets.agents[agent.id] ?? portraitAssets.agents[agent.officialDossier?.id] ?? agent.officialDossier?.cardPortrait;
  const frame=el('span',`${cls} agent-portrait-frame${square ? '' : ' agent-portrait-fallback'}`);
  const img=picture(square || agent.icon);img.loading=card ? 'lazy' : 'eager';
  img.width=512;img.height=512;
  frame.append(img);return frame;
}
function normalizeAgentSearch(value) {
  return String(value || '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[\s’'·-]+/g,'');
}
const filterIds = ['agent-element','agent-specialty','agent-rank','agent-version'];
let directoryResults = [];
function renderGrid() {
  releasePackedPicturesIn($('agent-grid'));
  const query = normalizeAgentSearch($('agent-search').value);
  const filtered = roster.filter(a => (!query || a.searchWords.some(word=>word.includes(query)))
    && (!$('agent-element').value || a.elementKey === $('agent-element').value)
    && (!$('agent-specialty').value || a.specialty === $('agent-specialty').value)
    && (!$('agent-rank').value || filterRank(a) === $('agent-rank').value)
    && matchesVersion(a,$('agent-version').value));
  const previewCount=roster.filter(a=>a.officialPreview).length;
  directoryResults = filtered;
  const activeCount = filterIds.filter(id => $(id).value).length;
  const searching = !!$('agent-search').value;
  const count = $('agent-filter-toggle').querySelector('.filter-count');
  count.textContent = activeCount;
  count.hidden = !activeCount;
  $('agent-filter-reset').hidden = !activeCount && !searching;
  if (activeCount || searching) {
    setLocalizedText($('agent-results'), `显示 ${filtered.length} / ${roster.length} 位代理人`, `Showing ${filtered.length} of ${roster.length} agents`);
  } else {
    const released = roster.length - previewCount;
    setLocalizedText($('agent-results'), `${released} 位正式代理人 · ${previewCount} 位官方预告`, `${released} released agents · ${previewCount} official previews`);
  }
  $('agent-grid').replaceChildren(...filtered.map(agent => {
    const card = el('a',`agent-card${agent.officialPreview ? ' agent-preview-card' : ''}`); card.href = `${location.pathname}${location.search}#agent=${encodeURIComponent(agent.id)}`; card.dataset.rank = filterRank(agent);
    card.style.setProperty('--agent-color', color(agent)); card.setAttribute('aria-label', `查看${agent.name}的资料`);
    const img = portrait(agent,'agent-card-portrait');
    if(filterRank(agent)){const rank=el('span','agent-card-rank',filterRank(agent));if(!agent.rank)rank.title='稀有度来自测试服数据';card.append(rank);}
    card.append(img,localized('h3','',agent.name,agent.nameEn),el('p','',[agent.element,agent.specialty].filter(Boolean).join(' · ') || '战斗资料待公布'),localized('p','agent-card-faction',agent.faction || '代理人档案',agent.factionEn));
    const badges = el('div','archive-card-badges');
    if(agent.officialPreview)badges.append(el('span','agent-version-badge agent-preview-badge',agent.availability?.badge || '官方预告 · 资料先览'));
    else if(agent.introducedVersion==='3.4.0')badges.append(bilingual('span','agent-version-badge',agent.availability?.badge || '3.4 新增',agent.availability?.status==='announced' ? '3.4 · Second phase' : 'Added in 3.4'));
    else if(agent.introducedVersion==='3.3.0')badges.append(el('span','agent-version-badge',agent.availability?.status==='announced' ? '3.3 下期 · 11月11日开放' : '3.3 新增'));
    else if(agent.introducedVersion==='3.2.0')badges.append(el('span','agent-version-badge',agent.availability?.status==='announced' ? '3.2 下期 · 资料先览' : '3.2 新增'));
    if(agent.beta)badges.append(bilingual('span','agent-version-badge agent-beta-badge',previewLabel(agent.beta),previewLabel(agent.beta,true)));
    if(badges.childElementCount)card.append(badges);
    card.addEventListener('click', e => { if(!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button===0){e.preventDefault();opener=card;history.pushState(null,'',card.href);openAgent(agent.id);} });
    return card;
  }));
  // The console uses this exact filtered order and the archive's existing image loaders.
  const grid = $('agent-grid');
  grid.archiveSelection = {
    rows: filtered, total: roster.length, findById:id=>roster.find(row=>row.id===String(id)),
    showArt(host, agent) {
      releasePackedPicturesIn(host);
      const file = agent && (agent.portrait || agent.artwork || agent.cardPortrait || agent.icon);
      host.replaceChildren(...(file ? [picture(file)] : []));
    }
  };
  grid.dispatchEvent(new Event('duke:roster'));
  $('agents-status').hidden = filtered.length > 0;
  if(!filtered.length) $('agents-status').textContent = roster.length ? '没有符合条件的代理人，试试调整筛选。' : '代理人目录读取失败，请刷新页面重试。';
}
function writeVersionFilter() {
  const url = new URL(location.href);
  const value = $('agent-version').value;
  if (value) url.searchParams.set('version', value);
  else url.searchParams.delete('version');
  if (url.href !== location.href) history.replaceState(history.state, '', url);
}
function restoreVersionFilter() {
  const input = $('agent-version');
  const requested = new URL(location.href).searchParams.get('version');
  const value = debutVersion(requested) || requested || '';
  const next = Array.from(input.options).some(option => option.value === value) ? value : '';
  if (input.value === next) return false;
  input.value = next;
  return true;
}
function setFilters() {
  for(const [id,key] of [['agent-element','elementKey'],['agent-specialty','specialty']]) {
    const entries = [...new Set(roster.map(a=>a[key]).filter(Boolean))];
    for(const entry of entries){const option=el('option','',entry);option.value=entry;$(id).append(option);}
  }
  const releases = new Map();
  for (const agent of roster) {
    const key = debutVersion(agent.introducedVersion || agent.beta?.debutBetaVersion);
    if (!key) continue;
    if (!releases.has(key)) releases.set(key, []);
    releases.get(key).push(agent);
  }
  const latestFirst = (a, b) => b.localeCompare(a, 'en', {numeric:true});
  for (const key of [...releases.keys()].sort(latestFirst)) {
    const label = key.slice(0, -2);
    const agents = releases.get(key);
    let captions = [label + ' 测试', label + ' beta'];
    if (agents.some(agent => !agent.officialPreview)) captions = [label + ' 新增', 'Added in ' + label];
    else if (agents.some(agent => agent.introducedVersion)) captions = [label + ' 预告', label + ' preview'];
    const option = bilingual('option', '', ...captions);
    option.value = key;
    $('agent-version').append(option);
  }
  $('agent-search').addEventListener('input',renderGrid);
  for (const id of filterIds) $(id).addEventListener('change', () => {
    if (id === 'agent-version') writeVersionFilter();
    renderGrid();
  });
  $('agent-filter-reset').onclick = () => {
    for(const id of ['agent-search',...filterIds]) $(id).value='';
    writeVersionFilter();
    renderGrid();
    $('agent-search').focus();
  };
  const toggle = $('agent-filter-toggle');
  toggle.onclick = () => toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
}
function releasePreviewMedia() {
  for(const video of $('agent-detail-content').querySelectorAll('video.agent-preview-video')){if(video.releasePreviewMedia)video.releasePreviewMedia();else {video.pause();video.removeAttribute('src');video.load();}}
  releasePackedPicturesIn($('agent-detail-content'));
}
function closeAgent() {
  detailGeneration++;
  releasePreviewMedia();
  if(dialog.open) dialog.close();
  if(new URLSearchParams(location.hash.slice(1)).has('agent')) history.replaceState(null,'',location.pathname+location.search);
  selected=null;opener?.focus({preventScroll:true});
}
function archiveLink(id, tab) {
  const url = new URL(location.href);
  const params = new URLSearchParams({agent:id});
  if (tab !== 'intro') params.set('tab', tab);
  carryBuildState(params);
  url.hash = params.toString();
  return url;
}
function selectTab(tab) {
  selectedTab = tab;
  history.replaceState(null, '', archiveLink(selected.id, tab));
  return renderDetail();
}
function showNeighbor(step) {
  const index = directoryResults.findIndex(agent => agent.id === selected?.id);
  const neighbor = directoryResults[index + step];
  if (index < 0 || !neighbor) return;
  const sameTab = agentTabs(neighbor).some(([key]) => key === selectedTab);
  history.replaceState(null, '', archiveLink(neighbor.id, sameTab ? selectedTab : 'intro'));
  opener = $('agent-grid').children[index + step];
  openAgent(neighbor.id);
  if (step < 0 && $('agent-prev').disabled) $('agent-next').focus({preventScroll:true});
  if (step > 0 && $('agent-next').disabled) $('agent-prev').focus({preventScroll:true});
}
$('agent-prev').onclick = () => showNeighbor(-1);
$('agent-next').onclick = () => showNeighbor(1);
function openAgent(id) {
  id=({'phoenix-reffaella':'1641','severian-lowell':'1631'})[id] || id;
  const agent=roster.find(a=>a.id===String(id)); if(!agent) return;
  const index = directoryResults.findIndex(result => result.id === agent.id);
  $('archive-neighbors').hidden = index < 0 || directoryResults.length < 2;
  $('agent-prev').disabled = index <= 0;
  $('agent-next').disabled = index < 0 || index >= directoryResults.length - 1;
  selected=agent;selectedTab=new URLSearchParams(location.hash.slice(1)).get('tab') || 'intro';
  const currentTabs=agentTabs(agent);
  if(!currentTabs.some(([key])=>key===selectedTab))selectedTab='intro';
  const hero=$('agent-dialog-hero');hero.style.setProperty('--agent-color',color(agent));
  const info=el('div'); const title=localized('h2','',agent.name,agent.nameEn);title.id='agent-detail-name';
  const meta=el('div','agent-meta');
  for(const value of [rankLabel(agent),agent.element,agent.specialty].filter(Boolean))meta.append(el('span','',value));
  info.append(localized('p','agent-detail-kicker',agent.faction||'新艾利都 · 代理人档案',agent.factionEn),title,meta);
  if(agent.officialPreview){meta.append(el('span','agent-version-label agent-preview-badge','官方预告'));if(agent.beta)meta.append(bilingual('span','agent-version-label agent-beta-badge',previewLabel(agent.beta),previewLabel(agent.beta,true)));}
  else if(agent.introducedVersion==='3.4.0')meta.append(localized('span','agent-version-label',agent.availability?.badge || '3.4 新增',agent.availability?.status==='announced' ? '3.4 · Second phase' : 'Added in 3.4'));
  else if(agent.introducedVersion==='3.3.0')meta.append(el('span','agent-version-label',agent.availability?.label || '3.3 新增'));
  else if(agent.introducedVersion==='3.2.0')meta.append(el('span','agent-version-label',agent.availability?.label || '3.2 新增'));
  releasePackedPicturesIn(hero);
  hero.replaceChildren(portrait(agent,'agent-detail-portrait'),info);
  if(agent.portrait)hero.append(picture(agent.portrait,'','agent-detail-art'));
  $('agent-detail-tabs').replaceChildren(...currentTabs.map(([key,label,labelEn])=>{
    const button=localized('button','',label,labelEn);button.type='button';button.id=`agent-tab-${key}`;button.dataset.tab=key;button.setAttribute('role','tab');button.setAttribute('aria-controls','agent-detail-content');
    button.onclick=()=>selectTab(key);
    button.onkeydown=e=>{
      const index=currentTabs.findIndex(([k])=>k===key);
      let next;
      if(e.key==='ArrowRight')next=(index+1)%currentTabs.length;
      else if(e.key==='ArrowLeft')next=(index+currentTabs.length-1)%currentTabs.length;
      else if(e.key==='Home')next=0;
      else if(e.key==='End')next=currentTabs.length-1;
      else return;
      e.preventDefault();selectTab(currentTabs[next][0]);$(`agent-tab-${selectedTab}`).focus();
    };
    return button;
  }));
  renderDetail();
  if(!dialog.open){dialog.showModal();$('agent-close').focus({preventScroll:true});}
  dialog.scrollTop=0;
}
function sectionTitle(title,description,descriptionEn) {const fragment=new DocumentFragment();fragment.append(el('h3','',title));if(description)fragment.append(localized('p','agent-section-note',description,descriptionEn));return fragment;}
function officialArtPath(agent) {return window.DUKE_I18N.language==='en' && agent.officialArtEn ? agent.officialArtEn : agent.officialArt;}
function renderPreviewArtwork(agent) {
  const box=el('section','agent-preview-artwork'),figure=el('figure'),image=picture(agent.artwork || agent.media?.[0]?.poster,`${agent.name}${agent.portraitLayout==='poster' ? '官方角色图' : '官方立绘'}`);
  image.loading='eager';image.width=970;image.height=545;
  figure.append(image,el('figcaption','',agent.artworkCaption || '官方立绘 · © miHoYo / HoYoverse'));box.append(figure);
  const names=el('ul','agent-preview-members');
  for(const member of agent.members || []){
    const item=el('li'),link=el('a','agent-preview-member-art');
    if(/^assets\/[\w/-]+\.(?:webp|png|jpe?g|gif)$/.test(member.poster || '')){link.href=member.poster;link.target='_blank';link.rel='noopener noreferrer';const image=picture(member.poster,member.name);image.width=1080;image.height=1920;image.loading='lazy';link.append(image,el('span','','查看完整立绘 ↗'));item.append(link);}
    item.append(el('strong','',member.name),el('span','agent-preview-member-en',member.englishName || ''));names.append(item);
  }
  if(names.children.length)box.append(names);return box;
}
function renderPreviewMedia(agent) {
  const clips=(agent.media || []).filter(clip=>/^assets\/[\w/-]+\.mp4$/.test(clip.src || ''));
  if(!clips.length)return new DocumentFragment();
  const box=el('section','agent-preview-media'),heading=el('h4','','官方短片'),stage=el('div','agent-preview-video-stage'),video=el('video','agent-preview-video');
  heading.id='agent-preview-media-heading';box.setAttribute('aria-labelledby',heading.id);
  video.controls=true;video.preload='none';video.playsInline=true;video.setAttribute('aria-label','官方短片');
  const loadButton=localized('button','agent-preview-load','加载并播放','Load and play');loadButton.type='button';loadButton.hidden=true;
  stage.append(video,loadButton);
  const choices=el('div','agent-preview-clips');choices.setAttribute('role','group');choices.setAttribute('aria-label','选择短片');
  const caption=el('div','agent-preview-media-caption'),currentTitle=el('p','agent-preview-current-title'),source=el('a','','在官方原文观看 ↗');
  source.target='_blank';source.rel='noopener noreferrer';caption.append(currentTitle,source);
  const error=localized('p','agent-preview-media-error','短片暂时无法播放，请前往官方原文观看。','This video is temporarily unavailable. Watch it on the official page.');error.hidden=true;error.setAttribute('role','status');
  const clipSource=clip=>window.DUKE_I18N.language==='en' && /^assets\/[\w/-]+\.mp4$/.test(clip.srcEn || '') ? clip.srcEn : clip.src;
  const clipPoster=clip=>window.DUKE_I18N.language==='en' && clip.posterEn ? clip.posterEn : clip.poster;
  let active=0,generation=0,controller=null,objectUrl=null;
  const release=()=>{
    generation++;controller?.abort();controller=null;
    video.pause();video.removeAttribute('src');video.load();
    if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
  };
  video.releasePreviewMedia=release;
  const choose=index=>{
    release();active=index;const clip=clips[index];error.hidden=true;
    setPictureSource(video,clipPoster(clip),'poster');
    const packed=!!previewBundles?.assets[clipSource(clip)];video.dataset.bundled=String(packed);
    loadButton.hidden=!packed;loadButton.disabled=false;setLocalizedText(loadButton,'加载并播放','Load and play');
    if(!packed)video.src=clipSource(clip);
    video.width=Number(clip.width)||1440;video.height=Number(clip.height)||1080;
    setLocalizedText(currentTitle,clip.title,clip.titleEn);
    source.hidden=true;source.removeAttribute('href');
    try{const url=new URL(clip.sourceUrl);if(url.protocol==='https:'){source.dataset.sourceZh=url.href;delete source.dataset.sourceEn;if(clip.sourceUrlEn){const en=new URL(clip.sourceUrlEn);if(en.protocol==='https:')source.dataset.sourceEn=en.href;}source.href=window.DUKE_I18N.language==='en' && source.dataset.sourceEn ? source.dataset.sourceEn : url.href;source.hidden=false;}}catch{}
    [...choices.children].forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
  };
  video.updatePreviewLanguage=()=>{if(clips[active].srcEn)choose(active);};
  loadButton.onclick=async()=>{
    const clip=clips[active],token=generation;
    controller?.abort();controller=new AbortController();const request=controller;
    loadButton.disabled=true;setLocalizedText(loadButton,'正在加载…','Loading…');error.hidden=true;
    try {
      const blob=await loadPackedMedia(clipSource(clip),request.signal);
      if(generation!==token || request.signal.aborted || !video.isConnected)return;
      objectUrl=URL.createObjectURL(blob);video.src=objectUrl;loadButton.hidden=true;
      video.play().catch(()=>{});
    } catch(failure){
      if(generation===token && !request.signal.aborted){error.hidden=false;loadButton.disabled=false;setLocalizedText(loadButton,'重试播放','Retry video');}
    }
  };
  clips.forEach((clip,index)=>{
    const button=el('button','agent-preview-clip');button.type='button';button.dataset.clip=clip.id;
    const cover=picture(clipPoster(clip));if(clip.posterEn){cover.dataset.officialImageZh=clip.poster;cover.dataset.officialImageEn=clip.posterEn;}cover.loading='lazy';cover.width=96;cover.height=72;
    button.append(cover,localized('span','',clip.title,clip.titleEn));button.onclick=()=>choose(index);
    button.onkeydown=e=>{let next;if(e.key==='ArrowRight')next=(index+1)%clips.length;else if(e.key==='ArrowLeft')next=(index+clips.length-1)%clips.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=clips.length-1;else return;e.preventDefault();choose(next);choices.children[next].focus();};
    choices.append(button);
  });
  video.addEventListener('error',()=>{if(video.getAttribute('src'))error.hidden=false;});
  video.addEventListener('playing',()=>{error.hidden=true;});
  box.append(heading,stage,caption,choices,error);choose(0);return box;
}
function renderIntro(agent) {
  const frag=new DocumentFragment();
  if(agent.officialPreview && agent.artwork)frag.append(renderPreviewArtwork(agent));
  if(agent.officialMedia?.length){
    const media=el('section','agent-preview-notice agent-section-note');
    media.dataset.agentMedia=agent.id;
    media.append(localized('h4','','官方音乐','Official music'),officialSources(agent.officialMedia));
    frag.append(media);
  }
  frag.append(sectionTitle('角色介绍',agent.fullName && agent.fullName!==agent.name ? agent.fullName : '',agent.fullNameEn || agent.englishName));
  const card=el('div','agent-prose-card');card.append(prose(agent.description || '这位代理人的介绍资料暂未收录。',agent.descriptionEn));frag.append(card);
  if(agent.descriptionSource)frag.append(localized('p','agent-source-note',agent.descriptionSource,agent.descriptionSourceEn));
  const facts=el('dl','agent-facts');
  for(const [key,value,valueEn] of [['所属阵营',agent.faction,agent.factionEn],['身份',agent.role,agent.roleEn],['英文名',agent.englishName],['属性',agent.element],['特性',agent.specialty],['稀有度',rankLabel(agent)],['收录版本',agent.introducedVersion],['开放说明',agent.officialPreview ? null : agent.availability?.label,agent.availability?.labelEn],['中文配音',agent.voiceActors?.zh],['日文配音',agent.voiceActors?.ja],['生日',agent.birthday],['身高',agent.height],['性别',agent.gender]]) {
    if(!value)continue;
    // Identity fields are repeated on the portrait, while availability can run to several lines.
    const item=el('div',['所属阵营','属性','特性','稀有度'].includes(key)?'dossier-identity':key==='开放说明'?'dossier-period':'');
    item.append(el('dt','',key),localized('dd','',value,valueEn));facts.append(item);
  }
  frag.append(facts);
  if(agent.stats?.length)frag.append(statsTable(agent.stats,'60 级 · 核心 F · 未装备音擎和驱动盘','Level 60 · Core F · Before W-Engine and Drive Discs'));
  if(agent.officialPreview){
    const status=el('div','agent-preview-notice');
    status.append(el('h4','','官方已公开资料'));
    if(agent.availability?.label)status.append(localized('strong','agent-prose',agent.availability.label,agent.availability.labelEn));
    if(agent.previewNote)status.append(prose(agent.previewNote,agent.previewNoteEn));
    const featured=(agent.sources || []).filter(source=>source.featured);
    if(featured.length)status.append(officialSources(featured));


    if(agent.roleTags?.length){const list=el('ul','agent-role-tags');for(const tag of agent.roleTags)list.append(el('li','',tag));status.append(el('h5','agent-role-title','官方定位'),list);}
    if(agent.signatureEngine){
      const e=agent.signatureEngine;
      const english=e.nameEn && e.specialtyEn ? `Rate-up W-Engine · ${e.nameEn} · ${e.rank}-Rank · ${e.specialtyEn}` : '';
      status.append(localized('p','agent-role-engine',`音擎 UP · ${e.name} · ${e.rank}级 · ${e.specialty}`,english));
    }
    // Official team suggestions come from the mechanics post; they are a recommendation, not a game rule.
    if(agent.officialTeams?.length)status.append(renderOfficialTeams(agent,agent.officialTeams));
    if(agent.beta){const button=bilingual('button','agent-beta-open',`查看 ${previewLabel(agent.beta)}`,`View ${previewLabel(agent.beta,true)}`);button.type='button';button.onclick=()=>{selectTab('beta');$('agent-tab-beta').focus();};status.append(button);}
    frag.append(status);
    for(const group of agent.artworkGroups || [])frag.append(renderArtworkGallery(group));
    if(agent.media?.length)frag.append(renderPreviewMedia(agent));
    if(agent.officialArt){
      const fold=el('details','agent-official-art-fold'),figure=el('figure','agent-official-art');
      const img=picture(officialArtPath(agent),`${agent.name}官方角色档案图`);img.loading='lazy';img.dataset.agentOfficialArt='';
      figure.append(img,el('figcaption','',agent.artCaption || '官方角色档案图 · © miHoYo / HoYoverse'));
      fold.append(el('summary','','查看官方完整档案图'),figure);frag.append(fold);
    }
    const links=officialSources((agent.sources || []).filter(source=>!source.featured));
    if(!links.childElementCount)return frag;
    const sources=el('details','agent-source-fold');sources.append(localized('summary','','官方来源','Official sources'),links,localized('p','agent-source-note',`核对：${agent.updatedAt} · 开放时间以官方公告为准。`,`Checked: ${agent.updatedAt} · Availability follows official announcements.`));frag.append(sources);
    return frag;
  }
  if(agent.officialDossier?.extraArtwork)frag.append(renderArtworkGallery(agent.officialDossier.extraArtwork));
  if(agent.officialArtwork)frag.append(renderArtworkGallery(agent.officialArtwork));
  if(agent.officialDossier)frag.append(renderOfficialDossier(agent));
  if(agent.profile) for(const item of values(agent.profile).filter(item=>!['entity.profile.height','entity.profile.birthday','entity.profile.gender'].includes(item?.sourceField))){if(typeof item==='string')frag.append(prose(item));else {if(item.name||item.title)frag.append(localized('h4','',item.name||item.title,item.nameEn||item.titleEn));frag.append(prose(item.description||item.text,item.descriptionEn||item.textEn));}}

  return frag;
}
function officialSources(sources) {
  const links=el('div','agent-official-sources');
  for(const source of sources.flatMap(entry=>[entry,...(entry.relatedLinks || [])])){
    try{
      const url=new URL(source.url);if(url.protocol!=='https:')continue;
      const suffix=source.date ? ' · '+source.date+' ↗' : ' ↗';
      const link=localized('a','',source.title+suffix,source.titleEn ? source.titleEn+suffix : undefined);
      link.dataset.sourceZh=url.href;
      if(source.mediaLink)link.dataset.mediaLink=source.mediaLink;
      if(source.urlEn){const en=new URL(source.urlEn);if(en.protocol==='https:')link.dataset.sourceEn=en.href;}
      link.href=window.DUKE_I18N.language==='en' && link.dataset.sourceEn ? link.dataset.sourceEn : url.href;
      link.target='_blank';link.rel='noopener noreferrer';links.append(link);
    }catch{}
  }
  return links;
}
function renderArtworkGallery(group) {
  const fold=el('details','agent-official-art-fold');fold.dataset.officialGallery=group.id;
  if(group.aliases?.length)fold.dataset.galleryAliases=group.aliases.join(' ');
  fold.append(localized('summary','',group.title,group.titleEn));
  let imagesBuilt=false;
  fold.addEventListener('toggle',()=>{
    if(!fold.open || imagesBuilt)return;
    imagesBuilt=true;
    const hasOriginals=group.pages?.some(page=>page.originalUrl);
    const grid=hasOriginals ? el('div','agent-wallpaper-grid') : fold;
    if(hasOriginals)fold.append(grid);
    for(const page of group.pages || []){
      const english=window.DUKE_I18N.language==='en';
      const figure=el('figure','agent-official-art'),img=picture(english && page.srcEn ? page.srcEn : page.src,page.caption);
      img.loading='lazy';img.dataset.officialImageZh=page.src;if(page.srcEn)img.dataset.officialImageEn=page.srcEn;
      img.width=Number(english ? page.widthEn || page.width : page.width)||1080;
      img.height=Number(english ? page.heightEn || page.height : page.height)||2160;
      figure.append(img,localized('figcaption','',page.caption,page.captionEn));
      if(page.originalUrl && new URL(page.originalUrl).protocol==='https:'){
        const link=el('a');link.dataset.sourceZh=page.originalUrl;
        if(page.originalUrlEn && new URL(page.originalUrlEn).protocol==='https:')link.dataset.sourceEn=page.originalUrlEn;
        link.href=english && link.dataset.sourceEn ? link.dataset.sourceEn : page.originalUrl;link.target='_blank';link.rel='noopener noreferrer';
        img.alt='';link.append(figure);
        if(page.alternateUrl && page.alternateUrlEn && [page.alternateUrl,page.alternateUrlEn].every(url=>new URL(url).protocol==='https:')){
          const tile=el('div','wallpaper-pair'),other=localized('a','wallpaper-format',page.alternate,page.alternateEn);
          other.dataset.sourceZh=page.alternateUrl;
          other.dataset.sourceEn=page.alternateUrlEn;
          other.href=english ? page.alternateUrlEn : page.alternateUrl;
          other.target='_blank';other.rel='noopener noreferrer';
          tile.append(link,other);
          grid.append(tile);
        }else grid.append(link);
      }else grid.append(figure);
    }
    if(group.source)fold.append(officialSources([group.source]));
  });
  return fold;
}
function renderOfficialTeams(lead,teams) {
  const group=new DocumentFragment(),list=el('ul','agent-role-teams');
  for(const team of teams){
    const row=el('li');
    for(const member of [lead,...team.map(id=>catalog[id]||{name:id})]){
      if(row.childNodes.length)row.append(' + ');
      row.append(localized('span','',member.name,member.nameEn || member.englishName));
    }
    list.append(row);
  }
  group.append(localized('h5','agent-role-title','官方推荐配队','Official team recommendations'),list);
  return group;
}
function renderOfficialDossier(agent) {
  const dossier=agent.officialDossier,box=el('details','agent-official-art-fold');
  box.dataset.officialDossier=agent.id;
  box.append(localized('summary','','官方资料','Official media and sources'));
  let built=false;
  box.addEventListener('toggle',()=>{
    if(!box.open || built)return;
    built=true;
    const body=el('div','agent-preview-notice');
    if(dossier.artwork)body.append(renderPreviewArtwork(dossier));
    if(dossier.officialArt){
      const fold=el('details','agent-official-art-fold'),figure=el('figure','agent-official-art');
      const img=picture(officialArtPath(dossier),dossier.name+'官方角色档案图');
      img.loading='lazy';img.dataset.officialImageZh=dossier.officialArt;
      if(dossier.officialArtEn)img.dataset.officialImageEn=dossier.officialArtEn;
      figure.append(img);fold.append(localized('summary','','查看官方完整档案图','Official character profile'),figure);body.append(fold);
    }
    if(dossier.role)body.append(prose(dossier.role,dossier.roleEn));
    if(dossier.roleTags?.length){const list=el('ul','agent-role-tags');for(const [i,tag] of dossier.roleTags.entries())list.append(localized('li','',tag,dossier.roleTagsEn?.[i]));body.append(el('h5','agent-role-title','官方定位'),list);}
    if(dossier.officialTeams?.length)body.append(renderOfficialTeams(agent,dossier.officialTeams));
    const voices=el('dl','agent-facts');for(const [key,value] of [['中文配音',dossier.voiceActors?.zh],['日文配音',dossier.voiceActors?.ja]])if(value){const row=el('div');row.append(el('dt','',key),el('dd','',value));voices.append(row);}body.append(voices);

    if(dossier.media?.length){body.append(renderPreviewMedia(dossier));if(dossier.mediaNote)body.append(prose(dossier.mediaNote,dossier.mediaNoteEn));}
    for(const group of dossier.artworkGroups || [])body.append(renderArtworkGallery(group));
    body.append(officialSources(dossier.sources || []));box.append(body);
  });
  return box;
}

let trainingUI;
function renderSkills(agent) {
  const frag=new DocumentFragment();
  if(agent.skillCultivationRecommendation?.groups?.length)frag.append(trainingUI.renderTraining(agent));
  const notice=agent.officialDossier?.skillNotice;
  if(notice){
    const details=el('details','agent-official-art-fold');
    details.dataset.skillNotice=agent.id;
    details.append(localized('summary','',notice.title,notice.titleEn),prose(notice.text,notice.textEn),officialSources([notice.source]));
    frag.append(details);
  }
  if(agent.skillTables?.length){
    const skills=agent.skillTables.map(s=>s.id===3?{...s,name:'连携与终结技',nameEn:'Chain Attack & Ultimate'}:s);
    const section=renderLeveledSkills({skills});
    [...section.querySelectorAll('details.agent-skill')].forEach((item,i)=>{
      item.dataset.category=skills[i].id===5?'核心被动':skills[i].name;
    });
    frag.append(section);
    return frag;
  }
  frag.append(sectionTitle('技能详情'));
  const skills=agent.skills || [];
  if(!skills.length){frag.append(note('这位代理人的技能资料暂未收录。'));return frag;}
  for(const [index,skill] of skills.entries()){
    const item=el('details','agent-skill');item.dataset.category=skill.category;item.open=index===0;
    const summary=el('summary');if(skill.category)summary.append(localized('span','agent-skill-label',text(skill.category),skill.categoryEn));summary.append(localized('span','',skill.name || '技能',skill.nameEn));
    const body=el('div','agent-skill-body');const description=prose(skill.description,skill.descriptionEn);
    if(skill.levels?.length){
      const label=el('label','agent-skill-level','技能等级');const select=el('select');select.setAttribute('aria-label',`${skill.name}的技能等级`);
      for(const [i,level] of skill.levels.entries()){const option=localized('option','',text(level.label || `Lv. ${level.level}`),level.labelEn);option.value=i;select.append(option);}
      const update=()=>{const level=skill.levels[Number(select.value)];setLocalizedText(description,level?.description || skill.description || '该等级暂无文本。',level?.descriptionEn || skill.descriptionEn);};
      select.onchange=update;label.append(select);body.append(label);update();
    }
    body.append(description);
    if(skill.condition?.label)body.prepend(localized('p','agent-section-note',`生效条件：${skill.condition.label}`,skill.condition.labelEn ? `Condition: ${skill.condition.labelEn}` : undefined));
    for(const variant of skill.variants||[]){
      const alternate=el('details','agent-skill-variant'),effect=prose(variant.description,variant.descriptionEn);
      alternate.append(localized('summary','agent-source-note',variant.condition?.label||'潜能觉醒效果',variant.condition?.labelEn));
      if(variant.levels?.length){
        const label=el('label','agent-variant-level','核心强化'),select=el('select');select.setAttribute('aria-label',`${variant.name}潜能觉醒效果的核心强化`);
        for(const [index,level] of variant.levels.entries()){const option=localized('option','',level.label||`Lv. ${level.level}`,level.labelEn);option.value=index;select.append(option);}
        select.onchange=()=>{const level=variant.levels[Number(select.value)];setLocalizedText(effect,level.description,level.descriptionEn);};label.append(select);alternate.append(label);select.onchange();
      }
      alternate.append(effect);body.append(alternate);
    }
    if(skill.note)body.append(localized('p','agent-source-note',skill.note,skill.noteEn));
    item.append(summary,body);frag.append(item);
  }
  return frag;
}
function renderCinema(agent) {
  const frag=new DocumentFragment();frag.append(sectionTitle('影画'));
  const entries=agent.cinema || [];
  if(!entries.length){frag.append(note('这位代理人的影画资料暂未收录。'));return frag;}
  const grid=el('div','agent-cinema-grid');
  for(const [i,entry] of entries.entries()){
    const card=el('article','agent-cinema'),heading=el('div','agent-cinema-heading');
    heading.append(el('span','agent-cinema-index',String(entry.index||i+1).padStart(2,'0')),localized('h4','',entry.name||`影画 ${i+1}`,entry.nameEn));card.append(heading);
    const notice=agent.officialDossier?.cinemaNotices?.[entry.index||i+1];
    if(notice){
      const correction=el('aside','agent-preview-notice');
      correction.append(prose(notice.text,notice.textEn),officialSources([notice.source]));
      card.append(correction);
    }
    card.append(prose(entry.description,entry.descriptionEn));
    if(entry.story){const story=el('details');story.append(el('summary','agent-source-note','影画故事'),prose(entry.story,entry.storyEn));card.append(story);}
    grid.append(card);
  }
  frag.append(grid);return frag;
}
function renderEngine(agent) {
  const frag=new DocumentFragment();const binding=equipment.agents?.[agent.id];
  const id=String(binding?.signatureEngineId || agent.signatureEngineId || '');
  const engine=equipment.engines?.[id];
  frag.append(sectionTitle('专属音擎','查看与该代理人对应的音擎属性和技能效果。'));
  if(!engine){frag.append(note('专属音擎对应资料暂未收录。'));return frag;}
  const card=el('article','agent-equipment-card'),heading=el('div','agent-equipment-head'),info=el('div');
  info.append(el('p','',`${catalog[id]?.rank || engine.rank || ''} 级音擎`),localized('h4','',engine.name,engine.nameEn),localized('p','',engine.profession || agent.specialty,engine.professionEn || agent.specialtyEn));
  if(engine.availability?.label)info.append(localized('p','agent-source-note',engine.availability.label,engine.availability.labelEn));
  heading.append(picture(engine.icon || catalog[id]?.icon),info);card.append(heading);
  const showcase=agent.officialDossier?.sources?.find(source=>source.engineId===id);
  if(showcase)card.append(officialSources([showcase]));
  const stats=el('div','agent-engine-stats');
  const entries=Array.isArray(engine.stats)?engine.stats:Object.entries(engine.stats||{}).map(([name,value])=>({name,value}));
  for(const entry of entries){const item=el('div');item.append(localized('span','',entry.name,entry.nameEn));item.append(el('strong','',text(entry.value)));stats.append(item);}
  if(entries.length)card.append(stats);
  card.append(localized('h4','',engine.skillName||'音擎效果',engine.skillNameEn),prose(engine.skillDescription || engine.description || '音擎技能资料暂未收录。',engine.skillDescriptionEn || engine.descriptionEn));
  if(engine.refinements?.length){
    const label=el('label','agent-skill-level','叠影等级'),select=el('select');const effect=card.lastElementChild;
    for(const [index,level] of engine.refinements.entries()){const option=el('option','',`${level.level || index+1} 阶`);option.value=index;select.append(option);}
    select.onchange=()=>{const level=engine.refinements[Number(select.value)];setLocalizedText(effect,level?.description||engine.skillDescription,level?.descriptionEn||engine.skillDescriptionEn);};label.append(select);card.insertBefore(label,effect);select.onchange();
  }
  if(engine.skillRequirement)card.append(localized('p','agent-source-note',engine.skillRequirement,engine.skillRequirementEn));
  if(engine.note || engine.statsLabel)card.append(localized('p','agent-source-note',engine.note || engine.statsLabel,engine.noteEn || engine.statsLabelEn));
  if(engine.description && engine.description!==engine.skillDescription){const lore=el('details');lore.append(el('summary','agent-source-note','音擎介绍'),prose(engine.description,engine.descriptionEn));card.append(lore);}
  frag.append(card);return frag;
}
async function openGearTab(tab) {
  await selectTab(tab);
  if(!dialog.open||selectedTab!==tab)return;
  const target=$('agent-tab-'+tab);
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'nearest',inline:'nearest'});
  $('agent-detail-content').scrollIntoView({block:'start'});
}
function renderDiscs(agent) {
  const build=builds.agents?.[agent.id];
  if(!build?.review)return note('这位代理人的驱动盘搭配尚待核对。');
  return gearUI.renderBuild(agent,build,equipment,{picture,sourceLink,renderSlotFiveGuide,renderSlotFiveSources,navigate:openGearTab,profile:graduation?.agents?.[agent.id],panelData});
}
function cachedRead(key,read) {
  if(!downloads.has(key)){
    const request=read().then(result=>{
      failures.delete(key);
      return result;
    }).catch(error=>{
      downloads.delete(key);
      failures.add(key);
      throw error;
    });
    downloads.set(key,request);
  }
  return downloads.get(key);
}
function loadArchive(key) {
  return cachedRead(key,async()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    try{
      const response=await fetch(assets[key],{signal:controller.signal});
      if(!response.ok)throw new Error('Could not load '+assets[key]);
      return await response.json();
    }finally{clearTimeout(timer);}
  });
}
async function loadDetailRecord(agent) {
  if(!agent.detailRange)return {};
  const [start,length,designRevision,resourceRevision,expectedHash]=agent.detailRange;
  const end=start+length-1;
  function matches(record){
    return String(record?.id)===agent.id && record.source?.revision===designRevision && record.source.resourceRevision===resourceRevision;
  }
  async function fromWhole(response){
    const key='whole-details';
    if(response && downloads.has(key))await response.body?.cancel();
    const records=await cachedRead(key,async()=>{
      const result=response || await fetch(assets.details);
      if(result.status!==200)throw new Error('Complete agent archive unavailable');
      const raw=await result.arrayBuffer();
      return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)).agents;
    });
    if(!matches(records?.[agent.id])){
      downloads.delete(key);
      throw new Error('Agent record revision mismatch');
    }
    return records[agent.id];
  }
  return cachedRead('agent-'+agent.id,async()=>{
    if(downloads.has('whole-details'))return fromWhole();
    const response=await fetch(assets.details,{headers:{Range:`bytes=${start}-${end}`}});
    if(response.status===200)return fromWhole(response);
    if(response.status===206 && response.headers.get('Content-Range')===`bytes ${start}-${end}/${detailsBytes}`){
      try{
        const bytes=await response.arrayBuffer();
        if(bytes.byteLength===length && (!crypto.subtle || await mediaHash(bytes)===expectedHash)){
          const record=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
          if(matches(record))return record;
        }
      }catch{/* A transformed or stale range can still be read as a whole document. */}
    }else{
      await response.body?.cancel();
      if(response.status!==206 && response.status!==416){
        throw new Error('Could not load agent detail');
      }
    }
    return fromWhole();
  });
}
async function prepareTab(agent,tab) {
  if(tab.startsWith('beta')){
    const beta=(await loadArchive('beta')).agents[agent.id];
    if(!beta)throw new Error('Beta record missing');
    const nameSource=agent.sources?.find(source=>source.id==='v34-program');
    if(nameSource && tab==='beta-discs' && beta.discs?.some(disc=>previewDiscNames[disc.id])){
      const discs=beta.discs.map(disc=>({...disc,...previewDiscNames[disc.id]}));
      return {...agent,beta:{...beta,discs},nameSource};
    }
    if(nameSource && tab==='beta-engine' && agent.signatureEngine && beta.engine){
      const {name,nameEn}=agent.signatureEngine;
      return {...agent,beta:{...beta,engine:{...beta.engine,name,nameEn}},nameSource};
    }
    return {...agent,beta};
  }
  if(agent.officialPreview)return agent;
  if(tab==='engine'){
    equipment=await loadArchive('equipment');
    return agent;
  }
  if(tab==='discs'){
    const [record,library,eq,ui,goals,stats]=await Promise.all([
      loadDetailRecord(agent),loadArchive('builds'),loadArchive('equipment'),loadGearUI(),loadArchive('graduation'),loadArchive('panel')
    ]);
    builds=library;equipment=eq;gearUI=ui;graduation=goals;panelData=stats;
    return {...agent,...record};
  }
  let record;
  if(tab==='skills'){
    [record,trainingUI]=await Promise.all([loadDetailRecord(agent),loadTrainingUI()]);
  }else if(tab==='graduation'){
    [record,graduation,equipment,builds,panelData,gearUI]=await Promise.all([
      loadDetailRecord(agent),loadArchive('graduation'),loadArchive('equipment'),loadArchive('builds'),loadArchive('panel'),loadGearUI()
    ]);
  }else{
    record=await loadDetailRecord(agent);
  }
  return {...agent,...record};
}
async function renderDetail() {
  if(!selected)return;
  const generation=++detailGeneration,tab=selectedTab;
  for(const button of $('agent-detail-tabs').children){const active=button.dataset.tab===selectedTab;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;}
  const content=$('agent-detail-content');content.setAttribute('aria-labelledby',`agent-tab-${selectedTab}`);
  const renderers={intro:renderIntro,skills:renderSkills,cinema:renderCinema,engine:renderEngine,discs:renderDiscs,graduation:a=>{
    const profile=graduation.agents?.[a.id],build=builds.agents?.[a.id];
    const options=build?.review&&profile?gearUI.graduationOptions(a,build,profile,equipment,panelData,picture,openGearTab):null;
    return renderGraduation(a,profile,equipment,options);
  }};
  releasePreviewMedia();
  content.setAttribute('aria-busy','true');
  content.replaceChildren(localized('p','agent-section-note','正在读取资料…','Loading details…'));
  try{
    const agent=await prepareTab(selected,tab);
    if(generation!==detailGeneration || !dialog.open)return;
    content.replaceChildren(tab.startsWith('beta') && agent.beta ? renderBetaTab(agent.beta,tab) : (renderers[tab] || renderIntro)(agent));
    if(agent.nameSource)content.append(officialSources([{...agent.nameSource,title:'装备名称 · 3.4 官方前瞻',titleEn:'Equipment names · Version 3.4 Special Program'}]));
    if(!agent.officialPreview && ['intro','skills','cinema','engine'].includes(tab)){
      const source=tab==='engine' ? equipment.engines?.[equipment.agents?.[agent.id]?.signatureEngineId]?.source : agent.source;
      if(source?.provider==='Gachabase')content.prepend(releaseSource(source));
    }
  }catch{
    if(generation!==detailGeneration || !dialog.open)return;
    const retry=localized('button','','重试','Retry');retry.type='button';retry.onclick=renderDetail;
    content.replaceChildren(localized('p','agent-section-note','这页资料暂时无法读取。','These details could not be loaded.'),retry);
  }finally{
    if(generation===detailGeneration)content.removeAttribute('aria-busy');
  }
}
function readHash() {
  const params=new URLSearchParams(location.hash.slice(1)), requested=params.get('agent');
  const agent=roster.find(row=>row.id===requested || row.officialDossier?.id===requested);
  if(!agent){
    const returningToList=dialog.open && opener?.isConnected;
    if(dialog.open)closeAgent();
    // Back from a card restores the list position, even if its URL still names a gallery.
    if(returningToList)return;
    const media=$('agent-version-media'), key=params.get('media');
    if(media && !media.hidden && key){
      const group=Array.from(media.querySelectorAll('[data-official-gallery]')).find(el=>el.dataset.officialGallery===key || el.dataset.galleryAliases?.split(' ').includes(key));
      if(group){
        media.open=true;
        group.open=true;
        requestAnimationFrame(()=>{
          if(!dialog.open && group.open && new URLSearchParams(location.hash.slice(1)).get('media')===key){
            group.querySelector('summary').scrollIntoView({block:'center'});
          }
        });
      }
    }
    return;
  }
  // Old shared links could retain a filter that excluded the linked agent.
  if (!matchesVersion(agent, $('agent-version').value)) {
    $('agent-version').value = '';
    writeVersionFilter();
    renderGrid();
  }
  if(agent.id!==requested || (!agent.beta && params.get('tab')?.startsWith('beta'))){
    params.set('agent',agent.id);
    if(!agent.beta && params.get('tab')?.startsWith('beta')){
      const tab=params.get('tab').replace(/^beta-?/,'');
      if(tabs.some(([key])=>key===tab))params.set('tab',tab);
      else params.delete('tab');
    }
    history.replaceState(null,'',location.pathname+location.search+'#'+params);
  }
  openAgent(agent.id);
}
$('agent-close').onclick=closeAgent;
dialog.addEventListener('close',()=>{if(!dialog.open){releasePreviewMedia();releasePackedPicturesIn($('agent-dialog-hero'));}});
window.addEventListener('pagehide',()=>{detailGeneration++;releasePreviewMedia();releasePackedPicturesIn(document);packedImageCache.clear();packedImageBytes=0;});
window.addEventListener('pageshow',event=>{if(event.persisted){for(const img of $('agent-version-media').querySelectorAll('img[data-official-image-zh]'))setPictureSource(img,window.DUKE_I18N.language==='en' && img.dataset.officialImageEn || img.dataset.officialImageZh);renderGrid();if(selected && dialog.open){const tab=selectedTab;openAgent(selected.id);selectedTab=tab;renderDetail();}}});
window.addEventListener('dukelanguagechange',()=>{for(const video of document.querySelectorAll('video.agent-preview-video'))video.updatePreviewLanguage?.();const img=$('agent-detail-content').querySelector('[data-agent-official-art]');if(img && selected)setPictureSource(img,officialArtPath(selected));for(const img of document.querySelectorAll('img[data-official-image-zh]'))setPictureSource(img,window.DUKE_I18N.language==='en' && img.dataset.officialImageEn ? img.dataset.officialImageEn : img.dataset.officialImageZh);for(const a of document.querySelectorAll('a[data-source-zh]'))a.href=window.DUKE_I18N.language==='en' && a.dataset.sourceEn ? a.dataset.sourceEn : a.dataset.sourceZh;});
dialog.addEventListener('cancel',e=>{e.preventDefault();closeAgent();});
dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const box=dialog.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)closeAgent();});
window.addEventListener('hashchange',readHash);
try {
  const previewData=await loadArchive('directory'),directory=previewData.directory;
  if(directory?.version!==1 || !Array.isArray(directory.agents))throw new Error('Directory unavailable');
  installPreviewBundles(previewData.assetBundles);
  if(previewData.versionMedia) {
    const media=$('agent-version-media');
    const {film,downloads=[],galleries=[],gallery}=previewData.versionMedia;
    media.append(officialSources([film,...downloads]),...galleries.map(renderArtworkGallery),renderArtworkGallery(gallery));
    media.hidden=false;
  }
  const dossiers=previewData.agents,previews=dossiers.filter(p=>!p.supersededBy);
  previewDiscNames=previewData.previewDiscNames || {};
  version=directory.gameVersion;detailsBytes=directory.detailsBytes;
  roster=directory.agents.map(agent=>({...agent,beta:directory.beta[agent.id],officialDossier:dossiers.find(p=>p.supersededBy===agent.id),officialArtwork:previewData.agentArtwork?.[agent.id],officialMedia:previewData.agentMedia?.[agent.id]}));
  for(const agent of previews){
    if(!roster.some(a=>a.id===agent.id || a.name===agent.name || (a.fullName && a.fullName===agent.fullName))){
      roster.push({...agent,officialPreview:true,factionEn:agent.factionEn || directory.previewFactionsEn[agent.id],
        thumbnail:directory.thumbnails[agent.id],beta:directory.beta[agent.id]});
    }
  }
  catalog=Object.fromEntries(roster.map(agent=>[agent.id,agent]));
  for(const agent of roster){
    agent.elementKey = (agent.element || '').trim().replace(/\s*属性$/, '');
    const words=[agent.name,agent.nameEn,agent.fullName,agent.fullNameEn,agent.englishName,agent.faction,agent.factionEn,
      ...(agent.aliases || []),...(agent.members || []).flatMap(member=>[member.name,member.englishName])];
    agent.searchWords=words.filter(Boolean).map(normalizeAgentSearch);
  }
  roster.sort((a,b)=>Number(!!b.officialPreview)-Number(!!a.officialPreview)||(a.officialPreview&&b.officialPreview ? b.updatedAt.localeCompare(a.updatedAt) : (a.rank===b.rank?0:a.rank==='S'?-1:1)||Number(b.id)-Number(a.id)));
  setFilters();
  restoreVersionFilter();
  window.addEventListener('popstate', () => { if (restoreVersionFilter()) renderGrid(); });
  renderGrid();
  readHash();
  window.agentArchive={getState:()=>({ready:true,count:roster.length,detailCount:directory.agents.filter(a=>a.detailRange).length,previewCount:previews.length,betaCount:roster.filter(a=>a.officialPreview&&a.beta).length,betaChangesCount:roster.filter(a=>!a.officialPreview&&a.beta).length,selected:selected?.id,tab:selectedTab,failures:[...failures]})};
}catch(error){$('agents-status').hidden=false;$('agents-status').textContent='资料加载失败，请刷新页面重试。';}
