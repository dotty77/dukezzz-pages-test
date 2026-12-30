// Compose the loaded tab without replacing its controls, media or history handlers.
(() => {
  const dialog=document.querySelector('#agent-dialog');
  if(!dialog)return;
  const hero=dialog.querySelector('#agent-dialog-hero');
  const tabs=dialog.querySelector('#agent-detail-tabs');
  const content=dialog.querySelector('#agent-detail-content');
  const tr=(zh,en)=>document.documentElement.lang.startsWith('en')?en:zh;
  const label=(tag,zh,en)=>{
    const el=document.createElement(tag);
    el.dataset.i18nEn=en;
    el.textContent=zh;
    return el;
  };
  const reduced=()=>document.documentElement.hasAttribute('data-reduced')||matchMedia('(prefers-reduced-motion:reduce)').matches;
  const fold=(zh,en,cls)=>{
    const el=document.createElement('details');
    el.className=cls;
    el.append(label('summary',zh,en));
    return el;
  };
  let narrative,more;
  function fitText(){
    if(!narrative?.isConnected)return;
    if(more.getAttribute('aria-expanded')==='true')return;
    more.hidden=narrative.scrollHeight<=narrative.clientHeight+2;
  }
  const measure=new ResizeObserver(fitText);
  function introduce(){
    const bio=content.querySelector(':scope > .agent-prose-card');
    if(!bio)return;
    const head=bio.previousElementSibling;
    if(head?.matches('p.agent-section-note'))head.classList.add('dossier-full-name');
    const text=bio.querySelector('.agent-prose');
    if(text){
      narrative=text;
      text.id='dossier-description';
      more=document.createElement('button');
      more.type='button';
      more.className='dossier-read';
      more.dataset.i18nSkip='';
      more.setAttribute('aria-controls',text.id);
      const expanded=on=>{
        more.setAttribute('aria-expanded',String(on));
        more.textContent=on?tr('收起介绍','Show less'):tr('展开介绍','Read more');
        text.classList.toggle('dossier-short',!on);
      };
      more.onclick=()=>{
        const collapse=more.getAttribute('aria-expanded')==='true';
        expanded(!collapse);
        if(collapse&&bio.getBoundingClientRect().top<content.getBoundingClientRect().top)content.scrollTop=0;
      };
      expanded(false);
      bio.append(more);
      measure.observe(text);
      fitText();
    }
    const facts=content.querySelector(':scope > .agent-facts');
    if(facts){
      const all=fold('完整资料','Full profile','dossier-record');
      const compact=document.createElement('dl');
      compact.className='dossier-basics';
      for(const entry of Array.from(facts.children)){
        if(!entry.matches('.dossier-identity,.dossier-period'))compact.append(entry);
      }
      if(compact.children.length){
        facts.before(compact);
        if(facts.children.length){
          facts.before(all);
          all.append(facts);
        }
      }
    }
    const stats=content.querySelector(':scope > table.agent-stats-table');
    if(stats)stats.before(label('h3','基础属性','Base stats'));
    const story=content.querySelector(':scope > h4');
    if(story){
      const moreLore=fold('补充档案与印象','Additional records & impressions','dossier-lore');
      story.before(moreLore);
      while(moreLore.nextElementSibling?.matches('h4, p.agent-prose'))moreLore.append(moreLore.nextElementSibling);
    }
    // The full-size official illustration is still accessible below the summary.
    const art=content.querySelector(':scope > .agent-preview-artwork');
    if(art){
      const gallery=fold('官方立绘','Official artwork','dossier-artwork');
      gallery.append(art);
      content.append(gallery);
    }
    const source=content.querySelector(':scope > .agent-source-note');
    if(source)content.append(source);
  }
  function revealTab(){
    const current=tabs.querySelector('[aria-selected=true]');
    if(!current)return;
    const bar=tabs.getBoundingClientRect(),button=current.getBoundingClientRect();
    if(button.left<bar.left||button.right>bar.right){
      tabs.scrollLeft+=button.left+button.width/2-bar.left-bar.width/2;
    }
  }
  function layout(){
    if(!dialog.open||content.hasAttribute('aria-busy'))return;
    measure.disconnect();
    narrative=more=null;
    const key=tabs.querySelector('[aria-selected=true]')?.dataset.tab;
    content.dataset.view=key||'';
    dialog.style.setProperty('--dossier-hue',hero.style.getPropertyValue('--agent-color')||'#747fec');
    if(key==='intro')introduce();
    const source=content.querySelector(':scope > .agent-release-source');
    if(source)content.append(source);
    content.scrollTop=0;
    revealTab();
    if(!reduced()){
      for(const a of content.getAnimations())if(a.id==='page')a.cancel();
      content.animate([{opacity:.4,translate:'0 7px'},{opacity:1,translate:'none'}],
        {id:'page',duration:230,easing:'ease-out'});
    }
  }
  // renderDetail sets aria-busy while loading; only the winning request clears it.
  new MutationObserver(layout).observe(content,{attributes:true,attributeFilter:['aria-busy']});
  dialog.addEventListener('close',()=>{measure.disconnect();narrative=more=null});
  window.addEventListener('dukelanguagechange',()=>{
    if(more)more.textContent=more.getAttribute('aria-expanded')==='true'?tr('收起介绍','Show less'):tr('展开介绍','Read more');
    requestAnimationFrame(()=>{fitText();revealTab()});
  });
  new ResizeObserver(revealTab).observe(tabs);
  layout();
})();
