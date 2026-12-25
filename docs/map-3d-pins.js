import {withSketchWrite} from './map-sketch-data.js?v=20261210-map-update-1';
import {createMinimapProjection} from './map-3d-minimap-data.js?v=20261202-darkwater';

const store='bagel-atlas-local-v1';
const read=()=>{
  const data=JSON.parse(localStorage.getItem(store)||'{}');
  if(!data || typeof data!=='object' || Array.isArray(data) ||
     (data.custom!=null && !Array.isArray(data.custom))) throw Error('Invalid atlas data');
  return data;
};
const make=(tag,cls,text)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text)el.textContent=text;
  if(tag==='button')el.type='button';
  return el;
};
const colour=value=>/^#[0-9a-f]{6}$/i.test(value)?value:'#ffb94e';
const snapshot=(data,item)=>JSON.stringify([item,data.notes?.[item.id]??item.note??'']);

export function createPins({cs,map,roam,translate:t,points,refresh,pauseForTravel,resumeLook,visit,toast}) {
  const $=id=>document.getElementById(id);
  const projection=createMinimapProjection(cs);
  const tools=make('div','pin-tools');
  tools.hidden=true;
  const add=make('button','pin-add'),list=make('button','pin-list');
  add.id='roam-add-pin';list.id='roam-pins';
  add.setAttribute('aria-keyshortcuts','P');
  for(const el of [add,list])el.setAttribute('aria-haspopup','dialog');
  tools.append(add,list);
  const compact=matchMedia('(max-width:720px),(any-pointer:coarse),(max-height:540px)');
  function dock(){
    if(compact.matches)$('roam-status').after(tools);
    else document.querySelector('.stage-top').append(tools);
  }
  dock();compact.addEventListener('change',dock);
  const dialog=make('dialog','pin-dialog');
  dialog.id='roam-pin-dialog';dialog.setAttribute('aria-labelledby','pin-title');
  document.body.append(dialog);
  const body=make('div','pin-body'),head=make('header'),heading=make('h2'),close=make('button','pin-close','×');
  const error=make('p','pin-error');error.setAttribute('role','alert');heading.id='pin-title';
  head.append(heading,close);dialog.append(head,body,error);
  let editing=false,version=0,hasChanges=null;
  function personal(){return points().filter(p=>p.personal);}
  function sync(){
    tools.hidden=!roam.active;
    if(!roam.active && dialog.open)dismiss();
    add.textContent=t('＋ 标点','＋ Pin');
    add.title=t('在当前位置标点 (P)','Pin my position (P)');
    list.textContent=t('我的标记','My pins')+' '+personal().length;
    list.title=cs.id?t('当前分图的个人标记','Personal pins on this section'):t('当前地图的个人标记','Personal pins on this map');
    close.ariaLabel=t('关闭','Close');
  }
  function dismiss(){
    version++;
    hasChanges=null;
    dialog.close();
    roam.setPaused(false);
  }
  function requestDismiss(){
    if(!hasChanges?.() || window.confirm(t('放弃对这个标记的未保存修改吗？','Discard unsaved changes to this pin?')))dismiss();
  }
  function open(title,edit=false){
    hasChanges=null;
    version++;
    if(!dialog.open){
      pauseForTravel();
      dialog.showModal();
    }
    editing=edit;
    heading.textContent=title;
    body.replaceChildren();error.textContent='';
  }
  function message(){return t('保存失败，请检查浏览器能否使用本地存储。','Could not save. Check browser storage permissions and free space.');}
  async function commit(item,expected,remove=false){
    const token=version;
    try{
      const done=await withSketchWrite(()=>{
        if(!dialog.open || token!==version)return false;
        const data=read(),all=data.custom??=[];
        const index=all.findIndex(entry=>entry.id===item.id);
        if((index<0?null:snapshot(data,all[index]))!==expected){
          error.textContent=t('这个标记已在别处更改。请复制要保留的内容，再重新打开。','This pin changed elsewhere. Copy your edits and reopen it.');
          return false;
        }
        if(remove){
          all.splice(index,1);
          if(data.notes)delete data.notes[item.id];
          if(data.observations)delete data.observations[item.id];
          if(Array.isArray(data.routes?.[map]))data.routes[map]=data.routes[map].filter(v=>v!==item.id);
        }else{
          if(index<0)all.push(item);else all[index]=item;
          (data.notes??={})[item.id]=item.note;
        }
        localStorage.setItem(store,JSON.stringify(data));
        return true;
      });
      if(!done)return;
      dismiss();
      refresh(!remove && expected===null ? item.id:null);
      toast(remove?t('已删除标记','Pin deleted'):t('已保存到探索地图','Saved to exploration map'));
    }catch{error.textContent=message();}
  }
  function locationLine(pos){
    const wrapper=make('div','pin-coordinates');
    if(!pos)return wrapper;
    const xyz=pos.map(n=>n.toFixed(2)).join(', ');
    const output=make('code','',xyz),copy=make('button','',t('复制坐标','Copy XYZ'));
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(xyz);copy.textContent=t('已复制','Copied');}
      catch{
        const range=document.createRange();range.selectNodeContents(output);
        const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
        error.textContent=t('已选中坐标，请手动复制。','Coordinates selected. Copy them manually.');
      }
    };
    wrapper.append(output,copy);return wrapper;
  }
  function editor(item,expected,pos){
    const isNew=expected===null;
    open(isNew?t('添加标记','Add pin'):t('编辑标记','Edit pin'),true);
    const form=make('form'),fields=make('div','pin-fields'),name=make('input'),color=make('input'),note=make('textarea');
    function field(node,label){
      const wrap=make('label','',label);wrap.append(node);return wrap;
    }
    name.name='label';name.required=true;name.maxLength=80;name.value=item.label||'';
    color.name='color';color.type='color';color.value=colour(item.color);
    note.name='note';note.rows=3;note.value=item.note||'';
    const initial=[name.value,color.value,note.value];
    hasChanges=()=>name.value!==initial[0] || color.value!==initial[1] || note.value!==initial[2];
    fields.append(field(name,t('名称','Name')),field(color,t('颜色','Color')));
    const actions=make('div','pin-actions');
    const cancel=make('button','',t('取消','Cancel')),save=make('button','pin-primary',t('保存','Save'));
    save.type='submit';cancel.onclick=requestDismiss;
    if(!isNew){
      const remove=make('button','pin-remove',t('删除','Delete'));
      remove.onclick=()=>{
        if(remove.dataset.confirm)return void commit(item,expected,true);
        remove.dataset.confirm='yes';
        remove.textContent=t('确认删除','Confirm');
        error.textContent=t('删除后，探索地图上的同一标记也会移除。','This also removes the pin on the exploration map.');
      };
      actions.append(remove);
    }
    actions.append(cancel,save);
    form.append(fields,field(note,t('备注','Note')),locationLine(pos),actions);
    body.append(form);
    form.onsubmit=e=>{
      e.preventDefault();
      if(!name.value.trim()){name.focus();return;}
      void commit({...item,label:name.value.trim(),note:note.value.trim(),color:color.value},expected);
    };
    name.focus();name.select();
  }
  function create(pos){
    if(!roam.active || dialog.open || !pos)return;
    const [x,h,z]=pos,{x:u,y:v}=projection.project(x,z);
    const px=u/projection.width,py=v/projection.height;
    if(![px,py].every(n=>n>=0&&n<=1) || !Number.isFinite(h) || h<cs.minY-2 || h>cs.maxY+4)
      return toast(t('请在当前地图范围内标点。','Choose a spot on this map.'));
    try{
      const data=read(),used=new Set((data.custom||[]).map(p=>p.label));
      let n=1;const prefix=t('标记 ','Pin ');
      while(used.has(prefix+n))n++;
      editor({id:'U-'+crypto.randomUUID(),map,layer:cs.id,personal:true,status:'unknown',
        type:'custom',useTypeIcon:true,floors:[],floorEvidence:'user',coordinateSpace:'source-image-normalized',
        x:px,y:py,roamAnchor:{layer:cs.id,x:px,y:py,height:h},label:prefix+n,note:'',color:'#ffb94e'},null,pos);
    }catch{toast(message());}
  }
  function edit(point){
    try{
      const data=read(),item=data.custom?.find(p=>p.id===point.sourceId&&(!cs.id||p.layer===cs.id)&&p.map===map);
      if(!item){refresh();return;}
      editor({...item,note:data.notes?.[item.id]??item.note},snapshot(data,item),point.position);
    }catch{toast(message());}
  }
  function browse(){
    open(t('本图标记',cs.id?'Pins on this section':'Pins on this map'));
    const pins=personal();
    if(!pins.length)body.append(make('p','pin-empty',t('在脚下添加标记，或按住 Alt 点击场景表面。','Pin your location or Alt-click a surface.')));
    for(const point of pins){
      const row=make('div','pin-record'),name=make('strong','',point.name),text=make('div');
      name.style.setProperty('--pin-color',colour(point.color));text.append(name);
      if(point.note)text.append(make('small','',point.note));
      const go=make('button','',t('前往','Go')),change=make('button','',t('编辑','Edit'));
      go.disabled=!point.position;
      go.onclick=()=>{
        if(visit(point)){dismiss();resumeLook();}
        else error.textContent=t('这里没有可站立的地面。','No walkable ground near this pin.');
      };
      change.onclick=()=>edit(point);
      row.append(text,go,change);body.append(row);
    }
    const here=make('button','pin-primary pin-here',t('标记当前位置','Pin my position'));
    here.onclick=()=>{dismiss();create(roam.getState().position);};body.append(here);
  }
  dialog.oncancel=e=>{e.preventDefault();requestDismiss();};
  close.onclick=requestDismiss;
  add.onclick=()=>create(roam.getState().position);
  list.onclick=browse;
  sync();
  function dispose(){
    version++;
    compact.removeEventListener('change',dock);
    dialog.remove();tools.remove();
  }
  return {create,edit,sync,dismiss:requestDismiss,dispose,get visible(){return dialog.open;},
    changed(){sync();if(dialog.open&&!editing)browse();}};
}
