// Shared by the exploration atlas and the Darkwater tactical map.
(() => {
  'use strict';
  const maps = ['janus', 'suburbs', 'darkwater'];
  const types = new Set(['spawn','exit','electronic','mechanical','gear','medical','briefcase','trash','enemy','keyroom','portal','custom']);
  const validKey = key => key.length < 160 && !['__proto__','constructor','prototype'].includes(key);
  const validCount = value => Number.isSafeInteger(value) && value >= 0;
  const validRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  function validate(data, {normalize, validLayer, tr}) {
    const p = data?.personal;
    if (!validRecord(p) || !Array.isArray(p.custom))
      throw Error(tr('请选择本站导出的个人记录 JSON','Choose a personal records JSON exported from this site.'));
    if (p.custom.length > 10000)
      throw Error(tr('单个文件最多恢复 10000 个个人标记','A backup can contain up to 10,000 markers.'));

    const ids = new Set();
    const custom = p.custom.map(point => {
      if (!point || !maps.includes(point.map) || typeof point.id !== 'string' || !/^U-[\w-]{1,100}$/.test(point.id) || ids.has(point.id) || typeof point.label !== 'string' || point.label.length > 80)
        throw Error(tr('文件包含无效或重复的个人标记','The backup contains an invalid or duplicate marker.'));
      ids.add(point.id);
      const world = point.coordinateSpace === 'source-world';
      if (point.map === 'darkwater' && (world || !validLayer(point.layer)))
        throw Error(tr('黑水基地标记分层无效','A Darkwater marker has an invalid floor.'));
      if (point.coordinateSpace && !world && point.coordinateSpace !== 'source-image-normalized')
        throw Error(tr('文件中的坐标格式暂不支持','The marker coordinate format is unsupported.'));

      const clean = {
        id:point.id, map:point.map, label:point.label, type:types.has(point.type) ? point.type : 'custom',
        personal:true, status:'unknown', color:/^#[\da-f]{6}$/i.test(point.color || '') ? point.color : '#ffb65e',
        note:String(point.note || '').slice(0,2000), floorEvidence:'user',
        floors:Array.isArray(point.floors) ? point.floors.filter(f=>Number.isInteger(f) && Math.abs(f)<100) : []
      };
      if (world) {
        const pos=point.worldPosition;
        if (!pos || !['x','y','z'].every(k=>Number.isFinite(pos[k]) && Math.abs(pos[k])<=100000))
          throw Error(tr('游戏坐标无效','A marker has invalid world coordinates.'));
        return {...clean, coordinateSpace:'source-world', worldPosition:{x:pos.x, y:pos.y, z:pos.z}};
      }
      if (![point.x,point.y].every(n=>Number.isFinite(n) && n>=0 && n<=1))
        throw Error(tr('资料图位置无效','A marker has invalid image coordinates.'));
      if (point.map === 'darkwater') clean.layer=point.layer;
      return {...clean, coordinateSpace:'source-image-normalized', x:point.x, y:point.y};
    });

    const notes={}, observations={}, routes={};
    for (const [key,value] of Object.entries(p.notes || {}))
      if (validKey(key) && typeof value === 'string') notes[key]=value.slice(0,2000);
    for (const [key,value] of Object.entries(p.observations || {})) {
      if (!validKey(key) || !value || !validCount(value.present) || !validCount(value.absent)) continue;
      observations[key]={present:value.present, absent:value.absent,
        history:Array.isArray(value.history) ? value.history.filter(h=>h==='present'||h==='absent').slice(-10000) : []};
    }
    for (const map of maps) routes[map] = Array.isArray(p.routes?.[map])
      ? p.routes[map].filter(id=>typeof id==='string' && validKey(id)).slice(0,10000) : [];

    if (Object.hasOwn(p,'sketches') && typeof normalize !== 'function')
      throw Error(tr('手绘工具尚未加载完成，请稍后恢复','The drawing tool is still loading. Retry the restore shortly.'));
    let sketches;
    try { sketches=normalize ? normalize(p.sketches,{strict:true}) : []; }
    catch { throw Error(tr('手绘路线格式无效或超过保存上限，请检查备份','Drawing data is invalid or exceeds the storage limit. Check the backup.')); }
    return {custom,notes,observations,routes,sketches};
  }

  function merge(previous,records,{normalize,tr}) {
    const ids = new Set(previous.custom.map(p=>p.id));
    const markers = records.custom.filter(p=>!ids.has(p.id));
    if (typeof normalize !== 'function' && (previous.sketches?.length || records.sketches.length))
      throw Error(tr('手绘工具尚未加载完成，请稍后恢复','The drawing tool is still loading. Retry the restore shortly.'));
    let sketches, addedSketches;
    try {
      const existing = normalize ? normalize(previous.sketches,{strict:true}) : [];
      const sketchIds = new Set(existing.map(s=>s.id));
      addedSketches=records.sketches.filter(s=>!sketchIds.has(s.id));
      sketches=normalize ? normalize([...existing,...addedSketches],{strict:true}) : [];
    } catch { throw Error(tr('合并后的手绘路线无效或超过保存上限','The merged drawings are invalid or exceed the storage limit.')); }
    const next=structuredClone(previous);
    next.custom.push(...markers);
    next.notes={...records.notes,...previous.notes};
    next.observations={...records.observations,...previous.observations};
    for (const map of maps) next.routes[map]=[...new Set([...(previous.routes[map]||[]),...records.routes[map]])];
    next.sketches=sketches;
    return {next, markerCount:markers.length, sketchCount:addedSketches.length};
  }
  window.DUKE_MAP_BACKUP = {validate, merge};
})();
