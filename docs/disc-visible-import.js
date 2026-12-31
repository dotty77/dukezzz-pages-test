import {sharedTabFrame,screenshotFrame} from './visible-frame.js?v=20261230-os-1';
import {parseVisibleDiscs} from './disc-equipment-paste.js?v=20261231-graduation-1';
import {formatProperty} from './disc-planner-core.js?v=20261231-graduation-1';

const cnGuide='https://act.mihoyo.com/zzz/gt/character-builder-h/index.html';
const globalGuide='https://act.hoyolab.com/zzz/gt/character-builder-h/index.html';
const slots=[1,2,3,4,5,6];
const english=()=>globalThis.DUKE_I18N?.language==='en';
const tr=(zh,en)=>english()?en:zh;
function node(tag,content=''){const e=document.createElement(tag);e.textContent=content;return e;}
function button(label,click){const e=node('button',label);e.type='button';e.onclick=click;return e;}
function option(value,label){const e=node('option',label);e.value=value;return e;}
function field(label,control){const e=node('label',label);e.append(control);return e;}
function link(url,label){const e=node('a',label);e.href=url;e.target='_blank';e.rel='noopener noreferrer';return e;}
const linesOf=text=>text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
const localName=value=>(english()?value?.nameEn:null)||value?.name||'';

export function mountVisibleDiscImport(host,{data,equipment,agents,getAgentId,onApply}){
  if(!host)return;
  const launch=button('',open);launch.dataset.discVisibleOpen='';
  const label=node('span','读取本人角色的驱动盘（含未展示）');label.dataset.i18nEn='Read your agent’s discs, including off-showcase builds';
  launch.append(label);launch.className='primary-button';host.replaceChildren(launch);
  function open(){
    let plannerId=String(getAgentId()),target=Object.hasOwn(agents,plannerId)?plannerId:'';
    let rows=[],reading=null,validated=null;
    const dialog=node('dialog');dialog.className='disc-visible-dialog';dialog.dataset.discVisibleDialog='';dialog.dataset.i18nSkip='';
    const title=node('h2',tr('读取驱动盘','Read Drive Discs'));title.id='disc-visible-title';dialog.setAttribute('aria-labelledby',title.id);
    const dismiss=button(tr('关闭','Close'),()=>dialog.close());dismiss.dataset.discVisibleClose='';
    const head=node('header');head.append(title,dismiss);
    const agent=node('select');agent.dataset.discVisibleAgent='';
    if(!target)agent.append(option('',tr('选择代理人','Select an agent')));
    for(const [id,a] of Object.entries(agents))if(Object.hasOwn(data.agents,id))agent.append(option(id,localName(a)||id));
    agent.value=target;
    const language=node('select');language.dataset.discVisibleLang='';
    language.append(option('zh','中文'),option('en','English'));language.value=english()?'en':'zh';
    const settings=node('div');settings.className='disc-visible-settings';
    settings.append(field(tr('导入到代理人','Apply to agent'),agent),field(tr('官网页面语言','Official page language'),language));
    const china=link(cnGuide,tr('米游社养成指南 ↗','Miyoushe builder ↗'));
    const global=link(globalGuide,tr('HoYoLAB 养成指南 ↗','HoYoLAB builder ↗'));
    const guides=node('div');guides.className='disc-visible-links';guides.append(china,global);
    function setGuide(){
      global.href=globalGuide+'?lang='+(language.value==='en'?'en-us':'zh-cn')+'#/';
    }
    setGuide();
    language.onchange=()=>{if(reading){cancel();message(tr('已切换识别语言。','Recognition language changed.'));}setGuide();};
    china.addEventListener('click',()=>{if(language.value!=='zh'){language.value='zh';language.onchange();}});
    const guide=node('p',tr('在养成指南选中该代理人，展开驱动盘详情。一屏放不下六张时，在盘卡列表内滚动分次读取，让每张盘的号位、套装、等级和全部词条同屏。','Select the agent and open their Drive Disc details in the builder. If all six do not fit, scroll inside the disc list and read it in parts. Keep each card’s slot, set, level and all stats together.'));
    const controls=node('div');controls.className='disc-visible-actions';
    const share=button(tr('读取标签页','Read a tab'),()=>read([sharedTabFrame]));share.dataset.discVisibleShare='';
    share.hidden=typeof navigator.mediaDevices?.getDisplayMedia!=='function';
    const files=node('input');files.type='file';files.hidden=true;files.multiple=true;files.accept='image/png,image/jpeg,image/webp';files.dataset.discVisibleFile='';
    const choose=button(tr('选择截图','Choose screenshots'),()=>files.click());choose.dataset.discVisibleChoose='';
    files.onchange=()=>{const images=Array.from(files.files);files.value='';if(images.length)readFiles(images);};
    function readFiles(images){
      if(images.length>6){cancel();message(tr('每次最多选择六张原图。','Choose up to six original screenshots at a time.'));return;}
      read(images.map(image=>signal=>screenshotFrame(image,signal)));
    }
    dialog.addEventListener('paste',event=>{
      const images=Array.from(event.clipboardData?.files||[]);
      if(images.length){event.preventDefault();readFiles(images);}
    });
    const stop=button(tr('取消读取','Cancel reading'),()=>{cancel();message(tr('已取消读取。','Reading cancelled.'));});
    stop.hidden=true;stop.dataset.discVisibleStop='';controls.append(share,choose,files,stop);
    const help=node('small',share.hidden?tr('也可粘贴截图。图像仅在本机识别。','You can also paste screenshots. Images are processed on this device.'):
      tr('也可粘贴截图。共享仅取一帧，随即结束。图像仅在本机识别。','You can also paste screenshots. Sharing ends after one frame. Images are processed on this device.'));
    const status=node('p');status.dataset.discVisibleStatus='';status.setAttribute('role','status');
    const progress=node('p');progress.dataset.discVisibleProgress='';
    const edit=node('details');edit.dataset.discVisibleEdit='';
    const editHead=node('summary',tr('核对或修正识别文字','Review or correct recognized text'));
    const editors=node('div');edit.append(editHead,editors);edit.hidden=true;
    const empty=node('div');empty.className='disc-visible-empty';
    const emptySlot=node('select');emptySlot.setAttribute('aria-label',tr('需补录的号位','Missing slot'));emptySlot.dataset.discVisibleEmptySlot='';
    const addEmpty=button(tr('标记该号位未装备','Mark as unequipped'),()=>{
      const slot=Number(emptySlot.value);if(!slots.includes(slot)||rows.some(r=>r.slot===slot))return;
      if(reading)cancel();rows.push({slot,text:'空',edited:true});renderRows();message('');
    });addEmpty.dataset.discVisibleEmpty='';
    const manual=button(tr('手动补录','Enter card text'),()=>{
      const slot=Number(emptySlot.value);if(!slots.includes(slot)||rows.some(r=>r.slot===slot))return;
      if(reading)cancel();rows.push({slot,text:'',edited:true});renderRows();edit.open=true;editors.lastElementChild.querySelector('textarea').focus();message('');
    });
    empty.append(emptySlot,manual,addEmpty);
    const fillMissing=node('details');fillMissing.dataset.discVisibleMissing='';
    fillMissing.append(node('summary',tr('补录缺失号位','Fill a missing slot')),empty);
    const preview=node('div');preview.className='disc-visible-preview';preview.dataset.discVisiblePreview='';
    const confirm=button('',()=>{
      if(!validated||reading||!target)return;
      if(String(getAgentId())!==plannerId){
        plannerId=String(getAgentId());message(tr('规划器当前角色已变更，请再核对目标角色后采用。','The active planner agent changed. Review the target agent before applying.'));return;
      }
      try{onApply(validated,target);dialog.close();}catch(error){message(error.message||tr('采用失败，请重新核对。','Could not apply the discs. Review the data and retry.'));}
    });
    confirm.dataset.discVisibleApply='';confirm.className='primary-button';
    dialog.append(head,settings,guides,guide,controls,help,status,progress,edit,fillMissing,preview,confirm);
    function message(s){status.textContent=s;}
    function cancel(){reading?.abort();reading=null;stop.hidden=true;update();}
    agent.onchange=()=>{
      if(agent.value===target)return;
      if(rows.length&&!window.confirm(tr('切换目标角色会清空本次识别的驱动盘。继续切换？','Switching agents clears these captured discs. Continue?'))){agent.value=target;return;}
      cancel();target=agent.value;rows=[];renderRows();message('');
    };
    function parsedCard(slot,text){
      const cards=slots.map(s=>s===slot?linesOf(text):['空']);
      try{return JSON.stringify(parseVisibleDiscs({cards},data,equipment).discs[slot-1]);}catch{return null;}
    }
    function addCard(card){
      const text=Array.isArray(card.lines)?card.lines.map(x=>String(x).trim()).filter(Boolean).join('\n'):'';
      if(!text)return false;
      const slot=slots.includes(card.slot)?card.slot:null,previous=slot?rows.filter(r=>r.slot===slot):[];
      if(previous.some(r=>r.text===text))return false;
      if(previous.length){
        const next=parsedCard(slot,text);
        for(const prior of previous){
          const old=parsedCard(slot,prior.text);
          if(old&&(old===next||!next&&prior.text.startsWith(text+'\n')))return false;
          if(next&&!old&&!prior.edited&&text.startsWith(prior.text+'\n')){prior.text=text;return true;}
        }
      }
      if(rows.length>=24)throw Error(tr('请先移除重复的识别结果。','Remove duplicate results before adding more.'));
      rows.push({slot,text});return true;
    }
    async function read(frames){
      if(!target){message(tr('请先选择导入到哪位代理人。','Select the target agent first.'));return;}
      cancel();const controller=new AbortController();reading=controller;stop.hidden=false;update();
      let readCards=0,errors=[];
      try{
        for(const [i,frame] of frames.entries()){
          let canvas;
          try{
            message(frame===sharedTabFrame?tr('请选择含驱动盘详情的官方标签页。','Choose the official tab showing the disc details.'):
              tr(`正在读取第 ${i+1}/${frames.length} 张截图…`,`Reading screenshot ${i+1} of ${frames.length}…`));
            canvas=await frame(controller.signal);controller.signal.throwIfAborted();
            message(tr('正在本机识别驱动盘…','Reading the discs on this device…'));
            const {readDiscCards}=await import('./disc-visible-vision.js?v=20261231-graduation-1');
            controller.signal.throwIfAborted();
            const cards=await readDiscCards(canvas,{lang:language.value,signal:controller.signal,data,equipment});controller.signal.throwIfAborted();
            if(!dialog.open)return;
            for(const card of cards)if(addCard(card))readCards++;
            renderRows();
          }catch(error){
            if(controller.signal.aborted||!dialog.open)return;
            errors.push(error?.name==='NotAllowedError'?tr('未获得标签页画面，可重试或选择截图。','No tab was shared. Try again or choose a screenshot.'):
              error?.message||tr('这张图片未能读取。','This image could not be read.'));
          }finally{if(canvas)canvas.width=canvas.height=0;}
        }
        if(errors.length)message(errors.join(' '));
        else message(readCards?'':tr('未发现新的盘卡。请将单张盘的全部词条截清楚再读。','No new disc cards found. Try a clear screenshot showing a full disc card.'));
      }finally{if(reading===controller){reading=null;stop.hidden=true;update();}}
    }
    function renderRows(){
      edit.hidden=rows.length===0;editors.replaceChildren();
      for(const row of rows){
        const item=node('div');item.className='disc-visible-editor';
        const slot=node('select');slot.setAttribute('aria-label',tr('驱动盘号位','Disc slot'));
        slot.append(option('',tr('选择号位','Choose slot')),...slots.map(n=>option(n,tr(n+' 号位','Slot '+n))));
        slot.value=row.slot??'';slot.onchange=()=>{if(reading)cancel();row.edited=true;row.slot=Number(slot.value)||null;renderRows();};
        const area=node('textarea');area.rows=Math.min(5,Math.max(2,linesOf(row.text).length));area.maxLength=4000;area.value=row.text;area.setAttribute('aria-label',tr('识别文字','Recognized text'));
        area.oninput=()=>{if(reading)cancel();row.edited=true;row.text=area.value;update();};
        const actions=node('div');
        if(row.slot&&rows.filter(r=>r.slot===row.slot).length>1){
          actions.append(button(tr('保留这份','Use this one'),()=>{if(reading)cancel();rows=rows.filter(r=>r.slot!==row.slot||r===row);renderRows();}));
        }
        actions.append(button(tr('移除','Remove'),()=>{if(reading)cancel();rows=rows.filter(r=>r!==row);renderRows();}));
        item.append(slot,actions,area);editors.append(item);
      }
      update();
    }
    function update(){
      validated=null;preview.replaceChildren();
      const missing=slots.filter(s=>!rows.some(r=>r.slot===s));
      const duplicate=slots.filter(s=>rows.filter(r=>r.slot===s).length>1);
      const unassigned=rows.some(r=>!r.slot);
      const notes=[];
      if(missing.length)notes.push(tr('缺 '+missing.join('、')+' 号位','Missing slots '+missing.join(', ')));
      if(duplicate.length)notes.push(tr(duplicate.join('、')+' 号位有不同结果，请在下方选留一份','Conflicting results for '+duplicate.join(', ')+'. Keep one entry for each slot below.'));
      if(unassigned)notes.push(tr('请为未确定的盘选择号位','Assign a slot to each unidentified card'));
      if(duplicate.length||unassigned)edit.open=true;
      if(!missing.length&&!duplicate.length&&!unassigned){
        try{
          const cards=slots.map(s=>linesOf(rows.find(r=>r.slot===s).text));
          const parsed=parseVisibleDiscs({cards},data,equipment).discs;
          preview.replaceChildren(...parsed.map(discSummary));validated=parsed;
        }catch(error){notes.push(error.message);edit.open=true;}
      }
      progress.hidden=!rows.length;progress.textContent=notes.join(' · ')||tr('六个号位已核对，请确认配装。','All six slots are ready for review.');
      fillMissing.hidden=!missing.length;const old=emptySlot.value;
      emptySlot.replaceChildren(...missing.map(n=>option(n,tr(n+' 号位','Slot '+n))));if(missing.includes(Number(old)))emptySlot.value=old;
      confirm.hidden=!validated;confirm.disabled=!validated||!!reading||!target;
      confirm.textContent=tr('采用到','Apply discs to ')+localName(agents[target]);
    }
    function discSummary(d){
      const item=node('section');const set=equipment.discs[d.setId];
      item.append(node('strong',tr(d.slot+' 号 · ','Slot '+d.slot+' · ')+(d.absent?tr('未装备','Unequipped'):localName(set)+' · Lv.'+d.level)));
      if(d.absent)return item;
      const prop=id=>{const p=data.properties[id];return localName(p)&&((english()&&!p.nameEn?globalThis.DUKE_I18N?.t(p.name):localName(p))||p.name);};
      const main=Math.floor(data.mainBases[d.slot][d.mainId]*(10000+data.discLevels['4:'+d.level])/10000);
      item.append(node('p',tr('主词条 · ','Main · ')+prop(d.mainId)+' '+formatProperty(d.mainId,main,data)));
      item.append(node('small',d.subs.map(s=>prop(s.id)+' '+formatProperty(s.id,data.subBases[s.id]*s.rolls,data)).join(' · ')));
      return item;
    }
    const end=()=>{reading?.abort();if(dialog.open)dialog.close();};
    window.addEventListener('pagehide',end);
    dialog.addEventListener('close',()=>{reading?.abort();rows=[];validated=null;window.removeEventListener('pagehide',end);dialog.remove();if(launch.isConnected)launch.focus({preventScroll:true});},{once:true});
    update();document.body.append(dialog);dialog.showModal();
  }
}
