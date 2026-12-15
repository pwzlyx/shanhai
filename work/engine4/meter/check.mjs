import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeMeter,runRecord,count,warmup} from './index.mjs'
import {runRecord as e3} from '../../engine3/perf/record.mjs'

// Advancing CPU time never resolves a query. The test controls GPU latency
// and catches an illegal read even if a profiler swallowed the exception.
function fixture({available=true,bits=64,period=1}={}){
 const ext={TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2,QUERY_COUNTER_BITS_EXT:3}
 const live=new Set(),counts={calls:0,triangles:0}
 const canvas={width:1280,height:720}
 let cpu=0
 const gl={
  CURRENT_QUERY:4,QUERY_RESULT_AVAILABLE:5,QUERY_RESULT:6,active:null,
  started:0,stopped:0,early:0,reads:0,lost:false,invalid:false,created:0,
  getExtension(name){assert.equal(name,'EXT_disjoint_timer_query_webgl2');return available?ext:null},
  getQuery(target,pname){
   assert.equal(target,ext.TIME_ELAPSED_EXT)
   if(pname===gl.CURRENT_QUERY)return gl.active
   assert.equal(pname,ext.QUERY_COUNTER_BITS_EXT);return bits
  },
  getParameter(pname){
   assert.equal(pname,ext.GPU_DISJOINT_EXT)
   const v=gl.invalid;gl.invalid=false;return v
  },
  isContextLost(){return gl.lost},
  createQuery(){const q={};live.add(q);gl.created++;return q},
  beginQuery(target,q){
   assert.equal(target,ext.TIME_ELAPSED_EXT)
   assert.ok(!gl.active&&live.has(q))
   gl.active=q;q.ns=0;q.ready=false;gl.started++
  },
  endQuery(target){assert.equal(target,ext.TIME_ELAPSED_EXT);assert(gl.active);gl.active=null;gl.stopped++},
  getQueryParameter(q,name){
   assert(live.has(q)&&gl.active!==q)
   if(name===gl.QUERY_RESULT_AVAILABLE)return q.ready
   assert.equal(name,gl.QUERY_RESULT)
   if(!q.ready)gl.early++
   gl.reads++;return q.ns
  },
  deleteQuery(q){assert.notEqual(q,gl.active);assert(live.delete(q))}
 }
 const renderer={domElement:canvas,getContext:()=>gl,info:{render:counts}}
 const meter=makeMeter(renderer,{now:()=>cpu,sampleEvery:period})
 function draw(ms){
  if(gl.active)gl.active.ns+=ms*1e6
  counts.calls++;counts.triangles+=4;cpu+=.25;return ms
 }
 function ready(){for(const q of live)q.ready=true}
 function settle(){ready();meter.poll();return meter.snapshot()}
 function render(n=1){
  const before=gl.started
  meter.begin()
  draw(2*n)
  meter.pass('场景着色',()=>draw(3*n))
  meter.pass('表面运动',()=>draw(n))
  const result=meter.pass('时域重建',()=>meter.pass('内部',()=>draw(4*n)))
  assert.equal(result,4*n)
  meter.pass('测光与适应',()=>draw(.5*n))
  meter.pass('高光扩散',()=>draw(1.5*n))
  meter.pass('最终合成',()=>draw(3*n))
  meter.end()
  assert(gl.started-before<=1)
  assert.equal(gl.stopped,gl.started)
  assert.equal(gl.early,0)
 }
 return {meter,gl,canvas,live,draw,ready,settle,render}
}

test('one query per draw, scopes are independent and own their source frame',()=>{
 const {meter,gl,render,settle,live}=fixture()
 render();assert.equal(meter.snapshot().gpuMs,null)
 meter.poll();assert.equal(gl.reads,0)
 let s=settle()
 assert.equal(s.gpuMs,15);assert.equal(s.gpuFrame,1);assert.equal(s.stageFrame,null)
 assert.equal(s.cpuMs,1.75);assert.equal(s.calls,7);assert.equal(s.triangles,28)
 assert.deepEqual(s.passes.map(x=>x.label),['其他绘制','场景着色','表面运动','时域重建','全屏成像'])
 render(2);s=settle()
 assert.equal(s.stageFrame,2);assert.equal(s.passes.at(-2).gpuMs,8);assert.equal(s.passes.at(-1).gpuMs,null)
 render(3);s=settle()
 assert.deepEqual(s.isolated,{
  frame:{frame:1,width:1280,height:720,ms:15},
  history:{frame:2,width:1280,height:720,ms:8},
  film:{frame:3,width:1280,height:720,ms:15}})
 assert.equal(s.gpuMs,15);assert.equal(s.stageFrame,3)
 assert.deepEqual(s.passes.at(-1),{label:'全屏成像',calls:3,triangles:12,cpuMs:.75,gpuMs:15})
 assert.equal(s.passes.at(-2).gpuMs,null)
 s.isolated.frame.ms=0;s.recent[0].ms=-5
 assert.equal(meter.snapshot().isolated.frame.ms,15)
 assert.equal(meter.snapshot().recent[0].ms,15)
 assert.equal(gl.reads,3);assert.equal(gl.started,3);assert.equal(gl.created,1)
 meter.dispose();assert.equal(live.size,0)
})

test('disabled metering does not access the device or clock; invalid periods are rejected',()=>{
 let touched=0
 const meter=makeMeter({get domElement(){touched++},get info(){touched++},getContext(){touched++}},
  {enabled:false,now:()=>touched++})
 meter.begin(0);assert.equal(meter.pass('test',()=>42),42);meter.end();meter.poll()
 assert.equal(meter.snapshot().frame,0);meter.dispose();assert.equal(touched,0)
 for(const sampleEvery of [0,-1,1.1,Infinity])assert.throws(()=>makeMeter(null,{sampleEvery}),RangeError)
})

test('optional metering and bloom, incomplete or interrupted groups, and repeated history',()=>{
 const {meter:m,draw,settle,gl}=fixture()
 const step=(...keys)=>{
  const before=gl.started
  m.begin();for(const key of keys)m.pass(key,()=>draw(1));m.end()
  const s=settle()
  assert.ok(gl.started-before<=1)
  return s.recent.at(-1)
 }
 step('主场景')
 assert.equal(step('时域重建','时域重建').reason,'repeated')
 assert.equal(step('高光扩散','最终合成').ms,2)
 step('主场景')
 assert.equal(step('跳过').reason,'absent')
 assert.equal(step('最终合成').ms,1)
 step('主场景');step('跳过')
 assert.equal(step('测光与适应','跳过','最终合成').reason,'order')
 step('主场景');step('跳过')
 assert.equal(step('高光扩散').reason,'absent')
 assert.equal(gl.active,null);m.dispose()
})

test('timer failures, busy contexts and exceptions never publish partial results',()=>{
 const {meter:m,gl,live,render,settle,draw}=fixture()
 m.begin()
 assert.throws(()=>m.pass('失败',()=>{draw(1);throw Error('bad')}),/bad/)
 m.end();assert.equal(live.size,0);assert.equal(gl.active,null)
 m.begin();m.pass('时域重建',()=>draw(2))
 assert.throws(()=>m.pass('稍后失败',()=>{throw Error('late')}),/late/)
 m.end();assert.equal(live.size,0);assert.equal(m.snapshot().pending,0)
 const foreign={ns:0};gl.active=foreign
 render();assert.equal(gl.active,foreign);assert.equal(m.snapshot().recent.at(-1).reason,'busy')
 gl.active=null
 const create=gl.createQuery;gl.createQuery=()=>null
 render();assert.equal(m.snapshot().recent.at(-1).reason,'allocation')
 gl.createQuery=create
 render();assert.equal(settle().isolated.history.ms,4)
 render();render();gl.invalid=true;m.poll()
 assert.equal(m.snapshot().supported,true);assert.equal(m.snapshot().dropped,6)
 assert.equal(m.snapshot().pending,0);assert.equal(live.size,0)
 assert.equal(m.snapshot().isolated.history,null);assert.equal(gl.reads,1)
 gl.lost=true;m.poll();assert.equal(m.snapshot().supported,false)
 gl.lost=false;m.reset();render();assert.equal(settle().gpuMs,15)
 m.dispose();assert.equal(live.size,0)
})

test('pool and queue are bounded, stale or resized observations do not drive scaling',()=>{
 const {meter:m,gl,render,settle,live,canvas}=fixture()
 render();settle();canvas.width=1920;canvas.height=1080
 render();assert.equal(m.snapshot().gpuMs,null)
 settle();assert.equal(m.snapshot().isolated.history.width,1920)
 for(let i=0;i<80;i++)render()
 assert.equal(m.snapshot().stageFrame,null)
 assert(m.snapshot().pending<=6);assert(live.size<=6);assert(m.snapshot().dropped>0)
 assert.equal(gl.early,0);assert.equal(gl.reads,2)
 m.reset();assert.equal(live.size,0);assert.equal(m.snapshot().recent.length,0)
 m.begin();m.dispose();m.dispose()
 assert.equal(gl.active,null);assert.equal(live.size,0)
})

test('nominal extensions that return zero, malformed values and >32-bit clocks',()=>{
 const {meter:m,render,settle}=fixture()
 render(500);assert.equal(settle().gpuMs,7500)
 for(const x of [0,-1,Infinity]){
  m.reset();render(x);const s=settle()
  assert.equal(s.gpuMs,null);assert.equal(s.recent[0].reason,'invalid')
 }
 m.dispose()
})

test('a throttled schedule still rotates targets, and UI intervals retain E3 semantics',()=>{
 const {meter:m,render,settle,gl}=fixture({period:2})
 for(let i=0;i<13;i++){m.present(i*17);render();settle()}
 const s=m.snapshot()
 assert.equal(gl.started,7);assert.equal(s.medianMs,17);assert.equal(s.p95Ms,17)
 assert.deepEqual(s.recent.map(x=>x.kind),['frame','history','film','frame','history','film','frame'])
 m.present(1000,false);assert.equal(m.snapshot().intervals,0);m.dispose()
})

test('E3 route reader remains usable, E4 records three separate distributions at 1080p',()=>{
 const {meter:m,render,settle,canvas}=fixture()
 canvas.width=1920;canvas.height=1080
 const legacy=e3('E3',1920,1080)
 const r=runRecord('E4',1920,1080)
 for(let i=1;i<=warmup+count+1;i++){
  render(i<=warmup?40:1)
  const s=settle()
  legacy.add(i*16,s)
  assert.equal(r.add(i*16,s),i===193)
  assert.equal(r.phase,legacy.phase);assert.equal(r.progress,legacy.progress)
 }
 const d=r.data(),old=legacy.data()
 assert.equal(d.complete,true);assert.equal(d.stages.length,5);assert.equal(d.gpu.count,61)
 assert.equal(d.gpu.medianMs,15);assert.equal(d.cpu.medianMs,1.75);assert.equal(d.calls,1260)
 assert.equal(d.stageTiming,'independent');assert.equal(d.coarseTiming,false)
 assert.equal(d.isolated.frame.samples[0].frame,13);assert.equal(d.isolated.frame.samples[0].width,1920)
 for(const [kind,label,ms] of [['history','时域重建',4],['film','全屏成像',5]]){
  assert.equal(d.isolated[kind].medianMs,ms)
  assert.equal(d.isolated[kind].count,60)
  assert.equal(d.stages.find(p=>p.label===label).gpu.count,60)
  assert.equal(old.stages.find(p=>p.label===label).gpu.medianMs,ms)
 }
 assert.equal(old.gpu.medianMs,15)
 assert.match(r.result(),/整帧 15.00.*时域重建 4.00.*全屏成像 5.00/)
 assert.deepEqual(JSON.parse(JSON.stringify(d)),d)
 d.isolated.history.samples[0].ms=800
 assert.equal(r.data().isolated.history.samples[0].ms,4)
 m.dispose()
})

test('delayed query batches exclude warmup, mismatched dimensions and unreturned tail',()=>{
 const {meter:m,render,ready,canvas}=fixture(),r=runRecord('E4',1280,720)
 for(let i=1;i<=193;i++){
  if(i%5===0)ready()
  canvas.width=i===16?1920:1280
  render(i<=12?25:1)
  r.add(i*16,m.snapshot())
 }
 const d=r.data()
 assert.equal(d.isolated.frame.missing.some(x=>x.frame===16&&x.reason==='resolution'),true)
 const total=Object.values(d.isolated).flatMap(x=>x.samples)
 assert.equal(total.length,176)
 assert.equal(new Set(total.map(x=>x.frame)).size,176)
 assert(total.every(x=>x.ms<=15&&x.frame>=13&&x.frame<190&&x.frame!==16))
 assert.equal(d.isolated.frame.missing.at(-1).reason,'pending')
 m.dispose()
})

test('unsupported extensions preserve CPU data and expose null GPU fields with reasons',()=>{
 for(const cfg of [{available:false},{bits:0}]){
  const {meter:m,gl,render}=fixture(cfg),r=runRecord('E4',1280,720)
  for(let n=1;n<=193;n++){
   render();r.add(n*16,m.snapshot())
  }
  const d=r.data()
  assert.equal(d.stageTiming,'missing');assert.equal(d.gpu.medianMs,null)
  assert.equal(d.isolated.history.missing.length,60)
  assert(d.isolated.film.missing.every(s=>s.reason==='unsupported'))
  assert.equal(d.cpu.medianMs,1.75);assert.equal(gl.created,0)
  assert.match(r.result(),/整帧 缺测/);m.dispose()
 }
})

test('coarse drivers keep raw query results, flag suspicious scope readings without stage arithmetic',()=>{
 for(const [fraction,expected] of [[.2,'independent'],[1,'independent'],[1.5,'overlap']]){
  const {meter:m,gl,render,settle}=fixture()
  const r=runRecord('mixed',1280,720)
  for(let frame=1;frame<=22;frame++){
   render()
   gl.getQueryParameter=(_q,what)=>what===gl.QUERY_RESULT_AVAILABLE?true:
    1e6*((frame-1)%3===0?1:fraction)
   r.add(frame*16,settle())
  }
  const d=r.data()
  assert.equal(d.stageTiming,expected);assert.equal(d.coarseTiming,fraction>=1)
  assert.equal(d.gpu.medianMs,1);assert.equal(d.isolated.history.medianMs,fraction)
  assert.equal(d.isolated.film.medianMs,fraction)
  assert.equal(r.result().includes('驱动计时粒度'),fraction>=1)
  m.dispose()
 }
})

test('non-monotonic callback exclusion, uncapped route clock and framebuffer dimensions take precedence',()=>{
 const {meter:m,gl,render,settle}=fixture()
 gl.drawingBufferWidth=1536;gl.drawingBufferHeight=864
 const r=runRecord('E4',1536,864)
 for(let i=1;i<=193;i++){
  render()
  const snap=settle()
  assert.equal(snap.width,1536);assert.equal(snap.height,864)
  const t=i*14+(i===193?500:0)
  r.add(t,snap)
  r.add(t,snap);r.add(t-1,snap);r.add(NaN,snap)
 }
 const d=r.data()
 assert.equal(d.gpu.count,61);assert.equal(d.maxMs,514)
 assert.equal(d.longFrames.over100ms,1);assert.equal(d.isolated.frame.missing.length,0)
 m.dispose()
})
