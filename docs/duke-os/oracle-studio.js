// Decorative brasswork surrounds the live compass produced by oracle.js.
// Keep its trigram order, six-line drawing and all reading state untouched.
(() => {
  const dial = document.getElementById('compass');
  const target = document.getElementById('target-detail');
  if (!dial || !target) return;
  const repeat = (count,draw)=>Array.from({length:count},(_,i)=>draw(i)).join('');
  const ring = (radius,width,paint,opacity=1)=>`<circle cx="160" cy="160" r="${radius}" stroke-width="${width}" stroke="${paint}" opacity="${opacity}"/>`;
  const star = (x,y,size)=>`<path transform="translate(${x} ${y}) scale(${size})" d="M0-1Q.07-.08 1 0Q.07.08 0 1Q-.07.08-1 0Q-.07-.08 0-1" fill="currentColor" stroke="none"/>`;

  function ornaments(svg) {
    svg.insertAdjacentHTML('afterbegin',`
      <defs>
        <linearGradient id="or-gilt" x1=".06" x2=".94" y2="1">
          <stop stop-color="#8c6036"/><stop offset=".19" stop-color="#ffecaf"/>
          <stop offset=".39" stop-color="#cb914f"/><stop offset=".57" stop-color="#fff1bd"/>
          <stop offset=".75" stop-color="#e6b76c"/><stop offset="1" stop-color="#81502b"/>
        </linearGradient>
        <radialGradient id="or-enamel" cx=".37" cy=".29" r=".74">
          <stop stop-color="#3a3b42"/><stop offset=".52" stop-color="#202126"/><stop offset="1" stop-color="#111116"/>
        </radialGradient>
        <linearGradient id="or-face" x2=".6" y2="1">
          <stop stop-color="#fff6d5"/><stop offset=".45" stop-color="#f6d48a"/><stop offset="1" stop-color="#ad723c"/>
        </linearGradient>
      </defs>
      <g class="or-bezel">
        <circle cx="160" cy="160" r="152" fill="url(#or-enamel)" stroke="#131116" stroke-width="6"/>
        ${ring(153,3,'url(#or-gilt)')}${ring(149,.8,'url(#or-gilt)')}
        ${ring(139,16,'#08090e',.44)}${ring(130,.8,'url(#or-gilt)')}
        ${ring(125,.4,'#efca85',.52)}${ring(70,.45,'#fff0b8',.5)}
        ${ring(63,4,'url(#or-gilt)')}${ring(58,.8,'#fff1b9',.66)}
        ${repeat(8,i=>`<g transform="rotate(${i*45+22.5} 160 160)">
          <path d="M160 37V55m0 15V88" stroke="#e8cf95" stroke-width=".4" opacity=".6"/>
          ${star(160,62,5)}
        </g>`)}
        ${repeat(32,i=>`<path transform="rotate(${i*11.25} 160 160)" d="M160 15v${i%4?5:11}" stroke-width="${i%4 ? .85 : 1.5}"/>`)}
      </g>`);
    svg.insertAdjacentHTML('beforeend',`
      <g class="or-hand" opacity="0">
        <path d="M152 2H168L160 17Z" fill="currentColor" stroke="#19191d" stroke-width="1.5"/>
        <path d="M128 33Q160 25 192 33" stroke-width="2.3" stroke-linecap="round"/>
        <path d="M155 96L160 90L165 96Z" fill="currentColor" stroke="none"/>
      </g>`);
  }

  function follow() {
    const svg = dial.querySelector('svg');
    if (!svg?.querySelector('.orbit')) return;
    if (!svg.querySelector('.or-bezel')) ornaments(svg);
    // Read the displayed lower trigram, never predict an Agent's reading.
    const selected = target.dataset.lower;
    const pointer = svg.querySelector('.or-hand');
    let angle;
    for (const part of svg.querySelectorAll('.orbit > g')) {
      const name = part.querySelector('text')?.textContent;
      const active = Boolean(name && selected===name);
      part.classList.toggle('or-current',active);
      if (active) angle = part.transform.baseVal.getItem(0)?.angle;
    }
    pointer.setAttribute('opacity',Number.isFinite(angle)?'1':'0');
    if (!Number.isFinite(angle)) return;
    const before = parseFloat(pointer.style.rotate) || 0;
    pointer.style.rotate = (before + ((angle-before)%360+540)%360 -180)+'deg';
  }

  const observer = new MutationObserver(follow);
  observer.observe(dial,{childList:true});
  observer.observe(target,{attributes:true,attributeFilter:['data-lower']});
  follow();
})();
