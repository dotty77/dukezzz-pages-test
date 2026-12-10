import * as THREE from 'three';

// A shaft and triangular head use seven vertices. Draw the dark edge and the
// narrower ink in the same batch, after opaque map geometry has written depth.
const verticesPerLayer=7, verticesPerArrow=2*verticesPerLayer;
const triangles=[0,1,2,0,2,3,4,5,6];

export function createTacticalArrows(scene) {
  const material=new THREE.MeshBasicMaterial({
    vertexColors:true,side:THREE.DoubleSide,depthTest:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-.6,polygonOffsetUnits:-1
  });
  const mesh=new THREE.Mesh(new THREE.BufferGeometry(),material);
  mesh.name='Tactical route arrows';
  mesh.renderOrder=2;mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  let capacity=0,positions,colors;
  function reserve(required) {
    if (required<=capacity) return;
    capacity=2**Math.ceil(Math.log2(required));
    const count=capacity*verticesPerArrow, geometry=new THREE.BufferGeometry();
    positions=new THREE.Float32BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
    colors=new THREE.Float32BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position',positions);geometry.setAttribute('color',colors);
    const indices=[];
    for (let i=0;i<count;i+=verticesPerLayer) for (const n of triangles) indices.push(i+n);
    geometry.setIndex(indices);
    mesh.geometry.dispose();mesh.geometry=geometry;
  }
  const right=new THREE.Vector3(),up=new THREE.Vector3(),eye=new THREE.Vector3();
  const along=new THREE.Vector3(),across=new THREE.Vector3(),normal=new THREE.Vector3();
  const ink=new THREE.Color(),edge=new THREE.Color('#121628');
  function update(paths,camera,viewportHeight) {
    if (!paths.length || viewportHeight<=0) {mesh.visible=false;return;}
    reserve(paths.length);
    // Orthographic projections use the same units per pixel everywhere on the map.
    // Building geometry in world space also preserves the outline in tiled PNGs.
    const units=(camera.top-camera.bottom)/(camera.zoom*viewportHeight);
    camera.updateWorldMatrix(true,false);
    right.setFromMatrixColumn(camera.matrixWorld,0);up.setFromMatrixColumn(camera.matrixWorld,1);
    eye.setFromMatrixColumn(camera.matrixWorld,2);
    let vertex=0;
    for (const path of paths) {
      if (path.points.length!==2) continue;
      const [start,end]=path.points;
      along.subVectors(end,start);
      const dx=along.dot(right),dy=along.dot(up),projectedLength=Math.hypot(dx,dy);
      const length=projectedLength/units;
      if (!Number.isFinite(length) || length<.5) continue;
      // The two endpoints fix the longitudinal slope. Put the width in their
      // tangent plane as well, using the picked surface normal when available.
      if (path.normal) normal.copy(path.normal);else normal.set(0,1,0);
      normal.addScaledVector(along,-normal.dot(along)/along.lengthSq());
      across.copy(right).multiplyScalar(-dy/projectedLength).addScaledVector(up,dx/projectedLength);
      if (normal.lengthSq()>1e-8) {
        normal.normalize();
        const facing=normal.dot(eye);
        if (Math.abs(facing)>.001) across.addScaledVector(eye,-across.dot(normal)/facing).clampLength(0,3);
        else across.addScaledVector(normal,-across.dot(normal));
      }
      across.multiplyScalar(units);along.divideScalar(length);
      const head=Math.min(path.width*3.5,length*.65),base=length-head;
      const shaft=Math.min(path.width/2,head*.23),radius=head*.52;
      const rim=Math.min(1.25,shaft*.5),cap=Math.min(rim,length*.08);
      function emit(distance,width,color) {
        positions.setXYZ(vertex,start.x+along.x*distance+across.x*width,
          start.y+along.y*distance+across.y*width,start.z+along.z*distance+across.z*width);
        colors.setXYZ(vertex,color.r,color.g,color.b);vertex++;
      }
      function silhouette(tail,neck,tip,halfShaft,halfHead,color) {
        emit(tail,-halfShaft,color);emit(neck,-halfShaft,color);
        emit(neck,halfShaft,color);emit(tail,halfShaft,color);
        emit(neck,-halfHead,color);emit(tip,0,color);emit(neck,halfHead,color);
      }
      silhouette(0,base,length,shaft+rim,radius+rim,edge);
      silhouette(cap,base+cap,length-cap,shaft,radius,ink.set(path.color));
    }
    mesh.visible=vertex>0;
    mesh.geometry.setDrawRange(0,(vertex/verticesPerLayer)*triangles.length);
    if (mesh.visible) {positions.needsUpdate=true;colors.needsUpdate=true;}
  }
  return {update};
}
