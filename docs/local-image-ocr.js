// The recognition worker, its WASM and the English LSTM model are all served by DUKE.
const assets = new URL('assets/tuning-ocr/', import.meta.url);
const text = (zh,en) => globalThis.DUKE_I18N?.language === 'en' ? en : zh;
async function pixels(canvas) {
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error('Unable to read image pixels.')),'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function createLocalOcr({signal,langs='eng'}={}) {
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  if(!['eng','eng+chi_sim'].includes(langs))throw new Error('Unsupported OCR language');
  const worker=new Worker(new URL('worker.min.js',assets));
  const internal=new AbortController();
  let active=null, lastId=0,closed=false,chain=Promise.resolve();
  function stop(reason=new DOMException('Cancelled','AbortError')){
    if(closed)return;
    closed=true;worker.terminate();internal.abort(reason);signal?.removeEventListener('abort',abort);
    if(active){clearTimeout(active.timer);active.reject(reason);active=null;}
  }
  const abort=()=>stop();
  signal?.addEventListener('abort',abort,{once:true});
  worker.onerror=()=>stop(new Error(text('本机文字识别组件加载失败，请刷新后再试。','The local text recognition component could not load. Please refresh and retry.')));
  worker.onmessage=({data})=>{
    if(!active||data.jobId!==active.id||data.status==='progress')return;
    const job=active;clearTimeout(job.timer);active=null;
    if(data.status==='resolve')job.resolve(data.data);
    else job.reject(new Error(text('本机文字识别未完成，请重新读取。','Local text recognition failed. Please retry.')));
  };
  function call(action,payload,transfer=[]){
    if(closed)throw new DOMException('Cancelled','AbortError');
    return new Promise((resolve,reject)=>{
      const id=String(++lastId);
      const timer=setTimeout(()=>stop(new Error(text('本机文字识别超时，请重试。','Local text recognition timed out. Please retry.'))),45000);
      active={id,timer,resolve,reject};
      worker.postMessage({workerId:'local-image',jobId:id,action,payload},transfer);
    });
  }
  function enqueue(fn) {
    const result=chain.then(()=>{if(closed)throw new DOMException('Cancelled','AbortError');return fn();});
    chain=result.catch(()=>{});
    return result;
  }
  async function recognize(canvas,mode,blocks=false,parameters={}) {
    const image=await pixels(canvas);
    return call('recognize',{image,options:{tessedit_pageseg_mode:String(mode),user_defined_dpi:'200',...parameters},output:{text:true,blocks}},[image.buffer]);
  }
  try{
    await call('load',{options:{corePath:new URL('tesseract-core-lstm.js',assets).href,lstmOnly:true,logging:false}});
    await call('loadLanguage',{langs,options:{langPath:assets.href,cacheMethod:'none',gzip:true,lstmOnly:true}});
    await call('initialize',{langs,oem:1,config:{}});
  }catch(error){stop();throw error;}
  return {recognize,enqueue,close:stop,signal:internal.signal};
}
