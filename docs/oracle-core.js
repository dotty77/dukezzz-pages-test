import { Solar, Lunar, LunarMonth } from './vendor/lunar/lunar.esm.js?v=20260909-version-3-2-1';

// Local calculations. Callers decide what to display; this module performs no
// I/O and does not save birth input in module state or persistent storage.
export const ALGORITHM_VERSION = 'duke-oracle-yi-v2';
export const BIRTH_CONVENTION = Object.freeze({
  timezone: 'UTC+08:00',
  timezoneLabel: '东八区民用时间（UTC+8）',
  sect: 2,
  yearBoundary: '年柱按立春交接时刻划分，月柱按节令交接时刻划分。',
  dayBoundary: '采用晚子时仍属当日日柱的口径（sect=2）：23:00 不换日柱，00:00 换日柱；23:00 至 23:59 的时干按次日日干起算。',
  timeCorrection: '按填写的东八区钟表时间计算，不换算真太阳时，也不自动还原历史夏令时。',
});

const STEM_ELEMENT = Object.freeze({甲:'木',乙:'木',丙:'火',丁:'火',戊:'土',己:'土',庚:'金',辛:'金',壬:'水',癸:'水'});
const ELEMENT_ALIAS = Object.freeze({wood:'木',fire:'火',earth:'土',metal:'金',water:'水',木:'木',火:'火',土:'土',金:'金',水:'水'});
const pad = value => String(value).padStart(2, '0');
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const ymd = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`;
const monthDays = (year, month) => [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28, 31,30,31,30,31,31,30,31,30,31][month - 1];

/** The device's local civil day; rollover follows its timezone and DST rules. */
export function dailyKey(now = new Date()) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new TypeError('日期无效。');
  return ymd(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

// Birth inputs use UTC+8 civil time. Their latest valid date must not depend on
// the device-local date used for drawing the daily sign.
function birthToday(now = new Date()) {
  const shifted = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return ymd(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

function parseDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new TypeError('取卦日期应为 YYYY-MM-DD。');
  const [year, month, date] = day.split('-').map(Number);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || date < 1 || date > monthDays(year, month)) throw new RangeError('取卦日期无效或超出支持范围。');
  return { year, month, day: date };
}

function asSolar(input, hour = input.hour ?? 12, minute = input.hour == null ? 0 : input.minute) {
  return input.calendar === 'lunar'
    ? Lunar.fromYmdHms(input.year, input.leap ? -input.month : input.month, input.day, hour, minute, 0).getSolar()
    : Solar.fromYmdHms(input.year, input.month, input.day, hour, minute, 0);
}

/** Strict input validation; never returns the input in an error message. */
export function validateBirth(input, { today = birthToday() } = {}) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { valid: false, errors: ['请填写出生日期，或选择今日通用卦。'] };
  const { calendar, year, month, day, hour = null, minute = 0, leap = false } = input;
  if (!['solar', 'lunar'].includes(calendar)) errors.push('请选择公历或农历。');
  if (!Number.isInteger(year) || year < 1900 || year > 2100) errors.push('出生年份支持 1900 年至今。');
  if (!Number.isInteger(month) || month < 1 || month > 12) errors.push('月份应为 1 至 12。');
  if (!Number.isInteger(day) || day < 1 || day > 31) errors.push('请填写有效日期。');
  if (hour !== null && (!Number.isInteger(hour) || hour < 0 || hour > 23)) errors.push('小时应为 0 至 23，不知道时辰请选择未知。');
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) errors.push('分钟应为 0 至 59。');
  if (typeof leap !== 'boolean') errors.push('请明确是否为农历闰月。');
  if (calendar === 'solar' && leap === true) errors.push('公历没有闰月选项，请取消勾选或改选农历。');
  if (errors.length) return { valid: false, errors };
  const normalized = { calendar, year, month, day, hour, minute: hour === null ? 0 : minute, leap };
  if (calendar === 'solar' && day > monthDays(year, month)) return { valid: false, errors: ['所选公历月份没有这一天，请核对出生日期。'] };
  if (calendar === 'lunar') {
    const lunarMonth = LunarMonth.fromYm(year, leap ? -month : month);
    if (!lunarMonth) return { valid: false, errors: ['该农历年份没有所选闰月，请核对年份和闰月选项。'] };
    if (day > lunarMonth.getDayCount()) return { valid: false, errors: ['所选农历月份没有这一天，请核对出生日期。'] };
  }
  try {
    const solar = asSolar(normalized);
    const solarDay = solar.toYmd();
    parseDay(today);
    if (solar.getYear() < 1900 || solarDay > today) return { valid: false, errors: ['出生日期应在公历 1900 年 1 月 1 日至今天之间。'] };
  } catch {
    return { valid: false, errors: ['无法换算该日期，请核对历法、日期和闰月选项。'] };
  }
  return { valid: true, errors: [], normalized };
}

function pillarsAt(solar) {
  const eight = solar.getLunar().getEightChar();
  eight.setSect(BIRTH_CONVENTION.sect);
  return { year: eight.getYear(), month: eight.getMonth(), day: eight.getDay(), hour: eight.getTime() };
}

/** Return calendar facts only: no favourable elements, luck or probability claim. */
export function calculateBirth(input) {
  const validation = validateBirth(input);
  if (!validation.valid) throw new RangeError(validation.errors.join(' '));
  const normalized = validation.normalized;
  const timeKnown = normalized.hour !== null;
  const solar = asSolar(normalized);
  const lunar = solar.getLunar();
  const pillars = pillarsAt(solar);
  const possiblePillars = {};
  const warnings = [];
  if (!timeKnown) {
    pillars.hour = null;
    warnings.push('出生时辰未知：时柱留空，属于简化排盘。');
    const first = pillarsAt(asSolar(normalized, 0, 0));
    const last = pillarsAt(asSolar(normalized, 23, 59));
    for (const key of ['year', 'month']) {
      if (first[key] !== last[key]) {
        possiblePillars[key] = [first[key], last[key]];
        pillars[key] = null;
      }
    }
    if (Object.keys(possiblePillars).length) warnings.push('出生当天有节令交接，未知时辰无法确定对应年柱或月柱，已列出可能值。');
  }
  return {
    solar: { year: solar.getYear(), month: solar.getMonth(), day: solar.getDay(), hour: normalized.hour, minute: timeKnown ? normalized.minute : null, text: solar.toYmd() },
    lunar: { year: lunar.getYear(), month: Math.abs(lunar.getMonth()), day: lunar.getDay(), leap: lunar.getMonth() < 0, text: lunar.toString() },
    pillars,
    possiblePillars,
    dayStem: pillars.day.slice(0, 1),
    element: STEM_ELEMENT[pillars.day.slice(0, 1)],
    timeKnown,
    warnings,
    convention: BIRTH_CONVENTION,
  };
}

// FNV-1a is used only as a repeatable selection function, never as encryption.
// Keep its birth-derived seed inside the current call; do not return or store it.
function hash(value) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index++) result = Math.imul(result ^ value.charCodeAt(index), 16777619);
  return result >>> 0;
}

function uniqueCatalog(records, label) {
  if (!Array.isArray(records)) throw new TypeError(`${label}资料格式无效。`);
  const seen = new Set();
  return records.map(record => {
    const id = record?.id ?? record?.number;
    if (id == null || String(id).length === 0 || seen.has(String(id))) throw new TypeError(`${label}缺少唯一编号。`);
    seen.add(String(id));
    return { id: String(id), record };
  }).sort((left, right) => compare(left.id, right.id));
}

// The first three lines make the lower trigram. In each triple, 1 is a solid
// (yang) line and 0 a broken (yin) line, starting at the bottom.
const TRIGRAM_LINES = {
  乾: [1, 1, 1], 兑: [1, 1, 0], 离: [1, 0, 1], 震: [1, 0, 0],
  巽: [0, 1, 1], 坎: [0, 1, 0], 艮: [0, 0, 1], 坤: [0, 0, 0],
};
const TRIGRAM_ELEMENT = {乾:'金', 兑:'金', 离:'火', 震:'木', 巽:'木', 坎:'水', 艮:'土', 坤:'土'};
const ELEMENT_EN = {金:'Metal', 火:'Fire', 木:'Wood', 水:'Water', 土:'Earth'};

// Rows are upper trigrams, columns are lower. See the lookup table at
// https://zh.wikisource.org/zh-hans/周易 (transposed to upper-first here).
const TRIGRAM_ORDER = '乾兑离震巽坎艮坤';
const KING_WEN = [
  [ 1, 10, 13, 25, 44,  6, 33, 12],
  [43, 58, 49, 17, 28, 47, 31, 45],
  [14, 38, 30, 21, 50, 64, 56, 35],
  [34, 54, 55, 51, 32, 40, 62, 16],
  [ 9, 61, 37, 42, 57, 59, 53, 20],
  [ 5, 60, 63,  3, 48, 29, 39,  8],
  [26, 41, 22, 27, 18,  4, 52, 23],
  [11, 19, 36, 24, 46,  7, 15,  2],
];

export function hexagramLines({lower, upper}) {
  if (!Object.hasOwn(TRIGRAM_LINES, lower) || !Object.hasOwn(TRIGRAM_LINES, upper)) {
    throw new TypeError('上下卦名称无效。');
  }
  return [...TRIGRAM_LINES[lower], ...TRIGRAM_LINES[upper]];
}

export function validateHexagrams(signs) {
  if (!Array.isArray(signs) || signs.length !== 64) throw new RangeError('卦谱应收录六十四卦。');
  const seen = new Set();
  for (const sign of signs) {
    const row = TRIGRAM_ORDER.indexOf(sign?.upper);
    const col = TRIGRAM_ORDER.indexOf(sign?.lower);
    if (row < 0 || col < 0 || TRIGRAM_ORDER[row] !== sign.upper || TRIGRAM_ORDER[col] !== sign.lower ||
        KING_WEN[row][col] !== sign.id || seen.has(sign.id)) {
      throw new TypeError('卦谱中有重复卦象，或卦序与上下卦不符。');
    }
    seen.add(sign.id);
  }
  return true;
}

// FNV's lowest bit alternates for consecutive suffixes. Mix its high bits
// into the low bits before taking one reproducible yin/yang choice per line.
function dailyLines(seed) {
  return Array.from({length: 6}, (_, index) => {
    let bits = hash(`${seed}|line|${index + 1}`);
    bits = Math.imul(bits ^ (bits >>> 16), 0x85ebca6b);
    bits = Math.imul(bits ^ (bits >>> 13), 0xc2b2ae35);
    return (bits ^ (bits >>> 16)) & 1;
  });
}

export const ORACLE_RULES = Object.freeze([
  {
    id: 'source', title: '卦辞与解读', titleEn: 'Text and reading',
    text: '卦辞取自《周易》，按通行的文王卦序编排。白话解读和新艾利都地点由本站整理。',
    textEn: 'The judgments come from the Zhouyi in King Wen order. DUKE supplies the interpretations and New Eridu locations.',
  },
  {
    id: 'selection', title: '每日取卦', titleEn: 'Daily reading',
    text: '设备当地零点换日。角色定下卦。公历年、月、日相加，生辰模式再加公历出生年月日和已填的时、分。总和除以 8，按余数取上卦。1 乾、2 兑、3 离、4 震、5 巽、6 坎、7 艮、0 坤。没有当期角色时，六爻都按日期和可选生辰生成。本站玩法不设变爻。',
    textEn: 'Readings reset at local midnight. Your Agent sets the lower trigram. Add the local year, month and day, plus the Gregorian birth date and known hour and minute if supplied. The remainder after dividing by 8 sets the upper trigram. 1 Heaven, 2 Lake, 3 Fire, 4 Thunder, 5 Wind, 6 Water, 7 Mountain, 0 Earth. Without an Agent, the date and optional birth details set all six lines. DUKE uses no changing lines.',
  },
  {
    id: 'calendar', title: '生辰与日期', titleEn: 'Birth and calendar',
    text: '未选角色的通用卦只用当地日期，生辰卦另用换算后的公历生日和出生时间。按东八区钟表时间排盘，时辰未知时留空。年柱按立春、月柱按节令交接，日柱在午夜更换。',
    textEn: 'Without a target, the general reading uses only the local date. A birth reading also uses the converted solar date and optional time in UTC+8. The year pillar changes at Start of Spring, the month at its solar term and the day at midnight.',
  },
  {
    id: 'mapping', title: '地点如何选', titleEn: 'Choosing a place',
    text: '地标意象与上卦五行相同加 2 分，与下卦相同加 1 分，与生辰日干相同再加 1 分。同分按当日固定顺序排列。调整街区只会更换地点。',
    textEn: 'A landmark gets 2 points for matching the upper trigram’s element, 1 for the lower and 1 for the birth day stem if provided. Ties use a stable daily order. Changing districts only affects locations.',
  },
  {
    id: 'limits', title: '游戏与民俗', titleEn: 'For fun',
    text: '地点和朝向由本站按场景意象推荐，分数只用于排序。结果不预测运势，也不会改变游戏调频概率。',
    textEn: 'DUKE suggests locations and directions for fun. Scores only rank the places. They do not predict luck or change Signal Search rates.',
  },
  {
    id: 'privacy', title: '生辰隐私', titleEn: 'Birth data',
    text: '生辰只在本机内存中用于本次排盘和取卦，不会写入网址、收藏或分享图。',
    textEn: 'Birth data stays in memory on this device. It is left out of the URL, saved entries and shared images.',
  },
].map(Object.freeze));

/** Build a repeatable local result without mutating catalogs or keeping state. */
export function buildOracle({ birth = null, day = dailyKey(), targetId = '', targetLower = '', signs, spots = [], selectedCities } = {}) {
  const dayParts = parseDay(day);
  validateHexagrams(signs);
  const locations = uniqueCatalog(spots, '点位');
  if (selectedCities !== undefined && !Array.isArray(selectedCities)) throw new TypeError('已解锁场景应为列表。');
  const birthChart = birth === null ? null : calculateBirth(birth);
  const todayPillars = pillarsAt(Solar.fromYmdHms(dayParts.year, dayParts.month, dayParts.day, 12, 0, 0));
  const today = { day, dayPillar: todayPillars.day, dayStem: todayPillars.day[0], element: STEM_ELEMENT[todayPillars.day[0]] };
  const identity = birthChart ? `${birthChart.solar.text}|${birthChart.timeKnown ? `${pad(birthChart.solar.hour)}:${pad(birthChart.solar.minute)}` : 'unknown'}` : 'general';
  if (typeof targetId === 'number' && Number.isSafeInteger(targetId)) targetId = String(targetId);
  if (typeof targetId !== 'string' || targetId.length > 64 || (targetId !== '' && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(targetId))) {
    throw new TypeError('目标角色编号无效。');
  }
  if (targetId ? !Object.hasOwn(TRIGRAM_LINES, targetLower) : targetLower !== '') {
    throw new TypeError('角色与下卦应同时指定。');
  }
  // The date and birth input alone set the upper trigram, so switching Agents
  // never rerolls it. The ID is only a tie-breaker for equally ranked places.
  const seed = `${ALGORITHM_VERSION}|${identity}|${day}`;
  const born = birthChart?.solar;
  const birthSum = born ? born.year + born.month + born.day + (born.hour ?? 0) + (born.minute ?? 0) : 0;
  const upperRemainder = targetId ? (dayParts.year + dayParts.month + dayParts.day + birthSum) % 8 : null;
  const lines = targetId
    ? hexagramLines({ lower: targetLower, upper: TRIGRAM_ORDER[(upperRemainder + 7) % 8] })
    : dailyLines(seed);
  const sign = signs.find(record => hexagramLines(record).every((line, i) => line === lines[i]));
  const criteria = [
    ['upper', '上卦', 'Upper trigram', TRIGRAM_ELEMENT[sign.upper], 2],
    ['lower', '下卦', 'Lower trigram', TRIGRAM_ELEMENT[sign.lower], 1],
  ];
  if (birthChart) criteria.push(['birth-element', '生辰日干', 'Birth day stem', birthChart.element, 1]);
  const cities = selectedCities === undefined ? null : new Set(selectedCities.map(String));
  const ranked = locations.filter(({ record }) => cities === null || cities.has(String(record.cityId))).map(({ id, record: spot }) => {
    const element = ELEMENT_ALIAS[spot.element] ?? null;
    const scoreDetails = criteria.map(([key, label, labelEn, match, weight]) => ({
      id: key,
      points: element === match ? weight : 0,
      reason: `${label}属${match}，与地标意象${element === match ? '相同' : '不同'}`,
      reasonEn: `${labelEn} (${ELEMENT_EN[match]}) ${element === match ? 'matches' : 'differs from'} this landmark`,
    }));
    const score = scoreDetails.reduce((sum, detail) => sum + detail.points, 0);
    return {
      spot, score, scoreDetails,
      scoreReasons: scoreDetails.map(detail => `${detail.reason}，+${detail.points} 分`),
      scoreReasonsEn: scoreDetails.map(detail => `${detail.reasonEn} (+${detail.points})`),
      order: hash(`${seed}|${targetId}|spot|${id}`), id,
    };
  });
  ranked.sort((left, right) => right.score - left.score || left.order - right.order || compare(left.id, right.id));
  const spotRecommendations = ranked.slice(0, 3).map(({ order, id, ...recommendation }, index) => ({ ...recommendation, rank: index + 1 }));
  return {
    algorithmVersion: ALGORITHM_VERSION,
    day,
    mode: birthChart ? birthChart.timeKnown ? 'birth' : 'simplified' : 'general',
    sign, lines, targetId, upperRemainder,
    birthChart,
    pillars: birthChart?.pillars ?? null,
    element: birthChart?.element ?? null,
    today,
    spotRecommendations,
    candidateCount: ranked.length,
    reason: birthChart ? '目标和生辰相同，当天卦象不变。' : '同一当地日期、同一目标，大家的通用卦相同。',
    reasonEn: birthChart ? 'The same target, birth details and local date give the same reading.' : 'The same target and local date give everyone the same general reading.',
    rules: ORACLE_RULES,
  };
}
