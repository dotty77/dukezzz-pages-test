// Silhouette of the two official guides' identical empty-card PNG (module 59052,
// SHA-256 ca6f321f1288f542c2609337fde5eb3cb77e1c7fd9f4caeceb447fb295a04cbc).
const crossRows=[0xc003,0xe007,0x700e,0x381c,0x1c38,0x0e70,0x07e0,0x03c0,0x03c0,0x07e0,0x0e70,0x1c38,0x381c,0x700e,0xe007,0x4003];
const midpoint=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
const width=b=>b.right-b.left;
const height=b=>b.bottom-b.top;

function blackCards(image,w,h,medianWidth,medianHeight){
  const mask=new Uint8Array(w*h),queue=new Int32Array(w*h),p=image.data;
  for(let i=0;i<mask.length;i++)mask[i]=Math.max(p[i*4],p[i*4+1],p[i*4+2])<8&&p[i*4+3]>240;
  const result=[];
  for(let start=0;start<mask.length;start++){
    if(!mask[start])continue;
    let first=0,count=1,left=w,right=0,top=h,bottom=0;mask[start]=0;queue[0]=start;
    while(first<count){
      const i=queue[first++],x=i%w,y=(i-x)/w;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      if(x>0&&mask[i-1]){queue[count++]=i-1;mask[i-1]=0;}
      if(x+1<w&&mask[i+1]){queue[count++]=i+1;mask[i+1]=0;}
      if(y>0&&mask[i-w]){queue[count++]=i-w;mask[i-w]=0;}
      if(y+1<h&&mask[i+w]){queue[count++]=i+w;mask[i+w]=0;}
    }
    const cw=right-left+1,ch=bottom-top+1;
    if(left<2||right>w-3||top<2||bottom>h-3)continue;
    if(Math.abs(cw/medianWidth-1)>.14||Math.abs(ch/medianHeight-1)>.22||count<cw*ch*.84)continue;
    result.push({left,top,right:right+1,bottom:bottom+1});
  }
  return result;
}

function crossMatch(p,w,box){
  const cw=width(box),ch=height(box),middleX=(box.left+box.right)/2,middleY=(box.top+box.bottom)/2;
  let best=null;
  for(let size=Math.max(12,Math.round(ch*.15));size<=Math.min(cw*.46,ch*.35);size+=1){
    for(let dy=-.30;dy<=.01;dy+=.05)for(const dx of [-1,0,1]){
      const cx=middleX+dx,cy=middleY+dy*size;
      let loss=0,wrong=0;
      for(let y=0;y<16;y++)for(let x=0;x<16;x++){
        const px=Math.floor(cx+((x+.5)/16-.5)*size),py=Math.floor(cy+((y+.5)/16-.5)*size);
        const i=4*(py*w+px),expected=crossRows[y]&(1<<x)?41:0;
        const dev=Math.max(Math.abs(p[i]-expected),Math.abs(p[i+1]-expected),Math.abs(p[i+2]-expected));
        loss+=Math.min(dev,80);
        if(dev>20)wrong++;
      }
      if(wrong>16||loss/256>4.8)continue;
      if(!best||loss<best.loss)best={loss,size,cx,cy};
    }
  }
  return best;
}

function orderedGrid(boxes){
  if(boxes.length!==6)return null;
  const mw=midpoint(boxes.map(width)),mh=midpoint(boxes.map(height));
  const rows=[];
  for(const box of [...boxes].sort((a,b)=>a.top-b.top)){
    if(Math.abs(width(box)/mw-1)>.15||Math.abs(height(box)/mh-1)>.22)return null;
    let row=rows.find(r=>Math.abs(r[0].top-box.top)<mh*.15);
    if(!row){row=[];rows.push(row);}
    row.push(box);
  }
  for(const row of rows)row.sort((a,b)=>a.left-b.left);
  for(let r=0;r<rows.length;r++){
    const row=rows[r];
    if(row.length!==rows[0].length)return null;
    if(r){
      const gap=row[0].top-rows[r-1][0].bottom;
      if(gap< -mh*.02||gap>mh*.18)return null;
    }
    for(let c=0;c<row.length;c++){
      if(Math.abs(row[c].left-rows[0][c].left)>mw*.10)return null;
      if(c){
        const gap=row[c].left-row[c-1].right;
        if(gap< -mw*.02||gap>mw*.18)return null;
      }
    }
  }
  return rows.flat();
}

async function checkLabel(source,p,w,box,cross,scale,reader){
  let left=box.right,top=box.bottom,right=-1,bottom=-1;
  for(let y=box.top+3;y<box.bottom-3;y++)for(let x=box.left+3;x<box.right-3;x++){
    if(x<box.left+6&&y<box.top+6)continue;
    const i=(y*w+x)*4,b=Math.max(p[i],p[i+1],p[i+2]);
    if(b<=70)continue;
    if(Math.abs(x-cross.cx)>cross.size*1.45||y<cross.cy+cross.size*.53||y>cross.cy+cross.size*1.45)return false;
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  // The current official English and Chinese localization files define "empty"
  // as the empty string. Some clients supply a translated fallback.
  if(right<left)return true;
  if(!reader?.readLine)return false;
  const srcX=Math.max(0,(left-2)/scale),srcY=Math.max(0,(top-2)/scale);
  const srcW=(right-left+5)/scale,srcH=(bottom-top+5)/scale;
  const crop=document.createElement('canvas');crop.height=60;crop.width=Math.ceil(srcW/srcH*48)+12;
  const ctx=crop.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,crop.width,crop.height);
  ctx.filter='invert(1) contrast(3)';ctx.drawImage(source,srcX,srcY,srcW,srcH,6,6,crop.width-12,48);
  const read=await reader.readLine(crop,{mode:7});
  return read.confidence>=60&&/^(空|未装备|暂无|empty|unequipped|none|not equipped)$/i.test(read.text.trim());
}

/** Identify actual blank-card surfaces only when all six positions form one grid. */
export async function detectVisibleEmptySlots(source,boxes,{reader,signal}={}){
  signal?.throwIfAborted();
  if(!source?.width||!source.height||!Array.isArray(boxes)||![4,5].includes(boxes.length))return [];
  const scale=Math.min(1,950/source.width,2000/source.height);
  const preview=document.createElement('canvas');preview.width=Math.round(source.width*scale);preview.height=Math.round(source.height*scale);
  if(!preview.width||!preview.height)return [];
  const ctx=preview.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,preview.width,preview.height);
  const image=ctx.getImageData(0,0,preview.width,preview.height),p=image.data;
  const occupied=boxes.map(b=>({left:b.left*scale,top:b.top*scale,right:b.right*scale,bottom:b.bottom*scale}));
  const mw=midpoint(occupied.map(width)),mh=midpoint(occupied.map(height));
  const candidates=blackCards(image,preview.width,preview.height,mw,mh);
  const empty=[];
  for(const box of candidates){
    signal?.throwIfAborted();
    const cross=crossMatch(p,preview.width,box);
    if(cross&&await checkLabel(source,p,preview.width,box,cross,scale,reader))empty.push(box);
  }
  const grid=orderedGrid([...occupied,...empty]);
  if(!grid)return [];
  return grid.flatMap((b,i)=>empty.includes(b)?[{slot:i+1,box:{left:b.left/scale,top:b.top/scale,right:b.right/scale,bottom:b.bottom/scale},lines:['空']}]:[]);
}
