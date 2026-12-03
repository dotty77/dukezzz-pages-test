(() => {
  'use strict';

  let loading;
  let roomShapes = [];
  let zones = new Map();
  let zoneData;
  const empty = Object.freeze([]);

  function indexPrism(shape) {
    const ring = shape.ring;
    let twiceArea = 0;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x,z] = ring[i];
      twiceArea += ring[j][0] * z - x * ring[j][1];
      minX = Math.min(minX,x); maxX = Math.max(maxX,x);
      minZ = Math.min(minZ,z); maxZ = Math.max(maxZ,z);
    }
    return {...shape, minX, maxX, minZ, maxZ, area: Math.abs(twiceArea / 2)};
  }

  function contains(shape, x, y, z) {
    if (y < shape.base || y > shape.top || x < shape.minX || x > shape.maxX ||
        z < shape.minZ || z > shape.maxZ) return false;
    let inside = false;
    const ring = shape.ring;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax,az] = ring[j], [bx,bz] = ring[i];
      const dx = bx - ax, dz = bz - az;
      // Count the shared edge as inside; the normal overlap rules choose a room.
      if (Math.abs(dx * (z - az) - dz * (x - ax)) < 1e-8 &&
          x >= Math.min(ax,bx) && x <= Math.max(ax,bx) &&
          z >= Math.min(az,bz) && z <= Math.max(az,bz)) return true;
      if ((az > z) !== (bz > z) && x < ax + dx * (z - az) / dz) inside = !inside;
    }
    return inside;
  }

  async function readRegions() {
    const response = await fetch('research/darkwater-regions-3.4.json');
    if (!response.ok) throw new Error('Darkwater regions: ' + response.status);
    const data = await response.json();
    const indexedShapes = data.rooms.flatMap(room => {
      const label = {id:room.id, zh:room.zh, en:room.en};
      const holes = (room.holes || []).map(indexPrism);
      return room.shapes.map(shape => ({shape:indexPrism(shape), label, holes, priority:room.priority, group:room.group}));
    });
    // Preserve the native priority. In a vertical overlap, prefer the floor
    // nearest below the player, then the more specific footprint at that height.
    indexedShapes.sort((a,b) => b.priority - a.priority || b.shape.base - a.shape.base || a.shape.area - b.shape.area);
    const indexedZones = new Map();
    for (const kind of ['alert','burn']) {
      const byLayer = new Map();
      for (const zone of data[kind]) {
        const rings = new Map();
        for (const shape of zone.shapes) {
          for (const layer of shape.layers) {
            if (!rings.has(layer)) rings.set(layer,[]);
            rings.get(layer).push(shape.ring);
          }
        }
        for (const [layer,polygons] of rings) {
          if (!byLayer.has(layer)) byLayer.set(layer,[]);
          byLayer.get(layer).push({id:zone.id, polygons, holes:empty});
        }
      }
      indexedZones.set(kind,byLayer);
    }
    roomShapes = indexedShapes;
    zones = indexedZones;
    zoneData = {alert:data.alert,burn:data.burn};
  }

  function load() {
    if (!loading) loading = readRegions().catch(error => { loading = undefined; throw error; });
    return loading;
  }

  function zonesForLayer(kind, layerId) {
    return zones.get(kind)?.get(layerId) || empty;
  }

  function roomAt(x, y, z, layerId) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    const floorGroup = Number(layerId?.slice(5,7));
    let fallback;
    for (const entry of roomShapes) {
      if (!contains(entry.shape,x,y,z) || entry.holes.some(hole => contains(hole,x,y,z))) continue;
      if (!floorGroup || entry.group === floorGroup) return entry.label;
      fallback ??= entry.label;
    }
    return fallback ?? null;
  }

  function zoneShapes(kind, floor) {
    return zoneData?.[kind]?.filter(zone => zone.group === floor) || empty;
  }

  window.darkwaterRegions = {load, zonesForLayer, zoneShapes, roomAt};
})();
