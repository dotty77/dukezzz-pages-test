// Two screen inks. Geometry is in local print coordinates, independent of the jacket scale.
const dark = '#10131c', paper = '#fff9e9', turn = Math.PI * 2;

function tools(ctx, seed) {
  // Keep every mark stable when a tape is selected again.
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function paint(path, fill, edge, width) {
    if (typeof path === 'string') path = new Path2D(path);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = width;
      ctx.stroke(path);
    }
    return path;
  }
  const shape = (path, fill = dark, edge, width = 1) => paint(path, fill, edge, width);
  const line = (path, width = 1, ink = dark) => paint(path, null, ink, width);
  function box(x, y, w, h, ink = dark) {
    ctx.fillStyle = ink;
    ctx.fillRect(x, y, w, h);
  }
  function oval(x, y, rx, ry, ink = dark, edge, width = 1) {
    const p = new Path2D();
    p.ellipse(x, y, rx, ry, 0, 0, turn);
    return shape(p, ink, edge, width);
  }
  const circle = (x, y, r, ...args) => oval(x, y, r, r, ...args);
  function place(x, y, angle, draw, scale = 1) {
    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      draw();
    } finally { ctx.restore(); }
  }
  function within(path, draw) {
    ctx.save();
    try {
      ctx.clip(typeof path === 'string' ? new Path2D(path) : path);
      draw();
    } finally { ctx.restore(); }
  }
  function dots(x, y, w, h, step, start, end = start, ink = dark) {
    const field = new Path2D();
    for (let row = 0, v = y; v < y + h; row++, v += step * .78) {
      const radius = (start + (end - start) * ((v - y) / h)) * step;
      for (let u = x + (row % 2) * step * .5; u < x + w; u += step) {
        field.moveTo(u + radius, v);
        field.arc(u, v, radius, 0, turn);
      }
    }
    shape(field, ink);
  }
  function burst(x, y, n, near, far, width, ink = dark) {
    for (let i = 0; i < n; i++) {
      const len = near + random() * (far - near);
      const dx = width * (.1 + random() ** 3);
      place(x, y, turn * (i + random()) / n, () =>
        shape(`M${len} 0 L760 ${-dx} V${dx} Z`, ink));
    }
  }
  function star(x, y, size, ink = dark, angle = .15) {
    place(x, y, angle, () => shape('M0 -1 Q.05 -.09 .72 0 Q.08 .06 0 1 Q-.06 .08 -.72 0 Q-.08 -.1 0 -1Z', ink), size);
  }
  return {random, shape, line, box, oval, circle, place, within, dots, burst, star};
}

// Looking up between two apartment blocks. The cables pass in front of the moon.
function skyline({random, shape, line, box, oval, circle, place, within, dots, star}) {
  dots(-4, -5, 612, 282, 4.25, .39, .055);
  for (let i = 0; i < 42; i++) {
    const x = random()*600, y = random()*132;
    if (i%7) circle(x, y, .55+random()*1.1, paper);
    else star(x, y, 5+random()*5, paper);
  }
  circle(376, 126, 108, null, paper, 1.6);
  const moon = circle(376, 126, 101, paper);
  within(moon, () => {
    const maria = shape('M338 15 Q287 51 303 96 L291 109 L315 124 L305 138 L340 168 L372 174 L381 187 L428 179 L467 145 L484 81 L516 233 L269 252 L269 15Z', paper);
    within(maria, () => dots(265, 28, 240, 201, 3.7, .06, .25));
    oval(443, 154, 8, 4, paper);
    oval(457, 145, 4, 3, paper);
  });
  // Thin torn strips of cloud behind the buildings.
  shape('M219 178 L294 153 L273 163 L343 148 L280 174 L300 172 L213 192Z M423 106 L508 74 L492 85 L604 51 L609 70 L517 91 L528 84Z M0 125 L68 118 L37 129 L134 119 L0 155Z',paper);
  line('M464 106L539 80 M222 199L331 163 M237 179L300 157 M493 50L555 24', 1.7, paper);
  // Mid-distance rooftops, elevator huts and antennae.
  for (let x = 18; x < 578;) {
    const w = 14+Math.floor(random()*35), y = 194 + random()*70 - Math.abs(294-x)*.12;
    const top = Math.floor(y), roof = (x < 320 ? .1 : -.13)*w;
    shape(`M${x} ${top}l${w} ${roof}v160h${-w}Z`, dark, paper, .8);
    box(x+4, top-6, w*.4, 9);
    if (w > 24) {
      box(x+12, top-23, 1.3, 20);
      box(x+8, top-18, 10, 1.1);
    }
    for (let i = 4; i < w-2; i += 7) {
      for (let j = 6; j < 85; j += 9) {
        if (random() < .47) box(x+i, top+j+roof*i/w, 3.4, 4, paper);
      }
    }
    x += w;
  }
  // Street canyon, converging floors and exterior fire escape.
  shape('M-25 8 L76 90 L117 335 H-25Z M49 175 L128 199 L141 325 H43Z');
  line('M-9 14 L81 87 L82 96 L-7 29 M-5 58L84 123 M-9 92L91 170 M-7 143L99 215 M-8 209L106 270',3,paper);
  for(let i=0;i<6;i++) {
    place(5+i*13, 49+i*10, .66, () => {
      for (let j=0;j<4;j++) {
        if (random() < .25 || i + j > 5) continue;
        box(j*38,j*31,9,16,paper);
        box(j*38+3,j*31,1.5,16);
      }
    });
  }
  shape('M610 19 L515 102 L454 330 H610Z');
  shape('M515 105 L480 130 L433 329 H457Z', paper,dark,4);
  line('M605 10 L510 94 L477 125 M619 12 L515 105 L452 328', 4);
  line('M503 113 L475 223 M496 117 L468 231 M489 124 L463 236', 2);
  for(let i=0; i<5; i++) {
    const y = 124+34*i, x = 515-i*9;
    shape(`M${x} ${y} L621 ${y-86+i*3}v4 L${x-1} ${y+4}Z`,paper);
    for(let j=0;j<7;j++) {
      if((i*7+j)%4===0)continue;
      const a=x+4+j*17, b=y+11-j*13;
      shape(`M${a} ${b}l11 -8 -3 13 -11 8Z`,paper);
      if(j%2)line(`M${a+3} ${b-4}l-3 16`,1.2);
    }
  }
  // Rooftop relay, railings and cylindrical water tank at the right edge.
  line('M494 114 L514 40 L529 100 M506 70 L528 78 L504 84 L526 92 M510 40 H517 M514 43 V3 M501 25 H534 M509 18 H523',2.5);
  line('M526 90 L539 47 L600 -5 M542 75L552 35 M559 63L566 22 M575 44L582 8',2);
  shape('M389 234 L421 199 L471 210 L447 326 H372Z M390 228 L417 146 L452 152 L428 223Z');
  place(432, 150, .23, () => {
    box(-23,0,46,44);
    oval(0,0,23,6,dark,paper,1.6);
    oval(0,43,23,6,dark,paper,1.6);
    line('M-23 12q23 12 46 0 M-22 32q22 10 44 0 M-15 7V43',2,paper);
    line('M-10 9V44 M17 9V37',.75,paper);
    line('M0 -5V-15H9 M-19 46L14 72 M19 44L-19 69',3);
  });
  shape('M328 321 L336 266 L365 247 L394 255 L392 331Z M164 310 L210 251 L257 276 L271 336Z');
  line('M349 278l28 -18 M347 286l27 -17 M343 295l27 -17 M188 288L209 266 M191 303L217 274', 3,paper);
  line('M391 252 L416 233 L455 242 M413 238 L394 316 M453 244 L434 320 M471 287 L606 205 M453 325 L604 251 M-5 237L80 294',2,paper);
  for(let j=0;j<5;j++)line(`M${418-j*3} ${249+j*14}l21 5`,4,paper);
  for(let j=0;j<7;j++)line(`M${488+j*19} ${288-j*11}l-4 15`,j%3?7:2,paper);
  shape('M0 265L76 312V320H0Z M514 321L600 277V321Z',paper);
  line('M0 273L74 319 M0 288L55 320 M533 319L606 280 M552 320L606 295',6);

  // A smaller pole in the middle distance carries the return cables.
  shape('M301 321 L286 160 L293 157 L315 321Z');
  line('M253 184L320 167 M263 197L319 182 M278 178L292 193L303 172',4);
  for(const [x,y] of [[259,181],[281,175],[313,167],[268,194],[311,182]]) {
    box(x,y-7,3,8);
    box(x-2,y-6,7,3);
  }
  line('M-20 5 Q139 145 261 175 Q398 219 626 119 M-10 49 Q168 156 314 162 Q479 171 633 105 M-20 97 Q175 213 313 178 Q466 165 611 87',1.7);
  line('M-40 4 Q195 226 309 189 Q483 151 640 80 M-6 202 Q160 232 283 172 Q428 128 618 -20', 1.15);

  // The foreground line pole with band clamps, transformer and ceramic insulators.
  shape('M191 34 L206 30 L140 344 L100 344Z',dark,paper,1.5);
  shape('M194 44 L189 102 L114 336 L106 336Z',paper);
  line('M189 63 L111 342 M171 126 L125 316', 2);
  line('M177 127L172 153 M156 212L135 312 M163 176L156 202 M197 54L187 100',1.4,paper);
  for(let i=0;i<6;i++) {
    place(191-i*12.1,68+i*48,.23,()=>{
      box(-12-i,0,23+2*i,6);
      box(-10-i,0,16+i,1.6,paper);
      box(-10-i,4,16+i,1,paper);
      box(10+i,-1,6,7);
      circle(13+i,2,1.1,paper);
    });
  }
  line('M93 112 L173 144 L258 66 M106 163 L159 198 L252 119 M70 117 L187 67 L264 74', 6);
  line('M98 113 L173 143 L258 65 M106 162 L159 197 L252 117', 1.2,paper);
  function arm(x,y,w,angle,pegs) {
    place(x,y,angle,()=>{
      box(-2,-1,w+4,12);
      box(1,1,w-4,1.35,paper);
      box(0,8,w,1,paper);
      for(const u of pegs) {
        box(u-3,-23,6,24);
        for(let j=0;j<4;j++) {
          oval(u,-19+4*j,8-j*.45,2.7,dark,paper,.75);
          box(u-5,-21+4*j,7,1,paper);
        }
        circle(u,5,1.6,paper);
      }
    });
  }
  arm(54,111,251,-.274,[17,56,109,176,228]);
  arm(88,157,191,-.24,[12,42,121,177]);
  // Sagging runs and mechanical ties. Keep the face of the moon open.
  line('M-12 26 Q41 73 65 83 Q351 178 635 -67 M-15 11 Q69 57 103 73 Q425 180 663 -60',3.2);
  line('M-18 38 Q49 89 68 86 Q339 187 622 -47 M-18 5 Q103 59 152 58 Q345 83 517 -31 M-20 44 Q202 7 267 28 Q453 53 568 -24 M-30 39 Q209 4 271 31 Q458 67 607 -32',1.6);
  line('M-23 163 Q40 154 92 134 Q213 68 381 -14 M-10 182 Q98 128 126 126 Q286 20 438 -17 M-10 189 Q108 132 128 129 Q275 30 467 -15',2.5);
  line('M-10 243 Q119 213 254 92 Q324 37 351 -8 M-10 228 Q110 215 204 107 Q282 21 290 -17',3.1);
  line('M-32 225 Q167 178 262 100 Q388 192 628 173 M-3 254 Q145 193 261 102 Q392 200 641 181',1.35);
  line('M-12 291 Q162 212 290 224 Q433 253 619 125',5);
  line('M-12 282 Q159 211 291 219 Q421 246 620 118 M-10 316 Q195 208 292 232 Q441 264 641 126',1.6);
  line('M-12 270 Q142 221 294 238 Q470 295 638 20 M-22 86 Q65 159 178 174 Q350 218 604 227',2);
  line('M267 31 C279 75 212 115 200 94 S202 30 172 76 Q131 125 164 161 M100 127 C59 175 104 210 157 183 Q196 163 200 117',2.5);
  for(const [x,y,angle] of [[373,222,-.09],[460,201,-.39],[330,142,.39],[210,137,-.68],[59,260,-.33]]) {
    place(x,y,angle,()=>{
      box(-8,-4,17,8);
      box(-6,-3,9,1.5,paper);
      box(-6,-1,1,5,paper);
      box(4,-3,1,6,paper);
    });
  }
  // Service cable loops and transformer housing.
  line('M141 210 C108 286 194 310 207 247 C221 194 173 162 168 177 M122 171 C94 205 136 249 150 224 M110 133 C72 193 112 199 137 171',4);
  line('M143 208 C118 271 188 306 203 248 C210 202 174 175 172 177 M185 220 C197 261 153 282 157 219',1.5);
  place(205,166,.25,()=>{
    line('M-47 22 H13 L-40 47 M-47 54 H14 L-41 73',6);
    box(-27,0,54,59);
    oval(0,59,27,8,dark,paper,1.5);
    oval(0,0,30,9,dark,paper,2);
    for(let i=-1;i<=1;i++) {
      box(i*15-3,-17,6,16);
      for(let j=0;j<3;j++)oval(i*15,-14+j*4,5.6,2.2,dark,paper,.75);
    }
    line('M-27 10 Q0 24 27 10 M-27 46 Q0 59 27 46 M-25 56 Q0 71 25 56',1.8,paper);
    box(-20,13,6,35,paper);
    box(-12,15,2,34,paper);
    for(let i=0;i<4;i++)box(1+4*i,21,1.4,24,paper);
    line('M15 -15 C52 -40 60 14 27 23 M0 -16 Q-8 -42 16 -66 M-15 -13 Q-35 -42 -16 -69',3);
  });
}

// A hard case seen from the street, with shielded corners and flip latches.
function freight({shape,line,box,place,dots,circle,burst,star}) {
  box(0,0,600,320);
  dots(0,0,600,320,5,.38,.07,paper);
  burst(330,184,123,132,295,18,paper);
  place(303,163,-.17,()=>{
    line('M-136 43 Q-174 -55 -37 -115 C44 -150 187 -72 164 20',7,paper);
    shape('M-120 -63 L-81 -120 L34 -134 L78 -72Z',dark,paper,7);
    shape('M-80 -71 L-63 -99 L19 -108 L36 -86Z',paper);
    shape('M-202 -63 L69 -81 L199 -27 L185 120 L-80 148 L-196 92Z',dark,paper,7);
    shape('M-196 -63 L58 -78 L183 -26 L-74 -4Z',paper);
    shape('M-175 -58 L52 -70 L146 -30 L-72 -14Z');
    for(let i=0;i<8;i++)box(-88+i*20,-51+i,11,15,paper);
    shape('M-193 -52 L-86 1 L-90 130 L-186 87Z',paper);
    shape('M-178 -21 L-104 16 L-106 102 L-174 74Z');
    for(let i=0;i<6;i++)line(`M-166 ${i*11-5}l48 23`,4,paper);
    shape('M-78 2L187 -21L181 107 L-81 137Z',paper);
    shape('M-68 15L177 -7L171 95L-70 122Z');
    line('M-196 -4L-79 46L184 20',8,paper);
    line('M-196 -5L-79 45L184 19',3);
    for(const x of [-35,128])place(x,39-x*.1,-.09,()=>{
      box(-21,-50,42,112);
      box(-17,-48,34,107,paper);
      box(-13,-40,26,90);
      box(-13,-20,26,37,paper);
      box(-9,-15,18,24);
      box(-6,-13,12,10,paper);
      for(const y of [-32,36])circle(0,y,3,paper);
    });
    for(let i=0;i<5;i++)shape(`M${i*17} 70l14 -2 10 -20 -14 2Z`,paper);
    line('M0 79L89 70 M-1 86L85 78 M0 92L51 87',2,paper);
    for(const x of [-75,180])for(const y of [4,108])circle(x,y-x*.08,3);
  });
  star(96,116,44,paper);
  star(505,109,27,paper);
}

// Archival thumbprint, with split ridges and an optical sight.
function trace({shape,line,box,oval,circle,place,dots,random}) {
  shape('M0 0 H202L65 320H0Z M600 0H475L375 320H600Z');
  dots(0,0,600,320,5,.29,.09,paper);
  place(302,160,.43,()=>{
    oval(0,0,162,218,paper);
    for(let i=1;i<26;i++) {
      const r=i*5.95;
      const path=new Path2D();
      let gap=true;
      for(let n=0;n<=220;n++){
        const t=turn*n/220+1.3;
        const a=(1+.055*Math.sin(3*t+i*.16))*r;
        const x=Math.cos(t)*a+Math.sin(5*t+.36*i)*2-21*Math.sin(t);
        const y=Math.sin(t)*a*1.42 + Math.cos(t*2)*10+Math.sin(t*4+i*.12)*6;
        if((i%4===1&&n>33&&n<37)||(i%5===0&&n>137&&n<145)||(i%3===1&&n>92&&n<94)){gap=true;continue;}
        if(gap)path.moveTo(x,y);else path.lineTo(x,y);
        gap=false;
      }
      line(path,3.6+random());
    }
    circle(-1,13,5);
    for(let i=-11;i<12;i++) {
      box(-212, i*11, i%4===0?23:11,3,paper);
      box(198, i*11, i%4===0?23:11,3,paper);
    }
  });
  for(let i=0;i<4;i++)place(302,153,turn*i/4,()=>{
    line('M64 -99H108V-60',12,paper);
    line('M64 -99H108V-60',6);
  });
  line('M0 160H600',7,paper);
  line('M0 160H600',3);
  circle(300,160,30,paper,dark,5);
  circle(300,160,12);
  for(let i=0;i<12;i++)box(505+i*6,234,2+(i%3),39,paper);
}

function timepiece({circle,shape,line,box,place,dots,star}) {
  box(0,0,600,320);
  dots(0,0,600,320,4,.06,.41,paper);
  place(248,202,-.36,()=>{
    circle(0,0,235,dark,paper,8);
    circle(0,0,220,null,paper,2);
    circle(0,0,198,paper);
    circle(0,0,145,null,dark,2);
    for(let i=0;i<60;i++)place(0,0,i*turn/60,()=>{
      box(-1.5,-189,3,16);
      box(-1,-218,2,10,paper);
      if(i%5===0)box(-7,-190,14,39);
    });
    for(let i=0;i<48;i++)place(0,0,i*turn/48,()=>box(0,-128,2,6));
    circle(0,0,95,null,dark,1.5);
    circle(0,0,85,null,dark,1.5);
    shape('M-10 0 L-5 -151 L0 -172 L6 -151 L11 0 L3 47 H-3Z');
    place(0,0,.93,()=>shape('M-15 0L-8 -97L0 -137L8 -97L15 0Z'));
    line('M-141 -91L63 42',4);
    circle(0,0,23,dark,paper,3);
    circle(0,0,10,paper);
    circle(0,0,4);
  });
  place(514,148,.17,()=>{
    box(-99,-77,205,212);
    box(-100,-87,198,208,paper);
    box(-90,-77,179,183);
    box(-84,-39,166,138,paper);
    for(let i=0;i<4;i++) {
      box(-73+44*i,-106,13,56,paper);
      box(-69+44*i,-101,5,47);
      for(let j=0;j<4;j++)box(-72+40*i,-27+31*j,23,20);
    }
    circle(-21,14,24,null,paper,5);
    circle(-21,14,24,null,dark,2);
  });
  star(407,57,39,paper);
}

// Grooves and specular wedges in a vinyl record, with its counterweighted tonearm.
function record({circle,box,shape,place,line,dots,within}) {
  dots(0,0,600,320,5,.09,.35);
  place(227,178,-.24,()=>{
    circle(0,0,241,dark,paper,7);
    circle(0,0,235,null,paper,2);
    for(let i=0;i<78;i++)place(0,0,turn*i/78,()=>box(-2,-232,4,7,paper));
    circle(0,0,214,null,paper,3);
    for(let i=77;i<213;i+=5) circle(0,0,i,null,paper,i%4===0?1.65:.55);
    for(const angle of [0,Math.PI])place(0,0,angle,()=>{
      within('M0 0 L-213 -167 L-120 -229Z M0 0 L-100 -237L-84 -247Z',()=>{
        for(let i=72;i<212;i+=5) circle(0,0,i,null,paper,3.6);
      });
    });
    circle(0,0,74,paper);
    circle(0,0,66,null,dark,2);
    for(let i=0;i<5;i++) box(-38+i*15,-43,8,17);
    line('M-37 30 H36 M-22 39H21',4);
    circle(0,0,17);
    circle(0,0,7,paper);
  });
  circle(534,35,68,dark,paper,5);
  circle(534,35,49,null,paper,2);
  circle(534,35,35,paper);
  line('M537 33 L498 183 L383 235',30,paper);
  line('M537 33 L498 183 L383 235',21);
  line('M535 36 L495 181 L384 230',5,paper);
  circle(537,33,16);
  circle(537,33,6,paper);
  place(390,235,-.45,()=>{
    box(-52,-31,94,62,paper);
    box(-47,-26,85,52);
    box(-47,-6,58,10,paper);
    for(let i=0;i<3;i++)box(14+i*7,-21,2,40,paper);
    circle(-31,17,5,paper);
    circle(-31,-17,5,paper);
  });
}

function multitrack({box,line,shape,circle,place,random,dots}) {
  box(0,0,600,320);
  dots(0,0,600,320,6,.28,.04,paper);
  place(274,146,-.17,()=>{
    for(let j=-1;j<=1;j++) {
      const y=j*96;
      box(-362,y-46,734,92);
      box(-357,y-46,734,3,paper);
      for(let i=-38;i<38;i++) {
        const h=2+(8+30*Math.abs(Math.sin(i*.17+j*9))**2)*(.29+.71*random());
        box(i*10,y-h,7,2*h,paper);
      }
    }
  });
  for(let i=0;i<3;i++) {
    const x=187+i*114, y=[87,190,105][i];
    place(x,y,.19,()=>{
      box(-12,-380,24,760,paper);
      box(-6,-380,12,760);
      box(-45,-39,90,78,dark);
      box(-40,-34,80,68,paper);
      box(-33,-27,66,54,dark);
      box(-33,-4,66,8,paper);
      for(let k=0;k<3;k++) {
        box(-26,10+k*4,52,1,paper);
        box(-26,-10-k*4,52,-1,paper);
      }
      circle(0,0,8,paper);
    });
  }
}

function gems({shape,line,place,dots,within,box,burst,star}) {
  box(0,0,600,320);
  dots(0,0,600,320,5,.35,.015,paper);
  burst(300,344,118,190,392,9,paper);
  function shard(x,y,angle,size) {
    place(x,y,angle,()=>{
      shape('M-35 42L-61 -181L-6 -295L58 -215L42 16Z',paper,paper,10);
      shape('M-35 42L-61 -181L-12 -160L-6 -295L58 -215L42 16Z');
      shape('M-12 -159L58 -215L14 29Z',paper);
      shape('M-6 -285L47 -212L-17 -167Z',dark,paper,3);
      shape('M-58 -182L-7 -279L-14 -204Z');
      shape('M-55 -158L-21 -94L-38 -31Z M-51 -172L-32 -159L-24 -113Z',paper);
      within('M-11 -159L58 -215L14 29Z',()=>dots(-16,-214,84,216,5,.055,.41));
      line('M-35 -208L-10 -260M-19 -157L-2 11M40 -149L34 -22',2,paper);
    },size);
  }
  shard(282,350,-.65,1.05);
  shard(332,342,.67,1.12);
  shard(270,326,.09,1.05);
  shard(366,377,.29,.78);
  shard(214,355,-1.08,.67);
  for (const p of [[410,82,40],[111,97,22],[482,203,30],[354,200,15],[66,248,30],[237,65,20]]) star(...p,paper);
  star(235,119,32);
}

// A braided knot and a hexagonal good-luck charm.
function charm({box,shape,place,circle,line,dots,star}) {
  box(0,0,600,320);
  circle(301,153,195,paper);
  dots(0,0,600,320,5,.01,.35);
  for(let j=0;j<3;j++) {
    const a = j*turn/3;
    place(300,159,a,()=>{
      for(let i=0;i<6;i++) circle(291,0,146+i*5,null,paper,2);
    });
  }
  place(313,172,.21,()=>{
    shape('M-101 191V-39L-55 -94H55L101 -39V191Z',dark,paper,11);
    line('M-89 170V-36L-50 -82H50L89 -36V170 M-81 170V-32L-47 -74H47L81 -32V170',3,paper);
    const knot='M0 -54 C-50 -91 -56 -163 -1 -160 C51 -158 43 -92 0 -54 C-141 -196 -145 24 0 -54 C151 -166 132 21 0 -54 L-64 39 M-3 -56 L67 28';
    line(knot,24);
    line(knot,15,paper);
    line(knot,5);
    place(0,-54,.8,()=>{
      box(-20,-20,40,40,paper);
      box(-14,-14,28,28);
      box(-8,-8,16,16,paper);
    });
    circle(0,66,58,paper);
    circle(0,66,52,dark);
    for(let i=0;i<8;i++)place(0,66,i*turn/8,()=>{
      shape('M0 -45 Q22 -30 0 -10 Q-22 -30 0 -45Z',paper);
    });
    circle(0,66,9,paper);
    circle(0,66,5);
  });
  for(const [x,y,t] of [[57,95,-.4],[553,158,.34]])place(x,y,t,()=>{
    line('M-1 -215V-55',4,paper);
    shape('M-26 -80L28 -78L33 74L-35 75Z',paper,dark,5);
    circle(0,-66,5);
    star(0,-8,35);
    line('M-18 43H16M-18 51H9',3);
  });
  star(404,68,24,paper);
  star(129,240,35,paper);
}

function draw({shape,line,place,box,circle,dots,star,burst}) {
  box(0,0,600,320);
  dots(0,0,600,320,5,.35,.02,paper);
  burst(283,173,125,122,308,18,paper);
  function ticket(x,y,angle,scale) {
    place(x,y,angle,()=>{
      const edge='M-158 -93H158V-23A23 23 0 0 0 158 23V93H-158V23A23 23 0 0 0 -158 -23Z';
      shape(edge,paper,dark,12);
      shape(edge,paper,paper,4);
      box(-116,-79,232,158);
      for(let j=0;j<2;j++)for(let i=0;i<12;i++)circle(j?129:-129,-69+12.5*i,3);
      circle(0,0,67,null,paper,2);
      circle(0,0,54,null,paper,3);
      star(0,0,83,paper,0);
      for (let i=0;i<4;i++)place(0,0,i*turn/4,()=>shape('M22 19L61 53L18 24Z',paper));
      star(0,0,28,dark,0);
      for(const u of [-91,91])for(let j=-1;j<=1;j++)star(u,j*39,17,paper,0);
    },scale);
  }
  ticket(559,41,.53,.63);
  ticket(5,267,.52,.64);
  ticket(280,159,-.32,1.09);
  for(const [x,y,r] of [[66,95,66],[213,25,18],[512,230,78],[558,184,21],[385,293,28]])star(x,y,r,paper);
  line('M393 310L600 139 M0 187L184 8',2,paper);
}

const panels = [skyline, freight, trace, timepiece, record, multitrack, gems, charm, draw];

export function printArt(ctx, index) {
  ctx.save();
  try {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    const art = tools(ctx, 7183 + index);
    art.box(0,0,600,320,paper);
    (panels[index] || skyline)(art);
  } finally { ctx.restore(); }
}
