// Optional. Download 15 pinned files into a docs/ subdirectory next to this script.
// Only HTTPS GET requests to raw.githubusercontent.com. No login, no execution, no overwrite.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const prefix='https://raw.githubusercontent.com/dotty77/dukezzz-pages-test/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/';
const files=JSON.parse(await readFile(new URL('public-sha256.json',import.meta.url),'utf8'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const queue=Object.entries(files);
async function download(){
  while(queue.length){
    const [name,sha]=queue.shift();
    if(!/^(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:js|json)$/.test(name))throw Error('Unexpected path');
    const file=fileURLToPath(new URL('./docs/'+name,import.meta.url));
    const existing=await readFile(file).catch(err=>{if(err.code!=='ENOENT')throw err;return null;});
    if(existing){
      if(digest(existing)!==sha)throw Error('Local file differs. No overwrite: '+name);
      console.log('OK',name);
      continue;
    }
    const response=await fetch(prefix+name,{redirect:'error',signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw Error(response.status+' '+name);
    const data=Buffer.from(await response.arrayBuffer());
    if(digest(data)!==sha)throw Error('Different content: '+name);
    await mkdir(dirname(file),{recursive:true});
    await writeFile(file,data,{flag:'wx'});
    console.log('Saved',name);
  }
}
await Promise.all(Array.from({length:3},download));
