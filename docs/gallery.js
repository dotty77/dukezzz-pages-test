import {auctionQueryKeys, readAuctionFilters, writeAuctionFilters, splitAuctionQuery} from './auction-filters.js?v=20261210-map-update-1';
import {createSpritePlayer, prefetchAnimation} from './gallery-media.js?v=20261202-native-R20975646';
import {renderItemSources} from './item-sources.js?v=20261202-pages-live34-1';

const $ = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain = value => String(value ?? '').replace(/<[^>]*>/g, '').replace(/\\n/g, '\n').trim();
const number = value => Number(value).toLocaleString('zh-CN');
const qualities = {1:{name:'C',color:'#35835e'},2:{name:'B',color:'#4178c1'},3:{name:'A',color:'#9463c0'},4:{name:'S',color:'#a97819'},5:{name:'Z',color:'#cf343a'}};
// Site display categories; keep the original client taxonomy in the catalog data.
const categoryOverrides = {'4360046':'贵重物品'};
const state = {version:null, items:[], media:{}, metadata:{}, category:'all', rarity:'all', cells:'all', motion:'all', search:'', sort:'quality', favoritesOnly:false, shown:72, selected:null, filtered:[], ready:false};
const favoritesKey = 'bagel-gallery-favorites-v1';
let favorites = new Set(), storageAvailable = true;
try { const saved = JSON.parse(localStorage.getItem(favoritesKey) || '[]'); if (Array.isArray(saved)) favorites = new Set(saved.map(String)); } catch { storageAvailable = false; }
let player = null, mediaGeneration = 0, currentMedia = 'static', mediaAbort = null;
let intentTimer = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const collections = {};
const betaMode = () => state.version === 'beta35';
const auctionMode = () => state.version === 'auction';
const rememberedFilters = new Map();
const filterDefaults = {category:'all', rarity:'all', cells:'all', motion:'all', search:'', sort:'quality', favoritesOnly:false, shown:72};
const favoriteKey = id => auctionMode() ? 'auction:' + id : id;
const localized = (zh, en) => window.DUKE_I18N?.language === 'en' ? en : zh;
const itemName = item => (betaMode() || auctionMode()) ? localized(item.name, item.nameEn || item.name) : window.DUKE_I18N.t(item.name);

function auctionCategory(item) {
  return localized(item.category, item.categoryEn || item.category);
}
function auctionName(item) {
  const variant = localized(item.variantLabel, item.variantLabelEn || item.variantLabel);
  return variant ? itemName(item) + ' · ' + variant : itemName(item);
}
function auctionCellCount(size) {
  const dimensions = /^([1-9]\d*)×([1-9]\d*)$/.exec(size);
  return dimensions ? Number(dimensions[1]) * Number(dimensions[2]) : null;
}
function cellLabel(cells) {
  return localized(cells + ' 格', cells + (cells === 1 ? ' cell' : ' cells'));
}
function auctionFootprint(item) {
  return item.cells ? localized('占 ', '') + cellLabel(item.cells) : '';
}
function renderAuctionCellOptions() {
  const select = $('auction-cells-filter');
  select.parentElement.hidden = !auctionMode();
  if (!auctionMode()) return;
  const sizes = [...new Set(state.items.map(item => item.cells).filter(Number.isInteger))].sort((a,b) => a-b);
  select.replaceChildren(new Option(localized('全部格数','All sizes'),'all'),
    ...sizes.map(cells => new Option(cellLabel(cells), String(cells))));
  select.value = state.cells;
}
function auctionCard(item) {
  const name = auctionName(item);
  const footprint = auctionFootprint(item);
  const badge = footprint ? `<span class="auction-footprint">${escape(footprint)}</span>` : '';
  const rank = quality(item);
  const artwork = imageMarkup(item);
  const heart = favorites.has(favoriteKey(item.id)) ? '<span class="card-favorite" aria-hidden="true">★</span>' : '';
  return `<button class="item-card auction-card" type="button" data-id="${escape(item.id)}" data-rarity="${escape(item.rarity ?? '')}" style="--quality:${rank.color}" aria-label="${escape([name, footprint].filter(Boolean).join(', '))}">
    <span class="card-art">${artwork}${badge}${heart}</span><span class="card-copy"><span class="card-meta"><span class="card-rarity">${escape(rank.name)}</span><span class="card-category">${escape(auctionCategory(item))}</span></span><b class="card-name">${escape(name)}</b>${item.price == null ? '' : `<span class="card-price"><span>${priceText(item)}</span><small>${localized('拍卖估值','Appraisal')}</small></span>`}</span></button>`;
}

function betaCard(item) {
  const name = itemName(item);
  const q = quality(item);
  const category = localized(item.category, item.categoryEn || item.category);
  const art = icon(item);
  const image = art ? `<img class="beta-icon" src="${escape(art)}" alt="" loading="lazy" width="44" height="44">` : '';
  const favorite = favorites.has(item.id) ? '<span class="favorite-mark" aria-hidden="true">★</span>' : '';
  return `<button class="item-card beta-card" type="button" data-id="${escape(item.id)}" data-rarity="${escape(item.rarity)}"
    style="--quality:${q.color}" aria-label="${escape(name)}">${image}<span class="card-copy">
    <span class="card-meta"><span class="card-rarity">${escape(q.name)}</span><span class="card-category">${escape(category)}</span>${favorite}</span>
    <b class="card-name">${escape(name)}</b></span></button>`;
}

function previewEdition(meta) {
  return meta.branch === 'creator' ? localized('创作者预览', 'Creator Preview') : localized('测试服', 'Beta');
}

function betaCitation(item) {
  const meta = state.metadata;
  const label = `Gachabase · ${meta.version} ${previewEdition(meta)} · D${meta.designRevision} / R${meta.resourceRevision}`;
  const url = localized(item.source.url, item.source.urlEn || item.source.url);
  const translation = item.translation || {};
  const translated = [translation.nameEn === 'duke' && 'name', translation.descriptionEn === 'duke' && 'effect'].filter(Boolean);
  const note = translated.length && localized(false, true) ? `<p>DUKE translation: ${translated.join(' and ')}.</p>` : '';
  return `<p><a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)} ↗</a></p>${note}`;
}

function quality(item) { if (auctionMode() && item.rarityLabel) return {name: localized(item.rarityLabel, item.rarityLabelEn || item.rarityLabel), color: qualities[item.rarity]?.color || '#aebaa7'}; return qualities[item.rarity] || {name:item.rarityLabel || '—',color:'#aebaa7'}; }
function media(item) { if (betaMode() || auctionMode()) return {}; return state.media[item.id] || item.media || {}; }
function animation(item) { const a = media(item).animation; return a?.src && a.status !== 'pending' ? a : null; }
function motionStatus(item) { return animation(item) ? 'animated' : media(item).animation?.status === 'pending' || item.hasAnimation || item.displayResource ? 'pending' : 'static'; }
function icon(item) { if (auctionMode()) return item.icon || item.original; if (betaMode()) return collections[state.version].icons[item.iconKey] || state.media[item.id]?.icon || null; const m = media(item); return m.icon || m.thumbnail || item.icon || null; }
function normalize(item) {
  const originalCategory=plain(item.category || item.categoryName || '其他物资');
  return {...item, id:String(item.id), name:plain(item.name || `物资 ${item.id}`), description:plain(item.description || item.desc), originalCategory, category:categoryOverrides[String(item.id)] || originalCategory, rarity:Number(item.rarity), price:item.price ?? item.value ?? null};
}
function imageMarkup(item, eager = false, src = icon(item)) {
  return src ? `<img src="${escape(src)}" alt="${escape(auctionMode() ? auctionName(item) : item.name)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" width="160" height="160">` : '<span class="missing-art">图像暂缺</span>';
}
function handleImageErrors(container) {
  container.querySelectorAll('img').forEach(img => img.addEventListener('error', () => { const fallback = document.createElement('span'); fallback.className='missing-art';fallback.textContent='图像读取失败';img.replaceWith(fallback); }, {once:true}));
}
function priceText(item) { return item.price !== null ? number(item.price) : '—'; }
function categories() { const order=['贵重物品','门禁卡','战术棱镜','抗蚀器','背包','异体刃','骸影','战术道具','材料','蓝图','迷宫造物','活动物品','任务道具','货币','特殊物品'];return [...new Set(state.items.map(i=>i.category))].sort((a,b)=>order.indexOf(a)-order.indexOf(b)); }
function categoryMatches(item,category) { return category==='all'||category===item.category; }
function renderCategories() {
  $('category-tabs').innerHTML = ['all',...categories()].map(category => `<button type="button" data-category="${escape(category)}" aria-pressed="${state.category === category}">${escape(category === 'all' ? (auctionMode() ? localized('全部藏品','All collectibles') : '全部物资') : auctionMode() ? auctionCategory(state.items.find(i=>i.category === category)) : category)}<span>${state.items.filter(i=>categoryMatches(i,category)).length}</span></button>`).join('');
}
function updateFilters() {
  const query = auctionMode() ? splitAuctionQuery(state.search) : {size:null, text:state.search};
  state.filtered = state.items.filter(item =>
    categoryMatches(item,state.category) &&
    (state.rarity === 'all' || String(item.rarity) === state.rarity) &&
    (state.cells === 'all' || item.cells === Number(state.cells)) &&
    (state.motion === 'all' || motionStatus(item) === state.motion) &&
    (!state.favoritesOnly || favorites.has(favoriteKey(item.id))) &&
    (!query.size || item.size === query.size) &&
    (!query.text || window.DUKE_I18N.matches([item.name,item.nameEn,item.description,item.descriptionEn,item.id,item.category,item.categoryEn,item.variantLabel,item.variantLabelEn,...(item.tags||[])],query.text))
  );
  const byName = (a,b) => itemName(a).localeCompare(itemName(b),window.DUKE_I18N.language) || a.id.localeCompare(b.id);
  state.filtered.sort(state.sort === 'name' ? byName : state.sort === 'price-desc' ? (a,b) => (b.price ?? -1) - (a.price ?? -1) || byName(a,b) : state.sort === 'price-asc' ? (a,b) => (a.price ?? Infinity) - (b.price ?? Infinity) || byName(a,b) : (a,b) => b.rarity - a.rarity || (b.price ?? -1) - (a.price ?? -1) || byName(a,b));
  renderGrid();
}
function filterSeasonNotes() {
  const notes = $('season34-materials');
  let matches = 0;
  for (const row of notes.querySelectorAll('[data-search]')) {
    const hit = window.DUKE_I18N.matches(row.dataset.search, state.search);
    row.hidden = !hit;
    if (hit) matches++;
  }
  notes.hidden = betaMode() || auctionMode() || !matches;
  if (state.search && !notes.hidden) {
    if (!notes.hasAttribute('data-search-open')) notes.dataset.searchOpen = String(notes.open);
    notes.open = true;
  } else if (notes.hasAttribute('data-search-open')) {
    notes.open = notes.dataset.searchOpen === 'true';
    delete notes.dataset.searchOpen;
  }
  return Boolean(state.search && !notes.hidden);
}

function hasActiveFilters() {
  return Boolean(state.search || state.category !== 'all' || state.rarity !== 'all' || state.cells !== 'all' || state.motion !== 'all' || state.favoritesOnly || (auctionMode() && state.sort !== 'quality'));
}
function renderResultCount(showSeasonMatch = filterSeasonNotes()) {
  const count = state.filtered.length;
  const visible = Math.min(count, state.shown);
  const id = new URLSearchParams(location.hash.slice(1)).get('item');
  let text = localized(`找到 ${count} 件物资`, `Found ${count} ${count === 1 ? 'item' : 'items'}`);
  if (auctionMode()) text = localized(`找到 ${count} 件藏品`, `Found ${count} collectible${count === 1 ? '' : 's'}`);
  if (count > visible) text += localized(` · 已展示 ${visible} 件`, ` · Showing ${visible}`);
  if (!hasActiveFilters() && id && !state.items.some(item => item.id === id)) {
    text = localized('本版本未收录此物资编号', 'This item ID is absent from this version.');
  } else if (showSeasonMatch && !count) {
    text = localized('找到相关赛季说明', 'Matching season notes');
  }
  $('result-count').textContent = text;
}

function renderGrid() {
  const visible = state.filtered.slice(0,state.shown);
  $('item-grid').innerHTML = visible.map(item => {
    if (auctionMode()) return auctionCard(item);
    if (betaMode()) return betaCard(item);
    const q = quality(item), motion = motionStatus(item);
    return `<button class="item-card" type="button" data-id="${escape(item.id)}" data-rarity="${escape(item.rarity)}" style="--quality:${q.color}" aria-label="查看${escape(item.name)}${motion === 'animated' ? '，含动态展示' : ''}"><div class="card-art"><span class="game-item-tile">${imageMarkup(item)}</span>${favorites.has(item.id)?'<span class="card-favorite" aria-label="已收藏">★</span>':''}${motion === 'animated'?'<span class="card-motion">▷ 动态</span>':''}</div><div class="card-copy"><span class="card-meta"><span class="card-rarity">${escape(q.name)} 级</span><span class="card-category">${escape(item.category)}</span></span><b class="card-name">${escape(item.name)}</b><span class="card-price"><span>${priceText(item)}</span><small>${item.price !== null ? '配置价值' : '未标价值'}</small></span></div></button>`;
  }).join('');
  handleImageErrors($('item-grid'));
  const showSeasonMatch = filterSeasonNotes();
  renderResultCount(showSeasonMatch);
  $('empty-state').hidden = state.filtered.length > 0 || showSeasonMatch;
  $('load-more').hidden = visible.length >= state.filtered.length;
  $('load-more').textContent = `继续浏览 · 还有 ${state.filtered.length - visible.length} 件 ↓`;
  $('clear-filters').hidden = !hasActiveFilters();
  $('favorites-only').setAttribute('aria-pressed', String(state.favoritesOnly));
  $('favorites-only').textContent = `${state.favoritesOnly ? '★' : '☆'} 收藏${state.favoritesOnly ? ` ${state.items.filter(item => favorites.has(favoriteKey(item.id))).length}` : ''}`;
}
let editingSearch = false;
function syncAuctionFiltersURL(replace = false) {
  if (!auctionMode()) return;
  const url = new URL(location.href);
  writeAuctionFilters(url.searchParams, state);
  if (url.href === location.href) return;
  if (replace) history.replaceState(history.state, '', url);
  else history.pushState(null, '', url);
}
function resetFilters() {
  if (auctionMode()) state.sort = $('sort-order').value = 'quality';
  Object.assign(state, {category:'all',rarity:'all',cells:'all',motion:'all',search:'',favoritesOnly:false,shown:72});
  $('auction-cells-filter').value = 'all';
  $('item-search').value='';$('rarity-filter').value='all';$('motion-filter').value='all';renderCategories();updateFilters();
}
function renderFeatured() {
  const pool = state.items.filter(item => animation(item) && icon(item));
  const item = pool.find(i => /王下一桶/.test(i.name)) || pool.sort((a,b) => (b.price ?? 0) - (a.price ?? 0))[0] || state.items.find(i => icon(i));
  if (!item) { $('featured-name').textContent='物资档案';return; }
  $('featured').disabled=false;$('featured').dataset.id=item.id;$('featured').setAttribute('aria-label',`查看${item.name}`);
  $('featured').style.setProperty('--quality',quality(item).color);
  $('featured').dataset.rarity=String(item.rarity);
  $('featured-art').innerHTML=`<span class="game-item-tile">${imageMarkup(item,true)}</span>`;handleImageErrors($('featured-art'));
  $('featured-name').textContent=item.name;$('featured-category').textContent=item.category;$('featured-rarity').textContent=quality(item).name;
}
function fact(label,value,className='') { return value !== null && value !== undefined && value !== '' ? `<dt>${escape(label)}</dt><dd class="${className}">${escape(value)}</dd>` : ''; }
function renderItemRules(item) {
  let element=$('item-tutorial-rules');
  if(!element){element=document.createElement('details');element.id='item-tutorial-rules';element.className='drop-more';}
  $('item-description').after(element);
  const rules=item.tutorialRules;element.hidden=!rules;element.open=false;
  element.innerHTML=rules?`<summary>${escape(rules.title)}</summary>${rules.paragraphs.map(text=>`<p class="drop-note">${escape(text)}</p>`).join('')}<p class="drop-footnote"><a href="${escape(rules.sourceUrl)}" target="_blank" rel="noreferrer">${escape(rules.sourceLabel)} ↗</a></p>`:'';
}
function showsAcquisition(item) {
  if (betaMode() || auctionMode()) return false;
  return item.originalCategory === '门禁卡' || item.originalCategory === '贵重物品' || [13012, 13013, 14701].includes(item.categoryId) || item.id === '4311022';
}
function renderFacts(item) {
  if (auctionMode()) {
    $('item-facts').innerHTML = fact(localized('拍卖估值','Appraisal'), item.price == null ? null : number(item.price), 'fact-price')
      + fact(localized('占用空间','Size'), [auctionFootprint(item), item.size].filter(Boolean).join(' · '))
      + fact(localized('藏品编号','Collectible ID'), item.id);
    return;
  }
  if (betaMode()) {
    $('item-facts').innerHTML = fact('等级', item.level) + fact('物资编号', item.id);
    return;
  }
  const fields = [fact('配置价值', item.price !== null ? `${number(item.price)} 齿轮硬币` : '未标明', 'fact-price')];
  if(item.stackMax != null)fields.push(fact('叠加上限',number(item.stackMax)));
  if(item.level != null)fields.push(fact('等级',item.level));
  if(item.size)fields.push(fact('占用空间',typeof item.size === 'object' ? `${item.size.width} × ${item.size.height}` : item.size));
  if(item.useDescription)fields.push(fact('用途',plain(item.useDescription)));
  if(item.obtainDescription && !showsAcquisition(item))fields.push(fact('获取说明',plain(item.obtainDescription)));
  if(item.introducedVersion)fields.push(fact('新增版本',item.introducedVersion));
  if(item.availabilityLabel)fields.push(fact('收录状态',item.availabilityLabel));
  fields.push(fact('物资编号',item.id));
  $('item-facts').innerHTML=fields.join('');
}
function sourceMarkup(item) {
  if (auctionMode()) return '';
  if (betaMode()) return betaCitation(item);
  const m=media(item), a=animation(item), lines = [];
  lines.push(`客户端版本：${state.metadata.version || '版本待核对'}。物资数值与文本按正式配置编号关联。`);
  if (item.source)lines.push(typeof item.source === 'string' ? item.source : JSON.stringify(item.source));
  if (m.evidence)lines.push(typeof m.evidence === 'string' ? m.evidence : JSON.stringify(m.evidence));
  if (a)lines.push(`动画：${a.frameCount || a.frames?.length || (a.columns || 8) * (a.rows || 8)} 帧。${a.fpsVerified ? `原配置播放速度 ${a.fps} 帧/秒。` : `网页浏览速度 ${a.fps || 24} 帧/秒；原作播放速度尚待核对。`}序列帧来自客户端原始图集。起始方向和循环方式采用网页浏览设置，尚未恢复原作参数。`);
  if (item.evidence)lines.push(`配置记录：物品 ${item.evidence.globalItem?.rowId || item.id}；模式表 ${item.evidence.modeItem?.table || '见原始资料'}。`);
  return lines.map(line=>`<p>${escape(line)}</p>`).join('') + `<a href="${escape(item.evidence.sourceUrl)}/FileCfg/ZKItemTemplateTb.json" target="_blank" rel="noreferrer" data-i18n-en="Release item configuration ↗">正式物资配置 ↗</a>`;
}
function saveFavorites() { try { localStorage.setItem(favoritesKey, JSON.stringify([...favorites]));return true; } catch { storageAvailable=false;return false; } }
function renderFavorite() { const selected = favorites.has(favoriteKey(state.selected?.id));$('favorite-item').textContent=selected?'★ 已收藏':'☆ 收藏物资';$('favorite-item').setAttribute('aria-pressed',String(selected)); }
function showItem(id, {updateURL=true} = {}) {
  const item=state.items.find(item=>item.id===String(id));if(!item)return;
  if (updateURL) {
    const url = new URL(location.href);
    url.hash = 'item=' + encodeURIComponent(item.id);
    if ($('item-dialog').open) history.replaceState(history.state, '', url);
    else history.pushState({...history.state, galleryFromList:true}, '', url);
  }
  state.selected=item;$('item-dialog').style.setProperty('--quality',quality(item).color);
  $('item-dialog').dataset.rarity=String(item.rarity);
  $('item-number').textContent=`物资档案 / ${item.id}`;$('item-title').textContent=betaMode() ? itemName(item) : item.name;$('item-rarity').textContent=`${quality(item).name} 级`;$('item-category').textContent=betaMode() ? localized(item.category, item.categoryEn || item.category) : item.category;
  const auction = auctionMode();
  if (auction) {
    $('item-title').textContent = auctionName(item);
    $('item-rarity').textContent = quality(item).name;
    $('item-category').textContent = auctionCategory(item);
    $('item-number').textContent = localized('拍卖藏品','Auction collectible') + ' / ' + item.id;
  } else if (betaMode()) $('item-number').textContent = previewEdition(state.metadata) + ' / ' + item.id;
  const original = $('auction-original');
  const art = auction && (item.original || item.icon);
  original.hidden = !art;
  const download = $('auction-download');
  download.hidden = !art;
  if (art) {
    original.href = download.href = art;
    const suffix = new URL(art, document.baseURI).pathname.match(/\.(png|webp|jpe?g)$/i)?.[1] || 'png';
    download.download = auctionName(item).replace(/[<>:"/\\|?*]/g, '_') + '-' + item.id + '.' + suffix;
  } else {
    original.removeAttribute('href');
    download.removeAttribute('href');
  }
  const counterpart = $('bagel-counterpart');
  counterpart.hidden = !(auction && item.linkedItemId);
  if (!counterpart.hidden) {
    const url = new URL(location.href);
    for (const param of ['collection','version','show',...auctionQueryKeys]) url.searchParams.delete(param);
    url.hash = 'item=' + encodeURIComponent(item.linkedItemId);
    counterpart.href = url.href;
  } else counterpart.removeAttribute('href');
  const description = (auction || betaMode()) ? localized(item.description, item.descriptionEn || item.description) : item.description;
  const descriptions=[description,localized(item.sourceNote, item.sourceNoteEn || item.sourceNote),item.detailDescription,item.researchDescription].filter(Boolean);
  if(!descriptions.length)descriptions.push('当前配置未提供物资说明。');
  $('item-description').replaceChildren(...descriptions.flatMap((text,index)=>{const part=document.createElement('span');part.textContent=text;return index?['\n\n',part]:[part];}));
  let sources=$('item-drop-sources');if(!sources){sources=document.createElement('section');sources.id='item-drop-sources';sources.className='item-drop-sources';sources.setAttribute('aria-label','物资产出来源');$('item-description').after(sources);}sources.hidden=!showsAcquisition(item);if(!sources.hidden)renderItemSources(item,sources);else{sources.dataset.item='';sources.replaceChildren();}
  renderVersionComparison(item);
  renderItemRules(item);renderFacts(item);renderFavorite();renderTvLink(item);$('item-action-status').textContent='';$('item-evidence').innerHTML=sourceMarkup(item);
  $('item-evidence').parentElement.open=false;
  $('exhibit-stage').classList.remove('enlarged');$('media-enlarge').setAttribute('aria-pressed','false');$('media-enlarge').textContent='放大查看';
  $('media-dynamic').hidden=!animation(item);
  if(!$('item-dialog').open)$('item-dialog').showModal();
  $('item-dialog').scrollTop=0;
  $('beta-detail-icon')?.remove();
  if (betaMode()) {
    disposeMedia();
    const art = icon(item);
    if (art) {
      const image = document.createElement('img');
      image.id = 'beta-detail-icon'; image.src = art; image.alt = '';
      $('item-category').after(image);
    }
  } else {
    setMedia(animation(item) ? 'dynamic' : 'static');
  }
  updatePreviousNext();
}
// Valuables with a TV channel link to it; the wall's manifest loads the first time one is opened.
let tvChannels=null;
function tvChannelMap() {
  tvChannels??=fetch('assets/tv-wall/manifest.json?v=20261021-v33-launch-1').then(response=>{if(!response.ok)throw Error(`TV manifest ${response.status}`);return response.json();})
    .then(records=>new Map(records.filter(record=>record.itemId).map(record=>[String(record.itemId),record.code]))).catch(()=>{tvChannels=null;return new Map();});
  return tvChannels;
}
function renderTvLink(item) {
  const button=$('item-tv-link');button.hidden=true;
  if(auctionMode() || item.originalCategory!=='贵重物品')return;
  tvChannelMap().then(channels=>{if(state.selected?.id===item.id)button.hidden=!channels.has(item.id);});
}
function selectedList() { if(state.filtered.some(i=>i.id===state.selected?.id))return state.filtered;return state.favoritesOnly ? [state.selected,...state.filtered].filter(Boolean) : state.items; }
function updatePreviousNext() { const list=selectedList();$('previous-item').disabled=list.length<2;$('next-item').disabled=list.length<2; }
function stepItem(delta) { const list=selectedList(),index=list.findIndex(i=>i.id===state.selected?.id);if(list.length)showItem(list[(index+delta+list.length)%list.length].id); }
function disposeMedia() { mediaGeneration++;mediaAbort?.abort();mediaAbort=null;player?.dispose();player=null;$('media-play').hidden=true;$('exhibit-stage').replaceChildren(); }
function playbackControls() { $('media-play').textContent=player?.playing ? '暂停' : '播放'; }
async function setMedia(kind) {
  disposeMedia();const generation=mediaGeneration,item=state.selected;if(!item)return;
  currentMedia=kind;$('media-static').setAttribute('aria-pressed',String(kind==='static'));$('media-dynamic').setAttribute('aria-pressed',String(kind==='dynamic'));
  const stage=$('exhibit-stage'), a=animation(item);
  if(kind==='static'||!a){stage.innerHTML=imageMarkup(item,true,auctionMode() ? item.original || icon(item) : icon(item));handleImageErrors(stage);$('media-note').textContent=motionStatus(item)==='pending'?'该物资配置了展示资源，动态尚待接入核实。':'客户端原始物资图标';return;}
  $('media-note').textContent='正在加载原始动画…';
  stage.innerHTML=imageMarkup(item,true);handleImageErrors(stage);
  const canvas=document.createElement('canvas');canvas.hidden=true;canvas.setAttribute('aria-label',`${item.name}的原始序列帧动画`);stage.append(canvas);
  mediaAbort=new AbortController();
  let waiting=false, playbackError=false;
  const updateNote=()=>{
    if(generation!==mediaGeneration||!player)return;
    $('media-note').textContent=playbackError?'后续动画暂未加载成功，点击播放重试。':waiting?'正在缓冲后续画面…':`原始物资动画 · ${player.count} 帧${a.fpsVerified ? '' : ` · 浏览速度 ${player.fps} 帧/秒（原速待核对）`}${reducedMotion.matches&&!player.playing ? ' · 点击播放' : ''}`;
  };
  try {
    const created=await createSpritePlayer(canvas,a,{
      signal:mediaAbort.signal,
      onFrame:()=>{if(playbackError||waiting){playbackError=false;waiting=false;updateNote();}},
      onBuffering:value=>{waiting=value;updateNote();},
      onError:()=>{playbackError=true;updateNote();playbackControls();}
    });
    if(generation!==mediaGeneration||!$('item-dialog').open){created.dispose();return;}
    stage.replaceChildren(canvas);canvas.hidden=false;
    player=created;
    if(!reducedMotion.matches)player.play();
    $('media-play').hidden=false;playbackControls();
    updateNote();
  } catch(error) {
    if(generation!==mediaGeneration)return;
    stage.innerHTML=imageMarkup(item,true);handleImageErrors(stage);$('media-note').textContent=`动画读取失败，已显示原始图标。${error.message}`;
  }
}
function renderVersionComparison(item) {
  const panel = $('item-version-comparison');
  const latest = collections.beta35;
  panel.hidden = true;
  panel.replaceChildren();
  if (!betaMode() || !latest) return;
  if (latest.removedIds.includes(Number(item.id))) {
    panel.textContent = localized('3.5 测试版已移除此编号', 'This ID was removed in the 3.5 beta.');
  } else {
    const comparison = latest.comparisons.find(entry => entry.ids.includes(Number(item.id)));
    if (!comparison) return;
    const title = document.createElement('b');
    title.textContent = localized(comparison.label, comparison.labelEn);
    panel.append(title);
    for (const [version, value] of Object.entries(comparison.values)) {
      const current = version === state.version;
      const el = document.createElement(current ? 'strong' : 'a');
      if (!current) {
        const url = new URL(location.href);
        url.searchParams.set('version', version);
        url.hash = 'item=' + item.id;
        el.href = url.href;
      }
      const meta = collections[version].metadata;
      el.textContent = meta.version.split('.').slice(0, 2).join('.') + ' ' + previewEdition(meta) + ' ' + value;
      panel.append(el);
    }
  }
  panel.hidden = false;
}

function renderAbout() {
  if (auctionMode()) {
    const meta = state.metadata;
    $('about-content').innerHTML = '<dl>' + fact(localized('客户端版本','Game version'), meta.version)
      + fact(localized('拍卖大亨藏品','Auction collectibles'), number(state.items.length))
      + fact(localized('亦收录于贝果图鉴','Also in Operation Bagel'), meta.linkedCount) + '</dl>';
    return;
  }
  if (betaMode()) {
    const meta = state.metadata;
    $('about-content').innerHTML = '<dl>' + fact(previewEdition(meta),meta.version) +
      fact(localized('物资数','Items'),state.items.length) + fact(localized('数据来源','Source'),'Gachabase') +
      fact(localized('修订','Revision'),`D${meta.designRevision} / R${meta.resourceRevision}`) + '</dl>';
    return;
  }
  const meta=state.metadata, animated=state.items.filter(i=>animation(i)).length, missing=state.items.filter(i=>!icon(i)).length;
  const notes=meta.notes || meta.coverageNotes || [];
  $('about-content').innerHTML=`<dl>${fact('客户端版本',meta.version || '3.1.0')}${fact('收录物资',`${state.items.length} 件`)}${fact('可播放原始动画',`${animated} 件`)}${fact('图像暂缺',`${missing} 件`)}</dl><h3>收录依据</h3><p>${escape(meta.scope || '以当前正式客户端的迷宫诡域物品配置为依据。不同品质、等级及任务变体保留独立条目。')}</p>${(Array.isArray(notes)?notes:[notes]).map(n=>`<p>${escape(n)}</p>`).join('')}<h3>动态展示</h3><p>标有「动态」的物资使用客户端原始序列帧，点击物资后按需加载。未核实的播放速度会在详情中注明。开启系统「减少动态效果」时，动画由你手动播放。</p><h3>收藏与价值</h3><p>收藏仅保存在当前浏览器。物资数值是客户端的配置价值，实际出售或换取数量以游戏为准。</p><p><a href="research/item-public-sources.md?v=20261021-v33-launch-1" target="_blank" rel="noreferrer">查看公开资料核验 ↗</a> · <a href="research/item-catalog.json?v=20261202-pages-live34-1" target="_blank" rel="noreferrer">查看物资配置记录 ↗</a></p>`;
}
function renderAuctionNotice(notice) {
  const previous = $('auction-notice');
  if (!notice) {
    previous?.remove();
    return;
  }
  const panel = previous || document.createElement('details');
  panel.id = 'auction-notice';
  panel.className = 'season-preview';
  const summary = document.createElement('summary');
  summary.textContent = localized(notice.title, notice.titleEn);
  const description = document.createElement('p');
  description.textContent = localized(notice.text, notice.textEn) + ' ';
  const source = document.createElement('a');
  source.href = localized(notice.url, notice.urlEn);
  source.textContent = localized('官方公告 ↗', 'Official notice ↗');
  source.target = '_blank';
  source.rel = 'noreferrer';
  description.append(source);
  panel.replaceChildren(summary, description);
  if (!previous) $('coverage').after(panel);
}

function renderCatalogHeading() {
  const count = state.items.length, meta = state.metadata;
  const label = (id, zh, en) => {
    const el = $(id);
    el.dataset.i18nEn = en;
    el.textContent = localized(zh, en);
  };
  const auction = auctionMode();
  renderAuctionNotice(auction ? meta.notice : null);
  const search = $('item-search');
  search.placeholder = auction ? localized('搜索藏品、编号或宽×高（如 2×1）','Search collectibles, IDs, or width × height (e.g. 2×1)') : localized('搜索物资名称、说明或编号', 'Search item names, descriptions, or IDs');
  search.setAttribute('aria-label', auction ? localized('搜索拍卖藏品','Search auction collectibles') : localized('搜索物资','Search items'));
  $('total-count').textContent = String(count);
  if (auction) {
    label('version', '拍卖大亨', 'Auction Tycoon');
    label('coverage', `拍卖藏品 ${count} 件`, `${count} auction collectibles`);
  } else if (betaMode()) {
    label('version', `${meta.version} · ${meta.branch === 'creator' ? '创作者预览' : '测试服'}`, `${meta.version} · ${meta.branch === 'creator' ? 'Creator Preview' : 'Beta'}`);
    label('coverage', `预览物资 ${count} 件 · 可能调整`, `${count} preview items · Subject to change`);
  } else {
    const animated = state.items.filter(animation).length;
    label('version', `${meta.version} · ${meta.season}`, `${meta.version} · ${meta.seasonEn}`);
    label('coverage', `${count} 件物资 · ${animated} 件动画`, `${count} items · ${animated} animations`);
  }
}

function setCollection(version, auctionFilters) {
  const next = collections[version];
  if (!next || state.version === version) return;
  if (state.version) rememberedFilters.set(state.version, Object.fromEntries(Object.keys(filterDefaults).map(key => [key, state[key]])));
  state.version = version;
  state.items = next.items;
  state.metadata = next.metadata;
  document.body.dataset.galleryVersion = version;
  document.body.toggleAttribute('data-gallery-preview', betaMode());
  for (const button of $('gallery-versions').querySelectorAll('[data-version]')) {
    button.setAttribute('aria-pressed', String(button.dataset.version === version));
  }
  const beta = betaMode(), auction = auctionMode();
  const selector = $('gallery-versions');
  selector.hidden = auction || !collections.beta35;
  renderCatalogHeading();
  $('rarity-filter').innerHTML = '<option value="all">全部品质</option>' +
    [...new Set(next.items.map(i => i.rarity).filter(r => Number.isFinite(r)))].sort((a,b) => b-a).map(r => `<option value="${r}">${escape(quality(next.items.find(i => i.rarity === r)).name)} 级</option>`).join('');
  for (const option of $('sort-order').options) {
    if (option.value.startsWith('price-')) option.hidden = option.disabled = beta;
  }
  Object.assign(state, filterDefaults, rememberedFilters.get(version));
  if (beta && state.sort.startsWith('price-')) state.sort = 'quality';
  if (auction) Object.assign(state, auctionFilters);
  if (!state.items.some(item => item.category === state.category)) state.category = 'all';
  $('item-search').value = state.search;
  $('sort-order').value = state.sort;
  $('rarity-filter').value = state.rarity;
  $('motion-filter').value = state.motion;
  renderAuctionCellOptions();
  renderCategories();
  updateFilters();
  if (!beta && !auction) renderFeatured();
  renderAbout();
}

async function loadBagel() {
    const [catalogResponse,mediaResponse]=await Promise.all([fetch('item-catalog.json?v=20261209-archive-refresh-1'),fetch('assets/items/manifest.json?v=20261202-native-R20975646')]);
    if(!catalogResponse.ok)throw new Error('物资清单读取失败');
    if(!mediaResponse.ok)throw new Error('物资媒体索引读取失败');
    const catalog=await catalogResponse.json(),mediaData=await mediaResponse.json();
    collections.release = {items: catalog.items.map(normalize), metadata: catalog.metadata || catalog.meta || {}};
    for (const button of $('gallery-versions').querySelectorAll('[data-version]')) {
      const version = button.dataset.version;
      if (version === 'release') continue;
      const source = catalog[version];
      button.hidden = !source?.items?.length;
      if (button.hidden) continue;
      collections[version] = {
        items: source.items.map(normalize), metadata: source.metadata,
        icons: source.icons || {},
        comparisons: source.comparisons || [], removedIds: source.removedIds || []
      };
    }
    state.media=mediaData.items || mediaData;
    if(Array.isArray(state.media))state.media=Object.fromEntries(state.media.map(i=>[String(i.id),i]));
}

async function loadAuction() {
  const response = await fetch('auction-catalog.json?v=5ab4924dd4ab8a27');
  if (!response.ok) throw new Error(localized('拍卖藏品清单读取失败', 'Could not load the auction catalog'));
  const catalog = await response.json();
  collections.auction = {metadata: catalog.metadata || {}, items: catalog.items.map(item=>({...item, id:String(item.id), originalCategory:item.category, price:item.price ?? null, cells:auctionCellCount(item.size)}))};
}

const pendingLoads = new Map(), lastCatalogURL = new Map();
let navigation = 0;
const sourceFromURL = url => url.searchParams.get('collection') === 'auction' ? 'auction' : 'bagel';
function setSourceLinks(url) {
  for (const link of $('collection-links').querySelectorAll('[data-collection]')) {
    const active = link.dataset.collection === sourceFromURL(url);
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    const saved = lastCatalogURL.get(link.dataset.collection);
    const target = saved ? new URL(saved) : new URL(link.getAttribute('href'), location.href);
    if (url.searchParams.has('lang')) target.searchParams.set('lang', url.searchParams.get('lang'));
    target.hash = '';
    link.href = target.href;
  }
}
$('collection-links').addEventListener('click',event => {
  const link = event.target.closest('[data-collection]');
  if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const current = new URL(location.href);
  if (sourceFromURL(current) === link.dataset.collection) return;
  lastCatalogURL.set(sourceFromURL(current), current.href);
  history.pushState(null, '', link.href);
  syncItemFromURL();
});

$('gallery-versions').addEventListener('click', event => {
  const button = event.target.closest('[data-version]');
  if (!button || state.version === button.dataset.version) return;
  const url = new URL(location.href);
  if (button.dataset.version === 'release') url.searchParams.delete('version');
  else url.searchParams.set('version', button.dataset.version);
  url.hash = '';
  history.pushState(null, '', url);
  syncItemFromURL();
});
$('category-tabs').addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (!button || button.dataset.category === state.category) return;
  $('category-tabs').querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-pressed', 'true');
  state.category = button.dataset.category;
  syncAuctionFiltersURL();
  state.shown = 72;
  updateFilters();
});
$('item-grid').addEventListener('click',event=>{const b=event.target.closest('[data-id]');if(b)showItem(b.dataset.id);});
$('featured').addEventListener('click',()=>showItem($('featured').dataset.id));
function warmItem(id) {
  const item=state.items.find(item=>item.id===String(id));
  if(item)prefetchAnimation(animation(item));
}
function intentTarget(event) { return event.target.closest('[data-id]'); }
for(const id of ['item-grid','featured']) {
  const container=$(id);
  container.addEventListener('pointerover',event=>{
    const target=intentTarget(event);if(!target||target.contains(event.relatedTarget)||event.pointerType==='touch')return;
    clearTimeout(intentTimer);intentTimer=setTimeout(()=>warmItem(target.dataset.id),180);
  });
  container.addEventListener('pointerout',event=>{const target=intentTarget(event);if(target&&!target.contains(event.relatedTarget))clearTimeout(intentTimer);});
  container.addEventListener('focusin',event=>{const target=intentTarget(event);if(target)warmItem(target.dataset.id);});
  container.addEventListener('pointerdown',event=>{const target=intentTarget(event);if(target){clearTimeout(intentTimer);warmItem(target.dataset.id);}}, {passive:true});
}
for(const [id,delta] of [['previous-item',-1],['next-item',1]]) {
  const warmNext=()=>{const list=selectedList(),index=list.findIndex(item=>item.id===state.selected?.id);if(index>=0&&list.length>1)warmItem(list[(index+delta+list.length)%list.length].id);};
  $(id).addEventListener('pointerenter',()=>{clearTimeout(intentTimer);intentTimer=setTimeout(warmNext,180);});
  $(id).addEventListener('pointerleave',()=>clearTimeout(intentTimer));
  $(id).addEventListener('focus',warmNext);
}
$('item-search').addEventListener('blur',()=>{editingSearch=false;});
$('item-search').addEventListener('input',()=>{
  const next = $('item-search').value.trim();
  if (auctionMode() && next !== state.search) {
    state.search = next;
    syncAuctionFiltersURL(editingSearch);
    editingSearch = true;
  } else state.search = next;
  state.shown=72;updateFilters();
});
$('auction-cells-filter').addEventListener('change',event=>{
  state.cells = event.target.value;
  state.shown = 72;
  syncAuctionFiltersURL();
  updateFilters();
});
for(const [id,key] of [['rarity-filter','rarity'],['motion-filter','motion'],['sort-order','sort']])$(id).addEventListener('change',()=>{state[key]=$(id).value;syncAuctionFiltersURL();state.shown=72;updateFilters();});
$('favorites-only').addEventListener('click',()=>{state.favoritesOnly=!state.favoritesOnly;syncAuctionFiltersURL();state.shown=72;updateFilters();});
for(const id of ['clear-filters','reset-empty']) $(id).addEventListener('click',()=>{resetFilters();syncAuctionFiltersURL();});
$('load-more').addEventListener('click',()=>{state.shown+=72;renderGrid();});
$('favorite-item').addEventListener('click',()=>{if(!state.selected)return;const id=favoriteKey(state.selected.id);if(favorites.has(id))favorites.delete(id);else favorites.add(id);const saved=saveFavorites();renderFavorite();updateFilters();updatePreviousNext();$('item-action-status').textContent=saved?(favorites.has(id)?'已加入本机收藏。':'已取消收藏。'):'浏览器无法保存，收藏仅在本次页面有效。';});
$('copy-item-link').addEventListener('click',async()=>{const url=new URL(location.href);url.hash=`item=${encodeURIComponent(state.selected.id)}`;try{await navigator.clipboard.writeText(url.href);$('item-action-status').textContent='已复制这件物资的链接。';}catch{$('item-action-status').textContent=`可以复制地址栏链接：${url.href}`;}});
$('item-tv-link').addEventListener('click',()=>{const url=new URL('tv-wall.html?v=20261202-pages-live34-1',location.href),lang=new URLSearchParams(location.search).get('lang');if(lang)url.searchParams.set('lang',lang);url.hash=`item=${encodeURIComponent(state.selected.id)}`;location.href=url.pathname+url.search+url.hash;});
$('previous-item').addEventListener('click',()=>stepItem(-1));$('next-item').addEventListener('click',()=>stepItem(1));
$('close-item').addEventListener('click',()=>$('item-dialog').close());
$('item-dialog').addEventListener('close', () => {
  if ($('item-dialog').open) return;
  const closedId = state.selected?.id;
  disposeMedia();
  state.selected = null;
  const url = new URL(location.href);
  if (new URLSearchParams(url.hash.slice(1)).get('item') !== closedId) return;
  if (history.state?.galleryFromList) history.back();
  else {
    // A shared item link has no gallery list entry to go back to.
    url.hash = '';
    history.replaceState(history.state, '', url);
  }
});
$('media-static').addEventListener('click',()=>setMedia('static'));$('media-dynamic').addEventListener('click',()=>setMedia('dynamic'));
$('media-play').addEventListener('click',()=>{if(player?.playing)player.pause();else player?.play();playbackControls();});
$('media-enlarge').addEventListener('click',()=>{const enlarged=$('exhibit-stage').classList.toggle('enlarged');$('media-enlarge').setAttribute('aria-pressed',String(enlarged));$('media-enlarge').textContent=enlarged?'适合窗口':'放大查看';});
$('about-open').addEventListener('click',()=>$('about-dialog').showModal());$('about-close').addEventListener('click',()=>$('about-dialog').close());
for(const id of ['item-dialog','about-dialog'])$(id).addEventListener('click',event=>{if(event.target!==$(id))return;const r=$(id).getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$(id).close();});
reducedMotion.addEventListener('change',()=>{if(reducedMotion.matches){player?.pause();playbackControls();}});
window.addEventListener('pagehide',disposeMedia);
window.addEventListener('dukelanguagechange',()=>{if(state.ready){renderCategories();updateFilters();updatePreviousNext();
    renderAuctionCellOptions();
    renderCatalogHeading();
    if (auctionMode() || betaMode()) renderAbout();
    if(state.selected && $('item-dialog').open) showItem(state.selected.id,{updateURL:false});}});
window.addEventListener('pageshow',event=>{if(event.persisted&&!betaMode()&&$('item-dialog').open&&state.selected)setMedia(currentMedia);});
async function syncItemFromURL() {
  const ticket = ++navigation;
  const url = new URL(location.href);
  const source = sourceFromURL(url), auction = source === 'auction';
  setSourceLinks(url);
  $('load-error').hidden = true;
  if (!collections[auction ? 'auction' : 'release']) {
    state.ready = false;
    document.body.dataset.catalogLoading = '';
    $('coverage').removeAttribute('data-i18n-en');
    $('coverage').textContent = localized('正在读取图鉴…','Loading catalog…');
    if (!pendingLoads.has(source)) pendingLoads.set(source, (auction ? loadAuction() : loadBagel()).finally(()=>pendingLoads.delete(source)));
    try {
      await pendingLoads.get(source);
    } catch (error) {
      if (ticket !== navigation) return;
      $('load-error').hidden = false;
      $('load-error-message').textContent = error.message;
      $('coverage').textContent = localized('图鉴暂未载入','Catalog unavailable');
      return;
    }
    if (ticket !== navigation) return;
  }
  if (document.body.hasAttribute('data-catalog-loading') && state.version === (auction ? 'auction' : 'release')) state.version = null;
  delete document.body.dataset.catalogLoading;
  state.ready = true;
  const id = new URLSearchParams(url.hash.slice(1)).get('item');
  const requested = url.searchParams.get('version');
  if (requested === 'beta') {
    url.searchParams.delete('version');
    history.replaceState(history.state, '', url);
  }
  let version = auction ? 'auction' : requested === 'beta35' && collections.beta35 ? 'beta35' : 'release';
  if (id && !auction && version !== 'beta35' && !collections[version].items.some(item => item.id === id)) {
    const match = Object.keys(collections).find(key => key !== 'auction' && collections[key].items.some(item => item.id === id));
    if (match) {
      version = match;
      url.searchParams.set('version', version);
      history.replaceState(history.state, '', url);
    }
  }
  const versionChanged = version !== state.version;
  const auctionFilters = auction ? readAuctionFilters(url.searchParams, collections.auction.items) : null;
  setCollection(version, auctionFilters);
  if (auction) {
    if (!versionChanged && Object.entries(auctionFilters).some(([key,value]) => state[key] !== value)) {
      Object.assign(state, auctionFilters, {shown:72});
      $('auction-cells-filter').value = state.cells;
      $('rarity-filter').value = state.rarity;
      $('item-search').value = state.search;
      $('sort-order').value = state.sort;
      renderCategories(); updateFilters();
    }
    editingSearch = false;
    syncAuctionFiltersURL(true);
  }
  if (id && state.items.some(item => item.id === id)) {
    if (versionChanged || !$('item-dialog').open || state.selected?.id !== id) showItem(id, {updateURL:false});
  } else {
    if ($('item-dialog').open) $('item-dialog').close();
    if (!versionChanged) renderResultCount();
  }
}
window.addEventListener('popstate', syncItemFromURL);
window.addEventListener('hashchange', syncItemFromURL);
$('retry-load').addEventListener('click',syncItemFromURL);
window.itemGallery={state,showItem,getPlayback:()=>player?{playing:player.playing,frame:player.frame,count:player.count,fps:player.fps}:null};
syncItemFromURL();

(() => {
  const dialog = document.getElementById('item-dialog');
  if (!dialog) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canAnimate = 'showPopover' in HTMLElement.prototype && 'animate' in Element.prototype;
  let opener = null;
  let opening = null;
  let closing = null;
  let flight = null;

  const itemId = () => /\d+$/.exec(document.getElementById('item-number').textContent.trim())?.[0];
  const cardArt = card => card?.querySelector('img');
  function visibleRect(node) {
    const r = node?.getBoundingClientRect();
    return r?.width && r.height && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth ? r : null;
  }

  function cardFor(id) {
    if (!id) return null;
    if (opener?.isConnected && opener.dataset.id === id) return opener;
    return document.querySelector(`#item-grid .item-card[data-id="${CSS.escape(id)}"]`) ||
      document.querySelector(`#featured[data-id="${CSS.escape(id)}"]`);
  }

  function exhibit() {
    const beta = document.getElementById('beta-detail-icon');
    if (beta) return {mask: beta, rect: visibleRect(beta)};
    const stage = document.getElementById('exhibit-stage');
    const media = Array.from(stage.children).find(el => el.matches('img, video, canvas') && !el.hidden);
    return {mask: stage, rect: visibleRect(media)};
  }

  function stop() {
    if (!flight) return;
    const {node, animation, card, mask} = flight;
    flight = null;
    animation.cancel();
    node.remove();
    card.classList.remove('gallery-moving-art');
    mask.classList.remove('gallery-moving-art');
  }

  function move(id, art, mask, from, to, entering) {
    stop();
    if (reduced.matches || !canAnimate || !from || !to || !art?.complete || !art.naturalWidth) return;
    const node = document.createElement('img');
    node.className = 'gallery-art-flight';
    node.setAttribute('popover', 'manual');
    node.setAttribute('aria-hidden', 'true');
    node.alt = '';
    node.src = art.currentSrc || art.src;
    Object.assign(node.style, {left: to.left+'px', top: to.top+'px', width: to.width+'px', height: to.height+'px'});
    document.body.append(node);
    node.showPopover();
    art.classList.add('gallery-moving-art');
    mask.classList.add('gallery-moving-art');
    const transform = `translate(${from.left-to.left}px, ${from.top-to.top}px) scale(${from.width/to.width}, ${from.height/to.height})`;
    const animation = node.animate([{transform}, {transform:'none'}],
      {duration: entering ? 250 : 205, easing:'cubic-bezier(.22,.76,.22,1)', fill:'both'});
    flight = {id, node, animation, card: art, mask};
    animation.onfinish = () => { if (flight?.node === node) stop(); };
  }

  document.addEventListener('click', event => {
    const card = event.target.closest?.('#item-grid .item-card, #featured');
    if (!card || dialog.open) return;
    const art = cardArt(card);
    const from = flight?.id === card.dataset.id ? visibleRect(flight.node) : visibleRect(art);
    stop();
    opener = card;
    opening = {id: card.dataset.id, art, from};
  }, true);

  dialog.addEventListener('beforetoggle', event => {
    if (event.newState !== 'closed') return;
    const id = itemId();
    const {rect, mask} = exhibit();
    const from = flight?.id === id ? visibleRect(flight.node) : rect;
    stop();
    closing = {id, from, mask};
  });
  new MutationObserver(() => {
    if (dialog.open) {
      closing = null;
      if (!opening) return;
      const {id, art, from} = opening;
      opening = null;
      if (id !== itemId()) return;
      const {mask, rect} = exhibit();
      move(id, art, mask, from, rect, true);
    } else {
      const back = closing;
      closing = opening = null;
      const destination = opener && back ? cardFor(back.id) : null;
      if (destination) {
        const art = cardArt(destination);
        move(back.id, art, back.mask, back.from, visibleRect(art), false);
      } else stop();
      // The grid can be re-rendered by favourites or the user can step to another item.
      const active = document.activeElement;
      if (opener && (active === opener || active === document.body || dialog.contains(active))) {
        const replacement = visibleRect(destination) ? destination : cardFor(opener.dataset.id) || document.getElementById('favorites-only');
        if (replacement !== active) replacement?.focus({preventScroll:true});
      }
      opener = null;
    }
  }).observe(dialog, {attributes:true, attributeFilter:['open']});

  // Navigating to another item replaces its media in the already-open dialog.
  new MutationObserver(() => { if (dialog.open && flight && flight.id !== itemId()) stop(); })
    .observe(document.getElementById('item-number'), {childList:true, characterData:true, subtree:true});
  reduced.addEventListener('change', stop);
  window.addEventListener('resize', stop);
  document.addEventListener('wheel', stop, {passive:true});
  document.addEventListener('touchmove', stop, {passive:true});
  window.addEventListener('pagehide', stop);
})();
