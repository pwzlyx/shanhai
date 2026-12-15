// A route always has 12 warm-up draws, one origin and 180 intervals.
// Use the caller's raw animation timestamps, never the simulation step,
// the adaptive resolution window or a capped delta.
export const warmup=12,count=180

function timing(values){
 const xs=values.slice().sort((a,b)=>a-b),n=xs.length
 const rank=p=>n?xs[Math.ceil(p*n)-1]:null
 return {
  count:n,minMs:xs[0]??null,p05Ms:rank(.05),
  medianMs:!n?null:n%2?xs[n>>1]:(xs[n/2-1]+xs[n/2])*.5,
  p95Ms:rank(.95),p99Ms:rank(.99),maxMs:rank(1),
  totalMs:n?values.reduce((a,b)=>a+b,0):null
 }
}

const valid=n=>Number.isFinite(n)&&n>=0
const group=()=>({cpu:[],gpu:[],calls:[],triangles:[]})
function observe(bucket,s,useGpu){
 if(valid(s.cpuMs))bucket.cpu.push(s.cpuMs)
 if(useGpu&&valid(s.gpuMs))bucket.gpu.push(s.gpuMs)
 if(valid(s.calls))bucket.calls.push(s.calls)
 if(valid(s.triangles))bucket.triangles.push(s.triangles)
}
function summary(bucket){
 const total=xs=>xs.length?xs.reduce((a,b)=>a+b,0):null
 return {cpu:timing(bucket.cpu),gpu:timing(bucket.gpu),
  calls:total(bucket.calls),triangles:total(bucket.triangles)}
}

export function runRecord(name,width,height,route='山门往返'){
 if(![width,height].every(n=>Number.isSafeInteger(n)&&n>0))throw RangeError('Invalid render size')
 if(typeof name!=='string'||typeof route!=='string')throw TypeError('Expected pipeline and route labels')
 const intervals=[],stages=new Map(),all=group()
 const measured=new Set(),consumed=new Set(),profiled=new Set()
 let separated=false
 let previous=null,step=-warmup

 function add(now,s={}){
  if(intervals.length===count)return true
  if(!valid(now)||(previous!==null&&now<=previous))return false
  const dt=now-previous
  previous=now
  const point=step++
  if(point<0)return false

  // The meter may have been active before the take. Keep the actual frame
  // IDs of this route, not a hardcoded global ID threshold. The very first
  // measured interval starts at point 0, whose query can arrive much later.
  const id=Number.isSafeInteger(s.frame)?s.frame:warmup+point+1
  if(id>0)measured.add(id)
  if(point===0)return false
  intervals.push(dt)
  const gpu=s.supported!==false&&valid(s.gpuMs)&&s.gpuMs>0&&
   measured.has(s.gpuFrame)&&!consumed.has(s.gpuFrame)
  if(gpu)consumed.add(s.gpuFrame)
  const independent=Object.hasOwn(s,'stageFrame')
  const stage=independent?s.supported!==false&&measured.has(s.stageFrame)&&!profiled.has(s.stageFrame):gpu
  if(independent){separated=true;if(stage)profiled.add(s.stageFrame)}
  observe(all,s,gpu)
  // E2 already combines repeated labels into one row per pass per frame.
  // Keep CPU observations even when the GPU query isn't yet available.
  for(const row of s.passes??[]){
   if(typeof row?.label!=='string'||!row.label)continue
   if(!stages.has(row.label))stages.set(row.label,group())
   observe(stages.get(row.label),row,stage)
  }
  return intervals.length===count
 }

 function data(){
  // No absolute timestamps, browser/device strings or raw meter snapshots.
  const {totalMs,...stats}=timing(intervals)
  const passes=[...stages].map(([label,bucket])=>({label,...summary(bucket)}))
  const cost=(a,b,key)=>(b[key].medianMs??-1)-(a[key].medianMs??-1)
  passes.sort((a,b)=>cost(a,b,'gpu')||cost(a,b,'cpu'))
  const sum=passes.reduce((t,p)=>t+(p.gpu.medianMs??0),0)
  // Guardrail only. A sum of medians from different frames is not a GPU timer.
  const direct=timing(all.gpu).medianMs
  const stageTiming=!separated?'combined':!direct||!profiled.size?'missing':
   sum>direct*1.35?'overlap':'independent'
  return {
   stageTiming,pipeline:name,route,width,height,warmupFrames:warmup,expectedIntervals:count,
   complete:intervals.length===count,durationMs:totalMs,intervalsMs:intervals.slice(),
   ...stats,firstHalf:timing(intervals.slice(0,count/2)),secondHalf:timing(intervals.slice(count/2)),
   longFrames:{over33ms:intervals.filter(t=>t>33).length,over50ms:intervals.filter(t=>t>50).length,
    over100ms:intervals.filter(t=>t>100).length},
   ...summary(all),stages:passes
  }
 }

 function result(){
  const s=data()
  const lines=[route+'　·　'+name+'　·　'+width+' × '+height]
  if(!s.count)return lines[0]+'\n尚无有效帧间隔'
  lines.push(s.count+' 个间隔　中位 '+s.medianMs.toFixed(1)+' ms　P95 '+s.p95Ms.toFixed(1)+
   ' ms　总计 '+s.durationMs.toFixed(0)+' ms')
  const line=(label,x)=>x.count?label+'中位 '+x.medianMs.toFixed(1)+' ms（'+x.count+' 次采样）':label+'未取得读数'
  lines.push(line('CPU 提交',s.cpu)+'　'+line('GPU ',s.gpu))
  for(const key of ['gpu','cpu']){
   if(key==='gpu'&&s.stageTiming==='overlap'){
    lines.push('分项 GPU 合计偏高，已隐藏分项。整帧 GPU 单独测量。')
    continue
   }
   const costs=s.stages.filter(row=>row[key].count).map(row=>row.label+' '+row[key].medianMs.toFixed(2))
   if(costs.length)lines.push('各阶段 '+key.toUpperCase()+' 中位（ms）　'+costs.join('　'))
  }
  return lines.join('\n')
 }

 return {
  get phase(){return Math.min(1,Math.max(0,step)/count)},
  get progress(){
   return step<0?'预热 '+(step+warmup+1)+' / '+warmup:'第 '+Math.min(step,count)+' / '+count+' 帧'
  },
  add,result,data
 }
}
