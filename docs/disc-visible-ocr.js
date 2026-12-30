import {createLocalOcr} from './local-image-ocr.js?v=20261230-os-1';

function recognitionCanvas(source) {
  const {width, height} = source;
  const scale = Math.min(3, Math.max(1, 1450 / width), Math.sqrt(5_500_000 / (width * height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function hasDecimalInk(region, box) {
  const {width, height} = region;
  const rgba = region.getContext('2d', {willReadFrequently:true}).getImageData(0,0,width,height).data;
  const background = rgba[0];
  const threshold = background < 128 ? Math.min(220, background + 55) : Math.max(40, background - 55);
  const ink = new Uint8Array(width * height);
  for (let i = 0; i < ink.length; i++) {
    const level = (rgba[i*4] + rgba[i*4+1] + rgba[i*4+2]) / 3;
    ink[i] = background < 128 ? level > threshold : level < threshold;
  }
  const expectedX = (box.x0 + box.x1) / 2;
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue;
    const stack = [i]; ink[i] = 0;
    let minX = width, maxX = 0, minY = height, maxY = 0, count = 0;
    while (stack.length) {
      const p = stack.pop(), x = p % width, y = Math.floor(p / width);
      minX = Math.min(x,minX); maxX = Math.max(x,maxX);
      minY = Math.min(y,minY); maxY = Math.max(y,maxY); count++;
      for (const n of [x ? p-1 : -1, x+1 < width ? p+1 : -1, p-width, p+width]) {
        if (n >= 0 && n < ink.length && ink[n]) { ink[n]=0; stack.push(n); }
      }
    }
    const w=maxX-minX+1, h=maxY-minY+1;
    if (count >= 3 && w <= height*.27 && h <= height*.27 && w/h >= .4 && w/h <= 2.2 &&
        minY > height*.53 && Math.abs((minX+maxX)/2-expectedX) <= Math.max(3,width*.055)) return true;
  }
  return false;
}

async function recheckPercent(engine, image, word) {
  const raw = word.text.trim();
  if (!/^[+\-]?\d{1,3}(?:\.\d{1,2})?[%％]$/.test(raw)) return;
  const {x0, y0, x1, y1} = word.bbox;
  const margin = Math.max(2, Math.round((y1 - y0) * .18));
  const left = Math.max(0, x0 - margin), top = Math.max(0, y0 - margin);
  const right = Math.min(image.width, x1 + margin), bottom = Math.min(image.height, y1 + margin);
  const region = document.createElement('canvas');
  const scale = Math.min(3, Math.max(1, 64 / (bottom - top)));
  region.width = Math.ceil((right - left) * scale); region.height = Math.ceil((bottom - top) * scale);
  region.getContext('2d').drawImage(image,left,top,right-left,bottom-top,0,0,region.width,region.height);
  const check = await engine.recognize(region, 7, true, {tessedit_char_whitelist: '0123456789+-.%'});
  const second = check.text.trim();
  if (!second || second === raw) return;
  const symbols = (check.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words.flatMap(w => w.symbols))));
  const dot = symbols.find(symbol => symbol.text === '.');
  if (dot && second.replace('.', '') === raw && hasDecimalInk(region,dot.bbox)) {
    word.text = second;
    word.confidence = check.confidence;
    word.symbols = symbols.map(s => ({...s,bbox:{
      x0:left+s.bbox.x0/scale,y0:top+s.bbox.y0/scale,x1:left+s.bbox.x1/scale,y1:top+s.bbox.y1/scale
    }}));
    return;
  }
  word.alternatives = [raw, second];
  word.confidence = Math.min(word.confidence, 50);
}

// Bboxes always refer to the caller's original screenshot, including on HiDPI
// devices. Line and symbol coordinates preserve the structure of a disc card.
async function recognizeDiscText(engine, source, lang, signal) {
  signal?.throwIfAborted();
  const width = source?.width, height = source?.height;
  if (!width || !height || width * height > 16_000_000) {
    throw new Error(lang.startsWith('zh') ? '请提供清晰的装备详情截图。' : 'Use a clear equipment details screenshot.');
  }
  const image = recognitionCanvas(source);
  const zoomX = image.width / width, zoomY = image.height / height;
  function entry(item, line) {
    const {x0, y0, x1, y1} = item.bbox;
    return {
      text: item.text.trim(),
      x0: Math.max(0, Math.floor(x0 / zoomX)),
      y0: Math.max(0, Math.floor(y0 / zoomY)),
      x1: Math.min(width, Math.ceil(x1 / zoomX)),
      y1: Math.min(height, Math.ceil(y1 / zoomY)),
      confidence: item.confidence || 0,
      line
    };
  }
  try {
    const result = await engine.recognize(image, 11, true);
    const words = [], lines = [];
    for (const block of result.blocks || []) {
      for (const paragraph of block.paragraphs || []) {
        for (const line of paragraph.lines || []) {
          const index = lines.length;
          const lineEntry = entry(line, index);
          lines.push(lineEntry);
          for (const word of line.words || []) {
            if (!word.text.trim()) continue;
            const original = word.text;
            await recheckPercent(engine, image, word);
            if (word.text !== original) lineEntry.text = lineEntry.text.replace(original, word.text);
            const item = {...entry(word, index), symbols: (word.symbols || []).map(symbol => entry(symbol, index))};
            if (word.alternatives) {
              item.alternatives = word.alternatives;
              item.uncertain = true;
              lineEntry.uncertain = true;
              lineEntry.confidence = Math.min(lineEntry.confidence, item.confidence);
            }
            words.push(item);
          }
        }
      }
    }
    return {width, height, words, lines};
  } finally {
    image.width = image.height = 1;
  }
}

export async function createDiscReader({lang = 'zh', signal} = {}) {
  const languages = lang.toLowerCase().startsWith('zh') ? 'eng+chi_sim' : 'eng';
  const engine = await createLocalOcr({langs: languages, signal});
  return {
    read(source) { return engine.enqueue(() => recognizeDiscText(engine, source, lang, engine.signal)); },
    readLine(source, {mode = 7, whitelist = ''} = {}) {
      return engine.enqueue(async () => {
        if (!source?.width || !source.height || source.width * source.height > 1_000_000) return {text:'',confidence:0};
        const zoom = Math.min(4, Math.max(1, 65 / source.height), 1600 / source.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(source.width * zoom) + 24;
        canvas.height = Math.ceil(source.height * zoom) + 24;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(source,12,12,canvas.width-24,canvas.height-24);
        const params = whitelist ? {tessedit_char_whitelist:whitelist} : {};
        const result = await engine.recognize(canvas, mode, false, params);
        canvas.width=canvas.height=1;
        return {text:result.text.trim(),confidence:result.confidence||0};
      });
    },
    close() { engine.close(); }
  };
}

export async function readDiscText(source, options) {
  const reader = await createDiscReader(options);
  try { return await reader.read(source); }
  finally { reader.close(); }
}
