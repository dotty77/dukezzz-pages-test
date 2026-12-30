// Banner calendar time logic. Server times are 'YYYY-MM-DD HH:MM:SS' in each region's own UTC offset.
export function serverInstant(text, timezone) {
  const match = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(text || '');
  if (!match) return NaN;
  const [, y, mo, d, h, mi, s] = match.map(Number);
  return Date.UTC(y, mo - 1, d, h - timezone, mi, s);
}

export function phaseSpan(phase, region) {
  const span = phase.regions[region];
  if (!span) return null;
  // begin/end stay as server-time text for display; startAt/endAt are epoch milliseconds.
  return {...span, startAt: serverInstant(span.begin, span.timezone), endAt: serverInstant(span.end, span.timezone) + 999};
}

// Phases sorted newest first, each with its span for the chosen region; phases without that region are skipped.
export function timeline(calendar, region) {
  return calendar.phases.map(phase => ({phase, span: phaseSpan(phase, region)}))
    .filter(entry => entry.span && Number.isFinite(entry.span.startAt))
    .sort((a, b) => b.span.startAt - a.span.startAt);
}

// Cover dated, confirmed S-ranks before the regional detail feed is available.
// A published entry takes precedence per item, so a partial feed cannot erase its peers.
export function scheduledChannels(calendar, region) {
  const feed = timeline(calendar, region);
  const plans = [calendar.upcoming, calendar.specialProgram].filter(p => p?.confirmed);
  const timezone = calendar.regions.find(r => r.id === region)?.timezone;
  if (!Number.isFinite(timezone)) return feed;
  const extra = [];
  for (const plan of plans) {
    const listed = new Set(feed.filter(({phase}) => phase.version === plan.version)
      .flatMap(({phase}) => phase.banners.flatMap(b => b.featuredS.map(String))));
    const full = (value, seconds) => value?.length === 16 ? value + seconds : value;
    for (const slot of plan.phases || []) {
      if (!slot.start || !slot.end) continue;
      const begin = full(slot.start, ':00'), end = full(slot.end, ':59');
      const startAt = serverInstant(begin, timezone), endAt = serverInstant(end, timezone) + 999;
      if (!(startAt <= endAt)) continue;
      const banners = [];
      for (const [kind, entries] of [['agent', slot.agents], ['engine', slot.engines]]) {
        for (const entry of entries || []) {
          if (listed.has(String(entry.id))) continue;
          banners.push({kind, featuredS: [entry.id], title: entry.title, titleEn: entry.titleEn,
            rerun: entry.rerun ?? slot.rerun, entry});
        }
      }
      if (banners.length) extra.push({
        phase: {version: plan.version, half: slot.label, halfEn: slot.labelEn, announced: true, banners},
        span: {begin, end, timezone, startAt, endAt}
      });
    }
  }
  return [...feed, ...extra].sort((a, b) => b.span.startAt - a.span.startAt);
}

export function currentState(calendar, region, now = Date.now()) {
  const list = scheduledChannels(calendar, region);
  const active = list.filter(({span}) => span.startAt <= now && now <= span.endAt);
  const current = active[0] || null;
  const upcoming = list.filter(entry => entry.span.startAt > now).at(-1) || null;
  const past = list.filter(entry => entry.span.endAt < now);
  const nextChange = Math.min(upcoming?.span.startAt ?? Infinity, ...active.map(({span}) => span.endAt + 1));
  return {active, current, upcoming, past, nextChange, ended: !current && !upcoming ? past[0] || null : null};
}

export function remaining(ms) {
  const total = Math.max(0, Math.floor(ms / 60000));
  return {days: Math.floor(total / 1440), hours: Math.floor(total % 1440 / 60), minutes: total % 60};
}

// 'MM-DD HH:MM' straight from the server-time string, so no browser time zone is applied.
export const serverLabel = text => /^\d{4}-(\d\d)-(\d\d) (\d\d:\d\d)/.exec(text || '')?.slice(1).join(' ').replace(/^(\d\d) (\d\d)/, '$1-$2') || '';

export const REGION_STORAGE = 'duke-banner-region-v1';
export function preferredRegion(regions) {
  try {
    const saved = localStorage.getItem(REGION_STORAGE);
    if (regions.some(r => r.id === saved)) return saved;
  } catch { /* Private browsing can disable storage. */ }
  return -new Date().getTimezoneOffset() / 60 <= -3 ? 'prod_gf_us' : 'prod_gf_cn';
}

// The two planners share a server preference. Schedule from server instants so
// a tab left open across reset shows the same event state as a fresh visit.
export function mountServerEvent(box, calendar, regionId, event) {
  if (!event) return () => {};
  let timer;
  function render() {
    clearTimeout(timer);
    const region = calendar.regions.find(r => r.id === regionId());
    const timezone = event.timezone ?? region?.timezone;
    const end = serverInstant(event.end, timezone) + 1000;
    const now = Date.now();
    const entries = event.entries || [event];
    const starts = entries.map(entry => entry.confirmedOpenAt
      ? Date.parse(entry.confirmedOpenAt)
      : serverInstant(entry.noticeDate ? entry.noticeDate + ' 00:00:00' : entry.begin, timezone));
    const active = entries.filter((_, index) => now >= starts[index]);
    box.hidden = !(active.length && now < end);
    if (now < end) {
      const nextChange = Math.min(end, ...starts.filter(start => start > now));
      timer = setTimeout(render, Math.min(nextChange - now, 2147483647));
    }
    if (box.hidden) return;
    const en = window.DUKE_I18N?.language === 'en';
    const title = document.createElement('h2');
    const details = document.createElement('p');
    const group = document.createElement('div');
    title.textContent = en ? event.titleEn : event.title;
    const localEnd = new Date(end - 1000 + region.timezone * 3600000).toISOString();
    const deadline = serverLabel(localEnd.replace('T', ' '));
    function sourceLink(entry, label) {
      const link = document.createElement('a');
      link.href = en ? entry.urlEn : entry.url;
      link.textContent = label;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return link;
    }
    active.forEach((entry, index) => {
      if (index) details.append(' / ');
      const label = en ? entry.textEn : entry.text;
      details.append(event.entries && entry.url ? sourceLink(entry, label) : label);
    });
    if (event.entries) details.append(' · ');
    else if (en) details.append(' ');
    details.append(en
      ? `Ends ${deadline} (${region.labelEn} server time).`
      : `${region.label} ${deadline} 截止。`);
    group.append(title, details);
    box.replaceChildren(group);
    if (event.url) {
      const label = en ? event.linkLabelEn || 'Event details' : event.linkLabel || '活动公告';
      box.append(sourceLink(event, `${label} ↗`));
    }
  }
  window.addEventListener('dukelanguagechange', render);
  window.addEventListener('storage', e => { if (e.key === REGION_STORAGE || e.key === null) render(); });
  window.addEventListener('pageshow', render);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  render();
  return render;
}

export function mountTrainingEvent(box, calendar, regionId) {
  return mountServerEvent(box, calendar, regionId, calendar.trainingEvent);
}
