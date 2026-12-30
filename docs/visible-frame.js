const text=(zh,en)=>globalThis.DUKE_I18N?.language==='en'?en:zh;

function captureCanvas(source,width,height){
  if(!(width>0&&height>0)||width*height>16_000_000||Math.max(width,height)>8192){
    throw Error(text('请裁出需要识别的区域，再选择原始截图。','Crop the image around the information to read, then choose the original screenshot.'));
  }
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  if(!context)throw Error(text('浏览器无法读取图像。','This browser could not read the image.'));
  context.drawImage(source,0,0,width,height);
  return canvas;
}

export async function screenshotFrame(file,signal){
  if(!file||!file.size||file.size>20*1024*1024)throw Error(text('请选择 20 MB 以内的 PNG、JPEG 或 WebP 截图。','Choose a PNG, JPEG or WebP screenshot up to 20 MB.'));
  const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const isImage=header[0]===137&&header[1]===80&&header[2]===78&&header[3]===71||
    header[0]===255&&header[1]===216&&header[2]===255||
    String.fromCharCode(...header.slice(0,4))==='RIFF'&&String.fromCharCode(...header.slice(8,12))==='WEBP';
  if(!isImage)throw Error(text('请选择 PNG、JPEG 或 WebP 格式的截图。','Choose a PNG, JPEG or WebP screenshot.'));
  signal.throwIfAborted();
  const source=new Image(),url=URL.createObjectURL(file);
  try{
    source.src=url;await source.decode();signal.throwIfAborted();
    return captureCanvas(source,source.naturalWidth,source.naturalHeight);
  }finally{URL.revokeObjectURL(url);}
}

export async function sharedTabFrame(signal){
  const options={audio:false,video:{displaySurface:'browser'},selfBrowserSurface:'exclude',monitorTypeSurfaces:'exclude',surfaceSwitching:'exclude'};
  if(globalThis.CaptureController?.prototype.setFocusBehavior){
    try{
      const controller=new CaptureController();
      controller.setFocusBehavior('focus-capturing-application');
      options.controller=controller;
    }catch{/* Browser defaults also allow taking a single frame. */}
  }
  const stream=await navigator.mediaDevices.getDisplayMedia(options);
  const video=document.createElement('video');
  let detach=()=>{};
  try{
    signal.throwIfAborted();
    const [track]=stream.getVideoTracks();
    if(!track||stream.getAudioTracks().length||track.getSettings().displaySurface!=='browser'){
      throw Error(text('请选择显示官方页面的浏览器标签页，也可直接选择截图。','Choose the browser tab showing the official page, or select a screenshot.'));
    }
    video.muted=true;video.playsInline=true;
    await new Promise((resolve,reject)=>{
      const ready=()=>{if(video.readyState>=2&&video.videoWidth)resolve();};
      const fail=()=>reject(Error(text('没有获取到标签页画面，请重新选择或使用截图。','No frame was available. Select the tab again or use a screenshot.')));
      const abort=()=>reject(signal.reason);
      const timeout=setTimeout(fail,7000);
      signal.addEventListener('abort',abort,{once:true});track.addEventListener('ended',fail,{once:true});
      video.addEventListener('error',fail);video.addEventListener('loadeddata',ready);
      detach=()=>{clearTimeout(timeout);signal.removeEventListener('abort',abort);track.removeEventListener('ended',fail);
        video.removeEventListener('error',fail);video.removeEventListener('loadeddata',ready);};
      video.srcObject=stream;video.play().then(ready,fail);
    });
    signal.throwIfAborted();
    return captureCanvas(video,video.videoWidth,video.videoHeight);
  }finally{
    detach();for(const track of stream.getTracks())track.stop();
    video.pause();video.srcObject=null;
  }
}
