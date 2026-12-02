import * as THREE from 'three';

// Whole-map batches are ideal for the overview. In a corridor, a single batch
// may otherwise submit furniture from several disconnected buildings or floors.
const CELL_WIDTH = 16, CELL_HEIGHT = 12;

function cellKey(x, y, z) {
  return Math.floor(x / CELL_WIDTH) + ':' + Math.floor(y / CELL_HEIGHT) + ':' + Math.floor(z / CELL_WIDTH);
}

function instanceCells(mesh) {
  const center = mesh.geometry.boundingSphere.center;
  const matrix = new THREE.Matrix4(), point = new THREE.Vector3(), buckets = new Map();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    point.copy(center).applyMatrix4(matrix);
    const key = cellKey(point.x, point.y, point.z);
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, bucket = []);
    bucket.push(i);
  }
  if (buckets.size === 1) return null;
  const parts = [];
  for (const indices of buckets.values()) {
    const part = new THREE.InstancedMesh(mesh.geometry, mesh.material, indices.length);
    indices.forEach((index, i) => {
      mesh.getMatrixAt(index, matrix);
      part.setMatrixAt(i, matrix);
    });
    part.computeBoundingSphere();
    parts.push(part);
  }
  return parts;
}

// The exporter already bakes these sparsely used meshes into one identity
// transform and material. Keep all vertex attributes and the original winding;
// only the index buffers are partitioned. A triangle crossing a cell boundary
// expands its cell's actual bounds and cannot disappear at the seam.
function staticCells(mesh) {
  const original = mesh.geometry, indices = original.index.array;
  if (!original.name.startsWith('Static material batch: ') || mesh.count !== 1 || original.groups.length !== 1) return null;
  const group = original.groups[0];
  if (group.start !== 0 || group.count !== indices.length) return null;
  const bounds = original.boundingBox, size = bounds.getSize(new THREE.Vector3());
  if (size.x <= CELL_WIDTH && size.z <= CELL_WIDTH && size.y <= CELL_HEIGHT) return null;
  const position = original.getAttribute('position').array;
  const buckets = new Map(), cells = [], cellIds = new Uint32Array(indices.length / 3);
  let lastX, lastY, lastZ, cell;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const ax = position[a], bx = position[b], cx = position[c];
    const ay = position[a + 1], by = position[b + 1], cy = position[c + 1];
    const az = position[a + 2], bz = position[b + 2], cz = position[c + 2];
    const x = Math.floor((ax + bx + cx) / (3 * CELL_WIDTH));
    const y = Math.floor((ay + by + cy) / (3 * CELL_HEIGHT));
    const z = Math.floor((az + bz + cz) / (3 * CELL_WIDTH));
    if (x !== lastX || y !== lastY || z !== lastZ) {
      const key = x + ':' + y + ':' + z;
      cell = buckets.get(key);
      if (!cell) {
        cell = {id:cells.length, count:0, offset:0, box:new THREE.Box3()};
        cells.push(cell);
        buckets.set(key, cell);
      }
      lastX = x; lastY = y; lastZ = z;
    }
    cellIds[i / 3] = cell.id;
    cell.count += 3;
    const {min,max} = cell.box;
    min.x = Math.min(min.x, ax, bx, cx); max.x = Math.max(max.x, ax, bx, cx);
    min.y = Math.min(min.y, ay, by, cy); max.y = Math.max(max.y, ay, by, cy);
    min.z = Math.min(min.z, az, bz, cz); max.z = Math.max(max.z, az, bz, cz);
  }
  if (cells.length === 1) return null;
  for (const region of cells) region.indices = new indices.constructor(region.count);
  for (let i = 0; i < indices.length; i += 3) {
    const region = cells[cellIds[i / 3]], out = region.indices;
    out[region.offset++] = indices[i];
    out[region.offset++] = indices[i + 1];
    out[region.offset++] = indices[i + 2];
  }
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(0, matrix);
  return cells.map(region => {
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(original.attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(new THREE.BufferAttribute(region.indices, 1));
    geometry.addGroup(0, region.count, group.materialIndex);
    geometry.boundingBox = region.box;
    geometry.boundingSphere = region.box.getBoundingSphere(new THREE.Sphere());
    const part = new THREE.Mesh(geometry, mesh.material);
    part.matrixAutoUpdate = false;
    part.matrix.copy(matrix);
    part.matrixWorldNeedsUpdate = true;
    return part;
  });
}

// Compact visible cells back into a single draw for each source material/mesh.
// The immutable cells stay available to the camera collision index.
function compactBatch(source, pieces) {
  const instanced = pieces[0].isInstancedMesh;
  let draw, attribute;
  if (instanced) {
    draw = new THREE.InstancedMesh(source.geometry, source.material, source.count);
    attribute = draw.instanceMatrix;
  } else {
    const original = source.geometry;
    const geometry = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(original.attributes)) geometry.setAttribute(name, attr);
    geometry.setIndex(new THREE.BufferAttribute(new original.index.array.constructor(original.index.count), 1));
    draw = new THREE.Mesh(geometry, source.material[original.groups[0].materialIndex]);
    draw.matrix.copy(pieces[0].matrix);
    draw.matrixWorldNeedsUpdate = true;
    attribute = geometry.index;
  }
  draw.name = source.name;
  draw.frustumCulled = false;
  draw.matrixAutoUpdate = false;
  draw.castShadow = source.castShadow;
  draw.receiveShadow = source.receiveShadow;
  attribute.setUsage(THREE.DynamicDrawUsage);
  const cells = pieces.map(piece => {
    piece.castShadow = source.castShadow;
    piece.receiveShadow = source.receiveShadow;
    const bounds = instanced ? piece.boundingSphere : piece.geometry.boundingSphere.clone().applyMatrix4(piece.matrix);
    return {bounds, data:instanced ? piece.instanceMatrix.array : piece.geometry.index.array, visible:null};
  });
  return {
    draw,
    update(frustum) {
      let changed = false;
      for (const cell of cells) {
        const visible = !frustum || frustum.intersectsSphere(cell.bounds);
        if (visible !== cell.visible) {
          cell.visible = visible;
          changed = true;
        }
      }
      if (!changed) return;
      let length = 0;
      for (const cell of cells) {
        if (!cell.visible) continue;
        attribute.array.set(cell.data, length);
        length += cell.data.length;
      }
      draw.visible = length > 0;
      if (instanced) draw.count = length / 16;
      else draw.geometry.setDrawRange(0, length);
      if (length) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, length);
        attribute.needsUpdate = true;
      }
    }
  };
}

export function partitionMapBatches(root) {
  const overview = new THREE.Group(), local = new THREE.Group();
  const originals = root.children.slice(), collisionMeshes = [], batches = [];
  for (const mesh of originals) {
    const parts = mesh.isInstancedMesh && (mesh.count > 1 ? instanceCells(mesh) : staticCells(mesh));
    if (!parts) {
      collisionMeshes.push(mesh);
      continue;
    }
    overview.add(mesh);
    const batch = compactBatch(mesh, parts);
    batches.push(batch);
    local.add(batch.draw);
    for (const part of parts) collisionMeshes.push(part);
  }
  root.add(overview);
  const projectionView = new THREE.Matrix4(), lastProjectionView = new THREE.Matrix4(), frustum = new THREE.Frustum();
  let active = false, previousView = false;
  root.userData.collisionMeshes = collisionMeshes;
  root.userData.setRoamCulling = (enabled, camera) => {
    if (active !== enabled) {
      active = enabled;
      root.remove(active ? overview : local);
      root.add(active ? local : overview);
    }
    if (!active) {
      previousView = false;
      return;
    }
    if (camera) {
      camera.updateWorldMatrix(true, false);
      root.updateWorldMatrix(true, false);
      projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(root.matrixWorld);
      if (previousView && projectionView.equals(lastProjectionView)) return;
      lastProjectionView.copy(projectionView);
      previousView = true;
      frustum.setFromProjectionMatrix(projectionView);
    } else previousView = false;
    for (const batch of batches) batch.update(camera ? frustum : null);
  };
  return originals.length;
}
