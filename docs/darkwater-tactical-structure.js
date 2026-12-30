import * as THREE from 'three';
import {containsPosition, modelBounds, sliceMesh, submapLabel} from './darkwater-tactical-slices.js?v=20261212-darkwater-1';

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
    const overview = scope === 'all';
    const choices = overview ? [1,2,3].map(id => [id,id+'F · '+text('floor'+id)]) :
      floorLayers().map(layer => [layer.id,submapLabel(layer.id,document.documentElement.lang==='en')]);
    const field = list.closest('fieldset'), summary = menu.querySelector('summary');
    field.hidden = !choices.length;
    const hidden = overview ? hiddenFloors : hiddenSlices;
    const counter = document.createElement('span'), showAll = document.createElement('button');
    counter.setAttribute('role','status');
    showAll.type='button'; showAll.className='map-layer-all';
    showAll.textContent=text('showAllLayers');
    field.querySelector('legend').replaceChildren(counter,showAll);
    const rows = choices.map(([id,title]) => {
      const label=document.createElement('label'), input=document.createElement('input'), only=document.createElement('button');
      input.type='checkbox'; input.value=String(id);
      input.onchange=()=>commit(rows.filter(row=>row.input.checked).map(row=>row.id));
      only.type='button'; only.className='map-layer-only';
      only.textContent=text('onlyLayer');
      only.ariaLabel=only.title=text('onlyLayer')+' · '+title;
      only.onclick=()=>commit([id]);
      label.append(input,title); list.append(label,only);
      return {id,input,label,only};
    });
    function sync() {
      const shown=rows.filter(({id})=>single ? id===single : !hidden.has(id));
      const count=shown.length, filtered=count<rows.length;
      showAll.disabled=!filtered;
      counter.textContent=text('showFloors')+' '+count+'/'+rows.length;
      summary.toggleAttribute('data-filtered',filtered);
      summary.ariaLabel=summary.title=filtered ? text('layers')+' · '+counter.textContent : text('layers');
      for (const row of rows) {
        const last=count===1 && shown[0]===row;
        row.input.checked=shown.includes(row);
        row.input.disabled=row.only.disabled=last;
        row.label.title=last ? text('keepOneLayer') : '';
      }
    }
    function commit(ids) {
      // The independent checkboxes take over from a framed, single-section URL.
      // Seed them from what is on screen, leaving the other floors untouched.
      if (!ids.length) { sync(); return; }
      for (const [id] of choices) {
        if (ids.includes(id)) hidden.delete(id); else hidden.add(id);
      }
      if (!single) sync();
      changed();
      window.dispatchEvent(new CustomEvent('darkwaterlayerschange',{detail:{floor:scope,visible:ids}}));
    }
    showAll.onclick=()=>commit(rows.map(row=>row.id));
    sync();
  }
  document.addEventListener('click',event => {if (menu.open && !event.composedPath().includes(menu)) menu.open=false;});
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

export function createLiftLinks(scene, getOffset, inView, isEnabled, getSelected=()=>null) {
  const root = new THREE.Group(), up = new THREE.Vector3(0,1,0);
  root.name='Darkwater elevator connections'; scene.add(root);
  const railMaterial = new THREE.MeshBasicMaterial({color:0x08696e});
  const ghostMaterial = new THREE.MeshBasicMaterial({color:0x08696e,transparent:true,opacity:.36,depthWrite:false});
  const glassMaterial = new THREE.MeshBasicMaterial({color:0x57e6da,transparent:true,opacity:.35,depthWrite:false});
  const transferMaterial = new THREE.LineDashedMaterial({color:0x673e8a,dashSize:2,gapSize:1.5});
  const muted = new THREE.MeshBasicMaterial({color:0x08696e,transparent:true,opacity:.12,depthWrite:false});
  const mutedTransfer = transferMaterial.clone();
  Object.assign(mutedTransfer,{transparent:true,opacity:.2,depthWrite:false});
  const highlight = new THREE.MeshBasicMaterial({color:0x006a73,transparent:true,depthTest:false,depthWrite:false});
  const core = new THREE.MeshBasicMaterial({color:0x82fff2,transparent:true,depthTest:false,depthWrite:false});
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
    mesh.renderOrder=material===core ? 12 : material===highlight ? 11 : 0;
  }
  function focusGuide(from,to,vertical) {
    const overlay=new THREE.Group();
    // Displaced stops show a dashed relationship, never a physical path.
    const n=vertical ? 1 : Math.min(26,Math.ceil(from.distanceTo(to)/5));
    for (let i=0;i<n;i++) {
      const start=from.clone().lerp(to,i/n), end=from.clone().lerp(to,vertical?1:(i+.65)/n);
      cylinder(overlay,start,end,.86,highlight);
      cylinder(overlay,start,end,.41,core);
    }
    return overlay;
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
      const guide=focusGuide(from,to,link.userData.vertical);
      link.userData.guide=guide;link.add(guide);
      root.add(link);
    }
    update();
  }
  function update(onlyFloor) {
    const selected=getSelected();
    const focus=selected?.kind==='elevator' ? selected.id : null;
    let count=0;
    for (const link of root.children) {
      const {ends,vertical,rings}=link.userData;
      const visible=ends.map(p=>(!onlyFloor || p.floor===onlyFloor) && inView(p));
      link.visible=ends.every(isEnabled) && (vertical ? visible.some(Boolean) : visible.every(Boolean));
      if (!link.visible) continue;
      const active=ends.some(p=>p.id===focus), faded=focus && !active;
      link.userData.guide.visible=active && visible.every(Boolean);
      for (const part of link.children) {
        if (part.isLine) part.material=faded ? mutedTransfer : transferMaterial;
        if (part.geometry===tube) part.material=faded ? muted : part.scale.x>1 ? glassMaterial : railMaterial;
      }
      rings.forEach((cap,i)=>{
        cap.material=faded ? muted : !visible[i] ? ghostMaterial : active ? core : railMaterial;
        cap.renderOrder=active ? 13 : 0;
      });
      count++;
    }
    return count;
  }
  function setTheme(dark) {
    for (const material of [railMaterial,ghostMaterial,muted]) material.color.setHex(dark ? 0x828aff : 0x08696e);
    for (const material of [transferMaterial,mutedTransfer]) material.color.setHex(dark ? 0xa4a9f7 : 0x673e8a);
    glassMaterial.color.setHex(dark ? 0x9ca5ff : 0x57e6da);
    highlight.color.setHex(dark ? 0x3941ad : 0x006a73);
    core.color.setHex(dark ? 0xe2e4ff : 0x82fff2);
  }
  return {clear,build,update,setTheme};
}
