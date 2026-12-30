// Common chrome for the shelf tools. Keep original controls and their listeners.
(() => {
  'use strict';
  const root=document.documentElement, page=root.dataset.page;
  const old=document.querySelector('.site-header');
  if(!old)return;
  const $=s=>document.querySelector(s);
  const activeMap=page==='index'||page.endsWith('-3d')||page==='darkwater-tactical';
  const names=['janus','suburbs','darkwater'];
  const icons={
    back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
    find:'<circle cx="10" cy="10" r="7"/><path d="m15.4 15.4 5.4 5.4"/>',
    sound:'<path fill="currentColor" d="M3 9h4l6-5v16l-6-5H3Z"/><path d="M16 9q3 3 0 6m3-9q6 6 0 12"/>',
    mute:'<path fill="currentColor" d="M3 9h4l6-5v16l-6-5H3Z"/><path d="m17 10 5 5m-5 0 5-5"/>',
    gear:'<path fill-rule="evenodd" fill="currentColor" stroke="none" d="M9.4 1h5.2l.6 2.7 1.9 1.2 2.7-.85 2.65 4.55-2.1 1.9v2.8l2.1 2-2.65 4.55-2.7-.85-1.9 1.2-.6 2.8H9.4l-.6-2.8-1.9-1.2-2.7.85-2.65-4.55 2.1-2v-2.8l-2.1-1.9L4.2 4l2.7.9 1.9-1.2Zm2.6 6.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 1 0 0-8.4"/>',
    more:'<path d="m6 9 6 6 6-6"/>',exit:'<path d="M5 5l14 14m0-14L5 19"/>'
  };
  const icon=key=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[key]+'</svg>';
  const lang=()=>root.lang.startsWith('en')?'en':'zh-CN';
  const label=(zh,en)=>lang()==='en'?en:zh;
  const write=(key,value)=>{try{localStorage.setItem('duke-os-'+key,String(value));}catch{}};
  const subnav=$('.agent-page-switch,.oracle-subnav');
  const bar=document.createElement('header');
  bar.className='proxy-bar';
  bar.dataset.i18nSkip='';
  bar.innerHTML='<div class="proxy-row"><a class="proxy-back proxy-key">'+icon('back')+'<span></span></a></div>'+
    '<a class="proxy-word" aria-label="DUKE"><img src="duke-os/word.svg" alt="DUKE"><small>PROXY OS</small></a>'+
    '<div class="proxy-row proxy-actions"><button class="proxy-key proxy-sound round" type="button"></button>'+
    '<button class="proxy-key round" type="button" aria-haspopup="dialog" id="proxy-options">'+icon('gear')+'</button></div>';
  old.after(bar);
  const back=$('.proxy-back'),logo=$('.proxy-word'),sound=$('.proxy-sound');
  const launcher=old.querySelector('.tool-directory-trigger');
  if(launcher){
    launcher.classList.add('proxy-key','proxy-find');
    launcher.querySelector('.tool-directory-icon').replaceWith(document.createRange().createContextualFragment(icon('find')));
    $('.proxy-actions').prepend(launcher);
  }
  const contact=old.querySelector('.bilibili-contact');
  if(contact){
    contact.classList.add('proxy-key');
    $('.proxy-actions').prepend(contact);
  }
  let group;
  if(subnav){
    group=document.createElement('button');
    group.className='proxy-key proxy-section';
    group.type='button';
    group.setAttribute('popovertarget','proxy-sections');
    group.innerHTML='<span></span>'+icon('more');
    back.after(group);
    subnav.id='proxy-sections';
    subnav.setAttribute('popover','auto');
    document.body.append(subnav);
    subnav.addEventListener('toggle',()=>{
      group.setAttribute('aria-expanded',String(subnav.matches(':popover-open')));
    });
  }
  const panel=document.createElement('dialog');
  panel.id='proxy-prefs';
  panel.setAttribute('aria-labelledby','proxy-title');
  panel.className='proxy-menu';
  panel.innerHTML='<div class="proxy-row"><strong>DUKE &nbsp;/&nbsp; OS</strong>'+
    '<button class="proxy-key" type="button">'+icon('exit')+'</button></div>'+
    '<h2 id="proxy-title"></h2><div class="proxy-language"><b></b></div>'+
    '<label><b></b><select id="proxy-theme"><option value="light"></option><option value="dark"></option></select></label>'+
    '<label><b></b><input type="checkbox" id="proxy-reduce"></label><label><b></b><input type="checkbox" id="proxy-audio"></label>'+
    '<footer></footer>';
  // Keep the preview status on the site's bilingual text path.
  for(const row of panel.children)if(row.tagName!=='FOOTER')row.dataset.i18nSkip='';
  document.body.append(panel);
  const controls=panel.querySelectorAll('b');
  const theme=$('#proxy-theme'),audio=$('#proxy-audio'),motion=$('#proxy-reduce'),options=$('#proxy-options');
  // The tactical and 3D views own a two-state button and update their scene
  // through its click listener. Leave it in the old header as the adapter.
  const languageToggle=old.querySelector('#language-toggle');
  const mapLanguage=languageToggle&&document.createElement('select');
  if(mapLanguage){
    mapLanguage.dataset.languageSelect='';
    mapLanguage.autocomplete='off';
    mapLanguage.add(new Option('简体中文','zh-CN'));
    mapLanguage.add(new Option('English','en'));
    mapLanguage.onchange=()=>{if(mapLanguage.value!==lang())languageToggle.click();};
    panel.querySelector('.proxy-language').append(mapLanguage);
  }
  function sync(){
    const home=new URL('home.html',document.baseURI);
    home.searchParams.set('lang',lang());
    if(root.dataset.tape)home.searchParams.set('tape',root.dataset.tape);
    logo.href=home.href;
    const map=window.mapToolAdapters?.source?.map?.() || new URL(location.href).searchParams.get('map') || page.split('-')[0];
    if(activeMap){
      home.hash='maps';
      if(names.includes(map))home.searchParams.set('sheet',String(names.indexOf(map)));
    }
    back.href=home.href;
    back.querySelector('span').textContent=activeMap?label('选地图','Maps'):label('首页','Home');
    back.setAttribute('aria-label',back.textContent);
    if(group)group.querySelector('span').textContent=['oracle','banners'].includes(page)?label('调频','Signals'):label('代理人','Agents');
    if(group)group.setAttribute('aria-label',label('切换关联工具','Related tools'));
    if(launcher)launcher.setAttribute('aria-label',label('全部工具','All tools'));
    options.setAttribute('aria-label',label('终端设置','Preferences'));
    panel.querySelector('button').setAttribute('aria-label',label('关闭','Close'));
    $('#proxy-title').textContent=options.getAttribute('aria-label');
    [[ '界面语言','Language'],['外观','Appearance'],['减少动态效果','Reduce motion'],['操作音效','Sound effects']].forEach((words,i)=>controls[i].textContent=label(...words));
    theme.options[0].textContent=label('浅色','Light');
    theme.options[1].textContent=label('深色','Dark');
    theme.value=root.dataset.theme==='dark'?'dark':'light';
    audio.checked=window.dukeSound?.enabled===true;
    motion.checked=root.hasAttribute('data-reduced')||(!hasMotionOverride()&&matchMedia('(prefers-reduced-motion: reduce)').matches);
    sound.innerHTML=icon(audio.checked?'sound':'mute');
    sound.setAttribute('aria-pressed',String(audio.checked));
    sound.setAttribute('aria-label',controls[3].textContent);
    if(mapLanguage){
      mapLanguage.value=lang();
      mapLanguage.setAttribute('aria-label',controls[0].textContent);
    }
    const langControl=old.querySelector('.language-switch');
    if(langControl)panel.querySelector('.proxy-language').append(langControl);
    const preview=old.querySelector('.preview-badge');
    if(preview)panel.querySelector('footer').append(preview);
    bar.hidden=old.hidden;
  }
  function hasMotionOverride(){try{return localStorage.getItem('duke-os-motion')!==null;}catch{return false;}}
  theme.onchange=()=>{if(root.dataset.theme!==theme.value)old.querySelector('[data-theme-toggle]')?.click();};
  motion.onchange=()=>{write('motion',motion.checked);root.toggleAttribute('data-reduced',motion.checked);};
  audio.onchange=()=>{window.dukeSound?.setEnabled(audio.checked);sync();};
  // One sound per user action. Ignore synthetic clicks (including theme and
  // language forwarding), media controls, text input and the mute button.
  document.addEventListener('click',e=>{
    if(!e.isTrusted||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
    const target=e.target.closest('button,summary,[role="tab"],a[href]');
    if(!target||target===sound||target.matches(':disabled,[aria-disabled="true"]'))return;
    if(target.closest('video,audio,[hidden],[inert]'))return;
    window.dukeSound?.play(target.matches('.proxy-back,.proxy-word'));
  },true);
  sound.onclick=()=>{audio.checked=!audio.checked;audio.onchange();};
  options.onclick=()=>{sync();panel.showModal();};
  // Native controls and Escape still work, but page shortcuts belong to the
  // scene underneath (e.g. dismissing a drawer or cancelling a marker move).
  panel.addEventListener('keydown',event=>event.stopPropagation());
  panel.querySelector('button').onclick=()=>panel.close();
  panel.addEventListener('click',e=>{
    if(e.target!==panel)return;
    const b=panel.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)panel.close();
  });
  const observer=new MutationObserver(sync);
  observer.observe(root,{attributes:true,attributeFilter:['lang','data-theme','data-tape']});
  observer.observe(old,{attributes:true,attributeFilter:['hidden']});
  observer.observe(document.body,{attributes:true,attributeFilter:['data-map-id','data-map']});
  window.addEventListener('dukelanguagechange',sync);
  window.addEventListener('pageshow',e=>{if(e.persisted)panel.close();sync();});
  window.addEventListener('storage',sync);
  document.addEventListener('DOMContentLoaded',sync,{once:true});
  sync();
})();
