// These are the same client portraits and item icons as the directory and planners.
// Coordinates frame the original art within the 800 x 600 printed label.
const agent=(id,...crop)=>['agent-portraits/agent-'+id+'.webp',...crop];
const boo=(id,...crop)=>['tuning/bangboo-'+id+'.webp',...crop];
const disc=(id,...crop)=>['agent-equipment/disc-'+id+'.webp',...crop];
const labels=[
  ['EXPLORE','#476aff',[
    agent(1241,453,-10,1780),boo(53003,665,323,320)]],
  ['COLLECT','#f59725',[
    ['items/v33/4360119.webp',353,99,416,-12],
    ['auction/BangkovGoldenBangboo_1Big.png',577,79,480,10]]],
  ['AGENTS','#5a70d5',[agent(1091,504,-22,1650)]],
  ['SIGNAL','#8593ea',[
    agent(1601,425,-110,1830),['tuning/wallet-encryptedTapes.webp',675,348,234,-12]]],
  ['DISCS','#9265f6',[
    disc(31400,365,224,404,-12),disc(33000,610,149,454,16),boo(54009,475,96,488,-8)]],
  ['SQUAD','#eb5348',[
    agent(1081,299,4,1110),agent(1031,550,0,1070),agent(1011,348,131,1240)]],
  ['LEVEL UP','#ed6635',[
    agent(1101,473,-60,1340),['materials/300003.webp',673,354,239,9]]],
  ['FORTUNE','#e8af4b',[agent(1371,457,-32,1860)]],
  ['PULLS','#d576bb',[
    agent(1331,471,-197,1710),['tuning/wallet-polychrome.webp',295,260,227,-15],
    ['tuning/wallet-encryptedTapes.webp',423,366,246,8]]],
];
function imageAt(path){
  const image=new Image();
  image.src=new URL('../assets/'+path,import.meta.url).href;
  return image.decode().then(()=>image).catch(()=>null);
}
function print(canvas,index,images){
  const ctx=canvas.getContext('2d');
  const [title,accent,art]=labels[index];
  const ink='#12131a',paper='#fff9e9';
  function block(color,x,y,width,height){
    ctx.fillStyle=color;
    ctx.fillRect(x,y,width,height);
  }
  function type(text,x,y,w,h){
    ctx.save();
    ctx.font='1000 100px "Arial Black",Arial,sans-serif';
    ctx.fillStyle=ink;
    ctx.translate(x,y+h);
    ctx.scale(w/ctx.measureText(text).width,h/73);
    ctx.fillText(text,0,0);
    ctx.restore();
  }
  block(accent,0,0,800,600);
  ctx.save();
  ctx.transform(1,0,-.42,1,0,0);
  block(paper,380,0,442,600);
  block(ink,844,0,30,600);
  block(ink,895,0,26,600);
  ctx.restore();
  ctx.fillStyle='#12131a45';
  ctx.beginPath();
  for(let y=0;y<600;y+=10){
    for(let x=0;x<800;x+=10){
      const radius=2.7*Math.abs(y/300-1);
      ctx.moveTo(x+radius,y);ctx.arc(x,y,radius,0,2*Math.PI);
    }
  }
  ctx.fill();
  images.forEach((image,i)=>{
    if(!image)return;
    const [,cx,y,h,angle=0]=art[i],w=h*image.naturalWidth/image.naturalHeight;
    ctx.save();
    ctx.translate(cx,y+h/2);
    if(angle)ctx.rotate(angle*Math.PI/180);
    ctx.drawImage(image,-w/2,-h/2,w,h);
    ctx.restore();
  });
  // Repeat the number and scan strip from the narrow edge of each cassette.
  ctx.save();
  ctx.transform(1,0,-.16,1,0,0);
  block(ink,-10,0,266,600);
  block(paper,-10,0,259,600);
  block('#f7fa16',-10,0,259,217);
  type(String(index+1).padStart(2,'0'),47,33,181,154);
  block(ink,-10,217,259,8);
  for(let i=0;i<3;i++){
    ctx.save();
    ctx.transform(1,0,-.47,1,91+58*i,252);
    block(ink,0,0,42,65);
    ctx.restore();
  }
  ctx.restore();
  type(title,16,411,139,38);
  block(ink,16,462,139,4);
  for(let x=16;x<151;x+=5+(x*7%8))block(ink,x,487,1+(x+index*2)%6,86);
}

export async function sleeve(index){
  const canvas=document.createElement('canvas');
  canvas.width=800;canvas.height=600;
  canvas.dataset.tape=String(index+1);
  const images=await Promise.all(labels[index][2].map(([path])=>imageAt(path)));
  print(canvas,index,images);
  return canvas;
}
