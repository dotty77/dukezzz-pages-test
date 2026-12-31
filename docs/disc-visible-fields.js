import {visibleStatAliases} from './disc-equipment-paste.js?v=20261231-graduation-1';

const templates = new Map();
const normalized = text => String(text).normalize('NFKC').toLowerCase().replace(/[\s’‘']/g, '');

function canvasOf(width, height) {
  const result = document.createElement('canvas');
  result.width = width; result.height = height;
  return result;
}

function inkBounds(canvas) {
  if (!canvas?.width || !canvas.height) return null;
  const {width, height} = canvas;
  const pixels = canvas.getContext('2d', {willReadFrequently:true}).getImageData(0,0,width,height).data;
  let x0=width, y0=height, x1=-1, y1=-1;
  for (let i=0; i<width*height; i++) {
    if (pixels[i*4] > 130 || pixels[i*4+3] < 80) continue;
    const x=i%width, y=Math.floor(i/width);
    x0=Math.min(x0,x); x1=Math.max(x1,x);
    y0=Math.min(y0,y); y1=Math.max(y1,y);
  }
  return x1<x0 ? null : {x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};
}

function shapeDescriptor(canvas) {
  const box = inkBounds(canvas);
  if (!box || box.h<3) return null;
  const sample = canvasOf(88,22);
  const ctx = sample.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,sample.width,sample.height);
  ctx.drawImage(canvas,box.x,box.y,box.w,box.h,0,0,sample.width,sample.height);
  const rgba=ctx.getImageData(0,0,sample.width,sample.height).data;
  const ink=new Uint8Array(sample.width*sample.height);
  for (let i=0; i<ink.length; i++) ink[i]=255-rgba[i*4];
  return {ink,aspect:box.w/box.h,height:box.h};
}

function template(label, weight, size=36, family='Arial,"Microsoft YaHei",sans-serif') {
  const key=family+'|'+size+'|'+weight+'|'+label;
  if (templates.has(key)) return templates.get(key);
  const font=weight+' '+size+'px '+family;
  const canvas=canvasOf(1,Math.ceil(size*1.5)+12);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.font=font; canvas.width=Math.ceil(ctx.measureText(label).width)+12; ctx.font=font;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#000';ctx.fillText(label,6,size+5);
  const shape=shapeDescriptor(canvas);templates.set(key,shape);return shape;
}

function distance(a,b) {
  if (!a||!b) return 1;
  const aspect=Math.abs(Math.log(a.aspect/b.aspect));
  if (aspect>.38) return 1;
  let loss=0;
  for(let i=0;i<a.ink.length;i++) loss+=Math.abs(a.ink[i]-b.ink[i]);
  return loss/(255*a.ink.length)+aspect*.28;
}

function rankShapes(source, choices, weights, family) {
  const observed=shapeDescriptor(source);
  if (!observed) return [];
  return choices.map(label=>({label,loss:Math.min(...weights.map(weight=>{
    const general=template(label,weight,36,family);
    const size=Math.max(10,Math.min(65,Math.round(36*observed.height/general.height)));
    const original=distance(observed,general);
    if(original>.42)return original;
    return Math.min(original,distance(observed,template(label,weight,size,family)));
  }))})).sort((a,b)=>a.loss-b.loss);
}

function region(source,x,y,width,height) {
  const out=canvasOf(width+8,height+8),ctx=out.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,out.width,out.height);
  ctx.drawImage(source,x,y,width,height,4,4,width,height);
  return out;
}

function titleParts(source) {
  const box=inkBounds(source);
  if(!box)return null;
  const {x,y,w,h}=box;
  const pixels=source.getContext('2d').getImageData(x,y,w,h).data;
  const row=new Uint8Array(h);
  for(let i=0;i<w*h;i++)if(pixels[i*4]<130)row[Math.floor(i/w)]=1;
  let lastTop=h-1;
  while(lastTop>0&&row[lastTop-1])lastTop--;
  const lower=region(source,x,y+lastTop,w,h-lastTop);
  const tailBox=inkBounds(lower);
  if(!tailBox)return null;
  const {x:tx,y:ty,w:tw,h:th}=tailBox;
  const strip=lower.getContext('2d').getImageData(tx,ty,tw,th).data;
  const columns=new Uint8Array(tw);
  for(let i=0;i<tw*th;i++)if(strip[i*4]<140)columns[i%tw]=1;
  let cut=0,gap=0;
  for(let j=Math.max(0,tw-2*th);!(lastTop>0&&tw<=th*1.7)&&j<tw-th*.6;j++){
    if(columns[j])continue;
    let k=j;while(k<tw&&!columns[k])k++;
    if(k-j>gap&&tw-k>=th*.55&&tw-k<=th*1.7){gap=k-j;cut=k;}
    j=k;
  }
  if(!cut&&tw>th*1.7)return null;
  const suffix=region(lower,tx+cut,ty,tw-cut,th);
  const ranked=rankShapes(suffix,['[1]','[2]','[3]','[4]','[5]','[6]'],[700]);
  const [a,b]=ranked;
  if(!a||a.loss>.24||b.loss-a.loss<.023)return null;
  const original=region(source,x,y,w,h);
  const ctx=original.getContext('2d');ctx.fillStyle='#fff';
  ctx.fillRect(tx+cut,lastTop+ty,tw-cut+4,th+8);
  return {name:original,suffix:a.label};
}

function labelList(data,lang) {
  const values = [];
  for(const [id,aliases] of Object.entries(visibleStatAliases)){
    if(!data.properties[id])continue;
    if(lang==='zh')values.push(data.properties[id].name.replace('百分比',''));
    else values.push(...aliases.filter(name=>/^[A-Z]/i.test(name)&&!name.includes('%')));
  }
  return [...new Set(values.filter(Boolean))];
}

async function label(source, names, reader, {title=false,lang='zh'}={}) {
  if (!source) return '?';
  const suffixes=title?['',...Array.from({length:6},(_,i)=>' ['+(i+1)+']')]:[''];
  const choices=names.flatMap(n=>suffixes.map(s=>n+s));
  const weights=title?[700]:[400,700];
  const ranked=rankShapes(source,choices,weights);
  const [best,runnerUp]=ranked;
  if(best&&best.loss<.208&&(!runnerUp||runnerUp.loss-best.loss>.027))return best.label;
  const whitelist=lang==='zh' ? [...new Set(choices.join('')+'[]() ' )].join('') : '';
  const raw=await reader.readLine(source,{mode:title?6:7,whitelist});
  const word=normalized(raw.text);
  if(!word)return '?';
  const exact=choices.find(name=>normalized(name)===word);
  if(exact&&raw.confidence>=55)return exact;
  // A wrapped English title can split across several lines; normalization only
  // removes spacing, and still requires the complete set name and position.
  if(best&&best.loss<.21&&runnerUp&&runnerUp.loss-best.loss>.020&&normalized(best.label)===word)return best.label;
  return '?';
}

async function titleText(source,sets,reader,locale){
  const parts=titleParts(source);
  if(parts){
    const name=await label(parts.name,sets,reader,{lang:locale});
    if(name!=='?')return name+' '+parts.suffix;
  }
  return label(source,sets,reader,{title:true,lang:locale});
}

async function numeric(source,reader,level=false) {
  if(!source)return '?';
  const whitelist=level?'SLvAB.0123456789':'0123456789.,%+';
  const first=await reader.readLine(source,{mode:7,whitelist});
  const value=first.text.replace(/\s/g,'');
  if(level){
    const matched=/^([SAB])?Lv\.?([0-9]{1,2})$/i.exec(value);
    const prefix=matched?.[1]?matched[1].toUpperCase()+' ':'';
    const read=matched?prefix+'Lv.'+matched[2]:'';
    if(read&&first.confidence>=50)return read;
    // Include all two-digit readings, even ones the game would reject. A
    // legal level alone is insufficient evidence for the visible numeral.
    const choices=Array.from({length:100},(_,i)=>prefix+'Lv.'+i);
    const [best,next]=rankShapes(source,choices,[700]);
    if(read&&best?.label===read&&best.loss<.13&&next.loss-best.loss>.012)return read;
    if(best&&(!read||best.label===read)&&best.loss<.205&&next.loss-best.loss>.022)return best.label;
  }else if(/^\+?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?$/.test(value)){
    const sans=rankShapes(source,[value],[400,700])[0];
    const serif=rankShapes(source,[value],[400,700],'"Times New Roman",serif')[0];
    if(Math.min(sans?.loss??1,serif?.loss??1)<.193&&first.confidence>=45)return value;
    const check=await reader.readLine(source,{mode:13,whitelist});
    if(check.text.replace(/\s/g,'')===value&&Math.min(first.confidence,check.confidence)>=60)return value;
  }
  return '?';
}

/** Each crop is black text on white. Amounts are taken only from the pixels. */
export async function identifyDiscFields(crops,data,equipment,lang,reader) {
  const locale=String(lang).toLowerCase().startsWith('zh')?'zh':'en';
  const sets=Object.values(equipment.discs).map(d=>locale==='zh'?d.name:d.nameEn).filter(Boolean);
  const names=labelList(data,locale);
  const title=await titleText(crops.title,sets,reader,locale);
  const level=await numeric(crops.level,reader,true);
  const stats=[];
  for(const row of crops.stats||[]){
    stats.push({name:await label(row.name,names,reader,{lang:locale}),value:await numeric(row.value,reader)});
  }
  return {title,level,stats};
}
