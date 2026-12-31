import {convertDisc, emptyDisc} from './official-equipment.js?v=20261231-graduation-1';

export const visibleStatAliases = {
  11102: ['HP', 'HP%', '生命值'], 11103: ['HP'],
  12102: ['ATK', 'ATK%', '攻击力'], 12103: ['ATK'],
  13102: ['DEF', 'DEF%', '防御力'], 13103: ['DEF'],
  12202: ['Impact'], 20103: ['CRIT Rate'], 21103: ['CRIT DMG', 'CRIT Damage'],
  23103: ['PEN Ratio'], 23203: ['PEN'], 30502: ['Energy Regen', 'Energy Regen Rate'],
  31203: ['Anomaly Proficiency'], 31402: ['Anomaly Mastery'],
  31503: ['Physical DMG Bonus'], 31603: ['Fire DMG Bonus'], 31703: ['Ice DMG Bonus'],
  31803: ['Electric DMG Bonus'], 31903: ['Ether DMG Bonus'], 32303: ['Wind DMG Bonus']
};

function normalize(value) {
  return String(value || '').normalize('NFKC').replace(/[’‘]/g, "'").replace(/\s+/gu, ' ')
    .replace(/(?<=\p{Script=Han}) (?=\p{Script=Han})/gu, '').trim();
}

function fail(slot) {
  const en = globalThis.DUKE_I18N?.language === 'en';
  const message = slot
    ? (en ? `Disc ${slot} could not be verified. Include its name, level, main stat and all substats in a clear image.` : `${slot} 号盘未能核对。请使用能看清盘名、等级、主词条和全部副词条的原图。`)
    : (en ? 'Show all six disc slots, including unequipped slots.' : '请完整显示全部六个盘位，包括未装备的位置。');
  const error = new Error(message);
  error.code = 'visible-disc-' + (slot ? 'card' : 'layout');
  if (slot) error.slot = slot;
  throw error;
}

function statNames(data) {
  const words = new Map();
  for (const [id, names] of Object.entries(visibleStatAliases)) {
    const prop = data.properties[id];
    if (!prop) continue;
    for (const name of [...names, prop.name, prop.nameEn].filter(Boolean)) {
      const label = normalize(name).toLowerCase();
      if (!words.has(label)) words.set(label, []);
      if (!words.get(label).includes(Number(id))) words.get(label).push(Number(id));
    }
  }
  return [...words].sort(([a], [b]) => b.length - a.length);
}

function findSet(title, equipment, slot) {
  const suffix = /\s*(?:\[\s*([1-6])\s*\]|\(\s*([1-6])\s*\))$/.exec(title);
  if (suffix) {
    if (Number(suffix[1] || suffix[2]) !== slot) fail(slot);
    title = title.slice(0, suffix.index);
  }
  const name = normalize(title).toLowerCase();
  const found = Object.entries(equipment.discs).filter(([, set]) =>
    [set.name, set.nameEn].some(label => label && normalize(label).toLowerCase() === name));
  if (found.length !== 1) fail(slot);
  return Number(found[0][0]);
}

function readStats(body, data, words, slot) {
  const rows = [];
  while (body) {
    const match = words.find(([label]) => body.startsWith(label) && /^[\s+\d]/.test(body.slice(label.length)));
    if (!match || rows.length >= 5) fail(slot);
    const [label, ids] = match;
    body = body.slice(label.length).trimStart();
    const value = /^(?:\+\s*([0-5])\s+)?(\+?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*%?)(?=\s|$)/.exec(body);
    if (!value) fail(slot);
    const base = value[2].replace(/\s/g, '');
    const legal = rows.length ? data.subBases : data.mainBases[slot];
    const possible = ids.filter(id => Object.hasOwn(legal, id) && data.properties[id].percent === base.endsWith('%'));
    if (possible.length !== 1 || (!rows.length && value[1] !== undefined)) fail(slot);
    rows.push({property_id:possible[0], base, add:value[1] === undefined ? null : Number(value[1])});
    body = body.slice(value[0].length).trimStart();
  }
  if (rows.length < 4) fail(slot);
  return rows;
}

function parseCard(lines, slot, data, equipment, words) {
  if (!Array.isArray(lines) || !lines.length || lines.length > 100 ||
      lines.some(line => typeof line !== 'string' || line.length > 400)) fail(slot);
  const text = normalize(lines.join(' ')).replace(/\b([SAB])(?=lv\.?\s*\d)/ig, '$1 ');
  if (/^(?:空|未装备|暂无|empty|none|unequipped|not equipped)$/i.test(text)) return emptyDisc(slot, data);
  const levelLine = /(?:\s+|^)(?:lv\.?|level|等级)\s*[:.]?\s*(\d{1,2})(?=\s|$)/i.exec(text);
  if (!levelLine) fail(slot);
  const level = Number(levelLine[1]);
  let title = text.slice(0, levelLine.index).trim();
  const grade = /(?:^|\s)([SAB])(?:\s*[级級])?$/i.exec(title);
  if (grade) {
    if (grade[1].toUpperCase() !== 'S') fail(slot);
    title = title.slice(0, grade.index).trim();
  }
  const setId = findSet(title, equipment, slot);
  const [main, ...subs] = readStats(text.slice(levelLine.index + levelLine[0].length).trim().toLowerCase(), data, words, slot);
  // The client main-stat tables put A and B bases at or below ceil(2/3 or 1/3 of S).
  // Check the upper bound at this exact level before inferring an unseen rarity.
  const sBase = data.mainBases[slot][main.property_id];
  const sValue = Math.floor(sBase * (10000 + data.discLevels['4:' + level]) / 10000);
  if (!grade && [2, 3].some(rank => {
    const growth = data.discLevels[rank + ':' + level];
    return Number.isFinite(growth) && Math.floor(Math.ceil(sBase * (rank - 1) / 3) * (10000 + growth) / 10000) >= sValue;
  })) fail(slot);
  const disc = convertDisc({
    id:setId + 40 + slot, equipment_type:slot, rarity:'S', level, equip_suit:{suit_id:setId},
    main_properties:[main], properties:subs
  }, data, slot);
  if (subs.some((stat, i) => stat.add !== null && stat.add !== disc.subs[i].rolls - 1)) fail(slot);
  return disc;
}

/** Parse six visually ordered cards from the official equipment-details dialog. */
export function parseVisibleDiscs({cards} = {}, data, equipment) {
  if (!Array.isArray(cards) || cards.length !== 6 || !equipment?.discs || !data?.properties) fail();
  const words = statNames(data);
  return {discs:Array.from(cards, (lines, index) => parseCard(lines, index + 1, data, equipment, words))};
}
