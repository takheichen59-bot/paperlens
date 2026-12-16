import {storyKey} from './cantonese-story.js';
import {chineseReadingPlan} from './reading-chinese.js';
import {scientificDisplayTitle} from './research-reading.js';
const re=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const readingTitle=r=>r.reading_card?.source_review?.title_zh||r.reading_card?.title||scientificDisplayTitle(r.meta.title);
const sectionLabels={question:'研究问题',objects:'研究对象',methods:'方法路线',steps:'主要步骤',findings:'主要发现',arguments:'主要论点',conclusion:'作者结论',author_limitations:'作者明确局限',boundaries:'适用边界与核对提示',suggestions:'研究启发（助手建议）'};
function sourceChips(card,ids){const map=new Map(card.evidence.map(e=>[e.id,e]));return `<div class="source-chips">${[...new Set(ids||[])].map(id=>{const e=map.get(id);return e?`<button class="source-chip" data-reading-evidence="${re(id)}">原文 p.${e.pages.join('、')}</button>`:'';}).join('')}</div>`;}
export function renderReadingCard(r){
 const c=r.reading_card;if(!c)return '<section class="record-section"><h2>这篇还没有阅读卡片</h2><p>可以重新读取原论文。旧的提取结果仍然保留。</p><button class="btn small" data-detail-tab="record">查看原始结果</button></section>';
 const p=chineseReadingPlan(r),labels={question:'这篇文章想弄清什么',objects:'主要研究什么材料或对象',methods:'作者是怎么做的',steps:'大致做了哪几步',findings:'最值得注意的发现',conclusions:'作者最后怎么总结',limitations:'还有哪些地方要核对'};
 let html=`<div class="reader-notice"><span class="tag">${p.guide?'中文导读 · 待核对':'中文说明待补充'}</span><p>${re(p.notice)}</p></div><div class="reader-quality">中文内容待用户核对 · 原句和原始结果另行保存</div><nav class="reading-jumps" aria-label="本篇内容导航">${[['question','研究什么'],['objects','研究对象'],['methods','怎么做'],['findings','发现什么'],['conclusion','结论']].map(([id,label])=>`<button class="btn small" data-reading-jump="${id}">${label}</button>`).join('')}</nav>`;
 if(c.article_type?.label==='perspective_or_review')labels.findings='主要论点';
 for(const [name,label]of Object.entries(labels)){
  if(c.article_type?.label==='perspective_or_review'&&['methods','steps'].includes(name))continue;
  const field=p.fields[name],id=name==='conclusions'?'conclusion':name;
  html+=`<section class="record-section reader-section" id="reading-${id}"><h2>${label}</h2>${field.items.length?`<${name==='steps'?'ol':'ul'} class="reader-points">${field.items.map(item=>`<li><p>${re(item.text)}</p>${sourceChips(c,item.evidence_ids)}</li>`).join('')}</${name==='steps'?'ol':'ul'}>`:`<p class="missing-copy">${re(field.reason)}</p>`}</section>`;
 }
 if(p.aids?.analogies?.length)html+=`<section class="record-section reader-analogy"><h2>换个生活里的说法</h2><p class="hint">这些比喻帮助理解，不能当作论文结论。</p>${p.aids.analogies.map(a=>`<h3>${re(a.title)}</h3><p>${re(a.text)}</p><p class="hint">比喻的边界：${re(a.limit)}</p>${sourceChips(c,a.evidence_ids)}`).join('')}</section>`;
 if(p.boundaries.length)html+=`<section class="record-section"><h2>怎么理解这些结果</h2>${p.boundaries.map(i=>`<p>${re(i.text)}</p>${sourceChips(c,i.evidence_ids)}`).join('')}</section>`;
 if(p.numbers.length)html+=`<section class="record-section"><h2>数字要放在什么条件下看</h2><div class="table-wrap"><table class="reader-numbers"><thead><tr><th>说的是什么</th><th>数值</th><th>条件和出处</th></tr></thead><tbody>${p.numbers.map(n=>`<tr><td>${re(n.object)} · ${re(n.quantity)}</td><td>${re(n.value)} ${re(n.unit)}</td><td>${re(n.conditions)} · ${re(n.ownership)}${sourceChips(c,n.evidence_ids)}</td></tr>`).join('')}</tbody></table></div></section>`;
 html+=`<details class="reader-audit"><summary>查看英文原句和原始自动结果</summary><p>点击上面的页码可以打开对应原文。中文说明和自动提取分开保存，均需要核对。</p><p>英文证据 ${c.evidence.length} 条；阅读版本 ${re(c.version)}。</p><button class="btn small" data-detail-tab="record">查看原始自动结果</button><button class="btn small" data-detail-tab="review">记录我的核对意见</button></details>`;
 const story=r[storyKey];
 if(story){
  const intro=story.parts.map(({label,items,hint})=>`<section class="record-section reader-section"><h2>${re(label)}</h2>
   ${items.length?(hint?'<p class="hint">'+re(hint)+'</p>':'')+items.map(i=>'<p>'+(i.source_excerpt?'原文摘錄 · ':'')+re(i.text)+'</p>'+sourceChips(c,i.evidence_ids)).join(''):'<p>暫時搵唔到足夠原文解答。</p>'}</section>`).join('');
  const a=story.analogy;
  html='<div class="reader-notice-story story-status">'+re(story.notice)+'</div>'+(story.model?'':'<button class="btn small" data-story-copy>複製廣東話講解指令同原句</button><p class="hint">只會複製到剪貼簿。貼去其他服務之前，請確認你有權分享原文。</p>')+intro+(a?'<section class="record-section"><h2>打個比喻 · 只供理解</h2><p>'+re(a.text)+'</p>'+sourceChips(c,a.evidence_ids)+'</section>':'')+'<details open><summary>查看原有閱讀卡同提取紀錄</summary>'+html+'</details>';
 }
 return html;
}
export function renderReadingInspector(r,id){const c=r.reading_card,e=c?.evidence.find(e=>e.id===id)||c?.evidence[0];if(!e)return '';const raw=new Map(r.raw_blocks.map(b=>[b.block_id,b]));return `<aside class="evidence-inspector" id="evidence-inspector"><div class="inspector-header">阅读证据回查</div><div class="inspector-body"><div class="inspector-meta">原论文 p.${e.pages.join('、')} · 规范化原文</div><blockquote class="inspector-quote">${re(e.text)}</blockquote><button class="btn small" data-view-pdf="${re(r.id)}" data-page="${e.pages[0]}">打开对应原文页</button><p class="inspector-footnote">规范化文本已映射到原始字符区间；定位校验不证明中文解释或科学归属正确。</p><details class="candidates-details"><summary>原始片段与字符位置</summary>${e.parts.map(p=>`<p class="hash">p.${p.page} · ${re(p.block_id)} · ${p.start}–${p.end}</p><pre class="reader-raw">${re(Array.from(raw.get(p.block_id).text).slice(p.start,p.end).join(''))}</pre>`).join('')}</details><details class="candidates-details"><summary>文件与阅读版本</summary><p class="hash">${re(r.pdf_hash)}<br>${re(c.version)}</p></details></div><div id="pdf-container"></div></aside>`;}
export function readingFieldState(r,field){const c=r.reading_card;if(!c){const available=r.available_fields?.includes(field)??!!r[field]?.length;return {available,label:available?'已提取':'缺失'};}const f=c.fields[field],name=field==='conclusions'?'conclusion':field,g=c.source_review;if(r.guided_fields?.includes(name)||g?.[name]?.length)return {available:true,label:'有来源要点'};if(f?.status==='not_applicable')return {available:true,label:'类型不适用'};return {available:!!f?.evidence_ids?.length,label:f?.evidence_ids?.length?'原文候选':'需补充'};}
