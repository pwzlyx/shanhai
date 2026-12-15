import test from 'node:test'
import assert from 'node:assert/strict'
import {runRecord,count,warmup} from './record.mjs'
import {makeMeter} from '../../engine2/perf/index.mjs'

function start(offset=0){
 const r=runRecord('山海',1280,720,'洄水滩')
 for(let n=1;n<=13;n++){
  assert.equal(r.phase,0)
  if(n<=12)assert.equal(r.progress,'预热 '+n+' / 12')
  assert.equal(r.add(100*n,{frame:offset+n,cpuMs:9999,gpuMs:8000,gpuFrame:offset+n-1,
   passes:[{label:'仅预热出现',cpuMs:9999,gpuMs:8000}]}),false)
 }
 return r
}

test('12 pre-roll frames, 1 origin and 180 intervals traverse 0 through 1 exactly once',()=>{
 assert.equal(warmup,12);assert.equal(count,180)
 const r=start()
 for(let k=1;k<=180;k++){
  assert.equal(r.phase,k/180)
  assert.equal(r.progress,'第 '+k+' / 180 帧')
  assert.equal(r.add(1300+k*14,{frame:13+k,cpuMs:2,calls:9,triangles:300}),k===180)
 }
 const s=r.data()
 assert.equal(s.complete,true);assert.equal(s.count,180);assert.equal(s.durationMs,2520)
 assert.equal(s.cpu.count,180);assert.equal(s.cpu.medianMs,2)
 assert.equal(s.calls,1620);assert.equal(s.triangles,54000)
 assert.deepEqual(s.stages,[])
 assert.equal(r.phase,1)
 assert.equal(r.add(4000,{cpuMs:900}),true)
 assert.deepEqual(r.data(),s)
 assert.match(r.result(),/洄水滩.*山海.*1280 × 720\n180 个间隔.*中位 14.0 ms.*P95 14.0 ms/)
})

test('duplicate, non-finite or backwards timestamps never erase a later hitch',()=>{
 const r=start()
 for(const t of [1300,1299,-1,NaN,Infinity,-Infinity,undefined]){
  assert.equal(r.add(t,{cpuMs:1200}),false)
  assert.equal(r.phase,1/180)
 }
 let stamp=1300
 for(let k=0;k<180;k++){
  const dt=k<90?10:k<170?20:k<179?42:740
  assert.equal(r.add(stamp+=dt,{cpuMs:.5}),k===179)
 }
 const s=r.data()
 assert.equal(s.count,180);assert.equal(s.cpu.count,180)
 assert.equal(s.intervalsMs.length,180);assert.equal(s.intervalsMs[179],740)
 assert.equal(s.medianMs,15);assert.equal(s.p05Ms,10);assert.equal(s.p95Ms,42)
 assert.equal(s.p99Ms,42);assert.equal(s.maxMs,740);assert.equal(s.durationMs,stamp-1300)
 assert.equal(s.firstHalf.p95Ms,10);assert.equal(s.secondHalf.p95Ms,42)
 assert.equal(s.firstHalf.count,90);assert.equal(s.secondHalf.count,90)
 assert.deepEqual(s.longFrames,{over33ms:10,over50ms:1,over100ms:1})
})

test('delayed cold samples are rejected with arbitrary meter offsets and repeated IDs count once',()=>{
 const offset=460,r=start(offset)
 for(let k=1;k<=180;k++){
  const frame=13+k,source=Math.floor((frame-3)/3)*3+1
  const ms=source<=12?99:4.5
  r.add(1300+17*k,{frame:offset+frame,cpuMs:1.1,gpuFrame:offset+source,gpuMs:ms+1.25,
   passes:[{label:'水面反射',cpuMs:.1,gpuMs:1.25,calls:3,triangles:12},
    {label:'场景着色',cpuMs:1,gpuMs:ms,calls:25,triangles:100}]})
 }
 const s=r.data()
 assert.equal(s.gpu.count,60);assert.equal(s.gpu.maxMs,5.75);assert.equal(s.gpu.medianMs,5.75)
 assert.equal(s.gpu.totalMs,60*5.75)
 assert.equal(s.stages.length,2);assert.equal(s.stages[0].label,'场景着色')
 assert.equal(s.stages[0].cpu.count,180);assert.equal(s.stages[0].gpu.count,60)
 assert.equal(s.stages[1].calls,540);assert.equal(s.stages[1].triangles,2160)
 assert.match(r.result(),/GPU 中位 5.8 ms（60 次采样）/)
 assert.match(r.result(),/场景着色 4.50.*水面反射 1.25/)
})

test('missing totals or stages stay missing, zero-cost valid stages are retained',()=>{
 const r=start()
 for(const [i,[id,ms]] of [[12,200],[14,null],[14,5],[14,33],[18,0],[19,NaN],[300,42],[19,7],[20,8],[19,21]].entries()){
  r.add(1320+20*i,{frame:14+i,gpuFrame:id,gpuMs:ms,cpuMs:.35,
   passes:[{label:'缓存',gpuMs:0},{label:'只有提交',cpuMs:.25},{label:'合成',gpuMs:ms===8?null:ms}]})
 }
 const s=r.data()
 assert.equal(s.gpu.count,3);assert.equal(s.gpu.totalMs,20)
 assert.equal(s.stages.find(x=>x.label==='缓存').gpu.count,3)
 assert.equal(s.stages.find(x=>x.label==='合成').gpu.count,2)
 assert.equal(s.stages.find(x=>x.label==='只有提交').gpu.medianMs,null)
 assert.match(r.result(),/缓存 0.00/)
})

test('no GPU extension with E2 meter, uncapped timestamps and actual pass totals',()=>{
 let clock=0,raf=0
 const stats={calls:0,triangles:0}
 const m=makeMeter({info:{render:stats}},{now:()=>clock})
 const r=runRecord('基础',1920,1080)
 for(let n=1;n<=193;n++){
  raf+=n===193?480:18
  m.begin(raf,true)
  m.pass('成像',()=>{clock+=.25;stats.calls++;stats.triangles+=2})
  m.pass('成像',()=>{clock+=.5;stats.calls++;stats.triangles+=2})
  m.end()
  r.add(raf,m.snapshot())
 }
 assert.equal(m.snapshot().intervals,0)
 const s=r.data()
 assert.equal(s.maxMs,480);assert.equal(s.cpu.medianMs,.75)
 assert.equal(s.gpu.count,0);assert.equal(s.gpu.medianMs,null)
 assert.equal(s.stages[0].cpu.count,180);assert.equal(s.stages[0].calls,360)
 assert.equal(s.stages[0].gpu.count,0);assert.equal(s.stages[0].gpu.totalMs,null)
 assert.match(r.result(),/GPU 未取得读数/)
 assert.match(r.result(),/CPU 中位（ms）.*成像 0.75/)
 assert.doesNotMatch(r.result(),/GPU 中位/)
 m.dispose()
})

test('exported data are detached, finite, and contain no host metadata or absolute timestamps',()=>{
 const r=runRecord('基础',720,405,'山门')
 assert.equal(r.data().medianMs,null)
 assert.match(r.result(),/尚无有效帧间隔/)
 for(let i=0;i<14;i++)r.add(1000000000+i*16,{
  frame:i+1,cpuMs:.35,userAgent:'sensitive',rendererName:'sensitive',
  passes:[{label:'光照',cpuMs:.1,note:'sensitive'}]})
 const s=r.data()
 assert.equal(s.complete,false);assert.deepEqual(s.intervalsMs,[16])
 const json=JSON.stringify(s)
 assert.doesNotMatch(json,/sensitive|10000000/)
 assert.deepEqual(JSON.parse(json),s)
 s.intervalsMs.push(900);s.stages[0].cpu.medianMs=800
 assert.equal(r.data().intervalsMs.length,1)
 assert.equal(r.data().stages[0].cpu.medianMs,.1)
 assert.throws(()=>runRecord('基础',0,100),RangeError)
})

test('whole frame and pass timers use independent identifiers',()=>{
 const r=start()
 for(let k=1;k<=180;k++)r.add(1300+k*15,{frame:13+k,cpuMs:.2,
  gpuMs:3,gpuFrame:13+Math.floor(k/6)*6,stageFrame:k<3?9:16+Math.floor((k-3)/6)*6,
  passes:[{label:'测光',cpuMs:.07,gpuMs:2.5},{label:'场景',cpuMs:.12,gpuMs:2.1}]})
 const s=r.data()
 assert.equal(s.gpu.medianMs,3)
 assert.equal(s.gpu.count,31)
 assert.equal(s.stages[0].gpu.count,30)
 assert.equal(s.stageTiming,'overlap')
 assert.doesNotMatch(r.result(),/测光 2.50/)
})
