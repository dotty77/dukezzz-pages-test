// These are display preferences, separate from shared map points and personal notes.
const key = 'duke.darkwater.marker-colors.v1';
const valid = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const names = {'电子保险箱':'electronic','机械保险箱':'mechanical','公文包':'briefcase','武备箱':'gear','古怪卜卜箱':'dw_spooky'};
const accents = {
  elevator:'#67e8fe', door_reader:'#ffe477', door_keyed:'#81e0ff', door_breakable:'#ff858e',
  door_other:'#b5b7ff', server_rack:'#c2a2ff', electronic:'#ffdd76', mechanical:'#ffac77',
  gear:'#90ed94', briefcase:'#ffc58b', boss_reward:'#ff91ae', data_chassis:'#83ddf9'
};
function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '{}');
    return new Map(Object.entries(raw).filter(([, value])=>valid(value)));
  } catch { return new Map(); }
}
let saved = read();
export function markerGroup(p) {
  if (p.type === 'door') return 'door_' + (p.doorSubtype || 'other');
  if (p.type === 'container') return p.containerSubtype || names[p.name] || 'container';
  return p.type;
}
function groupColor(p) {
  const type = markerGroup(p);
  return saved.get('type:'+type) || accents[type] || window.DUKEMapSymbols.color({type});
}
export function markerColor(p) {
  return saved.get('point:'+p.id) || groupColor(p);
}
export function pinBackground(color) {
  const [r,g,b] = color.slice(1).match(/../g).map(x=>parseInt(x,16));
  return (r*299+g*587+b*114)<134000 ? '#f5f6ff' : '#202431';
}
export function watchColors(refresh) {
  window.addEventListener('storage',e=>{
    if (e.key === key || e.key === null) {saved=read();refresh();}
  });
}

export function mountColorPicker(host, choose, refresh) {
  const panel = document.createElement('div');
  panel.className = 'poi-tint';
  panel.innerHTML = '<label><input type="color"><span></span></label><label><input type="checkbox"><span></span></label><button type="button"></button><small role="status" hidden></small>';
  host.prepend(panel);
  const [color, group] = panel.querySelectorAll('input');
  const [title, all] = panel.querySelectorAll('span');
  const reset = panel.querySelector('button'), error = panel.querySelector('small');
  let current;
  const scope = () => group.checked ? 'type:'+markerGroup(current) : 'point:'+current.id;
  function sync() {
    if (!current) return;
    color.value = group.checked ? groupColor(current) : markerColor(current);
    reset.disabled = !saved.has(scope());
  }
  function apply(value) {
    if (!current) return;
    const next=read();
    if (valid(value)) {
      next.set(scope(),value);
      if(group.checked)next.delete('point:'+current.id);
    } else next.delete(scope());
    try {
      localStorage.setItem(key, JSON.stringify(Object.fromEntries(next)));
      saved=next;error.hidden=true;refresh();
    } catch {
      error.textContent=choose('无法保存图标颜色','Could not save the marker color');
      error.hidden=false;
    }
    sync();
  }
  color.addEventListener('change',()=>apply(color.value));
  group.onchange=sync;
  reset.onclick=()=>apply(null);
  watchColors(()=>{sync();refresh();});
  return p=>{
    if(current?.id!==p.id){group.checked=false;error.hidden=true;}
    current=p;
    title.textContent=choose('图标颜色','Icon color');
    all.textContent=choose('同类','Same type');
    group.title=choose('同类点位一起改色，其他单独设置的颜色保留','Apply to this type. Other individually colored markers keep their colors.');
    reset.textContent=choose('还原','Reset');
    sync();
  };
}
