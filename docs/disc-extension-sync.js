import {createAgentPicker} from './sync-agent-picker.js?v=20261107-agent-picker-1';

const guides = {
  cn: {
    origin:'https://act.mihoyo.com', channel:'duke-miyoushe-web-sync-v1', source:'miyoushe',
    regions:['prod_gf_cn','prod_qd_cn'], field:'mys-web-sync', title:['米游社同步','Miyoushe sync'],
  },
  global: {
    origin:'https://act.hoyolab.com', channel:'duke-hoyolab-sync-v1', source:'hoyolab',
    regions:['prod_gf_us','prod_gf_eu','prod_gf_jp','prod_gf_sg'], field:'hoyolab-sync', title:['HoYoLAB 同步','HoYoLAB sync'],
  },
};
const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),value=>value.toString(16).padStart(2,'0')).join('');
const identifier=value=>(typeof value==='string'||(typeof value==='number'&&Number.isSafeInteger(value)))&&/^[1-9]\d{0,9}$/.test(String(value));

// Equipment travels between the two browser windows; this receiver reads no credentials.
export function mountExtensionSync(root,server,{getAgentId,getAgentName=()=>'',onImport,planSnapshot,useSyncGuide,report}){
  if(!root||!Object.hasOwn(guides,server))return ()=>{};
  const guide=guides[server],cn=server==='cn';
  const {origin:OFFICIAL_ORIGIN,channel:CHANNEL}=guide;
  const githubTest=location.origin==='https://dotty77.github.io'&&location.pathname==='/dukezzz-pages-test/disc-planner.html';
  const knownOrigin=['https://dukezzz.com', 'https://www.dukezzz.com'].includes(location.origin);
  if(!githubTest&&(!knownOrigin||!['/disc-planner','/disc-planner.html'].includes(location.pathname)))return ()=>{};
  const targetBase=githubTest?'https://dotty77.github.io/dukezzz-pages-test/':location.origin+'/';
  let nonce='',sourceWindow=null,openedOfficial=null,intent=null;
  let state='idle',pending=null,handshakeId='',connected=false,accounts=[],agents=[],uid='',agentId='',loadingAgents=false;
  let following=false;
  const session={switchAgent,cancel:plannerChanged};
  function activate(){
    following=false;
    useSyncGuide(session);
  }
  let readyTimer=0,requestTimer=0,idleTimer=0,openingTimer=0,disposed=false;
  const node=(tag,cls='')=>{const n=document.createElement(tag);n.className=cls;return n;};
  const text=(n,zh,en)=>{n.textContent=zh;n.dataset.i18nEn=en;return n;};
  const label=(tag,zh,en,cls='')=>text(node(tag,cls),zh,en);
  const button=(zh,en,handler,cls='')=>{const n=label('button',zh,en,cls);n.type='button';n.onclick=handler;return n;};
  const heading=node('div','hoyolab-sync-head'),title=node('div'),actions=node('div','hoyolab-sync-actions');
  title.append(label('h2',...guide.title));
  const retry=button('重新连接','Reconnect',connect);retry.dataset.action='reconnect';
  const disconnect=button('断开连接','Disconnect',()=>endConnection('manual'));disconnect.dataset.action='disconnect';actions.append(retry,disconnect);heading.append(title,actions);
  // Both installed extension versions need this DOM hook to reuse the exact guide window.
  const launcher=node('div','duke-sync-launcher hoyolab-sync-setup');
  launcher.hidden=true;
  const official=node('a');
  official.href=OFFICIAL_ORIGIN+'/zzz/gt/character-builder-h/index.html'+(cn?'':'?lang=en-us#/');
  official.dataset.action='open-official';
  launcher.append(official);

  const install=node('div','duke-extension-install');
  const bar=node('div','duke-install-bar'),intro=node('div');
  intro.append(label('strong','安装 DUKE 配装同步助手','Install DUKE Sync'),
    label('p','电脑端 Chrome 或 Edge 安装一次，两服都能用。','Install once in desktop Chrome or Edge for both servers.'));
  const download=label('a','下载同步助手','Download extension','duke-install-download');
  download.href='duke-sync.zip?v=0.2.1';
  download.download='duke-sync.zip';
  bar.append(intro,download);
  const help=node('details'),steps=node('ol');
  help.append(label('summary','安装步骤','Installation steps'));
  const isEdge=/Edg\//.test(navigator.userAgent);
  const browser=isEdge?'Edge':'Chrome',manager=isEdge?'edge://extensions/':'chrome://extensions/';
  const address=node('li'),code=node('code');
  code.textContent=manager;
  const copy=button('复制地址','Copy address',async()=>{
    try{
      await navigator.clipboard.writeText(manager);
      text(copy,'已复制','Copied');
    }catch{
      const range=document.createRange();range.selectNodeContents(code);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      text(copy,'请手动复制','Copy manually');
    }
  },'duke-install-copy');
  address.append(label('span','在 '+browser+' 地址栏打开 ','In '+browser+', open '),code,copy);
  steps.append(
    label('li','解压下载的 duke-sync.zip，保留解压后的文件夹。','Extract duke-sync.zip and keep the extracted folder.'),
    address,
    label('li','开启「开发者模式」，点击「加载已解压的扩展程序」。','Turn on Developer mode, then click Load unpacked.'),
    label('li','选择能看到 manifest.json 的文件夹，按提示确认权限。','Select the folder containing manifest.json and review the permissions.'),
    label('li','回到本页刷新一次，点击「同步当前角色」。','Refresh this page, then click Sync current agent.')
  );
  help.append(steps);
  install.append(bar,help);
  download.addEventListener('click',()=>{help.open=true;});
  const unchanged=()=>intent&&intent.until>Date.now()&&intent.build===planSnapshot();
  const keepEdits=()=>say('配装已修改，已保留你的编辑。需要更新时请点击同步配装。','Your edits were kept. Choose Sync equipment to update this build.');
  official.onclick=event=>{
    event.preventDefault();
    if(disposed||official.dataset.dukeLaunch!=='1'||!navigator.userActivation.isActive||!root.querySelector('.duke-ext'))return;
    if(sourceWindow)send({type:'disconnect',requestId:randomId()});
    stopTimers();
    sourceWindow=null;nonce='';connected=false;
    intent={build:planSnapshot(),until:Date.now()+90000,waiting:true};
    state='opening';paint();
    try{
      if(openedOfficial&&!openedOfficial.closed)openedOfficial.focus();
      else openedOfficial=window.open(official.href,'_blank');
    }catch{openedOfficial=null;}
    if(!openedOfficial){
      intent=null;state='idle';paint();
      say('请允许弹出官方页面后重试。','Allow the official page to open, then try again.');
      return;
    }
    activate();
    say('正在打开官方指南…','Opening the official guide…');
    requestTimer=setTimeout(timeout,30000);
    const start=Date.now();
    let warned=false;
    openingTimer=setInterval(()=>{
      if(!openedOfficial||openedOfficial.closed){openingFailed('closed');return;}
      if(Date.now()-start>=30000){timeout();return;}
      if(!warned&&Date.now()-start>=6000){
        warned=true;
        say('还在等待官方指南。若页面白屏，请检查网络，关闭指南后重试。','Still waiting for the guide. If it stays blank, check your network, close the guide and retry.');
        suggestUpdate();
      }
    },500);
  };
  const privacy=label('p','登录与验证由你在官方页面完成；密码、Cookie 和登录凭据不传给本站，仅同步所选角色的配装。闲置 10 分钟后断开。','Sign-in and verification stay on the official page. DUKE receives no password, cookies, or sign-in credentials, and syncs only the selected agent’s equipment. The connection ends after 10 idle minutes.','hoyolab-sync-privacy');
  const fields=node('div','hoyolab-sync-fields'),accountField=node('div'),agentField=node('div');
  const accountLabel=label('label','游戏账号','Game account'),agentLabel=label('label','代理人','Agent'),accountSelect=node('select');
  const picker=createAgentPicker({id:guide.field+'-agent',getAgentName,onChange:value=>{
    agentId=value;
    if(agentId){activate();loadEquipment();}
    else{clearPending();paint();}
  }});
  accountSelect.id=guide.field+'-account';accountLabel.htmlFor=accountSelect.id;agentLabel.htmlFor=picker.input.id;accountField.append(accountLabel,accountSelect);agentField.append(agentLabel,picker.element);
  const sync=button('同步配装','Sync equipment',()=>{activate();if(agents.length)loadEquipment();else loadAgents();},'primary-button');sync.dataset.action='sync';fields.append(accountField,agentField,sync);
  const status=node('p','hoyolab-sync-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');root.replaceChildren(heading,launcher,install,privacy,fields,status);
  const say=(zh,en)=>{
    status.replaceChildren(label('span',zh,en));
    if(following)report(zh,en);
  };
  function suggestUpdate(){
    const installed=root.querySelector('.duke-ext');
    if(cn||!installed||installed.dataset.syncVersion)return;
    const link=label('a','下载新版同步助手','Download the updated extension');
    link.href=download.href;link.download=download.download;
    status.append(node('br'),link,label('span','。解压到原扩展目录，在扩展管理页点「重新加载」，再刷新规划器。',' · Extract into the existing folder, reload the extension, then refresh the planner.'));
  }
  function openingFailed(reason){
    if(disposed||state!=='opening')return;
    stopTimers();intent=null;state='timeout';paint();
    const messages={
      closed:['官方指南已关闭，配装已保留。可重新同步。','Guide closed. Your build is kept. You can try again.'],
      changed:['官方指南已关闭或离开原页面。请关闭旧指南后重试。','The guide closed or changed pages. Close the old guide and retry.'],
      ambiguous:['打开了多个官方指南。请关闭重复标签后重试。','Multiple guides are open. Close duplicate tabs and retry.'],
      unavailable:['无法连接官方指南。请检查同步助手的网站访问权限，再刷新规划器。','Could not connect to the guide. Check extension site access, then refresh the planner.'],
      not_found:['未找到对应的官方指南。请检查弹窗与网络，关闭旧指南后重试。','Guide not found. Check pop-ups and your network, close the old guide and retry.']
    };
    say(...(messages[reason]||['等待官方指南超时。若页面白屏，请检查网络，关闭指南后重试。原配装已保留。','Guide timed out. If it stays blank, check your network, close the guide and retry. Your build is kept.']));
    if(reason!=='closed'&&reason!=='ambiguous')suggestUpdate();
  }
  // These status hints carry no account information and never authorize an import.
  official.addEventListener('duke-sync-phase',()=>{
    if(disposed||state!=='opening')return;
    const phase=official.dataset.syncPhase;
    if(phase==='guide')say('已打开官方指南，正在等待连接…','Guide opened. Waiting for a connection…');
    else if(['changed','timeout','not_found','ambiguous','unavailable','disconnected'].includes(phase))openingFailed(phase);
  });
  function paint(){
    root.dataset.state=state;root.setAttribute('aria-busy',String(state==='opening'||Boolean(pending)));
    retry.hidden=!['error','timeout'].includes(state)||!nonce||!sourceWindow||sourceWindow.closed;
    const opening=state==='opening'&&Boolean(root.querySelector('.duke-ext[data-sync-version]'));
    text(disconnect,opening?'取消连接':'断开连接',opening?'Cancel connection':'Disconnect');
    disconnect.hidden=!opening&&(!['connecting','ready','error'].includes(state)||!nonce||!sourceWindow);
    fields.hidden=state!=='ready';accountSelect.disabled=state!=='ready'||Boolean(pending)||accounts.length<2;picker.setDisabled(state!=='ready'||Boolean(pending)||loadingAgents||!agents.length);
    text(sync,agents.length?'同步配装':'重试读取',agents.length?'Sync equipment':'Retry roster');sync.disabled=Boolean(pending)||!uid||(!agentId&&agents.length>0);
  }
  function clearPending(){clearTimeout(requestTimer);requestTimer=0;pending=null;}
  function stopTimers(){clearInterval(openingTimer);openingTimer=0;clearTimeout(readyTimer);clearTimeout(idleTimer);readyTimer=0;idleTimer=0;clearPending();}
  function keepAlive(){clearTimeout(idleTimer);idleTimer=setTimeout(()=>endConnection('idle'),600000);}
  function send(message){
    if(disposed||!sourceWindow||!nonce||sourceWindow.closed)return false;
    try{sourceWindow.postMessage({channel:CHANNEL,nonce,targetBase,...(cn?{protocol:2}:{}),...message},OFFICIAL_ORIGIN);return true;}catch{return false;}
  }
  function endConnection(reason,notify=true){
    if(notify)send({type:'disconnect',requestId:randomId()});
    stopTimers();intent=null;sourceWindow=null;nonce='';connected=false;handshakeId='';state='closed';
    accounts=[];agents=[];uid='';agentId='';loadingAgents=false;picker.setAgents([]);accountSelect.replaceChildren();
    paint();
    say(reason==='idle'?'连接因闲置已结束，当前配装已保留。':'连接已断开，当前配装已保留。',reason==='idle'?'The idle connection ended. Your build is kept.':'Disconnected. Your build is kept.');
  }
  function timeout(){
    if(state==='opening'){openingFailed('timeout');return;}
    stopTimers();intent=null;state='timeout';paint();
    say('连接超时。请确认官方页面已打开并登录，再尝试同步。','Connection timed out. Keep the guide open, sign in and try again.');
  }
  function announceReady(){
    if(disposed||state!=='connecting'||connected)return;
    if(!send({type:'ready',requestId:handshakeId})){timeout();return;}
    readyTimer=setTimeout(announceReady,1000);
  }
  function connect(){
    if(disposed||state==='connecting'||!nonce||!sourceWindow)return;
    if(state!=='idle'){activate();intent={build:planSnapshot(),until:Date.now()+90000};}
    stopTimers();connected=false;handshakeId=randomId();pending={type:'handshake',requestId:handshakeId};state='connecting';
    say('正在连接官方页面…','Connecting to the official page…');paint();requestTimer=setTimeout(timeout,30000);announceReady();
  }
  function request(type,details){
    clearPending();const requestId=randomId();pending={type,requestId,...details};requestTimer=setTimeout(timeout,30000);keepAlive();paint();
    if(type==='equipment')pending.build=planSnapshot();
    if(!send({type,requestId,...details}))timeout();
  }
  function loadAgents(){
    if(state!=='ready'||!uid)return;
    agents=[];agentId='';picker.setAgents([]);loadingAgents=true;say('正在读取自己的角色列表…','Loading your agent roster…');request('agents',{uid});
  }
  function loadEquipment(){
    if(state!=='ready'||!uid||!agentId||loadingAgents)return;
    say('正在同步配装…','Syncing equipment…');request('equipment',{uid,agentId});
  }
  function selectCurrentAgent(){
    // setValue accepts roster members only and never triggers a network request.
    picker.setValue(getAgentId());
    agentId=picker.getValue();
    paint();
  }
  function promptForAgent(){
    if(agentId)say('已选中当前角色，点击同步配装更新。','Current agent selected. Choose Sync equipment to update.');
    else say(agents.length?'请选择要同步的角色。':'未找到可同步的角色。',agents.length?'Choose an agent to sync.':'No agents are available to sync.');
  }
  function plannerChanged(){
    // Imports and settings also change the planner. Only the top picker asks
    // the active session to follow, after this local selection has settled.
    following=false;
    if(intent)intent.build=null;
    if(pending?.type==='equipment'){
      pending.agentChanged=true;
      pending.nextBuild=null;
    }
    if(state!=='ready'||!agents.length)return;
    selectCurrentAgent();
    promptForAgent();
  }
  function switchAgent(){
    if(disposed)return;
    if(state==='opening'||state==='connecting'||(state==='ready'&&(!uid||loadingAgents))){
      if(intent){
        intent.build=planSnapshot();
        following=true;
        report('正在等待账号列表…','Waiting for the account roster…');
      }
      return;
    }
    if(state!=='ready'||!uid||!agents.length)return;
    following=true;
    if(!agentId){
      say('账号列表中没有这位代理人，已保留本地方案。','Agent not on this account’s roster. Local plan kept.');
      following=false;
      return;
    }
    // The extension accepts one request at a time. Coalesce rapid switches
    // into the last selection and never reuse a stale response, even A→B→A.
    if(pending?.type==='equipment'){
      pending.nextBuild=planSnapshot();
      say('正在同步配装…','Syncing equipment…');
    }else loadEquipment();
  }
  function diagnosticId(error,requestType){
    const stageForRequest={handshake:'list_accounts',agents:'list_agents',equipment:'read_equipment'};
    if(!Object.hasOwn(stageForRequest,requestType)||error.stage!==stageForRequest[requestType]||!Number.isInteger(error.officialCode))return '';
    const verification=error.code==='verification_required'&&[10035,5003,10041,1034,-3101,-3102].includes(error.officialCode);
    const limited=error.code==='rate_limit'&&error.officialCode===10101;
    return verification||limited?`MYS/${error.stage}/${error.officialCode}`:'';
  }
  function showError(code,details={},requestType=''){
    const notices={
      official_unavailable:['官方服务暂时未响应。请检查网络后重新同步，原配装已保留。','The official service did not respond. Check your network and retry. Your build is kept.'],
      official_page_changed:['官方指南未加载完成或已更新。请刷新官方页面，再回到这里重新同步。','The guide is still loading or has changed. Refresh it, then return here and sync again.'],
      login_required:['请先在官方指南登录，再回到这里重新同步。','Sign in on the official guide, then come back and try again.'],
      verification_required:['请在官方页面完成验证后重试。原配装已保留。','Complete verification on the official page and try again. Your build is kept.'],
      data_private:cn?['请在米游社检查战绩隐私设置。','Check your battle record privacy settings in Miyoushe.']:['请在 HoYoLAB 检查战绩隐私设置。','Check your battle record privacy settings in HoYoLAB.'],
      no_account:['当前登录下没有可同步的游戏账号。','No game account is available for this sign-in.'],
      no_cn_account:['该登录下未找到国服游戏账号。','No China-server game account was found for this sign-in.'],
      no_os_account:['该登录下未找到国际服游戏账号。','No global-server game account was found for this sign-in.'],
      account_not_bound:['所选游戏账号不属于当前官方登录，请重新连接。','The selected game account is not linked to this official sign-in. Reconnect.'],
      agent_not_owned:['所选角色不在当前账号列表中，请重新选择。','The selected agent is not in this account’s roster. Select another agent.'],
      rate_limit:['读取较频繁，请稍后重试。','Too many requests. Please retry later.'],
      'official-equipment-rarity':['目前仅支持 S 级驱动盘，原配装保留。','Only S-Rank discs are supported. Your current build is kept.'],
      'official-equipment-initial':['无法确认驱动盘初始词条数，原配装保留。','The initial substat count could not be verified. Your current build is kept.']
    };
    const notice=Object.hasOwn(notices,code)?notices[code]:['同步未完成，当前配装保留。请在官方页面核对后重试。','Sync did not complete. Your current build is kept. Check the official page and retry.'];
    const id=cn?diagnosticId({...details,code},requestType):'';
    say(...(id?[notice[0]+' 反馈编号：'+id,notice[1]+' Reference: '+id]:notice));
  }
  async function receive(event){
    if(disposed||event.origin!==OFFICIAL_ORIGIN)return;
    const message=event.data;
    if(!message||typeof message!=='object'||Array.isArray(message)||message.channel!==CHANNEL||
       message.targetBase!==targetBase||(cn&&message.protocol!==2))return;
    if(message.type==='offer'){
      if(!intent?.waiting||intent.until<Date.now()||message.viaExtension!==true||
         !event.source||event.source!==openedOfficial||typeof message.nonce!=='string'||
         !/^[0-9a-f]{32}$/.test(message.nonce))return;
      intent.waiting=false;
      sourceWindow=event.source;nonce=message.nonce;state='idle';connected=false;
      accounts=[];agents=[];uid='';agentId='';loadingAgents=false;
      picker.setAgents([]);accountSelect.replaceChildren();connect();return;
    }
    if(!sourceWindow||event.source!==sourceWindow||message.nonce!==nonce)return;
    if(message.type==='disconnected'){endConnection('remote',false);return;}
    if(!pending||message.requestId!==pending.requestId)return;
    const expected=pending;
    if(expected.agentChanged&&(message.type==='equipment'||message.type==='error')){
      clearPending();keepAlive();paint();
      if(expected.nextBuild&&uid===expected.uid&&agentId===String(getAgentId())){
        if(expected.nextBuild===planSnapshot())loadEquipment();
        else keepEdits();
      }
      return;
    }
    if(message.type==='connected'&&expected.type==='handshake'){
      connected=true;clearTimeout(readyTimer);readyTimer=0;keepAlive();say('已连接，正在读取官方账号…','Connected. Loading your official accounts…');return;
    }
    if(message.type==='error'){
      clearPending();clearTimeout(readyTimer);readyTimer=0;loadingAgents=false;
      if(expected.type==='handshake')state='error';showError(typeof message.code==='string'?message.code:'unknown',message,expected.type);paint();return;
    }
    if(message.type==='accounts'&&expected.type==='handshake'){
      clearPending();clearTimeout(readyTimer);readyTimer=0;connected=true;state='ready';keepAlive();accounts=Array.isArray(message.accounts)?message.accounts.filter(account=>account&&identifier(account.uid)&&guide.regions.includes(account.region)):[];
      accountSelect.replaceChildren();for(const account of accounts){const option=node('option');option.value=String(account.uid);option.textContent=`${account.nickname||account.uid} · ${account.uid}`;option.dataset.i18nSkip='';accountSelect.append(option);}
      agents=[];agentId='';picker.setAgents([]);
      if(accounts.length>1){
        const choose=label('option','选择游戏账号','Choose a game account');
        choose.value='';choose.disabled=true;accountSelect.prepend(choose);
        uid='';accountSelect.value='';paint();
        say('请选择要同步的游戏账号。','Choose the game account to sync.');return;
      }
      uid=String(accounts[0]?.uid||'');accountSelect.value=uid;paint();
      if(uid)loadAgents();else showError('no_account');return;
    }
    if(message.type==='agents'&&expected.type==='agents'&&String(message.uid)===expected.uid){
      clearPending();keepAlive();loadingAgents=false;agents=Array.isArray(message.agents)?message.agents.filter(agent=>agent&&identifier(agent.id)):[];
      picker.setAgents(agents);selectCurrentAgent();
      if(agentId&&unchanged())loadEquipment();
      else if(agentId&&intent)keepEdits();
      else promptForAgent();
      intent=null;return;
    }
    if(message.type==='equipment'&&expected.type==='equipment'&&String(message.uid)===expected.uid&&String(message.agentId)===expected.agentId){
      if(!message.agent||typeof message.agent!=='object'||Array.isArray(message.agent)||String(message.agent.id)!==expected.agentId)return;
      clearPending();keepAlive();paint();
      if(expected.build!==planSnapshot()){keepEdits();return;}
      try{
        await onImport(message.agent,{source:guide.source,uid:expected.uid,agentId:expected.agentId,quick:following});
        following=false;
        say('已同步。规划按 60 级满突破、核心 F 计算。','Synced. Planning uses Lv.60, full promotion, and Core Skill F.');
      }catch(error){showError(error.code);}
      return;
    }
  }
  accountSelect.onchange=()=>{activate();uid=accountSelect.value;loadAgents();};
  const destroy=()=>{
    if(disposed)return;
    send({type:'disconnect',requestId:randomId()});disposed=true;stopTimers();
    document.removeEventListener('duke:planner-agent-changed',plannerChanged);
    window.removeEventListener('message',receive);window.removeEventListener('pagehide',destroy);picker.destroy();
  };
  document.addEventListener('duke:planner-agent-changed',plannerChanged);
  window.addEventListener('message',receive);window.addEventListener('pagehide',destroy);paint();
  return destroy;
}
