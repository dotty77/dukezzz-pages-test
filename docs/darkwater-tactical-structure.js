import * as THREE from 'three';
import {containsPosition, modelBounds, sliceMesh} from './darkwater-tactical-slices.js?v=f3692e7755f1c416';

export function createLayerVisibility(menu, text, changed) {
  const list = menu.querySelector('.map-layer-options');
  const hiddenFloors = new Set(), hiddenSlices = new Set();
  let scope = 0, single = null, atlas = [];
  const floorLayers = () => atlas.filter(layer => layer.group === scope);
  function visible(number, id) {
    if (scope === 'all') return !hiddenFloors.has(number);
    if (number !== scope) return false;
    if (single) return !id || id === single;
    return id ? !hiddenSlices.has(id) : floorLayers().some(layer => !hiddenSlices.has(layer.id)) || !atlas.length;
  }
  function partial() {
    return !single && Number.isInteger(scope) && floorLayers().some(layer => hiddenSlices.has(layer.id));
  }
  function selectedBounds() {
    return floorLayers().filter(layer => visible(scope,layer.id)).map(modelBounds);
  }
  function update() {
    list.replaceChildren();
    menu.hidden = !scope;
    if (menu.hidden) { menu.open = false; return; }
    const choices = single ? [] : scope === 'all' ? [1,2,3].map(id => [id,id+'F · '+text('floor'+id)]) :
      floorLayers().map(layer => [layer.id,text('submap')+' '+layer.id.split('-')[1]]);
    list.closest('fieldset').hidden = choices.length === 0;
    const hidden = scope === 'all' ? hiddenFloors : hiddenSlices;
    for (const [id,title] of choices) {
      const row=document.createElement('label'), input=document.createElement('input');
      input.type='checkbox'; input.value=String(id); input.checked=!hidden.has(id);
      input.onchange=() => {
        if (input.checked) hidden.delete(id); else hidden.add(id);
        changed();
      };
      row.append(input,title); list.append(row);
    }
  }
  document.addEventListener('click',event => {if (menu.open && !menu.contains(event.target)) menu.open=false;});
  menu.addEventListener('keydown',event => {
    if (menu.open && event.key==='Escape') {menu.open=false;menu.querySelector('summary').focus();}
  });
  return {visible,partial,selectedBounds,update,
    roomVisible(position) {return !partial() || selectedBounds().some(box => containsPosition(box,position));},
    setScope(number,id,layers=atlas) {
      if (scope!==number) menu.open=false;
      scope=number;single=id;atlas=layers;update();
    }};
}

// The native mesh bridges the gaps between minimap sections. Keep it intact when
// all sections are shown; for a subset, combine the exact clipped triangles.
export function applySliceGeometry(group, data, boxes) {
  for (const mesh of group.children) {
    const native = mesh.userData.nativeGeometry ??= mesh.geometry;
    if (mesh.geometry !== native) mesh.geometry.dispose();
    mesh.geometry = native;
    mesh.visible = true;
    if (!boxes) continue;
    const source=data.meshes.find(entry=>entry.name===mesh.name);
    const positions=[], normals=[], indices=[];
    for (const box of boxes) {
      const piece=sliceMesh(source,box), start=positions.length/3;
      for (const value of piece.positions) positions.push(value);
      for (const value of piece.normals) normals.push(value);
      for (const index of piece.indices) indices.push(start+index);
    }
    if (!indices.length) { mesh.visible=false; continue; }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);
    if (normals.length) geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    else geometry.computeVertexNormals();
    mesh.geometry=geometry;
  }
}

export function createLiftLinks(scene, getOffset, inView, isEnabled) {
  const root = new THREE.Group(), up = new THREE.Vector3(0,1,0);
  root.name='Darkwater elevator connections'; scene.add(root);
  const railMaterial = new THREE.MeshBasicMaterial({color:0x08696e});
  const ghostMaterial = new THREE.MeshBasicMaterial({color:0x08696e,transparent:true,opacity:.36,depthWrite:false});
  const glassMaterial = new THREE.MeshBasicMaterial({color:0x57e6da,transparent:true,opacity:.35,depthWrite:false});
  const transferMaterial = new THREE.LineDashedMaterial({color:0x673e8a,dashSize:2,gapSize:1.5});
  const ring = new THREE.TorusGeometry(1.45,.26,7,16);
  const tube = new THREE.CylinderGeometry(1,1,1,12,1,true);
  function clear() {
    for (const link of root.children) link.traverse(part => {
      if (part.isLine) part.geometry.dispose();
    });
    root.clear();
  }
  function position(p) {return new THREE.Vector3(-p.world.x,p.world.y*1.5+getOffset(p.floor),p.world.z);}
  function cylinder(parent,from,to,radius,material) {
    const axis = to.clone().sub(from), length=axis.length();
    if (!length) return;
    const mesh = new THREE.Mesh(tube,material);
    mesh.position.copy(from).lerp(to,.5);mesh.scale.set(radius,length,radius);
    mesh.quaternion.setFromUnitVectors(up,axis.normalize());parent.add(mesh);
  }
  function build(points,number) {
    clear();
    const lookup=new Map(points.filter(p=>p.kind==='elevator').map(p=>[p.id,p]));
    for (const p of lookup.values()) {
      const q=lookup.get(p.pairId);
      if (!q || q.pairId!==p.id || p.id>=q.id || (number!=='all' && (p.floor!==number || q.floor!==number))) continue;
      const from=position(p), to=position(q), link=new THREE.Group();
      link.userData.ends=[p,q];link.userData.rings=[];
      // Broadly displaced stations (especially the private transfer) don't
      // establish a physical shaft. Show their relationship as a dashed guide.
      link.userData.vertical=Math.hypot(from.x-to.x,from.z-to.z)<.05;
      if (link.userData.vertical) {
        cylinder(link,from,to,1.22,glassMaterial);cylinder(link,from,to,.31,railMaterial);
      } else {
        const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([from,to]),transferMaterial);
        line.computeLineDistances();link.add(line);
      }
      for (const end of [from,to]) {
        const cap=new THREE.Mesh(ring,railMaterial);cap.position.copy(end);cap.rotation.x=-Math.PI/2;link.add(cap);link.userData.rings.push(cap);
      }
      root.add(link);
    }
    update();
  }
  function update(onlyFloor) {
    let count=0;
    for (const link of root.children) {
      const {ends,vertical,rings}=link.userData;
      const visible=ends.map(p=>(!onlyFloor || p.floor===onlyFloor) && inView(p));
      link.visible=ends.every(isEnabled) && (vertical ? visible.some(Boolean) : visible.every(Boolean));
      if (link.visible) rings.forEach((cap,i)=>{cap.material=visible[i]?railMaterial:ghostMaterial;});
      if (link.visible) count++;
    }
    return count;
  }
  return {clear,build,update};
}
