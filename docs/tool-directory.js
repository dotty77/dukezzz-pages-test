/* The directory uses the same relative destinations on the main site and on Pages. */
(() => {
  'use strict';
  const header = document.querySelector('.site-header');
  const shelfTools = document.querySelector('header .meta #tools');
  const actions = shelfTools?.parentElement || header?.querySelector('.site-header-actions, .header-actions');
  if (!actions) return;

  const english = () => (window.DUKE_I18N?.language || document.documentElement.lang).startsWith('en');
  const contact = document.createElement('a');
  contact.className = 'bilibili-contact';
  contact.href = 'https://space.bilibili.com/35907345';
  contact.target = '_blank';
  contact.rel = 'noopener noreferrer';
  contact.dataset.i18nSkip = '';
  contact.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="m7.5 2.7 3.1 3.1m5.9-3.1-3.1 3.1"/>
    <rect x="2.4" y="6.2" width="19.2" height="13.7" rx="3.5"/>
    <path d="M6.2 19.9v1.3m11.6-1.3v1.3M6.9 11.8l2-.7m6.2 0 2 .7m-6.7 2.6c.5 1.2 1.3 1.3 1.6.3.5 1 1.2.9 1.7-.3"/>
  </svg>`;
  const contactLabel = document.createElement(shelfTools ? 'b' : 'span');
  contact.append(contactLabel);
  function setContactLanguage() {
    contactLabel.textContent = english() ? 'Bilibili DM' : 'B站私信';
    contact.title = english() ? 'Open the Bilibili profile and choose Message' : '打开站长的 B 站主页，点击「发消息」';
    contact.setAttribute('aria-label', english() ? 'Message the site owner on Bilibili (opens in a new tab)' : '去 B 站私信站长（新标签页打开）');
  }
  setContactLanguage();
  window.addEventListener('dukelanguagechange', setContactLanguage);
  const maps=[
    {id:'janus',zh:'雅努斯幻境',en:'Janus Illusion'},
    {id:'suburbs',zh:'城郊幻境',en:'Suburbs Illusion'},
    {id:'darkwater',zh:'黑水基地',en:'Darkwater Research Center'}
  ];
  const tapes = [
    ['maps', '探索地图', 'Explore', 'Map archive', '选择地图', 'Select map'],
    ['gallery', '物资图鉴', 'Items', 'Item index', '查看图鉴', 'Browse items'],
    ['agents', '代理人资料', 'Agents', 'Agent archive', '进入档案', 'Open archive'],
    ['banners', '卡池日历', 'Calendar', 'Signal calendar', '查看日历', 'View dates'],
    ['discs', '驱动盘规划', 'Discs', 'Drive disc lab', '开始规划', 'Plan discs'],
    ['team', '配队合轴', 'Teams', 'Team builder', '检查配队', 'Build team'],
    ['materials', '养成材料', 'Materials', 'Material planner', '计算材料', 'Plan materials'],
    ['oracle', '绳匠灵签', 'Fortune', 'Proxy fortune', '抽取灵签', 'Draw a slip'],
    ['tuning', '抽卡期望', 'Pulls', 'Expected pulls', '计算期望', 'Check odds'],
  ];
  // All routes beyond the selector run the original full tools in the same origin.
  const destinations = {
    gallery:'gallery.html', agents:'agents.html', banners:'banners.html',
    discs:'disc-planner.html', team:'team.html',
    materials:'materials.html', tuning:'banners.html#target-expectation', oracle:'oracle.html',
    janus:'index.html?map=janus', suburbs:'index.html?map=suburbs', darkwater:'darkwater-tactical.html',
    'janus-3d':'janus-3d.html','suburbs-3d':'suburbs-3d.html','darkwater-3d':'darkwater-3d.html',
  };
  const directory=[
    ...tapes,
    ...maps.map(m=>[m.id,m.zh,m.en]),
    ['janus-3d','雅努斯 3D 漫游','Janus 3D roam'],
    ['suburbs-3d','城郊 3D 漫游','Suburbs 3D roam'],
    ['darkwater-3d','黑水基地漫游','Darkwater 3D roam']
  ];
  const keywords = {
    maps:'搜打撤 贝果计划 2D 地图 operation bagel exploration',
    gallery:'物资 图鉴 蓝图 拍卖行 武备 秘闻 搜打撤 gallery collection loot gear',
    agents:'代理人资料 角色 agent directory',
    banners:'卡池 日历 banner',
    discs:'刷盘 换盘 配装 调驱动盘 展柜 毕业度 showcase graduation disc planner disc farming',
    team:'配队与合轴 合轴跟练 队伍 rotations',
    materials:'养成计划 养成计算 材料计算 养成计算器 升级 素材 farming upgrade',
    oracle:'求签 抽签 运势 fortune slip',
    tuning:'保底 概率 pity gacha odds',
    janus:'2D 地图 点位', suburbs:'2D 地图 点位',
    darkwater:'黑水基地地图 2D 点位 公文包 分层 立体 战术 能源层 实验层 阿塔庄园 floor map',
    'janus-3d':'地图 搜打撤', 'suburbs-3d':'地图 搜打撤', 'darkwater-3d':'地图 搜打撤'
  };
  function url(file) {
    if (shelfTools && file === 'maps') return '#maps';
    const path = file === 'maps' ? 'home.html#maps' : destinations[file];
    const dest = new URL(path, document.baseURI);
    if (shelfTools || english() || new URLSearchParams(location.search).has('lang')) {
      dest.searchParams.set('lang', english() ? 'en' : 'zh-CN');
    }
    return dest.href;
  }

  if (shelfTools) {
    // The shelf and the full tools use one catalogue, including the map routes.
    window.dukeTools = { maps, tapes, destinations, url };
    contact.classList.add('tool-btn');
    contact.querySelector('svg').classList.add('ico');
    shelfTools.before(contact);
  } else {
    actions.prepend(contact);
  }
  if (typeof window.HTMLDialogElement?.prototype.showModal !== 'function') return;

  function element(tag, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }
  const trigger = shelfTools || element('button', 'tool-directory-trigger');
  const triggerLabel = shelfTools ? trigger.querySelector('b') : element('span');
  if (!shelfTools) {
    trigger.type = 'button';
    trigger.dataset.i18nSkip = '';
    const gridIcon = element('span', 'tool-directory-icon');
    gridIcon.setAttribute('aria-hidden', 'true');
    trigger.append(gridIcon, triggerLabel);
    contact.after(trigger);
    document.documentElement.classList.add('has-tool-directory');
  }
  const dialog = document.querySelector('#quick') || element('dialog');
  dialog.id = shelfTools ? 'quick' : 'duke-tool-directory';
  dialog.className = 'tool-directory';
  dialog.dataset.i18nSkip = '';
  dialog.setAttribute('aria-labelledby', 'directory-title');
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', dialog.id);
  trigger.setAttribute('aria-keyshortcuts', 'Control+K Meta+K');
  dialog.innerHTML = `
    <div class="directory-cap">
      <span>DUKE / 01</span>
      <button class="close" type="button" autofocus>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>
      </button>
    </div>
    <h2 id="directory-title"></h2>
    <label class="directory-search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 6 6"/></svg>
      <input type="search" autocomplete="off" spellcheck="false" enterkeyhint="go">
      <kbd>ESC</kbd>
    </label>
    <nav class="directory-list" aria-labelledby="directory-title"></nav>
    <span class="directory-status" role="status"></span>`;
  const grip = dialog.querySelector('.directory-cap span');
  const close = dialog.querySelector('button');
  const title = dialog.querySelector('h2');
  const search = dialog.querySelector('input');
  const nav = dialog.querySelector('nav');
  const status = dialog.querySelector('[role=status]');
  if (shelfTools) {
    search.id = 'query';
    nav.id = 'list';
  } else document.body.append(dialog);

  function setLanguage() {
    const label = english() ? 'All tools' : '全部工具';
    triggerLabel.textContent = title.textContent = trigger.title = label;
    trigger.setAttribute('aria-label', label);
    search.placeholder = english() ? 'Search tools or maps…' : '搜索工具或地图…';
    search.setAttribute('aria-label', search.placeholder);
    close.setAttribute('aria-label', english() ? 'Close tool directory' : '关闭工具导航');
  }

  const arrow = element('template');
  arrow.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h19m-8-8 8 8-8 8" stroke-linejoin="miter" stroke-linecap="square"/></svg>';
  function populate() {
    const en = english();
    const words = search.value.toLowerCase().trim().split(/\s+/);
    const page = document.documentElement.dataset.page;
    const section = page === 'banners' && location.hash === '#target-expectation' ? location.hash : '';
    const map = page === 'index' && (window.mapToolAdapters?.source?.map() || new URLSearchParams(location.search).get('map'));
    const fragment = document.createDocumentFragment();
    for (const [file, zh, short, subtitle] of directory) {
      const terms = [file, zh, short, subtitle, keywords[file]].join(' ').toLowerCase();
      if (!words.every(word => terms.includes(word))) continue;
      const link = element('a'), more = element('small');
      link.href = url(file);
      more.textContent = en ? zh : subtitle || short;
      link.append(en ? short : zh, more, arrow.content.cloneNode(true));
      if ((shelfTools && file === 'maps' && location.hash === '#maps') ||
          (!shelfTools && link.pathname.endsWith('/' + page + '.html') && link.hash === section &&
          (page !== 'index' || file === map))) link.setAttribute('aria-current', 'page');
      fragment.append(link);
    }
    const count = fragment.childElementCount;
    if (!count) {
      const info = element('p');
      info.textContent = en ? 'No results. Try a different keyword.' : '未找到工具，试试其他关键词。';
      fragment.append(info);
    }
    status.textContent = search.value.trim() ? (en ? count + (count === 1 ? ' tool' : ' tools') : '找到 ' + count + ' 个工具') : '';
    nav.replaceChildren(fragment);
    nav.scrollTop = 0;
  }
  setLanguage();
  const switcher = document.querySelector('.agent-page-switch');
  function revealCurrentTab() {
    const active = switcher?.contains(document.activeElement)
      ? document.activeElement.closest('a[href]') : switcher?.querySelector('[aria-current="page"]');
    if (!active || switcher.scrollWidth <= switcher.clientWidth) return;
    const item = active.getBoundingClientRect(), strip = switcher.getBoundingClientRect();
    if (item.right > strip.right) switcher.scrollLeft += item.right - strip.right + 4;
    else if (item.left < strip.left) switcher.scrollLeft += item.left - strip.left - 4;
  }
  switcher?.addEventListener('focusin', revealCurrentTab);
  requestAnimationFrame(revealCurrentTab);
  let focusAfterClose = trigger;
  function openDirectory(focusSearch, opener = trigger) {
    if (!dialog.open) {
      focusAfterClose = opener;
      search.value = '';
      populate();
      dialog.showModal();
      dialog.scrollTop = 0;
      document.documentElement.classList.add('tool-directory-open');
      trigger.setAttribute('aria-expanded', 'true');
    }
    if (focusSearch) search.focus({preventScroll:true});
  }
  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', event => openDirectory(!event.detail || matchMedia('(pointer:fine)').matches));
  document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return;
    if (event.defaultPrevented || event.isComposing || document.pointerLockElement || document.body.classList.contains('leaving') ||
        document.querySelector('dialog[open]') || event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    event.preventDefault();
    openDirectory(true, document.activeElement === document.body ? trigger : document.activeElement);
  });
  search.addEventListener('input', populate);
  close.addEventListener('click', () => dialog.close());
  let gripDrag = null;
  function clearGripDrag() {
    gripDrag = null;
    dialog.removeAttribute('data-dragging');
    dialog.style.removeProperty('--directory-drag-y');
  }
  grip.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.pointerType === 'mouse') return;
    event.preventDefault();
    gripDrag = {id:event.pointerId, startY:event.clientY};
    grip.setPointerCapture(event.pointerId);
    dialog.setAttribute('data-dragging', '');
  });
  grip.addEventListener('pointermove', event => {
    if (gripDrag?.id !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - gripDrag.startY);
    dialog.style.setProperty('--directory-drag-y', distance + 'px');
  });
  grip.addEventListener('pointerup', event => {
    if (gripDrag?.id !== event.pointerId) return;
    if (event.clientY - gripDrag.startY >= 64) {
      dialog.close();
    }
    clearGripDrag();
  });
  grip.addEventListener('lostpointercapture', clearGripDrag);
  // Some touch browsers wait until release to apply :active to a scrolling link.
  let touchLink = null;
  function clearTouchLink() {
    touchLink?.link.removeAttribute('data-touch-pressed');
    touchLink = null;
  }
  nav.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    clearTouchLink();
    const link = event.target.closest('a[href]');
    if (!event.isPrimary || !link) return;
    touchLink = { link, x: event.clientX, y: event.clientY, id: event.pointerId };
    link.setAttribute('data-touch-pressed', '');
  }, { passive: true });
  nav.addEventListener('pointermove', event => {
    if (touchLink?.id === event.pointerId && Math.hypot(event.clientX - touchLink.x, event.clientY - touchLink.y) > 8) {
      clearTouchLink();
    }
  }, { passive: true });
  nav.addEventListener('pointerup', clearTouchLink);
  nav.addEventListener('pointercancel', clearTouchLink);
  nav.addEventListener('lostpointercapture', clearTouchLink);
  nav.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (shelfTools || link.pathname !== location.pathname || link.search !== location.search) return;
    const target = link.hash && document.getElementById(link.hash.slice(1));
    if (target) {
      target.tabIndex = -1;
      focusAfterClose = target;
    }
    dialog.close();
  });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.isComposing || event.keyCode === 229) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      dialog.close();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    // A native search field consumes Escape to clear its text before the dialog cancels.
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.close();
      return;
    }
    const links = Array.from(nav.querySelectorAll('a'));
    if (!links.length) return;
    const index = links.indexOf(document.activeElement);
    if (index === -1 && document.activeElement !== search) return;
    if (event.key === 'Enter' && document.activeElement === search) {
      event.preventDefault();
      links[0].click();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (event.key === 'ArrowDown') links[(index + 1) % links.length].focus();
      else if (index === 0) search.focus();
      else links[index < 0 ? links.length - 1 : index - 1].focus();
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return; // A new invocation can precede the previous close event.
    clearGripDrag();
    clearTouchLink();
    document.documentElement.classList.remove('tool-directory-open');
    trigger.setAttribute('aria-expanded', 'false');
    (focusAfterClose?.isConnected ? focusAfterClose : trigger).focus({preventScroll: true});
    focusAfterClose = trigger;
  });
  window.addEventListener('dukelanguagechange', () => {
    setLanguage();
    requestAnimationFrame(revealCurrentTab);
    if (dialog.open) populate();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted && dialog.open) dialog.close();
  });
})();

/* Native text fields and select pickers can match :focus-visible even after a tap. */
(() => {
  const root = document.documentElement;
  document.addEventListener('pointerdown', () => root.setAttribute('data-pointer-focus', ''), { capture: true, passive: true });
  document.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const target = event.target;
    const editor = target instanceof Element && (target.isContentEditable || target.matches(
      'textarea, input:not([type]), input:is([type="text"], [type="search"], [type="url"], [type="email"], [type="number"], [type="password"], [type="tel"])'
    ));
    if (editor) {
      // Editing a clicked field keeps its caret without introducing a keyboard-navigation ring.
      const navigates = ['Tab', 'Escape', 'F6', 'Enter'].includes(event.key) ||
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') ||
        (target.getAttribute('role') === 'combobox' && ['ArrowUp', 'ArrowDown'].includes(event.key));
      if (!navigates) return;
    }
    root.removeAttribute('data-pointer-focus');
  }, true);
  window.addEventListener('pageshow', event => {
    if (event.persisted) root.removeAttribute('data-pointer-focus');
  });

  document.addEventListener('change', event => {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement) || select.disabled || !select.isConnected ||
        !matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    const surface = select.closest('.language-switch, .select-field, .wall-filter') || select;
    surface.animate([{ backgroundColor: 'var(--field-open)' }, {}], { duration: 210, easing: 'ease-out' });
  });
})();
