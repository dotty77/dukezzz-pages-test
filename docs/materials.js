import {$, el, picture, loadJSON, mountPicker, availabilityBadge, availabilityLabel} from './agent-picker.js?v=20261230-os-1';
import portraitAssets from './agent-card-portraits.js?v=20261106-square-cards-2';
import {BREAKPOINTS, MAX_LEVEL, MAX_SKILL, MAX_CORE, defaultPlan, normalizePlan, planCost, totalCost} from './cultivation-core.js?v=20261107-refresh-launch-1';
import {preferredRegion, mountTrainingEvent} from './banner-core.js?v=20261230-program-1';

const STORE_PLANS = 'duke-cultivation-plans-v2';
// Undo a picker deselection within this page, without including drafts in totals.
const drafts = new Map();
const pendingWeapons = new Map();
let unavailable = [];
const CORE_LABELS = ['基础', 'A', 'B', 'C', 'D', 'E', 'F'];
const GROUPS = [['denny', '通用'], ['exp-agent', '代理人经验'], ['promotion', '突破材料'], ['skill', '技能材料'], ['core', '核心技材料'], ['exp-weapon', '音擎经验'], ['weapon', '音擎突破']];
let data, releaseData, preview, plans = [];
let factions = {}, catalogAliases = {};
const fmt = value => window.DUKE_I18N?.number(value) ?? String(value);
const range = (min, max) => Array.from({length: max - min + 1}, (_, i) => min + i);
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* planning still works for this visit */ } };
function storedPlans() {
  const current = read(STORE_PLANS, null);
  if (Array.isArray(current)) return current;
  // Read both old lists once. Keep the original keys intact for older clients.
  const legacy = key => {
    const saved = read(key, []);
    return Array.isArray(saved) ? saved : [];
  };
  return [...legacy('duke-cultivation-plans-v1'), ...legacy('duke-cultivation-beta-plans-v1')];
}

function activeRecords() {
  return plans.map(plan => pendingWeapons.has(plan.agent) && !plan.weapon
    ? {...plan, weapon: pendingWeapons.get(plan.agent)} : plan);
}
function savePlans() {
  write(STORE_PLANS, [...activeRecords(), ...unavailable]);
}
const english = () => window.DUKE_I18N?.language === 'en';
const bilingual = (zh, en) => english() ? en : zh;
const entryName = entry => english() && entry.nameEn || entry.name;
const named = (tag, cls, entry) => { const node = el(tag, cls, entry.name); if (entry.nameEn) node.dataset.i18nEn = entry.nameEn; return node; };
// Official English names come from the game text map; plain labels avoid word-by-word translation.
const itemLabel = id => english() && data.items[id].nameEn || data.items[id].name;
// Official icons from the miHoYo wiki, see research/item-icons-20261001/.
const itemIcon = id => { if (data.items[id].icon === null) { const node = el('span', 'material-icon material-icon-missing', '?'); node.setAttribute('aria-hidden', 'true'); return node; } return picture(data.items[id].icon || `assets/materials/${id}.webp`, '', 'material-icon'); };
const itemName = id => { const item = data.items[id], span = el('span', '', item.name); if (item.nameEn) span.dataset.i18nEn = item.nameEn; span.title = itemLabel(id); return span; };

function select(values, label, current, text = String) {
  const node = el('select'); node.setAttribute('aria-label', label);
  for (const value of values) { const option = el('option', '', text(value)); option.value = String(value); node.append(option); }
  node.value = String(current);
  return node;
}

function weaponSelect(agent, current) {
  const node = el('select'); node.setAttribute('aria-label', '音擎');
  const none = el('option', '', '不计算音擎'); none.value = ''; node.append(none);
  const weapons = Object.values(data.weapons);
  const rank = {S: 0, A: 1, B: 2};
  const sorted = list => list.sort((a, b) => rank[a.rank] - rank[b.rank] || Number(b.gameId || b.id) - Number(a.gameId || a.id));
  const groups = [
    ['专属音擎', weapons.filter(w => w.id === agent.weapon)],
    [`${agent.specialty}音擎`, sorted(weapons.filter(w => w.id !== agent.weapon && w.specialty === agent.specialty))],
    ['其他音擎', sorted(weapons.filter(w => w.id !== agent.weapon && w.specialty !== agent.specialty))],
  ];
  for (const [label, list] of groups) {
    if (!list.length) continue;
    // optgroup labels are not walked by i18n.js, so translate them here; cards are rebuilt on language change.
    const group = el('optgroup'); group.label = window.DUKE_I18N?.t(label) ?? label;
    for (const weapon of list) { const option = el('option', '', `${entryName(weapon)}${english() ? ` (${weapon.rank})` : `（${weapon.rank}）`}${weapon.status === 'beta' ? bilingual(' · 预告', ' · Preview') : availabilityLabel(weapon) ? ` · ${availabilityLabel(weapon)}` : ''}`); option.value = weapon.id; group.append(option); }
    node.append(group);
  }
  node.value = current || '';
  return node;
}

function rangeRow(label, ...children) {
  const row = el('div', 'plan-row'), box = el('div', 'plan-range');
  box.append(...children); row.append(el('span', '', label), box);
  return row;
}
function promotedBox(label) {
  const wrap = el('label'), box = el('input'); box.type = 'checkbox';
  wrap.append(box, el('span', '', label));
  return {wrap, box};
}

// Same square artwork as the directory. Fetch the shared pack once, independently
// of plan data, so loading thumbnails never blocks editing or material totals.
const squareFiles = {
  '1601': 'assets/agent-previews/square-release/agent-1601.webp',
  '1661': portraitAssets.agents.robin,
  cecilia: 'assets/agent-previews/official-portraits/cecilia.webp',
  hugie: 'assets/agent-previews/official-portraits/hugie.webp',
};
const portraitPacks = new Map(), portraitURLs = new Map();
async function readPortraitPack(path) {
  const info = portraitAssets.bundles.find(pack => pack.path === path);
  const response = await fetch(path);
  if (!response.ok) throw new Error('Portraits unavailable');
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== info.bytes) throw new Error('Incomplete portrait pack');
  if (crypto.subtle) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== info.sha256)
      throw new Error('Invalid portrait pack');
  }
  return new Blob([bytes]);
}
function planPortrait(agent) {
  const path = squareFiles[agent.id] || portraitAssets.agents[agent.id] || agent.icon;
  const asset = portraitAssets.assets[path];
  if (!asset) return picture(path);
  const image = picture('');
  const {bundle, offset, length} = asset.parts[0];
  if (!portraitPacks.has(bundle)) portraitPacks.set(bundle, readPortraitPack(bundle));
  portraitPacks.get(bundle).then(pack => {
    if (!image.isConnected) return;
    if (!portraitURLs.has(path)) {
      const photo = pack.slice(offset, offset + length, asset.mimeType);
      portraitURLs.set(path, URL.createObjectURL(photo));
    }
    image.src = portraitURLs.get(path);
  }).catch(() => {
    if (image.isConnected) image.replaceWith(picture(agent.icon, '', image.className));
  });
  return image;
}

function buildCard(plan) {
  const agent = data.agents[plan.agent];
  const card = el('article', 'plan-card'); card.dataset.agent = agent.id;
  const head = el('header'), copy = el('div'), summary = el('p');
  copy.append(named('h3', '', agent), summary);
  if (agent.status === 'beta') copy.append(el('em', 'pill warn', bilingual('预告', 'Preview')));
  const opening = availabilityBadge(agent); if (opening) copy.append(opening);
  const collapse = el('button', 'ghost-button', '收起'); collapse.type = 'button';
  const remove = el('button', 'ghost-button', '移除'); remove.type = 'button';
  const avatar = planPortrait(agent); avatar.classList.add('planner-icon');
  head.append(avatar, copy, collapse, remove);

  const levelFrom = select(range(1, MAX_LEVEL), '当前等级', plan.level.from, v => `Lv.${v}`);
  const levelTo = select(range(1, MAX_LEVEL), '目标等级', plan.level.to, v => `Lv.${v}`);
  const levelPromoted = promotedBox('已突破');
  const skillBox = el('div', 'plan-skills'), skillSelects = [];
  data.skillTypes.forEach((type, index) => {
    const from = select(range(1, MAX_SKILL), `${type.name}当前等级`, plan.skills[index][0]);
    const to = select(range(1, MAX_SKILL), `${type.name}目标等级`, plan.skills[index][1]);
    const line = el('div', 'plan-range'); line.append(el('span', '', type.name), from, el('span', '', '→'), to);
    skillBox.append(line); skillSelects.push([from, to]);
  });
  const maxSkills = el('button', 'ghost-button', '技能目标全部 12'); maxSkills.type = 'button';
  const coreFrom = select(range(0, MAX_CORE), '核心技当前', plan.core[0], v => CORE_LABELS[v]);
  const coreTo = select(range(0, MAX_CORE), '核心技目标', plan.core[1], v => CORE_LABELS[v]);
  const weapon = weaponSelect(agent, plan.weapon?.id);
  const weaponFrom = select(range(0, MAX_LEVEL), '音擎当前等级', plan.weapon?.from ?? 0, v => `Lv.${v}`);
  const weaponTo = select(range(0, MAX_LEVEL), '音擎目标等级', plan.weapon?.to ?? MAX_LEVEL, v => `Lv.${v}`);
  const weaponPromoted = promotedBox('已突破');
  const weaponLevels = el('span', 'plan-range'); weaponLevels.append(weaponFrom, weaponPromoted.wrap, el('span', '', '→'), weaponTo);
  const warnings = el('div');

  const body = el('div', 'plan-body');
  const skillsRow = el('div', 'plan-row'), skillsWrap = el('div', 'plan-skills-wrap');
  skillsWrap.append(skillBox, maxSkills);
  skillsRow.append(el('span', '', '技能'), skillsWrap);
  const level = rangeRow('等级', levelFrom, levelPromoted.wrap, el('span', '', '→'), levelTo);
  const core = rangeRow('核心技', coreFrom, el('span', '', '→'), coreTo);
  const engine = rangeRow('音擎', weapon, weaponLevels);
  level.classList.add('plan-level');
  core.classList.add('plan-core');
  engine.classList.add('plan-engine');
  body.append(level, core);
  const guideId = String(agent.gameId || agent.id);
  const materialNotice = {1651: '80532692', 1671: '80628317'}[guideId];
  if (materialNotice || ['1601', '1661'].includes(guideId)) {
    const guide = el('p', 'planner-muted', agent.beta
      ? bilingual('测试服估算 · ', 'Beta estimate · ')
      : bilingual('官方养成指南 · ', 'Official upgrade guide · '));
    const servers = [
      [agent.beta ? bilingual('官方养成指南（国服）', 'Official guide (CN)') : bilingual('国服', 'China'),
        'https://act.mihoyo.com/zzz/event/character-builder/index.html?game_biz=nap_cn&mhy_auth_required=1&mhy_presentation_style=fullscreen#/'],
      materialNotice
        ? [bilingual('材料预告（国服）', 'Material preview (CN)'), `https://www.miyoushe.com/zzz/article/${materialNotice}`]
        : [bilingual('国际服', 'Global'), 'https://act.hoyolab.com/zzz/event/character-builder/index.html?hyl_presentation_style=fullscreen#/'],
    ];
    for (const [label, url] of servers) {
      const link = el('a', '', label + ' ↗');
      link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      guide.append(link, ' ');
    }
    body.append(guide);
  }
  if (agent.eventLevelMaterials) {
    const {throughLevel, url, urlEn} = agent.eventLevelMaterials;
    const note = el('p', 'planner-muted', bilingual(
      `3.4 活动赠送升至 ${throughLevel} 级的材料。使用后，把当前等级设为实际等级即可。 `,
      `The Version 3.4 event grants materials to reach Lv. ${throughLevel}. After using them, set your current level above. `));
    const link = el('a', '', bilingual('活动公告 ↗', 'Event details ↗'));
    link.href = bilingual(url, urlEn); link.target = '_blank'; link.rel = 'noopener noreferrer';
    note.append(link); body.append(note);
  }
  body.append(skillsRow, engine, warnings);
  card.append(head, body);

  const sync = () => {
    const p = plans.find(item => item.agent === agent.id);
    levelFrom.value = p.level.from; levelTo.value = p.level.to;
    levelPromoted.box.checked = p.level.promoted; levelPromoted.wrap.hidden = !BREAKPOINTS.includes(p.level.from);
    p.skills.forEach(([a, b], i) => { skillSelects[i][0].value = a; skillSelects[i][1].value = b; });
    coreFrom.value = p.core[0]; coreTo.value = p.core[1];
    weapon.value = p.weapon?.id || ''; weaponLevels.hidden = !p.weapon;
    if (p.weapon) { weaponFrom.value = p.weapon.from; weaponTo.value = p.weapon.to; weaponPromoted.box.checked = p.weapon.promoted; weaponPromoted.wrap.hidden = !BREAKPOINTS.includes(p.weapon.from); }
    card.classList.toggle('collapsed', !!p.collapsed); collapse.textContent = p.collapsed ? '展开' : '收起';
    collapse.setAttribute('aria-expanded', String(!p.collapsed));
    const parts = [`Lv.${p.level.from} → ${p.level.to}`, `${CORE_LABELS[p.core[0]]} → ${CORE_LABELS[p.core[1]]}`];
    summary.replaceChildren(el('span', '', parts[0]), el('span', '', ' · 核心技 '), el('span', '', parts[1]));
    if (p.weapon) summary.append(el('span', '', ' · '), el('span', '', entryName(data.weapons[p.weapon.id])));
    const cost = planCost(p, data);
    warnings.replaceChildren(...cost.warnings.map(w => el('p', 'plan-warning',
      w.type === 'skill' ? `${data.skillTypes[w.index].name}目标需要代理人 ${w.need} 级` : `核心技目标需要代理人 ${w.need} 级`)));
    if (pendingWeapons.has(agent.id)) warnings.append(el('p', 'plan-warning', bilingual('已保存的音擎暂未计入，请重试加载。', 'Saved W-Engine excluded until data reloads.')));
    if (agent.status === 'beta' && !agent.weapon) warnings.append(el('p', 'plan-warning', bilingual('专属音擎资料暂缺。', 'Signature W-Engine data is unavailable.')));
  };
  const update = () => {
    const index = plans.findIndex(item => item.agent === agent.id);
    const weaponId = weapon.value;
    if (weaponId) pendingWeapons.delete(agent.id);
    const next = {
      agent: agent.id, collapsed: plans[index].collapsed,
      level: {from: +levelFrom.value, promoted: levelPromoted.box.checked, to: +levelTo.value},
      skills: skillSelects.map(([a, b]) => [+a.value, +b.value]),
      core: [+coreFrom.value, +coreTo.value],
      weapon: weaponId ? {id: weaponId, from: +weaponFrom.value, promoted: weaponPromoted.box.checked, to: +weaponTo.value} : null,
    };
    // Raising a current value above its target pulls the target up instead of rejecting the change.
    if (next.level.to < next.level.from) next.level.to = next.level.from;
    next.skills = next.skills.map(([a, b]) => [a, Math.max(a, b)]);
    next.core[1] = Math.max(next.core[0], next.core[1]);
    if (next.weapon) next.weapon.to = Math.max(next.weapon.from, next.weapon.to);
    plans[index] = normalizePlan(next, data);
    savePlans(); sync(); renderTotals(true);
  };
  for (const node of [levelFrom, levelTo, levelPromoted.box, coreFrom, coreTo, weapon, weaponFrom, weaponTo, weaponPromoted.box, ...skillSelects.flat()])
    node.addEventListener('change', update);
  maxSkills.addEventListener('click', () => { skillSelects.forEach(([, to]) => { to.value = MAX_SKILL; }); update(); });
  collapse.addEventListener('click', () => { const p = plans.find(item => item.agent === agent.id); p.collapsed = !p.collapsed; savePlans(); sync(); });
  remove.addEventListener('click', () => { pendingWeapons.delete(agent.id); plans = plans.filter(item => item.agent !== agent.id); savePlans(); card.remove(); renderAll(false); });
  sync();
  return card;
}

// users: [{agent, count}] in plan order; shown only when more than one agent is planned.
function itemRow(id, need, users) {
  const item = data.items[id], row = el('div', 'material-row'), name = el('div', 'material-name');
  row.dataset.material = id;
  const label = el('div', 'material-label'); label.append(itemName(id));
  if (plans.length > 1 && users.length) {
    const who = el('small', 'material-users');
    users.forEach(({agent, count}, i) => {
      if (i) who.append(el('span', '', ' · '));
      who.append(named('span', '', data.agents[agent]));
      if (users.length > 1) who.append(el('span', '', ` ${fmt(count)}`));
    });
    label.append(who);
  }
  name.append(itemIcon(id), label);
  row.append(name, el('span', 'material-need', fmt(need)));
  return row;
}

// EXP is shown as the largest EXP item it converts to, with the raw total underneath.
function expRow(kind, needed) {
  const id = data.expItems[kind][0], row = el('div', 'material-row'), name = el('div', 'material-name'), label = el('div', 'material-label');
  row.dataset.material = id;
  label.append(itemName(id), el('small', 'material-users', `共 ${fmt(needed)} 经验`));
  name.append(itemIcon(id), label);
  row.append(name, el('span', 'material-need', fmt(Math.ceil(needed / data.items[id].exp))));
  return row;
}

function renderTotals(showChanges = false) {
  const totals = $('materials-groups');
  const previous = showChanges ? new Map(Array.from(totals.querySelectorAll('[data-material]'),
    row => [row.dataset.material, row.querySelector('.material-need').textContent])) : null;
  const total = totalCost(plans, data);
  // Which plans need each item, so rows can be grouped per agent instead of interleaving elements.
  const users = new Map();
  total.perPlan.forEach((cost, index) => {
    for (const [id, count] of cost.items) if (count > 0) {
      if (!users.has(id)) users.set(id, []);
      users.get(id).push({agent: plans[index].agent, count, index});
    }
  });
  const firstUser = id => users.get(id)?.[0]?.index ?? 0;
  $('materials-count').replaceChildren(el('span', '', plans.length ? `${plans.length} 位代理人` : '添加代理人后显示合计'));
  const groups = [];
  for (const [key, title] of GROUPS) {
    const section = el('section', 'material-group');
    section.append(el('h3', '', title));
    if (key === 'exp-agent' || key === 'exp-weapon') {
      // Sum known EXP before rounding, even if another plan has no verified EXP table.
      const field = key === 'exp-agent' ? 'agentExp' : 'weaponExp';
      const pending = total[field] === null;
      const needed = total[field] ?? total.perPlan.reduce((sum, cost) => sum + (cost[field] ?? 0), 0);
      if (!pending && !needed) continue;
      if (needed) section.append(expRow(key.slice(4), needed));
      if (pending) section.append(el('p', 'planner-muted', needed
        ? bilingual('仅合计已核实的经验', 'Verified EXP only')
        : bilingual('经验材料待核对', 'EXP materials unverified')));
    } else {
      const rows = [...total.items].filter(([id, n]) => n > 0 && data.items[id].group === key)
        .sort(([a], [b]) => firstUser(a) - firstUser(b) || data.items[a].rarity - data.items[b].rarity || Number(a) - Number(b));
      if (!rows.length) continue;
      section.append(...rows.map(([id, n]) => itemRow(id, n, users.get(id) || [])));
    }
    groups.push(section);
  }
  totals.replaceChildren(...groups);
  if (previous) {
    for (const row of totals.querySelectorAll('[data-material]')) {
      const value = row.querySelector('.material-need');
      if (previous.get(row.dataset.material) !== value.textContent) value.classList.add('material-updated');
    }
  }
  $('materials-notes').replaceChildren(...(data.notes || []).map((text, i) => { const node = el('span', '', `${text} `); if (data.notesEn?.[i]) node.dataset.i18nEn = `${data.notesEn[i]} `; return node; }));
  if (total.agentExp === null || total.weaponExp === null) $('materials-notes').append(el('span', '', bilingual('预告资料可能调整，未核实的经验和升级费用未计入。', 'Preview data may change. Unverified EXP and leveling costs are excluded.')));
  renderSource();
}

function renderAll(rebuildCards = true) {
  if (rebuildCards) $('materials-cards').replaceChildren(...plans.map(buildCard));
  $('materials-empty').hidden = plans.length > 0;
  const selected = new Set(plans.map(plan => plan.agent));
  // Keep the search, scroll position and keyboard focus on the existing grid.
  for (const card of $('materials-picker').querySelectorAll('.picker-card')) {
    card.setAttribute('aria-pressed', String(selected.has(card.dataset.agent)));
  }
  for (const id of ['materials-add', 'materials-picker-close']) {
    const button = $(id);
    let count = button.parentElement.querySelector('.plan-count');
    if (!count) {
      count = el('span', 'plan-count');
      count.setAttribute('aria-live', 'polite');
      button.before(count);
    }
    count.textContent = bilingual(`已选 ${plans.length}`, `${plans.length} selected`);
  }
  renderTotals();
}

function toggleAgent(agent) {
  const index = plans.findIndex(plan => plan.agent === agent.id);
  if (index !== -1) {
    drafts.set(agent.id, plans.splice(index, 1)[0]);
    $('materials-cards').children[index].remove();
  } else {
    const plan = drafts.get(agent.id) || normalizePlan(defaultPlan(data.agents[agent.id]), data);
    drafts.delete(agent.id);
    plans.unshift(plan);
    $('materials-cards').prepend(buildCard(plan));
  }
  savePlans();
  renderAll(false);
}

function togglePicker(open, moveFocus = false) {
  $('materials-picker-panel').hidden = !open;
  $('materials-add').setAttribute('aria-expanded', String(open));
  const layout = $('materials-picker-panel').closest('.materials-layout');
  layout.scrollTop = 0;
  const view = layout.closest('.bench-view');
  if (view) view.scrollTop = 0;
  if (!moveFocus) return;
  if (open) $('materials-picker').querySelector('input')?.focus({preventScroll:true});
  else $('materials-add').focus({preventScroll:true});
}

function renderSource() {
  const node = $('materials-source');
  node.replaceChildren();
  node.hidden = !preview || !plans.some(plan => data.agents[plan.agent].beta || data.weapons[plan.weapon?.id]?.beta);
  if (node.hidden) return;
  const source = preview.source;
  const label = ['Gachabase', source.version || preview.gameVersion,
    source.revision ? `D${source.revision}` : '', source.resourceRevision ? `R${source.resourceRevision}` : ''].filter(Boolean).join(' · ');
  const href = english() && source.urlEn || source.url || source.changelogUrl;
  if (typeof href === 'string' && /^https:\/\/zzz\.gachabase\.net\//.test(href)) {
    const link = el('a', '', label); link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer'; node.append(link);
  } else node.textContent = label;
  const seen=new Set();
  for (const p of plans) for (const entry of [data.agents[p.agent], data.weapons[p.weapon?.id]]) {
    const url=entry?.source?.[english()?'urlEn':'url'];
    if (!url || seen.has(url) || !/^https:\/\/zzz\.gachabase\.net\//.test(url)) continue;
    const a=el('a','',entryName(entry)); a.href=url; a.target='_blank'; a.rel='noopener noreferrer';
    seen.add(url); node.append(' · ',a);
  }
}

function restorePlans(records) {
  const released = {sunbringer:'1601', kafka:'1651', robin:'1661'};
  const seen = new Set();
  plans = [];
  unavailable = [];
  pendingWeapons.clear();
  for (const saved of records) {
    if (!saved?.agent) continue;
    const id = Object.hasOwn(released, saved.agent) ? released[saved.agent] : String(saved.agent);
    if (!Object.hasOwn(data.agents, id)) { unavailable.push(saved); continue; }
    if (seen.has(id)) continue;
    const record = {...saved, agent:id};
    if (record.weapon && !Object.hasOwn(data.weapons, record.weapon.id)) {
      const liveId = String(record.weapon.id).replace(/^beta-/, '');
      if (Object.hasOwn(data.weapons, liveId)) record.weapon = {...record.weapon, id:liveId};
      else if (!preview && String(record.weapon.id).startsWith('beta-')) pendingWeapons.set(id, record.weapon);
    }
    const normalized = normalizePlan(record, data);
    if (normalized) { plans.push(normalized); seen.add(id); }
  }
}

function showRoster(records, keepPicker = false) {
  data = preview ? {
    ...releaseData,
    agents: {...preview.agents, ...releaseData.agents},
    weapons: {...preview.weapons, ...releaseData.weapons},
    items: {...preview.items, ...releaseData.items},
  } : releaseData;
  restorePlans(records);
  mountAgentPicker();
  renderAll();
  togglePicker(keepPicker || !plans.length);
  renderLoadStatus();
}

let pickerEnglish;
function mountAgentPicker() {
  pickerEnglish = english();
  const agents = Object.values(data.agents).map(a => ({...a, name: entryName(a),
    faction: a.faction || factions[a.id] || '', status: a.status || 'released'}))
    .sort((a, b) => Number(b.gameId || b.id) - Number(a.gameId || a.id));
  const aliases = {...catalogAliases};
  for (const agent of Object.values(data.agents)) aliases[agent.id] = [...(aliases[agent.id] || []), agent.name, agent.nameEn, agent.factionEn, ...(agent.aliases || [])].filter(Boolean);
  mountPicker($('materials-picker'), {
    agents, aliases,
    isSelected: id => plans.some(plan => plan.agent === id),
    onPick: toggleAgent,
    portrait: planPortrait,
    betaLabel: bilingual('预告', 'Preview'),
    badge() {
      const tick = el('i', 'plan-tick');
      tick.setAttribute('aria-hidden', 'true');
      return tick;
    },
  });
}

function prepareBeta(beta) {
  if (!beta?.agents || !Object.keys(beta.agents).length || !beta.items || !beta.weapons) throw new Error('Incomplete beta materials');
  // Check one coherent beta snapshot without pinning a client-side patch number.
  const source = beta.source;
  if (beta.version !== 1 || !/^\d+\.\d+\.\d+$/.test(beta.gameVersion) || source?.branch !== 'beta' ||
      source.version !== beta.gameVersion || !Number.isSafeInteger(source.revision) ||
      !Number.isSafeInteger(source.resourceRevision) || !Array.isArray(beta.requiredItemIds) || !beta.requiredItemIds.length)
    throw new Error('Unexpected beta revision');
  for (const record of [...Object.values(beta.agents), ...Object.values(beta.weapons)]) {
    if (record.beta !== true || record.source?.branch !== 'beta' || record.source.version !== beta.gameVersion ||
        record.source.revision !== source.revision || record.source.resourceRevision !== source.resourceRevision)
      throw new Error('Mixed beta data');
  }
  const weapons = Object.fromEntries(Object.entries(beta.weapons).map(([id, weapon]) => [id, {...weapon, id, status: 'beta', expTable: weapon.expTable ?? beta.weaponExp?.[weapon.rarity] ?? null}]));
  const agents = Object.fromEntries(Object.entries(beta.agents).map(([id, agent]) => [id, {...agent, id, status: 'beta', expTable: agent.expTable ?? beta.agentExp ?? null,
    weapon: agent.weapon && weapons[String(agent.weapon)] ? String(agent.weapon) : null}]));
  const merged = {source, gameVersion: beta.gameVersion, agents, weapons, items: {...beta.items, ...releaseData.items}};
  if(!beta.requiredItemIds.every(id=>merged.items[id])) throw new Error('Missing beta material');
  for(const weapon of Object.values(weapons)){
    if(!BREAKPOINTS.every(level=>Array.isArray(weapon.promotion?.[level]) && weapon.promotion[level].length)) throw new Error('Incomplete beta W-Engine costs');
  }
  for (const agent of Object.values(agents)) {
    if (!agent.promotion || !Array.isArray(agent.skills) || !Array.isArray(agent.core)) throw new Error('Incomplete beta agent costs');
    for (const rows of [...Object.values(agent.promotion), ...agent.skills.map(row => row.cost), ...agent.core.map(row => row.cost)])
      for (const [id] of rows) if (!merged.items[id]) throw new Error('Missing beta material');
  }
  return merged;
}

function renderLoadStatus() {
  const failed = !!releaseData && !preview;
  $('materials-status').textContent = failed
    ? bilingual('部分资料暂时无法加载，相关计划已保留。', 'Some data is unavailable. Affected plans have been kept.') : '';
  $('materials-retry').hidden = !failed;
}

const loadPreview = () => loadJSON('cultivation-beta.json?v=20270101-data-1');
async function retryPreview() {
  const button = $('materials-retry');
  button.disabled = true;
  try {
    preview = prepareBeta(await loadPreview());
    showRoster([...activeRecords(), ...unavailable], !$('materials-picker-panel').hidden);
  } catch (error) {
    console.warn('Preview data unavailable', error);
    renderLoadStatus();
  } finally { button.disabled = false; }
}

async function main() {
  try {
    const [cultivation, catalog, details, extra] = await Promise.all([
      loadJSON('cultivation-data.json?v=21579527f9e45a1e'), loadJSON('tuning-catalog.json?v=00c8569ca09b51e1'),
      loadJSON('team-abilities.json?v=20261210-map-update-1'), loadPreview().catch(() => null)]);
    releaseData = cultivation;
    if (extra) {
      try { preview = prepareBeta(extra); }
      catch (error) { console.warn('Preview data unavailable', error); }
    }
    factions = Object.fromEntries(details.agents.map(a => [a.id, a.faction]));
    catalogAliases = Object.fromEntries(Object.entries(catalog.items).map(([id, item]) => [id, item.aliases || []]));
    const url = new URL(location.href);
    if (url.searchParams.get('version') === 'beta') {
      url.searchParams.delete('version');
      history.replaceState(history.state, '', url);
    }
    try { localStorage.removeItem('duke-cultivation-owned-v1'); } catch { /* Legacy storage may be disabled. */ }
    showRoster(storedPlans());
    if (preview && plans.length && !Array.isArray(read(STORE_PLANS, null))) savePlans();
  } catch (error) {
    $('materials-status').textContent = bilingual('资料读取失败，请刷新重试。', 'Could not load the material data. Refresh to retry.');
    console.error(error);
  }
}

$('materials-add').addEventListener('click', () => togglePicker($('materials-picker-panel').hidden, true));
$('materials-picker-close').addEventListener('click', () => togglePicker(false, true));
$('materials-retry').addEventListener('click', retryPreview);
window.addEventListener('dukelanguagechange', () => {
  if (!data) return;
  // The English dictionary may finish loading after the first search. Its
  // same-language notification must not reset a live query or its filters.
  if (pickerEnglish !== english()) mountAgentPicker();
  renderAll(); renderLoadStatus();
});
main();
loadJSON('banner-calendar.json?v=20270101-data-1')
  .then(calendar => mountTrainingEvent($('training-event'), calendar, () => preferredRegion(calendar.regions)))
  .catch(error => console.warn('Training event unavailable', error));
