// Auction links use the displayed rank (S, A, etc.) and original category names.
// Numeric ranks and English category names are also accepted on inbound links.
export const auctionQueryKeys = ['category', 'cells', 'rarity', 'q', 'sort', 'favorites'];
const sorts = new Set(['quality', 'price-desc', 'price-asc', 'name']);
export function readAuctionFilters(params, items) {
  const category = params.get('category');
  const rarity = (params.get('rarity') || '').toUpperCase();
  const rank = items.find(item => rarity === item.rarityLabel || rarity === String(item.rarity));
  const cells = params.get('cells');
  return {
    category: items.find(i => i.category === category || i.categoryEn === category)?.category || 'all',
    cells: cells && items.some(i => Number.isInteger(i.cells) && String(i.cells) === cells) ? cells : 'all',
    rarity: rank ? String(rank.rarity) : 'all',
    search: (params.get('q') || '').trim(),
    sort: sorts.has(params.get('sort')) ? params.get('sort') : 'quality',
    favoritesOnly: ['1', 'true'].includes(params.get('favorites'))
  };
}
export function writeAuctionFilters(params, state) {
  const values = {
    category: state.category !== 'all' && state.category,
    cells: state.cells !== 'all' && state.cells,
    rarity: state.items.find(i => String(i.rarity) === state.rarity)?.rarityLabel,
    q: state.search,
    sort: state.sort !== 'quality' && state.sort,
    favorites: state.favoritesOnly && '1'
  };
  for (const key of auctionQueryKeys) {
    if (values[key]) params.set(key, values[key]); else params.delete(key);
  }
}
export function splitAuctionQuery(input) {
  // Match a whole width-by-height token, while preserving ordinary names and IDs.
  const query = input.normalize('NFKC');
  const match = /(?:^|\s)([1-9]\d*)\s*[x×*✕]\s*([1-9]\d*)(?=\s|$)/i.exec(query);
  if (!match) return {size:null, text:input};
  return {size:match[1] + '×' + match[2], text:query.replace(match[0], ' ').trim()};
}
