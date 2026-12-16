// Exercise the actual packed application, offline and without a GPU.
// The ANGLE replay tests the separate real-time rendering path.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const dom=require('@mixmark-io/domino'),assert=require('node:assert/strict')
const html=fs.readFileSync(path.resolve(__dirname,'../../../outputs/Shanhai-Render-V-Detail.html'),'utf8')
const source=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match=>match[1])
assert.equal(source.length,2)
const page=dom.createWindow(html.replace(/<script>[\s\S]*?<\/script>/g,''),'file:///Shanhai-Render-V-Detail.html')
const document=page.document,$=s=>document.querySelector(s)
const select=document.querySelectorAll.bind(document)
Object.defineProperty(document,'querySelectorAll',{value:q=>Array.from(select(q))})
if(!$('#sheet').dataset)Object.defineProperty(page.HTMLElement.prototype,'dataset',{get(){return new Proxy({},{get:(_,k)=>this.getAttribute('data-'+k)})}})
const events={},timers=[],warnings=[]
for(const canvas of document.querySelectorAll('canvas'))Object.defineProperty(canvas,'getContext',{value:()=>null})
Object.defineProperty($('dialog'),'showModal',{value(){this.open=true}})
Object.defineProperty($('dialog'),'close',{value(){this.open=false}})
const ctx=vm.createContext({document,location:page.location,window:{addEventListener:(name,fn)=>events[name]=fn},
 console:{log(){},warn:(...args)=>warnings.push(args.join(' ')),error:console.error},
 requestAnimationFrame:fn=>timers.push(fn),setTimeout:fn=>timers.push(fn),clearTimeout(){},
 AbortController,URL,URLSearchParams,TextDecoder,TextEncoder,atob,btoa,performance})
vm.runInContext(source[0],ctx,{filename:'gallery.js'})
vm.runInContext(source[1],ctx,{filename:'viewer.js'})
while(timers.length)timers.shift()(0)
assert.equal(warnings.length,1)
assert.match(warnings[0],/WebGL 2 unavailable/)
assert($('#live').hidden&&!$('#still').hidden)
assert($('#status').textContent.includes('离屏实拍'))
const data=vm.runInContext('gallery',ctx)

assert.equal(Object.keys(data).length,13)
const views=document.querySelectorAll('[data-view]')
assert.equal(views.length,6)
const seen={A:new Set(),B:new Set()}
for(const button of views){
 const view=button.dataset.view
 ctx.location={hash:'#'+view}
 events.hashchange()
 assert.equal(button.getAttribute('aria-pressed'),'true')
 for(const v of ['A','B']){
  $('[data-version="'+v+'"]').onclick()
  assert($('#old').hidden)
  const target=data[view+'-'+v]
  assert(target&&$('#still').getAttribute('src')===target)
  seen[v].add(target)
 }
 $('[data-version="split"]').onclick()
 assert(!$('#old').hidden&&!$('#edge').hidden)
 assert.equal($('#oldStill').getAttribute('src'),data[view+'-A'])
 assert.equal($('#still').getAttribute('src'),data[view+'-B'])
 $('#cut').value=31;$('#cut').oninput()
 assert.equal($('#edge').style.left,'31%')
 $('#home').onclick()
 assert.equal($('#edge').style.left,'50%')
}
for(const side of Object.values(seen))assert.equal(side.size,6)
$('#sheet').onclick()
assert($('dialog').open&&$('dialog img').getAttribute('src')===data.pair)
$('#close').onclick()
assert(!$('dialog').open)
for(const el of document.querySelectorAll('[data-live]'))assert(el.disabled)
console.log('Offline fallback passed: 6 cameras, 12 stills, 6 split positions, comparison sheet')
