// Optional offline batch runner. Install node-llama-cpp in website first.
// node scripts/story-local.mjs model.gguf research.jsonl report.ttf NEW_DIRECTORY
import {getLlama,LlamaChatSession} from 'node-llama-cpp';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {prepareStories,storyKey,chapters} from '../web_assets/cantonese-story.js';
import {readingPDFBundle} from '../web_assets/reading-pdf.js';
import {scientificXLSX} from '../web_assets/research-exports.js';
import {validateResearch} from '../web_assets/research-shared.js';
import {validateReading} from '../web_assets/research-reading.js';

const [modelFile,input,font,out]=process.argv.slice(2);
if(!out)throw Error('Expected model.gguf research.jsonl report.ttf NEW_DIRECTORY');
const records=(await readFile(input,'utf8')).trim().split(/\r?\n/).map(line=>{
 const r=JSON.parse(line);
 validateResearch(r);validateReading(r);
 return r;
});
const fontBytes=await readFile(font);
await mkdir(out,{mode:0o700});
const llama=await getLlama({gpu:false,build:'never'});
const model=await llama.loadModel({modelPath:resolve(modelFile)});
try{
 const context=await model.createContext({contextSize:4096});
 const api={
  availability:()=> 'available',
  async create({initialPrompts}){
   const session=new LlamaChatSession({contextSequence:context.getSequence(),systemPrompt:initialPrompts[0].content});
   return {
    destroy(){session.dispose({disposeSequence:true});},
    async prompt(input,{signal}){
     const numbers=JSON.parse(input).sources.map(([n])=>n);
     const paragraph={type:'object',properties:{
      text:{type:'string',maxLength:155},
      refs:{type:'array',items:{enum:numbers},minItems:1,maxItems:3}
     }};
     const properties=Object.fromEntries([...chapters.map(([k])=>k),'analogy'].map(k=>
      [k,{oneOf:[paragraph,{type:'null'}]}]));
     const grammar=await llama.createGrammarForJsonSchema({type:'object',properties});
     return session.prompt(input+'\n請用自然廣東話，先問問題，再講方法、具體發現同結論。每段一至兩句。',{
      grammar,signal,maxTokens:1200,temperature:0.45,repeatPenalty:{lastTokens:180,penalty:1.15}
     });
    }
   };
  }
 };
 const views=[];
 for(const r of records){
  const [view]=await prepareStories([r],api,240000);
  console.log(r.id,view[storyKey]?.notice||'缺少閱讀紀錄');
  views.push(view);
 }
 const audit=views.map(r=>({id:r.id,pdf_hash:r.pdf_hash,story:r[storyKey]||null}));
 await writeFile(join(out,'stories.json'),JSON.stringify(audit,null,2));
 const {files}=await readingPDFBundle(views,{fontBytes});
 files['research.xlsx']=await scientificXLSX(views);
 for(const [name,blob] of Object.entries(files))await writeFile(join(out,name),new Uint8Array(await blob.arrayBuffer()));
 if(!audit.every(a=>a.story?.model))process.exitCode=2;
}finally{await model.dispose();await llama.dispose();}
