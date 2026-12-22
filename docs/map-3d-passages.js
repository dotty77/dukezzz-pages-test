// These are the actual open boundary edges of the two broken gates, in
// navigation.json (Lab 1). Join them only in the viewer. A changed mesh
// must be checked again before it is safe to reuse vertex or polygon IDs.
const thresholds = [
  { faces:[816,818,835, 816,835,838], edges:[[467,816,818],[476,838,835]],
    sill:{first:466,counts:[3,1,2]} },
  { faces:[1996,1999,2008, 1996,2008,2018, 1999,2006,2008], edges:[[993,1996,1999],[999,2018,2008],[996,2008,2006]],
    sill:{first:996,counts:[4,5,10,5,6]} }
];

export function openSampleGates(data) {
  if (data.layerId !== 'layer02-1' || data.mapId !== 'darkwater' ||
      data.polygons.length !== 1346*3 || data.triangles.length !== 3342*3) return data;
  const {vertices, triangles, polygons, portals} = data;
  const owners=new Map();
  for (const [index, gate] of thresholds.entries()) {
    // Only combine the expected contiguous triangle runs on each sill.
    const {first,counts}=gate.sill;
    let offset=polygons[first*3];
    for(const [i,count] of counts.entries()){
      const id=first+i;
      if(polygons[id*3]!==offset || polygons[id*3+1]!==count)return data;
      if(i)owners.set(id,first);
      offset+=count;
    }
    for (const [id, a, b] of gate.edges) {
      const [start,count] = polygons.slice(id*3,id*3+2);
      const indices = triangles.slice(start*3,(start+count)*3);
      if (![a,b].every(v => indices.includes(v) &&
          Math.abs(vertices[v*3]-10.8)<2.5 && Math.abs(vertices[v*3+1]-455.75)<.15 &&
          Math.abs(vertices[v*3+2]-(index?164:61.25))<.65)) return data;
    }
  }
  // The first gate connects the two components. The second is a shortcut
  // within the same component. Keep movement, radius tests and camera traces
  // on the same continuous floor, even if the player stops in the doorway.
  for (let i=2; i<polygons.length; i+=3) polygons[i]=0;
  // At the south lip (466/468), a backwards clearance probe can cross
  // a millimetre of shared edge before reaching the approach floor.
  // As at the north sill, keep all triangles and exterior boundaries
  // but drop internal seams. No other navigation tolerances change.
  const owner = i => owners.get(i)??i;
  for (const [id,first] of owners) {
    polygons[first*3+1]+=polygons[id*3+1];
    polygons[id*3+1]=0;
  }
  let out=0;
  for (let i=0;i<portals.length;i+=4) {
    const a=owner(portals[i]), b=owner(portals[i+1]);
    if (a===b) continue;
    portals[out++]=a; portals[out++]=b;
    portals[out++]=portals[i+2]; portals[out++]=portals[i+3];
  }
  portals.length=out;
  data.defaultSpawn.component=0;
  for (const {faces,edges} of thresholds) {
    const id = polygons.length/3;
    polygons.push(triangles.length/3,faces.length/3,0);
    triangles.push(...faces);
    for (const [other,a,b] of edges) portals.push(id,owner(other),a,b);
  }
  const size=polygons.length/3;
  Object.assign(data.stats,{polygons:size,triangles:triangles.length/3,portals:portals.length/4,
    components:1,componentSizes:[size],syntheticLinks:5});
  return data;
}

// Group by connected duct meshes. Some physical exits have no public
// marker, so they belong only to the simulation, never the atlas dataset.
// Each tuple gives a mouth and its outward X/Z normal in Three space.
const networks = {
  'layer01-1':[
    [['092:201',-66.42,9.22,94.26,0,-1],['092:202',-39.29,9.22,109.89,0,-1]],
    [['092:203',-72.14,18.74,9.61,0,1],['092:204',-50.23,18.74,2.96,1,0]]
  ],
  'layer01-3':[
    [['092:205',-54.89,34.28,-44.23,0,1],['092:206',-59.6,34.27,-50.91,-1,0],
     ['092:207',-34.27,34.27,-60.22,1,0],['092:208',7.81,34.28,-50.94,1,0]]
  ],
  'layer02-1':[
    [['104:201',-24.17,455.9,88.48,0,1],['104:202',-53.88,455.89,61.96,-1,0]],
    [['105:201',44.7,455.85,125.84,0,-1],['105:202',41.47,455.9,172.48,-1,0]]
  ],
  'layer03-2':[
    [['303:201',23.59,1137.23,-64.85,1,0],['303:mesh',-3.31,1137.21,-60.8,0,1]]
  ]
};

export function ductStops(layer,nav) {
  const stops=new Map();
  for(const [index,network] of (networks[layer]||[]).entries()) {
    const group=[];
    for (const [i,[key,x,y,z,dx,dz]] of network.entries()) {
      const ground=nav.findGround({x:x+1.5*dx,y,z:z+1.5*dz});
      if(!ground)continue;
      const p=ground.position,id='173200'+key, code=String.fromCharCode(65+index)+(i+1);
      const point={id,type:'door',passage:true,name:'通风管道 '+code,nameEn:'Vent '+code,position:[x,y,z]};
      group.push({point,code,landing:[p.x,p.y,p.z],heading:Math.atan2(-dx,-dz)});
    }
    if(group.length>1) for(const stop of group) {
      stop.exits=group.filter(end=>end!==stop);
      stops.set(stop.point.id,stop);
    }
  }
  return stops;
}

// The large exterior pipes are separate from the ventilation network.
// A mouth has a short public code, section, position and outward unit vector.
// One pair crosses a section boundary. Resolve each landing only in its own
// navigation mesh, so the other section stays unloaded until travel.
const outerPipes = [
  [['P1','layer02-1',69.7,457.94,28.07,-1,0], ['P2','layer02-2',50.9,470.14,120.41,-1,0]],
  [['Q1','layer02-2',-5.95,473.76,193.95,1,0], ['Q2','layer02-2',-123,473.8,113.75,0,-1]]
];

export function pipeStops(layer,nav) {
  const stops=new Map();
  function endpoint([code,section,x,y,z,dx,dz]) {
    const point={id:'pipe-'+code,type:'door',passage:true,largePipe:true,
      name:'大型外管 '+code,nameEn:'Outer pipe '+code,position:[x,y,z]};
    const stop={point,code,layer:section};
    if(section!==layer)return stop;
    // The rim can be too narrow to spawn on. Require an unobstructed walk
    // from the mouth onto the correct floor and some extra clearance there.
    const lip=nav.findGround(point.position,{maxDrop:.1,maxRise:.1});
    if(!lip)return null;
    const walk=nav.move(lip,{x:1.5*dx,z:1.5*dz},{slide:false});
    if(walk.blocked)return null;
    const p=walk.location.position;
    if(!nav.findGround(p,{maxRise:.01,maxDrop:.01,radius:.25}))return null;
    return {...stop,landing:[p.x,p.y,p.z],heading:Math.atan2(-dx,-dz)};
  }
  for(const pair of outerPipes) {
    if(!pair.some(([,section])=>section===layer))continue;
    const [a,b]=pair.map(endpoint);
    if(!a||!b)continue;
    if(a.layer===layer)stops.set(a.point.id,{...a,exits:[b]});
    if(b.layer===layer)stops.set(b.point.id,{...b,exits:[a]});
  }
  return stops;
}

// The security-side door leaves are two self-contained mesh batches.
// Never hide shared geometry, the surrounding wall or the sill. Only
// change visibility while roaming with a verified connected floor.
export function gateVisibility(model) {
  const leaves=[];
  for (const [name,count] of [['Tops_Building_TemporaryLab_01_01.001',288],['Tops_Door_Striped_01_01.001',2196]]) {
    const matches=model.children.filter(m=>m.geometry?.name==='Static material batch: '+name);
    const mesh=matches[0],box=mesh?.geometry.boundingBox;
    if (matches.length!==1 || !mesh.visible || mesh.count!==1 || mesh.geometry.index?.count!==count ||
        !model.userData.collisionMeshes?.includes(mesh) || !box ||
        box.min.x<8.49 || box.max.x>13.03 || box.min.y<455.69 || box.max.y>458.61 ||
        box.min.z<61.14 || box.max.z>61.43) return null;
    leaves.push(mesh);
  }
  return active=>{for(const leaf of leaves)leaf.visible=!active;};
}
