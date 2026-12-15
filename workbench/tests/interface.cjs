// DOM contract test. The test service always writes to a temporary directory.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const base=path.resolve(__dirname,'../..')
const dom=require(require.resolve('@mixmark-io/domino',{paths:[base+'/work/v10/Shanhai-X-src',base+'/work/v9/Shanhai-IX-src',base+'/work']}))
const server=spawn('python3',['-B','-u','-c',[
 'from workbench.server import Desk','from tempfile import TemporaryDirectory','from threading import Thread',
 'with TemporaryDirectory() as tmp, Desk(0,data=tmp) as s:',
 ' t=Thread(target=s.serve_forever,daemon=True);t.start();print(s.url)',
 ' try:input()',
 ' finally:s.shutdown();t.join()'
].join('\n')],{cwd:base,stdio:['pipe','pipe','inherit']})
server.stdout.once('data',line=>test(line.toString().trim()).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.stdin.end('\n')))
async function testResearch(ctx,run,$,initial){
 const paper='/media/'+'a'.repeat(20)+'/Shanhai-Research-II.html'
 const model='/media/'+'b'.repeat(20)+'/Shanhai-Zheng-IV.html'
 const fixture=[
   {role:'lead',id:'r2-tech',slot:'research_tech',group:'dev',links:[{url:paper+'#quality'},{url:model}]},
   {role:'camera',links:[{url:model+'#full'},{url:paper+'#method'},{url:'https://example.invalid/'+model}]}
 ]
 run('researchView')({roles:{},items:fixture})
 assert.equal(fixture[0].links[0].url,paper+'?peer='+'b'.repeat(20)+'#quality')
 assert.equal(fixture[0].links[1].url,model+'?peer='+'a'.repeat(20))
 assert.equal(fixture[1].links[0].url,model+'?peer='+'a'.repeat(20)+'#full')
 assert.equal(fixture[1].links[1].url,paper+'?peer='+'b'.repeat(20)+'#method')
 assert.equal(fixture[1].links[2].url,'https://example.invalid/'+model)
 const keys=['tech','game','motion']
 const old={...initial,roles:{...initial.roles},items:initial.items.filter(i=>i.group!=='research'),reviews:[]}
 function publish(issue){
   for(const key of keys){
     const slot='research_'+key
     delete old.roles[slot]
     for(const item of old.items)if(item.slot===slot)item.latest=false
     old.items.push({...initial.items[0],role:'lead',slot,id:'r'+issue+'-'+key,group:'dev',latest:true,
       version:'第'+issue+'期',links:[{label:'研究',url:'/study-'+issue+'.html#'+key}]})
   }
 }
 const copy=o=>JSON.parse(JSON.stringify(o))
 ctx.fetch=async (route,init)=>{
   if(route==='/api/state')return {ok:true,json:async()=>copy(old)}
   assert.equal(route,'/api/save')
   const payload=JSON.parse(init.body)
   const review={...payload,id:'review-'+payload.itemId,role:'lead',title:'研究',status:'open',
     createdAt:'2026-12-15T10:00:00',updatedAt:'2026-12-15T10:00:00'}
   old.reviews.unshift(review)
   return {ok:true,json:async()=>copy({reviews:old.reviews,revision:++old.revision})}
 }
 for(const issue of [1,2]){
   publish(issue)
   await run('refresh(true)')
   $('groups').querySelector('[data-group="research"]').click()
   assert.equal($('cards').querySelectorAll('article').length,3)
   assert($('deskCount').textContent.includes('兼容模式'))
   for(const key of keys){
     const role='research_'+key,id='r'+issue+'-'+key
     $('role').value=role;$('role').onchange()
     assert.equal($('cards').querySelectorAll('article').length,1)
     const card=$('cards').querySelector('[data-item="'+id+'"]')
     assert(card.querySelector('.stamp').textContent.includes('研究'))
     assert.equal(card.querySelector('a').getAttribute('href'),'/study-'+issue+'.html#'+key)
     if(issue===2){
       const previous=$('archive').querySelector('[data-item="r1-'+key+'"]')
       assert.equal(previous.querySelector('a').getAttribute('href'),'/study-1.html#'+key)
       assert(previous.textContent.includes('查看评价'))
       assert(!card.textContent.includes('查看评价'))
     }
     card.querySelector('[data-edit]').click()
     $('text').value='跟进 '+id;$('text').oninput()
     await run('saveReview({preventDefault(){}})')
     assert.equal(run('state.reviews[0].role'),role)
   }
 }
 await run('refresh(true)')
 $('statuses').querySelector('[data-filter="open"]').click()
 for(const key of keys){
   $('reviewRole').value='research_'+key;$('reviewRole').onchange()
   assert.equal($('queue').querySelectorAll('article').length,2)
   assert($('queue').textContent.includes('跟进 r1-'+key))
   assert($('queue').textContent.includes('跟进 r2-'+key))
 }
 assert(old.reviews.every(r=>r.role==='lead'))
 const other=run("researchView({items:[{role:'lead',id:'other',slot:'research_game'}],reviews:[{role:'lead',itemId:'project'}]})")
 assert.equal(other.items[0].role,'lead')
 assert.equal(other.reviews[0].role,'lead')
 assert.equal(run("researchRole('r100-motion')"),'research_motion')
 for(const id of ['r00-tech','r01-motion','r1-invalid','r2-game-extra'])
   assert.equal(run('researchRole('+JSON.stringify(id)+')'),null)
 const mismatch=run("researchView({items:[{role:'lead',id:'r2-tech',slot:'research_game',group:'dev'}],alerts:['未知岗位']})")
 assert.equal(mismatch.items[0].role,'lead')
 assert.equal(mismatch.alerts[0],'未知岗位')
}
async function testLegacyRefresh(ctx,run,$,st,initial){
 // Both addresses are simulated. No requests go to an existing local workbench.
 const old='http://127.0.0.1:57319/',fresh='http://127.0.0.1:57320/'
 const moved=[],requests=[],target=run('legacyTarget'),hasDrafts=run('hasDrafts')
 const loc=(base,hash)=>Object.assign(new URL(base+'?review=private&token=secret'+hash),{
   replace:dest=>moved.push(dest)
 })
 const {creature_art,creature_motion,...roles}=initial.roles
 const legacy={...initial,roles,items:initial.items.filter(i=>i.role in roles),
   alerts:['2026-12-15-v10.json 第 10 条 · 未知岗位','2026-12-15-v10-study3.json 第 1 条 · 未知岗位']}
 let reply=legacy
 ctx.fetch=async (route,options)=>{
   requests.push([route,options.method||'GET'])
   return {ok:true,json:async()=>JSON.parse(JSON.stringify(reply))}
 }
 for(const hash of ['','#home','#next','#builds'])assert.equal(target(legacy,loc(old,hash)),fresh+hash)
 for(const hash of ['#next?token=secret','#private','#//other.example/','#%6eext'])
   assert.equal(target(legacy,loc(old,hash)),fresh)
 st.clear()
 st.set('shanhai.desk.layout','list')
 st.set('draft.other','unrelated')
 assert.equal(hasDrafts(),false)
 const typo={...initial,alerts:['2026-12-16-typo.json 第 1 条 · 未知岗位']}
 for(const [base,data] of [
   [fresh,legacy],['http://localhost:57319/',legacy],[old,initial],[old,typo],
   [old,{...legacy,alerts:[]}],[old,{...legacy,alerts:['封面缺失']}],
   [old,{...legacy,roles:{...roles,creature_art}}],[old,{...legacy,roles:{...roles,creature_motion}}]
 ]){
   ctx.location=loc(base,'#next')
   reply=data
   assert.equal(target(reply,ctx.location),'')
   await run('refresh(true)')
   assert.equal($('light').className,'on',$('warning').textContent)
   assert.equal($('warning').querySelectorAll('a').length,0)
   assert.equal($('warning').textContent,reply.alerts.join('　/　'))
   assert.deepEqual(moved,[])
 }
 ctx.location=loc(old,'#builds')
 reply=legacy
 run("openReview('project')")
 const message='保留旧地址的未提交意见'
 $('text').value=message;$('text').oninput();run('closeEditor()')
 const key='shanhai.desk.draft.project.'+initial.project.version
 const saved=st.get(key)
 assert.equal(JSON.parse(saved).text,message)
 assert.equal(hasDrafts(),true)
 await run('refresh()')
 assert.deepEqual(moved,[])
 assert.equal(st.get(key),saved)
 assert.equal($('warning').hidden,false)
 const link=$('warning').querySelector('a')
 assert.equal(link.getAttribute('href'),fresh+'#builds')
 assert.equal(link.getAttribute('target'),'_blank')
 assert.equal(link.getAttribute('rel'),'noopener')
 assert($('warning').querySelector('details').textContent.includes(legacy.alerts[0]))
 run("openReview('project')")
 assert.equal($('text').value,message)
 $('discard').click();run('closeEditor()')
 assert.equal(hasDrafts(),false)
 const storage=ctx.localStorage
 ctx.localStorage={get length(){throw Error('storage unavailable')}}
 assert.equal(hasDrafts(),true)
 await run('refresh(true)')
 assert.deepEqual(moved,[])
 ctx.localStorage=storage
 await run('refresh()')
 assert.deepEqual(moved,[fresh+'#builds'])
 assert(requests.every(([route,method])=>route==='/api/state'&&method==='GET'))
}
async function test(url){
 const w=dom.createWindow(await(await fetch(url)).text(),url+'/')
 const d=w.document, $=id=>d.getElementById(id)
 const proto=Object.getPrototypeOf(d.querySelectorAll('button'))
 if(!proto.forEach)proto.forEach=Array.prototype.forEach
 if(!proto[Symbol.iterator])proto[Symbol.iterator]=Array.prototype[Symbol.iterator]
 if(!$('save').dataset)Object.defineProperty(w.HTMLElement.prototype,'dataset',{get(){return new Proxy({},{get:(_,k)=>this.getAttribute('data-'+k)})}})
 for(const id of ['editor','info']){
   Object.defineProperty($(id),'showModal',{value:()=>{$(id).open=true}})
   Object.defineProperty($(id),'close',{value:()=>{$(id).open=false}})
 }
 const st=new Map()
 const ctx=vm.createContext({document:d,window:w,location:w.location,localStorage:{
 get length(){return st.size},key:n=>Array.from(st.keys())[n]??null,
 setItem:(k,v)=>st.set(k,v),getItem:k=>st.get(k),removeItem:k=>st.delete(k)},
 fetch:(route,init={})=>fetch(url+route,{...init,headers:{...init.headers,...(init.method?{Origin:url}:{})}}),console,setInterval:()=>{},setTimeout:()=>{},clearTimeout:()=>{}})
 const fn=await(await fetch(url+'/desk.js')).text()
 const run=code=>vm.runInContext(code,ctx)
 await run(fn)
 assert.equal($('waiting').hidden,true,$('warning').textContent)
 const initial=JSON.parse(JSON.stringify(run('state')))
 const builds=run('state.builds'),latest=run('state.items.filter(x=>x.latest)')
 const current=builds[0],previous=builds[1],hunter=latest.find(i=>i.role==='character'&&i.slot==='hunter')
 const count=()=>d.querySelectorAll('#cards article').length
 assert.equal(count(),latest.length)
 const studies=initial.items.filter(x=>/^s[0-9]+-/.test(x.id)&&['animation','character','environment','camera'].includes(x.role))
 assert.equal($('studies').querySelectorAll('a').length,studies.length)
 for (const study of studies){
   const links=$('studies').querySelectorAll(study.latest?'a':'details a')
   assert([...links].some(a=>a.getAttribute('href')===study.links[0].url))
   const card=$(study.latest?'cards':'archive').querySelector('[data-item="'+study.id+'"]')
   assert(card.querySelector('.stamp').textContent.includes('研究'))
   assert.equal(card.querySelector('a').getAttribute('href'),study.links[0].url)
 }
 assert.equal(d.querySelectorAll('#versions article').length,builds.length)
 assert($('hero').textContent.includes('上一版 '+previous.version))
 assert.equal($('hero').querySelector('a').getAttribute('href'),current.play)
 if(current.compare)assert($('hero').querySelector('a[href="'+current.compare+'"]'))
 const click=q=>{let el=d.querySelector(q);assert(el,'missing '+q);el.click()}
 click('[data-group="research"]')
 assert.equal(count(),3)
 for(const item of initial.items.filter(i=>i.group==='research')){
   const host=$(item.latest?'cards':'archive')
   const card=host.querySelector('[data-item="'+item.id+'"]')
   assert.equal(card.querySelector('a').getAttribute('href'),item.links[0].url)
   card.querySelector('[data-edit]').click()
   const links=Array.from($('reviewInfo').querySelectorAll('.links a'),a=>a.getAttribute('href'))
   assert.deepEqual(links,item.links.map(l=>l.url))
   run('closeEditor()')
 }
 click('[data-group="design"]')
 const designs=latest.filter(i=>i.group==='design')
 assert.equal(count(),designs.length)
 if(designs.some(i=>i.species)){
   assert.equal($('species').hidden,false)
   const animals=new Set(designs.filter(i=>i.species).map(i=>i.slot))
   assert.equal(d.querySelectorAll('#species [data-species]').length,animals.size)
   for(const species of animals){
     click('[data-species="'+species+'"]')
     const roles=['creature_design','creature_art','creature_motion']
     assert.equal(count(),roles.length)
     for(const role of roles){
       const item=designs.find(x=>x.slot===species&&x.role===role)
       assert(item)
       const card=$('cards').querySelector('[data-item="'+item.id+'"]')
       assert(card.querySelector('img.plate'))
       assert(card.textContent.includes(run('state.roles')[role]))
       assert.equal(card.querySelector('a').getAttribute('href'),item.links[0].url)
     }
   }
   assert($('archive').querySelector('[data-item="v9-creatures"] img.cat'))
   const weapons=designs.filter(x=>x.weapon)
   assert.equal(d.querySelectorAll('#species [data-weapon]').length,weapons.length)
   for(const weapon of weapons){
     click('[data-weapon="'+weapon.slot+'"]')
     assert.equal(count(),1)
     assert($('cards').querySelector('[data-item="'+weapon.id+'"] img.plate'))
     assert.equal($('cards').querySelector('a').getAttribute('href'),weapon.links[0].url)
   }
   if(weapons.length){
     assert($('archive').querySelector('[data-item="v9-relics"]'))
     $('role').value='weapon_design';$('role').onchange()
     assert.equal(count(),weapons.length)
   }
   $('role').value='creature_art';$('role').onchange()
   assert.equal(count(),designs.filter(x=>x.role==='creature_art').length)
   $('role').value='';$('role').onchange()
   assert.equal(count(),designs.length)
 }
 $('query').value=designs[0].title;$('query').oninput();assert.equal(count(),1)
 $('query').value='';click('[data-group="dev"]')
 assert($('species').hidden)
 const editHunter='#cards [data-edit="'+hunter.id+'"]'
 click(editHunter);assert($('editor').open)
 click('[data-score="4"]')
 const msg='定格看肩肘 <script>alert(123)</script>'
 $('text').value=msg;$('text').oninput()
 run('closeEditor()');click(editHunter)
 assert.equal($('text').value,msg)
 await run("saveReview({preventDefault(){}})")
 assert.equal($('editor').open,false,$('formMessage').textContent)
 assert.equal(run('state.reviews[0].rating'),4)
 assert.equal($('num').textContent,'1')
 assert(!$('queue').querySelector('script'))
 assert($('queue').textContent.includes(msg))
 const brief=await(await fetch(url+'/api/next')).text()
 assert(brief.includes('定格看肩肘'))
 await run("change('/api/status',{id:state.reviews[0].id,status:'done',revision:state.revision},'ok')")
 assert($('num').hidden)
 click('[data-filter="done"]')
 assert($('queue').textContent.includes(msg))
 run("openReview('project')")
 $('text').value='本轮优先确认轮廓';$('text').oninput()
 await run("saveReview({preventDefault(){}})")
 assert.equal(run('state.reviews[0].role'),'lead')
 await run("setStable('V7')");assert($('hero').textContent.includes('稳定版 V7'))
 await run('refresh(true)');assert($('hero').textContent.includes('稳定版 V7'))
 assert.equal(run('state.reviews.length'),2)
 const papers=designs.filter(i=>i.species||i.weapon)
 for(const paper of papers){
   run('openReview('+JSON.stringify(paper.id)+')')
   $('text').value='仅检查 '+paper.id;$('text').oninput()
   await run("saveReview({preventDefault(){}})")
   assert.equal(run('state.reviews[0].itemId'),paper.id)
 }
 if(papers.length){
   click('[data-filter="open"]')
   const next=await(await fetch(url+'/api/next')).text()
   for(const role of new Set(papers.map(i=>i.role))){
     $('reviewRole').value=role;$('reviewRole').onchange()
     assert.equal($('queue').querySelectorAll('article').length,papers.filter(i=>i.role===role).length)
     for(const paper of papers){
       assert(next.includes('仅检查 '+paper.id))
       assert.equal($('queue').textContent.includes('仅检查 '+paper.id),paper.role===role)
     }
   }
 }
 await testResearch(ctx,run,$,initial)
 await testLegacyRefresh(ctx,run,$,st,initial)
 console.log('Dashboard, filters, drafts, feedback, escaping, handoff, global direction, stable pin and legacy refresh passed.')
}
