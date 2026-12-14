// Deterministic request/record consistency checks. Not rendered-browser or scientific accuracy tests.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {checkPDF,fetchPDFFile} from './web_assets/pdf-delivery.js';
import {workspaceApi} from './worker/workspace-api.mjs';
import {exampleRecords,exampleMetadata} from './web_assets/workspace-model.js';
const corpus=JSON.parse(await readFile(new URL('./seed/corpus.json',import.meta.url))),index=JSON.parse(await readFile(new URL('./seed/research-index.json',import.meta.url)));
let passed=0;const test=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const req=(path,init)=>new Request('https://paperlens.invalid'+path,init);
await test('verified examples exclude arbitrary local and Crossref imports',()=>{const real=exampleRecords(index.records);assert.equal(real.length,3);assert.equal(real[0].id,'2501.00680v1');const imported={...real[0],id:'doi:synthetic',meta:{source:'crossref',title:'SYNTHETIC',year:2026}};assert.deepEqual(exampleRecords([imported,...index.records]),real);assert.equal(exampleRecords([{...real[0],meta:{source:'local'}}]).length,0);assert.equal(exampleMetadata(real[0]).year,2025);assert.equal(exampleMetadata(imported).year,2026);});
await test('live health exposes absent model and independent record format',async()=>{const data=await(await workspaceApi(req('/api/health'),{BUCKET:{}},corpus,index)).json();assert.equal(data.llm,'NOT_CONFIGURED');assert.equal(data.scientific_accuracy,'NOT_INDEPENDENTLY_EVALUATED');assert.equal(data.record_format,'research-1');assert.equal(data.seed_count,5);assert.equal(data.storage,true);});
await test('fixed real ID lookup is explicit about provenance and does not pretend live search',async()=>{const data=await(await workspaceApi(req('/api/discovery?q=arxiv%3A2501.00680&provider=arxiv'),{},corpus,index)).json();assert.equal(data.scope,'PINNED_REAL_CORPUS_ID_LOOKUP');assert.equal(data.items.length,1);assert.equal(data.items[0].sha256,'1f88d96cfa8bc36595ac00eaebd42db85fbcc1eb35733058e2399906aa0fb7cd');});
await test('invalid discovery requests stop before a source request',async()=>{for(const [path,init,status]of[['/api/discovery?q=x&provider=unknown',{},400],['/api/discovery?q=',{},400],['/api/discovery?q=x',{method:'POST'},405]])assert.equal((await workspaceApi(req(path,init),{},corpus,index)).status,status);});
const liveFetch=globalThis.fetch;
try{
 await test('Crossref DOI lookup keeps upstream metadata separate from fulltext',async()=>{let observed;globalThis.fetch=async url=>{observed=String(url);return Response.json({message:{DOI:'10.1234/synthetic',title:['SYNTHETIC <mml:math><mml:mi>fixture</mml:mi></mml:math>'],author:[{given:'Test',family:'Author'}],published:{'date-parts':[[2026,1]]},abstract:'<jats:p>Fixture only</jats:p>'}});};const data=await(await workspaceApi(req('/api/discovery?q=10.1234%2Fsynthetic&provider=crossref'),{},corpus,index)).json();assert.ok(observed.endsWith('10.1234%2Fsynthetic'));assert.equal(data.scope,'REAL_UPSTREAM_METADATA');assert.equal(data.items[0].fulltext_status,'METADATA_ONLY');assert.equal(data.items[0].pdf_url,null);assert.equal(data.items[0].abstract,'Fixture only');assert.equal(data.items[0].title,'SYNTHETIC fixture');});
 await test('upstream failure returns failure without substituting known corpus',async()=>{globalThis.fetch=async()=>new Response('fixture failure',{status:503});const response=await workspaceApi(req('/api/discovery?q=test&provider=crossref'),{},corpus,index),data=await response.json();assert.equal(response.status,502);assert.equal(data.items,undefined);assert.equal(data.source_status,503);});
}finally{globalThis.fetch=liveFetch;}
await test('artifact download handles unavailable and unregistered files explicitly',async()=>{const env={BUCKET:{get:async()=>null}};assert.equal((await workspaceApi(req('/api/research/download?name=research.xlsx'),env,corpus,index)).status,503);assert.equal((await workspaceApi(req('/api/research/download?name=private.txt'),env,corpus,index)).status,404);});
await test('registered download preserves bytes, content type and attachment filename',async()=>{const bytes=new Uint8Array([80,75,3,4]),env={BUCKET:{get:async key=>{assert.equal(key,'research/artifact_versions/'+index.artifacts['research.xlsx'].sha256+'/research.xlsx');return {body:bytes};}}};const response=await workspaceApi(req('/api/research/download?name=research.xlsx'),env,corpus,index);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);assert.match(response.headers.get('content-type'),/spreadsheetml/);assert.match(response.headers.get('content-disposition'),/PaperLens-research.xlsx/);});
await test('legacy fallback checks the indexed hash and rejects an earlier release',async()=>{const bytes=new Uint8Array([1,2,3]),sha=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex'),fixture={records:[],artifacts:{'research.xlsx':{bytes:3,sha256:sha}}},keys=[],env={BUCKET:{get:async key=>{keys.push(key);return key==='research/artifacts/research.xlsx'?{arrayBuffer:async()=>bytes.buffer}:null;}}};const response=await workspaceApi(req('/api/research/download?name=research.xlsx'),env,corpus,fixture);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);assert.equal(keys.length,2);fixture.artifacts['research.xlsx'].sha256='0'.repeat(64);assert.equal((await workspaceApi(req('/api/research/download?name=research.xlsx'),env,corpus,fixture)).status,503);});
await test('arXiv outage can use explicitly labelled real-source OpenAlex routing without pinned substitutions',async()=>{const original=globalThis.fetch;const calls=[];try{globalThis.fetch=async url=>{calls.push(String(url));return String(url).includes('api.openalex.org')?Response.json({meta:{count:1},results:[{id:'https://openalex.org/SYNTHETIC',title:'SYNTHETIC routing fixture',locations:[{source:{id:'https://openalex.org/S4306400194'},landing_page_url:'https://arxiv.org/abs/9999.00001',license:'cc-by'}]}]}):new Response('SYNTHETIC limited',{status:429});};const response=await workspaceApi(req('/api/discovery?q=SYNTHETIC&provider=arxiv&limit=5'),{},corpus,index),value=await response.json();assert.equal(response.status,200);assert.equal(value.scope,'REAL_OPENALEX_ARXIV_LOCATIONS');assert.equal(value.provider,'openalex');assert.equal(value.items[0].title,'SYNTHETIC routing fixture');assert.ok(calls.some(url=>url.includes('S4306400194')));}finally{globalThis.fetch=original;}});
const payload='%PDF-1.7\nSYNTHETIC validation fixture\n%%EOF';
const getPDF=(text,headers={},status=200)=>fetchPDFFile('/test.pdf',{fetchImpl:async()=>new Response(text,{status,headers:{'Content-Type':'application/pdf',...headers}})});
await test('PDF transport preserves bytes and rejects empty and truncated bodies',async()=>{
 assert.equal(await (await getPDF(payload)).text(),payload);
 await assert.rejects(checkPDF(new Blob([])),/为空/);
 await assert.rejects(getPDF(payload.slice(0,-6)),/完整/);
});
await test('login walls, missing files, HTML and error responses never download as PDF',async()=>{
 await assert.rejects(getPDF('Sign in',{'Content-Type':'text/html'}),/登录/);
 await assert.rejects(getPDF('',{},401),/登录/);
 await assert.rejects(getPDF('',{},404),/找不到/);
 await assert.rejects(getPDF('',{},503),/503/);
 await assert.rejects(getPDF('error',{'Content-Type':'application/json'}),/没有返回/);
});
await test('batch file checksum prevents silent corruption',async()=>{
 const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload))).toString('hex');
 assert.equal(await (await getPDF(payload,{'X-Artifact-SHA256':digest})).text(),payload);
 await assert.rejects(getPDF(payload+' ',{'X-Artifact-SHA256':digest}),/不一致/);
});
await test('network loss and timeouts give distinct actionable messages',async()=>{
 const fetchImpl=async()=>{throw Error('fixture');};
 await assert.rejects(fetchPDFFile('/test.pdf',{fetchImpl}),/网络/);
 await assert.rejects(fetchPDFFile('/test.pdf',{fetchImpl,signal:AbortSignal.abort()}),/超时/);
});
console.log('SEARCH WORKSPACE: '+passed+' passed; fixtures explicitly synthetic, browser rendering not tested');
