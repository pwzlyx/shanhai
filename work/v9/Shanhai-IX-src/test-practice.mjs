import {createPractice} from './practice.js'
import {createWindow} from '@mixmark-io/domino'
import fs from 'node:fs'
import assert from 'node:assert/strict'
globalThis.document=createWindow(fs.readFileSync('shell.html','utf8')).document
const $=id=>document.getElementById(id)
let focus=0,exit=0
const canvas=$('world')
const p=createPractice({canvas,focus:()=>focus++,exit:()=>{exit++;p.close()}})
const event=(name,props={})=>{const ev=document.createEvent('Event');ev.initEvent(name,true,true);Object.assign(ev,props);canvas.dispatchEvent(ev)}
for(const code of ['Digit1','KeyY','Escape','Period','ArrowRight','ArrowLeft'])assert(!p.key(code))
assert(!p.active&&$('drill').hidden&&!p.duel&&p.tick(.1)===0)
p.open()
assert(p.active&&!$('drill').hidden&&p.duel&&p.inspect.practice&&!p.bones)
assert(p.duel.clock===0&&p.tick(0)===0)
const periods=[672,588,496,690]
for(let i=0;i<4;i++){
 const d=p.duel
 $('drill'+i).onclick()
 assert(p.duel!==d)
 assert.equal($('drill'+i).getAttribute('aria-pressed'),'true')
 assert.equal(p.duel.clock,0)
 p.key('ArrowRight');assert.equal($('drill'+((i+1)%4)).getAttribute('aria-pressed'),'true')
 p.key('ArrowLeft');assert.equal($('drill'+i).getAttribute('aria-pressed'),'true')
 for(let rate of [30,59,60,90,120,144,165,240]){
  for(let slow of [true,false]){
   p.key('Digit'+(i+1));$('drillSpeed').onclick()
   const series=[],dt=(slow?.4:1)/rate
   let old='',lastZ=6
   for(let j=0;j<Math.ceil(periods[i]/(120*dt));j++){
    assert(Math.abs(p.tick(1/rate)-dt)<1e-8)
    const s=p.display.p
    assert(s&&Number.isFinite(s.z)&&Number.isFinite(s.x)&&Number.isFinite(s.t))
    assert(Math.abs(s.z-lastZ)<.37)
    if(old!==s.state){series.push(s.state);old=s.state}
    assert(p.display.dist>12)
    lastZ=s.z
   }
   const seq=['idle,charge,slash,charge,slash,idle,run,idle','idle,charge,brace,charge,slash,idle,run,idle','idle,guard,roll,idle,guard,idle,run,idle','idle,run,idle,run,idle,run,idle,run,idle']
   if(i<3)assert.equal(series.join(','),seq[i])
   else assert(series.length>=7)
   assert(Math.hypot(p.display.p.x,p.display.p.z-6)<=.034)
  }
 }
}
p.key('Digit1');p.key('KeyB');assert(p.bones)
$('drillBones').onclick();assert(!p.bones)
p.tick(.081);p.key('Space')
assert(!$('drillStep').disabled)
const old=JSON.stringify(p.display.p)
assert.equal(p.tick(.1),0);assert.equal(old,JSON.stringify(p.display.p))
const clock=p.duel.clock;$('drillStep').onclick();assert.equal(p.tick(0),1/60);assert(Math.abs(p.duel.clock-clock-1/60)<1e-8)
assert.equal(p.tick(.02),0)
$('drillPause').onclick()
assert($('drillStep').disabled)
p.key('KeyS');assert.equal(p.tick(.05),.05*.4)
event('pointerdown',{pointerId:11,button:0,clientX:150,clientY:150})
event('pointermove',{pointerId:11,clientX:180,clientY:250})
event('pointerup',{pointerId:11})
event('wheel',{deltaY:150})
assert(p.inspect.x<1.16&&p.inspect.y>.16&&p.inspect.range>1)
p.key('Escape');assert.equal(exit,1);assert(!p.active&&!p.duel)
p.open();$('drillBack').onclick();assert.equal(exit,2);p.open();p.key('KeyY');assert.equal(exit,3)
assert(!$('drill').hasAttribute('aria-hidden'))
console.log('PASS 64 timing cases, 30–240 Hz with 1x/0.4x, 4 presets; pause/single step, keyboard, pointer/wheel, bone toggle and exit')
