import { albumURL, authorPost, authorUpdate, bossMapURL, sourcePath, sources, floors, types, points, rooms } from "./darkwater-author-data.js?v=20270101-data-1";

const mounted = new WeakMap();
const source = name => new URL(sourcePath + name, import.meta.url).href;
const pointHash = () => points.find(p => location.hash === "#kelzero-" + p.id);

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function link(text, href) {
  const el = element("a", text);
  el.href = href;
  el.target = "_blank";
  el.rel = "noopener noreferrer";
  return el;
}
function button(text, action) {
  const el = element("button", text);
  el.type = "button";
  el.addEventListener("click", action);
  return el;
}
function option(value, text) {
  return new Option(text, value);
}
function labeled(label, input) {
  const el = element("label", label);
  el.append(input);
  return el;
}
function section(title) {
  const el = element("details", "", "kz-section");
  el.append(element("summary", title));
  return el;
}

export function mountAuthorGuide(host, lang) {
  if (!host) return;
  const en = /^en\b/i.test(lang || "");
  const previous = mounted.get(host);
  if (previous?.en === en && previous.panel.parentElement === host) return;
  const saved = previous?.save();
  previous?.destroy();
  const t = (zh, english) => en ? english : zh;
  const name = row => row[Number(en)];
  const floorName = value => name(floors[value - 1]);
  function tacticalLink(layer, point) {
    const query = new URLSearchParams({floor:String(Number(layer.slice(5,7))),layer,point,lang:en?"en":"zh-CN"});
    return "./darkwater-tactical.html?" + query;
  }
  const panel = element("details", "", "kz-guide");
  panel.append(element("summary", t("KELZERO · 黑水首领与门卡房", "KELZERO · Bosses and access cards")));
  const intro = element("p", t("作者在高危、零投资下记录了敌人和容器的位置。进入有投资的调查后，实际能拿到的碎片要看本局。", "KELZERO mapped enemies and containers on High-Risk with zero investment. Check an invested run for actual shard drops."));
  const openButton = button(t("打开首领对照图 · 19 处", "Open boss map · 19 locations"), () => openMap());
  openButton.className = "kz-primary";
  panel.append(intro, openButton, element("p", t("能源层 6、实验层 12、阿塔庄园 1。DUKE 的 21 处实战巡查区域另行编号，一个区域可能包含多个遭遇。", "Energy Module 6, Laboratory 12, Alta Manor 1. DUKE's 21 scouting areas use separate numbering. An area can cover more than one encounter.")));

  const legend = section(t("脸形、箭头与游戏内宝石", "Faces, arrows and the in-game gem"));
  for (const [kind, row] of Object.entries(types)) {
    const item = element("div", "", "kz-legend-item"), icon = element("img");
    icon.src = new URL("./assets/map-sources/kelzero-20261209/legend-" + kind + ".png",import.meta.url).href;
    icon.alt = "";
    icon.loading = "lazy";
    const copy = element("div");
    copy.append(element("strong", name(row)), element("p", row[en ? 3 : 2]));
    item.append(icon, copy); legend.append(item);
  }
  const gem = element("div", "", "kz-legend-item"), gemImage = element("img"), gemText = element("div");
  gemImage.src = new URL("./assets/map-symbols/PointIconGem.png", import.meta.url).href;
  gemImage.alt = ""; gemImage.loading = "lazy";
  gemText.append(element("strong", t("游戏宝石 · 本局拉力调查", "In-game gem · current Rally run")),
    element("p", t("拉力模式中，敌人的残响容器确实含有赭石碎片时，游戏才标出它的位置。其他容器里的碎片只出现在电子保险箱。", "In Rally mode the game marks an enemy's Reverb Vessel when it contains a shard. Among other containers, only Electronic Strongboxes can hold shards.")));
  gem.append(gemImage, gemText); legend.append(gem);
  legend.append(element("p", t("作者另提到单质目标也有机会掉碎片。多佩冈亚图上的简、波可娜红标只给出遭遇位置，单个红标的碎片掉落仍待核实。", "The author also identifies Mimic Substance targets as possible shard sources. The red Jane and Pulchra icons on the Doppelganger map locate encounters. Their individual shard drops remain unverified.")),
    link(t("查看作者的箭头图例 ↗", "View the author's arrow legend ↗"), new URL("./assets/map-sources/kelzero-20261223/hRBPnxD.png", import.meta.url).href));
  panel.append(legend);

  const cards = section(t("门卡房 · 7 间与专用电梯", "Access cards · 7 rooms and the private elevator"));
  cards.append(element("p", t("高危门卡房的容器构成按作者图记录，卡名和价值已与正式服资料核对。容器内的战利品按本局生成。", "The room contents below follow the author's High-Risk card map. Card names and values match the retail data. The loot inside each container varies by run.")));
  const roomPicker = element("select");
  rooms.forEach((row, i) => roomPicker.add(option(i, name(row))));
  const details = element("div", "", "kz-room-detail");
  details.setAttribute("aria-live","polite");
  const labels = [t("电子保险箱","Electronic Strongbox"), t("机械保险箱","Mechanical Strongbox"), t("存盘机柜","Server Rack"), t("数据机箱","Data Chassis"), t("工程电脑","Engineering Workstation")];
  function showRoom() {
    const row = rooms[roomPicker.selectedIndex];
    details.replaceChildren(element("strong", t("门卡价值 ", "Card value ") + row[2].toLocaleString("en-US") + t(" 齿轮硬币", " Gear Coins")));
    const list = element("ul");
    row[3].forEach((qty, i) => { if (qty) list.append(element("li", labels[i] + " × " + qty)); });
    const reader = element("a", t("在战术图定位刷卡处 →", "Locate the card reader on the tactical map →"));
    reader.href = tacticalLink(row[4], row[5]);
    details.append(list, reader);
  }
  roomPicker.addEventListener("change", showRoom); showRoom();
  cards.append(labeled(t("选择门卡房", "Choose a room"), roomPicker), details,
    element("p", t("顶层专用电梯卡价值 120,000，供通往庄园。进「魂龛」主机区还需对应的房卡。普通房间的随机箱数以作者图中的范围为参考。", "The 120,000 Gear Coin private elevator card grants access to the manor. The Soul Shrine mainframe room takes its own card. For ordinary rooms, the author gives ranges for random boxes.")));
  panel.append(cards);
  const medical = element("a", t("定位 II 号出生区旁的医疗站 →", "Locate the medical station near spawn II →"));
  medical.href = tacticalLink("layer01-1","173200021:207");
  const lower = element("p", t("能源层 · ", "Energy Module · "));
  lower.append(medical);
  openButton.after(lower);
  const refs = section(t("七张作者原图与日期", "Seven original maps and dates"));
  refs.append(element("p", t("12 月 23 日整合图补充下层医疗站。实验层 05、06 在 B1 四间实验室的独立小图内。出生区编号沿用作者原图。", "The Dec 23 map adds a lower-level medical station. Laboratory markers 05 and 06 are on the B1 inset with four rooms. Spawn numerals follow the reference map.")));
  const refList = element("ul");
  sources.forEach(([key, zh, english, version, date]) => {
    const li = element("li");
    li.append(link(t(zh,english) + " ↗", source(key + ".png")), element("small", (version ? "v" + version + " · " : "") + "2026-12-" + date));
    refList.append(li);
  });
  refs.append(refList, link(t("作者相册 ↗", "Creator's album ↗"), albumURL), document.createTextNode(" · "),
    link(t("12 月 11 日旧版说明 ↗", "Dec 11 notes ↗"), authorUpdate), document.createTextNode(" · "),
    link(t("作者实测说明 ↗", "Field notes ↗"), authorPost));
  panel.append(refs);
  host.append(panel);
  let modal, active = saved?.active || points[0], openFloor = saved?.floor || "", openType = saved?.type || "";
  let focusPoint, refreshModal;
  let destroying = false;

  function openMap(requested) {
    panel.open = true;
    if (requested) { active = requested; openFloor = ""; openType = ""; }
    if (!modal) createMap();
    if (!modal.open) modal.showModal();
    refreshModal();
    if (requested || saved?.modalOpen) focusPoint(active, true);
  }

  function createMap() {
    modal = element("dialog", "", "kz-dialog");
    modal.setAttribute("aria-label", t("黑水首领对照图", "Darkwater boss reference map"));
    const head = element("header");
    head.append(element("h2", t("黑水基地 · 首领对照图", "Darkwater · Boss reference map")),
      button(t("关闭", "Close"), () => modal.close()));
    const bar = element("div", "", "kz-controls"), floorSelect = element("select"), typeSelect = element("select"), pointSelect = element("select");
    floorSelect.add(option("", t("全部楼层", "All floors")));
    floors.forEach((row, i) => floorSelect.add(option(i + 1, name(row))));
    typeSelect.add(option("", t("全部标记", "All signs")));
    Object.entries(types).forEach(([key,row]) => typeSelect.add(option(key,name(row))));
    const fitBtn = button(t("全图", "Fit"), () => { scale(1); viewport.scrollTo(0,0); });
    const zoomOut = button("−", () => zoomAt(-1)), zoomIn = button("+", () => zoomAt(1));
    zoomOut.setAttribute("aria-label", t("缩小","Zoom out")); zoomIn.setAttribute("aria-label",t("放大","Zoom in"));
    bar.append(labeled(t("楼层", "Floor"),floorSelect), labeled(t("类别", "Type"),typeSelect), labeled(t("点位", "Location"),pointSelect), zoomOut, zoomIn, fitBtn);
    const viewport = element("div", "", "kz-viewport"), sheet = element("div", "", "kz-sheet"), map = element("img");
    viewport.tabIndex = 0; viewport.setAttribute("aria-label", t("可滚动的作者地图", "Scrollable author map"));
    map.alt = t("KELZERO 黑水保险箱与赭石首领原图", "KELZERO's Darkwater strongbox and hematite boss map");
    map.src = bossMapURL; sheet.append(map); viewport.append(sheet);
    const status = element("p", "", "kz-point-status"); status.setAttribute("aria-live", "polite");
    const note = element("small", t("编号按本对照图排列。点击标记或从点位列表选择；放大后可滚动地图。", "Numbers refer to this reference map. Select a marker or use the location list. Scroll to pan when zoomed in."));
    const markers = new Map(); let factor = 1, visible = points;
    const label = p => floorName(p.floor) + (p.inset?" B1":"") + " " + String(p.number).padStart(2,"0") + " · " + name(types[p.type]);
    function scale(next) {
      factor = Math.min(5,Math.max(1,next));
      sheet.style.width = (factor * 100) + "%";
      zoomIn.disabled = factor === 5; zoomOut.disabled = factor === 1;
    }
    function center(p) {
      viewport.scrollLeft = sheet.offsetWidth * p.x / 2658 - viewport.clientWidth / 2;
      viewport.scrollTop = sheet.offsetHeight * p.y / 1676 - viewport.clientHeight / 2;
    }
    function zoomAt(change) { scale(factor + change); center(active); }
    function describe() {
      pointSelect.value = active.id;
      markers.forEach((pin, id) => pin.setAttribute("aria-pressed", String(id === active.id)));
      status.replaceChildren(element("strong", label(active)), document.createTextNode(" " + types[active.type][en ? 3 : 2]));
      if (active.floor === 3) {
        const garden = element("a", t("定位 DUKE 庄园花园守卫 →", "Locate DUKE's manor garden guard →"));
        garden.href = tacticalLink("layer03-2","shard:173200148");
        status.append(document.createTextNode(" "),garden);
      }
    }
    focusPoint = (p, zoom) => {
      active = p;
      if (zoom) scale(Math.max(factor,viewport.clientWidth < 600 ? 4 : 2));
      describe(); center(p);
    };
    for (const p of points) {
      const pin = button("", () => focusPoint(p,true));
      pin.className = "kz-pin"; pin.dataset.point = p.id;
      pin.style.left = (100*p.x/2658) + "%"; pin.style.top = (100*p.y/1676) + "%";
      pin.title = label(p); pin.setAttribute("aria-label",label(p));
      markers.set(p.id,pin); sheet.append(pin);
    }
    refreshModal = () => {
      floorSelect.value = openFloor; typeSelect.value = openType;
      visible = points.filter(p => (!openFloor || String(p.floor) === openFloor) && (!openType || p.type === openType));
      pointSelect.replaceChildren(...visible.map(p => option(p.id,label(p))));
      markers.forEach((pin,id) => { pin.hidden = !visible.some(p => p.id === id); });
      if (visible.length) {
        if (!visible.includes(active)) active = visible[0];
        describe();
      } else {
        status.textContent = t("此楼层没有这种标记。","No markers of this type on this floor.");
      }
    };
    const filter = () => {openFloor=floorSelect.value; openType=typeSelect.value; refreshModal(); if (visible.length) focusPoint(active,true);};
    floorSelect.addEventListener("change",filter); typeSelect.addEventListener("change",filter);
    pointSelect.addEventListener("change", () => {const point = visible.find(p => p.id === pointSelect.value); if (point) focusPoint(point,true);});
    modal.addEventListener("click", e => { if (e.target === modal) {const rect=modal.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)modal.close();} });
    modal.addEventListener("close", () => {
      if (!destroying && (pointHash() || location.hash === "#kelzero-bosses")) history.replaceState(history.state, "", location.pathname + location.search);
    });
    modal.append(head,bar,viewport,status,note); document.body.append(modal); scale(1);
  }
  function followHash() {
    const p = pointHash();
    if (p) openMap(p);
    else if (location.hash === "#kelzero-bosses") openMap();
  }
  window.addEventListener("hashchange",followHash);
  mounted.set(host,{en,panel,save:() => ({active,floor:openFloor,type:openType,isOpen:panel.open,modalOpen:!!modal?.open}),
    destroy() {destroying=true;window.removeEventListener("hashchange",followHash); if(modal?.open)modal.close(); modal?.remove();panel.remove();}});
  if (saved?.isOpen) panel.open = true;
  if (pointHash() || location.hash === "#kelzero-bosses") followHash();
  else if (saved?.modalOpen) openMap();
}

const host3d = document.getElementById("dw-author-guide");
if (host3d) {
  const sync = () => mountAuthorGuide(host3d,document.documentElement.lang);
  sync();
  new MutationObserver(sync).observe(document.documentElement, {attributes:true, attributeFilter:["lang"]});
}
