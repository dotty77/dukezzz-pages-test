// DUKE · 雅努斯 / 城郊。仅离线读取已下载的 GitHub 公开 docs/。
// Node.js 24，无需安装依赖。用法：node demo.mjs "/path/to/dukezzz-pages-test/docs"
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const docs=resolve(process.argv[2]||'docs');
const json=name=>JSON.parse(readFileSync(resolve(docs,name),'utf8'));
const moduleFromDocs=name=>import(pathToFileURL(resolve(docs,name)).href);
const {createSourceProjection}=await moduleFromDocs('source-route-projection.js');
const {createNavRouter}=await moduleFromDocs('nav-route.js');
const {createTransitRouter}=await moduleFromDocs('transit-route.js');
const {compatibleSearchLocations}=await moduleFromDocs('along-route-targets.js');
const maps=json('gameplay-points-compact.json').maps;
const matches=json('research/source-route-endpoints.json').maps;
const native=json('research/native-route-links.json').maps;
const summary={};
for(const [map,marker,group,linkID] of [
  ['janus','J-E01',171300330,'lumina-elevator-201-202'],
  ['suburbs','S-E01',171200226,'suburbs-portal-171200142-201']
]){
  const content=maps.find(obj=>obj.map===map);
  const table=matches.find(obj=>obj.map===map);
  const endpoint=id=>{
    const row=table.points.find(o=>o.sourcePointId===id);
    if(row?.status!=='matched'||row.choices.length!==1)throw Error(id+' 没有唯一候选，请先确认位置和楼层');
    return row.choices[0];
  };
  const choice=endpoint(marker);
  const src=json(map+'-data.json').points.find(p=>p.id===marker);
  const xyz=choice.worldPosition;
  const config=json('research/'+map+'-source-registration.json');
  const projection=createSourceProjection(map,config);
  const [w,h]=projection.registrationEvidence.imageDimensions;
  const uv=projection.project(xyz);
  const horizontal=projection.inverse(uv);
  assert(Math.hypot(horizontal.x-xyz.x,horizontal.z-xyz.z)<1e-7);
  const error=Math.hypot((src.x-uv.x)*w,(src.y-uv.y)*h);
  assert(Math.abs(error-choice.projectionErrorPixels)<.01);
  const isJanus=map==='janus';
  const extra=json('research/'+(isJanus?'lumina-elevator-links':'suburbs-transit-links')+'.json').links;
  const reference=extra.find(l=>l.id===linkID);
  const nativeLinks=[...native[map].links,...(isJanus?extra:[])];
  const nav=createNavRouter(json('extraction/navmesh-research/'+map+'-navmesh.json'),{nativeLinks});
  const allowed=new Set();
  const router=isJanus?nav:createTransitRouter(nav,{links:extra,getEnabled:()=>allowed});
  const walk=router.route(reference.start,reference.end,{allowConditional:false});
  const before=router.route(reference.start,reference.end);
  if(!isJanus)allowed.add(linkID); // 仅本次例子允许这条有向裂隙
  const after=router.route(reference.start,reference.end);
  const used=after.segments?.filter(s=>s.kind==='special').map(s=>s.id)||[];
  assert.equal(walk.status,'unreachable');
  assert.equal(after.status,'conditional');
  assert(used.includes(linkID));
  const trip=router.route(endpoint(map+'-entry-01').worldPosition,xyz,{allowConditional:false});
  const boxes=content.objects.filter(o=>o.groupId===group&&o.type==='electronic')
    .map(o=>({...o,kind:'electronic'}));
  assert.equal(boxes.length,3);
  const all=compatibleSearchLocations(boxes.slice(0,2),boxes[2]);
  const pair=compatibleSearchLocations([boxes[0]],boxes[1]);
  assert.equal(pair,!isJanus);
  assert.equal(all,false);
  summary[map]={
    marker,candidate:choice.id,confidence:choice.confidence,worldPosition:xyz,
    projectedPixel:[uv.x*w,uv.y*h],markerPixel:[src.x*w,src.y*h],errorPixels:error,
    fromEntry01:{status:trip.status,walkDistance:trip.distance??null},
    special:{name:reference.label,walkOnly:walk.status,defaultStatus:before.status,withReference:after.status,used},
    groupedBoxes:boxes.map(p=>({id:p.id,suites:p.highRiskDefaultSuitePresence.find(c=>c.difficultyId===213)?.memberSuites})),
    firstTwoCompatible:pair,allThreeCompatible:all
  };
}
console.log(JSON.stringify(summary,null,2));
