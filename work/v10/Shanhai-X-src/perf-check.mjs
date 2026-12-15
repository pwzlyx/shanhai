// Node CPU microbenchmark, independent of the renderer. Keep this separate from
// browser frame-rate tests. Run: node perf-check.mjs [path/to/modules] [frames]
import * as T from 'three'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const dir=resolve(process.argv[2]||'.')
const load=name=>import(pathToFileURL(resolve(dir,name+'.js')))
const [{makeHero},{makeBeast},{effects},{Duel,watch}]=await Promise.all(['hero','beast','fx','duel'].map(load))
const N=Math.max(60,Number(process.argv[3]||1200)),warm=180
// Canvas is only used by FX to bake alpha textures at startup. No raster work
// or GL commands are timed here.
const grad={addColorStop(){}}
const ctx={createLinearGradient:()=>grad,createRadialGradient:()=>grad,createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},fillRect(){}}
globalThis.document={createElement:()=>({getContext:()=>ctx})}
let seed=412137
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const scene=new T.Scene(),hero=makeHero(),beast=makeBeast(),fx=effects(scene,hero,beast)
scene.add(hero.root,beast.root)
let d
function fresh(){
 d=new Duel((e,p)=>{
  if(e==='strike')fx.strike(p)
  if(e==='roll')fx.splash(d.p,.72)
  if(e==='wound')fx.puff(d.p.x,.8,d.p.z,1.8)
  if(e==='slam')fx.splash(d.b,1.8)
 })
 hero.reset?.();beast.reset?.();fx.clear()
}
fresh()
const labels=['duel','hero','beast','fx','matrices','total'],times=labels.map(()=>new Float64Array(N))
let elapsed=0
for(let i=-warm;i<N;i++){
 if(i===0||d.result)fresh()
 const t0=performance.now()
 const dt=1/60;elapsed+=dt
 for(let j=0;j<2;j++){watch(d);d.tick(dt/2)}
 const t1=performance.now()
 const {p,b}=d
 hero.root.position.set(p.x,p.y,p.z);hero.root.rotation.y=p.a
 hero.update({...p,time:elapsed,dt,t:Math.min(1,p.t)})
 const t2=performance.now()
 beast.root.position.set(b.x,b.y,b.z);beast.root.rotation.y=b.a
 beast.update({...b,time:elapsed,dt,t:Math.min(1,b.t)})
 const t3=performance.now()
 fx.update(elapsed,dt,d)
 const t4=performance.now()
 scene.updateMatrixWorld()
 const t5=performance.now()
 assert.ok(Number.isFinite(hero.tip.matrixWorld.elements[13]))
 if(i>=0){
  times[0][i]=t1-t0;times[1][i]=t2-t1;times[2][i]=t3-t2
  times[3][i]=t4-t3;times[4][i]=t5-t4;times[5][i]=t5-t0
 }
}
console.log('CPU only · '+dir+' · '+N+' frames · milliseconds, no GPU or browser')
console.table(times.map((values,i)=>{
 values.sort()
 const q=f=>Number(values[Math.floor(f*(N-1))].toFixed(4))
 return {stage:labels[i],p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)}
}))
