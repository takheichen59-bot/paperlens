// A report-only layer. Never persist these drafts as source reviews or send text to a provider.
import {validateReading} from './research-reading.js';
import {isCompleteReadingSentence} from './reading-rules.js';

const pair={sourceLanguage:'en',targetLanguage:'zh'};
const prior=/\b(?:prior|previous(?:ly)?|earlier|et al|other studies|has been reported|have been reported|can be found in|note added|we expect|future work)\b/i;
const self=/\b(?:we|our|this (?:work|study|paper)|herein|in summary|in conclusion)\b/i;
const review=r=>r.reading_card?.article_type?.label==='perspective_or_review'||/\b(?:roadmap|review|perspective)\b/i.test(r.meta?.title||'');
const fields=['findings','conclusions','question','methods','limitations'];

export function translationCandidates(record){
 const c=record.reading_card;
 if(!c||c.source_review||!record.pdf_hash||c.pdf_hash!==record.pdf_hash)return [];
 validateReading(record);
 const byId=new Map(c.evidence.map(e=>[e.id,e])),used=new Set(),result=[];
 for(const field of fields){
  const f=c.fields[field];
  if(f.status!=='candidate_extracted'||(review(record)&&['methods','findings','conclusions'].includes(field)))continue;
  const choices=f.evidence_ids.map(id=>byId.get(id)).filter(e=>{
   const s=e.text;
   if(used.has(s)||!e.pages.length||s.length>420||!isCompleteReadingSentence(s)||!/[a-z]{3}/i.test(s)||prior.test(s))return false;
   if(field==='limitations')return !/\bnot limited to\b/i.test(s);
   if(field==='methods')return /\b(?:used|performed|calculated|measured|prepared|grown|simulated|synthesi[sz]ed|conducted|fabricated)\b/i.test(s);
   if(!self.test(s))return false;
   if(field==='findings')return /\b(?:observ\w*|find|found|show\w*|demonstrat\w*|reveal\w*|confirm\w*|suggest\w*)\b/i.test(s);
   if(field==='conclusions')return /\b(?:in summary|in conclusion|we conclude|to conclude|our (?:results|findings))\b/i.test(s);
   return /\b(?:we (?:study|investigate|aim|present|explore|report|survey|provide)|this (?:paper|study))\b/i.test(s);
  });
  const e=choices.find(e=>self.test(e.text))||choices[0];
  if(e){used.add(e.text);result.push({field,id:e.id,source:e.text});}
 }
 return result;
}

function safeText(source,text){
 // Reject changed numbers, signs and percentages. This does not check scientific meaning.
 const numbers=s=>s.normalize('NFKC').replaceAll('−','-').match(/[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?%?/g)?.join('|');
 return typeof text==='string'&&text.length<=440&&/[\u3400-\u9fff]/u.test(text)&&
  !/[\u0000-\u001f<>\u202a-\u202e\ufffd]/u.test(text)&&numbers(source)===numbers(text);
}

// Call during the generate click, before any network await, for transient user activation.
export function prepareTranslation(enabled,options={}){
 if(!enabled)return null;
 const {api=globalThis.Translator,waitMs=8000}=options;
 const controller=new AbortController(),{signal}=controller;
 let instance;
 function close(){if(!signal.aborted)controller.abort();instance?.destroy?.();instance=null;}
 let setup;
 try{
  setup=Promise.resolve(api?.create({...pair,signal})).then(t=>{
   if(signal.aborted){t?.destroy?.();return null;}
   instance=t;return t;
  }).catch(()=>null);
 }catch{setup=Promise.resolve(null);}
 return {close,async run(records){
  const drafts=new Map(),stats={status:'unavailable',sentences:0,papers:0,skipped:0};
  let timer;
  const stop=new Promise(resolve=>{timer=setTimeout(()=>{stats.status='timeout';close();resolve(null);},waitMs);});
  try{
   const translator=await Promise.race([setup,stop]);
   if(!translator)return {drafts,stats};
   stats.status='empty';
   for(const record of records){
    for(const item of translationCandidates(record)){
     if(signal.aborted)break;
     let text;
     try{text=await Promise.race([translator.translate(item.source,{signal}),stop]);}catch{stats.skipped++;continue;}
     if(!safeText(item.source,text)){stats.skipped++;continue;}
     if(!drafts.has(record))drafts.set(record,[]);
     drafts.get(record).push({...item,text:text.trim()});
     stats.sentences++;stats.papers=drafts.size;stats.status='translated';
    }
    if(signal.aborted)break;
   }
  }finally{clearTimeout(timer);close();}
  return {drafts,stats};
 }};
}

export function translationNotice(stats){
 if(!stats)return '';
 const count=stats.sentences?'本机已翻译 '+stats.papers+' 篇中的 '+stats.sentences+' 条原句，译文仅供参考。':'';
 const reason={unavailable:'本机翻译未就绪，请检查浏览器是否支持英译中。',timeout:'翻译超时，已停止等待。',empty:'没有找到适合翻译的原句。',failed:'本机翻译未完成。'}[stats.status]||'';
 return count+reason+(stats.skipped?'有 '+stats.skipped+' 条翻译失败或未通过检查。':'')+(!count?'继续生成原有报告。':'');
}
