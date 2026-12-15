// Check the exact self-contained output, exercising the tab and frame callbacks in a DOM.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path')
const base=path.resolve(__dirname,'../../..')
const dom=require(require.resolve('@mixmark-io/domino',{paths:[base+'/work/v10/Shanhai-X-src',base+'/work']}))
const html=fs.readFileSync(base+'/outputs/Shanhai-Research-II.html','utf8')
const draft=process.argv.includes('--draft')
if(!draft)assert(!html.includes('暂供内部校对'),'Rebuild with all six reports before releasing.')
const src=html.match(/<script>([\s\S]+?)<\/script>/)[1]
const model='Shanhai-Zheng-IV.html'
const own='0123456789abcdeffedc',peer='abcde987654321012345'
const media='/media/'+own+'/Shanhai-Research-II.html'
function trial(pathname,search,hash){
 const doc=dom.createWindow(html,'http://127.0.0.1/').document
 const $=id=>doc.getElementById(id),all=s=>Array.from(doc.querySelectorAll(s))
 for(const select of all('select')){
   const option=select.querySelector('option[selected]')||select.querySelector('option')
   Object.defineProperty(select,'value',{value:option.getAttribute('value'),writable:true})
 }
 for(const svg of all('figure svg'))Object.defineProperty(svg,'innerHTML',{value:'',writable:true})
 Object.defineProperty($('zoom'),'showModal',{value:()=>{$('zoom').open=true}})
 Object.defineProperty($('zoom'),'close',{value:()=>{$('zoom').open=false}})
 let tick=null,listener
 const ctx=vm.createContext({document:doc,window:{scrollTo(){},addEventListener(name,fn){if(name==='hashchange')listener=fn}},
  location:{pathname,search,hash},URLSearchParams,performance:{now:()=>0},requestAnimationFrame(fn){tick=fn;return 1},cancelAnimationFrame(){tick=null}})
 vm.runInContext(src,ctx)
 const go=hash=>{ctx.location.hash=hash;listener();assert.equal(ctx.location.search,search)}
 return {$,all,go,tick:t=>tick(t),running:()=>!!tick,ctx}
}
const {$,all,go,tick,running,ctx}=trial('/outputs/Shanhai-Research-II.html','','')
assert.equal($('quality').hidden,false)
assert.equal($('model').getAttribute('href'),model)
assert.equal($('hint').hidden,true)
assert.deepEqual(all('nav a').map(a=>a.getAttribute('href')),['#quality','#method','#technology','#game','#motion','#lab'])
for(const a of all('nav a')){
 const hash=a.getAttribute('href')
 go(hash)
 assert.deepEqual(all('main>section').filter(e=>!e.hidden).map(e=>e.id),[hash.slice(1)])
 assert.equal(a.getAttribute('aria-current'),'page')
}
go('#invalid');assert(!$('quality').hidden)
go('#motion')
assert.equal($('plate').getAttribute('src'),'data:image/jpeg;base64,'+fs.readFileSync(base+'/research/02/motion-design/Muybridge-716.jpg').toString('base64'))
assert($('motion').textContent.includes('William A. Clark Fund, 2019.150.9'))
assert(!all('img[src]').some(a=>!a.getAttribute('src').startsWith('data:image/')))
assert.equal(all('script[src],iframe,link[rel="stylesheet"]').length,0)
for(const a of all('a[href^="#"]'))assert($(a.getAttribute('href').slice(1)),a.outerHTML)
$('plate').onclick();assert($('zoom').open)
$('close').onclick();assert(!$('zoom').open)
go('#lab')
const ids=['A','B','C']
const frame=k=>$('svg'+k).innerHTML.replaceAll('gl'+k,'gl')
assert.deepEqual(ids.map(k=>$('slip'+k).textContent),['540.0 mm','0.0 mm','0.0 mm'])
assert.deepEqual(ids.map(k=>$('air'+k).textContent),['107.2 mm','205.7 mm','0.0 mm'])
const checks=JSON.parse(fs.readFileSync(base+'/research/02/stop/results.json','utf8'))
for(const [i,key] of ids.entries()){
 const ref=checks.reference.filter(s=>s.hz===120)[i]
 const variant=['clock','distance','land'][i]
 assert.equal(ref.variant,variant)
 const measured=vm.runInContext('inspect(schedule(),"'+variant+'",120)',ctx)
 assert.equal(+(measured.slip*1000).toFixed(3),ref.slipMm)
 assert.equal(+(measured.air*1000).toFixed(3),ref.airMm)
}
for(const duration of [600,720,960]){
 $('span').value=String(duration);$('span').onchange()
 for(const p of [60,10,35,50,85]){
   $('phase').value=String(p);$('phase').onchange()
   assert.equal($('slipC').textContent,'0.0 mm')
   assert.equal($('airC').textContent,'0.0 mm')
   assert.equal($('labelC').textContent,'4 掌贴地')
   $('before').onclick()
   for(const b of all('[data-camera]')){
     b.onclick()
     assert.equal(frame('A'),frame('B'));assert.equal(frame('B'),frame('C'))
     assert(!/NaN|Infinity|undefined/.test(frame('A'))&&frame('A').includes('polyline'))
   }
   $('seek').value='144';$('seek').oninput()
   assert.equal($('moment').textContent,'+0.144 s')
   $('after').onclick()
   assert.equal($('moment').textContent,'+'+(duration/1000).toFixed(3)+' s')
 }
}
$('bones').onclick();assert.equal(frame('A').split('<polygon').length-1,8)
$('speed').value='1'
for(const loop of [false,true]){
 $('repeat').checked=loop
 $('end').onclick();$('play').onclick()
 assert.equal($('moment').textContent,'-0.420 s')
 for(let t=60;t<=1860&&running();t+=60)tick(t)
 assert.equal(running(),loop)
}
go('#method');assert(!running())
for(const [search,ok] of [['?peer='+peer,true],['',false],['?peer=wrong',false],['?peer=https://example.com/',false]]){
 const route=trial(media,search,'#technology')
 assert.equal(route.$('technology').hidden,false)
 route.go('#quality')
 assert.equal(route.$('model').getAttribute('href'),ok?'/media/'+peer+'/'+model+'?peer='+own:'/#home')
 assert.equal(route.$('hint').hidden,ok)
}
console.log('Research II reader DOM OK · 6 sections · 3 cameras · 15 stop settings · playback, seek, repeat, photo, model link and desk fallback'+(draft?' (draft allowed)':''))
