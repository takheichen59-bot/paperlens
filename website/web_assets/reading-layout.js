// Chinese editorial layout. Analogy and fact blocks have separate labels and colors.
import {PDFName,PDFString,PDFHexString,rgb} from './vendor/pdf-lib.esm.min.js';
import {mainPoint} from './report-content.js';
import {drawReadingDiagram} from './report-illustrations.js';
const PAGE=[595.28,841.89],L=44,R=551,W=507,BOTTOM=52;
const C={ink:rgb(.12,.22,.28),muted:rgb(.36,.43,.47),accent:rgb(.12,.37,.45),line:rgb(.79,.85,.87),fact:rgb(.94,.97,.985),warm:rgb(.995,.958,.88),neutral:rgb(.965,.97,.975)};
export async function renderChineseReport({doc,font,plan,batch,title,wrap,kind='papers'}){
  if(!plan.some(p=>mainPoint(p.chinese)))throw Error('没有找到可回查的正文要点，已停止生成空报告。请检查原始 PDF 是否包含可选文字。');
 doc.setTitle(title);doc.setAuthor('PaperLens');doc.setSubject('中文要点、助手生活比喻与理解示意，均待核对');
 const supported=new Set(font.getCharacterSet()),pages=[],outlines=[],nav=[];let page,y,current=null,phase='overview';
 function lines(s,size=11.5,width=W){const text=String(s??'').replace(/\s+/gu,' ').trim();for(const c of text)if(!supported.has(c.codePointAt(0)))throw Error('报告字体缺少 Unicode U+'+c.codePointAt(0).toString(16).toUpperCase());return wrap(text,font,size,width);}
 function link(rect,uri,dest){const a={Type:'Annot',Subtype:'Link',Rect:rect,Border:[0,0,0]};if(uri)a.A={Type:'Action',S:'URI',URI:PDFString.of(uri)};else a.Dest=[dest.ref,PDFName.of('Fit')];page.node.addAnnot(doc.context.register(doc.context.obj(a)));}
 function newPage(label='阅读概览'){
  page=doc.addPage(PAGE);pages.push(page);y=794;
  page.drawText('PAPERLENS',{x:L,y,size:9,font,color:C.accent});page.drawText(label,{x:R-font.widthOfTextAtSize(label,9),y,size:9,font,color:C.muted});
  page.drawLine({start:{x:L,y:782},end:{x:R,y:782},thickness:.7,color:C.line});y=761;return page;
 }
 function ensure(h){if(h>690)throw Error('一个报告分区过长，请拆分说明后导出，原文不会被截断。');if(y-h<BOTTOM){newPage(phase==='overview'?'阅读概览 · 续页':'继续读 · '+current.id);if(current)small(current.title,{size:13,color:C.accent,after:12});}}
 function small(s,{size=10,color=C.muted,after=5,width=W,x=L,leading=size+5,uri}={}){const rows=lines(s,size,width);for(const t of rows){ensure(leading+after);const b=y-size;page.drawText(t,{x,y:b,size,font,color});if(uri)link([x,b-2,x+font.widthOfTextAtSize(t,size),b+size],uri);y-=leading;}y-=after;}
 function sourceUri(p){return /^https?:\/\//.test(batch?.report_origin||'')&&/^[a-f0-9]{64}$/.test(p.record.pdf_hash||'')?batch.report_origin+'/api/batch-pdf?sha='+p.record.pdf_hash:p.record.meta?.pdf_url||p.record.meta?.url;}
 function source(ids,p){const rows=ids.map(id=>p.byId.get(id));if(rows.some(x=>!x))throw Error('图解或比喻缺少可回查的来源。');return [...new Set(rows.flatMap(x=>x.pages||[]))].sort((a,b)=>a-b);}
 function section(label){ensure(42);y-=4;small(label,{size:13.5,color:C.accent,after:8,leading:19});}
 function card(label,items,p,{tone='fact',reason='',note=''}={}){
  const width=W-28,blocks=items.map(i=>({item:i,rows:lines(i.text,11.5,width),sources:source(i.evidence_ids||[],p)}));
  const extra=reason?lines(reason,10.5,width):[];const notes=note?lines(note,10,width):[];
  const sources=[...new Set(blocks.flatMap(b=>b.sources))].sort((a,b)=>a-b);
  const refs=sources.map(n=>'第 '+n+' 页'),uri=sourceUri(p);
  const h=40+(blocks.length?blocks.reduce((s,b)=>s+b.rows.length*18+3,0):extra.length*16)+notes.length*15+5;
  ensure(h+10);page.drawRectangle({x:L,y:y-h,width:W,height:h,color:C[tone],borderColor:C.line,borderWidth:.5});page.drawRectangle({x:L,y:y-h,width:3,height:h,color:tone==='warm'?rgb(.75,.51,.22):C.accent});
  let yy=y-13;page.drawText(label,{x:L+14,y:yy-11,size:11,font,color:C.accent});
  let edge=R-14;
  for(let i=refs.length-1;i>=0;i--){
   const w=font.widthOfTextAtSize(refs[i],9);
   if(edge-w<L+20+font.widthOfTextAtSize(label,11))break;
   page.drawText(refs[i],{x:edge-w,y:yy-11,size:9,font,color:C.accent});
   if(uri)link([edge-w-2,yy-14,edge+2,yy],uri+'#page='+sources[i]);
   edge-=w+12;
  }
  yy-=23;
  if(blocks.length)for(const b of blocks){for(const row of b.rows){page.drawText(row,{x:L+14,y:yy-11.5,size:11.5,font,color:C.ink});yy-=18;}yy-=3;}
  else for(const row of extra){page.drawText(row,{x:L+14,y:yy-10.5,size:10.5,font,color:C.muted});yy-=16;}
  for(const row of notes){page.drawText(row,{x:L+14,y:yy-10,size:10,font,color:C.muted});yy-=15;}
  y-=h+12;
 }
 function field(label,f,p,opts){card(label,f.items,p,{reason:f.reason,...opts});}
 function steps(p){const items=p.fields.steps.items;if(!items.length){field('把方法拆开看',p.fields.steps,p);return;}section('把方法拆开看');
  for(let at=0;at<items.length;at+=2){const row=items.slice(at,at+2),width=(W-12)/2,content=row.map(i=>({item:i,rows:lines(i.text,11,width-24),sources:source(i.evidence_ids||[],p)})),h=34+Math.max(...content.map(b=>b.rows.length*17+17))+12;ensure(h+10);
   content.forEach((b,j)=>{const x=L+j*(width+12);page.drawRectangle({x,y:y-h,width,height:h,color:C.fact,borderColor:C.line,borderWidth:.5});page.drawText('第 '+(at+j+1)+' 步',{x:x+12,y:y-21,size:10,font,color:C.accent});let yy=y-42;for(const t of b.rows){page.drawText(t,{x:x+12,y:yy,size:11,font,color:C.ink});yy-=17;}if(b.sources.length){const s='原文第 '+b.sources.join('、')+' 页';page.drawText(s,{x:x+12,y:yy-2,size:9,font,color:C.muted});const uri=sourceUri(p);if(uri)link([x+10,yy-5,x+width-10,yy+10],uri+'#page='+b.sources[0]);}});y-=h+12;
  }
 }
 function analogy(a,p){card(a.title,[a],p,{tone:'warm',note:'比喻只帮助理解：'+a.limit});}
 function diagram(d,p){if(!d)return;const caption=lines(d.caption,10,W-28),limit=lines(d.limit,9.5,W-28),h=162+caption.length*15+limit.length*14;ensure(h+12);page.drawRectangle({x:L,y:y-h,width:W,height:h,color:C.neutral,borderColor:C.line,borderWidth:.5});page.drawText('看图理解 · 助手示意',{x:L+14,y:y-21,size:10,font,color:C.accent});drawReadingDiagram(page,d.type,{x:L+18,y:y-128,width:W-36,height:92,font});let yy=y-144;for(const t of caption){page.drawText(t,{x:L+14,y:yy,size:10,font,color:C.ink});yy-=15;}for(const t of limit){page.drawText(t,{x:L+14,y:yy,size:9.5,font,color:C.muted});yy-=14;}const ss=source(d.evidence_ids||[],p);if(ss.length){const st='对应概念：原文第 '+ss.join('、')+' 页';page.drawText(st,{x:L+14,y:yy-4,size:9,font,color:C.muted});const uri=sourceUri(p);if(uri)link([L+14,yy-7,R-14,yy+8],uri+'#page='+ss[0]);}y-=h+12;}
 const starts=new Map();
 const labels={question:'研究问题',methods:'研究方法',findings:'主要发现',conclusions:'作者结论',limitations:'研究局限',context:'背景',objects:'研究对象'};
 const overview=newPage();outlines.push({title:'从这里开始读',page:overview});
 small(title,{size:22,color:C.accent,leading:29,after:6});
 const count=plan.filter(p=>p.chinese.guide||p.chinese.story?.model).length;
 const status=count+' 篇有中文导读或裝置端廣東話故事，均待核对。';
 small((batch?.query?'检索式：'+batch.query+'    /    ':'')+'本次整理 '+plan.length+' 篇。'+(count?status:'')+
  (count<plan.length?'无导读的论文保留原文摘录，选句可能不完整。':''),{size:10.5,after:8});
 if(batch){
  const failed=(batch.items||[]).filter(i=>i.state==='failed'||i.error);
  const pending=(batch.items||[]).filter(i=>!['done','duplicate','failed'].includes(i.state));
  small('失败 '+failed.length+' 篇，未完成 '+pending.length+' 篇。'+(batch.metrics?.reused_records?'本次复用 '+batch.metrics.reused_records+' 篇已保存的原文和提取记录。':''),{after:6});
  for(const f of failed)small(f.id+'：'+String(f.error?.message||f.error||'请查看批次记录'));
 }
 section('每篇先读这一句');
 for(const [i,p] of plan.entries()){
  const point=mainPoint(p.chinese),tag=p.chinese.guide?.article_label||(p.chinese.review?'综述或观点':'研究论文');
  const line=(i+1)+'   '+p.title;
  const note=point?((p.chinese.guide||p.chinese.story?.model)?'':labels[point.key]+'原文摘录  ')+point.item.text:'缺少正文证据，请核对原始论文。';
  const rows=lines(line,12,W-26),body=lines(note,10.5,W-26);
  const h=rows.length*17+body.length*15+40;
  ensure(h+8);
  const top=y;
  page.drawRectangle({x:L,y:y-h,width:W,height:h,color:C.fact});y-=8;
  small(line,{size:12,color:C.accent,width:W-26,x:L+13,leading:17,after:4});
  small(note,{size:10.5,color:C.ink,width:W-26,x:L+13,leading:15,after:5});
  const refs=point?source(point.item.evidence_ids,p):[];
  small(tag+'    /    '+p.id+(refs.length?'    /    原文第 '+refs.join('、')+' 页':''),{size:9,x:L+13,after:1});
  nav.push({page,rect:[L,top-h,R,top],plan:p});y=top-h-9;
 }
 if(kind!=='papers'){
  current=null;phase='overview';const first=newPage('主题对比 · 研究设计与结论');outlines.push({title:'主题对比',page:first});
  small('这些结论是怎么得来的？',{size:19,color:C.accent,leading:26,after:6});
  small('先看作者用了什么方法，再判断结论适用于哪里。不同条件下的数字不能直接排名。',{size:10.5,after:13});
  for(const [i,p] of plan.entries()){
   const f=p.fields,review=p.chinese.review;
   const items=[['方法',f.methods],[review?'观点':'结论',f.conclusions]].filter(([,field])=>field.items.length).map(([k,field])=>[k,field.items[0]]);
   if(!items.length){
    const alt=f.objects.items[0]||f.context?.items[0]||f.question.items[0]||f.findings.items[0]||f.limitations.items[0];
    if(alt)items.push(['摘录',alt]);
   }
   const name=(i+1)+'   '+p.title;
   ensure(18+lines(name,12.5).length*17+Math.min(360,items.reduce((sum,[,item])=>sum+lines(item.text,10.5,W-92).length*15+6,0)));
   if(kind==='overview')starts.set(p,page);
   small(name,{size:12.5,color:C.accent,leading:17,after:7});
   if(!items.length)small('没有可回查的原文，请检查 PDF。');
   for(const [label,item] of items){
    const ss=source(item.evidence_ids,p),uri=sourceUri(p);
    ensure(lines(item.text,10.5,W-92).length*15+6);
    page.drawText(label,{x:L,y:y-10,size:10,font,color:C.muted});
    if(ss.length){
     const ref='第 '+ss[0]+' 页';page.drawText(ref,{x:R-43,y:y-10,size:9,font,color:C.accent});
     if(uri)link([R-46,y-13,R,y+2],uri+'#page='+ss[0]);
    }
    small(item.text,{size:10.5,x:L+38,width:W-92,color:C.ink,leading:15,after:6});
   }
   y-=6;
  }
 }
 if(kind!=='overview')for(const [i,p] of plan.entries()){
  current=p;phase='article';
  const g=p.chinese.guide,review=p.chinese.review;
  const first=newPage('先看懂 · 第 '+(i+1)+' 篇    /    '+(g?.article_label||(review?'综述或观点':'研究论文')));
  starts.set(p,first);outlines.push({title:p.title,page:first});
  small(p.title,{size:17,color:C.ink,leading:23,after:6});
  small(p.id+'    /    '+(g?'廣東話導讀':'原文题目 · 廣東話導讀')+'    /    打开原始论文',{size:9.5,color:C.accent,uri:sourceUri(p),after:9});
  const f=p.fields;
  function show(name,field,tone='fact'){
   if(field?.items.length)field.items.forEach(item=>card(name+(item.source_excerpt?' · 原文摘录':''),[item],p,{tone}));
  }
  const story=p.chinese.story;
  if(story){
   small(story.notice,{after:10});
   for(const part of story.parts){
    if(!part.items.length){
     small(part.label+'  暫時搵唔到足夠原文解答。',{after:9});
     continue;
    }
    for(const [idx,item] of part.items.entries()){
     card(part.label+(item.source_excerpt?' · 原文摘录':''),[item],p,{note:idx?'':part.hint});
    }
    if(part.key==='question')show('研究對象',f.objects);
    if(part.key==='methods'&&story.analogy)card('打個比喻 · 只供理解',[story.analogy],p,{tone:'warm'});
   }
  }else{
  show('这篇想弄清什么',f.question);
  show('研究对象',f.objects);
  show(review?'作者关注哪些研究':'作者怎么做',f.methods);
  if(f.steps.items.length)steps(p);
  show(review?'已有研究进展':'主要发现',f.findings);
  show('背景或讨论',f.context);
  show(review?'作者的判断':'如何理解结果',f.conclusions);
  }
  if(p.chinese.numbers.length)show('关键数字',{items:p.chinese.numbers});
  show('解读时要注意',{items:p.chinese.boundaries},'neutral');
  if(!story)show('作者提到的局限',f.limitations,'neutral');
  if(!g){
   const missing=['question','methods','findings','conclusions'].filter(k=>!f[k].items.length&&!(review&&['methods','findings'].includes(k)));
   if(missing.length)small('未单独定位的栏目：'+missing.map(k=>labels[k]).join('、')+'。请点击上方原文链接核对。');
  }
  const aids=p.chinese.aids;
  if(aids?.diagram){ensure(270);diagram(aids.diagram,p);}
  for(const a of aids?.analogies||[])analogy(a,p);
 }
 for(const n of nav){page=n.page;link(n.rect,null,starts.get(n.plan));}
 const root=doc.context.obj({Type:'Outlines',Count:outlines.length}),rootRef=doc.context.register(root),items=outlines.map(o=>doc.context.obj({Title:PDFHexString.fromText(o.title),Parent:rootRef,Dest:[o.page.ref,PDFName.of('Fit')]})),refs=items.map(i=>doc.context.register(i));items.forEach((a,i)=>{if(i)a.set(PDFName.of('Prev'),refs[i-1]);if(i+1<refs.length)a.set(PDFName.of('Next'),refs[i+1]);});if(refs.length){root.set(PDFName.of('First'),refs[0]);root.set(PDFName.of('Last'),refs.at(-1));doc.catalog.set(PDFName.of('Outlines'),rootRef);}
 pages.forEach((p,i)=>{page=p;p.drawLine({start:{x:L,y:34},end:{x:R,y:34},thickness:.6,color:C.line});p.drawText('点击页码回到原文核对',{x:L,y:20,size:8.5,font,color:C.muted});const number=(i+1)+' / '+pages.length;p.drawText(number,{x:R-font.widthOfTextAtSize(number,8.5),y:20,size:8.5,font,color:C.muted});p.drawText('回到目录',{x:270,y:20,size:8.5,font,color:C.accent});link([267,17,315,31],null,overview);});
 return new Blob([await doc.save()],{type:'application/pdf'});
}
