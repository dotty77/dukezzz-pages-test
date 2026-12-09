// Native minimap pixels are 10 px per world unit on every Energy submap.
// Crop transparent margins only. The destination rectangles separate the sheets without rotating them.
const width = 2720, height = 2380;
const panels = [
  {id:'layer01-1', x:24, y:24, w:1416, h:2332, crop:[30,25,1311,2215]},
  {id:'layer01-2', x:1464, y:24, w:1232, h:510, crop:[65,82,324,282]},
  {id:'layer01-3', x:1464, y:558, w:1232, h:620, crop:[44,341,1108,406]},
  {id:'layer01-4', x:1464, y:1202, w:1232, h:806, crop:[213,48,380,589]}
];
const colors = {exit:'#70e9ae', elevator:'#ffbe70', power:'#98aaff', portal:'#e3a5fb'};
const $ = id => document.getElementById(id);
const font = '"Segoe UI","Microsoft YaHei",system-ui,sans-serif';
const tr = (en,zh,english) => en ? english : zh;
function label(ctx,value,x,y,size,color='#edf4fa',weight=600) {
  ctx.fillStyle=color; ctx.font=weight+' '+size+'px '+font; ctx.fillText(value,x,y);
}
function image(src) {
  const item = new Image();
  item.src=src;
  return item.decode().then(()=>item);
}
function mapUrl(id,lang,point) {
  const url=new URL(location.href);
  url.searchParams.delete('view'); url.searchParams.delete('point'); url.searchParams.delete('marker');
  url.searchParams.set('floor','1'); url.searchParams.set('layer',id); url.searchParams.set('lang',lang);
  if (point) url.searchParams.set('point',point);
  return url;
}
function pixel(panel,x,z) {
  const {layer}=panel;
  return [panel.ox+layer.width/2+(x-layer.centerX)*layer.scale,
    panel.oy+layer.height/2-(z-layer.centerZ)*layer.scale];
}
function marker(ctx,x,y,num,kind) {
  ctx.beginPath(); ctx.arc(x,y,32,0,Math.PI*2); ctx.fillStyle=colors[kind]; ctx.fill();
  ctx.lineWidth=7; ctx.strokeStyle='#132230'; ctx.stroke();
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';label(ctx,num,x,y-1,42,'#111c29',800);ctx.restore();
}
function pointName(point,en) {
  return (en && point.nameEn) || point.name;
}
function drawField(ctx,panel,en,withPins) {
  const {x,y,w,h,layer,base,relief,crop,ox,oy}=panel;
  ctx.fillStyle='#202e3c'; ctx.fillRect(x,y,w,h);
  ctx.strokeStyle='#425160'; ctx.lineWidth=4; ctx.strokeRect(x+2,y+2,w-4,h-4);
  ctx.fillStyle='#293b4b'; ctx.fillRect(x+3,y+3,w-6,88);
  label(ctx,tr(en,'分图 ','Map ')+layer.id.slice(-1),x+32,y+63,54);
  ctx.save(); ctx.textAlign='right';
  label(ctx,'Y '+layer.minY.toFixed(1)+' – '+layer.maxY.toFixed(1),x+w-32,y+62,42,'#bbd4e3',500);ctx.restore();
  const [cx,cy,cw,ch]=crop;
  ctx.globalAlpha=.92; ctx.drawImage(base,cx,cy,cw,ch,ox+cx,oy+cy,cw,ch);
  ctx.globalAlpha=1; ctx.drawImage(relief,cx,cy,cw,ch,ox+cx,oy+cy,cw,ch);
  // Keep labels clear of dense original terrain, with the tag centered on its actual location.
  for (const area of panel.areas) {
    const [ax,ay]=pixel(panel,-area.position[0],area.position[2]);
    const name=en?area.en:area.zh;
    ctx.font='600 35px '+font;const tagWidth=Math.ceil(ctx.measureText(name).width)+26;
    ctx.fillStyle='#142433e8';ctx.fillRect(ax-tagWidth/2,ay-26,tagWidth,50);
    ctx.textAlign='center';label(ctx,name,ax,ay+12,35);ctx.textAlign='left';
  }
  if (withPins) for (const point of panel.points) {
    const [px,py]=pixel(panel,point.world.x,point.world.z);
    marker(ctx,px,py,point.index,point.kind);
  }
}
function drawBoard(canvas,sheets,en,withPins) {
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#14212d';ctx.fillRect(0,0,width,height);
  for (const panel of sheets) drawField(ctx,panel,en,withPins);
  const x=1510,y=2072;
  label(ctx,tr(en,'比例尺','Scale'),x,y+15,46,'#d2e2ec');
  ctx.beginPath();ctx.moveTo(x,y+58);ctx.lineTo(x+200,y+58);ctx.moveTo(x,y+44);ctx.lineTo(x,y+72);
  ctx.moveTo(x+200,y+44);ctx.lineTo(x+200,y+72);ctx.strokeStyle='#e2edf3';ctx.lineWidth=7;ctx.stroke();
  label(ctx,'20 m',x+229,y+75,42);
  label(ctx,tr(en,'↑ 游戏地图上方（+Z）','↑ Minimap up (+Z)'),x,y+162,44);
  if (withPins) {
    label(ctx,tr(en,'移动升降台按初始位置标注。','Moving platforms appear at their initial positions.'),x,y+230,40,'#b9c9d7',500);
    const points=sheets.flatMap(item=>item.points);
    const master=points.find(point=>point.id==='173200154:201');
    const lift=points.find(point=>point.pairId==='173200070:202');
    if (master && lift) label(ctx,tr(en,
      '先开 '+master.index+' 号电闸，再乘 '+lift.index+' 号电梯前往实验层。',
      'Use switch '+master.index+', then take lift '+lift.index+' to the Laboratory.'),x,y+285,40,'#b9c9d7',500);
  }
}
function legendRows(canvas,sheets,en) {
  const ctx=canvas.getContext('2d');
  const points=sheets.flatMap(item=>item.points);
  const title=tr(en,'通行点图例','Access point legend');
  label(ctx,title,46,height+239,52);
  points.forEach((p,i)=>{
    const x=72+(i%2)*(width/2), y=height+322+Math.floor(i/2)*91;
    marker(ctx,x,y,p.index,p.kind);
    label(ctx,tr(en,'分图 ','Map ')+p.layer.slice(-1)+' · '+pointName(p,en),x+52,y+16,41);
  });
}
async function download(board,sheets,en,pins) {
  const output=document.createElement('canvas');
  output.width=width; output.height=height+(pins?735:135);
  const ctx=output.getContext('2d');ctx.fillStyle='#14212d';ctx.fillRect(0,0,output.width,output.height);
  label(ctx,tr(en,'黑水基地 · 能源层拼接图','Darkwater Research Center · Energy floor'),36,90,72);
  ctx.save();ctx.textAlign='right';label(ctx,'DUKE',width-36,87,49,'#b6d4e5');ctx.restore();
  ctx.drawImage(board,0,135);
  if(pins) legendRows(output,sheets,en);
  const blob=await new Promise((resolve,reject)=>output.toBlob(value=>value?resolve(value):reject(Error('PNG')),'image/png'));
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.download=tr(en,'黑水基地-能源层拼接图','Darkwater-Energy-stitched-map')+'.png';
  a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
}
export async function createEnergySheet({readAtlas,readPoints,readLabels,getLanguage}) {
  const [atlas,points,labels]=await Promise.all([readAtlas(),readPoints(),readLabels()]);
  let count=0;
  const sheets=await Promise.all(panels.map(async panel=>{
    const layer=atlas.layers.find(item=>item.id===panel.id);
    const access=points.filter(point=>point.layer===layer.id && Object.hasOwn(colors,point.kind))
      .sort((a,b)=>a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id)).map(point=>({...point,index:++count}));
    const [base,relief]=await Promise.all([image(layer.image),image(layer.image.replace('/layer','/relief/layer'))]);
    if (base.naturalWidth!==layer.width || base.naturalHeight!==layer.height ||
       relief.naturalWidth!==layer.width || relief.naturalHeight!==layer.height) throw Error('Minimap dimensions '+layer.id);
    const [cx,cy,cw,ch]=panel.crop;
    const areas=labels.floors['1'].filter(({position:[x,y,z]})=>y/1.5>=layer.minY && y/1.5<=layer.maxY &&
      Math.abs(-x-layer.centerX)*layer.scale<=layer.width/2 && Math.abs(z-layer.centerZ)*layer.scale<=layer.height/2);
    return {...panel,layer,base,relief,points:access,areas,
      ox:panel.x+Math.round((panel.w-cw)/2)-cx,oy:panel.y+92+Math.round((panel.h-92-ch)/2)-cy};
  }));
  const dialog=$('energy-stitch'),canvas=$('stitch-canvas'),scroll=$('stitch-scroll'),zoom=$('stitch-zoom');
  canvas.width=width;canvas.height=height;
  const showPins=$('stitch-pins'), save=$('stitch-save'), status=$('stitch-status'), legend=$('stitch-legend');
  let expanded=false;
  function refresh() {
    const lang=getLanguage(), en=lang==='en';
    const links=$('stitch-links'),list=legend.querySelector('ol');
    links.replaceChildren();list.replaceChildren();
    drawBoard(canvas,sheets,en,showPins.checked);
    for (const s of sheets) {
      const a=document.createElement('a');a.href=mapUrl(s.id,lang);a.dataset.layer=s.id;
      a.ariaLabel=tr(en,'打开分图 ','Open map ')+s.id.slice(-1);
      a.style.cssText='left:'+100*s.x/width+'%;top:'+100*s.y/height+'%;width:'+100*s.w/width+'%;height:'+100*s.h/height+'%';
      links.append(a);
      for(const point of s.points) {
        const li=document.createElement('li'),entry=document.createElement('a'),num=document.createElement('b');
        entry.href=mapUrl(s.id,lang,point.id);
        if (showPins.checked) {
          const [px,py]=pixel(s,point.world.x,point.world.z);
          const pin=document.createElement('a');
          pin.href=entry.href;pin.dataset.point=point.id;
          pin.ariaLabel=point.index+' · '+pointName(point,en);pin.title=pin.ariaLabel;
          pin.style.left=100*px/width+'%';pin.style.top=100*py/height+'%'; links.append(pin);
        }
        num.textContent=point.index;num.style.backgroundColor=colors[point.kind];entry.append(num);
        entry.append(' '+pointName(point,en));
        const floor=document.createElement('small');floor.textContent=tr(en,'图 ','Map ')+s.id.slice(-1);
        entry.append(floor);li.append(entry);list.append(li);
      }
    }
    zoom.textContent=expanded ? tr(en,'适应窗口','Fit to window') : tr(en,'放大查看','Enlarge');
    zoom.setAttribute('aria-pressed',String(expanded));scroll.classList.toggle('zoomed',expanded);
    status.hidden=true; $('stitch-retry').hidden=true;scroll.hidden=false;
    dialog.querySelector('.stitch-controls').hidden=false;legend.hidden=!showPins.checked;
  }
  zoom.onclick=()=>{expanded=!expanded;refresh();};
  showPins.onchange=refresh;
  save.onclick=async ()=>{
    save.disabled=true;
    try { await download(canvas,sheets,getLanguage()==='en',showPins.checked); }
    catch {status.hidden=false; status.textContent=tr(getLanguage()==='en','下载失败，请重试。','Download failed. Please try again.');}
    finally {save.disabled=false;}
  };
  if (window.matchMedia('(min-width: 800px)').matches) legend.open=true;
  return {refresh};
}
