const side = 40;
const references = new WeakMap();

function canvasPixels(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const context = canvas.getContext('2d', {willReadFrequently:true});
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, side, side);
  const raw = context.getImageData(0, 0, side, side).data;
  // Suppress single-pixel aliasing after a phone screenshot has been resized.
  const smooth = raw.slice();
  const stride = side*4;
  const weightedRow = i => raw[i-4] + 2*raw[i] + raw[i+4];
  for (let y=1; y<side-1; y++) for (let x=1; x<side-1; x++) {
    const index = (y*side+x)*4;
    for (let channel=0; channel<3; channel++) {
      const i = index+channel;
      smooth[i] = (weightedRow(i-stride) + 2*weightedRow(i) + weightedRow(i+stride))/16;
    }
  }
  return smooth;
}

function samples(pixels) {
  const points = [];
  // The outer ring can be masked or overlaid by the official circular frame.
  for (let y = 3; y < side; y += 3) for (let x = 3; x < side; x += 3) {
    if (Math.hypot(x+.5-side/2, y+.5-side/2) > side*.43) continue;
    const i = (y*side+x)*4;
    if (pixels[i+3] > 246) points.push({x:x+.5-side/2,y:y+.5-side/2,r:pixels[i],g:pixels[i+1],b:pixels[i+2]});
  }
  return points;
}

async function loadReferences(discs) {
  const entries = Object.entries(discs);
  if (!entries.length || entries.length > 150) return [];
  return Promise.all(entries.map(async ([id, disc]) => {
    // Only the local game thumbnails already used by the planner are eligible.
    if (!/^\d+$/.test(id) || disc.icon !== 'assets/agent-equipment/disc-'+id+'.webp') return null;
    const image = new Image();
    image.src = new URL(disc.icon, import.meta.url).href;
    await image.decode();
    const points = samples(canvasPixels(image));
    return points.length > 50 ? {id,points} : null;
  }));
}

function errorAt(pixels, points, scale, offsetX, offsetY) {
  let error = 0, badlyMatched = 0;
  for (const p of points) {
    const x = Math.floor(side/2 + offsetX + scale*p.x);
    const y = Math.floor(side/2 + offsetY + scale*p.y);
    if (x < 0 || x >= side || y < 0 || y >= side) return Infinity;
    const i = 4*(y*side+x);
    if (pixels[i+3] < 220) return Infinity;
    const delta = (Math.abs(pixels[i]-p.r) + Math.abs(pixels[i+1]-p.g) + Math.abs(pixels[i+2]-p.b))/3;
    if (delta > 60) badlyMatched++;
    error += Math.min(delta, 100);
  }
  if (badlyMatched > points.length*.22) return Infinity;
  return error / points.length;
}

function bestError(pixels, points) {
  let best = {error:Infinity,scale:1,x:0,y:0};
  for (const scale of [.65,.73,.81,.89,.97,1.05,1.13]) {
    for (let x = -4; x <= 4; x += 2) for (let y = -4; y <= 4; y += 2) {
      const error = errorAt(pixels, points, scale, x, y);
      if (error < best.error) best = {error,scale,x,y};
    }
  }
  if (best.error > 42) return Infinity;
  const prior = best;
  for (const scale of [prior.scale-.04,prior.scale,prior.scale+.04]) {
    for (let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++){
      const error = errorAt(pixels, points, scale, prior.x+dx, prior.y+dy);
      if (error < best.error) best = {error,scale,x:prior.x+dx,y:prior.y+dy};
    }
  }
  if (best.error > 30) return Infinity;
  // Color alone cannot distinguish a disc from a similarly colored flat badge.
  // Compare the spatial pattern in the luminance of the matched pixels as well.
  let observed=0, reference=0, observedSq=0, referenceSq=0, product=0;
  for (const p of points) {
    const x = Math.floor(side/2+best.x+best.scale*p.x);
    const y = Math.floor(side/2+best.y+best.scale*p.y);
    const i = (y*side+x)*4;
    const obs = (pixels[i]*3+pixels[i+1]*6+pixels[i+2])/10;
    const ref = (p.r*3+p.g*6+p.b)/10;
    observed += obs;
    reference += ref;
    observedSq += obs*obs;
    referenceSq += ref*ref;
    product += obs*ref;
  }
  const n=points.length,variance=observedSq-observed*observed/n;
  const covariance=product-observed*reference/n;
  const correlation=covariance/Math.sqrt(variance*(referenceSq-reference*reference/n));
  return variance/n > 70 && correlation > .75 ? best.error : Infinity;
}

/** Match only a well-resolved game icon from an official card's upper-right frame. */
export async function identifyDiscSet(iconCanvas, equipment, {signal}={}) {
  signal?.throwIfAborted();
  const discs = equipment?.discs;
  if (!discs || typeof discs !== 'object' || !iconCanvas || iconCanvas.width < 20 ||
      iconCanvas.height < 20 || Math.abs(iconCanvas.width/iconCanvas.height-1) > .23) return null;
  if (!references.has(discs)) references.set(discs, loadReferences(discs));
  let loaded;
  try {
    loaded = await references.get(discs);
  } catch {
    references.delete(discs);
    return null;
  }
  signal?.throwIfAborted();
  if (!loaded.length || loaded.some(ref => !ref)) return null;
  const pixels = canvasPixels(iconCanvas);
  const ranked = loaded.map(ref => ({id:ref.id,error:bestError(pixels, ref.points)})).sort((a,b) => a.error-b.error);
  const winner = ranked[0], next = ranked[1];
  if (!next || winner.error > 30 || next.error - winner.error < 9 || winner.error > next.error*.71) return null;
  return winner.id;
}
