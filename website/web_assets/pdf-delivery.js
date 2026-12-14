// A download request cannot tell us whether the browser saved the file.
// Keep the exact bytes accessible without another search or a new export.
export async function checkPDF(blob,sha){
 if(!(blob instanceof Blob)||!blob.size)throw Error('文件为空，请重新生成 PDF。');
 const header=await blob.slice(0,1024).text();
 if(!header.includes('%PDF-')||!((await blob.slice(-2048).text()).includes('%%EOF')))
  throw Error('PDF 没有完整读到，请重试。');
 if(sha){
  const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  const actual=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  if(sha!==actual)throw Error('PDF 与保存的版本不一致，请刷新页面后重试。');
 }
 return blob.type==='application/pdf'?blob:blob.slice(0,blob.size,'application/pdf');
}

export async function fetchPDFFile(url,{fetchImpl=fetch,signal=AbortSignal.timeout(45000)}={}){
 let response;
 try{response=await fetchImpl(url,{credentials:'same-origin',cache:'no-store',signal});}
 catch{throw Error(signal.aborted?'读取 PDF 超时，请重试。':'无法连接工作区，请检查网络后重试。');}
 const type=response.headers.get('content-type')||'';
 if(response.status===401||response.status===403||type.includes('text/html'))
  throw Error('请刷新页面并登录工作区，再下载 PDF。');
 if(response.status===404)throw Error('找不到这份 PDF，请在批次任务中重新生成文件。');
 if(!response.ok)throw Error('暂时无法读取 PDF（HTTP '+response.status+'），请重试。');
 if(!/^application\/pdf\b/i.test(type))throw Error('工作区没有返回 PDF，请刷新页面后重试。');
 let blob;
 try{blob=await response.blob();}catch{throw Error('文件传输中断，请重试。');}
 return checkPDF(blob,response.headers.get('X-Artifact-SHA256'));
}

export function pdfDelivery(){
 const el=id=>document.getElementById(id),panel=el('pdf-delivery'),dialog=el('pdf-preview');
 const status=el('pdf-status'),name=el('pdf-filename'),actions=el('pdf-actions'),retry=el('pdf-retry');
 const save=el('pdf-save'),open=el('pdf-open'),share=el('pdf-share');
 let current=null,serial=0,preview=null;
 function show(message,label,error=false){
  el('toast').hidden=true;
  panel.hidden=false;
  name.textContent=label;
  status.textContent=message;
  panel.classList.toggle('pdf-problem',error);
 }
 function retire(){
  const url=current?.url;
  // Leave time for a download or a native viewer which has already opened.
  if(url)setTimeout(()=>URL.revokeObjectURL(url),60000);
  current=null;
 }
 function close(){
  serial++;
  panel.hidden=true;
  retire();
  retry.onclick=null;
 }
 el('pdf-dismiss').onclick=close;
 function publish(blob,filename,auto=true,source=''){
  serial++;
  retire();
  retry.hidden=true;retry.onclick=null;
  const url=URL.createObjectURL(blob);
  current={blob,url,filename,source};
  const label=filename+' · '+(blob.size>=1048576?(blob.size/1048576).toFixed(1)+' MB':Math.ceil(blob.size/1024)+' KB');
  save.href=url;save.download=filename;
  // An explicit click can use the Site directly if a host disallows blob downloads.
  const nativeSave=source?.startsWith(location.origin+'/examples/')?source+'?download=1':source;
  actions.hidden=false;
  share.hidden=true;
  if(navigator.share&&navigator.canShare){
   try{
    const file=new File([blob],filename,{type:'application/pdf'});
    if(navigator.canShare({files:[file]})){current.file=file;share.hidden=false;}
   }catch{/* Sharing is optional. */}
  }
  show(auto?'已请求下载。没看到文件？可以打开 PDF 或再存一次。':'PDF 已准备好，可以先阅读或直接保存。',label);
  if(auto){
   try{save.click();}catch{status.textContent='浏览器没有开始下载，请点“另存 PDF”。';}
  }
  if(nativeSave)save.href=nativeSave;
 }
 save.onclick=()=>{status.textContent='已请求下载。没看到文件？可以打开 PDF 或再存一次。';};
 share.onclick=async()=>{
  const selected=current;
  try{await navigator.share({files:[selected.file]});}
  catch(e){if(e.name!=='AbortError'&&current===selected)status.textContent='此浏览器无法分享文件，请选择另存 PDF。';}
 };
 async function deliver(load,filename,{view=false,source='',message='正在读取 PDF…'}={}){
  const id=++serial;
  actions.hidden=true;retry.hidden=true;retry.onclick=null;
  show(message,filename);
  try{
   const blob=await load();
   if(id!==serial)return;
   publish(blob,filename,!view,source);
   if(view)open.click();
  }catch(error){
   if(id!==serial)return;
   show(error.message||'读取 PDF 失败，请重试。',filename,true);
   retry.hidden=false;
   retry.onclick=()=>deliver(load,filename,{view,source,message});
  }
 }
 function remote(href,view=false){
  const u=new URL(href,location.href);
  if(u.origin!==location.origin)return;
  const filename=u.searchParams.get('name')||u.pathname.split('/').pop();
  return deliver(()=>fetchPDFFile(u.href),filename.startsWith('PaperLens-')?filename:'PaperLens-'+filename,{view,source:u.href});
 }
 const prev=el('pdf-prev'),next=el('pdf-next'),info=el('pdf-position'),canvasBox=el('pdf-canvas');
 function stopPreview(){
  if(!preview)return;
  preview.render?.cancel();preview.task?.destroy().catch(()=>{});
  preview=null;
  canvasBox.replaceChildren();
 }
 async function page(view,n){
  view.render?.cancel();
  const ticket=++view.ticket;
  info.textContent='正在打开第 '+n+' 页…';
  prev.disabled=next.disabled=true;
  try{
   const p=await view.doc.getPage(n);
   if(preview!==view||ticket!==view.ticket)return;
   const base=p.getViewport({scale:1});
   const scale=Math.min(1800/base.width,2400/base.height,Math.max(900,canvasBox.clientWidth*devicePixelRatio)/base.width);
   const viewport=p.getViewport({scale}),canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   canvas.setAttribute('aria-label','PDF 第 '+n+' 页');
   view.render=p.render({canvasContext:canvas.getContext('2d'),viewport});
   await view.render.promise;
   if(preview!==view||ticket!==view.ticket)return;
   canvasBox.replaceChildren(canvas);canvasBox.scrollTop=0;
   view.n=n;info.textContent='第 '+n+' / '+view.doc.numPages+' 页';
   prev.disabled=n===1;next.disabled=n>=view.doc.numPages;
  }catch{if(preview===view&&ticket===view.ticket){canvasBox.replaceChildren();info.textContent='预览失败，请打开原文件。';}}
 }
 open.onclick=async()=>{
  if(!current)return;
  stopPreview();
  const view=preview={n:1,ticket:0},item=current;
  el('pdf-native').href=item.source?.startsWith(location.origin+'/examples/')?item.source:item.url;
  el('pdf-save-view').href=save.href;el('pdf-save-view').download=item.filename;
  el('pdf-view-name').textContent=item.filename;
  prev.disabled=next.disabled=true;
  info.textContent='正在打开 PDF…';
  dialog.showModal();
  try{
   const pdfjs=await import('/vendor/pdf.min.mjs');
   const data=await item.blob.arrayBuffer();
   if(preview!==view)return;
   pdfjs.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.min.mjs';
   view.task=pdfjs.getDocument({data,isEvalSupported:false,useSystemFonts:true});
   view.doc=await view.task.promise;
   if(preview===view)await page(view,1);
  }catch{if(preview===view)info.textContent='预览失败，请打开原文件。';}
 };
 prev.onclick=()=>page(preview,preview.n-1);
 next.onclick=()=>page(preview,preview.n+1);
 el('pdf-close').onclick=()=>dialog.close();
 dialog.addEventListener('close',stopPreview);
 return {deliver,publish,remote,close};
}
