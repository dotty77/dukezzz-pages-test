import {createDiscReader} from './disc-visible-ocr.js?v=20261230-os-1';
import {identifyDiscFields} from './disc-visible-fields.js?v=20261231-graduation-1';
import {identifyDiscSet} from './disc-visible-sets.js?v=20261230-os-1';
import {detectVisibleEmptySlots} from './disc-visible-empty.js?v=20261230-os-1';

const text=(zh,en)=>globalThis.DUKE_I18N?.language==='en'?en:zh;
function noCards(){
  return Error(text('请打开官方养成指南里的「驱动盘详情」，让完整的盘卡出现在画面内。可分几次读取。','Open Drive Disc Details in the official Upgrade Guide. Keep entire cards in view. You can read several images.'));
}
function canvas(width,height){
  const c=document.createElement('canvas');c.width=width;c.height=height;return c;
}
function nearGray(p,i,gray,tolerance){
  return Math.max(Math.abs(p[i]-gray),Math.abs(p[i+1]-gray),Math.abs(p[i+2]-gray))<=tolerance;
}

// Both official guides draw each dark card body below a lighter header.
// Locate these surfaces first so neighboring cards and the page behind the
// dialog cannot contribute text to a slot.
function cardBoxes(source){
  const scale=Math.min(1,950/source.width,2000/source.height);
  const w=Math.max(1,Math.round(source.width*scale)),h=Math.max(1,Math.round(source.height*scale));
  const c=canvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h).data,mask=new Uint8Array(w*h),queue=new Int32Array(w*h);
  for(let i=0;i<mask.length;i++)mask[i]=nearGray(pixels,i*4,26,3)?1:0;
  const result=[];
  for(let start=0;start<mask.length;start++){
    if(!mask[start])continue;
    let head=0,tail=1,left=w,right=0,top=h,bottom=0;
    queue[0]=start;mask[start]=0;
    while(head<tail){
      const pos=queue[head++],x=pos%w,y=(pos-x)/w;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      if(x&&mask[pos-1]){mask[pos-1]=0;queue[tail++]=pos-1;}
      if(x+1<w&&mask[pos+1]){mask[pos+1]=0;queue[tail++]=pos+1;}
      if(y&&mask[pos-w]){mask[pos-w]=0;queue[tail++]=pos-w;}
      if(y+1<h&&mask[pos+w]){mask[pos+w]=0;queue[tail++]=pos+w;}
    }
    const width=right-left+1,bodyHeight=bottom-top+1;
    if(width<40||bodyHeight<38||bodyHeight/width<.34||bodyHeight/width>1.65||tail<width*bodyHeight*.4)continue;
    if(left<1||right>=w-1||bottom>=h-1)continue;
    let headerTop=top,hits=0,gaps=0;
    for(let y=top-1;y>=Math.max(0,top-width*.9);y--){
      let matches=0,margin=0;
      for(let step=1;step<=16;step++){
        const x=left+Math.round(width*(.03+step*.035));
        if(nearGray(pixels,(y*w+x)*4,42,5))matches++;
      }
      // The left padding stays the header colour even where a bold title fills
      // almost the entire text column. A captured video frame uses YUV rounding.
      for(const fraction of [.021,.028,.035,.042]){
        const x=left+Math.round(width*fraction);
        if(nearGray(pixels,(y*w+x)*4,42,7))margin++;
      }
      if(matches>=6||margin>=3){headerTop=y;hits++;gaps=0;}
      else if(++gaps>Math.max(2,Math.round(width*.025)))break;
    }
    if(headerTop<1||hits<width*.09)continue;
    result.push({left:left/scale,top:headerTop/scale,body:top/scale,right:(right+1)/scale,bottom:(bottom+1)/scale});
  }
  return result.sort((a,b)=>Math.abs(a.body-b.body)<Math.min(a.bottom-a.body,b.bottom-b.body)*.23?a.left-b.left:a.body-b.body);
}

function readableCard(source,box){
  const w=Math.round(box.right-box.left),h=Math.round(box.bottom-box.top);
  const c=canvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,Math.round(box.left),Math.round(box.top),w,h,0,0,w,h);
  const image=ctx.getImageData(0,0,w,h),pixels=image.data;
  const headerHeight=box.body-box.top;
  for(let i=0;i<w*h;i++){
    const x=i%w,y=(i-x)/w,p=i*4;
    const header=y<headerHeight;
    // Ignore the round set artwork in the header. The set is named beside it.
    const icon=header&&x>w-headerHeight*1.06;
    const light=Math.max(pixels[p],pixels[p+1],pixels[p+2]);
    const gray=icon?255:255-Math.max(0,Math.min(255,(light-(header?48:36))*1.55));
    pixels[p]=pixels[p+1]=pixels[p+2]=gray;
  }
  ctx.putImageData(image,0,0);
  const zoom=Math.min(4,Math.max(1,570/w)),pad=16;
  const out=canvas(Math.ceil(w*zoom)+2*pad,Math.ceil(h*zoom)+2*pad);
  const dst=out.getContext('2d');dst.fillStyle='#fff';dst.fillRect(0,0,out.width,out.height);
  dst.drawImage(c,pad,pad,w*zoom,h*zoom);
  return out;
}
function textLines(words){
  const rows=[];
  for(const word of words.toSorted((a,b)=>a.y0-b.y0||a.x0-b.x0)){
    const mid=(word.y0+word.y1)/2,h=word.y1-word.y0;
    const row=rows.find(r=>Math.abs(r.mid-mid)<Math.min(r.height,h)*.58);
    if(row)row.words.push(word);
    else rows.push({mid,height:h,words:[word]});
  }
  return rows.sort((a,b)=>a.mid-b.mid).map(r=>r.words.sort((a,b)=>a.x0-b.x0).map(w=>w.uncertain?w.text+'?':w.text).join(' ')
    .replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu,'').trim()).filter(Boolean);
}
function completeGrid(boxes){
  if(boxes.length!==6)return false;
  const first=boxes[0],width=first.right-first.left,height=first.bottom-first.body;
  if(!boxes.every(b=>Math.abs(b.right-b.left-width)<width*.22))return false;
  const rows=[];
  for(const box of boxes){
    let row=rows.find(r=>Math.abs(r[0].body-box.body)<height*.25);
    if(!row){row=[];rows.push(row);}row.push(box);
  }
  return rows.every(row=>row.length===rows[0].length&&row.every((b,i)=>Math.abs(b.left-rows[0][i].left)<width*.2));
}

function bands(counts,minimum=1){
  const result=[];
  for(let i=0;i<counts.length;i++){
    if(counts[i]<minimum)continue;
    const start=i;
    while(i+1<counts.length&&counts[i+1]>=minimum)i++;
    result.push([start,i+1]);
  }
  return result;
}
function middle(numbers){return numbers.sort((a,b)=>a-b)[Math.floor(numbers.length/2)];}

function fieldCrops(source,box){
  const w=Math.round(box.right-box.left),h=Math.round(box.bottom-box.top),body=Math.round(box.body-box.top);
  const card=canvas(w,h),ctx=card.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,Math.round(box.left),Math.round(box.top),w,h,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h).data;
  const light=(x,y)=>Math.max(pixels[(y*w+x)*4],pixels[(y*w+x)*4+1],pixels[(y*w+x)*4+2]);
  const rows=new Uint16Array(h);
  for(let y=body+2;y<h-2;y++)for(let x=Math.floor(w*.85);x<w-2;x++)if(light(x,y)>86)rows[y]++;
  const values=bands(rows);
  if(values.length<4||values.length>5)return null;
  const centers=values.map(([top,bottom])=>(top+bottom)/2);
  const rem=middle(centers.slice(2).map((y,i)=>(y-centers[i+1])/.24));
  if(!(rem>20&&rem<1800))return null;
  function raster(x0,y0,x1,y1,header=false){
    x0=Math.max(0,Math.floor(x0));y0=Math.max(0,Math.floor(y0));
    x1=Math.min(w,Math.ceil(x1));y1=Math.min(h,Math.ceil(y1));
    const result=canvas(Math.max(1,x1-x0+8),Math.max(1,y1-y0+8));
    const out=result.getContext('2d',{willReadFrequently:true}),data=out.createImageData(result.width,result.height);
    data.data.fill(255);
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const k=((y-y0+4)*result.width+x-x0+4)*4;
      const gray=255-Math.min(255,Math.max(0,(light(x,y)-(header?47:38))*1.85));
      data.data[k]=data.data[k+1]=data.data[k+2]=gray;
    }
    out.putImageData(data,0,0);return result;
  }
  // In both guides the level is the last line to the left of the set icon.
  const headerRows=new Uint16Array(body);
  for(let y=1;y<body;y++)for(let x=Math.floor(rem*.08);x<Math.min(w*.7,w-rem*.56);x++)if(light(x,y)>90)headerRows[y]++;
  const fragments=bands(headerRows),level=fragments.at(-1);
  if(!level||fragments.length<2)return null;
  const preceding=fragments.at(-2),titleEnd=(preceding[1]+level[0])/2;
  const title=raster(1,0,w-rem*.565,titleEnd,true);
  const levelField=raster(rem*.19,titleEnd,w*.6,body,true);
  const icon=canvas(Math.round(rem*.42),Math.round(rem*.42));
  if(icon.width>0)icon.getContext('2d').drawImage(card,w-rem*.495,rem*.043,rem*.42,rem*.42,0,0,icon.width,icon.height);
  const stats=values.map(([y0,y1],i)=>{
    const yMin=i?(centers[i-1]+centers[i])/2:body+1;
    const yMax=i+1<values.length?(centers[i]+centers[i+1])/2:Math.min(h,centers[i]+rem*.12);
    const columns=new Uint16Array(w);
    for(let y=y0;y<y1;y++)for(let x=1;x<w-1;x++)if(light(x,y)>88)columns[x]++;
    const digits=bands(columns);
    let j=digits.length-1;
    while(j>0&&digits[j][0]-digits[j-1][1]<Math.max(2,(y1-y0)*.41))j--;
    const numberStart=digits[j]?.[0]??Math.round(w*.74);
    const labelStart=i?Math.max(0,rem*.185):rem*.035;
    let labelEnd=numberStart-2;
    // Upgrade badges are filled rectangles. Their number is redundant because
    // the actual substat value determines the roll count in the game's table.
    if(i){
      const start=Math.ceil(labelStart),end=Math.floor(labelEnd);
      const top=Math.floor(yMin),bottom=Math.ceil(yMax),dw=end-start,dh=bottom-top;
      if(dw>0&&dh>0){
        const m=new Uint8Array(dw*dh),q=new Int32Array(dw*dh);
        for(let k=0;k<m.length;k++)m[k]=light(start+k%dw,top+Math.floor(k/dw))>95?1:0;
        for(let k=0;k<m.length;k++){
          if(!m[k])continue;
          let a=0,b=1,x0=dw,x1=0,cy0=dh,cy1=0;q[0]=k;m[k]=0;
          while(a<b){
            const n=q[a++],x=n%dw,y=Math.floor(n/dw);
            x0=Math.min(x,x0);x1=Math.max(x,x1);cy0=Math.min(y,cy0);cy1=Math.max(y,cy1);
            if(x&&m[n-1]){m[n-1]=0;q[b++]=n-1;}
            if(x+1<dw&&m[n+1]){m[n+1]=0;q[b++]=n+1;}
            if(y&&m[n-dw]){m[n-dw]=0;q[b++]=n-dw;}
            if(y+1<dh&&m[n+dw]){m[n+dw]=0;q[b++]=n+dw;}
          }
          const width=x1-x0+1,height=cy1-cy0+1;
          if(height>rem*.075&&height<rem*.13&&width>height*1.38&&width<rem*.36&&b/(width*height)>.65){
            labelEnd=Math.min(labelEnd,start+x0-1);
          }
        }
      }
    }
    return {name:raster(labelStart,yMin,labelEnd,yMax),value:raster(numberStart-1,y0-2,w-1,y1+2)};
  });
  return {title,level:levelField,stats,icon};
}

export async function readDiscCards(source,{lang='zh',signal,data,equipment}={}){
  signal?.throwIfAborted();
  if(!source?.width||!source.height||source.width*source.height>16000000)throw noCards();
  const boxes=cardBoxes(source);
  if(!boxes.length||boxes.length>6)throw noCards();
  const reader=await createDiscReader({lang,signal});
  try{
    const empty=await detectVisibleEmptySlots(source,boxes,{reader,signal});
    const cards=empty.map(({slot,lines})=>({slot,lines}));
    const occupiedSlots=[1,2,3,4,5,6].filter(slot=>!empty.some(card=>card.slot===slot));
    const grid=completeGrid(boxes)||(empty.length>0&&occupiedSlots.length===boxes.length);
    for(const [i,box] of boxes.entries()){
      signal?.throwIfAborted();
      const crops=fieldCrops(source,box);
      let lines;
      if(crops){
        const [fields,iconSet]=await Promise.all([
          identifyDiscFields(crops,data,equipment,lang,reader),
          identifyDiscSet(crops.icon,equipment,{signal})
        ]);
        let title=fields.title||'?';
        if(iconSet){
          const normal=s=>s.normalize('NFKC').replace(/[\s’']/g,'').toLowerCase();
          const name=title.replace(/\s*[\[【(]\s*[1-6]\s*[\]】)]\s*$/,'');
          const textSet=Object.values(equipment.discs).find(s=>[s.name,s.nameEn].some(n=>n&&normal(n)===normal(name)));
          if(textSet&&String(textSet.id)!==String(iconSet))title+=' ?';
          else{
            const marker=title.normalize('NFKC').match(/[\[【(]\s*([1-6])\s*[\]】)]/);
            const set=equipment.discs[iconSet];
            title=(lang==='en'?set.nameEn:set.name)+(marker?' ['+marker[1]+']':'');
          }
        }
        lines=[title,fields.level||'?',...fields.stats.map(s=>(s.name||'?')+' '+(s.value||'?'))];
      }else{
        const result=await reader.read(readableCard(source,box));
        lines=textLines(result.words);
      }
      const marker=lines.slice(0,3).join(' ').normalize('NFKC').match(/[\[【(]\s*([1-6])\s*[\]】)]/);
      const expected=occupiedSlots[i];
      const slot=marker?Number(marker[1]):grid?expected:null;
      if(grid&&marker&&slot!==expected)throw noCards();
      if(lines.length)cards.push({slot,lines});
    }
    if(!cards.length)throw noCards();
    return cards.sort((a,b)=>(a.slot??7)-(b.slot??7));
  }finally{reader.close();}
}
