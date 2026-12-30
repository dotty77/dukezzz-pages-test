import {printArt} from './jacket-art.js?v=20261231-reel-1';

const ink='#10101a', paper='#f9f7ec', pad=n=>String(n+1).padStart(2,'0');
const stock=['#00e4f7','#ffae35','#ff4c65','#91abff','#be97ff','#72f495','#ff8657','#fbd663','#fd88ce'];
const stamp=['EXPLORE','COLLECT','ARCHIVE','ON AIR','STUDIO','TIMELINE','TRAINING','FORTUNE','SIGNAL'];
const rnd = seed => ()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
function board(width,height){
  const c=document.createElement('canvas');
  c.width=width;c.height=height;
  const x=c.getContext('2d');
  const rect=(l,t,w,h,col)=>{x.fillStyle=col;x.fillRect(l,t,w,h)};
  function type(str,l,t,size,col,max=1e4,family='"Arial Black",Arial,sans-serif',weight='900'){
    x.font=weight+' '+size+'px '+family;
    x.fillStyle=col;x.fillText(str,l,t,max);
  }
  function ring(l,t,r,col,width,fill){
    x.beginPath();x.arc(l,t,r,0,Math.PI*2);
    if(fill){x.fillStyle=fill;x.fill();}
    if(width){x.strokeStyle=col;x.lineWidth=width;x.stroke();}
  }
  const path=(d,col,width=0)=>{
    if(width){x.strokeStyle=col;x.lineWidth=width;x.stroke(new Path2D(d));}
    else{x.fillStyle=col;x.fill(new Path2D(d));}
  };
  const bar=(l,t,w,h,col)=>{
    const roll=rnd(413);
    for(let i=0;i<w;){const a=1+Math.floor(5*roll());rect(l+i,t,a,h,col);i+=a+1+Math.floor(4*roll())}
  };
  return {c,x,rect,type,ring,path,bar};
}

// Graphic print on the slipcase. A separate canvas for each face keeps the
// edges sharp even while the paper sleeve turns around its long axis.
function cover(i){
  const {c,x,rect,type,ring,path,bar}=board(600,1080);
  const tone=stock[i],roll=rnd(i+179);
  rect(0,0,600,1080,ink);
  rect(8,10,584,665,tone);
  const grad=x.createLinearGradient(50,0,520,690);
  grad.addColorStop(0,'#ffffff7a');grad.addColorStop(.45,'#ffffff00');grad.addColorStop(1,'#08123047');
  rect(8,10,584,665,grad);
  x.save();x.beginPath();x.rect(8,10,584,665);x.clip();
  // Silk-screened contour lines and connected stations.
  x.translate(308,338);x.rotate(-.24+i*.76);
  for(let j=0;j<21;j++){
    x.beginPath();
    for(let a=0;a<6.3;a+=.027){
      const r=(74+j*24)*(1+.25*Math.sin(3*a+j*.09)+.09*Math.cos(5*a-.4));
      x.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    x.closePath();x.lineWidth=1.7;x.strokeStyle='#00334133';x.stroke();
  }
  for(let j=0;j<3;j++){
    x.save();x.rotate(j*Math.PI*.65);
    path('M-14 -22C-110 -118 -83 -178 -170 -198S-262 -266 -329 -271L-540 -410 M-164 -196Q-235 -137 -273 -102T-461 -60 M8 32Q70 117 40 166T73 304L254 465',paper,6);
    for(const [a,b,r] of [[-168,-198,26],[-270,-106,14],[45,158,13],[-86,-122,8]])ring(a,b,r,paper,6,tone);
    x.restore();
  }
  for(let r of [85,99])ring(0,0,r,paper,4);
  ring(0,0,58,ink,0,ink);
  x.rotate(.24-i*.76);
  path('M-39 30L0 -44L38 30L0 10Z',paper);
  path('M-11 19L0 43L11 19L0 25Z',tone);
  x.restore();
  for(let y=15;y<652;y+=9)for(let l=14;l<590;l+=9){
    const r=2.6*Math.max(0,1-(l+y*.58)/360,1-((600-l)+(660-y)*.5)/230);
    if(r>.3)ring(l,y,r,'',0,'#07102a62');
  }
  rect(38,0,140,166,ink);
  rect(46,4,124,124,paper);
  type(pad(i),49,104,107,ink,114,'Impact,"Arial Black",sans-serif');
  type('D U K E',59,154,21,paper,105);
  rect(490,33,78,39,ink);
  type('VHS',498,63,28,paper,65);
  type('STEREO',495,94,15,ink,70);
  bar(47,597,145,40,ink);
  x.save();x.translate(354,543);x.rotate(-.05);
  path('M0 0H232L215 69H-20Z',ink);
  type('Vol. '+pad(i),14,49,51,paper,173,'"Segoe Script", Georgia, serif','italic bold');
  x.restore();
  rect(8,670,584,75,ink);
  type('DUKE',25,729,61,paper,217,'"Arial Black",Arial,sans-serif','italic 900');
  path('M236 688L264 688 274 706 249 728H221L246 706ZM273 688L301 688 311 706 286 728H258L283 706Z',tone);
  x.textAlign='right';type(stamp[i],570,725,39,tone,236);x.textAlign='left';
  x.save();x.beginPath();x.rect(8,745,584,290);x.clip();x.translate(0,735);
  printArt(x,i);x.restore();
  type('PROXY OS    /    VIDEO ARCHIVE',24,1064,19,paper,427);
  type('SP   120',488,1064,18,paper,90);
  // Printed grain and the plastic fold along the edge.
  for(let n=0;n<15000;n++)rect(roll()*600,roll()*1080,1.5,1.5,n%2?'#ffffff27':'#00000022');
  rect(12,10,4,1026,'#fff6');rect(17,10,2,1026,'#10102038');
  return c;
}
function spine(i,label){
  const {c,x,rect,type,ring,path,bar}=board(132,860);
  const pale=[0,2,5,7].includes(i);
  const bg=pale?'#d4d2ca':'#22212a',fg=pale?ink:'#eae9dc';
  rect(0,0,132,860,'#090914');rect(6,8,120,844,bg);
  ring(65,69,30,fg,4);
  path('M46 82L65 44L86 82L65 72Z',fg);
  rect(19,114,94,3,fg);
  x.save();x.translate(40,140);x.rotate(Math.PI/2);
  type(label.toUpperCase(),0,0,64,fg,443,'"Arial Black",Arial,sans-serif','italic 900');
  type('DUKE    //    PROXY OS',4,23,15,fg,282);x.restore();
  bar(25,612,78,29,fg);
  path('M6 702L126 649V668L6 721ZM6 730L126 677V684L6 737Z',fg);
  type(pad(i),20,811,76,fg,90);
  rect(3,2,3,850,'#ffffff3f');rect(122,0,7,860,'#06071482');
  return c;
}
function cassette(){
  const {c,x,rect,type,ring,path}=board(600,1080);
  rect(0,0,600,1080,'#0a0a11');rect(12,14,568,1052,'#24242c');
  for(let a=0;a<88;a++)rect(25,a*12+16,470,4,'#111117');
  rect(510,12,6,1056,'#0d0c17');rect(552,0,14,1080,'#080913');
  for(let y of [45,1035])for(let l of [50,515]){
    ring(l,y,14,'#06060d',5,'#676675');rect(l-10,y-2,20,4,ink);rect(l-2,y-10,4,20,ink);
  }
  for(let y of [268,812]){
    ring(264,y,217,'#0b0c14',10,'#101019');
    for(let r=136;r<208;r+=6)ring(264,y,r,'#ffffff11',1);
    ring(264,y,115,'#272632',12,'#efeee5');
    ring(264,y,83,'#979797',4,'#16141a');
    x.save();x.translate(264,y);
    for(let j=0;j<6;j++){x.rotate(Math.PI/3);rect(-11,-86,22,34,paper)}
    x.restore();
    path('M58 '+(y-126)+'l386 54 -18 50 -375 -62Z','#ffffff18');
  }
  rect(35,488,443,105,paper);type('DUKE   /   PLAY',59,559,48,ink,396);
  return c;
}

// This is an alternate renderer for the existing shelf controller. Only
// #reel owns navigation and focus. The printed copies in the arc are hit targets.
export function createShelf(stage,initial,reduced,count,tapes){
  let current=initial,first=true,playing=false,endTimer,shown=false;
  const wrap=k=>(k%count+count)%count;
  const root=document.documentElement;
  const library=stage.parentElement;
  const el=(tag,cls,parent)=>{
    const node=document.createElement(tag);node.className=cls;parent.append(node);return node;
  };
  const bg=el('div','cut-background',stage);
  const lettering=el('div','cut-lettering',bg);
  const ns='http://www.w3.org/2000/svg';
  const billboard=document.createElementNS(ns,'svg');
  billboard.setAttribute('viewBox','0 0 1400 440');
  billboard.setAttribute('preserveAspectRatio','none');
  const title=document.createElementNS(ns,'text');
  for(const [k,v] of Object.entries({x:16,y:421,textLength:1368,lengthAdjust:'spacingAndGlyphs'}))title.setAttribute(k,v);
  billboard.append(title);lettering.append(billboard);
  const arc=el('div','cut-arc',stage);
  const labels=tapes.map((t,i)=>spine(i,t[2]));
  const row=Array.from({length:count*2-1},(_,j)=>{
    const node=el('div','cut-slot',arc);
    const shell=el('div','cut-shell',node);
    el('i','cut-depth',shell);
    const face=el('div','cut-spine',shell);
    const print=el('canvas','',face);
    print.width=132;print.height=860;
    return {node,face,print,at:j-count+1};
  });
  const center=el('div','cut-hero',stage);
  const pivot=el('div','cut-pivot',center);
  const box=el('div','cut-box',pivot);
  const front=el('div','cut-front',box);
  const side=el('div','cut-edge',box);
  const edge=el('div','cut-rim',box);
  const back=el('div','cut-back',box);
  const covers=new Map();
  back.append(cassette());
  const flash=el('div','cut-wipe',stage);
  const emblem=el('div','cut-end',flash);
  const words=[el('b','',emblem),el('b','',emblem)];
  const logo=document.querySelector('#home svg').cloneNode(true);
  logo.removeAttribute('id');emblem.append(logo);
  const replay=el('button','tool-btn cut-replay',document.querySelector('.meta'));
  const icon=document.createElementNS(ns,'svg');icon.setAttribute('viewBox','0 0 24 24');
  const arrow=document.createElementNS(ns,'path');arrow.setAttribute('d','M3 4v6h6M3 10a9 9 0 1 1 1.4 7.5');
  icon.classList.add('ico');icon.append(arrow);replay.append(icon);
  const caption=el('b','',replay);
  function localize(){
    const en=root.lang==='en';
    caption.textContent=playing?(en?'Skip':'跳过'):(en?'Replay':'重播动效');
    replay.title=caption.textContent+(playing?' · Esc':(en?' · 7 s':' · 7 秒'));
    replay.setAttribute('aria-label',replay.title);
  }
  function draw(k){
    const i=wrap(k);
    const name=tapes[i][3].toUpperCase();
    title.textContent=name;
    const split=name.indexOf(' ');
    words[0].textContent=name.slice(0,split);words[1].textContent=name.slice(split+1);
    for(const word of words)word.style.setProperty('--letters',Math.max(5,word.textContent.length));
    library.style.setProperty('--accent',stock[i]);
    flash.dataset.tool=tapes[i][0];
    if(!covers.has(i))covers.set(i,cover(i));
    const canvas=covers.get(i);
    canvas.dataset.tape=pad(i);
    front.replaceChildren(canvas);
    side.append(labels[i]);
    edge.textContent='DUKE   //   '+pad(i)+'   '+name;
    // Recycle only at the far ends so the neighbouring cases track a scroll.
    for(const slot of row){
      const radius=count-1;
      const size=row.length;
      const d=((slot.at-k+radius)%size+size)%size-radius;
      const j=wrap(k+d);
      const {node,print}=slot;
      node.dataset.distance=d;
      const recycled=slot.at!==k+d;
      slot.at=k+d;
      if(recycled)node.style.transition='none';
      if(slot.index!==j){
        print.getContext('2d').drawImage(labels[j],0,0);
        slot.index=j;
      }
      node.style.setProperty('--d',d);
      node.style.setProperty('--a',Math.abs(d));
      node.style.zIndex=count-Math.abs(d);
    }
    if(row.some(({node})=>node.style.transition)){
      void arc.offsetWidth;
      row.forEach(({node})=>node.style.transition='');
    }
    current=k;
  }
  function stop(){
    clearTimeout(endTimer);
    playing=false;
    localize();
    library.classList.remove('cut-intro','cut-full','cut-out');
  }
  function start(full){
    stop();
    if(reduced)return;
    playing=full;localize();tilt();
    box.getAnimations().forEach(a=>a.cancel());
    void stage.offsetWidth;
    library.classList.add('cut-intro');
    if(full)library.classList.add('cut-full');
    endTimer=setTimeout(stop,full?7000:1500);
  }
  function tilt(x,y){
    if(!shown||reduced||playing||x==null){
      pivot.style.transform='';return;
    }
    const dx=x/innerWidth-.5,dy=y/innerHeight-.44;
    pivot.style.transform='rotateX('+(-dy*12)+'deg) rotateY('+(dx*15)+'deg)';
  }
  replay.onclick=()=>{if(playing)stop();else if(shown&&!reduced)start(true);};
  function interrupt(e){
    if(replay.contains(e.target))return;
    if(playing){
      e.preventDefault();
      e.stopPropagation();
      stop();
    }else if(library.classList.contains('cut-intro'))stop();
  }
  document.addEventListener('pointerdown',interrupt,true);
  document.addEventListener('keydown',e=>{
    if(playing && !['Enter',' '].includes(e.key))stop();
  },true);
  return {
    show(k){
      stop();shown=true;localize();draw(k);tilt();
      if(first){
        first=false;
        const url=new URL(location.href);
        const auto=url.searchParams.get('replay')==='1';
        if(auto){
          // The full cut is a one-time entry. Returning from a tool should
          // immediately restore the selected tape, even without bfcache.
          url.searchParams.delete('replay');
          history.replaceState(history.state,'',url);
        }
        start(auto);
      }
    },
    hide(){stop();shown=false;},
    refresh(){localize();},
    motion(value){reduced=value;stop();tilt();box.getAnimations().forEach(a=>a.cancel());},
    select(k){
      stop();
      draw(k);
      tilt();
      if(reduced)return;
      box.getAnimations().forEach(a=>a.cancel());
      box.animate([
        {transform:'translate(-18%,5%) scale(.66) rotateZ(0deg) rotateY(88deg)'},
        {transform:'translateY(-2%) scale(1.035) rotateZ(-26deg) rotateY(11deg)',offset:.72},
        {transform:getComputedStyle(box).transform}
      ],{duration:440,easing:'cubic-bezier(.18,.68,.18,1)'});
    },
    pick(x,y){
      const hit=document.elementFromPoint(x,y);
      if(center.contains(hit))return current;
      const slot=hit?.closest('.cut-slot');
      return slot?current+Number(slot.dataset.distance):null;
    },
    tilt,
    approachTape(){
      stop();tilt();
      box.getAnimations().forEach(a=>a.cancel());
      library.classList.add('cut-out');
      return 820;
    }
  };
}
