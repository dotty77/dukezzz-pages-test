import {getStitchLayout} from './darkwater-tactical-stitch-layout.js?v=20261210-map-update-1';
import {createStitchNavigation} from './darkwater-tactical-stitch-navigation.js?v=20261210-map-update-1';
import {createStitchFilters} from './darkwater-tactical-stitch-filters.js?v=20261212-planner-1';
import {groups} from './darkwater-poi-types.js?v=20261212-planner-1';
const names=[null,['能源层','Energy'],['实验层','Laboratory'],['阿塔庄园','Ata Manor']];
const colors = {exit:'#70e9ae', elevator:'#ffbe70', power:'#98aaff', portal:'#e3a5fb'};
const pointStyles={
  spawn:['S','#98e5e7'],door:['D','#f2d7a2'],container:['C','#f1cd72'],facility:['F','#8cd6ee'],
  boss_encounter:['B','#fa8581'],boss_contract:['Q','#ffaf8f'],boss_reward:['R','#c7a6fb'],gem_enemy:['G','#ec96bd']
};
const detailedLegendLimit=32;
const styleFor=kind=>pointStyles[kind] || ['P','#bfd4da'];
const groupName=(kind,en)=>(groups[kind] || [kind,kind])[+en];
const pointColor=p=>p.color || colors[p.kind] || styleFor(p.kind)[1];
const pairColors=['#ffbe70','#7de3f0','#c9aaff','#ff9297','#a3df77','#e787d4','#8aa9ff','#ece681'];
const $ = id => document.getElementById(id);
const font = '"Segoe UI","Microsoft YaHei",system-ui,sans-serif';
const tr = (en,zh,english) => en ? english : zh;
function label(ctx,value,x,y,size,color='#edf4fa',weight=600,maxWidth) {
  ctx.fillStyle=color; ctx.font=weight+' '+size+'px '+font;
  if (maxWidth>0) ctx.fillText(value,x,y,maxWidth); else ctx.fillText(value,x,y);
}
function image(src) {
  const item = new Image();
  item.src=src;
  return item.decode().then(()=>item);
}
function mapUrl(id,lang,point) {
  const url=new URL(location.href);
  url.searchParams.delete('view'); url.searchParams.delete('point'); url.searchParams.delete('marker');
  url.searchParams.delete('landing');
  url.searchParams.set('floor',String(Number(id.slice(5,7)))); url.searchParams.set('layer',id); url.searchParams.set('lang',lang);
  if (point) url.searchParams.set('point',point);
  return url;
}
function pixel(panel,x,z) {
  const {layer}=panel;
  return [panel.ox+layer.width/2+(x-layer.centerX)*layer.scale,
    panel.oy+layer.height/2-(z-layer.centerZ)*layer.scale];
}
const mapSymbols=window.DUKEMapSymbols;
function sharedGlyph(ctx,point,x,y,radius) {
  mapSymbols.drawSymbol(ctx,point,x,y,radius);
}
function legendGlyph(point) {
  const icon=document.createElement('span');
  icon.className='stitch-list-icon';icon.ariaHidden='true';
  icon.innerHTML=mapSymbols.svg(point.type,point);
  return icon;
}
function marker(ctx,x,y,point) {
  ctx.beginPath(); ctx.arc(x,y,32,0,Math.PI*2); ctx.fillStyle=pointColor(point); ctx.fill();
  ctx.lineWidth=7; ctx.strokeStyle='#132230'; ctx.stroke();
  ctx.beginPath();ctx.arc(x,y-5,22,0,Math.PI*2);ctx.fillStyle='#172432';ctx.fill();
  sharedGlyph(ctx,point,x,y-6,18);
  const w=point.index.length>2?58:42;
  ctx.fillStyle='#152532';ctx.beginPath();ctx.roundRect(x-w/2,y+19,w,26,6);ctx.fill();
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';label(ctx,point.index,x,y+32,24,'#f9fbff',800,w-5);ctx.restore();
}
// Stop tags are laid out in board units. Screen geometry and PNG geometry
// use the same obstacles, with independent sizes and no DOM hit targets.
const overlaps=(a,b)=>a[0]<b[2] && a[2]>b[0] && a[1]<b[3] && a[3]>b[1];
function stopNames(point,en) {
  if (!point.other) {
    const end=point.partnerHidden&&point.name.match(/(?:升降台|电梯)\s*([A-Z])\s*·\s*([上下])站/);
    return end?[end[1]+(end[2]==='上'?tr(en,' 上',' HI'):tr(en,' 下',' LO'))]:[];
  }
  if (['local','platform'].includes(point.elevatorSubtype)) {
    const letter=point.name.match(/(?:升降台|电梯)\s*([A-Z])/i)?.[1];
    if (!letter) return [];
    const high=point.world.y>point.other.world.y;
    return [letter+(high?tr(en,' 上',' HI'):tr(en,' 下',' LO'))];
  }
  if (point.floor===point.other.floor) return [];
  if (point.canDepart===false) return [tr(en,'仅到达','Arrival only'),tr(en,'到达','Arrival')];
  const depart=point.canDepart===true || point.other.canDepart===false;
  const floor=depart?point.other.floor:point.floor;
  const short=[null,'Energy','Lab','Manor'][floor];
  return depart ? [tr(en,'前往','To ')+names[floor][+en],tr(en,'至'+names[floor][0],'To '+short)] :
    [names[floor][+en]+tr(en,'到站',' stop'),tr(en,'到站',short+' stop')];
}
function stopTags(ctx,panel,en,units,occupied,routeRects) {
  const gap=Math.max(7,units*1.4);
  const tags=[];
  if (panel.inset) occupied.push([panel.x,panel.y+93,panel.x+panel.w,panel.y+160]);
  for (const p of panel.points) {
    const [x,y]=panel.badges.get(p.id),s=panel.badgeScales.get(p.id);
    const [nx,ny]=pixel(panel,p.world.x,p.world.z);
    occupied.push([x-36*s-gap,y-36*s-gap,x+36*s+gap,y+45*s+gap]);
    if (x!==nx || y!==ny)
      occupied.push([Math.min(nx,x)-gap,Math.min(ny,y)-gap,Math.max(nx,x)+gap,Math.max(ny,y)+gap]);
  }
  // Tangent positions on either side of every obstacle cover diagonal and
  // edge-clamped placements as well as the four sides of a stop.
  function locate(p,name,size) {
    const [px,py]=panel.badges.get(p.id);
    ctx.font='700 '+size+'px '+font;
    const w=Math.ceil(ctx.measureText(name).width+size*.64),h=Math.ceil(size*1.35);
    const left=panel.x+gap, right=panel.x+panel.w-gap-w;
    const top=panel.y+92+gap, bottom=panel.y+panel.h-gap-h;
    if (left>right || top>bottom) return;
    const xs=[px-w/2,left,right],ys=[py-h/2,top,bottom];
    for (const [l,t,r,b] of occupied) {xs.push(l-w,r);ys.push(t-h,b);}
    let best,limit=Infinity;
    for(const x of xs) for(const y of ys) {
      if(x<left || x>right || y<top || y>bottom)continue;
      const dx=x+w/2-px,dy=y+h/2-py;
      let cost=Math.hypot(dx,dy);
      if(cost>=limit)continue;
      const box=[x,y,x+w,y+h];
      if(occupied.some(b=>overlaps(b,box)))continue;
      if(routeRects.some(b=>overlaps(b,box)))cost+=size*.85;
      if(cost<limit) {limit=cost;best={p,name,size,box,x,y,w,h,px,py};}
    }
    return best;
  }
  const stops=panel.points.filter(p=>p.other);
  for(const p of stops) {
    const words=stopNames(p,en);
    if (!words.length)continue;
    const size=Math.max(38,Math.round(units*9.5));
    let tag;
    for (const scale of [1,.86,.72,.6]) {
      for (const name of words) {
        tag=locate(p,name,Math.max(32,Math.round(size*scale)));
        if(tag)break;
      }
      if(tag)break;
    }
    if(!tag)continue;
    const {x,y,w,h}=tag;
    occupied.push([x-gap,y-gap,x+w+gap,y+h+gap]);
    tags.push(tag);
  }
  return tags;
}
function paintStopTag(ctx,tag,units,active) {
  const {p,name,size,x,y,w,h}=tag;
  const color=pointColor(p);
  ctx.save();
  ctx.fillStyle='#132432';ctx.strokeStyle=active?'#fff':color;
  ctx.lineWidth=Math.max(3,units*(active?1.7:1));
  ctx.beginPath();ctx.roundRect(x,y,w,h,size*.22);ctx.fill();ctx.stroke();
  ctx.textAlign='center';ctx.textBaseline='middle';label(ctx,name,x+w/2,y+h/2,size,color,700);
  ctx.restore();
}
function avoidStopTags(sheet,tags) {
  if(!tags.length || !sheet.clusters.length)return [];
  const scale=sheet.extraBadgeScale;
  const boxes=tags.map(tag=>tag.box);
  const pinned=sheet.points.map(p=>{
    const [x,y]=sheet.badges.get(p.id),s=sheet.badgeScales.get(p.id);
    return [x-36*s,y-36*s,x+36*s,y+45*s];
  });
  const bounds=(group,[x,y])=>{
    const r=(group.representatives.length===1?20:31)*scale;
    return [x-r,y-19*scale,x+r,y+29*scale];
  };
  const occupied=sheet.clusters.map(group=>bounds(group,group.badge));
  for(const [index,group] of sheet.clusters.entries()) {
    if(!boxes.some(b=>overlaps(b,occupied[index])))continue;
    let best,limit=Infinity;
    for(let step=0;step<=6;step++) {
      const radius=step*scale*29;
      for (let a=0;a<12;a++) {
        const pos=[group.x+Math.cos(a*Math.PI/6)*radius,group.y+Math.sin(a*Math.PI/6)*radius];
        const b=bounds(group,pos);
        if(b[0]<sheet.x || b[1]<sheet.y+92 || b[2]>sheet.x+sheet.w || b[3]>sheet.y+sheet.h ||
          boxes.some(t=>overlaps(t,b)))continue;
        const cost=step+(pinned.some(t=>overlaps(t,b))?16:0)+
          (occupied.some((t,i)=>i!==index&&overlaps(t,b))?8:0);
        if(cost<limit){limit=cost;best=pos;}
      }
      if(limit<=step)break;
    }
    if(best){group.badge=best;occupied[index]=bounds(group,best);}
  }
  return occupied;
}
function pointName(point,en) {
  return (en && point.nameEn) || point.name;
}
function address(point,en) {
  const floors=en?['','Energy','Lab','Manor']:['','能源层','实验层','阿塔庄园'];
  return floors[point.floor] + tr(en,' · 分图 ',' · Map ')+point.layer.split('-')[1];
}
function routeNote(point,en) {
  if (point.partnerHidden) return tr(en,'另一端已隐藏','Other stop hidden');
  if (point.other) {
    const other=point.other;
    const direction=point.canDepart===false ? tr(en,'仅到达 · 对应端','Arrival only · paired with') :
      point.canDepart===true || other.canDepart===false ? tr(en,'前往','To') : tr(en,'对应端','Paired with');
    return direction+' '+other.index+' · '+address(other,en);
  }
  return point.elevatorSubtype==='platform' ? tr(en,'初始位置 · 终点待核','Initial position · endpoint unverified') : '';
}
function drawField(ctx,panel,en) {
  const {x,y,w,h,layer,base,relief,crop,ox,oy}=panel;
  ctx.fillStyle='#202e3c'; ctx.fillRect(x,y,w,h);
  ctx.strokeStyle='#425160'; ctx.lineWidth=4; ctx.strokeRect(x+2,y+2,w-4,h-4);
  ctx.fillStyle='#293b4b'; ctx.fillRect(x+3,y+3,w-6,88);
  if (panel.inset) {
    label(ctx,tr(en,'实验层 · 分图 ','Lab · Map ')+layer.id.slice(-1),x+25,y+59,48,'#ffd198');
    label(ctx,tr(en,'电梯附近','Lift area'),x+25,y+146,38,'#c9d7e2');
  } else {
    const wide=w>=1000;
    label(ctx,submapLabel(layer.id,en),x+26,y+62,wide?51:42,'#edf4fa',650,w-(wide?385:52));
    if(wide){
    ctx.save(); ctx.textAlign='right';
    label(ctx,'Y '+layer.minY.toFixed(1)+' – '+layer.maxY.toFixed(1),x+w-32,y+62,42,'#bbd4e3',500);ctx.restore();}
  }
  const [cx,cy,cw,ch]=crop;
  ctx.globalAlpha=.92; ctx.drawImage(base,cx,cy,cw,ch,ox+cx,oy+cy,cw,ch);
  ctx.globalAlpha=1; ctx.drawImage(relief,cx,cy,cw,ch,ox+cx,oy+cy,cw,ch);
}
function areaBounds(ctx,panel,en) {
  ctx.font='600 35px '+font;
  return panel.areas.map(area=>{
    const [x,y]=pixel(panel,-area.position[0],area.position[2]);
    const r=Math.ceil(ctx.measureText(en?area.en:area.zh).width)/2+13;
    return [x-r,y-26,x+r,y+24];
  });
}
function drawAreaTags(ctx,panel,en) {
  for (const area of panel.areas) {
    const [ax,ay]=pixel(panel,-area.position[0],area.position[2]);
    const name=en?area.en:area.zh;
    ctx.font='600 35px '+font;const tagWidth=Math.ceil(ctx.measureText(name).width)+26;
    ctx.fillStyle='#142433e8';ctx.fillRect(ax-tagWidth/2,ay-26,tagWidth,50);
    ctx.textAlign='center';label(ctx,name,ax,ay+12,35);ctx.textAlign='left';
  }
}
function groupExtraPins(sheet,threshold) {
  const clusters=[];
  for (const p of sheet.extras) {
    const [x,y]=pixel(sheet,p.world.x,p.world.z);
    let nearest,limit=threshold;
    for (const group of clusters) {
      const distance=Math.hypot(x-group.x,y-group.y);
      if (distance<limit) { nearest=group;limit=distance; }
    }
    if (!nearest) clusters.push({x,y,points:[p]});
    else {
      nearest.points.push(p);
      nearest.x+=(x-nearest.x)/nearest.points.length;
      nearest.y+=(y-nearest.y)/nearest.points.length;
    }
  }
  const occupied=[...sheet.badges.values()], spacing=Math.max(74,threshold*.8);
  for (const group of clusters) {
    const {x,y,points}=group;
    const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
    let best,clearance=-1;
    for (const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[.8,.8],[-.8,.8],[.8,-.8],[-.8,-.8],[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]]) {
      const candidate=[clamp(x+dx*spacing,sheet.x+20,sheet.x+sheet.w-20),
        clamp(y+dy*spacing,sheet.y+112,sheet.y+sheet.h-20)];
      const gap=occupied.reduce((n,p)=>Math.min(n,Math.hypot(candidate[0]-p[0],candidate[1]-p[1])),Infinity);
      if (gap>clearance) {best=candidate;clearance=gap;}
      if (gap>=spacing) break;
    }
    group.badge=best;occupied.push(best);
    group.color=points.every(p=>p.kind===points[0].kind)?pointColor(points[0]):'#d6e1ed';
    group.text=points.length>1?'×'+points.length:points[0].index;
    const types=new Map();
    for (const point of points) {
      const key=mapSymbols.nativeIcon(point.type,point) || (point.type==='door' && point.doorSubtype==='keyed'?'door_keyed':point.type);
      if (!types.has(key)) types.set(key,{point,count:0});
      types.get(key).count++;
    }
    group.representatives=[...types.values()].sort((a,b)=>b.count-a.count).slice(0,2).map(entry=>entry.point);
  }
  return clusters;
}
function drawExtraPins(ctx,sheet) {
  const scale=sheet.extraBadgeScale;
  for (const point of sheet.extras) {
    const [x,y]=pixel(sheet,point.world.x,point.world.z);
    ctx.beginPath();ctx.arc(x,y,Math.min(14,6*scale),0,Math.PI*2);ctx.fillStyle=pointColor(point);ctx.fill();
    ctx.strokeStyle='#172331';ctx.lineWidth=2;ctx.stroke();
  }
  for (const group of sheet.clusters) {
    const [x,y]=group.badge;
    if (Math.hypot(x-group.x,y-group.y)>6) {
      ctx.beginPath();ctx.moveTo(group.x,group.y);ctx.lineTo(x,y);ctx.lineWidth=3;ctx.strokeStyle=group.color;ctx.stroke();
    }
    const icons=group.representatives, radius=13*scale, step=22*scale;
    const halfWidth=(icons.length===1?17:28)*scale, halfHeight=16*scale;
    ctx.fillStyle='#182a37';ctx.strokeStyle=group.color;ctx.lineWidth=Math.max(2,2*scale);
    ctx.beginPath();ctx.roundRect(x-halfWidth,y-halfHeight,2*halfWidth,2*halfHeight,6*scale);ctx.fill();ctx.stroke();
    icons.forEach((p,i)=>sharedGlyph(ctx,p,x+(i-(icons.length-1)/2)*step,y,radius));
    const tagWidth=(group.text.length<3?22:28)*scale, tagY=y+halfHeight+4*scale;
    ctx.fillStyle=group.color;ctx.beginPath();ctx.roundRect(x-tagWidth/2,tagY-5*scale,tagWidth,12*scale,3*scale);ctx.fill();
    ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';label(ctx,group.text,x,tagY+scale,12*scale,'#11212c',800,tagWidth-2*scale);ctx.restore();
  }
}
function transferPath(from,to,sheets,layout,lane,lineWidth) {
  const a=sheets.find(s=>s.id===from.layer), b=sheets.find(s=>s.id===to.layer);
  if (!a || !b || !b.badges.has(to.id)) return;
  const start=pixel(a,from.world.x,from.world.z), end=pixel(b,to.world.x,to.world.z);
  const nodes=[start];
  if (a!==b && a.x!==b.x && (a.y!==b.y || from.floor===3)) {
    const first=a.x<b.x?a:b, second=first===a?b:a;
    const middle=(first.x+first.w+second.x)/2;
    const spacing=Math.min(30,Math.max(23,lineWidth*2.2));
    // Three Energy lifts share a narrow vertical seam. Keep their tracks
    // distinct at phone width, even if a filter hides one of the lifts.
    let gutter=from.elevatorSubtype==='platform' ? middle+((from.routeIndex%3)-1)*spacing : layout.gutterX;
    if (lane) {
      // Send the outside track around the bend, without crossing its neighbour.
      gutter=middle-Math.sign(lane*(end[1]-start[1])*(end[0]-start[0]))*spacing;
      const sx=Math.sign(gutter-start[0]), ex=Math.sign(gutter-end[0]);
      nodes.push([start[0]+46*sx,start[1]+lane],[gutter,start[1]+lane],
        [gutter,end[1]+lane],[end[0]+46*ex,end[1]+lane]);
    } else nodes.push([gutter,start[1]],[gutter,end[1]]);
  }
  nodes.push(end);
  return {from,to,nodes};
}
function drawTransfer(ctx,route,lineWidth,selected,focused,obstacles) {
  const {from,to,nodes}=route;
  const width=lineWidth*(selected?1.6:1);
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  if(focused&&!selected)ctx.globalAlpha=.26;
  ctx.beginPath();ctx.moveTo(...nodes[0]);for(const vertex of nodes.slice(1))ctx.lineTo(...vertex);
  if(selected){ctx.strokeStyle='#f5f9ffbf';ctx.lineWidth=width*2.35;ctx.stroke();}
  ctx.strokeStyle='#142331';ctx.lineWidth=width*1.85;ctx.stroke();
  ctx.setLineDash([width*3,width*2]);ctx.strokeStyle=from.color;ctx.lineWidth=width;ctx.stroke();ctx.setLineDash([]);
  // Place each confirmed direction on the first clear segment near its stop.
  // Short segments can disappear behind the enlarged mobile badges.
  function arrow(path) {
    const r=width*1.95;
    for(let i=0;i<path.length-1;i++) {
      const [x,y]=path[i],dx=path[i+1][0]-x,dy=path[i+1][1]-y,d=Math.hypot(dx,dy);
      if(d<2*r)continue;
      const ux=-dx/d,uy=-dy/d;
      for(let offset=r;offset<d-r;offset+=r*.7) {
        const cx=x-offset*ux,cy=y-offset*uy;
        const box=[cx-r,cy-r,cx+r,cy+r];
        if(obstacles.some(b=>overlaps(b,box)))continue;
        obstacles.push(box);
        ctx.beginPath();ctx.moveTo(cx+r*ux,cy+r*uy);
        ctx.lineTo(cx-r*ux-r*uy,cy-r*uy+r*ux);
        ctx.lineTo(cx-r*ux+r*uy,cy-r*uy-r*ux);ctx.closePath();
        ctx.strokeStyle='#142331';ctx.lineWidth=width*.6;ctx.stroke();ctx.fillStyle=from.color;ctx.fill();
        return;
      }
    }
  }
  if (from.canDepart===true || to.canDepart===false) arrow([...nodes].reverse());
  if (to.canDepart===true || from.canDepart===false) arrow(nodes);
  ctx.restore();
}
function drawBoard(ctx,sheets,en,withPins,layout,floor,selectedLift=null) {
  const {width,height,key}=layout;
  ctx.fillStyle='#14212d';ctx.fillRect(0,0,width,height);
  for (const panel of sheets) drawField(ctx,panel,en);
  const points=withPins?sheets.flatMap(panel=>panel.points):[];
  const focused=!!selectedLift && points.some(p=>p.id===selectedLift && p.other);
  const selected=p=>focused && (p.id===selectedLift || p.other?.id===selectedLift);
  // The detached export canvas has no CSS box. Preserve its native geometry.
  const screenWidth=ctx.canvas.getBoundingClientRect().width;
  const units=screenWidth ? width/screenWidth : 1;
  const lineWidth=screenWidth ? Math.max(Math.min(8,units*2.4),units*1.4) : 8;
  const pairs=points.filter(p=>p.other&&!p.second);
  const routes=pairs.map(p=>{
    const parallel=pairs.filter(q=>p.layer===q.layer && p.other.layer===q.other.layer &&
      Math.abs(p.world.z-q.world.z)<6 && Math.abs(p.other.world.z-q.other.world.z)<6);
    const lane=(parallel.indexOf(p)-(parallel.length-1)/2)*Math.max(84,4.5*lineWidth);
    return transferPath(p,p.other,sheets,layout,lane,lineWidth);
  }).filter(Boolean).sort((a,b)=>Number(selected(a.from))-Number(selected(b.from)));
  const corridors=routes.flatMap(({nodes})=>nodes.slice(1).map(([x,y],i)=>{
    const [a,b]=nodes[i],m=lineWidth;
    return [Math.min(a,x)-m,Math.min(b,y)-m,Math.max(a,x)+m,Math.max(b,y)+m];
  }));
  const tags=new Map(),obstacles=[];
  if (withPins) for(const panel of sheets) {
    const occupied=areaBounds(ctx,panel,en);
    const stops=stopTags(ctx,panel,en,units,occupied,corridors);
    tags.set(panel,stops);
    obstacles.push(...occupied,...avoidStopTags(panel,stops));
  }
  for(const route of routes)drawTransfer(ctx,route,lineWidth,selected(route.from),focused,obstacles);
  for(const panel of sheets) drawAreaTags(ctx,panel,en);
  if (withPins) {
    for (const panel of sheets) {
      drawExtraPins(ctx,panel);
      for(const tag of tags.get(panel)) {
        const {px,py,x,y,w,h,p}=tag;
        const ex=Math.max(x,Math.min(x+w,px)),ey=Math.max(y,Math.min(y+h,py));
        if(Math.hypot(ex-px,ey-py)<=panel.badgeScales.get(p.id)*46+units*2)continue;
        ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(ex,ey);
        ctx.lineWidth=Math.max(3,units);ctx.strokeStyle=pointColor(p);ctx.stroke();
      }
      for (const p of panel.points) {
        const [x,y]=pixel(panel,p.world.x,p.world.z),[px,py]=panel.badges.get(p.id);
        if (x===px && y===py) continue;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(px,py);ctx.strokeStyle='#14212d';ctx.lineWidth=9;ctx.stroke();
        ctx.strokeStyle=p.color||colors[p.kind];ctx.lineWidth=4;ctx.stroke();
        ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fillStyle=ctx.strokeStyle;ctx.fill();
      }
      for (const p of panel.points) {
        const scale=panel.badgeScales.get(p.id);
        const [x,y]=panel.badges.get(p.id);
        ctx.save();ctx.translate(x,y);
        if(selected(p)) {
          ctx.beginPath();ctx.arc(0,0,36*scale+lineWidth*.7,0,Math.PI*2);
          ctx.strokeStyle='#fff';ctx.lineWidth=lineWidth*.8;ctx.stroke();
        } else if(focused&&p.other)ctx.globalAlpha=.67;
        ctx.scale(scale,scale);marker(ctx,0,0,p);ctx.restore();
      }
      for(const tag of tags.get(panel))paintStopTag(ctx,tag,units,selected(tag.p));
    }
  }
  // Keep the same orientation and scale for exports that follow a cutaway.
  for(const box of layout.panels){
    if(box.inset||sheets.some(s=>s.id===box.id))continue;
    ctx.save();ctx.fillStyle='#1b2936';ctx.fillRect(box.x,box.y,box.w,box.h);
    ctx.setLineDash([20,18]);ctx.strokeStyle='#425366';ctx.lineWidth=3;ctx.strokeRect(box.x+4,box.y+4,box.w-8,box.h-8);
    ctx.textAlign='center';
    label(ctx,submapLabel(box.id,en),box.x+box.w/2,box.y+box.h/2-14,43,'#94acbe',500,box.w-44);
    label(ctx,tr(en,'已隐藏','Hidden'),box.x+box.w/2,box.y+box.h/2+52,40,'#94acbe');ctx.restore();
  }
  const {x,y}=key,available=key.maxWidth || width-x-24;
  label(ctx,tr(en,'比例尺','Scale'),x,y+15,46,'#d2e2ec');
  ctx.beginPath();ctx.moveTo(x,y+58);ctx.lineTo(x+200,y+58);ctx.moveTo(x,y+44);ctx.lineTo(x,y+72);
  ctx.moveTo(x+200,y+44);ctx.lineTo(x+200,y+72);ctx.strokeStyle='#e2edf3';ctx.lineWidth=7;ctx.stroke();
  label(ctx,'20 m',x+229,y+75,42);
  label(ctx,tr(en,'↑ 游戏地图上方（+Z）','↑ Minimap up (+Z)'),x,y+162,44);
  if (withPins) {
    const extra=sheets.some(s=>s.extras.length);
    label(ctx,extra ? tr(en,'彩点标出原位，× 表示邻近点数。','Dots mark sites. × counts nearby points.') :
      tr(en,'同号为一组，虚线连接两端。','Matching numbers and dashed lines link both stops.'),x,y+230,40,'#b9c9d7',500,available);
    const points=sheets.flatMap(item=>item.points);
    const master=points.find(point=>point.id==='173200154:201');
    const lift=points.find(point=>point.pairId==='173200070:202');
    if (floor===1 && master && lift?.other) label(ctx,tr(en,
      '先开 '+master.index+' 号电闸，再乘 '+lift.index+' 号电梯前往实验层。',
      'Use switch '+master.index+', then take lift '+lift.index+' to the Laboratory.'),x,y+285,40,'#b9c9d7',500,available);
  }
}
import {mountSheetInk} from './darkwater-sheet-ink.js?v=20261219-refresh-1';
import {submapLabel} from './darkwater-tactical-slices.js?v=20261212-darkwater-1';
function legendItems(sheets) {
  const points=sheets.flatMap(sheet=>sheet.matches);
  if (points.length<=detailedLegendLimit) return points.slice().sort((a,b)=>a.index.localeCompare(b.index,'en',{numeric:true}));
  const counts=new Map();
  for(const p of points) counts.set(p.kind,(counts.get(p.kind)||0)+1);
  return [...counts].map(([kind,count])=>({kind,count}));
}
function legendRows(ctx,items,en,{width,height}) {
  const title=tr(en,'点位图例','Marker legend');
  label(ctx,title,46,height+239,52);
  items.forEach((p,i)=>{
    const x=72+(i%2)*(width/2), y=height+322+Math.floor(i/2)*128;
    if (p.count) {
      ctx.fillStyle='#243645';ctx.beginPath();ctx.arc(x,y,27,0,2*Math.PI);ctx.fill();ctx.strokeStyle=pointColor(p);ctx.lineWidth=4;ctx.stroke();
      sharedGlyph(ctx,{type:p.kind,kind:p.kind},x,y,22);
      label(ctx,groupName(p.kind,en)+' × '+p.count,x+47,y+12,40);
      return;
    }
    marker(ctx,x,y,p);
    label(ctx,address(p,en)+' · '+pointName(p,en),x+52,y+12,38,'#edf4fa',600,width/2-154);
    if (routeNote(p,en)) label(ctx,routeNote(p,en),x+52,y+61,34,'#ffd198',500,width/2-154);
  });
}
async function download(sheets,en,pins,layout,floor,tools,selected) {
  const {width,height}=layout;
  const output=document.createElement('canvas');
  const items=pins?legendItems(sheets):[],rows=Math.ceil(items.length/2);
  pins=items.length>0;
  const fullHeight=height+(pins?300+rows*128:135);
  const scale=Math.min(1,8192/Math.max(width,fullHeight),Math.sqrt(16_000_000/(width*fullHeight)));
  output.width=Math.floor(width*scale); output.height=Math.floor(fullHeight*scale);
  const ctx=output.getContext('2d');ctx.scale(output.width/width,output.height/fullHeight);
  ctx.fillStyle='#14212d';ctx.fillRect(0,0,width,fullHeight);
  label(ctx,tr(en,'黑水基地 · '+names[floor][0]+'拼接图','Darkwater Research Center · '+names[floor][1]),36,90,72,'#edf4fa',600,width-280);
  ctx.save();ctx.textAlign='right';label(ctx,'DUKE',width-36,87,49,'#b6d4e5');ctx.restore();
  ctx.save();ctx.translate(0,135);drawBoard(ctx,sheets,en,pins,layout,floor,selected);tools.drawExport(ctx);ctx.restore();
  if(pins) legendRows(ctx,items,en,layout);
  const blob=await new Promise((resolve,reject)=>output.toBlob(value=>value?resolve(value):reject(Error('PNG')),'image/png'));
  output.width=1;output.height=1;
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.download=tr(en,'黑水基地-'+names[floor][0]+'拼接图','Darkwater-'+names[floor][1].replaceAll(' ','-')+'-stitched-map')+'.png';
  a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
}
function numberAccess(points) {
  const byId=new Map(points.map(p=>[p.id,p]));
  function partner(p) {
    const other=byId.get(p.pairId);
    return ['elevator','portal'].includes(p.kind) && other?.kind===p.kind && other.pairId===p.id ? other : null;
  }
  // Retain the original nine numbers. A prime identifies the same device at its other stop.
  const primary=points.filter(p=>{
    if (!Object.hasOwn(colors,p.kind)) return false;
    const other=partner(p);
    return !other || p.floor<other.floor || (p.floor===other.floor && p.id.localeCompare(other.id)<0);
  }).sort((a,b)=>a.layer.localeCompare(b.layer)||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
  const access=[];let routeIndex=0;
  primary.forEach((raw,i)=>{
    const point={...raw,index:String(i+1)};
    access.push(point);
    const other=partner(raw);if (!other) return;
    point.routeIndex=routeIndex++;
    point.color=pairColors[point.routeIndex%pairColors.length];
    point.other={...other,index:point.index+'′',second:true,other:point,color:point.color};
    access.push(point.other);
  });
  return access;
}
function imagePixel(layer,world) {
  return [layer.width/2+(world.x-layer.centerX)*layer.scale,layer.height/2-(world.z-layer.centerZ)*layer.scale];
}
function cropFor(panel,layer,points) {
  if (panel.inset) return panel.crop;
  const [cx,cy,cw,ch]=panel.crop;
  let left=cx,top=cy,right=cx+cw,bottom=cy+ch;
  // A suspended platform can be over a transparent terrain pixel. Keep its true position and its marker.
  for(const p of points) {
    const [u,v]=imagePixel(layer,p.world);
    left=Math.min(left,Math.floor(u)-37);top=Math.min(top,Math.floor(v)-37);
    right=Math.max(right,Math.ceil(u)+37);bottom=Math.max(bottom,Math.ceil(v)+37);
  }
  left=Math.max(0,left);top=Math.max(0,top);
  return [left,top,Math.min(layer.width,right)-left,Math.min(layer.height,bottom)-top];
}
function placeBadges(sheet,boardWidth) {
  const positions=new Map(sheet.points.map(p=>[p.id,pixel(sheet,p.world.x,p.world.z)])), badges=new Map();
  const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
  const clamp=(value,lo,hi)=>Math.max(lo,Math.min(value,hi));
  const shift=([x,y],dx,dy)=>[clamp(x+dx,sheet.x+37,sheet.x+sheet.w-37),
    clamp(y+dy,sheet.y+129,sheet.y+sheet.h-37)];
  for (const [id,[x,y]] of positions) {
    if (badges.has(id)) continue;
    const near=Array.from(positions).find(([key,[u,v]])=>key!==id && !badges.has(key) && Math.hypot(u-x,v-y)<78);
    if (!near) {badges.set(id,[x,y]);continue;}
    const [otherId,other]=near, angle=Math.atan2(y-other[1],x-other[0]);
    const remaining=[...positions].filter(([key])=>key!==id && key!==otherId).map(([key,pos])=>badges.get(key)||pos);
    const target=Math.max(105,boardWidth*.055);
    let best;
    // Keep the centre of each hit target reachable in a phone's fit-to-window
    // view. Avoid moving a crowded pin over its next neighbour.
    for (const turn of [0,.48,-.48,.92,-.92,1.4,-1.4]) {
      const dx=Math.cos(angle+turn), dy=Math.sin(angle+turn);
      const offset=target/(2*Math.max(Math.abs(dx),Math.abs(dy)));
      const a=shift([x,y],dx*offset,dy*offset), b=shift(other,-dx*offset,-dy*offset);
      const clearance=Math.min(distance(a,b),...remaining.flatMap(p=>[distance(a,p),distance(b,p)]));
      if (!best || clearance>best.clearance) best={a,b,clearance};
      if (clearance>=target) break;
    }
    badges.set(id,best.a);badges.set(otherId,best.b);
  }
  return badges;
}
function accessBadgeScales(sheet,mapUnitsPerPixel) {
  const anchors=sheet.points.map(p=>({id:p.id,pos:pixel(sheet,p.world.x,p.world.z)}));
  const positions=[...sheet.badges].map(([id,pos])=>({id,pos}));
  const scales=new Map();
  for(const {id,pos:[x,y]} of positions) {
    let clearance=Infinity;
    for(const other of positions) if(other.id!==id) clearance=Math.min(clearance,
      Math.hypot(x-other.pos[0],y-other.pos[1])/86);
    // A displaced marker's leader must still point to an uncovered landing.
    for(const other of anchors) if(other.id!==id) clearance=Math.min(clearance,
      Math.hypot(x-other.pos[0],y-other.pos[1])/48);
    const margin=Math.min((x-sheet.x)/36,(sheet.x+sheet.w-x)/36,
      (y-sheet.y-92)/36,(sheet.y+sheet.h-y)/45);
    // Let an edge badge use a few pixels of frame in the fit view. A nearby
    // native landing or another badge always takes precedence over this margin.
    scales.set(id,Math.max(1,Math.min(6.5,mapUnitsPerPixel*.36,clearance,Math.max(2.6,margin))));
  }
  return scales;
}
function pinHitArea(node,badgeWidth,badgeHeight,width,height) {
  node.style.setProperty('--stitch-pin-width',100*badgeWidth/width+'%');
  node.style.setProperty('--stitch-pin-height',100*badgeHeight/height+'%');
}
function appendLegendPoint(list,point,lang,en) {
  const li=document.createElement('li'),entry=document.createElement('a'),num=document.createElement('b');
  entry.href=mapUrl(point.layer,lang,point.id);entry.dataset.location=point.id;entry.dataset.kind=point.kind;
  num.textContent=point.index;num.style.backgroundColor=pointColor(point);entry.append(legendGlyph(point),num,' '+pointName(point,en));
  const addr=document.createElement('small');addr.textContent=address(point,en);
  entry.append(addr);li.append(entry);
  const note=routeNote(point,en);
  if (note) {
    const detail=document.createElement(point.other?'a':'span');
    if (point.other) {detail.href=mapUrl(point.other.layer,lang,point.other.id);detail.dataset.destination=point.other.id;}
    else detail.className='stitch-route-note';
    detail.textContent=note;li.append(detail);
  }
  list.append(li);
}
function pointLink(links,sheet,point,pos,width,height,lang,en) {
  const pin=document.createElement('a'),[nativeX,nativeY]=pixel(sheet,point.world.x,point.world.z);
  pin.href=mapUrl(point.layer,lang,point.id);pin.dataset.point=point.id;pin.dataset.kind=point.kind;
  pin.dataset.nativeX=String(nativeX);pin.dataset.nativeY=String(nativeY);
  if (Object.hasOwn(colors,point.kind)) {
    const scale=sheet.badgeScales.get(point.id);
    pin.dataset.badgeRadius=String(32*scale);
    pinHitArea(pin,72*scale,90*scale,width,height);
  } else {
    pinHitArea(pin,36*sheet.extraBadgeScale,54*sheet.extraBadgeScale,width,height);
  }
  pin.ariaLabel=point.index+' · '+pointName(point,en);pin.title=pin.ariaLabel;
  pin.style.left=100*pos[0]/width+'%';pin.style.top=100*pos[1]/height+'%';links.append(pin);
}
function showCluster(legend,list,cluster,trigger,lang,en) {
  list.querySelector('.stitch-cluster-list')?.remove();
  const host=document.createElement('li');host.className='stitch-cluster-list';
  const close=document.createElement('button');close.type='button';close.textContent=tr(en,'收起这组点位','Close nearby points');
  close.onclick=()=>{host.remove();trigger.focus({preventScroll:true});};
  host.append(close);
  for (const point of cluster.points) {
    const entry=document.createElement('a');entry.href=mapUrl(point.layer,lang,point.id);entry.dataset.clusterPoint=point.id;
    entry.append(legendGlyph(point),point.index+' · '+pointName(point,en));host.append(entry);
  }
  list.prepend(host);legend.open=true;close.focus({preventScroll:true});host.scrollIntoView({block:'nearest'});
}
export async function loadFloorSheet({floor,readAtlas,readPoints,readLabels,isLayerVisible=()=>true}) {
  floor=Number(floor);
  const layout=getStitchLayout(floor);
  if (!layout) throw RangeError('Unknown floor '+floor);
  const {width,height,panels}=layout;
  const [atlas,points,labels]=await Promise.all([readAtlas(),readPoints(),readLabels(),mapSymbols.ready]);
  const access=numberAccess(points), counters=new Map();
  const extra=points.filter(p=>!Object.hasOwn(colors,p.kind)).sort((a,b)=>a.layer.localeCompare(b.layer)||a.id.localeCompare(b.id)).map(p=>{
    const code=styleFor(p.kind)[0], number=(counters.get(code)||0)+1;
    counters.set(code,number);return {...p,index:code+number};
  });
  const sheets=await Promise.all(panels.map(async panel=>{
    const layer=atlas.layers.find(item=>item.id===panel.id);
    const stops=access.filter(p=>p.layer===layer.id && (!panel.inset || p.other?.floor===floor));
    const [base,relief]=await Promise.all([image(layer.image),image(layer.image.replace('/layer','/relief/layer'))]);
    if (base.naturalWidth!==layer.width || base.naturalHeight!==layer.height ||
       relief.naturalWidth!==layer.width || relief.naturalHeight!==layer.height) throw Error('Minimap dimensions '+layer.id);
    const crop=cropFor(panel,layer,stops),[cx,cy,cw,ch]=crop;
    const areas=panel.inset ? [] : labels.floors[floor].filter(({position:[x,y,z]})=>y/1.5>=layer.minY && y/1.5<=layer.maxY &&
      Math.abs(-x-layer.centerX)*layer.scale<=layer.width/2 && Math.abs(z-layer.centerZ)*layer.scale<=layer.height/2);
    const extras=panel.inset?[]:extra.filter(p=>p.layer===layer.id);
    const sheet={...panel,layer,base,relief,crop,points:stops,extras,areas,
      ox:panel.x+Math.round((panel.w-cw)/2)-cx,oy:panel.y+92+Math.round((panel.h-92-ch)/2)-cy};
    return sheet;
  }));
  let scale=1, filters, resize, applySelection, stopNavigation, redrawTimer, visibilityListener;
  let ui=null,allLayers=false;
  const activeSheets=()=>sheets.filter(s=>allLayers||(s.inset?isLayerVisible('layer01-4'):isLayerVisible(s.id)));
  const candidates=sheets.flatMap(s=>[...s.points,...s.extras]);
  const visiblePoint=p=>!window.DUKEPointVisibility.hidden('darkwater').has(p.id);
  function destroy() {
    ui?.();ui=null;allLayers=false;
    window.removeEventListener('mapvisibilitychange',visibilityListener);
    resize?.disconnect();resize=null;filters?.destroy();filters=null;applySelection=null;
    stopNavigation?.();stopNavigation=null;clearTimeout(redrawTimer);scale=1;
  }
  function show(getLanguage) {
    const dialog=$('energy-stitch'),canvas=$('stitch-canvas'),scroll=$('stitch-scroll'),board=$('stitch-board');
    const zoomIn=$('stitch-zoom'),zoomOut=$('stitch-zoom-out'),fit=$('stitch-fit');
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    scroll.style.setProperty('--sheet-ratio',String(width/height));
    const showPins=$('stitch-pins'), save=$('stitch-save'), status=$('stitch-status'), legend=$('stitch-legend');
    let lastWidth=0,gestureActive=false,selected=null,current=[];
    ui?.();
    const controls=dialog.querySelector('.stitch-controls'), linksHost=$('stitch-links');
    const life=new AbortController(), signal=life.signal;
    const en=getLanguage()==='en', t=(zh,eng)=>tr(en,zh,eng);
    const layerSwitch=document.createElement('button');
    layerSwitch.type='button';layerSwitch.id='sheet-follow';save.before(layerSwitch);
    const panel=document.createElement('div');panel.id='sheet-lift';panel.hidden=true;
    controls.append(panel);
    const tools=mountSheetInk({board,controls,save,sheets:activeSheets,width,height,en,onEdit:()=>focusLift(null)});
    ui=()=>{life.abort();panel.remove();layerSwitch.remove();tools.destroy();};
    function updateFilter(){
      const total=sheets.filter(s=>!s.inset).length;
      const count=sheets.filter(s=>!s.inset&&isLayerVisible(s.id)).length;
      layerSwitch.hidden=count===total;
      layerSwitch.textContent=allLayers?t('跟随图层','Match 3D'):t('显示全部分图','Show all maps')+' · '+count+'/'+total;
      layerSwitch.setAttribute('aria-pressed',String(allLayers));
    }
    layerSwitch.onclick=()=>{allLayers=!allLayers;refresh();tools.sync();focusVisible();};
    window.addEventListener('darkwaterlayerschange',()=>{allLayers=false;refresh();tools.sync();},{signal});
    function paintBoard(){
      drawBoard(canvas.getContext('2d'),current,en,showPins.checked&&current.some(s=>s.matches.length),layout,floor,selected);
    }
    function focusLift(id,redraw=true){
      const p=id&&showPins.checked&&current.flatMap(s=>s.points).find(p=>p.id===id);
      selected=p?p.id:null;
      panel.hidden=!p;panel.replaceChildren();
      if(p){
        const title=document.createElement('strong');title.textContent=p.index+' · '+pointName(p,en);
        title.style.color=pointColor(p);panel.append(title);
        const note=document.createElement('span');
        note.textContent=routeNote(p,en);panel.append(note);
        const link=(label,dest)=>{
          const a=document.createElement('a');a.textContent=label;
          a.href=mapUrl(dest.layer,getLanguage(),dest.id);panel.append(a);
        };
        link(t('3D 定位','Locate in 3D'),p);
        if(p.other)link(p.canDepart===false?t('查看出发点','View departure'):t('查看另一端','Other stop'),p.other);
        const clear=document.createElement('button');clear.type='button';clear.textContent='×';
        clear.ariaLabel=t('取消高亮','Clear highlight');
        clear.onclick=()=>{focusLift(null);scroll.focus({preventScroll:true});};
        panel.append(clear);
      }
      if(redraw)paintBoard();
    }
    linksHost.addEventListener('click',e=>{
      const pin=e.target.closest('a[data-kind="elevator"]');
      if(!pin||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.defaultPrevented)return;
      e.preventDefault();tools.collapse();focusLift(selected===pin.dataset.point?null:pin.dataset.point);
    },{signal});
    function layoutMarkers(displayWidth) {
      const unitsPerPixel=width/displayWidth, threshold=Math.max(45,Math.min(410,unitsPerPixel*25));
      return activeSheets().map(full=>{
        const points=full.points.filter(filters.matches).map(p=>p.other && (!visiblePoint(p.other)||(!allLayers&&p.other.floor===floor&&!isLayerVisible(p.other.layer)))
          ? {...p,other:null,partnerHidden:true} : p);
        const extras=full.extras.filter(filters.matches);
        const sheet={...full,points,extras,matches:[...points,...extras],extraBadgeScale:Math.max(.85,Math.min(5.5,threshold/70))};
        sheet.badges=placeBadges(sheet,width);
        sheet.badgeScales=accessBadgeScales(sheet,unitsPerPixel);
        sheet.clusters=groupExtraPins(sheet,threshold);
        return sheet;
      });
    }
    function refresh(geometryOnly=false) {
      const lang=getLanguage(), en=lang==='en';
      const links=$('stitch-links'),list=legend.querySelector('ol');
      scroll.hidden=false;
      lastWidth=Math.round(canvas.getBoundingClientRect().width)||width;
      const visibleSheets=layoutMarkers(lastWidth);
      const count=visibleSheets.reduce((n,s)=>n+s.matches.length,0), grouped=count>detailedLegendLimit;
      links.replaceChildren();
      if(geometryOnly)list.querySelector('.stitch-cluster-list')?.remove();
      else list.replaceChildren();
      current=visibleSheets;updateFilter();
      if(!geometryOnly)focusLift(selected,false);
      paintBoard();
      for (const s of visibleSheets) {
        const a=document.createElement('a');a.href=mapUrl(s.id,lang);a.dataset.layer=s.id;
        if (s.inset) a.dataset.inset='true';
        a.ariaLabel=s.inset ? tr(en,'打开实验层分图 ','Open Laboratory map ')+s.id.slice(-1) : tr(en,'打开分图 ','Open map ')+s.id.slice(-1);
        if(!s.inset)a.title=a.ariaLabel=submapLabel(s.id,en);
        a.style.cssText='left:'+100*s.x/width+'%;top:'+100*s.y/height+'%;width:'+100*s.w/width+'%;height:'+100*s.h/height+'%';
        links.append(a);
        if(!showPins.checked)continue;
        for (const cluster of s.clusters) {
          if (cluster.points.length===1) {pointLink(links,s,cluster.points[0],cluster.badge,width,height,lang,en);continue;}
          const pin=document.createElement('button');pin.type='button';pin.dataset.cluster=cluster.points[0].id;
          pinHitArea(pin,(cluster.representatives.length===1?36:58)*s.extraBadgeScale,54*s.extraBadgeScale,width,height);
          pin.dataset.size=String(cluster.points.length);pin.style.left=cluster.badge[0]*100/width+'%';pin.style.top=cluster.badge[1]*100/height+'%';
          pin.ariaLabel=pin.title=tr(en,'附近 '+cluster.points.length+' 个点位',cluster.points.length+' nearby points');
          pin.onclick=()=>showCluster(legend,list,cluster,pin,lang,en);links.append(pin);
        }
        for(const point of s.points)pointLink(links,s,point,s.badges.get(point.id),width,height,lang,en);
        if(geometryOnly)continue;
        const buckets=new Map();
        for(const point of s.matches) {
          if (!grouped) {appendLegendPoint(list,point,lang,en);continue;}
          if (!buckets.has(point.kind)) buckets.set(point.kind,[]);
          buckets.get(point.kind).push(point);
        }
        for (const [kind,members] of buckets) {
          const item=document.createElement('li'), details=document.createElement('details'),summary=document.createElement('summary'),entries=document.createElement('ol');
          item.className='stitch-group';summary.textContent=address(members[0],en)+' · '+groupName(kind,en)+' ('+members.length+')';
          details.append(summary,entries);item.append(details);list.append(item);
          for (const p of members) appendLegendPoint(entries,p,lang,en);
        }
      }
      if (!geometryOnly && showPins.checked && !count) {
        const empty=document.createElement('li');empty.className='stitch-empty';empty.textContent=tr(en,'当前筛选没有点位','No points match this filter.');list.append(empty);
      }
      status.hidden=true; $('stitch-retry').hidden=true;scroll.hidden=false;
      dialog.querySelector('.stitch-controls').hidden=false;legend.hidden=!showPins.checked;
    }
    applySelection=()=>{showPins.checked=true;refresh();};
    if (!filters) filters=createStitchFilters({host:$('stitch-filter-options'),points:candidates,floor,getLanguage,visiblePoint,onApply:()=>applySelection?.()});
    else filters.refresh();
    window.removeEventListener('mapvisibilitychange',visibilityListener);
    visibilityListener=({detail})=>{
      if (detail && detail!=='darkwater') return;
      filters.refresh();refresh();
    };
    window.addEventListener('mapvisibilitychange',visibilityListener);
    clearTimeout(redrawTimer);resize?.disconnect();stopNavigation?.();
    function queueMarkerLayout() {
      clearTimeout(redrawTimer);
      if(gestureActive || Math.round(board.getBoundingClientRect().width)===lastWidth)return;
      // Keep links under the finger connected until the native tap/click has
      // finished. A subsequent gesture postpones this idle layout again.
      redrawTimer=setTimeout(()=>refresh(true),180);
    }
    let remainderX=0,remainderY=0;
    function scrollToPosition(x,y) {
      // Browsers round scroll offsets. Carry the fraction into the next frame
      // so slow drags and long pinch gestures keep their original anchor.
      x=Math.max(0,Math.min(scroll.scrollWidth-scroll.clientWidth,x));
      y=Math.max(0,Math.min(scroll.scrollHeight-scroll.clientHeight,y));
      scroll.scrollTo(x,y);
      remainderX=x-scroll.scrollLeft;remainderY=y-scroll.scrollTop;
    }
    function sizeBoard() {
      const fitWidth=Math.min(scroll.clientWidth,scroll.clientHeight*width/height);
      board.style.width=Math.max(1,scale*fitWidth)+'px';
      $('stitch-scale').textContent=Math.round(scale*100)+'%';
      zoomIn.disabled=scale===16;zoomOut.disabled=fit.disabled=scale===1;
      scroll.classList.toggle('zoomed',scale>1);
    }
    function zoomBy(factor,fromX,fromY,toX=fromX,toY=fromY) {
      const bounds=scroll.getBoundingClientRect(), before=board.getBoundingClientRect();
      if(!before.width || !before.height)return;
      if(fromX==null){fromX=toX=bounds.left+bounds.width/2;fromY=toY=bounds.top+bounds.height/2;}
      const u=(fromX-before.left+remainderX)/before.width,v=(fromY-before.top+remainderY)/before.height;
      const next=scale*factor;
      scale=next<=1.000001 ? 1 : Math.min(16,next);
      sizeBoard();
      const after=board.getBoundingClientRect();
      scrollToPosition(scroll.scrollLeft+after.left+u*after.width-toX,scroll.scrollTop+after.top+v*after.height-toY);
      // CSS moves the bitmap and all its hit targets together on every gesture
      // frame. Regroup dense markers once the view has settled.
      queueMarkerLayout();
    }
    const fitMap=()=>{zoomBy(1/scale);scrollToPosition(0,0);};
    zoomIn.onclick=()=>zoomBy(1.5);zoomOut.onclick=()=>zoomBy(1/1.5);fit.onclick=fitMap;
    const panBy=(x,y)=>scrollToPosition(scroll.scrollLeft+remainderX+x,scroll.scrollTop+remainderY+y);
    stopNavigation=createStitchNavigation({viewport:scroll,zoomBy,panBy,fit:fitMap,
      onGestureChange(active){gestureActive=active;queueMarkerLayout();}
    });
    resize=new ResizeObserver(()=>{if(dialog.open && !scroll.hidden)zoomBy(1);});
    resize.observe(scroll);
    // Match the height to the actual control rows, including wrapped translated labels.
    const sizeLimit=()=>{
      if(!dialog.open||scroll.hidden)return;
      if(!matchMedia('(min-width:800px)').matches){dialog.style.removeProperty('--sheet-height');return;}
      const h=dialog.getBoundingClientRect(),t=scroll.getBoundingClientRect().top-h.top;
      const room=Math.max(205,Math.min(660,Math.floor(innerHeight*.94-t-24)));
      dialog.style.setProperty('--sheet-height',room+'px');
    };
    const headSize=new ResizeObserver(sizeLimit);
    [controls,dialog.querySelector('.stitch-head'),$('stitch-help')].forEach(n=>headSize.observe(n));
    signal.addEventListener('abort',()=>{headSize.disconnect();dialog.style.removeProperty('--sheet-height');});
    window.addEventListener('resize',sizeLimit,{signal});
    showPins.onchange=()=>refresh();
    const saveFile=async ()=>{
      save.disabled=true;
      try { await download(layoutMarkers(width),getLanguage()==='en',showPins.checked,layout,floor,tools,selected); }
      catch {if(save.onclick===saveFile && dialog.open) {status.hidden=false; status.textContent=tr(getLanguage()==='en','下载失败，请重试。','Download failed. Please try again.');}}
      finally {if(save.onclick===saveFile) save.disabled=false;}
    };
    save.onclick=saveFile;save.disabled=false;
    if (legend.dataset.sheet!==String(floor)) {
      legend.open=window.matchMedia('(min-width: 800px)').matches;legend.dataset.sheet=String(floor);
      scroll.scrollTo(0,0);
    }
    scroll.hidden=false;sizeBoard();refresh();sizeLimit();sizeBoard();
    // Centre a selected slice immediately. A user can still zoom out to see its position.
    function focusVisible(){
      const list=activeSheets();
      if(list.length===sheets.length||!list.length){fitMap();return;}
      const left=Math.min(...list.map(s=>s.x)),right=Math.max(...list.map(s=>s.x+s.w));
      const top=Math.min(...list.map(s=>s.y)),bottom=Math.max(...list.map(s=>s.y+s.h));
      const ratio=Math.min(scroll.clientWidth/(right-left+48),scroll.clientHeight/(bottom-top+48));
      zoomBy(ratio*width/board.getBoundingClientRect().width);
      const r=board.getBoundingClientRect(),v=scroll.getBoundingClientRect();
      scrollToPosition(scroll.scrollLeft+r.left-v.left+(left+right)*r.width/(2*width)-v.width/2,
        scroll.scrollTop+r.top-v.top+(top+bottom)*r.height/(2*height)-v.height/2);
    }
    if(activeSheets().length!==sheets.length)focusVisible();
  }
  return {show,destroy};
}
