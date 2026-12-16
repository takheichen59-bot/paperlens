import {reportContent,reportInputs} from './web_assets/report-content.js';
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {syntheticReadingRecords} from './fixtures/reading-synthetic.mjs';import {readingPDF,readingPDFBundle} from './web_assets/reading-pdf.js';import {themeReportPlan} from './web_assets/report-digest.js';import {compactReportFont} from './web_assets/report-font-compact.js';import {cachedRecordUsable,renderQuickReport} from './web_assets/quick-report.js';
const policy=JSON.parse(await readFile(new URL('./web_assets/research-policy.json',import.meta.url))),records=syntheticReadingRecords(policy);let passed=0;async function test(name,fn){await fn();passed++;console.log('PASS '+name);}
await test('theme comparison uses bound fields without changing records or ranking results',()=>{const before=JSON.stringify(records),p=themeReportPlan(records);assert.equal(p.rows.length,2);assert.equal(p.completeChineseGuides,2);assert.match(p.notice,/没有把/);assert.equal(JSON.stringify(records),before);for(const row of p.rows)for(const f of Object.values(row.fields))for(const i of f.items)assert.ok(i.evidence_ids.every(id=>row.record.reading_card.evidence.some(e=>e.id===id)));});
await test('no Chinese guide still gives exact source excerpts without claiming translation',()=>{
 const r=structuredClone(records[0]);delete r.reading_card.source_review;
 const p=themeReportPlan([r]);assert.equal(p.completeChineseGuides,0);
 for(const key of ['methods','findings','conclusions']){
  const item=p.rows[0].fields[key].items[0];assert.equal(item.source_excerpt,true);
  assert.equal(item.text,r.reading_card.evidence.find(e=>e.id===item.evidence_ids[0]).text);
 }
});
await test('a matched supplement only applies to an export copy and never replaces a review',()=>{
 const r=structuredClone(records[0]),guide=r.reading_card.source_review;delete r.reading_card.source_review;
 const [copy]=reportInputs([r],[guide]);assert.equal(copy.reading_card.source_review,guide);
 assert.equal(r.reading_card.source_review,undefined);
 assert.equal(reportInputs(records,[guide])[0],records[0]);
 for(const edit of [x=>x.pdf_hash='d'.repeat(64),x=>x.source_title='stale',x=>x.evidence_anchors[0].text+='!']){
  const invalid=structuredClone(guide);edit(invalid);assert.equal(reportInputs([r],[invalid])[0],r);
 }
});
await test('a roadmap and a citation cannot turn into fresh experimental findings',()=>{
 const r=structuredClone(records[0]);delete r.reading_card.source_review;
 r.reading_card.evidence.find(e=>e.id===r.reading_card.fields.findings.evidence_ids[0]).text='We observed the same signal in our earlier report.';
 assert.equal(reportContent(r).fields.findings.items.length,0);
 r.meta.title='SYNTHETIC 2D Roadmap';const p=reportContent(r);
 assert.ok(p.review);assert.equal(p.fields.methods.items.length,0);assert.equal(p.fields.findings.items.length,0);
});
if(process.env.PAPERLENS_REPORT_FONT)await test('no readable evidence stops PDF publication instead of printing a shell',async()=>{
 const fontBytes=await readFile(process.env.PAPERLENS_REPORT_FONT);
 await assert.rejects(readingPDF([{id:'missing',meta:{title:'Empty'}}],{fontBytes}),/空报告/);
});
await test('reuse requires matching record identity, title, fingerprint and every extraction version',()=>{const r=structuredClone(records[0]);r.meta.source='arxiv';const spec={parser:r.parser_version,extractor:r.extractor_version,reading:r.reading_card.version};assert.ok(cachedRecordUsable(r,r.meta,spec));for(const alter of [x=>x.parser_version='old',x=>x.extractor_version='old',x=>x.reading_card.version='old',x=>x.reading_card.pdf_hash='c'.repeat(64),x=>x.status='failed']){const x=structuredClone(r);alter(x);assert.equal(cachedRecordUsable(x,r.meta,spec),false);}assert.equal(cachedRecordUsable(r,{...r.meta,title:'different'},spec),false);});
await test('home progress offers the PDF directly and never asks users to export again',()=>{const html=renderQuickReport({id:'a'.repeat(36),query:'<SYNTHETIC>',status:'complete',items:[{state:'done'}],files:['report.pdf','overview.pdf','papers.pdf','research.xlsx'].map(name=>({name}))},false);assert.ok(!html.includes('<SYNTHETIC>'));for(const text of ['下载完整 PDF','只看主题对比','只看逐篇阅读','下载 Excel'])assert.ok(html.includes(text));});
await test('malformed TrueType fonts fail explicitly',()=>{assert.throws(()=>compactReportFont(new Uint8Array(12),'abc'),/TrueType/);});
if(process.env.PAPERLENS_REPORT_FONT)await test('one font fetch generates all three real selectable PDFs, and announces the complete PDF first',async()=>{const fontBytes=await readFile(process.env.PAPERLENS_REPORT_FONT),events=[],before=JSON.stringify(records);let fetches=0;const r=await readingPDFBundle(records,{fetchImpl:async()=>{fetches++;return new Response(fontBytes);},onReady:b=>{events.push(b);assert.equal(b.type,'application/pdf');}});assert.equal(fetches,1);assert.equal(events[0],r.files['report.pdf']);assert.deepEqual(Object.keys(r.files),['report.pdf','overview.pdf','papers.pdf']);assert.equal(JSON.stringify(records),before);assert.ok(r.metrics.compact_font_bytes<=fontBytes.length*1.1);await mkdir('/tmp/paperlens-oneclick-checks',{recursive:true});for(const [name,b]of Object.entries(r.files))await writeFile('/tmp/paperlens-oneclick-checks/'+name,new Uint8Array(await b.arrayBuffer()));});
import {prepareStories,storyKey,storyCopy,decodeStory,chapters} from './web_assets/cantonese-story.js';
import {renderReadingCard} from './web_assets/reading-view.js';
await test('new papers get a Cantonese narrative and separate source links with no persistent record changes',async()=>{
 const record=structuredClone(records[0]);delete record.reading_card.source_review;
 const before=JSON.stringify(record);
 const demo=['合成例子嘅難題係點樣揀材料？','佢哋做咗對照。','兩組睇落有分別。','仲要睇埋其他條件。','仍然有未解答嘅問題。'];
 const sample=Object.fromEntries(chapters.map(([k],i)=>[k,{text:demo[i],refs:[1]}]));
 const stub={availability:async()=>'available',create:async()=>({prompt:async()=>JSON.stringify(sample),destroy(){}})};
 const [view]=await prepareStories([record],stub);
 assert.equal(view[storyKey].model,true);
 assert.equal(JSON.stringify(view),before);
 assert.equal(JSON.stringify(record),before);
 assert.match(storyCopy(record),/廣東話/);
 for(const text of demo)assert.ok(renderReadingCard(view).includes(text));
 const es=[{id:'e',text:'Synthetic test'}];
 for(const invalid of [{refs:[2]},{text:'出現咗 987 次。'},{text:demo[0]},{text:'寫到一半，'}]){
  assert.throws(()=>decodeStory(JSON.stringify({...sample,findings:{...sample.findings,...invalid}}),es));
 }
});
await test('reviews without a local model disclose missing narration and never describe new experiments',async()=>{
 const record=structuredClone(records[1]);delete record.reading_card.source_review;
 const [view]=await prepareStories([record],null);
 assert.equal(view[storyKey].model,false);
 assert.match(renderReadingCard(view),/整理前人嘅研究/);
 assert.match(renderReadingCard(view),/未能生成完整廣東話故事/);
});
console.log('ONE CLICK REPORTS: '+passed+' passed; synthetic engineering fixtures, not scientific gold');
