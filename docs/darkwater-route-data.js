// Darkwater routes contain public point IDs only. The private atlas store is never opened.
export const ROUTE_LIMITS = Object.freeze({name:32, note:180, points:80, saved:100});
export const ROUTE_KEY = 'duke.darkwater.routes.v1';

const allowedTags = new Set(['speed','loot','key','safe']);
const fields = ['name','note','tags','points'];
const savedFields = [...fields,'id','revision'];
const fail = code => {throw Object.assign(new Error('Darkwater route / '+code), {code});};
const token = () => [...crypto.getRandomValues(new Uint8Array(12))]
  .map(n => n.toString(16).padStart(2,'0')).join('');

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

// CRC-32 detects accidental edits and truncation. Only the local point catalog resolves IDs.
function checksum(ascii) {
  let crc = -1;
  for (let i=0; i<ascii.length; i++) {
    crc ^= ascii.charCodeAt(i);
    for (let bit=0; bit<8; bit++) crc = (crc>>>1) ^ ((crc&1) ? 0xedb88320 : 0);
  }
  return (~crc>>>0).toString(16).padStart(8,'0');
}

// Stable 24-bit point codes: 3 bits for kind, 11 for group offset, 10 for member.
// Never use the row index. Added, reordered and retired points must not redirect old routes.
const kinds = ['', 'upper', 'boss', 'spawn', 'shard', 'mimic'];
function pointCode(id) {
  const match = /^(?:(boss|spawn|shard|mimic):)?17320(\d{4})(?::(\d{3}))?(:upper)?$/.exec(id);
  if (!match || (match[1] && match[4])) return null;
  const kind = kinds.indexOf(match[1] || (match[4] ? 'upper' : ''));
  const group = Number(match[2]);
  if (group>=2048 || (kind<3)!==Boolean(match[3])) return null;
  const value = (kind<<21) | (group<<10) | Number(match[3] || 0);
  return base64url(Uint8Array.of(value>>>16, value>>>8, value));
}

function readCode(input) {
  if (typeof input!=='string' || input.length>4096) fail('invalid');
  let text = input.trim();
  if (/^https?:\/\//i.test(text)) {
    if (/\s/.test(text)) fail('invalid');
    let url;
    try { url = new URL(text); } catch { fail('invalid'); }
    if (!url.hash.startsWith('#route=')) fail('invalid');
    text = url.hash.slice(7);
  }
  if (text.length>1536 || !/^DW1\.[\w-]+\.[\w-]+\.[a-f0-9]{8}$/.test(text)) fail('invalid');
  const [,meta,path,crc] = text.split('.');
  if (path.length%4 || path.length>ROUTE_LIMITS.points*4 || checksum(text.slice(0,-9))!==crc) fail('invalid');
  let details;
  try {
    const bytes = Uint8Array.from(atob(meta.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0));
    details = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  } catch { fail('invalid'); }
  if (!Array.isArray(details) || details.length!==3) fail('invalid');
  return {details,path};
}

export function createRouteData(pointById, storage) {
  const retired = new Set(['173200137:201', '173200138:201']);
  function available(route) {
    return {...route,points:route.points.filter(id=>!retired.has(id))};
  }
  function validate(route,draft=false,legacy=false) {
    if (!route || typeof route!=='object' || Array.isArray(route) ||
        Object.keys(route).some(key=>!savedFields.includes(key)) ||
        !fields.every(key=>Object.hasOwn(route,key))) fail('invalid');
    const {name,note,tags,points} = route;
    if (typeof name!=='string' || (!draft && !name.trim()) || name.length>ROUTE_LIMITS.name ||
        /[\x00-\x1f\x7f-\x9f\uD800-\uDFFF]/u.test(name)) fail('name');
    if (typeof note!=='string' || note.length>ROUTE_LIMITS.note ||
        /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\uD800-\uDFFF]/u.test(note)) fail('note');
    if (!Array.isArray(tags) || tags.length>allowedTags.size || new Set(tags).size!==tags.length ||
        !Array.from(tags).every(t=>allowedTags.has(t))) fail('tags');
    if (!Array.isArray(points) || (!draft && !points.length) || points.length>ROUTE_LIMITS.points) fail('points');
    for (const id of points) {
      if (typeof id!=='string' || (!pointById.has(id) && !(legacy && retired.has(id))) || !pointCode(id)) fail('unknown');
    }
    return {name,note,tags:[...tags],points:[...points]};
  }

  function encode(route) {
    const {name,note,tags,points} = validate(route);
    const meta = base64url(new TextEncoder().encode(JSON.stringify([name,note,tags])));
    const body = 'DW1.'+meta+'.'+points.map(pointCode).join('');
    return body+'.'+checksum(body);
  }

  function decode(input) {
    const {details:[name,note,tags],path} = readCode(input);
    const ids = new Map();
    for (const id of pointById.keys()) {
      const key = pointCode(id);
      if (key) ids.set(key,id);
    }
    for (const id of retired) ids.set(pointCode(id),id);
    const points = path.match(/.{4}/g).map(key=>ids.get(key));
    return validate(available({name,note,tags,points}));
  }

  function record(row) {
    const clean=validate(row,false,true);
    const {id,revision}=row;
    if (![id,revision].every(v=>typeof v==='string' && /^[a-f0-9]{24}$/.test(v))) fail('corrupt');
    return {...clean,id,revision};
  }

  function list() {
    let raw;
    try { raw = (storage ?? localStorage).getItem(ROUTE_KEY); } catch { fail('storage'); }
    if (raw===null) return [];
    try {
      if (raw.length>512*1024) fail('corrupt');
      const rows = JSON.parse(raw);
      if (!Array.isArray(rows) || rows.length>ROUTE_LIMITS.saved) fail('corrupt');
      const used = new Set();
      return rows.map(row=>{
        const clean=record(row);
        if (used.has(clean.id)) fail('corrupt');
        used.add(clean.id);
        return clean;
      });
    } catch { fail('corrupt'); }
  }

  function write(rows) {
    try { (storage ?? localStorage).setItem(ROUTE_KEY,JSON.stringify(rows)); }
    catch { fail('storage'); }
  }

  // Re-read on each edit. Reject stale editors and preserve unrelated saves from other tabs.
  function withoutOriginal(original) {
    const rows = list();
    const index = rows.findIndex(r=>r.id===original?.id && r.revision===original?.revision);
    if (index===-1) fail('conflict');
    rows.splice(index,1);
    return rows;
  }
  function save(route,original=null) {
    const clean = validate(route);
    const others = original===null ? list() : withoutOriginal(original);
    if (others.length>=ROUTE_LIMITS.saved) fail('full');
    const saved = {...clean,id:original?.id ?? token(),revision:token()};
    write([saved,...others]);
    return saved;
  }
  function remove(original) {
    write(withoutOriginal(original));
  }
  return {encode,decode,list:()=>list().map(available),save,remove,
    record:row=>available(record(row)),readDraft:route=>available(validate(route,true,true))};
}
