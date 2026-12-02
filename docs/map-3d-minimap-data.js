// Invert the marker layer's registration from normalized image coordinates to Three.js X/Z.
export function createMinimapProjection(coordinates) {
  const matrix = coordinates?.sourceImageToThreeXZ;
  const image = coordinates?.sourceImage;
  const dimensions = coordinates?.sourceImageDimensions;
  if (typeof image !== 'string' || !image || !Array.isArray(dimensions) || dimensions.length !== 2 ||
      !dimensions.every(value => Number.isFinite(value) && value > 0) ||
      !Array.isArray(matrix) || matrix.length !== 3 ||
      !matrix.every(row => Array.isArray(row) && row.length === 2 && row.every(Number.isFinite))) return null;

  const [width, height] = dimensions;
  const [[a, b], [c, d], [originX, originZ]] = matrix;
  const determinant = a * d - b * c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-10) return null;

  const uX = width * d / determinant, uZ = -width * c / determinant;
  const vX = -height * b / determinant, vZ = height * a / determinant;
  return {
    image, width, height,
    project(x, z) {
      const dx = x - originX, dz = z - originZ;
      return {x: uX * dx + uZ * dz, y: vX * dx + vZ * dz};
    },
    bearing(headingRadians) {
      // The roam controller looks along -Z at zero yaw. Image Y increases downwards.
      const dx = -Math.sin(headingRadians), dz = -Math.cos(headingRadians);
      return Math.atan2(uX * dx + uZ * dz, -(vX * dx + vZ * dz)) * 180 / Math.PI;
    }
  };
}

// Game-provided floor textures can overlap horizontally while describing separate elevations.
export function createFloorMinimap(coordinates) {
  const areas=(coordinates?.layers || []).map(layer => ({
    id:layer.id, minY:layer.minY, maxY:layer.maxY, projection:createMinimapProjection(layer)
  })).filter(layer => layer.projection && Number.isFinite(layer.minY) && layer.maxY >= layer.minY);
  if (!areas.length) return null;
  return (x,y,z) => {
    let best=null, closest=Infinity;
    for (const area of areas) {
      if (!Number.isFinite(y) || y < area.minY - .8 || y > area.maxY + .8) continue;
      const {projection}=area, p=projection.project(x,z);
      if (p.x<0 || p.y<0 || p.x>projection.width || p.y>projection.height) continue;
      const distance=Math.max(area.minY-y,0,y-area.maxY);
      if (distance<closest) {best=area; closest=distance;}
    }
    return best;
  };
}
