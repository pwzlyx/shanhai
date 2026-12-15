// Resolution applies to the pixel-capped image, so a step changes the cost
// on dense displays too. Always feed the original CSS dimensions back in.
export function fitPixels(width,height,{dpr=1,maxPixels=1536*864,scale=1}={}){
 if(![width,height,dpr,maxPixels,scale].every(n=>Number.isFinite(n)&&n>0)||maxPixels<1)
  throw RangeError('Expected positive dimensions, density, pixel budget and scale')
 const budget=Math.floor(maxPixels)
 const factor=Math.min(dpr,Math.sqrt(budget/(width*height)))*Math.min(1,scale)
 const w=Math.min(budget,Math.max(1,Math.floor(width*factor)))
 const h=Math.min(Math.floor(budget/w),Math.max(1,Math.floor(height*factor)))
 return {width:w,height:h}
}

const elapsed='EXT_disjoint_timer_query_webgl2'
const gap='其他绘制'
const clock=()=>performance.now()
const blank=()=>({cpuMs:0,calls:0,triangles:0})
const median=a=>a.length%2?a[a.length>>1]:(a[a.length/2-1]+a[a.length/2])*.5

// One owner of elapsed queries per context. No reads of QUERY_RESULT until
// the complete frame is available in a later turn. No gl.finish or spin wait.
export function makeMeter(renderer,{enabled=true,sampleEvery=3,now=clock,separate=false}={}){
 if(!Number.isSafeInteger(sampleEvery)||sampleEvery<1)throw RangeError('Invalid sampling period')
 let gl,ext,active=null,latest=null,measuring=false,closed=!enabled,whole=null
 let frame=0,cpu=blank(),cpuRows=new Map(),gpu=null,dropped=0
 let previous=null,p95Ms=null,medianMs=null,serial=0
 const queue=[],intervals=[],pool=[]
 function probe(){
  if(closed)return
  try{
   gl=renderer?.getContext?.()
   ext=gl?.getExtension?.(elapsed)
   if(!ext||gl?.getQuery?.(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT)===0)ext=null
   if(ext)gl.getParameter(ext.GPU_DISJOINT_EXT)
  }catch{ext=null}
 }
 probe()

 function present(stamp,moving=true){
  if(closed)return
  if(!moving||!Number.isFinite(stamp)||globalThis.document?.hidden){
   intervals.length=0;previous=p95Ms=medianMs=null
   return
  }
  const dt=previous===null?null:stamp-previous
  previous=stamp
  if(dt===null||dt===0)return
  // Tab suspensions and paused sessions cannot contribute a partial window.
  if(dt<0||dt>250){intervals.length=0;p95Ms=medianMs=null;return}
  serial++
  intervals.push(dt)
  if(intervals.length>90)intervals.shift()
  if(intervals.length>=12){
   const sorted=intervals.slice().sort((a,b)=>a-b)
   p95Ms=sorted[Math.ceil(sorted.length*.95)-1]
   medianMs=median(sorted)
  }
 }
 function remove(q){
  try{gl.deleteQuery(q)}catch{}
 }
 function release(list){
  for(const {query} of list)remove(query)
  list.length=0
 }
 function abort(){
  if(active){
   try{gl.endQuery(ext.TIME_ELAPSED_EXT)}catch{}
   remove(active);active=null
  }
  if(latest?.queries){release(latest.queries);latest.queries=null}
 }
 function invalidate(){
  abort()
  dropped+=queue.length
  for(const entry of queue)release(entry.queries)
  queue.length=0;gpu=null;whole=null
  for(const q of pool)remove(q)
  pool.length=0
 }

 function poll(){
  if(!ext||closed)return
  try{
   if(gl.isContextLost?.()){invalidate();ext=null;return}
   if(gl.getParameter(ext.GPU_DISJOINT_EXT)){invalidate();return}
   while(queue.length){
    const item=queue[0],list=item.queries
    if(frame-item.frame>30){release(list);queue.shift();dropped++;continue}
    // The tail generally completes last. Don't read every slot while waiting.
    let n=list.length
    while(n>0&&gl.getQueryParameter(list[n-1].query,gl.QUERY_RESULT_AVAILABLE))n--
    if(n)return
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)){invalidate();return}
    const rows=new Map()
    let total=0
    for(const {query,label} of list){
     const ns=gl.getQueryParameter(query,gl.QUERY_RESULT)
     if(!Number.isFinite(ns)||ns<0){invalidate();return}
     if(label!==null){
      rows.set(label,(rows.get(label)||0)+ns/1e6)
      total+=ns
     }
    }
    queue.shift()
    for(const {query} of list)pool.length<48?pool.push(query):remove(query)
    if(total>0&&item.whole)whole={frame:item.frame,ms:total/1e6,rows:item.keys}
    else if(total>0)gpu={frame:item.frame,ms:total/1e6,rows}
    else dropped++
   }
  }catch{invalidate();ext=null}
 }
 function start(){
  if(!latest?.queries||active)return
  if(latest.queries.length>=48){abort();dropped++;return}
  let q
  try{
   q=pool.pop()||gl.createQuery()
   if(!q){abort();dropped++;return}
   gl.beginQuery(ext.TIME_ELAPSED_EXT,q)
   active=q
  }catch{if(q)remove(q);invalidate();ext=null}
 }
 function stop(label){
  if(!active)return
  try{
   gl.endQuery(ext.TIME_ELAPSED_EXT)
   latest.queries.push({query:active,label})
   active=null
  }catch{invalidate();ext=null}
 }
 const counts=()=>renderer?.info?.render
 function checkpoint(label){
  const t=now(),c=counts()
  const calls=(c?.calls||0)-latest.calls
  const triangles=(c?.triangles||0)-latest.triangles
  // Include draws outside named stages, e.g. a reflection camera owned by
  // the host. Empty gaps do not count as measured rendering work.
  if(label!==null||calls||triangles){
   label??=gap
   const row=cpuRows.get(label)||blank()
   row.calls+=calls;row.triangles+=triangles;row.cpuMs+=t-latest.time
   cpuRows.set(label,row)
   cpu.calls+=calls;cpu.triangles+=triangles
  }
  if(!latest.whole)stop(label)
  latest.time=t;latest.calls=c?.calls||0;latest.triangles=c?.triangles||0
 }
 function begin(stamp,moving){
  if(closed)return
  if(latest)abort()
  if(stamp!==undefined)present(stamp,moving)
  frame++;poll()
  cpu=blank();cpuRows=new Map()
  const t=now(),c=counts()
  latest={frame,begin:t,time:t,calls:c?.calls||0,triangles:c?.triangles||0,queries:null}
  if(!ext||(frame-1)%sampleEvery!==0)return
  if(queue.length>=6){dropped++;return}
  try{
   if(gl.getQuery?.(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){dropped++;return}
  }catch{invalidate();ext=null;return}
  // Tile-based implementations may report overlapping times when queries
  // fall into the same command buffer. In separate mode alternate a single
  // enclosing query with per-stage profiling, never nesting elapsed timers.
  latest.whole=separate&&(frame-1)%(2*sampleEvery)===0
  latest.queries=[]
  start()
 }
 function pass(label,fn){
  if(!latest||measuring)return fn() // nested work belongs to the outer pass
  checkpoint(null);start()
  const owner=latest
  measuring=true
  try{return fn()}
  catch(error){abort();throw error}
  finally{
   measuring=false
   if(latest===owner){checkpoint(String(label));start()}
  }
 }
 function end(){
  if(!latest)return
  checkpoint(null)
  cpu.cpuMs=latest.time-latest.begin
  if(latest.whole){
   stop('整帧')
   latest.keys=new Set(cpuRows.keys())
  }
  if(latest.queries)queue.push(latest)
  latest=null
 }
 function snapshot(){
  // Never present a stale GPU row as the timing of a different pass list.
  const valid=gpu&&frame-gpu.frame<=15&&cpuRows.size===gpu.rows.size&&
   [...cpuRows.keys()].every(k=>gpu.rows.has(k))
  const passes=Array.from(cpuRows,([label,row])=>({label,...row,gpuMs:valid?gpu.rows.get(label):null}))
  const elapsed=separate?whole:gpu
  const usable=separate?whole&&frame-whole.frame<=15&&cpuRows.size===whole.rows.size&&
   [...cpuRows.keys()].every(k=>whole.rows.has(k)):valid
  const overlap=!!(separate&&valid&&usable&&gpu.ms>whole.ms*1.35)
  return {frame,supported:!!ext,gpuMs:usable?elapsed.ms:null,gpuFrame:usable?elapsed.frame:null,
   stageFrame:valid?gpu.frame:null,separate,overlap,...cpu,
   pending:queue.length,dropped,passes,p95Ms,medianMs,intervals:intervals.length,serial}
 }
 function reset(){
  invalidate();latest=null;cpuRows=new Map();cpu=blank()
  frame=dropped=serial=0;previous=p95Ms=medianMs=null;intervals.length=0
  if(!ext)probe()
 }
 function dispose(){closed=true;reset();ext=gl=null}
 return {begin,pass,end,snapshot,reset,dispose,present,poll}
}

// A resize invalidates texture and temporal history. Require several distinct
// samples, leave headroom for recovery and ignore in-flight pre-resize frames.
export function makeScaler({targetMs=16.67,min=.625,max=1,step=.0625}={}){
 if(![targetMs,min,max,step].every(n=>Number.isFinite(n)&&n>0)||min>max||max>1)
  throw RangeError('Invalid scale range or time budget')
 let scale=max,source='none',last=-1,previous=-1,eligible=0,hot=0,cold=0
 let lastTimed=null
 const samples=[]
 function clear(first){
  samples.length=0;eligible=first;last=-1;hot=cold=0
 }
 function reset(){scale=max;source='none';previous=-1;lastTimed=null;clear(0)}
 function update(s,moving){
  if(!moving||!s){reset();return scale}
  const fresh=Number.isFinite(s.gpuMs)&&s.gpuMs>0&&Number.isInteger(s.gpuFrame)&&
    s.gpuFrame<=s.frame&&s.frame-s.gpuFrame<=15
  // Some drivers advertise the extension but keep reporting zero. Only
  // use the slower wall-interval path after 60 consecutive intervals without a reliable result.
  if(s.frame<previous||lastTimed===null||!s.supported)lastTimed=s.frame
  if(s.supported&&fresh)lastTimed=s.gpuFrame
  const timed=s.supported&&(!(s.intervals>=60)||s.frame-lastTimed<60)
  const mode=timed?'gpu':'interval'
  if(source!==mode||s.frame<previous){source=mode;clear(s.frame)}
  previous=s.frame
  if(s.frame<eligible)return scale
  const next=Math.min(max,scale+step)
  let lower,raise
  if(timed){
   if(!fresh||s.gpuFrame<=last||s.gpuFrame<eligible)return scale
   last=s.gpuFrame
   samples.push(s.gpuMs)
   if(samples.length<5)return scale
   if(samples.length>5)samples.shift()
   const ms=median(samples.slice().sort((a,b)=>a-b))
   lower=ms>targetMs*1.08
   raise=ms*(next/scale)**2<targetMs*.91
  }else{
   if(s.intervals<30||!Number.isFinite(s.medianMs)||!Number.isFinite(s.p95Ms)){
    hot=cold=0;return scale
   }
   if(s.serial<=last)return scale
   last=s.serial
   lower=s.medianMs>Math.max(1000/45,targetMs*1.25)
   raise=s.medianMs<targetMs*1.05&&s.p95Ms<targetMs*1.18
  }
  hot=lower?hot+1:0;cold=raise?cold+1:0
  const floor=timed?min:Math.min(max,Math.max(min,.75))
  const wanted=hot>=(timed?2:8)?Math.min(scale,Math.max(floor,scale-step)):cold>=(timed?6:32)?next:scale
  if(wanted!==scale){
   scale=wanted;clear(s.frame+(timed?10:60))
  }
  return scale
 }
 return {update,reset,get scale(){return scale},get source(){return source}}
}
