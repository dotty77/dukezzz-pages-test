// Native atlas coordinates are world X/Z. The tactical model mirrors X and stretches Y.
export const mapLayerCounts = [0,4,3,2];

// Landmarks from the registered POIs and room labels, not alternate layer IDs.
const landmarks = {
  'layer01-1':['仓储区','Storage Area'],
  'layer01-2':['设备检修站','Maintenance Station'],
  'layer01-3':['总控电闸 / 黑市','Power Switch / Black Market'],
  'layer01-4':['跨层电梯口','Interfloor Elevator'],
  'layer02-1':['安保中心 / 样本收押区','Security / Containment'],
  'layer02-2':['研究区 / 供电中心','Research / Power Center'],
  'layer02-3':['顶层专用梯厅','Top-Floor Elevator Hall'],
  'layer03-1':['电梯 F 下站 / 存盘机柜','Lower Lift F / Server Racks'],
  'layer03-2':['庄园大门 / 魂龛主机区','Manor Gate / Soul Shrine']
};
export function submapLabel(id,en) {
  if (!floorOfLayer(id)) return '';
  const name = landmarks[id]?.[en ? 1 : 0];
  return (en ? 'Map ' : '分图 ') + id.split('-')[1] + (name ? ' · '+name : '');
}

export function floorOfLayer(id) {
  const match = /^layer0([1-3])-([1-4])$/.exec(id || '');
  return match && Number(match[2]) <= mapLayerCounts[Number(match[1])] ? Number(match[1]) : null;
}

export function modelBounds(layer) {
  const halfX = layer.width / layer.scale / 2, halfZ = layer.height / layer.scale / 2;
  return [
    [-layer.centerX-halfX, layer.minY*1.5, layer.centerZ-halfZ],
    [-layer.centerX+halfX, layer.maxY*1.5, layer.centerZ+halfZ]
  ];
}

export function containsPosition(bounds, position) {
  return position.every((value,axis) => value >= bounds[0][axis] && value <= bounds[1][axis]);
}

function clipFace(vertices,axis,edge,direction) {
  if (!vertices.length) return vertices;
  const result = [];
  let previous = vertices.at(-1), before = direction*(previous[axis]-edge);
  for (const vertex of vertices) {
    const after = direction*(vertex[axis]-edge);
    if ((before<0 && after>0) || (before>0 && after<0)) {
      const ratio = before/(before-after);
      result.push(previous.map((v,i) => v+(vertex[i]-v)*ratio));
    }
    if (after>=0) result.push(vertex);
    previous=vertex; before=after;
  }
  return result;
}

// Preserve stairs, sloping surfaces and walls where they cross the registered section bounds.
export function sliceMesh(mesh,bounds) {
  const positions=[], normals=[], indices=[];
  const vertices = [];
  for (let i=0;i<mesh.positions.length;i+=3) {
    const vertex = mesh.positions.slice(i,i+3);
    if (mesh.normals?.length) vertex.push(...mesh.normals.slice(i,i+3));
    vertices.push(vertex);
  }
  for (let i=0;i<mesh.indices.length;i+=3) {
    let face = mesh.indices.slice(i,i+3).map(index => vertices[index]);
    for (let axis=0;axis<3 && face.length;axis++) {
      face=clipFace(face,axis,bounds[0][axis],1);
      face=clipFace(face,axis,bounds[1][axis],-1);
    }
    if (face.length<3) continue;
    const start=positions.length/3;
    for (const vertex of face) {
      positions.push(...vertex.slice(0,3));
      if (vertex.length===6) normals.push(...vertex.slice(3));
    }
    for (let j=1;j<face.length-1;j++) indices.push(start,start+j,start+j+1);
  }
  return {...mesh,positions,normals,indices};
}

export function regionsForLayer(regions,layer) {
  const [[minX,minY,minZ],[maxX,maxY,maxZ]] = modelBounds(layer);
  function inSlice(shape) {
    if (shape.layers) return shape.layers.includes(layer.id);
    if (shape.top*1.5<minY || shape.base*1.5>maxY) return false;
    let polygon=shape.ring.map(([x,z])=>[-x,z]);
    polygon=clipFace(clipFace(polygon,0,minX,1),0,maxX,-1);
    return clipFace(clipFace(polygon,1,minZ,1),1,maxZ,-1).length>=3;
  }
  return regions.filter(region=>region.group===layer.group).map(region=>({
    ...region, shapes:region.shapes.filter(inSlice), ...(region.holes && {holes:region.holes.filter(inSlice)})
  })).filter(region=>region.shapes.length);
}
