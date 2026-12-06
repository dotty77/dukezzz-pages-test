// Render only the public fields of the reading. Birth inputs and chart data never enter the image.
const W = 1080, inset = 104, span = W - inset * 2;
const ink = '#342d25', vermilion = '#9d3d2d', umber = '#786143';
const serif = '"Songti SC","STSong","SimSun","Noto Serif CJK SC",serif';
const ui = '"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
const images = {乾:'Heaven', 坤:'Earth', 离:'Fire', 坎:'Water', 巽:'Wind', 艮:'Mountain', 兑:'Lake', 震:'Thunder'};

function linesOf(ctx, value, font, width) {
  ctx.font = font;
  const rows = [];
  // Group Latin words and attach closing punctuation to the preceding character.
  const tokens = String(value).trim().match(/[A-Za-z0-9]+(?:['’‐-][A-Za-z0-9]+)*|\s+|./gu) || [];
  let line = '';
  const commit = () => { if (line.trim()) rows.push(line.trim()); line = ''; };
  for (const token of tokens) {
    if (!token.trim()) { if (line) line += ' '; continue; }
    if (ctx.measureText(line + token).width > width) {
      if (line && /^[，。、！？：；）》」’”）,.!?;:]/u.test(token)) {
        const glyphs = Array.from(line.trimEnd()), last = glyphs.pop();
        line = glyphs.join(''); commit(); line = last || '';
      } else commit();
    }
    if (ctx.measureText(line + token).width > width) {
      for (const glyph of token) {
        if (ctx.measureText(line + glyph).width > width) commit();
        line += glyph;
      }
    } else line += token;
  }
  commit();
  return rows;
}

function paper(ctx, height) {
  const wash = ctx.createLinearGradient(0, 0, W * .35, height);
  wash.addColorStop(0, '#f6ebd3');
  wash.addColorStop(.45, '#fffaf0');
  wash.addColorStop(1, '#f6ecd9');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(48, 48, W - 96, height - 96); ctx.clip();
  // Several overlapping ridge profiles form a pale ink wash below the title.
  for (let i = 0; i < 4; i++) {
    const ridge = x => 376 + 18 * i - 40 * Math.cos(x / 205 + i * .8)
      - 16 * Math.sin(x / 82 + i * 3) - 7 * Math.cos(x / 29 + i)
      - 4 * Math.sin(x / 11 - i) - 2 * Math.sin(x / 4 + i);
    const fog = ctx.createLinearGradient(0, 321 + 21 * i, 0, 478 + 12 * i);
    fog.addColorStop(0, 'rgba(116,100,65,.135)');
    fog.addColorStop(1, 'rgba(116,100,65,0)');
    ctx.fillStyle = fog;
    ctx.beginPath(); ctx.moveTo(0, 541);
    for (let x = 0; x <= W; x += 2) ctx.lineTo(x, ridge(x));
    ctx.lineTo(W, 541); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#b29662';
  ctx.lineWidth = 2; ctx.strokeRect(34, 34, W - 68, height - 68);
  ctx.lineWidth = 1; ctx.strokeRect(47.5, 47.5, W - 95, height - 95);
  for (const x of [48, W - 48]) for (const y of [48, height - 48]) {
    ctx.save(); ctx.translate(x, y); ctx.scale(x < W / 2 ? 1 : -1, y < height / 2 ? 1 : -1);
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 39); ctx.lineTo(15, 39);
    ctx.lineTo(15, 15); ctx.lineTo(39, 15); ctx.lineTo(39, 0); ctx.stroke(); ctx.restore();
  }
}

function hexagram(ctx, lines) {
  const x = 843, y = 295;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#ead3ac';
  ctx.beginPath(); ctx.arc(0, 0, 106, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#be975d'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, 118, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = ink;
  // The first array entry is the bottom line, including for asymmetric hexagrams.
  lines.forEach((yang, i) => {
    const top = 52 - i * 24;
    if (yang) ctx.fillRect(-66, top, 132, 15);
    else { ctx.fillRect(-66, top, 55, 15); ctx.fillRect(11, top, 55, 15); }
  });
  ctx.restore();
}

async function avatar(icon) {
  if (!icon) return null;
  const url = new URL(icon, document.baseURI);
  if (url.origin !== location.origin || !url.pathname.includes('/assets/')) return null;
  const image = new Image();
  image.src = url.href;
  // A missing portrait should not prevent a text-only wish from being saved.
  let timer;
  try {
    return await Promise.race([
      image.decode().then(() => image),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), 3000); })
    ]);
  } catch { return null; }
  finally { clearTimeout(timer); }
}

function draw(ctx, { sign, lines, day, target, reading, spot, english }, portrait) {
  const t = (zh, en) => english ? en : zh;
  const blocks = [];
  function text(value, x, y, font, color, align = 'left') {
    blocks.push(() => {
      ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
      ctx.font = font; ctx.fillText(value, x, y);
    });
  }
  function paragraph(value, y, font, leading, color, x = inset, width = span, align = 'left') {
    for (const line of linesOf(ctx, value, font, width)) {
      text(line, x, y + leading / 2, font, color, align); y += leading;
    }
    return y;
  }
  function rule(y) {
    blocks.push(() => { ctx.fillStyle = '#c6ab7f'; ctx.fillRect(inset, y, span, 1.4); });
  }
  const label = '600 25px ' + ui;
  text('DUKE', inset, 107, 'bold 32px Georgia,serif', ink);
  text(t('绳匠灵签', 'Proxy Oracle'), 231, 107, '26px ' + ui, umber);
  text(day.replaceAll('-', ' . '), W - inset, 107, '26px Georgia,serif', umber, 'right');
  rule(147);
  const title = t(sign.title, sign.nameEn);
  let size = english ? 67 : 84;
  const font = () => 'bold ' + size + 'px ' + t(serif, 'Georgia,serif');
  ctx.font = font();
  while (ctx.measureText(title).width > 580 && size > 32) { size--; ctx.font = font(); }
  text(t('第 ' + sign.id + ' 卦', 'HEXAGRAM  ' + String(sign.id).padStart(2, '0')), inset, 210, label, vermilion);
  text(title, inset, 291, font(), ink);
  text(t('上' + sign.upper + '  ·  下' + sign.lower, images[sign.upper] + ' over ' + images[sign.lower]), inset, 367, '30px ' + t(serif, 'Georgia,serif'), umber);
  const quote = '39px ' + serif;
  let y = 484;
  text(t('《周易》卦辞', 'I Ching · Original judgment'), W / 2, y, label, vermilion, 'center');
  y = paragraph(sign.text, y + 34, quote, 63, ink, W / 2, span - 36, 'center');
  y += 47; rule(y);
  y += 56; text(t('白话解卦', 'Reading'), inset, y, label, vermilion);
  y = paragraph(t(reading.summary, reading.summaryEn), y + 30, '35px ' + ui, 56, ink);
  const adviceTop = y + 28;
  y = paragraph(t(reading.advice, reading.adviceEn), adviceTop, '33px ' + ui, 51, vermilion, inset + 30, span - 30);
  const accentHeight = y - adviceTop - 12;
  blocks.push(() => { ctx.fillStyle = vermilion; ctx.fillRect(inset, adviceTop + 6, 5, accentHeight); });
  if (spot || target) {
    y += 49; rule(y); y += 48;
    if (target) {
      const left = portrait ? inset + 124 : inset;
      if (portrait) {
        const cy = y + 32;
        blocks.push(() => {
          const side = Math.min(portrait.naturalWidth, portrait.naturalHeight);
          ctx.save(); ctx.beginPath(); ctx.arc(inset + 47, cy, 47, 0, Math.PI * 2);
          ctx.fillStyle = '#e8d8bb'; ctx.fill(); ctx.clip();
          ctx.drawImage(portrait, (portrait.naturalWidth - side) / 2, (portrait.naturalHeight - side) / 2, side, side, inset, cy - 47, 94, 94);
          ctx.restore(); ctx.strokeStyle = '#bc995b'; ctx.lineWidth = 2; ctx.stroke();
        });
      }
      text(t('心愿代理人', 'Wished-for Agent'), left, y, label, vermilion);
      y = paragraph(t(target.name, target.nameEn || target.name), y + 24, 'bold 37px ' + ui, 52, ink, left, W - inset - left);
      if (spot) y += 50;
    }
    if (spot) {
      text(t('寻吉地点', 'Place to visit'), inset, y, label, vermilion);
      const place = spot.name.startsWith(spot.city) ? spot.name : spot.city + ' · ' + spot.name;
      y = paragraph(place, y + 24, 'bold 35px ' + ui, 52, ink);
      y = paragraph(spot.orientation, y + 6, '30px ' + ui, 47, ink);
    }
  }
  const foot = Math.max(1000, y + 76);
  rule(foot);
  const bottom = paragraph(t('民俗娱乐，调频概率不受卦象或地点影响。', 'For fun only. Hexagrams and locations do not affect Signal Search rates.'),
    foot + 38, '24px ' + ui, 36, umber, inset, span - 107);
  const height = Math.ceil(Math.max(foot + 164, bottom + 86));
  ctx.canvas.height = height;
  paper(ctx, height);
  hexagram(ctx, lines);
  blocks.forEach(block => block());
  // Squared vermilion name seal.
  ctx.save(); ctx.translate(W - inset - 34, foot + 64); ctx.rotate(-.056);
  ctx.fillStyle = vermilion; ctx.fillRect(-34, -34, 68, 68);
  ctx.strokeStyle = '#f8eacf'; ctx.lineWidth = 1.5; ctx.strokeRect(-29, -29, 58, 58);
  ctx.fillStyle = '#fff3de'; ctx.font = 'bold 23px ' + serif;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  for (const [i, c] of Array.from('绳匠灵签').entries()) ctx.fillText(c, 12 - 24 * Math.floor(i / 2), (i % 2) * 24 - 11);
  ctx.restore();
}

export async function saveReadingCard({ sign, lines, day, target, reading, spot, english }) {
  if (!Array.isArray(lines) || lines.length !== 6 || !lines.every(n => n === 0 || n === 1)) throw Error('Invalid hexagram');
  const canvas = document.createElement('canvas');
  canvas.width = W;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas unavailable');
  const portrait = await avatar(target?.icon);
  const paint = () => draw(ctx, { sign, lines, day, target, reading, spot, english }, portrait);
  if (window.DUKE_I18N?.canvasLiteral) window.DUKE_I18N.canvasLiteral(ctx, paint);
  else paint();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw Error('Could not encode PNG');
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  try {
    link.href = url;
    link.download = english ? 'DUKE-Oracle-' + day + '-' + sign.id + '.png' : '绳匠灵签-' + day + '-' + sign.title + '.png';
    document.body.append(link); link.click();
  } finally {
    link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
