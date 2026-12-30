/* Immersive workbenches. Move live controls; do not duplicate planner state. */
(() => {
  'use strict';
  const root = document.documentElement;
  const page = root.dataset.page;
  if (!root.matches('.duke-ui') || !['disc-planner', 'team', 'materials'].includes(page)) return;
  const $ = selector => document.querySelector(selector);
  const node = (tag, cls, parent) => {
    const el = document.createElement(tag);
    el.className = cls;
    parent?.append(el);
    return el;
  };
  function watch(el, fn, opts = {childList:true}) {
    new MutationObserver(fn).observe(el, opts);
  }
  function start() {
    const main = $('main');
    const title = main.querySelector('h1');
    const footer = main.querySelector('footer');
    if (!title || !footer || main.id === 'bench') return;
    const text = [];
    const english = () => root.lang.startsWith('en');
    function label(el, zh, en) {
      el.dataset.i18nSkip = '';
      const redraw = () => { el.textContent = english() ? en : zh; };
      text.push(redraw);
      redraw();
    }
    const mast = node('div', 'bench-title', main);
    const badge = node('span', 'bench-no', mast);
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = root.dataset.tape?.padStart(2, '0') || '';
    const oldIntro = title.closest('.planner-intro');
    mast.append(title);
    oldIntro?.remove();
    node('span', 'bench-ruler', mast).setAttribute('aria-hidden', 'true');
    const cue = node('span', 'bench-cue', mast);
    cue.setAttribute('aria-hidden','true');
    const stage = node('div', 'bench-stage', main);
    const dock = node('nav', 'bench-dock', main);
    dock.setAttribute('aria-labelledby',title.id ||= 'bench-heading');
    const screens = new Map();
    let current, home;
    const icons = {
      gear:'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M5 12a7 7 0 0 1 7-7',
      import:'M12 3v12m-5-5 5 5 5-5M3 14v6h18v-6',
      farm:'M4 19v-6m7 6V9m7 10V4M3 8l6-4',
      crew:'M9 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8M2 21v-3c0-6 14-6 14 0v3M16 4c5 0 5 7 0 7m2 3q4 0 4 6',
      setup:'M3 6h11m4 0h3M3 18h3m5 0h10M14 3v6M9 15v6M3 12h18',
      practice:'M5 3v18l15-9z',
      cards:'M4 3h16v18H4zm4 5h8m-8 4h8m-8 4h4',
      info:'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M12 11v6m0-10v.5'
    };
    function screen(key, zh, en, icon, pane = node('div','bench-view',stage)) {
      pane.classList.add('bench-view');
      pane.id ||= 'bench-' + key;
      const item = node('button', 'bench-key', dock);
      item.type='button';
      item.dataset.view=key;
      item.setAttribute('aria-controls',pane.id);
      item.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[icon] + '"/></svg>';
      label(node('span','',item),zh,en);
      item.addEventListener('click',() => show(key));
      screens.set(key, {item,pane,en});
      home ||= key;
      return pane;
    }
    function show(key) {
      const view = screens.get(key);
      if (!view || view.item.disabled || view.item.hidden) return;
      main.dataset.view = current = key;
      for (const [name, {item,pane}] of screens) {
        item.setAttribute('aria-pressed',String(name===key));
        pane.classList.toggle('on-stage',pane===view.pane);
      }
      cue.textContent = view.en.toUpperCase();
      view.pane.scrollTop=0;
      if (!view.pane.contains(document.activeElement) && main.contains(document.activeElement) &&
          !document.activeElement.getClientRects().length) view.item.focus({preventScroll:true});
    }
    function enable(key, enabled) {
      screens.get(key).item.disabled = !enabled;
      if (!enabled && current===key) show(home);
    }
    // The artwork is decorative. Live selection and progress always stay in the original controls.
    const portraitURL = id => {
      if (id.startsWith('data:image/')) return id;
      if (/^\d+$/.test(id)) return 'assets/agent-portraits/agent-' + id + '.webp';
      return 'assets/agent-previews/official-portraits/' + encodeURIComponent(id) + '.webp';
    };
    const portraitID = card => {
      const src=card?.querySelector('img')?.src || '';
      if (card?.dataset.agent) return card.dataset.agent;
      if (src.startsWith('data:image/')) {
        // Beta picker icons are embedded; use their matching local posters if available.
        const title=card.querySelector(':scope > span')?.textContent?.trim();
        return ({'塞西莉亚':'cecilia',Secilia:'cecilia','休琪':'hugie',Hugie:'hugie'})[title] || src;
      }
      return /agent-(\d+)/.exec(src)?.[1];
    };
    // Colour the backing, never the artwork. Use the same swatch in all
    // three tools, including preview agents without a numeric ID.
    const portraitTints = new Map();
    for (const [tint,ids] of [
      ['#da9da9','1031 1211 1221 1311 1401 1491 1581 1651'],
      ['#dc9575','1021 1081 1101 1151 1161 1171 1191 1241 1411 1461 1531'],
      ['#daba86','1041 1111 1121 1281 1301 1321 1391 1421 1471 1571 1591 1611 1641'],
      ['#85bcac','1011 1051 1061 1071 1251 1351 1381 1551 1621 cecilia'],
      ['#9dc2c9','1131 1271 1341 1371 1431 1541 1631'],
      ['#b9a3d5','1091 1201 1261 1291 1331 1451 1481 1501 1511 1521 1561 1661 hugie'],
      ['#c3bdb2','1141 1181 1361 1441 1601']
    ]) {
      for (const id of ids.split(' ')) portraitTints.set(id,tint);
    }
    function tintPortrait(host,id) {
      host.style.setProperty('--portrait-ink',portraitTints.get(id) || '#b8b4ae');
    }
    function teamPortrait(card,id) {
      if(!id)return;
      tintPortrait(card,id);
      card.style.setProperty('--portrait','url("'+new URL(portraitURL(id),document.baseURI).href+'")');
    }
    function hero(pane) {
      const figure = node('div','bench-hero',pane);
      figure.setAttribute('aria-hidden','true');
      const photo = node('img','bench-photo',figure);
      photo.alt = '';
      const name = node('strong','bench-name',figure);
      name.dataset.i18nSkip='';
      let last;
      return (id,caption='') => {
        if (!id) return;
        name.textContent = caption;
        if (last===id) return;
        last=id;
        const next=new Image();
        next.onload=()=>{
          if (id!==last) return;
          tintPortrait(figure,id);
          photo.classList.toggle('thumb-only',id.startsWith('data:image/'));
          photo.src=next.src;
          if (!root.hasAttribute('data-reduced') && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
            photo.animate([{opacity:.5,translate:'2% 0',scale:'1.04'},{opacity:1,translate:'0 0',scale:'1'}],
              {duration:290,easing:'cubic-bezier(.18,.72,.2,1)'});
          }
        };
        next.src=portraitURL(id);
      };
    }
    function previewPicker(panel, render) {
      const paint = card => {
        if (card) render(portraitID(card), card.querySelector(card.matches('.picker-card') ? ':scope > span' : '.team-slot-copy strong,h3')?.textContent || '');
      };
      const preview = event => paint(event.target.closest('.picker-card,.team-slot.filled,.plan-card'));
      panel.addEventListener('pointerover',preview);
      panel.addEventListener('focusin',preview);
      panel.addEventListener('pointerdown',preview);
      let prev;
      const sync = () => {
        const card = panel.querySelector('.picker-card');
        if (prev!==card && card) {
          prev=card;
          paint(Array.from(panel.querySelectorAll('.team-slot.filled')).at(-1) || card);
        }
      };
      watch(panel,sync,{childList:true,subtree:true});
      sync();
      window.addEventListener('dukelanguagechange',()=>requestAnimationFrame(()=>{
        const selected=panel.querySelector('.plan-card,.team-slot.filled');
        paint(selected || panel.querySelector('.picker-card'));
      }));
    }
    if (page==='disc-planner') {
      const deck=screen('gear','驱动盘','Discs','gear');
      const load=screen('load','导入配装','Import','import');
      const farm=screen('farm','刷盘建议','Farming','farm');
      deck.append($('.disc-profile-toolbar'),$('#disc-profile-card'));
      // Status notices belong next to the active build too, especially after a trial or example.
      const status=node('div','bench-notice',deck);
      const entry=$('#disc-import');
      // Keep agent selection and the original import control within reach in
      // every planner view. Import still owns the same form and listeners.
      cue.hidden=true;
      const actions=node('div','disc-head-actions',mast);
      actions.id='disc-head-actions';
      actions.append(screens.get('load').item);
      const preview=hero(load);
      const picture=$('#disc-profile-art');
      const updatePreview=()=>{
        tintPortrait(picture.parentElement,picture.dataset.agent);
        preview(picture.dataset.agent);
      };
      watch(picture,updatePreview,{attributes:true,attributeFilter:['data-agent']});
      updatePreview();
      const info=node('div','bench-form',load);
      label(node('h2','bench-heading',info),'导入配装','Import a build');
      info.append(entry);
      farm.append($('.disc-planning-grid'));
      const syncNotice=()=>{
        const value=[$('#disc-import-status'),$('#disc-save-status')].map(s=>s?.textContent?.trim()).filter(Boolean).join(' · ');
        if (status.textContent!==value) status.textContent=value;
      };
      status.dataset.i18nSkip='';
      watch(entry,syncNotice,{childList:true,subtree:true,characterData:true});
      syncNotice();
      // A restored showcase also has roster buttons. Leave the form only on a new import.
      const showBuild=()=>{if(current==='load')show('gear');};
      entry.addEventListener('duke:build-imported',showBuild);
      main.addEventListener('click', event=>{
        const link=event.target.closest('[data-disc-section]');
        if(link) show(link.dataset.discSection==='disc-farming'?'farm':'gear');
      },true);
    }
    if (page==='team') {
      const assembly=screen('crew','队伍编成','Squad','crew');
      const config=screen('setup','队伍配置','Build','setup');
      screen('practice','合轴跟练','Practice','practice',config);
      const workspace=$('.team-workspace'), slots=$('#team-slots'), roster=$('#team-roster');
      const rotation=$('#team-rotation');
      assembly.append(workspace,$('#team-status'));
      config.append(rotation);
      previewPicker(workspace,hero(workspace));
      const check=()=>{
        enable('setup',!rotation.hidden);
        enable('practice',!$('#team-practice').hidden);
      };
      rotation.addEventListener('duke:shared-stun',()=>{
        check();
        show('practice');
      });
      watch(rotation,check,{attributes:true,attributeFilter:['hidden']});
      watch($('#team-practice'),check,{attributes:true,attributeFilter:['hidden']});
      check();
      const redraw=()=>{
        for(const card of slots.querySelectorAll('.team-slot-card')) {
          teamPortrait(card,card.querySelector('[data-team-order-agent]')?.dataset.teamOrderAgent);
        }
      };
      const builds=()=>{
        for(const card of rotation.querySelectorAll('.rotation-build')) {
          teamPortrait(card,portraitID(card));
        }
      };
      watch(rotation,builds,{childList:true,subtree:true});
      builds();
      watch(slots,redraw);
      redraw();
      main.addEventListener('click',event=>{
        if(event.target.closest('#team-practice')) show('practice');
        if(event.target.closest('[data-rotation-control="choose-team"]')) show('crew');
      },true);
      roster.addEventListener('toggle',()=>{
        if (roster.open && current!=='crew' && current!=='info') show('crew');
      });
      $('#team-result-toggle').addEventListener('click',()=>{
        const result=$('#team-results');
        if(!result.classList.contains('team-results-folded')) result.scrollIntoView({block:'nearest'});
      });
    }
    if (page==='materials') {
      const plans=screen('plans','养成计划','Plans','crew');
      const totals=screen('totals','材料合计','Totals','cards');
      const release=screen('event','活动','Events','farm');
      const layout=$('.materials-layout'), cards=$('#materials-cards');
      const render=hero(plans);
      plans.append(layout);
      totals.append($('#materials-total'));
      release.append($('#materials-release-event'));
      const status=$('.materials-load-status');
      mast.after(status);
      const eventParts=[$('#training-event'),$('#materials-release-event')];
      const refreshEvent=()=>{
        const disabled=eventParts.some(part=>part.hidden);
        screens.get('event').item.hidden=disabled;
        if(current==='event' && disabled) show('plans');
      };
      for(const part of eventParts) watch(part,refreshEvent,{attributes:true,attributeFilter:['hidden']});
      refreshEvent();
      previewPicker(layout,render);
      const currentPlan=()=>{
        const active=cards.firstElementChild;
        if(active) render(portraitID(active),active.querySelector('h3')?.textContent);
        else if(!layout.querySelector('.picker-card')) render('1641');
      };
      const pickerPanel=$('#materials-picker-panel');
      const syncPlan=()=>{ if (pickerPanel.hidden) currentPlan(); };
      watch(cards,syncPlan);
      watch(pickerPanel,syncPlan,{attributes:true,attributeFilter:['hidden']});
      syncPlan();
    }
    const notes=screen('info','资料来源','Sources','info');
    if (page==='disc-planner') notes.append($('#disc-evidence-panel'));
    notes.append(footer);
    watch(root,()=>text.forEach(fn=>fn()),{attributes:true,attributeFilter:['lang']});
    main.id='bench';
    show(home);
    if(page==='disc-planner') {
      // Archive links and the planner's import anchors now live inside separate panes.
      const followSection=()=>{
        if(!location.hash.startsWith('#disc-')) return;
        const target=document.getElementById(location.hash.slice(1));
        const pane=target?.closest('.bench-view');
        if(!pane) return;
        const key=pane.id.slice('bench-'.length);
        show(key);
        requestAnimationFrame(()=>{
          if(current===key && target.getClientRects().length) target.scrollIntoView({block:'nearest'});
        });
      };
      followSection();
      window.addEventListener('hashchange',followSection);
    }
    document.addEventListener('keydown',event=>{
      if(event.key!=='Escape' || event.defaultPrevented || document.querySelector('dialog[open],#proxy-sections:popover-open,#disc-quick-picker:popover-open') ||
        event.target.closest('input,select,textarea,[contenteditable]')) return;
      if(current!==home) {
        show(home);
        screens.get(home).item.focus({preventScroll:true});
      }
    });
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
