// Exercise the actual packed application, offline and without a GPU.
// The ANGLE replay tests the separate real-time rendering path.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const dom=require('@mixmark-io/domino'),assert=require('node:assert/strict')
const html=fs.readFileSync(path.resolve(__dirname,'../../../outputs/Shanhai-Zheng-V.html'),'utf8')
const source=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match=>match[1])
assert.equal(source.length,2)
const page=dom.createWindow(html.replace(/<script>[\s\S]*?<\/script>/g,''),'file:///Shanhai-Zheng-V.html')
const document=page.document,$=s=>document.querySelector(s)
const select=document.querySelectorAll.bind(document)
Object.defineProperty(document,'querySelectorAll',{value:q=>Array.from(select(q))})
if(!$('#pair').dataset)Object.defineProperty(page.HTMLElement.prototype,'dataset',{get(){return new Proxy({},{get:(_,k)=>this.getAttribute('data-'+k)})}})
const events={},timers=[],warnings=[]
for(const canvas of document.querySelectorAll('canvas'))Object.defineProperty(canvas,'getContext',{value:()=>null})
Object.defineProperty($('dialog'),'showModal',{value(){this.open=true}})
Object.defineProperty($('dialog'),'close',{value(){this.open=false}})
const ctx=vm.createContext({document,location:page.location,window:{addEventListener:(name,fn)=>events[name]=fn},
 console:{log(){},warn:(...args)=>warnings.push(args.join(' ')),error:console.error},
 requestAnimationFrame:fn=>timers.push(fn),setTimeout:fn=>timers.push(fn),clearTimeout(){},
 AbortController,URL,URLSearchParams,TextDecoder,TextEncoder,atob,btoa,performance})
vm.runInContext(source[0],ctx,{filename:'gallery.js'})
vm.runInContext(source[1],ctx,{filename:'model.js'})
while(timers.length)timers.shift()(0)
assert.equal(warnings.length,1)
assert.match(warnings[0],/WebGL 2 unavailable/)
assert($('#live').hidden&&!$('#still').hidden)
assert($('#status').textContent.includes('离屏实拍'))
const data=vm.runInContext('gallery',ctx)
assert.equal(Object.keys(data).length,39)
const views=document.querySelectorAll('[data-view]')
assert.equal(views.length,9)
let seen=new Set()
for(const button of views){
 const view=button.dataset.view
 ctx.location={hash:'#'+view}
 events.hashchange()
 assert.equal(button.getAttribute('aria-pressed'),'true')
 for(const prefix of ['','clay/']){
  for(const letter of ['A','B']){
   $('[data-mode="'+letter+'"]').onclick()
   assert($('#old').hidden)
   const target=data[prefix+view+'-'+letter]
   assert(target&&$('#still').getAttribute('src')===target)
   seen.add(target)
  }
  $('[data-mode="split"]').onclick()
  assert(!$('#old').hidden&&!$('#divider').hidden)
  assert($('#stillA').getAttribute('src')===data[prefix+view+'-A'])
  assert($('#still').getAttribute('src')===data[prefix+view+'-B'])
  $('#cut').value=31;$('#cut').oninput()
  assert.equal($('#divider').style.left,'31%')
  $('#clay').onclick()
 }
}
assert.equal(seen.size,36)
$('#pair').onclick();assert($('dialog').open&&$('dialog img').getAttribute('src')===data.pair)
$('#close').onclick();assert(!$('dialog').open)
for(const link of document.querySelectorAll('[data-art]')){
 link.onclick();$('#art').onclick()
 assert($('dialog').open&&$('dialog img').getAttribute('src')===data[link.dataset.art])
 $('#close').onclick()
}
console.log('Offline viewer passed: 9 cameras, 36 unique frames, slider, clay, paired renders and both artwork sheets')
