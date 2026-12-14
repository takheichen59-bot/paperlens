import {chineseReadingPlan,validateChineseSourceReview} from './reading-chinese.js';
import {reportNotes} from './report-notes.js';

// Apply only to the export copy. Never rewrite records, automated results or reviews.
export function reportInputs(records,notes=reportNotes){
 return Array.from(records,r=>{
  if(!r.reading_card||r.reading_card.source_review||r.reading_card.pdf_hash!==r.pdf_hash)return r;
  const g=notes.find(n=>n.pdf_hash===r.pdf_hash&&n.source_paper_id===r.paper_id);
  if(!g)return r;
  try{if(!validateChineseSourceReview(r,g))return r;}
  catch{return r;} // Changed evidence: show current extracts, never stale explanations.
  return {...r,reading_card:{...r.reading_card,source_review:g}};
 });
}

const prior=/\b(?:earlier|prior|previous(?:ly)?|et al|can be found in|has been reported|have been reported|future work|we expect|note added)\b/i;
const ownership=/\b(?:we|our|this (?:work|study|paper)|herein|in summary|in conclusion)\b/i;
function usable(e){
 return e?.pages?.length&&e.text.length>=24&&e.text.length<=380&&
  !/[@]|https?:|\b(?:university|department|copyright)\b/i.test(e.text)&&
  !['references','supplement'].includes(e.section_kind)&&/[.!?。！？][”'"]?$/.test(e.text);
}

// Keep the source language and exact evidence IDs. Do not infer translations or conclusions.
export function reportContent(r){
 const p=chineseReadingPlan(r),c=r.reading_card||{};
 p.review=c.article_type?.label==='perspective_or_review'||/\b(?:roadmap|review|perspective)\b/i.test(r.meta?.title||'');
 if(p.guide){
  if(p.review&&p.guide.article_label==='研究路线图'&&p.guide.methods?.length)
   p.fields.methods={items:p.guide.methods,reason:''};
  return p;
 }
 const evidence=c.evidence||[],byId=new Map(evidence.map(e=>[e.id,e])),used=new Set();
 p.title=c.title||r.meta?.title||r.id;
 for(const k of ['methods','steps','objects'])p.fields[k]={items:[],reason:''};
 function pick(key,candidates,accept){
  const e=candidates.find(e=>usable(e)&&!used.has(e.text)&&!prior.test(e.text)&&accept(e));
  if(!e)return;
  used.add(e.text);
  p.fields[key]={items:[{text:e.text,evidence_ids:[e.id],source_excerpt:true}],reason:''};
 }
 const from=k=>(c.fields?.[k]?.evidence_ids||[]).map(id=>byId.get(id));
 if(!p.review){
  pick('findings',from('findings'),e=>(ownership.test(e.text)||e.section_kind==='results')&&
   /\b(?:observ\w*|find|found|show\w*|demonstrat\w*|reveal\w*|confirm\w*|suggest\w*)\b|发现|表明/i.test(e.text));
  pick('conclusions',from('conclusions'),e=>e.section_kind==='conclusions'||/in summary|in conclusion|we conclude|our results|综上/i.test(e.text));
  pick('methods',from('methods'),e=>e.section_kind==='methods'||/\b(?:used|performed|calculated|measured|prepared|grown|simulated|synthesi[sz]ed|fabricated)\b|采用|制备/i.test(e.text));
 }
 pick('question',[...from('question'),...evidence],e=>e.pages[0]<=4&&/\b(?:we (?:study|investigate|aim|present|explore|report|survey|provide|review|outline)|this (?:paper|study|roadmap))\b|本文/i.test(e.text));
 pick('limitations',from('limitations'),e=>!/not limited to/i.test(e.text));
 if(p.review||!['question','findings','methods','conclusions'].some(k=>p.fields[k].items.length))
  pick('context',evidence,e=>e.pages[0]<=5&&e.text.split(/\s+/).length>=10);
 return p;
}
export function mainPoint(p){
 for(const k of ['findings','conclusions','question','context','methods','limitations','objects']){
  const item=p.fields[k]?.items[0];if(item)return {key:k,item};
 }
 return null;
}
