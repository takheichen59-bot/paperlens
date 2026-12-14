import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {syntheticReadingRecords} from './fixtures/reading-synthetic.mjs';
import {translationCandidates,prepareTranslation,translationNotice} from './web_assets/local-translation.js';
import {readingPDFBundle,readingReportPlan} from './web_assets/reading-pdf.js';
import {themeReportPlan} from './web_assets/report-digest.js';

const policy=JSON.parse(await readFile('web_assets/research-policy.json'));
const [guided]=syntheticReadingRecords(policy);
const r=structuredClone(guided);
delete r.reading_card.source_review;
const before=JSON.stringify(r);
let passed=0;
async function check(name,fn){await fn();console.log('PASS',name);passed++;}
function stub(translate,release=()=>{}){return {create:async options=>{
 assert.equal(options.sourceLanguage,'en');assert.equal(options.targetLanguage,'zh');
 return {translate,destroy:release};
}};}
const synthetic=s=>'合成测试 '+(s.match(/\d+\.\d+/g)||[]).join(' ')+'。';
await check('disabled means zero model calls',()=>{
 let called=false;
 assert.equal(prepareTranslation(false,{api:{create(){called=true;}}}),null);
 assert.equal(called,false);
});
await check('unsupported browser and refused pack never block ordinary output',async()=>{
 for(const api of [null,{create:async()=>{throw Error('NotAllowedError');}}]){
  const {drafts,stats}=await prepareTranslation(true,{api}).run([r]);
  assert.equal(drafts.size,0);assert.match(translationNotice(stats),/未就绪/);
 }
});
await check('timeout releases resources even for nonresponding translators',async()=>{
 let released=0;
 const session=prepareTranslation(true,{api:stub(()=>new Promise(()=>{}),()=>released++),waitMs:10});
 const {stats}=await session.run([r]);session.close();
 assert.equal(stats.status,'timeout');assert.equal(released,1);
});
await check('late language pack is closed without using it',async()=>{
 let resolve,released=0;
 const session=prepareTranslation(true,{api:{create:()=>new Promise(r=>resolve=r)},waitMs:10});
 assert.equal((await session.run([r])).stats.status,'timeout');
 resolve({destroy:()=>released++});await Promise.resolve();assert.equal(released,1);
});
await check('guides and review articles are protected',()=>{
 assert.deepEqual(translationCandidates(guided),[]);
 const review=structuredClone(r);review.meta.title='SYNTHETIC Roadmap';
 assert.deepEqual(translationCandidates(review).map(i=>i.field),['question']);
});
await check('changed numbers, invalid translations and individual failures are skipped',async()=>{
 const api=stub(s=>{
  if(s.includes('observed'))return '测试 1.80 1.78。';
  if(s.includes('Raman'))throw Error('fixture');
  if(s.includes('conclusion'))return s;
  return synthetic(s);
 });
 const {drafts,stats}=await prepareTranslation(true,{api}).run([r]);
 assert.equal(stats.skipped,3);assert.equal(stats.sentences,1);assert.equal(drafts.get(r)[0].field,'question');
});
await check('tampering with a source slice stops translation',()=>{
 const changed=structuredClone(r);changed.reading_card.evidence[0].text+='test';
 assert.throws(()=>translationCandidates(changed),/evidence mismatch/);
});
const {drafts,stats}=await prepareTranslation(true,{api:stub(synthetic)}).run([r,guided]);
await check('same bound sentences reach both layouts and never count as a guide',()=>{
 const plan=readingReportPlan([r],{language:'zh-CN',drafts})[0],digest=themeReportPlan([r],drafts);
 assert.equal(stats.sentences,4);assert.equal(stats.papers,1);
 assert.equal(digest.completeChineseGuides,0);assert.equal(plan.sourceReview,null);
 assert.equal(plan.chinese.translated,4);
 assert.match(digest.rows[0].fields.findings.items[0].text,/原句机翻/);
 assert.deepEqual(plan.fields.findings.items,digest.rows[0].fields.findings.items);
 assert.equal(JSON.stringify(r),before);
});
if(process.env.PAPERLENS_REPORT_FONT)await check('three PDFs render synthetic translations with one ready event',async()=>{
 const fontBytes=await readFile(process.env.PAPERLENS_REPORT_FONT);let ready=0;
 const {files}=await readingPDFBundle([r],{drafts,fontBytes,onReady:()=>ready++});
 assert.equal(ready,1);assert.equal(Object.keys(files).length,3);
 const dir='/tmp/paperlens-local-translation';await mkdir(dir,{recursive:true});
 for(const [name,blob] of Object.entries(files))await writeFile(dir+'/'+name,new Uint8Array(await blob.arrayBuffer()));
 assert.equal(JSON.stringify(r),before);
});
console.log('LOCAL TRANSLATION:',passed,'passed; synthetic adapter tests only, no real model');
