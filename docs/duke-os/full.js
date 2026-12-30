(() => {
  const root=document.documentElement;
  function updateMotion() {
    try{root.toggleAttribute('data-reduced',localStorage.getItem('duke-os-motion')==='true');}catch{}
  }
  const brand=document.querySelector('.site-header :is(.site-brand,.brand)');
  const maps=document.querySelector('.site-header .site-navigation a[href*="home.html"]');
  const page=root.dataset.page;
  const tapes={gallery:2,agents:3,banners:4,'disc-planner':5,team:6,materials:7,oracle:8};
  function sync() {
    updateMotion();
    const url=new URL('home.html',document.baseURI);
    const lang=root.lang.startsWith('en')?'en':'zh-CN';
    url.searchParams.set('lang',lang);
    if(maps) maps.href=url.href+'#maps';
    // Expected pulls opens the calendar's calculator directly. Preserve the entry
    // selected on the shelf even if the user browses other tabs in this page.
    const tape=page==='banners' && location.hash==='#target-expectation'?9:tapes[page];
    if(tape){
      url.searchParams.set('tape',tape);
      root.dataset.tape=String(tape);
      document.body.style.setProperty('--lib-index','"'+String(tape).padStart(2,'0')+'"');
    }
    if(brand) {
      brand.href=url.href;
      brand.setAttribute('aria-label',lang==='en'?'DUKE Home':'DUKE 首页');
    }
  }
  sync();
  window.addEventListener('pageshow',sync);
  if(page==='banners')window.addEventListener('hashchange',sync);
  window.addEventListener('storage',updateMotion);
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['lang']});
})();
