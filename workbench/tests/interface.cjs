// DOM contract test. The test service always writes to a temporary directory.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const base=path.resolve(__dirname,'../..')
const dom=require(require.resolve('@mixmark-io/domino',{paths:[base+'/work/v9/Shanhai-IX-src',base+'/work']}))
const server=spawn('python3',['-B','-u','-c',[
 'from workbench.server import Desk','from tempfile import TemporaryDirectory','from threading import Thread',
 'with TemporaryDirectory() as tmp, Desk(0,data=tmp) as s:',
 ' t=Thread(target=s.serve_forever,daemon=True);t.start();print(s.url)',
 ' try:input()',
 ' finally:s.shutdown();t.join()'
].join('\n')],{cwd:base,stdio:['pipe','pipe','inherit']})
server.stdout.once('data',line=>test(line.toString().trim()).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.stdin.end('\n')))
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
 const ctx=vm.createContext({document:d,window:w,location:w.location,localStorage:{setItem:(k,v)=>st.set(k,v),getItem:k=>st.get(k),removeItem:k=>st.delete(k)},
 fetch:(route,init={})=>fetch(url+route,{...init,headers:{...init.headers,...(init.method?{Origin:url}:{})}}),console,setInterval:()=>{},setTimeout:()=>{},clearTimeout:()=>{}})
 const fn=await(await fetch(url+'/desk.js')).text()
 const run=code=>vm.runInContext(code,ctx)
 await run(fn)
 assert.equal($('waiting').hidden,true,$('warning').textContent)
 assert.equal(d.querySelectorAll('#cards article').length,11)
 assert.equal(d.querySelectorAll('#versions article').length,9)
 assert($('hero').textContent.includes('上一版 V8'))
 assert.equal($('hero').querySelector('a').getAttribute('href').split('/').pop(),'Shanhai-IX.html')
 const click=q=>{let el=d.querySelector(q);assert(el,'missing '+q);el.click()}
 click('[data-group="design"]')
 assert.equal(d.querySelectorAll('#cards article').length,3)
 $('query').value='七种起势';$('query').oninput();assert.equal(d.querySelectorAll('#cards article').length,1)
 $('query').value='';click('[data-group="dev"]')
 click('[data-edit="v9-hunter"]');assert($('editor').open)
 click('[data-score="4"]')
 const msg='定格看肩肘 <script>alert(123)</script>'
 $('text').value=msg;$('text').oninput()
 run('closeEditor()');click('[data-edit="v9-hunter"]')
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
 console.log('Dashboard, filters, drafts, feedback, escaping, handoff, global direction and stable pin passed.')
}
