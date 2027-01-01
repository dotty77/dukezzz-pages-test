export const albumURL = "https://imgur.com/a/cTlwhvc";
export const authorPost = "https://www.reddit.com/r/EnigmaLabyrinthZZZ/comments/1ydtfby/darkwater_research_center_integrated_map/";
export const authorUpdate = "https://www.reddit.com/r/EnigmaLabyrinthZZZ/comments/1yhvgsu/darkwater_research_center_updated_20261211/";
export const sourcePath = "assets/map-sources/kelzero-20261223/";
const bossMapKey = "lHOaOhT";
export const bossMapURL = new URL(sourcePath + bossMapKey + ".png", import.meta.url).href;
export const sources = [
  ["20PhiZM", "整合图", "Integrated map", "2.1", "23"],
  [bossMapKey, "保险箱与赭石首领", "Strongboxes and hematite bosses", "2", "20"],
  ["Wx58172", "存盘机柜、数据机箱与工程电脑", "Server racks, data chassis and workstations", "2", "20"],
  ["Dv4rMWP", "公文包、武备箱、垃圾桶与多佩冈亚", "Briefcases, gear boxes, trashcans and doppelgangers", "2", "20"],
  ["ZtKf5H6", "门卡房", "Access card rooms", "2", "20"],
  ["StbdPpd", "简图", "Clean map", "2", "20"],
  ["AVCI28B", "纯底图", "Blank base map", null, "20"],
];

export const floors = [
  ["能源层", "Energy Module"],
  ["实验层", "Laboratory"],
  ["阿塔庄园", "Alta Manor"],
];

export const types = {
  boss: ["方脸 · 首领", "Square face · Boss", "该位置标有首领。击败后可检查残响容器，碎片取决于本局投资和掉落。", "The author marks a boss here. Check its Reverb Vessel after the fight. Shards depend on the run and investment."],
  down: ["方脸＋双下箭头 · 可降级", "Square face with down arrows · Downgradable", "此处的首领可能刷成精英。按作者图例，降级时不会留下首领残响容器。", "This boss can spawn as an elite. In the author's legend, the downgraded enemy does not leave a boss Reverb Vessel."],
  up: ["圆脸＋双上箭头 · 可升级", "Round face with up arrows · Upgradable", "此处的精英可能刷成首领。升级时可留下首领残响容器，容器里是否有碎片看本局。", "This elite can spawn as a boss. The upgraded boss can leave a Reverb Vessel. Check the vessel for this run's shard drop."],
};

// Centers of enemy icons on the 2658 × 1676 Strongboxes image, IDs retained across the B1 inset revision.
// These pixels belong to KELZERO's page layout; they are not coordinates in DUKE's 3D scene.
const rawPoints = [
  [[517,444,"down"], [522,598,"down"], [612,719,"up"], [704,726,"up"], [142,1038,"up"], [542,1043,"boss"]],
  [[1139,164,"boss"], [1161,403,"boss"], [1178,639,"boss"], [1393,688,"boss"], [1942,463,"up"], [2058,463,"down"],
   [1110,736,"down"], [1188,736,"down"], [1592,795,"down"], [1134,974,"up"], [1604,1072,"down"], [1332,1131,"boss"]],
  [[2291,644,"down"]],
];
export const points = rawPoints.flatMap((floorPoints, index) => floorPoints.map(([x,y,type], i) => ({
  id: `f${index + 1}-${String(i + 1).padStart(2, "0")}`, floor: index + 1, number: i + 1, x, y, type,
  inset: index===1 && (i===4 || i===5) ? "B1" : "",
})));

// The five quantities follow the column order of the card table. Source: ZtKf5H6 v2.
// Rooms use retail card item names. The private elevator unlocks access and has no loot row.
export const rooms = [
  ["底层设备配件室","Lower-Level Equipment Parts Room", 40000, [1,0,0,2,1], "layer01-1", "173200093:203"],
  ["底层仓库保管室","Lower-Level Storage Room", 40000, [1,0,0,1,1], "layer01-1", "173200100:202"],
  ["中层7号样本收押区","Mid-Level Sample Containment Area 7", 40000, [0,1,1,2,2], "layer02-2", "173200297:202"],
  ["中层研究区净化室","Mid-Level Research Area Purification Room", 40000, [0,1,1,1,2], "layer02-2", "173200291:201"],
  ["中层研究区保藏室","Mid-Level Research Area Storage Room", 40000, [0,0,1,2,3], "layer02-2", "173200295:202"],
  ["中层供电中心设备间","Mid-Level Power Center Equipment Room", 120000, [2,1,2,1,3], "layer02-2", "173200299:202"],
  ["顶层「魂龛」主机区",'Top Floor "Soul Shrine" Mainframe Area', 120000, [1,0,3,4,3], "layer03-2", "173200300:202"],
];
