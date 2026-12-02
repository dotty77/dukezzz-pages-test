(() => {
  'use strict';
  const typeNames = {'电子保险箱':'electronic','机械保险箱':'mechanical','公文包':'briefcase','武备箱':'gear','古怪卜卜箱':'dw_spooky'};
  const floorPicker = window.DUKE_DARKWATER_LAYERS;
  const containers = ['electronic','mechanical','gear','briefcase','dw_spooky','container'];
  const layers = {
    overview:[...containers,'door','power','portal','spawn','exit'],
    containers:[...containers,'spawn','exit'], rooms:['door','power','portal','spawn','exit'], enemies:[]
  };
  const bitmaps=new Map();
  let loading, all=[], selected=floorPicker.fromSearch(location.search);
  async function read(path) {
    const response=await fetch(path);
    if(!response.ok) throw Error('黑水基地地图读取失败');
    return response.json();
  }
  // The game stores XY screen pixels for Unity X and -Z. Layer ranges already use world Y.
  function project(world,l) {
    return {x:.5+(world.x-l.centerX)*l.scale/l.width,y:.5-(world.z-l.centerZ)*l.scale/l.height};
  }
  function inLayer(world,l) {
    if(world.y<l.minY || world.y>l.maxY)return false;
    const {x,y}=project(world,l);
    return x>=0 && x<=1 && y>=0 && y<=1;
  }
  function data() {
    if(!loading)loading=Promise.all([read('research/darkwater-3.4.json'),read('research/darkwater-minimap-3.4.json')])
      .then(([config,atlas])=>{
        all=atlas.layers;
        const points=config.points.map(p=>{
          const matched=all.filter(l=>inLayer(p.world,l));
          if(matched.length!==1)throw Error('点位缺少唯一地图分层：'+p.id);
          const l=matched[0];
          return {id:p.id,map:config.map,layer:l.id,groupId:p.groupId,kind:p.kind,
            type:p.kind==='container'?(typeNames[p.name]||'container'):p.kind,
            label:p.name,labelEn:p.nameEn,...project(p.world,l),worldPosition:p.world,
            floors:[],floorEvidence:'game-layer',status:'conditional',sourceKind:'darkwater',
            note:'3.4 游戏配置点位',noteEn:'Game configuration · 3.4'};
        });
        return {map:config.map,version:config.gameVersion,points,rooms:[]};
      }).catch(e=>{loading=null;throw e;});
    return loading;
  }
  function layerCanvas(width,height) {
    const el=document.createElement('canvas');
    el.width=width;el.height=height;
    return el;
  }
  function paintGrid(ctx,l,w,h) {
    const x0=l.centerX-l.width/(2*l.scale), z0=l.centerZ+l.height/(2*l.scale);
    const px=w/l.width*l.scale, py=h/l.height*l.scale;
    ctx.fillStyle='#c2c5c9';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='rgba(61,69,80,.10)';ctx.lineWidth=1;
    ctx.beginPath();
    for(let x=Math.ceil(x0/10)*10;x<x0+w/px;x+=10){
      const u=(x-x0)*px;ctx.moveTo(u,0);ctx.lineTo(u,h);
    }
    for(let z=Math.floor(z0/10)*10;z>z0-h/py;z-=10){
      const v=(z0-z)*py;ctx.moveTo(0,v);ctx.lineTo(w,v);
    }
    ctx.stroke();
  }
  async function bitmap(src) {
    const image=new Image();image.src=src;await image.decode();return image;
  }
  async function renderLayer(l) {
    const shape=await bitmap(l.image);
    if(shape.naturalWidth!==l.width||shape.naturalHeight!==l.height)throw Error('黑水底图尺寸不匹配');
    const scale=Math.min(1,1850/Math.max(l.width,l.height));
    const w=Math.round(l.width*scale),h=Math.round(l.height*scale);
    const scene=layerCanvas(w,h),surface=layerCanvas(w,h),ctx=scene.getContext('2d'),face=surface.getContext('2d');
    paintGrid(ctx,l,w,h);
    face.drawImage(shape,0,0,w,h);
    face.globalCompositeOperation='source-in';
    face.fillStyle='#545a62';face.fillRect(0,0,w,h);
    // Offset strokes are graphic boundaries around the original silhouette.
    const stroke=Math.max(2,4*scale),depth=Math.max(3,8*scale);
    ctx.save();ctx.shadowColor='rgba(41,47,58,.46)';ctx.shadowBlur=depth*1.6;
    ctx.shadowOffsetX=depth;ctx.shadowOffsetY=depth*1.5;
    ctx.drawImage(surface,0,depth);ctx.restore();
    for(const [x,y] of [[-stroke,0],[stroke,0],[0,-stroke],[0,stroke],[stroke,depth]])ctx.drawImage(surface,x,y);
    face.fillStyle='#dcdee0';face.fillRect(0,0,w,h);
    {
      const details=await bitmap('assets/darkwater-minimap/relief/'+l.id+'.png');
      if(details.naturalWidth!==l.width||details.naturalHeight!==l.height)throw Error('黑水地面配准尺寸不匹配');
      face.globalCompositeOperation='source-atop';face.drawImage(details,0,0,w,h);
    }
    ctx.drawImage(surface,0,0);
    return {image:scene};
  }
  async function view() {
    await data();
    const l=all.find(l=>l.id===selected);
    if(!bitmaps.has(l.id))bitmaps.set(l.id,renderLayer(l).catch(e=>{bitmaps.delete(l.id);throw e;}));
    return bitmaps.get(l.id);
  }
  function syncPicker() {
    floorPicker.fillSelect(document.getElementById('dw-atlas-layer'),selected,window.DUKE_I18N.language);
  }
  for(const event of ['dukelanguagechange','dukelanguageready'])window.addEventListener(event,()=>{if(all.length)syncPicker();});
  window.darkwaterAtlas={layers,data,view,syncPicker,get selected(){return selected;},
    select(id){if(all.some(l=>l.id===id))selected=id;},
    valid:floorPicker.valid,
    cursor(p,id){const l=all.find(l=>l.id===id);if(!l)return 'X / Z';const x=l.centerX+(p.x-.5)*l.width/l.scale,z=l.centerZ-(p.y-.5)*l.height/l.scale;return 'X '+x.toFixed(1)+' · Z '+z.toFixed(1);},
    label(id){return floorPicker.label(id,window.DUKE_I18N.language);}
  };
})();
