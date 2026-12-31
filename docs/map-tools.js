/* Personal positions retain their original coordinate space. No cross-map inference. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id), atlas=window.atlas, workspace=document.querySelector('.workspace');
 const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const tr=(zh,en)=>window.DUKE_I18N?.language==='en'?en:zh;
 const options={clean:false,showPersonal:true};let placement=null,editing=null,imported=null,gesture=null,dragPreview=null,initialFields=[],existingEdit=false;
 const source=()=>atlas.state.source2d,adapter=()=>window.mapToolAdapters?.[source()];
 const custom=()=>atlas.personal.custom;
 const isWorld=p=>p.coordinateSpace==='source-world';
 const ownPoints=view=>custom().filter(p=>p.map===atlas.state.map&&(p.map!=='darkwater'||p.layer===atlas.state.darkwaterLayer)&&(view==='native')===isWorld(p));
 const toast=atlas.toast;
 const bar=document.createElement('div');bar.id='map-tools';bar.setAttribute('aria-label','地图工具');
 bar.innerHTML=`<button id="map-add-marker" class="map-add-marker" type="button" aria-pressed="false">＋ 添加标记</button><button id="map-personal-list" type="button">我的标记 <span id="map-personal-count">0</span></button><button id="map-clean" type="button" aria-pressed="false">纯净底图</button><label class="map-personal-toggle"><input id="map-show-personal" type="checkbox" checked>个人标记</label><div class="map-rotation-tools" role="group" aria-label="旋转地图"><button id="map-rotate-left" type="button" aria-label="逆时针旋转45度">↶</button><button id="map-bearing" type="button" title="恢复默认朝向" aria-label="恢复默认朝向"><span id="map-compass">↑</span> <span id="map-degrees">0°</span></button><button id="map-rotate-right" type="button" aria-label="顺时针旋转45度">↷</button></div><button id="map-fullscreen" type="button" aria-pressed="false">⛶ 全屏</button><button id="map-export-image" type="button">导出图片</button><details class="map-backup-tools"><summary>备份</summary><div><button id="map-export-personal" type="button">导出个人记录</button><button id="map-import-personal" type="button">恢复个人记录</button></div></details>`;
 const more=document.createElement('button');
 more.id='map-view-toggle';more.type='button';
 more.setAttribute('aria-expanded','false');more.setAttribute('aria-controls','map-view-options');
 const moreLabel=document.createElement('span');moreLabel.dataset.i18nEn='Tools';moreLabel.textContent='工具';more.append(moreLabel);
 const viewOptions=document.createElement('div');viewOptions.id='map-view-options';viewOptions.hidden=true;
 const toolbar=document.querySelector('.toolbar');
 const quickActions=document.createElement('div');quickActions.className='map-quick-actions';
 quickActions.append($('source-route-open'),bar.querySelector('#map-add-marker'));
 viewOptions.append(quickActions,...$('toolbar-actions').children,...bar.children);
 $('toolbar-actions').remove();
 bar.append(more,viewOptions);
 toolbar.append(bar);
 new ResizeObserver(([entry])=>{
  // Keep the primary actions within reach on portrait phones as well.
  const wide=window.top===window && document.documentElement.classList.contains('duke-ui')
   ? entry.contentRect.height>=540 || entry.contentRect.width>=540
   : entry.contentRect.width>=710;
  if(wide&&quickActions.parentElement!==bar)more.before(quickActions);
  if(!wide&&quickActions.parentElement!==viewOptions)viewOptions.prepend(quickActions);
 }).observe(toolbar);
 function toggleOptions(open){
  more.setAttribute('aria-expanded',String(open));
  viewOptions.hidden=!open;
 }
 more.addEventListener('click',()=>toggleOptions(viewOptions.hidden));
 bar.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!viewOptions.hidden){
   event.preventDefault();event.stopPropagation();toggleOptions(false);more.focus();
  }
 });
 document.addEventListener('pointerdown',event=>{
  if(!viewOptions.hidden&&!bar.contains(event.target)&&!event.target.closest('dialog'))toggleOptions(false);
 });
 bar.addEventListener('focusout',event=>{
  if(event.relatedTarget&&!bar.contains(event.relatedTarget)&&!event.relatedTarget.closest('dialog'))toggleOptions(false);
 });
 bar.addEventListener('click',event=>{
  if(event.target.closest('#map-add-marker,#map-personal-list,#map-sketch-toggle,#source-route-open,#atlas-source-latest,#map-fullscreen')){
   toggleOptions(false);
   if(viewOptions.contains(document.activeElement))more.focus({preventScroll:true});
  }
 });
 const help=document.createElement('div');help.id='map-tools-help';help.setAttribute('role','status');toolbar.after(help);
 const helpText=document.createElement('span'),cancelMove=document.createElement('button');
 help.dataset.i18nSkip='';cancelMove.type='button';cancelMove.id='map-move-cancel';cancelMove.onclick=cancelMovePlacement;
 const dialog=document.createElement('dialog');dialog.id='map-marker-dialog';
 dialog.innerHTML=`<form id="map-marker-form"><h2 id="map-marker-title">添加个人标记</h2><p id="map-marker-space" class="small muted"></p><label>名称<input id="map-marker-name" maxlength="80" required placeholder="例如：先去这里"></label><div class="map-marker-grid"><label>类型<select id="map-marker-kind"></select></label><input id="map-marker-color" type="color" value="#ffb65e"></div><label id="map-marker-height-label">高度 Y<input id="map-marker-height" type="number" step="any" min="-100000" max="100000"><small>俯视点击无法确定楼层，请按附近点位或高度筛选填写。</small></label><label>备注<textarea id="map-marker-note" maxlength="2000" placeholder="位置说明、路线或注意事项"></textarea></label><p class="small muted">保存在当前浏览器，可通过“备份”导出到其他设备。</p><div class="map-marker-actions"><button id="map-marker-delete" type="button" hidden>删除标记</button><button id="map-marker-move" type="button" data-i18n-skip hidden>移动位置</button><button id="map-marker-cancel" type="button">取消</button><button class="primary-button" type="submit">保存标记</button></div></form>`;
 // Dialogs belong to the fullscreen element so they remain visible there.
 workspace.append(dialog);
 const feedback=document.createElement('small');
 feedback.setAttribute('role','alert');feedback.dataset.i18nSkip='';feedback.hidden=true;
 dialog.querySelector('.map-marker-actions').before(feedback);
 const kindPicker=window.DUKEMapSymbols.personalKindPicker($('map-marker-kind'),$('map-marker-color'));
 const listDialog=document.createElement('dialog');listDialog.id='map-marker-list-dialog';workspace.append(listDialog);
 const restoreDialog=document.createElement('dialog');restoreDialog.id='map-restore-dialog';workspace.append(restoreDialog);
 const file=document.createElement('input');file.type='file';file.accept='.json,application/json';file.hidden=true;workspace.append(file);
 function persist(previous){const saved=atlas.save();if(!saved&&previous){for(const key of Object.keys(atlas.personal))delete atlas.personal[key];Object.assign(atlas.personal,previous);}atlas.renderFilters();atlas.renderRoutes();atlas.draw();window.nativeMap2D?.draw();sync();return saved;}
 function endGesture(){
  const previous=gesture;gesture=null;dragPreview=null;
  if(!previous)return;
  const canvas=previous.adapter.canvas;
  if(canvas.hasPointerCapture(previous.pointerId))canvas.releasePointerCapture(previous.pointerId);
  canvas.classList.remove('marker-dragging');
  if(previous.moved&&previous.kind==='drag-marker')previous.adapter.draw();
 }
 function closePlacement(){endGesture();placement=null;atlas.state.adding=false;$('map-canvas').classList.remove('adding');sync();}
 function cancelMovePlacement(){
  const id=placement?.moveId;closePlacement();
  if(id&&id===editing?.id){
   dialog.showModal();$('map-marker-move').focus();
  }
 }
 function sync(){
  const a=adapter(),angle=(a?.rotation()||0)*180/Math.PI,normal=((angle%360)+540)%360-180;
  $('map-degrees').textContent=`${Math.round(normal)}°`;$('map-compass').style.transform=`rotate(${normal}deg)`;
  $('map-add-marker').setAttribute('aria-pressed',String(!!placement));$('map-add-marker').textContent=placement?.moveId?tr('取消移动','Cancel move'):placement?tr('× 取消标记','× Cancel marker'):tr('＋ 添加标记','＋ Add marker');
  $('map-personal-count').textContent=ownPoints(source()).length;
  $('map-marker-move').textContent=tr('移动位置','Move marker');
  $('map-clean').setAttribute('aria-pressed',String(options.clean));$('map-clean').classList.toggle('active',options.clean);
  $('map-show-personal').checked=options.showPersonal;
  help.dataset.context=placement?'placement':options.clean?'clean':'explore';
  const hint=placement?.moveId?tr('点选标记的新位置','Tap the new marker location'):placement?tr('点击地图选择位置；按 Esc 取消','Choose a position · Esc to cancel'):options.clean?(source()==='source'?tr('公共点位已隐藏 · 原图自带标注保留 · 左键平移，右键旋转','Map markers hidden · Original map labels retained · Drag to pan, right-drag to rotate'):tr('公共点位已隐藏 · 左键平移，右键旋转','Map markers hidden · Drag to pan, right-drag to rotate')):tr('左键拖动平移 · 右键拖动旋转 · 滚轮缩放','Drag to pan · Right-drag to rotate · Scroll to zoom');
  helpText.textContent=hint;
  if(hint&&!help.contains(helpText))help.append(helpText);
  if(!hint)helpText.remove();
  if(placement?.moveId){cancelMove.textContent=tr('取消移动','Cancel move');if(!help.contains(cancelMove))help.append(cancelMove);}
  else cancelMove.remove();
  a?.canvas.classList.toggle('marker-placing',!!placement);
  const full=document.fullscreenElement===workspace||workspace.classList.contains('map-expanded');
  $('map-fullscreen').textContent=full?'⛶ 退出全屏':'⛶ 全屏';$('map-fullscreen').setAttribute('aria-pressed',String(full));
 }
 function beginPlacement(moveId=null){
  if(!adapter()?.ready()){toast(tr('地图正在加载，请稍后再试','The map is loading. Try again shortly.'));return false;}
  window.mapSketch?.setActive(false);endGesture();
  placement={view:source(),map:atlas.state.map,moveId};atlas.state.adding=false;options.showPersonal=true;sync();
  return true;
 }
 const formFields=['map-marker-name','map-marker-kind','map-marker-color','map-marker-note','map-marker-height'];
 function fieldValues(){return formFields.map(id=>$(id).value);}
 // Use the same lock as sketch and Darkwater writes to this shared record.
 const withMarkerWrite=fn=>navigator.locks?navigator.locks.request('bagel-atlas-local-v1:sketches',fn):fn();
 function snapshot(point){
  return {...structuredClone(point),note:atlas.personal.notes[point.id]??point.note??'',
   type:point.type||'custom',color:/^#[\da-f]{6}$/i.test(point.color||'')?point.color.toLowerCase():'#ffb65e'};
 }
 function markerError(message){
  if(!dialog.open){toast(message);return;}
  feedback.textContent=message;feedback.hidden=false;
 }
 function writeMarker(original,changes){
  atlas.refreshPersonal();
  const id=original?.id??changes.id,index=custom().findIndex(p=>p.id===id);
  const current=index<0?null:snapshot(custom()[index]);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  let conflict=!original?!!current:!current||current.map!==original.map;
  if(!conflict&&original){
   if(!changes)conflict=!same(original,current);
   else{
    // A position is one edit. Never mix axes from two separate moves.
    const position=['x','y','worldPosition','coordinateSpace','layer'];
    const keys=Object.keys(changes);
    if(position.some(key=>Object.hasOwn(changes,key)))keys.push(...position);
    conflict=keys.some(k=>!same(current[k],original[k])&&(!Object.hasOwn(changes,k)||!same(current[k],changes[k])));
   }
  }
  if(conflict)return tr('其他页面已更改或删除这个标记，本次未保存。请先复制需要保留的内容，再重新打开标记。','This marker changed or was deleted in another tab. Your edits were not saved. Copy what you need, then reopen the marker.');
  const previous=structuredClone(atlas.personal);
  if(!changes){
   custom().splice(index,1);delete atlas.personal.notes[id];delete atlas.personal.observations[id];
   for(const map of ['janus','suburbs','darkwater'])atlas.personal.routes[map]=(atlas.personal.routes[map]||[]).filter(p=>p!==id);
  }else{
   if(original)Object.assign(custom()[index],changes);else custom().push(changes);
   if(Object.hasOwn(changes,'note'))atlas.personal.notes[id]=changes.note;
  }
  if(!persist(previous))return tr('无法保存个人记录，原有记录已保留。','Could not save personal records. Existing records were kept.');
 }
 function showPosition(point){
  const world=isWorld(point),position=world?point.worldPosition:point;
  $('map-marker-space').textContent=world?`游戏坐标图 · X ${position.x.toFixed(2)} / Z ${position.z.toFixed(2)}`:`资料图 · ${(point.x*100).toFixed(2)}%, ${(point.y*100).toFixed(2)}%`;
 }
 function edit(point,creating=false){
  if(!creating){
   atlas.refreshPersonal();
   const latest=custom().find(p=>p.id===point.id);
   if(!latest)return toast(tr('找不到此个人标记','This personal marker no longer exists.'));
   point=latest;
  }
  window.mapSketch?.setActive(false);closePlacement();editing=snapshot(point);const world=isWorld(point),position=world?point.worldPosition:point;
  existingEdit=!creating;feedback.hidden=true;
  $('map-marker-title').textContent=existingEdit?'编辑个人标记':'添加个人标记';
  showPosition(point);
  $('map-marker-name').value=point.label||'';
  const kind=$('map-marker-kind');kind.querySelector('[data-existing-type]')?.remove();
  if(point.type&&!Array.from(kind.options).some(option=>option.value===point.type)){
   const option=new Option(point.type,point.type);
   option.dataset.existingType='';kind.add(option);
  }
  kind.value=point.type||'custom';
  $('map-marker-color').value=editing.color;
  kindPicker.reset(!existingEdit);
  $('map-marker-note').value=editing.note;
  $('map-marker-height-label').hidden=!world;$('map-marker-height').required=world;$('map-marker-height').value=world?position.y:'';
  $('map-marker-delete').hidden=$('map-marker-move').hidden=!existingEdit;
  initialFields=fieldValues();dialog.showModal();$('map-marker-name').focus();
  atlas.onRoamEdit?.(existingEdit?point.id:null,()=>
    (dialog.open||placement?.moveId===point.id)&&fieldValues().some((value,i)=>value!==initialFields[i]));
 }
 function freshPoint(view,map,position){
  const base={id:`U-${crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}`,map,type:'custom',label:'',color:'#ffb65e',personal:true,status:'unknown',floors:[],floorEvidence:'unlabelled',note:''};
  if(view==='native')return {...base,coordinateSpace:'source-world',worldPosition:position};
  return {...base,...(map==='darkwater'?{layer:atlas.state.darkwaterLayer}:{}),coordinateSpace:'source-image-normalized',x:position.x,y:position.y};
 }
 function saveEdit(changes,values){
  const source=editing;
  withMarkerWrite(()=>{
   if(!dialog.open||editing!==source||fieldValues().some((v,i)=>v!==values[i]))return;
   const error=writeMarker(existingEdit?source:null,changes);
   if(error)return markerError(error);
   dialog.close();toast(changes?'个人标记已保存':'已删除此个人标记');
  });
 }
 $('map-marker-form').onsubmit=e=>{
  e.preventDefault();if(!editing)return;const label=$('map-marker-name').value.trim();if(!label)return;
  const updated=existingEdit?{}:structuredClone(editing);
  const values=fieldValues(),dirty=i=>!existingEdit||values[i]!==initialFields[i];
  if(dirty(0))updated.label=label;
  if(dirty(1)){updated.type=values[1];updated.useTypeIcon=true;}
  if(dirty(2))updated.color=values[2];
  if(dirty(3))updated.note=values[3].trim();
  if(isWorld(editing)&&dirty(4)){const y=Number(values[4]);if(!Number.isFinite(y))return;updated.worldPosition={...editing.worldPosition,y};}
  options.showPersonal=true;saveEdit(updated,values);
 };
 $('map-marker-cancel').onclick=()=>dialog.close();
 $('map-marker-delete').onclick=()=>{if(existingEdit)saveEdit(null,fieldValues());};
 $('map-marker-move').onclick=()=>{
  if(editing&&beginPlacement(editing.id)){
   dialog.close();document.body.classList.remove('filters-open');document.body.classList.add('detail-collapsed');
  }
 };
 function showList(){
  closePlacement();const points=ownPoints(source()),mapName=atlas.state.map==='darkwater'?'黑水基地':atlas.state.map==='janus'?'雅努斯幻境':'城郊幻境',mapNameEn=atlas.state.map==='darkwater'?'Darkwater Research Center':atlas.state.map==='janus'?'Janus Illusion':'Suburbs Illusion';listDialog.innerHTML=`<div class="dialog-head"><h2 data-i18n-en="My markers · Reference map">我的标记 · 资料图</h2><button id="map-list-close" type="button">关闭</button></div><p class="small muted" data-i18n-en="${mapNameEn} · ${points.length} ${points.length===1?'marker':'markers'} · Saved on this device">${mapName} · ${points.length} 处 · 个人标记保存在本机</p><div class="map-own-list">${points.length?points.map(p=>`<div><span style="color:${/^#[\da-f]{6}$/i.test(p.color||'')?p.color:'#ffb65e'}">${p.useTypeIcon===true?window.DUKEMapSymbols.svg(p.type,p):'●'}</span><b data-i18n-skip>${escape(p.label)}</b><button data-locate="${escape(p.id)}">定位</button><button data-edit="${escape(p.id)}">编辑</button></div>`).join(''):'还没有个人标记，点击地图上方“＋ 添加标记”开始。'}</div>`;
  $('map-list-close').onclick=()=>listDialog.close();listDialog.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{listDialog.close();edit(points.find(p=>p.id===b.dataset.edit));});
  listDialog.querySelectorAll('[data-locate]').forEach(b=>b.onclick=()=>{const p=points.find(p=>p.id===b.dataset.locate);options.showPersonal=true;if(isWorld(p)){const s=adapter().state;if(p.worldPosition.y<s.minY||p.worldPosition.y>s.maxY){s.minY=p.worldPosition.y-5;s.maxY=p.worldPosition.y+5;$('native-height-min').value=s.minY;$('native-height-max').value=s.maxY;$('native-height-preset').value='custom';}}adapter().focus(isWorld(p)?p.worldPosition:p);listDialog.close();sync();});
  listDialog.showModal();
 }
 async function toggleFullscreen(){
  try{if(document.fullscreenElement===workspace)await document.exitFullscreen();else if(workspace.classList.contains('map-expanded'))workspace.classList.remove('map-expanded');else if(workspace.requestFullscreen)await workspace.requestFullscreen();else workspace.classList.add('map-expanded');}
  catch{workspace.classList.toggle('map-expanded');}sync();requestAnimationFrame(()=>{atlas.resize();window.nativeMap2D?.resize();});
 }
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
 let exportingImage=false;
 function syncExportButton(){const button=$('map-export-image');button.textContent=exportingImage?tr('正在导出…','Exporting…'):tr('导出高清全图','Export full map');button.title=tr('PNG · 长边 4096 像素 · 完整地图','PNG · 4096 px longest edge · Entire map');button.disabled=exportingImage;button.setAttribute('aria-busy',String(exportingImage));}
 $('map-export-image').setAttribute('data-i18n-skip','');syncExportButton();window.addEventListener('dukelanguagechange',syncExportButton);window.addEventListener('dukelanguageready',syncExportButton);
 async function exportImage(){
  if(exportingImage)return;const a=adapter();if(!a?.ready())return toast(tr('地图尚未加载完成','The map is still loading'));
  exportingImage=true;syncExportButton();let result;
  try{
   await window.DUKEMapSymbols.ready;
   await new Promise(requestAnimationFrame);result=atlas.renderFullMapImage();
   const blob=await new Promise((resolve,reject)=>result.canvas.toBlob(value=>value?resolve(value):reject(Error('PNG encoding failed')),'image/png'));
   const name=window.DUKE_I18N.language==='en'?(result.map==='darkwater'?'Darkwater-Research-Center':result.map==='janus'?'Janus-Illusion':'Suburbs-Illusion'):result.name;
   download(blob,`${name}-${tr('高清全图','Full-map')}-${result.canvas.width}x${result.canvas.height}.png`);
   toast(tr('高清全图已导出','High-resolution full map exported'));
  }catch(error){console.error('Full map export failed',error);toast(tr('图片导出失败，请重试','Image export failed. Please try again'));}
  finally{if(result){result.canvas.width=0;result.canvas.height=0;}exportingImage=false;syncExportButton();}
 }
 function backupOptions(){return {normalize:window.mapSketch?.normalizeSketches,validLayer:darkwaterAtlas.valid,tr};}
 function validateBackup(data){return window.DUKE_MAP_BACKUP.validate(data,backupOptions());}
 function mergedBackup(records){return window.DUKE_MAP_BACKUP.merge(atlas.personal,records,backupOptions());}
 async function readBackup(){try{
  const f=file.files[0];if(!f)return;if(f.size>25*1024*1024)throw Error('文件超过 25 MB，请选择个人记录备份');imported=validateBackup(JSON.parse(await f.text()));
  const preview=mergedBackup(imported),count=preview.markerCount,sketchCount=preview.sketchCount;
  const summary=`新增 ${count} 个标记、${sketchCount} 笔手绘路线；跳过 ${imported.custom.length-count} 个已有标记、${imported.sketches.length-sketchCount} 笔已有路线。`;
  const noun=(n,singular)=>n===1?singular:`${singular}s`,skippedMarkers=imported.custom.length-count,skippedSketches=imported.sketches.length-sketchCount;
  const summaryEn=`Add ${count} ${noun(count,'marker')} and ${sketchCount} ${noun(sketchCount,'drawing')}; skip ${skippedMarkers} existing ${noun(skippedMarkers,'marker')} and ${skippedSketches} existing ${noun(skippedSketches,'drawing')}.`;
  restoreDialog.innerHTML=`<h2>恢复个人记录</h2><p data-i18n-en="${escape(summaryEn)}">${summary}</p><p class="small muted" data-i18n-en="Merge personal markers, notes, visited lists and drawings. Existing records with the same ID are kept. Old backups keep your current drawings. Everything is validated before saving together.">合并个人位置、备注、访问清单和手绘路线；已有同编号记录保留。旧备份不会清除现有手绘路线，整批验证后一次保存。</p><div class="dialog-actions"><button id="map-restore-cancel">取消</button><button id="map-restore-confirm" class="primary-button">合并并保存</button></div>`;
  $('map-restore-cancel').onclick=()=>{imported=null;restoreDialog.close();};
  $('map-restore-confirm').onclick=()=>{
   let previous,merged;
   try{
    if(!imported)return;merged=mergedBackup(imported);previous=structuredClone(atlas.personal);
    for(const key of Object.keys(atlas.personal))delete atlas.personal[key];Object.assign(atlas.personal,merged.next);
    if(!atlas.save())throw Error(tr('保存失败，已保留全部原记录','Saving failed. All existing records have been kept.'));
   }catch(error){
    if(previous){for(const key of Object.keys(atlas.personal))delete atlas.personal[key];Object.assign(atlas.personal,previous);}
    toast(tr(`未恢复：${error.message}`,`Nothing restored: ${error.message}`));return;
   }
   imported=null;restoreDialog.close();window.mapSketch?.onPersonalRestored();atlas.renderFilters();atlas.renderRoutes();atlas.draw();window.nativeMap2D?.draw();sync();
   toast(tr(`已恢复 ${merged.markerCount} 个个人标记、${merged.sketchCount} 笔手绘路线`,`Restored ${merged.markerCount} personal ${noun(merged.markerCount,'marker')} and ${merged.sketchCount} ${noun(merged.sketchCount,'drawing')}.`));
  };restoreDialog.showModal();
 }catch(e){imported=null;toast(tr(`未恢复：${e.message}`,`Nothing restored: ${e.message}`));}finally{file.value='';}}
 function drawNative(ctx,project,state){
  state.personalHits=[];if(!options.showPersonal)return;
  for(const p of ownPoints('native')){if(p.worldPosition.y<state.minY||p.worldPosition.y>state.maxY)continue;const q=project(p.worldPosition);if(q.x<-25||q.y<-25||q.x>state.width+25||q.y>state.height+25)continue;state.personalHits.push({p,x:q.x,y:q.y});
   const color=/^#[\da-f]{6}$/i.test(p.color||'')?p.color:'#ffb65e';ctx.save();ctx.setLineDash([]);ctx.fillStyle='#141923';ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(q.x,q.y,11,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle=color;ctx.font='bold 12px "Microsoft YaHei"';ctx.textAlign='center';if(p.useTypeIcon===true)window.DUKEMapSymbols.drawSymbol(ctx,p,q.x,q.y,8);else ctx.fillText('点',q.x,q.y+4);ctx.font='11px "Microsoft YaHei"';window.DUKE_I18N.canvasLiteral(ctx,()=>{const text=p.label,w=ctx.measureText(text).width;ctx.fillStyle='#10151fed';ctx.fillRect(q.x-w/2-5,q.y+16,w+10,18);ctx.fillStyle='#eef2ff';ctx.fillText(text,q.x,q.y+29);});ctx.restore();
  }
 }
 function destination(a,view,x,y){
  const p=a.unproject(x,y);
  if(view==='native')return Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.max(Math.abs(p.x),Math.abs(p.z))<=100000?p:null;
  return p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1?p:null;
 }
 const attached=new Set();
 function attach(view){
  const a=window.mapToolAdapters?.[view];if(!a||attached.has(view))return;attached.add(view);
  const canvas=a.canvas;
  const intercept=e=>{e.preventDefault();e.stopImmediatePropagation();};
  function capture(e,kind,details={}){
   gesture={kind,adapter:a,pointerId:e.pointerId,x:e.offsetX,y:e.offsetY,...details};
   canvas.setPointerCapture(e.pointerId);intercept(e);
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{
   if(gesture){intercept(e);return;}
   if(e.button===2){capture(e,'rotate',{angle:a.rotation()});return;}
   if(e.button!==0||!a.ready()||e.isPrimary===false)return;
   if(placement||e.shiftKey){
    if(!placement)beginPlacement();capture(e,'place');return;
   }
   if(view!=='source'||atlas.state.map==='darkwater'||window.mapSketch?.activeFor(view))return;
   const point=a.hit(e.offsetX,e.offsetY);
   if(point){
    const anchor=a.project(point);
    capture(e,'drag-marker',{id:point.id,original:snapshot(point),dx:anchor.x-e.offsetX,dy:anchor.y-e.offsetY});
   }
  },true);
  canvas.addEventListener('pointermove',e=>{
   const g=gesture;if(!g||g.adapter!==a||g.pointerId!==e.pointerId)return;
   intercept(e);
   if(g.kind==='rotate'){a.setRotation(g.angle+(e.offsetX-g.x)*Math.PI/360);return;}
   if(Math.hypot(e.offsetX-g.x,e.offsetY-g.y)>(e.pointerType==='touch'?8:5))g.moved=true;
   if(g.kind==='drag-marker'&&g.moved){
    const position=destination(a,view,e.offsetX+g.dx,e.offsetY+g.dy);
    if(position){dragPreview={id:g.id,...position};a.draw();}
    canvas.classList.add('marker-dragging');$('tooltip').hidden=true;
   }
  },true);
  canvas.addEventListener('pointerup',e=>{
   const g=gesture;if(!g||g.adapter!==a||g.pointerId!==e.pointerId)return;
   intercept(e);endGesture();
   if(g.kind==='rotate')return;
   const moved=g.moved||Math.hypot(e.offsetX-g.x,e.offsetY-g.y)>(e.pointerType==='touch'?8:5);
   if(g.kind==='drag-marker'&&!moved){atlas.selectPoint(g.id);return;}
   if(g.kind==='place'&&(moved||placement?.map!==atlas.state.map||placement.view!==source()))return;
   const inside=e.offsetX>=0&&e.offsetY>=0&&e.offsetX<=canvas.clientWidth&&e.offsetY<=canvas.clientHeight;
   const pos=inside&&destination(a,view,e.offsetX+(g.dx||0),e.offsetY+(g.dy||0));
   if(!pos){toast(tr('请在底图范围内选择位置','Choose a position inside the map.'));return;}
   if(g.kind==='drag-marker'||placement.moveId){
    const move=g.kind==='place'?placement:null,original=move?editing:g.original;
    const change=view==='native'?{worldPosition:{...original.worldPosition,x:pos.x,z:pos.z}}:{x:pos.x,y:pos.y};
    withMarkerWrite(()=>{
     if(source()!==view||atlas.state.map!==original.map||(move&&placement!==move))return;
     const error=writeMarker(original,change);
     if(error){if(move)cancelMovePlacement();markerError(error);return;}
     if(move){
      closePlacement();
      // Keep the form, its picker state and pre-edit baseline for unsaved fields.
      if(fieldValues().some((value,i)=>value!==initialFields[i])){
       Object.assign(editing,change);showPosition(editing);feedback.hidden=true;
       dialog.showModal();$('map-marker-name').focus();
      }
     }
     toast(tr('标记位置已更新','Marker position updated.'));
    });
    return;
   }
   if(view==='native')pos.y=Math.round((a.state.minY+a.state.maxY)/2*10)/10;
   edit(freshPoint(view,placement.map,pos),true);
  },true);
  for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{
   if(gesture?.pointerId===e.pointerId&&gesture.adapter===a)endGesture();
  },true);
 }
 $('map-add-marker').onclick=()=>placement?.moveId?cancelMovePlacement():placement?closePlacement():beginPlacement();$('add-point').onclick=()=>{beginPlacement();if(placement)document.body.classList.remove('filters-open');};
 $('map-personal-list').onclick=showList;$('map-clean').onclick=()=>{options.clean=!options.clean;atlas.draw();window.nativeMap2D?.draw();sync();};
 $('map-show-personal').onchange=e=>{options.showPersonal=e.target.checked;atlas.draw();window.nativeMap2D?.draw();sync();};
 $('map-rotate-left').onclick=()=>{const a=adapter();if(a?.ready())a.setRotation(a.rotation()-Math.PI/4);};$('map-rotate-right').onclick=()=>{const a=adapter();if(a?.ready())a.setRotation(a.rotation()+Math.PI/4);};$('map-bearing').onclick=()=>adapter()?.setRotation(0);
 $('map-fullscreen').onclick=toggleFullscreen;$('map-export-image').onclick=exportImage;$('map-export-personal').onclick=()=>download(new Blob([JSON.stringify({schemaVersion:3,exportedAt:new Date().toISOString(),personal:atlas.personal},null,2)],{type:'application/json'}),'DUKE-个人记录.json');
 $('map-import-personal').onclick=()=>file.click();file.onchange=readBackup;
 for(const name of ['atlasmapchange','atlassourcechange'])window.addEventListener(name,()=>{closePlacement();sync();});
 document.addEventListener('fullscreenchange',()=>{sync();requestAnimationFrame(()=>atlas.resize());});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(placement?.moveId){e.preventDefault();cancelMovePlacement();return;}closePlacement();if(workspace.classList.contains('map-expanded')){workspace.classList.remove('map-expanded');sync();atlas.resize();}}});
 function syncLanguage(){kindPicker.language(window.DUKE_I18N?.language==='en');sync();}
 for(const name of ['dukelanguagechange','dukelanguageready'])window.addEventListener(name,syncLanguage);
 kindPicker.language(window.DUKE_I18N?.language==='en');
 window.mapTools={get dragPreview(){return dragPreview},get clean(){return options.clean},get showPersonal(){return options.showPersonal},sync,edit,attach,drawNative,validateBackup,cancelPlacement:closePlacement};attach('source');attach('native');sync();
})();
