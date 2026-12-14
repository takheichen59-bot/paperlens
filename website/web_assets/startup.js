// Allow a shared reading link to work even when the library cannot load.
const sample=new URLSearchParams(location.search).get('preview');
const loading=document.querySelector('#content .loading-state');
const message=loading.querySelector('span');
const reload=loading.querySelector('a');
reload.href=location.href;
const timer=setTimeout(()=>{
 message.textContent='连接时间比平时长。可以再等一会儿，或重新打开。';
},10000);
async function start(){
 if(/^PaperLens-[a-z0-9_-]+\.pdf$/i.test(sample||'')){
  const path='/examples/'+sample;
  message.textContent='正在打开报告…';
  const direct=document.createElement('a');
  direct.href=path+'?download=1';direct.textContent='直接下载 PDF';direct.className='btn primary';
  loading.append(direct);
  const {pdfDelivery}=await import('./pdf-delivery.js');
  const delivery=pdfDelivery();
  await delivery.remote(path,true);
  message.textContent='这份报告可以单独打开，无需加载文献库。';
  reload.href='/';reload.textContent='返回文献检索';
  document.querySelectorAll('a[href^="#"]').forEach(a=>a.setAttribute('href','/'+a.getAttribute('href')));
  return;
 }
 await import('./workspace.js');
}
start().catch(()=>{
 message.textContent='页面资源加载失败。请检查网络，并用已登录 ChatGPT 的浏览器重新打开。';
}).finally(()=>clearTimeout(timer));
