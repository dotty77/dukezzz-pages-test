import {$, el} from './agent-picker.js?v=20261107-refresh-launch-1';
import {estimateTarget,EXPECTATION_RULES,EXPECTATION_METHOD,EXPECTATION_SOURCES} from './tuning-expectation.js';

const number=n=>n==null?'—':new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1,minimumFractionDigits:0}).format(n);
const route=[[0,0],[0,1],[1,1],[2,1],[3,1],[4,1],[5,1],[6,1],[6,2],[6,3],[6,4],[6,5]];

export function mountExpectation(){
  const host=$('target-expectation');
  host.innerHTML=`
    <h2 id="expectation-title" data-i18n-en="Expected pulls">抽卡期望</h2>
    <div class="expectation-controls">
      <label><span data-i18n-en="Agent mindscape">角色影画</span><select id="expectation-mindscape"></select></label>
      <label><span data-i18n-en="Signature W-Engine">专武叠影</span><select id="expectation-refinement"></select></label>
    </div>
    <dl class="expectation-results" aria-live="polite" aria-atomic="true">
      <div><dt data-i18n-en="Average">平均期望</dt><dd><strong id="expectation-total"></strong> <small data-i18n-en="pulls">抽</small></dd></div>
      <div><dt data-i18n-en="Maximum">保底上限</dt><dd><strong id="expectation-max"></strong> <small data-i18n-en="pulls">抽</small></dd></div>
    </dl>
    <div class="expectation-allocation">
      <div class="expectation-track" aria-hidden="true"></div>
      <p id="expectation-detail"><span><span data-i18n-en="Agent">角色</span> <b id="expectation-agent"></b></span><span><span data-i18n-en="W-Engine">音擎</span> <b id="expectation-weapon"></b></span></p>
    </div>
    <p class="expectation-scope" data-i18n-en="Regular featured channels, starting with no copies, pity or guarantee.">普通限定池，按未持有、零垫抽、小保底估算。</p>
    <details class="expectation-reference">
      <summary id="expectation-reference-title" data-i18n-en="Compare builds &amp; see calculation">各档对照与计算依据</summary>
      <div class="expectation-reference-scroll" tabindex="0" role="region" aria-labelledby="expectation-reference-title">
        <table class="expectation-table"><thead><tr>
          <th scope="col" data-i18n-en="Build">目标</th><th scope="col" data-i18n-en="Average">期望</th>
          <th scope="col" data-i18n-en="Increase">较上档</th><th scope="col" data-i18n-en="Max">上限</th>
        </tr></thead><tbody id="expectation-route-body"></tbody></table>
        <details class="target-basis"><summary data-i18n-en="Calculation rules">计算规则</summary><div id="expectation-basis"></div></details>
      </div>
    </details>`;
  const mindscapeSelect=$('expectation-mindscape'),refinementSelect=$('expectation-refinement');
  for(let i=0;i<=6;i++){
    const option=el('option','',i===0?'0 影（本体）':`${i} 影`);
    option.value=i;
    option.dataset.i18nEn=i===0?'M0 (base)':'M'+i;
    mindscapeSelect.append(option);
  }
  for(let i=0;i<=5;i++){
    const option=el('option','',i?`${i} 叠`:'无专武');
    option.value=i;
    option.dataset.i18nEn=i?'W'+i:'None';
    refinementSelect.append(option);
  }
  const tableBody=$('expectation-route-body');
  let prior=null;
  for(const [mindscape,refinement] of route){
    const target=estimateTarget({mindscape,refinement});
    const button=el('button','',target.label);
    button.type='button';
    button.dataset.i18nEn=`M${mindscape}W${refinement}`;
    button.onclick=()=>select(mindscape,refinement);
    const row=el('tr');row.dataset.target=target.label;
    const name=el('th');name.scope='row';name.append(button);
    row.append(name,el('td','',number(target.totalExpected)),el('td','',prior?'+'+number(target.totalExpected-prior.totalExpected):'—'),el('td','',number(target.maxPulls)));
    tableBody.append(row);prior=target;
  }
  const basis=$('expectation-basis');
  basis.append(el('p','',EXPECTATION_METHOD.notation),el('p','',EXPECTATION_METHOD.formula));
  const list=el('ul');
  for(const [key,title] of [['character','角色'],['weapon','专武']]){const rule=EXPECTATION_RULES[key];list.append(el('li','',`${title}：S 级综合概率 ${number(rule.sConsolidated*100)}%，小保底 UP 概率 ${number(rule.featuredSChance*100)}%；每个目标 UP 约 ${number(rule.expectedPerFeatured)} 抽。`));}
  list.append(...EXPECTATION_METHOD.assumptions.map(text=>el('li','',text)));basis.append(list,el('p','',EXPECTATION_METHOD.scope),el('p','',EXPECTATION_METHOD.precision));
  const sources=el('p','target-sources','概率依据：');for(const source of EXPECTATION_SOURCES.slice(0,2)){const a=el('a','',source.label+' ↗');a.href=source.url;a.target='_blank';a.rel='noreferrer';sources.append(a);}basis.append(sources);
  function select(mindscape,refinement){
    const result=estimateTarget({mindscape,refinement});
    mindscapeSelect.value=mindscape;refinementSelect.value=refinement;
    for (const [id, value] of [['expectation-total', result.totalExpected], ['expectation-max', result.maxPulls]]) {
      const field = $(id);
      const formatted = number(value);
      if (field.textContent === formatted) continue;
      if (field.textContent && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
        field.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
      }
      field.textContent = formatted;
    }
    $('expectation-agent').textContent=number(result.characterExpected);
    $('expectation-weapon').textContent=number(result.weaponExpected);
    host.style.setProperty('--agent-share',result.characterExpected/result.totalExpected);
    for(const row of tableBody.rows){
      row.dataset.selected=String(row.dataset.target===result.label);
      row.querySelector('button').setAttribute('aria-pressed',row.dataset.selected);
    }
  }
  mindscapeSelect.onchange=refinementSelect.onchange=()=>select(Number(mindscapeSelect.value),Number(refinementSelect.value));
  select(0,1);
}
