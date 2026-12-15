// Smoke-test the exact JS served by the offline reader, not a copy of its state.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path')
const base=path.resolve(__dirname,'../..')
const dom=require(require.resolve('@mixmark-io/domino',{paths:[base+'/work']}))
const html=fs.readFileSync(base+'/outputs/Shanhai-Research-I.html','utf8')
const window=dom.createWindow(html,'http://127.0.0.1/'),document=window.document
const $=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s))
const proto=Object.getPrototypeOf(document.querySelectorAll('section'))
if(!proto[Symbol.iterator])proto[Symbol.iterator]=Array.prototype[Symbol.iterator]
// Domino has no select value implementation. Read the declared default.
for(const select of all('select')){
 const option=select.querySelector('option[selected]')||select.querySelector('option')
 Object.defineProperty(select,'value',{value:option.getAttribute('value'),writable:true})
}
// Capture the generated SVG as text. Rendering is checked in the browser.
for(const svg of all('figure svg'))Object.defineProperty(svg,'innerHTML',{value:'',writable:true})
let tick=null,listener
const ctx=vm.createContext({document,window:{scrollTo(){},addEventListener(name,fn){if(name==='hashchange')listener=fn}},
 location:{hash:'#technology'},performance:{now:()=>0},requestAnimationFrame(fn){tick=fn;return 1},cancelAnimationFrame(){tick=null}})
vm.runInContext(html.match(/<script>([\s\S]+?)<\/script>/)[1],ctx)
assert.equal($('technology').hidden,false)
for(const a of all('nav a')){
 ctx.location.hash=a.getAttribute('href');listener()
 assert.deepEqual(all('main>section').filter(e=>!e.hidden).map(e=>e.id),[ctx.location.hash.slice(1)])
}
ctx.location.hash='#lab';listener()
for(const a of all('a[href^="#"]'))assert($(a.getAttribute('href').slice(1)))
for(const [duration,peak] of [[160,'6.8 cm'],[240,'4.6 cm'],[320,'3.4 cm']]){
 $('span').value=String(duration);$('span').onchange()
 assert.equal($('peakA').textContent,'44.2 cm')
 assert.equal($('peakB').textContent,peak)
 $('play').onclick()
 assert.equal($('moment').textContent,'-0.450 s')
 tick(60);assert.notEqual($('moment').textContent,'-0.450 s')
 $('before').onclick();assert.equal(tick,null)
 assert.equal($('labelA').textContent,'保持原姿势')
 assert.equal($('labelB').textContent,'保持接续')
 $('after').onclick()
 for(const b of all('[data-camera]')){
   b.onclick()
   const left=$('svgA').innerHTML.replaceAll('glA','glB')
   assert.equal(left,$('svgB').innerHTML)
   assert(!left.includes('NaN')&&left.includes('polyline'))
 }
}
const bands=()=>$('svgA').innerHTML.split('<polygon').length-1
const original=bands()
$('bones').onclick()
assert(bands()<original && bands()===8) // rigid horn remains visible
assert.equal(document.querySelector('iframe').getAttribute('srcdoc'),fs.readFileSync(base+'/outputs/Shanhai-Observation.html','utf8'))
console.log('Research reader OK: 7 tabs, 3 durations, 3 cameras, playback, handoff, embedded exercise.')
