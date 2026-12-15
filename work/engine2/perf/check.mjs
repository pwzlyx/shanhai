import assert from 'node:assert/strict'
import {test} from 'node:test'
import {makeMeter,makeScaler,fitPixels} from './index.mjs'

// Deterministic driver. Make a read of an unfinished query observable even if
// the profiler catches the exception. CPU and simulated GPU clocks differ.
function device({extension=true,bits=64}={}){
 const ext={TIME_ELAPSED_EXT:0x88bf,GPU_DISJOINT_EXT:0x8fbb,QUERY_COUNTER_BITS_EXT:0x8864}
 const live=new Set()
 const counters={calls:4,triangles:68}
 let time=0
 const gl={
  CURRENT_QUERY:0x8865, QUERY_RESULT_AVAILABLE:0x8867,QUERY_RESULT:0x8866,
  active:null,invalid:false,lost:false,created:0,reads:0,early:0,
  getExtension(name){assert.equal(name,'EXT_disjoint_timer_query_webgl2');return extension?ext:null},
  getQuery(target,name){
   assert.equal(target,ext.TIME_ELAPSED_EXT)
   if(name===gl.CURRENT_QUERY)return gl.active
   assert.equal(name,ext.QUERY_COUNTER_BITS_EXT)
   return bits
  },
  getParameter(name){
   assert.equal(name,ext.GPU_DISJOINT_EXT)
   const value=gl.invalid;gl.invalid=false;return value
  },
  isContextLost(){return gl.lost},
  createQuery(){const q={};gl.created++;live.add(q);return q},
  beginQuery(target,q){
   assert.equal(target,ext.TIME_ELAPSED_EXT);assert(!gl.active);assert(live.has(q))
   gl.active=q;q.ns=0;q.available=false
  },
  endQuery(target){assert.equal(target,ext.TIME_ELAPSED_EXT);assert(gl.active);gl.active=null},
  getQueryParameter(q,name){
   assert(live.has(q));assert.notEqual(gl.active,q)
   if(name===gl.QUERY_RESULT_AVAILABLE)return q.available
   assert.equal(name,gl.QUERY_RESULT)
   if(!q.available)gl.early++
   gl.reads++;return q.ns
  },
  deleteQuery(q){assert.notEqual(q,gl.active);assert(live.delete(q))},
 }
 const renderer={getContext:()=>gl,info:{render:counters,autoReset:false}}
 const draw=(gpu=2,cpu=1,count=3)=>{
  if(gl.active)gl.active.ns+=gpu*1e6
  time+=cpu;counters.calls++;counters.triangles+=count
  return count
 }
 const ready=()=>{for(const q of live)q.available=true}
 return {renderer,draw,live,gl,ready,now:()=>time}
}
function instrument(opts){
 const d=device(opts)
 return {...d,m:makeMeter(d.renderer,{sampleEvery:1,now:d.now})}
}
function run({m,draw},ms=7){
 m.begin();m.pass('world',()=>draw(ms));m.end()
}
test('GPU results become visible only as a complete frame, in milliseconds',()=>{
 const {m,draw,live,ready,gl}=instrument()
 m.begin()
 assert.equal(m.pass('depth',()=>draw(1.5,.125,45)),45)
 m.pass('colour',()=>draw(3.25,.75,77));m.end()
 const before=m.snapshot()
 assert.equal(before.gpuMs,null);assert.equal(before.cpuMs,.875)
 assert.equal(before.triangles,122);assert.equal(before.calls,2)
 assert.equal(before.pending,1);assert.equal(gl.reads,0)
 ready()
 const busy=[...live].find(q=>q.ns>0)
 busy.available=false
 m.poll()
 assert.equal(gl.reads,0)
 assert.equal(m.snapshot().gpuMs,null)
 ready();m.poll()
 const s=m.snapshot()
 assert.equal(s.gpuFrame,1);assert.equal(s.gpuMs,4.75)
 assert.deepEqual(s.passes,[
  {label:'depth',cpuMs:.125,gpuMs:1.5,calls:1,triangles:45},
  {label:'colour',cpuMs:.75,gpuMs:3.25,calls:1,triangles:77}
 ])
 assert.equal(gl.early,0);assert.equal(s.pending,0)
 m.dispose();assert.equal(live.size,0)
})
test('nested passes, repeated labels and rendering between scopes count once',()=>{
 const {m,draw,ready,gl}=instrument()
 m.begin();draw(1)
 m.pass('main',()=>m.pass('inside',()=>draw(3)))
 draw(2);m.pass('main',()=>draw(4));draw(5)
 m.end();ready();m.poll()
 const s=m.snapshot()
 assert.equal(s.gpuMs,15);assert.equal(s.cpuMs,5)
 assert.equal(s.calls,5);assert.equal(s.triangles,15)
 assert.equal(s.passes.length,2)
 assert.equal(s.passes.find(x=>x.label==='main').gpuMs,7)
 assert.equal(gl.active,null)
 m.dispose()
})
test('outstanding query is consumed on a later frame, not after changing the pass list',()=>{
 const d=instrument(),{m,draw,ready,gl}=d
 run(d)
 ready();run(d,13)
 let s=m.snapshot()
 assert.equal(s.frame,2);assert.equal(s.gpuFrame,1);assert.equal(s.gpuMs,7)
 ready()
 m.begin();m.pass('diagnostic',()=>draw());m.end()
 s=m.snapshot();assert.equal(s.gpuMs,null);assert.equal(s.passes[0].gpuMs,null)
 assert.equal(gl.early,0)
 m.dispose()
})
test('unavailable GPU timers never substitute CPU time',()=>{
 for(const opts of [{extension:false},{bits:0}]){
  const d=instrument(opts);run(d)
  const s=d.m.snapshot()
  assert.equal(s.supported,false);assert.equal(s.gpuMs,null);assert.equal(s.cpuMs,1)
  assert.equal(d.gl.created,0);d.m.dispose()
 }
 const m=makeMeter(null)
 m.begin();assert.equal(m.pass('cpu',()=>true),true);m.end()
 assert.equal(m.snapshot().gpuMs,null);m.dispose()
})
test('disabling instrumentation avoids the context, counters and clock entirely',()=>{
 let touched=0
 const m=makeMeter({getContext(){touched++},get info(){touched++}},{enabled:false,now:()=>touched++})
 m.begin(3,true);assert.equal(m.pass('off',()=>5),5);m.end();m.poll();m.dispose()
 assert.equal(touched,0);assert.equal(m.snapshot().frame,0)
})
test('disjoint state invalidates the entire backlog and the last published sample',()=>{
 const d=instrument(),{m,gl,live,ready}=d
 run(d);ready();run(d);run(d)
 assert.equal(m.snapshot().gpuMs,7)
 const prior=gl.reads
 gl.invalid=true;ready();m.poll()
 assert.equal(m.snapshot().gpuMs,null);assert.equal(m.snapshot().pending,0)
 assert.equal(gl.reads,prior);assert.equal(live.size,0)
 run(d,8);ready();m.poll();assert.equal(m.snapshot().gpuMs,8)
 gl.lost=true;m.poll();assert.equal(m.snapshot().supported,false)
 gl.lost=false;m.reset();run(d,3);ready();m.poll();assert.equal(m.snapshot().gpuMs,3)
 m.dispose();assert.equal(live.size,0)
})
test('query backlog and pool are bounded, reset and dispose free objects',()=>{
 const d=instrument(),{m,gl,live,ready}=d
 for(let i=0;i<100;i++)run(d)
 assert.equal(gl.reads,0);assert.equal(gl.early,0);assert(m.snapshot().dropped>0)
 assert(m.snapshot().pending<=6);assert(live.size<=18)
 m.reset();assert.equal(live.size,0)
 const created=gl.created
 for(let i=0;i<100;i++){run(d);ready();m.poll()}
 assert.equal(gl.created-created,3)
 m.begin();m.dispose();m.dispose()
 assert.equal(gl.active,null);assert.equal(live.size,0)
})
test('driver failure, contention and draw exceptions leave no partial GPU sample',()=>{
 const d=instrument(),{m,draw,gl,live}=d
 m.begin();assert.throws(()=>m.pass('fail',()=>{throw Error('failed pass')}),/failed pass/)
 m.end();assert.equal(gl.active,null);assert.equal(live.size,0);assert.equal(m.snapshot().pending,0)
 const external={ns:0};gl.active=external
 run(d);assert.equal(gl.active,external);assert.equal(m.snapshot().pending,0)
 gl.active=null
 m.begin();m.pass('one',()=>draw())
 gl.createQuery=()=>null
 m.pass('two',()=>draw());m.end()
 assert.equal(m.snapshot().calls,2);assert.equal(m.snapshot().pending,0);assert.equal(live.size,0)
 m.dispose()
})
test('frame intervals require continuous foreground playback and a warmed window',()=>{
 const m=makeMeter(null)
 m.present(0,true)
 for(let i=1;i<=11;i++)m.present(i*16,true)
 assert.equal(m.snapshot().p95Ms,null)
 m.begin(192,true);m.end()
 assert.equal(m.snapshot().p95Ms,16)
 let t=192
 for(let i=0;i<90;i++){t+=i<5?36:17;m.present(t)}
 assert.equal(m.snapshot().intervals,90);assert.equal(m.snapshot().p95Ms,36)
 assert.equal(m.snapshot().medianMs,17)
 m.present(t+500);assert.equal(m.snapshot().p95Ms,null)
 m.present(t+517);assert.equal(m.snapshot().intervals,1)
 globalThis.document={hidden:true}
 try{m.present(t+534);assert.equal(m.snapshot().intervals,0)}
 finally{delete globalThis.document}
 m.present(1000);m.present(1020);m.present(0,false);assert.equal(m.snapshot().intervals,0)
 m.dispose()
})
test('GPU controller ignores one spike and duplicate or stale samples, cools down and recovers',()=>{
 const s=makeScaler()
 let frame=0
 const tick=(ms,gpuFrame=frame+1)=>s.update({frame:++frame,gpuFrame,supported:true,gpuMs:ms},true)
 for(let i=0;i<20;i++)tick(i===9?100:14)
 assert.equal(s.scale,1);assert.equal(s.source,'gpu')
 for(let i=0;i<80;i++)tick(45,20)
 assert.equal(s.scale,1)
 for(let i=0;i<8;i++)tick(30)
 assert.equal(s.scale,.9375)
 for(let i=0;i<6;i++)tick(30)
 assert.equal(s.scale,.9375)
 for(let i=0;i<200;i++)tick(30)
 assert.equal(s.scale,.625)
 for(let i=0;i<200;i++)tick(8)
 assert.equal(s.scale,1)
 s.update(null,false);assert.equal(s.source,'none')
})
test('fallback uses sustained measured intervals, never CPU submit or isolated long frames',()=>{
 const s=makeScaler(),m=makeMeter(null)
 let now=0
 function tick(dt){
  m.begin(now+=dt,true);m.end()
  return s.update(m.snapshot(),true)
 }
 for(let i=0;i<120;i++)tick(i%30===0?90:16.7)
 assert.equal(s.scale,1);assert.equal(s.source,'interval')
 m.present(0,false);s.update(m.snapshot(),false)
 for(let i=0;i<37;i++)tick(27)
 assert.equal(s.scale,1)
 tick(27);assert.equal(s.scale,.9375)
 for(let i=0;i<45;i++)tick(27)
 assert.equal(s.scale,.9375)
 for(let i=0;i<400;i++)tick(27)
 assert.equal(s.scale,.75)
 for(let i=0;i<400;i++)tick(16)
 assert.equal(s.scale,1)
 m.dispose()
})
test('pixel budgets apply to the native size before dynamic scaling',()=>{
 assert.deepEqual(fitPixels(1920,1080,{dpr:2}),{width:1536,height:864})
 assert.deepEqual(fitPixels(1920,1080,{dpr:2,scale:.75}),{width:1152,height:648})
 assert.deepEqual(fitPixels(600,400,{dpr:1.5}),{width:900,height:600})
 for(const [w,h] of [[1023,771],[7,20],[1,9900000],[5900000,1],[.1,.1]]){
  const r=fitPixels(w,h,{dpr:3,maxPixels:971})
  assert(r.width>=1&&r.height>=1&&r.width*r.height<=971)
 }
 assert.throws(()=>fitPixels(0,600),RangeError)
 assert.throws(()=>makeScaler({min:1.3}),RangeError)
})
test('timer values above 32 bits retain their precision, malformed timings stay absent',()=>{
 const d=instrument(),{m,ready,live}=d
 run(d,5000.25);ready();m.poll()
 assert.equal(m.snapshot().gpuMs,5000.25)
 run(d,-1);ready();m.poll();assert.equal(m.snapshot().gpuMs,null)
 assert.equal(live.size,0)
 m.dispose()
})
test('a nominal extension that never reports uses the interval path after 60 intervals',()=>{
 const s=makeScaler()
 for(let frame=1;frame<=100;frame++){
  s.update({frame,supported:true,gpuMs:null,gpuFrame:null,intervals:frame-1,serial:frame,
   medianMs:32,p95Ms:33},true)
  if(frame<=60){assert.equal(s.source,'gpu');assert.equal(s.scale,1)}
 }
 assert.equal(s.source,'interval');assert.equal(s.scale,.9375)
 s.update({frame:101,supported:true,gpuMs:10,gpuFrame:99,intervals:90,serial:101,medianMs:32,p95Ms:33},true)
 assert.equal(s.source,'gpu')
 s.update(null,false);assert.equal(s.scale,1)
})

test('separate mode never substitutes a sum of pass timers for a whole frame',()=>{
 const d=device(),m=makeMeter(d.renderer,{sampleEvery:1,separate:true,now:d.now})
 const step=(a,b)=>{
  m.begin()
  m.pass('color',()=>d.draw(a))
  m.pass('output',()=>d.draw(b))
  m.end();d.ready();m.poll();return m.snapshot()
 }
 const full=step(2,3)
 assert.equal(full.gpuMs,5);assert.equal(full.gpuFrame,1)
 assert.equal(full.stageFrame,null);assert.deepEqual(full.passes.map(p=>p.gpuMs),[null,null])
 assert.equal(d.gl.reads,1)
 const profiled=step(9,7)
 assert.equal(profiled.gpuMs,5);assert.equal(profiled.gpuFrame,1)
 assert.equal(profiled.stageFrame,2);assert.deepEqual(profiled.passes.map(p=>p.gpuMs),[9,7])
 const third=step(3,4)
 assert.equal(third.gpuMs,7);assert.equal(third.gpuFrame,3)
 assert.equal(third.stageFrame,2)
 d.gl.invalid=true;m.poll()
 assert.equal(m.snapshot().gpuMs,null);assert.equal(m.snapshot().stageFrame,null)
 m.dispose();assert.equal(d.live.size,0)
})
