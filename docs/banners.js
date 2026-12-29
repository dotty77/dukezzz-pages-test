import {$, el, picture, loadJSON} from './agent-picker.js?v=20261107-refresh-launch-1';
import {currentState, timeline, remaining, serverLabel, serverInstant, REGION_STORAGE, preferredRegion, mountServerEvent} from './banner-core.js?v=20261229-evening-1';

import {mountExpectation} from './banners-expectation.js?v=20261202-site-motion-1';
let calendar, catalog, region;
const phaseName = phase => `${phase.version} ${english() && phase.halfEn || phase.half}`;
const tzLabel = tz => `UTC${tz >= 0 ? '+' : ''}${tz}`;
const item = id => catalog[id] || {name: id};
function itemName(id, info = item(id)) {
  const label = el('span', '', english() && info.nameEn || info.name);
  if (info.nameEn) label.dataset.i18nEn = info.nameEn;
  return label;
}
const line = (label, value, strong = false) => { const p = el('p'); p.append(el('span', '', label), el(strong ? 'strong' : 'span', '', value)); return p; };

function tags(banner) {
  const wrap = el('div', 'banner-tags');
  wrap.append(el('span', 'pill accent', banner.kind === 'agent' ? '代理人' : '音擎'));
  if (banner.special) wrap.append(el('span', 'pill warn', '独家重映'));
  else if (banner.rerun) wrap.append(el('span', 'pill off', '复刻'));
  return wrap;
}

function bannerCard(banner) {
  const card = el('article', 'banner-card'); card.dataset.kind = banner.kind;
  const main = item(banner.featuredS[0]), copy = el('div');
  const title = banner.title && el('p', '', '「' + banner.title + '」');
  if (title && banner.titleEn) title.dataset.i18nEn = '“' + banner.titleEn + '”';
  const name = el('h3');
  banner.featuredS.forEach((id, index) => { if (index) name.append(' / '); name.append(itemName(id, banner.entry)); });
  if (banner.entry?.profile) {
    const link = el('a');
    link.href = 'agents.html?lang=' + (english() ? 'en' : 'zh-CN') + '#agent=' + encodeURIComponent(banner.entry.profile);
    link.append(...name.childNodes);
    name.append(link);
  }
  copy.append(name);
  if (title) copy.append(title);
  copy.append(tags(banner));
  if (banner.featuredA?.length) {
    // Since 3.1 these are only the default A-Rank rate-ups; each player can pick their own pair in game.
    const ups = el('div', 'banner-a'), label = el('span', 'banner-a-label', '默认 A 级UP');
    label.title = '可在游戏内「A概率提升」自选替换'; ups.append(label);
    for (const id of banner.featuredA) { const span = el('span'); span.append(picture(item(id).icon, ''), itemName(id)); ups.append(span); }
    copy.append(ups);
  }
  card.append(picture(main.icon, '', 'planner-icon'), copy);
  return card;
}

function localEnd(span) {
  const offset = -new Date().getTimezoneOffset() / 60;
  if (offset === span.timezone) return null;
  const format = new Intl.DateTimeFormat(window.DUKE_I18N?.language === 'en' ? 'en-US' : 'zh-CN', {month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false});
  return format.format(new Date(span.endAt));
}

let channelTimer;
function renderCurrent(state) {
  const box = $('banner-current');
  clearTimeout(channelTimer);
  if (Number.isFinite(state.nextChange)) {
    channelTimer = setTimeout(render, Math.min(Math.max(state.nextChange - Date.now(), 1), 2147483647));
  }
  box.hidden = state.ended && !$('banner-next').hidden;
  if (box.hidden) { box.replaceChildren(); return state; }
  if (state.ended && calendar.upcoming) {
    box.replaceChildren(el('p', 'planner-muted', english() ? 'No active channel has been confirmed.' : '暂无已确认的当前频段。'));
    return state;
  }
  const rows = state.current ? state.active : [state.ended || state.upcoming].filter(Boolean);
  if (!rows.length) { box.replaceChildren(el('p', 'planner-empty', '这个服务器暂无已收录的频段。')); return; }
  box.replaceChildren(...rows.map(entry => channelGroup(entry, state)));
}

function channelGroup(entry, state) {
  const group = el('section', 'channel-group');
  const {phase, span} = entry, head = el('div', 'banner-current-head'), left = el('div'), right = el('div', 'banner-times');
  const title = el('h2'); title.append(el('span', 'pill accent', phaseName(phase)), el('span', '', state.current ? '当前频段' : state.ended ? '本期已结束' : '即将开启'));
  left.append(title);
  if (state.current || state.upcoming && !state.ended) {
    const time = remaining((state.current ? span.endAt : span.startAt) - Date.now());
    const countdown = el('p', 'banner-countdown'); countdown.setAttribute('role', 'timer');
    countdown.append(el('b', '', String(time.days)), el('span', '', '天'), el('b', '', String(time.hours).padStart(2, '0')), el('span', '', '小时'), el('b', '', String(time.minutes).padStart(2, '0')), el('span', '', '分'));
    left.append(countdown, el('p', 'planner-muted', state.current ? '距离本期结束' : '距离开启'));
  } else left.append(el('p', 'planner-muted', '新频段资料待更新，请以游戏内公告为准。'));
  const startLabel = phase.opensAfterUpdate ? (english() ? 'After update maintenance' : '版本更新维护后') : serverLabel(span.begin);
  right.append(line('开始 ', startLabel, true), line('结束 ', serverLabel(span.end), true), line('服务器时间 ', tzLabel(span.timezone)));
  const local = localEnd(span);
  if (local) right.append(line('本地时间结束于 ', local));
  head.append(left, right);
  const grid = el('div', 'banner-grid');
  grid.append(...phase.banners.map(bannerCard));
  group.append(head, grid);
  return group;
}

function shortDate(text, showYear = false) {
  const [, year, month, day, time] = /^(\d{4})-(\d\d)-(\d\d)(?: (\d\d:\d\d))?/.exec(text);
  const date = new Date(Date.UTC(year, month - 1, day));
  const label = new Intl.DateTimeFormat(english() ? 'en-US' : 'zh-CN', {
    month: english() ? 'short' : 'long', day: 'numeric', year: showYear ? 'numeric' : undefined, timeZone: 'UTC'
  }).format(date);
  return time ? `${label} ${time}` : label;
}

function nextEntry(entry, kind) {
  const info = entry.id && catalog[entry.id] ? catalog[entry.id] : {};
  const span = el('span', 'history-item'); span.dataset.kind = kind;
  const name = el(entry.profile ? 'a' : 'span', '', english() && entry.nameEn ? entry.nameEn : entry.name || info.name || entry.id);
  if (entry.profile) name.href = `agents.html#agent=${encodeURIComponent(entry.profile)}`;
  const icon = entry.icon || info.icon;
  if (icon) span.append(picture(icon, ''));
  span.append(name);
  if (entry.rerun) span.append(el('span', 'pill off', '复刻'));
  if (entry.title && entry.title !== entry.name) {
    span.append(el('small','channel-title',english() && entry.titleEn ? '“' + entry.titleEn + '”' : '「' + entry.title + '」'));
  }
  return span;
}
const english = () => window.DUKE_I18N?.language === 'en';
let programTimer;
function renderProgram() {
  const panel = $('banner-program');
  if (!panel) return;
  const program = calendar.specialProgram;
  const start = new Date(program?.startsAt);
  clearTimeout(programTimer);
  const left = Date.parse(program?.showUntil) - Date.now();
  panel.hidden = !(Number.isFinite(start.getTime()) && left > 0);
  if (panel.hidden) return;
  programTimer = setTimeout(renderProgram, Math.min(left, 2147483647));

  const en = english(), locale = en ? 'en-US' : 'zh-CN';
  const options = {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'};
  const beijingTime = new Intl.DateTimeFormat(locale, {...options, timeZone: 'Asia/Shanghai'}).format(start);
  let label = en ? `${beijingTime} (UTC+8)` : `北京时间 ${beijingTime}（UTC+8）`;
  if (start.getTimezoneOffset() !== -480) {
    const localTime = new Intl.DateTimeFormat(locale, options).format(start);
    label += en ? ` · Your time ${localTime}` : ` · 你的时间 ${localTime}`;
  }
  $('banner-program-title').textContent = en ? program.titleEn : program.title;
  const time = $('banner-program-time');
  time.dateTime = program.startsAt;
  time.textContent = label;
  const link = $('banner-program-source');
  link.href = en ? program.urlEn : program.url;
  link.textContent = en ? 'Official announcement ↗' : '官方预告 ↗';

  let description = $('banner-program-description');
  if (!description) {
    description = el('p');
    description.id = 'banner-program-description';
    time.parentElement.after(description);
  }
  description.textContent = (en ? program.descriptionEn : program.description) || '';
  description.hidden = !description.textContent;
  const teaser = program.teaserSource;
  if (teaser && program.poster) {
    let banner = $('program-poster');
    if (!banner) {
      banner = el('a');
      banner.id = 'program-poster';
      banner.target = '_blank';
      banner.rel = 'noopener noreferrer';
      const image = picture(program.poster, '');
      image.width = 690;
      image.height = 330;
      image.loading = 'eager';
      banner.append(image);
      panel.prepend(banner);
    }
    banner.href = en ? teaser.urlEn : teaser.url;
    banner.setAttribute('aria-label', en ? teaser.titleEn : teaser.title);
  }
  let channels = $('banner-program-channels');
  if (!channels) {
    channels = el('p');
    channels.id = 'banner-program-channels';
    description.after(channels);
  }
  const links = en ? program.channelsEn : program.channels;
  if (channels.lang === (en ? 'en' : 'zh-CN')) return;
  channels.lang = en ? 'en' : 'zh-CN';
  channels.replaceChildren(...(links || []).map(channel => sourceLink(channel, en)));
  if (teaser) channels.append(sourceLink(teaser, en));
  channels.hidden = !channels.childElementCount;
}

function sourceLink(source, globalSource = english()) {
  const link = el('a', '', `${english() && source.titleEn ? source.titleEn : source.title} ↗`);
  link.href = globalSource && source.urlEn ? source.urlEn : source.url;
  link.target = '_blank'; link.rel = 'noopener noreferrer';
  return link;
}

function copyButton(text) {
  const code = text.textContent;
  const button = el('button', 'ghost-button', english() ? 'Copy' : '复制');
  button.setAttribute('aria-live', 'polite');
  button.type = 'button';
  button.addEventListener('click', async () => {
    let copied = false;
    try { await navigator.clipboard.writeText(code); copied = true; } catch {
      // Clipboard API can be blocked (permissions policy); select the code and fall back to the copy command.
      const range = document.createRange(); range.selectNodeContents(text);
      getSelection().removeAllRanges(); getSelection().addRange(range);
      try { copied = document.execCommand('copy'); } catch { /* the code stays selected for manual copying */ }
    }
    button.textContent = copied ? (english() ? 'Copied' : '已复制') : (english() ? 'Copy failed' : '复制失败');
    setTimeout(() => { button.textContent = english() ? 'Copy' : '复制'; }, 1500);
  });
  return button;
}

// The SEA artwork post has no published expiry, server list or reward amount.
// Keep the code separate from both livestream rewards and in-game totals.
function renderCommunityCode() {
  const offer = calendar.communityCode;
  if (!offer || Date.now() < Date.parse(offer.publishedAt)) return;
  const en = english(), lang = en ? 'en' : 'zh-CN';
  let panel = $('community-code');
  if (!panel) {
    panel = el('aside', 'panel');
    panel.id = 'community-code';
    panel.setAttribute('data-i18n-skip', '');
    panel.setAttribute('aria-labelledby', 'community-code-title');
    $('season-schedule').before(panel);
  } else if (panel.lang === lang) return;
  panel.lang = lang;
  const heading = el('h2', '', en ? 'SEA Year-End Countdown · Community code' : '东南亚跨年倒计时 · 社区兑换码');
  heading.id = 'community-code-title';
  const details = el('div');
  details.append(heading, el('p', 'planner-muted', en
    ? 'The post lists no expiry date, eligible servers or rewards.'
    : '原帖未公布有效期、适用区服和奖励。'));
  const row = el('div', 'community-code-actions');
  const value = el('code', '', offer.code);
  row.append(value, copyButton(value));
  const links = el('div', 'community-code-links');
  const gallery = el('a', 'sea-gallery-link', en ? 'View the illustration series' : '查看系列插画');
  gallery.href = 'agents.html?lang=' + lang + '#media=' + encodeURIComponent(offer.media);
  const posts = el('details', 'sea-posts');
  posts.append(el('summary', '', en ? 'Official posts' : '系列原帖'));
  const sources = el('div', 'sea-sources');
  for (const post of offer.posts || [{title:'HoYoLAB',url:offer.url}]) sources.append(sourceLink(post));
  posts.append(sources);
  const art = el('span', 'sea-illustrations');
  for (const post of offer.posts || []) {
    if (!post.preview) continue;
    const img = picture(post.preview, '');
    img.width = 53; img.height = 71;
    art.append(img);
  }
  if (art.childElementCount) gallery.prepend(art);
  links.append(gallery, posts);
  panel.replaceChildren(details, row, links);
}

// Special-program codes differ between 国服 and the global servers; hidden once they expire.
function codeLine(codes) {
  const code = codes?.byRegion?.[region];
  if (!code || !(Date.now() < serverInstant(codes.expires, codes.timezone) + 1000)) return null;
  const line = el('p', 'next-code'), text = el('code', '', code), button = copyButton(text);
  const expiry = `${shortDate(codes.expires)}:${codes.expires.slice(-2)} (${tzLabel(codes.timezone)})`;
  const label = english() ? 'Livestream code' : '前瞻兑换码';
  const amount = codes.polychromes ? ` · ${codes.polychromes} ${english() ? 'Polychromes' : '菲林'}` : '';
  line.append(el('span', '', label + amount), text, button, el('small', '', english() ? `Valid through ${expiry}` : `有效至 ${expiry}`));
  return line;
}

function renderNext(state) {
  const box = $('banner-next'), upcoming = calendar.upcoming;
  box.hidden = true;
  if (!upcoming) return;
  const en = english(), timezone = calendar.regions.find(server => server.id === region).timezone;
  const now = Date.now(), serverDay = new Date(now + timezone * 3600000).toISOString().slice(0, 10);
  const listed = [...timeline(calendar, region), ...state.active].filter(({phase}) => phase.version === upcoming.version);
  const officialItems = new Set(listed.flatMap(({phase}) => phase.banners.flatMap(banner => banner.featuredS)));
  const prevRewardsOpen = box.querySelector('details')?.open || false;
  const copy = el('div');
  const heading = el('h2', '', en ? `Version ${upcoming.version}` : `${upcoming.version} 版本`);
  heading.id = 'banner-next-title';
  const eyebrow = el('p', 'tuning-eyebrow', en ? 'Announced channels' : '已公布排期');
  copy.append(eyebrow, heading);
  if (upcoming.name) { const name = el('p', '', `「${upcoming.name}」`); if (upcoming.nameEn) name.dataset.i18nEn = `“${upcoming.nameEn}”`; copy.append(name); }
  // Distinct channels can open together and close on different days. Remove
  // only entries present in this server's live feed, or past their own end.
  const phases = upcoming.phases.filter(phase => {
    const end = phase.end.length === 16 ? phase.end + ':59' : phase.end;
    return now < serverInstant(end, timezone) + 1000;
  });
  if (!phases.length) return;
  if (upcoming.release) {
    const date = shortDate(upcoming.release);
    copy.append(el('p', 'planner-muted', en ? `${upcoming.confirmed ? 'Update' : 'Expected update'} · ${date}` : `${upcoming.confirmed ? '' : '预计 '}${date}更新`));
  } else {
    copy.append(el('p', 'planner-muted', phases[0].afterUpdate ? `${shortDate(phases[0].afterUpdate)}更新后开启` : `${shortDate(phases[0].start)} 开启`));
  }
  const code = codeLine(upcoming.codes);
  if (code) copy.append(code);
  const side = el('div', 'next-phases');
  for (const phase of phases) {
    const agents = phase.agents.filter(entry => !officialItems.has(entry.id));
    const engines = phase.engines.filter(entry => !officialItems.has(entry.id));
    if (!agents.length && !engines.length) continue;
    const row = el('div', 'history-row'), head = el('div'), list = el('div', 'history-items');
    const start = phase.afterUpdate ? (en ? `After the ${shortDate(phase.afterUpdate)} update` : `${shortDate(phase.afterUpdate)}更新后`) : shortDate(phase.start);
    const title = el('h3', '', (en ? phase.labelEn : phase.label) || `${upcoming.version} ${phase.half}`);
    const startTime = phase.start?.length === 16 ? phase.start + ':00' : phase.start;
    const active = phase.afterUpdate ? serverDay > phase.afterUpdate : now >= serverInstant(startTime, timezone);
    const updateDay = phase.afterUpdate === serverDay;
    const status = active ? (en ? 'Active' : '进行中') : updateDay ? (en ? 'After maintenance' : '更新后开启') : (en ? 'Upcoming' : '待开启');
    title.append(' ', el('span', active ? 'pill accent' : 'pill off', status));
    const spansYears = (phase.afterUpdate || phase.start).slice(0, 4) !== phase.end.slice(0, 4);
    head.append(title, el('p', '', `${start} – ${shortDate(phase.end, spansYears)}`));
    for (const [kind, label, entries] of [['agent', en ? 'Agents' : '代理人', agents], ['engine', en ? 'W-Engines' : '音擎', engines]]) {
      if (!entries.length) continue;
      const group = el('div', 'history-items');
      group.append(el('small', 'history-item planner-muted', label), ...entries.map(entry => nextEntry(entry, kind)));
      list.append(group);
    }
    row.append(head, list);
    side.append(row);
  }
  if (!side.children.length) {
    if (!upcoming.rewards?.length && !code) return;
    eyebrow.textContent = en ? 'Version rewards' : '版本福利';
  }
  if (upcoming.rewards?.length) {
    const details = el('details');
    details.open = prevRewardsOpen;
    details.append(el('summary', '', en ? 'Free Robin and event rewards' : '免费知更鸟与版本福利'));
    for (const reward of upcoming.rewards) {
      if (reward.region && reward.region !== region) continue;
      if (reward.from && now < Date.parse(reward.from)) continue;
      if (reward.until && now >= Date.parse(reward.until)) continue;
      const text = el('p', 'planner-muted', en ? reward.textEn : reward.text);
      if (reward.source) text.append(' ', sourceLink(reward.source, region !== 'prod_gf_cn'));
      details.append(text);
    }
    side.append(details);
  }
  const note = el('p', 'planner-muted');
  note.append(el('span', '', en ? `Channel times · server time (${tzLabel(timezone)})` : `卡池时间按所选服务器（${tzLabel(timezone)}）显示。`));
  for (const source of upcoming.sources || (upcoming.source ? [upcoming.source] : [])) note.append(' ', sourceLink(source));
  side.append(note);
  box.replaceChildren(copy, side);
  box.hidden = false;
}

function renderHistory(state) {
  const rows = state.past;
  $('banner-history').replaceChildren(...(rows.length ? rows.map(({phase, span}) => {
    const row = el('div', 'history-row'), head = el('div'), list = el('div', 'history-items');
    head.append(el('h3', '', phaseName(phase)), el('p', '', `${serverLabel(span.begin)} – ${serverLabel(span.end)}`));
    for (const banner of phase.banners) {
      for (const id of banner.featuredS) {
        const entry = el('span', 'history-item'); entry.dataset.kind = banner.kind;
        entry.append(picture(item(id).icon, ''), itemName(id, banner.entry));
        if (banner.special) entry.append(el('span', 'pill warn', '独家重映'));
        else if (banner.rerun) entry.append(el('span', 'pill off', '复刻'));
        list.append(entry);
      }
    }
    row.append(head, list);
    return row;
  }) : [el('p', 'planner-empty', '暂无往期记录')]));
}

let scheduleKey, scheduleTimer;
function renderSeasonSchedule() {
  const season = calendar.seasonSchedule;
  const panel = $('season-schedule');
  const now = Date.now();
  clearTimeout(scheduleTimer);
  const seasonEnd = season && serverInstant(season.end, season.timezone) + 1000;
  if (!Number.isFinite(seasonEnd)) { panel.hidden = true; return; }
  const seasonActive = now < seasonEnd;
  const en = english();
  const selected = calendar.regions.find(r => r.id === region);
  const local = (instant) => new Date(instant + selected.timezone * 3600000).toISOString().slice(0, 16).replace('T', ' ');
  const events = [...season.events];
  if (calendar.trainingEvent?.id === season.trainingEventId) events.push(calendar.trainingEvent);
  const rows = events.map(event => {
    const timezone = event.timezone ?? selected.timezone;
    const start = event.publishedAt ? Date.parse(event.publishedAt) : serverInstant(event.begin, timezone);
    // Date-only posts expire in the venue's time zone, or after the last
    // calendar day worldwide when no zone is given. Neither is a closing hour.
    const end = !event.endDate ? serverInstant(event.end, timezone)
      : Number.isFinite(event.timezone) ? serverInstant(event.endDate + ' 23:59:59', event.timezone)
      : Date.parse(event.endDate + 'T00:00:00Z') + 36 * 3600000 - 1000;
    return {event, start, end};
  }).filter(row => now < row.end + 1000 && (seasonActive || row.event.category === 'giveaway'));
  panel.hidden = !seasonActive && !rows.length;
  if (panel.hidden) return;
  // Switch at the exact boundary, even if the 30-second countdown just refreshed.
  const nextChange = Math.min(seasonActive ? seasonEnd : Infinity, ...rows.map(row => row.start > now ? row.start : row.end + 1000));
  scheduleTimer = setTimeout(renderSeasonSchedule, Math.min(nextChange - now, 2147483647));
  const key = JSON.stringify([en, region, seasonActive, rows.map(row => [row.event.id, row.start > now])]);
  if (scheduleKey === key) return;
  scheduleKey = key;
  const opened = new Set([...panel.querySelectorAll('details[open]')].map(detail => detail.id));
  const localized = (row, field) => row[en ? field + 'En' : field];
  const section = (id, title) => {
    const details = el('details', 'season-group');
    details.id = id;
    details.open = opened.has(id);
    details.append(el('summary', '', title));
    return details;
  };
  const heading = el('div', 'season-heading');
  heading.append(el('h2', '', en ? `Version ${season.version} events` : `${season.version} 活动日历`),
    sourceLink(season.source, region !== 'prod_gf_cn'));
  const game = rows.filter(row => !['giveaway', 'offline', 'cn-community'].includes(row.event.category));
  const offline = rows.filter(row => row.event.category === 'offline' && row.start <= now)
    .sort((a, b) => a.event.startDate.localeCompare(b.event.startDate));
  const live = game.filter(row => !(row.start > now)).sort((a, b) => a.end - b.end);
  const upcoming = game.filter(row => row.start > now).sort((a, b) => a.start - b.start);
  const community = kind => rows.filter(row => row.event.category === kind && row.start <= now).sort((a, b) => a.end - b.end);
  const groups = [];
  for (const [id, members, title] of [
    ['ongoing-events', live, en ? 'Ongoing' : '进行中'],
    ['upcoming-events', upcoming, en ? 'Upcoming' : '即将开始'],
    ['cn-community-events', community('cn-community'), en ? 'Miyoushe events · China' : '国服社区活动'],
    ['community-giveaways', community('giveaway'), en ? 'Global community events' : '海外社区活动'],
    ['offline-events', offline, en ? 'In-person events' : '线下活动'],
  ]) {
    if (!members.length) continue;
    const next = members[0];
    let label = '';
    if (id === 'upcoming-events') label = ` · ${local(next.start).slice(5, 10)} ${localized(next.event, 'title')}`;
    if (id === 'cn-community-events' || id === 'community-giveaways' || id === 'offline-events') label = ` · ${localized(next.event, 'title')}`;
    const details = section(id, `${title} (${members.length})${label}`);
    for (const {event, start, end} of members) {
      const row = el('div', 'season-row');
      row.dataset.event = event.id;
      const name = el('div');
      name.append(el('strong', '', localized(event, 'title')), el('p', '', localized(event, 'text')));
      if (event.sources?.length) {
        const links = el('p');
        for (const source of event.sources) {
          if (links.childNodes.length) links.append(' · ');
          links.append(sourceLink(source));
        }
        name.append(links);
      }
      const begin = event.afterUpdate ? (en ? 'After update' : '版本更新后') : local(start);
      // Miyoushe deadlines stay in Beijing time when switching game servers.
      const time = event.deadlineLabel ? localized(event, 'deadlineLabel')
        : event.category === 'cn-community'
        ? (en ? 'Ends ' + event.end.slice(0, 16) + ' (UTC+8)' : '北京时间 ' + event.end.slice(0, 16) + ' 截止')
        : event.endDate
        ? `${event.startDate} – ${event.endDate}`
        : event.publishedAt
        ? (en ? `Ends ${local(end)}` : `${local(end)} 截止`)
        : `${begin} – ${local(end)}`;
      const zone = event.category === 'offline' ? (en ? 'Guangzhou time · ' : '广州当地日期 · ') : '';
      row.append(name, el('small', '', zone + time));
      details.append(row);
    }
    groups.push(details);
  }
  const assault = section('season-assault', en ? 'Deadly Assault · Phases I–III' : '危局强袭战 · 三期敌人');
  const note = season.assaultNote;
  if (note) {
    const text = el('p', 'planner-muted');
    text.append(el('strong', '', localized(note, 'title')), ' · ', localized(note, 'text'), ' ', sourceLink(note.source));
    assault.append(text);
  }
  season.assault.forEach((stage, index) => {
    const row = el('div', 'season-row');
    const names = el('div');
    names.append(el('strong', '', en ? `Phase ${index + 1}` : `第${['一', '二', '三'][index]}期`),
      el('p', '', (en ? 'Trial · ' : '试炼 · ') + localized(stage, 'trial').join(en ? ', ' : '、')),
      el('p', '', (en ? 'Adversity · ' : '绝境 · ') + localized(stage, 'adversity')));
    if (stage.note) {
      const detail = el('p', 'planner-muted', localized(stage.note, 'text'));
      detail.append(' ', sourceLink(stage.note.source, region !== 'prod_gf_cn'));
      names.append(detail);
    }
    let date = en ? 'Start to be announced' : '开放时间待公布';
    if (stage.begin) date = local(serverInstant(stage.begin, season.timezone));
    else if (stage.observations) {
      const observation = stage.observations[region];
      date = observation ? localized(observation, 'text') : (en ? 'Check in-game for dates' : '开放时间以游戏内为准');
    }
    row.append(names, el('small', '', date));
    assault.append(row);
  });
  if (seasonActive) groups.push(assault);
  const refund = season.outfits;
  if (seasonActive && refund) {
    const details = section('outfit-refund', localized(refund, 'title'));
    const text = el('p', '', localized(refund, 'text'));
    text.append(' ', sourceLink({title:'官方公告', titleEn:'Official notice', url:refund.url, urlEn:refund.urlEn}, region !== 'prod_gf_cn'));
    details.append(text);
    groups.push(details);
  }
  panel.replaceChildren(heading, el('small', 'planner-muted', en ? `${selected.labelEn} server time (${tzLabel(selected.timezone)})` : `${selected.label}时间 (${tzLabel(selected.timezone)})`), ...groups);
}

function render() {
  renderSeasonSchedule();
  renderProgram();
  renderCommunityCode();
  const state = currentState(calendar, region);
  renderNext(state);
  renderCurrent(state);
  renderHistory(state);
}

async function main() {
  try {
    const [data, tuning] = await Promise.all([loadJSON('banner-calendar.json?v=20261229-evening-1'), loadJSON('tuning-catalog.json?v=00c8569ca09b51e1')]);
    calendar = data; catalog = tuning.items;
    region = preferredRegion(calendar.regions);
    const select = $('banner-region');
    select.replaceChildren(...calendar.regions.map(r => { const option = el('option', '', r.label); option.value = r.id; return option; }));
    select.value = region;
    const training = $('training-event');
    const updateEvents = (calendar.rewardReminders || []).map(event => {
      const notice = el('aside', 'panel planner-intro');
      notice.dataset.rewardReminder = event.id;
      notice.setAttribute('data-i18n-skip', '');
      training.before(notice);
      return mountServerEvent(notice, calendar, () => region, event);
    });
    if (calendar.trainingEvent?.id !== calendar.seasonSchedule?.trainingEventId || !calendar.seasonSchedule) {
      updateEvents.push(mountServerEvent(training, calendar, () => region, calendar.trainingEvent));
    }
    // Keep the selector, reminders and schedule on the same server, even after a tab resumes.
    let localOnly = false;
    function showRegion(next) {
      select.value = next;
      if (region === next) return;
      region = next;
      updateEvents.forEach(update => update());
      render();
    }
    function syncRegion() {
      if (!localOnly) showRegion(preferredRegion(calendar.regions));
    }
    select.addEventListener('change', () => {
      const next = select.value;
      try {
        localStorage.setItem(REGION_STORAGE, next);
        localOnly = false;
      } catch { localOnly = true; }
      showRegion(next);
    });
    window.addEventListener('storage', event => {
      if (event.key !== REGION_STORAGE && event.key !== null) return;
      if (event.storageArea !== localStorage) return;
      localOnly = false;
      syncRegion();
    });
    window.addEventListener('pageshow', syncRegion);
    render();
    function revealSection() {
      if (location.hash === '#banner-program' && !$('banner-program').hidden) {
        $('banner-program').scrollIntoView({block:'start'});
      }
      if (location.hash === '#community-code') $('community-code')?.scrollIntoView({block:'start'});
      if (location.hash === '#target-expectation') $('target-expectation').scrollIntoView({block:'start'});
      if (location.hash === '#banner-current') $('banner-current').scrollIntoView({block:'start'});
      if (['#ongoing-events', '#cn-community-events', '#community-giveaways', '#offline-events'].includes(location.hash)) {
        const section = $(location.hash.slice(1));
        if (section) {
          section.open = true;
          section.scrollIntoView({block:'start'});
        }
      }
      if (location.hash === '#upcoming-events') {
        const upcoming = $('upcoming-events');
        if (!upcoming) return;
        upcoming.open = true;
        const target = $('ongoing-events')?.open ? upcoming : $('season-schedule');
        target.scrollIntoView({block:'start'});
      }
    }
    revealSection();
    window.addEventListener('hashchange', revealSection);
    setInterval(() => { if (!document.hidden) render(); }, 30000);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      const previous = region;
      syncRegion();
      if (region === previous) render();
    });
  } catch (error) {
    $('banner-status').textContent = '资料读取失败，请刷新重试。';
    console.error(error);
  }
}
mountExpectation();
window.addEventListener('dukelanguagechange', () => { if (calendar) render(); });
main();
