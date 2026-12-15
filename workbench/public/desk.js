'use strict'
const $=id=>document.getElementById(id)
const labels={approve:'认可',revise:'需调整',hold:'暂缓'}
const priority={P0:'优先处理',P1:'重点改进',P2:'后续优化'}
const statusLabels={open:'待跟进',note:'仅留评',done:'已完成'}
const iconPaths={
 reload:'M20 10a8 8 0 1 0-1.7 7M20 4v6h-6',
 plus:'M12 5v14M5 12h14',x:'M6 6l12 12M18 6 6 18',
 play:'M7 4l13 8L7 20z',video:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z',
 history:'M3 11a9 9 0 1 1 2.1 7M3 5v6h6M12 7v6l3 2',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
 out:'M6 18 18 6M7 6h11v11',
 grid:'M4 4h6v6H4zM14 4h6v6h-6zM14 14h6v6h-6zM4 14h6v6H4z',
 list:'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
 edit:'M15.8 4.2a2.8 2.8 0 0 1 4 4L8.5 19.5 3 21l1.5-5.5ZM14 6l4 4M14 21h7',
 copy:'M8 8h12v13H8zM4 15V3h11',
 download:'M4 16v4h16v-4M12 3v12M7 10l5 5 5-5',
 star:'M12 2.7l2.9 6 6.6 1-4.8 4.6 1.2 6.6-5.9-3.1-5.9 3.1 1.2-6.6-4.8-4.6 6.6-1z',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9.5 9a2.5 2.5 0 1 1 4 2C12.5 11.8 12 12 12 14M12 17v.2',
 check:'M4 12l5 5L20 6', compare:'M9 4H4v16h5M15 4h5v16h-5M12 2v20',
 empty:'M4 5h16v15H4zM8 3v4m8-4v4M8 11h8m-8 4h5',
 pen:'M6 15l4-9 10-3-3 10-9 4-5 4zM3 21l9-9M15 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 cube:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',
 eye:'M2 12Q12 -3 22 12 12 27 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
}
function icon(id){
 return `<svg class="ic ic-${id}" aria-hidden="true" viewBox="0 0 24 24" fill="${id==='play'?'currentColor':'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75"><path d="${iconPaths[id]}"/></svg>`
}
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]))
const pressed=(el,v)=>el.setAttribute('aria-pressed',v?'true':'false')
const read=k=>{try{return localStorage.getItem('shanhai.desk.'+k)}catch{return null}}
const write=(k,v)=>{try{if(v==null)localStorage.removeItem('shanhai.desk.'+k);else localStorage.setItem('shanhai.desk.'+k,v);return true}catch{return false}}
let state,group='all',topic='all',statusFilter='open',pending=false,listMode=read('layout')==='list'
let visible=[],editing=null,toastTimer,loading=false,saving=false,mutation=0
function notify(message){
 clearTimeout(toastTimer);$('toast').textContent=message;$('toast').hidden=false
 toastTimer=setTimeout(()=>$('toast').hidden=true,3300)
}
function external(url,html,cls=''){
 return url?`<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener">${html}</a>`:''
}
function empty(title,desc,actions=''){
 return `<div class="empty">${icon('empty')}<h3>${title}</h3><p>${desc}</p>${actions}</div>`
}
function dateText(iso){return iso.slice(5,10).replace('-',' 月 ')+' 日'+(iso.length>10?' '+iso.slice(11,16):'')}
async function request(url,body){
 const options={cache:'no-store'}
 if(body){options.method='POST';options.headers={'Content-Type':'application/json','X-Desk-Token':state.token};options.body=JSON.stringify(body)}
 let r
 try{r=await fetch(url,options)}catch{throw Error('未连接本机服务，请双击启动文件，再点右上角刷新。')}
 const result=await r.json()
 if(!r.ok){const e=Error(result.error||'请求未完成。');e.status=r.status;throw e}
 return result
}
function connect(ok){
 $('light').className=ok?'on':'off'
 $('syncText').textContent=ok?'本地已连接':'重新连接'
}
// The pre-split server keeps its original role table in memory, but serves
// these browser files from disk. Never forward reviews, tokens or query data.
function legacyTarget(next,loc){
 if(loc.origin!=='http://127.0.0.1:57319'||!next.roles.creature_design||
    next.roles.creature_art||next.roles.creature_motion||
    !next.alerts.some(a=>a.endsWith(' · 未知岗位')))return ''
 const hash=['#next','#builds','#home'].includes(loc.hash)?loc.hash:''
 return 'http://127.0.0.1:57320/'+hash
}
// Keep the original itemId across research issues, including archived cards.
const researchNames=new Map([
 ['research_tech','技术研究'],['research_game','游戏设计研究'],['research_motion','专业动作设计研究']
])
function researchRole(id){
 const match=/^r[1-9][0-9]*-([a-z]+)$/.exec(id)
 const role=match&&'research_'+match[1]
 return researchNames.has(role)?role:null
}
// Each media file has its own directory. A technical paper can name a
// companion Zheng viewer. Hand each page only its peer's local media tag.
function pairStudies(items){
 const page=/^\/media\/([0-9a-f]{20})\/Shanhai-(Research|Zheng)-[IVXLCDM]+\.html(?:#[a-zA-Z0-9_-]+)?$/
 const peers=new Map()
 for(const item of items){
  if(item.role!=='research_tech')continue
  const urls=(item.links||[]).map(link=>page.exec(link.url))
  const paper=urls.find(u=>u?.[2]==='Research'),model=urls.find(u=>u?.[2]==='Zheng')
  if(!paper||!model)continue
  peers.set(paper[1],model[1])
  peers.set(model[1],paper[1])
 }
 for(const item of items)for(const link of item.links||[]){
  const other=peers.get(page.exec(link.url)?.[1])
  if(other)link.url=link.url.replace('.html','.html?peer='+other)
 }
}
function researchView(data){
 for(const item of data.items||[]){
  const role=researchRole(item.id)
  if(role&&item.role==='lead'&&item.group==='dev'&&item.slot===role){
   item.role=role;item.group='research'
   data.roles[role]=researchNames.get(role)
   data.compatResearch=true
  }
 }
 for(const review of data.reviews||[]){
  const role=researchRole(review.itemId)
  if(role&&review.role==='lead')review.role=role
 }
 if(data.items)pairStudies(data.items)
 return data
}
function hasDrafts(){
 try{
  for(let n=0;n<localStorage.length;n++)
   if(localStorage.key(n)?.startsWith('shanhai.desk.draft.'))return true
  return false
 }catch{return true}
}
async function refresh(manual=false){
 if(loading||editing||saving)return
 loading=true
 const stamp=mutation
 $('sync').classList.add('loading')
 try{
  const next=researchView(await request('/api/state'))
  if(editing||saving||mutation!==stamp)return
  const target=legacyTarget(next,location)
  if(target&&!hasDrafts()){
   location.replace(target)
   return
  }
  connect(true)
  // Older long-running local servers still use the previous display label.
  if(next.roles.creature_motion==='异兽技能动作')next.roles.creature_motion='异兽动作设计'
  const changed=JSON.stringify(state)!==JSON.stringify(next)
  state=next
  $('waiting').hidden=true;$('global').disabled=false
  $('warning').hidden=!state.alerts.length;$('warning').textContent=state.alerts.join('　/　')
  if(target){
   const warning=$('warning'),details=document.createElement('details')
   details.innerHTML='<summary>查看旧版诊断</summary>'
   details.appendChild(document.createTextNode(warning.textContent))
   warning.innerHTML='旧版工作台缺少异兽岗位。未提交的草稿只保存在此地址，请先在此页保存。 '+
    external(target,'打开完整工作台 ↗','btn outline')
   warning.appendChild(details)
  }
  if(changed||manual){render();renderPage()}
  if(manual)notify(changed?'已读取最新成果':'已是最新内容')
 }catch(e){
  connect(false);$('warning').textContent=e.message;$('warning').hidden=false
  $('waiting').hidden=true
 }finally{loading=false;$('sync').classList.remove('loading')}
}
function page(){return ['next','builds'].includes(location.hash.slice(1))?location.hash.slice(1):'home'}
function renderPage(){
 const p=page()
 for(const a of document.querySelectorAll('[data-page]')){
  const selected=a.dataset.page===p
  $(a.dataset.page).hidden=!selected
  if(selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
 }
 document.title=({home:'成果总览',next:'迭代清单',builds:'版本库'})[p]+' · 山海行'
}
function pin(){return state.builds.find(b=>b.version===state.pin.version)}
function hero(){
 const [newest,previous]=state.builds,stable=pin(),old=stable&&stable!==newest?stable:previous
 if(!newest){$('hero').innerHTML=empty('暂无可玩版本','将正式试玩包放入 outputs 后刷新。');return}
 const lines=({9:'狰的头肩与前掌、猎人的肩背与肘部、洄水滩断岸',
               10:'近看狰的毛流与斑纹、猎人的布衣和水边的湿岩'})[newest.number]||newest.name
 const mainName=newest.version
 $('hero').innerHTML=`
  ${state.cover?'<div class="art"><img alt="" src="'+esc(state.cover)+'"></div>':''}
  <div class="heroText">
   <div class="heroMeta"><span>最新试玩　${esc(mainName)}</span><b></b>${esc(newest.date.replaceAll('-','.'))}${stable===newest?'　·　已标记稳定':''}</div>
   <h1>雾谷伏狰</h1>
   <p>${esc(lines)}</p>
   <div class="heroActions">
    ${external(newest.play,icon('play')+'试玩 '+esc(mainName),'btn light')}
    ${old?external(old.play,icon('history')+(old===stable?'稳定版 ':'上一版 ')+esc(old.version),'btn glass'):''}
    ${external(newest.compare,icon('compare')+'画面对照','btn ghost')}
    ${external(newest.video,icon('video')+'观看预览','btn ghost')}
   </div>
  </div>
  ${state.cover?'<div class="credit">设定原画　/　洄水滩</div>':''}`
}
const isStudy=item=>item.group==='dev' && /^s[0-9]+-/.test(item.id)
function studies(){
 const host=$('studies')
 const slots=['character','camera','animation','environment']
 const studies=state.items.filter(i=>isStudy(i)&&slots.includes(i.role))
 const latest=studies.filter(i=>i.latest)
 // Surface the newest study first, preserving the established role order within a round.
 const round=i=>Number(i.id.slice(1,i.id.indexOf('-')))
 const links=slots.flatMap(r=>latest.filter(i=>i.role===r)).sort((a,b)=>round(b)-round(a)).map(i=>{
  const first=i.links[0]
  return external(first.url,esc(first.label)+icon('out'),'studyLink')
 })
 const prior=studies.filter(i=>!i.latest).map(i=>external(i.links[0].url,esc(i.title)+icon('out'),'studyLink'))
 host.hidden=!links.length&&!prior.length
 host.innerHTML='<strong>开发组研究样件</strong><span>独立于试玩</span>'+links.join('')+
  (prior.length?'<details class="priorStudies"><summary>往期样件 · '+prior.length+'</summary>'+prior.join('')+'</details>':'')
}
const mine=id=>state.reviews.filter(x=>x.itemId===id)
const itemById=id=>id==='project'?state.project:state.items.find(i=>i.id===id)
function tab(label,value,n,chosen,attr){
 return `<button data-${attr}="${value}" aria-pressed="${value===chosen}">${label}<i>${n}</i></button>`
}
function roleOptions(input){
 const before=input.value
 input.innerHTML='<option value="">全部岗位</option>'+Object.entries(state.roles).map(([k,name])=>`<option value="${k}">${esc(name)}</option>`).join('')
 input.value=before||''
}
function titleFor(item){return esc(state.roles[item.role])}
function itemImg(item){
 const variant=item.id==='v9-lands'?'marsh':item.id==='v9-creatures'?'cat':(item.species||item.weapon)?'plate':''
 return `<img loading="lazy" class="${variant}" src="${esc(item.cover)}" alt="${esc(item.title)}">`
}
function card(item){
 const reviews=mine(item.id),r=reviews[0],link=item.links[0],isDesign=item.group==='design'
 const flag=r?`<span class="flag ${r.verdict}">${r.rating?icon('star')+' '+r.rating+' · ':''}${labels[r.verdict]}</span>`:'<span class="flag"><b></b>待评价</span>'
 return `<article class="card" data-item="${item.id}">
  <button class="thumb" data-edit="${item.id}" aria-label="查看并评价 ${esc(item.title)}">
   ${itemImg(item)}<span class="stamp">${isDesign?'设定':isStudy(item)||item.group==='research'?'研究':'实机'} · ${esc(item.version)}</span>
  </button>
  <div class="inner">
   <div class="owner"><span>${icon(isDesign?'pen':'cube')}${titleFor(item)}</span>${flag}</div>
   <h3><button data-edit="${item.id}">${esc(item.title)}</button></h3>
   <p>${esc(item.summary)}</p>
   <div class="cardfoot">${external(link.url,esc(link.label)+icon('out'),'visit')}
    <button data-edit="${item.id}" class="reviewBtn">${icon('edit')}${r?'查看评价 · '+reviews.length:'评价与指导'}</button>
   </div>
  </div>
 </article>`
}
function renderCards(){
 const all=state.items.filter(x=>x.latest)
 const n=q=>q==='all'?all.length:all.filter(x=>x.group===q).length
 $('groups').innerHTML=tab('全部成果','all',n('all'),group,'group')+tab('开发组','dev',n('dev'),group,'group')+tab('设计组','design',n('design'),group,'group')+
  (n('research')?tab('研究组','research',n('research'),group,'group'):'')
 const needle=$('query').value.toLowerCase().trim(),role=$('role').value
 const inGroup=all.filter(x=>(group==='all'||group===x.group)&&(!role||x.role===role))
 const topics=new Map()
 if(group==='design')for(const item of inGroup){
  const name=item.species||item.weapon||(item.role==='world_design'?'猎场':'')
  if(!name)continue
  if(!topics.has(item.slot))topics.set(item.slot,{name,attr:item.species?'species':item.weapon?'weapon':'topic',count:0})
  topics.get(item.slot).count++
 }
 const rail=$('species')
 rail.hidden=topics.size<2
 if(rail.hidden||!topics.has(topic))topic='all'
 rail.innerHTML=rail.hidden?'':tab('全部专题','all',inGroup.length,topic,'topic')+
  Array.from(topics,([key,t])=>tab(esc(t.name),key,t.count,topic,t.attr)).join('')
 const choices=inGroup.filter(x=>(topic==='all'||x.slot===topic)&&
  [x.title,x.summary,x.version,state.roles[x.role],x.species,x.weapon,x.ask].join(' ').toLowerCase().includes(needle))
 const todo=choices.filter(x=>!mine(x.id).length)
 $('pendingCount').textContent=todo.length
 visible=pending?todo:choices
 $('cards').classList.toggle('listmode',listMode)
 pressed($('pending'),pending);pressed($('list'),listMode);pressed($('grid'),!listMode)
 $('cards').innerHTML=visible.map(card).join('')||empty('没有匹配的成果',pending?'当前筛选下没有待评价成果。':'可以切换岗位或搜索其他关键词。','<button class="btn outline" data-clear="1">清空筛选</button>')
 const owners=new Set(visible.map(i=>i.role))
 $('deskCount').textContent=`已显示 ${owners.size} 个岗位的 ${visible.length} 份成果　·　旧稿保留在版本库`
 if(state.compatResearch&&group==='research')$('deskCount').textContent+='　·　兼容模式，旧服务导出的交接单按制作统筹归档，请按稿件编号核对。'
}
function renderQueue(){
 const all=state.reviews
 $('statuses').innerHTML=Object.entries(statusLabels).map(([k,v])=>tab(v,k,all.filter(r=>r.status===k).length,statusFilter,'filter')).join('')+tab('全部','all',all.length,statusFilter,'filter')
 const role=$('reviewRole').value,prio=$('prioFilter').value
 const rows=all.filter(r=>(r.status===statusFilter||statusFilter==='all')&&(!role||r.role===role)&&(!prio||r.priority===prio))
 if(statusFilter==='open')rows.sort((a,b)=>a.priority.localeCompare(b.priority)||a.role.localeCompare(b.role))
 $('queue').innerHTML=rows.map(r=>{
  const item=itemById(r.itemId)
  const move=(status,label,cls='plain')=>`<button class="btn ${cls}" data-status="${status}" data-id="${r.id}">${label}</button>`
  return `<article class="entry">
    <span class="priority ${r.priority}">${r.priority}</span>
    <div class="entrybody">
     <div class="entrymeta">${esc(r.version)}　/　${r.itemId==='project'?'全项目':titleFor(r)}　·　${dateText(r.updatedAt)}　·　${labels[r.verdict]} ${r.rating?' · '+r.rating+' 星':''}　<span>${statusLabels[r.status]}</span></div>
     <h3>${esc(r.title)}</h3><p>${esc(r.text||'仅评分')}</p>
     <div class="buttons">
      ${item?.links?external(item.links[0].url,'查看原成果'+icon('out'),'visit'):''}
      ${item?`<button class="visit" data-edit="${r.itemId}" data-id="${r.id}">编辑评价</button>`:''}
      ${r.status==='open'?move('note','仅保留评价'):''}
     </div>
    </div>
    <div class="entryAction">${r.status==='open'?move('done',icon('check')+'标为完成','outline'):r.text.trim()?move('open',r.status==='done'?'重新跟进':'带入下一轮','outline'):''}</div>
   </article>`
 }).join('')||empty(statusFilter==='open'&&!role&&!prio?'暂无待跟进的方向':'没有符合条件的记录','在成果卡片上写下评价，或给整个项目留一条指导。','<a class="btn outline" href="#home">浏览成果</a>')
}
function versions(){
 const selected=pin()
 $('baseline').textContent=selected?'已指定 '+selected.version+' 为稳定版。新版本发布后，此标记仍会保留。':'还没有指定稳定版。首页默认提供前一版试玩。'
 $('unpin').hidden=!state.pin.version
 $('versions').innerHTML=state.builds.map((v,i)=>{
  const links=[['video','预览'],['compare','对照'],['report','验收'],['manual','团队'],['motion','动作'],['source','源码']]
  return `<article class="version">
   <div class="vernum">${esc(v.version)}</div>
   <div class="vercopy"><h3>${esc(v.name)} ${!i?'<span class="mark">最新</span>':''}${v===selected?'<span class="mark safe">稳定版</span>':''}</h3>
   <div class="verlinks">${esc(v.date)} ${links.map(([k,l])=>external(v[k],l+icon('out'),'visit')).join('')}</div></div>
   <div class="buttons">${v===selected?'<span class="pinned">'+icon('check')+' 已标记</span>':`<button data-pin="${v.version}" class="btn plain">设为稳定版</button>`}
   ${external(v.play,icon('play')+'试玩','btn outline')}</div></article>`
 }).join('')||empty('暂无版本','目前还没有可打开的发布包。')
 const old=state.items.filter(i=>!i.latest)
 $('archiveWrap').hidden=!old.length;$('archive').innerHTML=old.map(card).join('')
}
function render(){
 const n=state.reviews.filter(x=>x.status==='open').length
 $('num').textContent=n;$('num').hidden=!n
 roleOptions($('role'));roleOptions($('reviewRole'))
 hero();studies();renderCards();renderQueue();versions()
}
function textHint(msg){
 $('formMessage').textContent=msg;$('formMessage').hidden=!msg
}
function formChanged(){
 if(!editing)return
 $('chars').textContent=$('text').value.length+' / 3000'
 $('prio').disabled=!$('carry').checked
 $('save').textContent=editing.review?'保存修改':$('carry').checked?'保存并带入下轮':'保存评价'
 for(const b of $('stars').querySelectorAll('button')){
  b.classList.toggle('filled',+b.dataset.score<=editing.rating)
  pressed(b,+b.dataset.score===editing.rating)
 }
 $('score').textContent=editing.rating?editing.rating+' / 5':'选填'
 for(const b of $('verdicts').querySelectorAll('button'))pressed(b,b.dataset.verdict===editing.verdict)
}
function payload(){
 return {itemId:editing.item.id,version:editing.item.version,id:editing.review?.id,revision:editing.revision,text:$('text').value,priority:$('prio').value,rating:editing.rating,verdict:editing.verdict,carry:$('carry').checked}
}
function storeDraft(){
 if(!editing)return
 formChanged();textHint('')
 const ok=write(editing.key,JSON.stringify(payload()))
 $('draft').textContent=ok?'草稿保存在本浏览器':'浏览器无法保存草稿'
 $('discard').hidden=!ok
}
function openReview(id,rid=null,ignoreDraft=false){
 if(saving)return
 const item=itemById(id)
 if(!item)return notify('未找到该成果，请刷新后重试。')
 const isProject=id==='project',prior=mine(id)
 const review=prior.find(r=>r.id===rid)
 if(rid&&!review)return notify('评价已更新，请刷新。')
 const key='draft.'+id+'.'+(rid||item.version)
 let draft
 try{draft=ignoreDraft?null:JSON.parse(read(key)||'null')}catch{}
 const source=draft||review
 const index=visible.findIndex(x=>x.id===id)
 editing={item,review,key,index,revision:state.revision,rating:source?.rating||0,verdict:source?.verdict||'revise'}
 $('editor').classList.toggle('global',isProject)
 $('editorStep').textContent=isProject?'全项目　/　'+(review?.version||item.version):[item.version,state.roles[item.role],index>=0?(index+1)+' / '+visible.length:'往期成果'].join('　/　')
 $('prev').hidden=$('forward').hidden=index<0||isProject
 $('prev').disabled=index<=0;$('forward').disabled=index>=visible.length-1
 $('editorTitle').textContent=review?'编辑评价':isProject?'全局指导':'评价与指导'
 const past=prior.length?`<div class="past"><h4>已有记录 · ${prior.length}</h4>${prior.map(r=>`<button type="button" class="record" data-edit="${id}" data-id="${r.id}"><span>${esc(r.version)}　${labels[r.verdict]}${r.rating?' · '+r.rating+' 星':''}　${statusLabels[r.status]}　${dateText(r.updatedAt)}</span><strong>${esc(r.text||'仅评分')}</strong></button>`).join('')}</div>`:''
 $('reviewInfo').innerHTML=isProject?`<h2>下一轮往哪里走</h2><p>记录整个项目的优先事项。单个模型、招式或场景的具体意见，也可在对应成果中提交。</p>${past}`:
 `<div class="bigpic">${itemImg(item)}</div><h2>${esc(item.title)}</h2><p>${esc(item.summary)}</p><div class="links">${item.links.map(l=>external(l.url,esc(l.label)+icon('out'),'btn outline')).join('')}</div><div class="ask"><b>建议观察</b>${esc(item.ask)}</div>${past}`
 $('textLabel').textContent=isProject?'方向与目标':'具体意见'
 $('text').placeholder=isProject?'例如，下一轮优先改善形体，先保留当前的攻击节奏。':'哪一处最影响体验？希望下一轮怎么改？'
 $('text').value=source?.text||''
 $('prio').value=source?.priority||'P1'
 $('carry').checked=draft?draft.carry:review?review.status==='open':true
 $('draft').textContent=draft?'已恢复本地草稿':''
 $('discard').hidden=!draft
 $('verdicts').parentElement.hidden=isProject
 $('stars').parentElement.hidden=isProject
 textHint(draft&&review&&draft.revision!==state.revision?'其他记录有更新，请核对原评价与草稿后再保存。':'')
 formChanged()
 if(!$('editor').open)$('editor').showModal()
 $('editor').scrollTop=0
 $('reviewInfo').scrollTop=0
 if(isProject)$('text').focus()
}
function closeEditor(){
 if(saving)return
 $('editor').close();editing=null
}
async function saveReview(e){
 e.preventDefault()
 if(!editing||saving)return
 const p=payload()
 if(!p.text.trim()&&(p.carry||!p.rating)){
  textHint(p.carry?'请写下需要跟进的方向。只打分时可取消「带入下一轮」。':'请填写意见或选择评分。')
  $('text').focus();return
 }
 const current=editing
 saving=true;mutation++;$('save').disabled=true
 try{
  const response=await request('/api/save',p)
  Object.assign(state,researchView(response));write(current.key,null)
  saving=false;closeEditor();render()
  notify(p.carry?'已保存，方向已写入下一轮交接单':'评价已保存')
 }catch(e){
  textHint(e.message+(e.status===409?' 关闭后刷新即可恢复草稿。':''))
 }finally{saving=false;$('save').disabled=false}
}
async function change(path,p,msg){
 if(saving)return
 saving=true;mutation++
 try{
  Object.assign(state,researchView(await request(path,p)));render();notify(msg)
 }catch(e){notify(e.message)}
 finally{saving=false}
}
function setStable(version){
 return change('/api/stable',{revision:state.pin.revision,version},version?'已将 '+version+' 设为稳定版':'已切回自动选择上一版')
}
function navigate(delta){if(editing&&visible[editing.index+delta])openReview(visible[editing.index+delta].id)}
function layout(useList){listMode=useList;write('layout',useList?'list':'grid');renderCards()}
$('stars').innerHTML=[1,2,3,4,5].map(n=>`<button type="button" data-score="${n}" title="${n} 星，再次点击取消" aria-label="${n} 星">${icon('star')}</button>`).join('')
document.addEventListener('click',e=>{
 const t=e.target.closest('button')
 if(!t||t.disabled||!state)return
 const d=t.dataset
 if(d.group){group=d.group;topic='all';$('role').value='';renderCards()}
 if(d.species||d.weapon||d.topic){topic=d.species||d.weapon||d.topic;renderCards()}
 if(d.clear){group='all';topic='all';pending=false;$('role').value='';$('query').value='';renderCards()}
 if(d.edit)openReview(d.edit,d.id||null)
 if(d.filter){statusFilter=d.filter;renderQueue()}
 if(d.score&&editing){editing.rating=editing.rating===+d.score?0:+d.score;storeDraft()}
 if(d.verdict&&editing){editing.verdict=d.verdict;storeDraft()}
 if(d.pin)setStable(d.pin)
 if(d.status)change('/api/status',{revision:state.revision,id:d.id,status:d.status},'已更新为「'+statusLabels[d.status]+'」')
})
$('global').onclick=()=>openReview('project')
$('unpin').onclick=()=>setStable(null)
$('prev').onclick=()=>navigate(-1);$('forward').onclick=()=>navigate(1)
$('pending').onclick=()=>{pending=!pending;renderCards()}
$('grid').onclick=()=>layout(false);$('list').onclick=()=>layout(true)
$('role').onchange=()=>{
 const role=$('role').value
 if(role)group=state.items.find(x=>x.role===role)?.group||'all'
 topic='all';renderCards()
}
$('query').oninput=renderCards
$('reviewRole').onchange=$('prioFilter').onchange=renderQueue
$('help').onclick=()=>$('info').showModal();$('closeHelp').onclick=()=>$('info').close()
$('text').oninput=$('prio').onchange=$('carry').onchange=storeDraft
$('discard').onclick=()=>{if(!editing)return;write(editing.key,null);openReview(editing.item.id,editing.review?.id,true)}
$('reviewForm').onsubmit=saveReview
$('dismiss').onclick=closeEditor
$('editor').oncancel=e=>{e.preventDefault();closeEditor()}
$('editor').addEventListener('click',e=>{if(e.target===$('editor')&&e.clientX!==undefined){const b=$('editor').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeEditor()}})
$('sync').onclick=()=>refresh(true)
$('copy').onclick=async()=>{
 try{
  const r=await fetch('/api/next',{cache:'no-store'})
  if(!r.ok)throw Error()
  const text=await r.text()
  try{await navigator.clipboard.writeText(text)}
  catch{
   const area=document.createElement('textarea');area.value=text;document.body.appendChild(area)
   area.select();const ok=document.execCommand('copy');area.remove();if(!ok)throw Error()
  }
  notify('待办已复制')
 }catch{notify('复制失败，可用「导出交接单」保存。')}
}
window.addEventListener('hashchange',()=>{if(state){renderPage();window.scrollTo(0,0)}})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
setInterval(()=>{if(!document.hidden)refresh()},30000)
refresh()
