// The route clock, CPU counters and quantile convention match E3. Associate
// each asynchronous answer with its original draw, never the polling frame.
import {runRecord as baseRecord,warmup,count} from '../../engine3/perf/record.mjs'
export {warmup,count}
const labels={frame:'整帧',history:'时域重建',film:'全屏成像'}
const names=Object.keys(labels)
const valid=x=>Number.isFinite(x)&&x>=0

function timing(values){
 const sorted=values.slice().sort((x,y)=>x-y),n=sorted.length
 const at=q=>n?sorted[Math.ceil(n*q)-1]:null
 return {count:n,minMs:sorted[0]??null,p05Ms:at(.05),
  medianMs:!n?null:n%2?sorted[n>>1]:(sorted[n/2-1]+sorted[n/2])*.5,
  p95Ms:at(.95),p99Ms:at(.99),maxMs:at(1),
  totalMs:n?values.reduce((a,b)=>a+b,0):null}
}
const reasonCodes=new Set(['reset','driver','absent','disjoint','context','interrupted','timeout','invalid',
 'repeated','unsupported','busy','allocation','backlog','order','exception'])

export function runRecord(name,width,height,route='山门往返'){
 const base=baseRecord(name,width,height,route)
 const planned=new Map()
 let point=-warmup,previous=null,complete=false,isolatedMode=false
 function add(now,s={}){
  if(complete||!valid(now)||(previous!==null&&now<=previous))return complete
  previous=now
  if(s.isolated)isolatedMode=true
  // E3 computes intervals, draw counts and CPU distributions. Don't let
  // that recorder add timings from different GPU scopes together.
  complete=base.add(now,isolatedMode?{...s,supported:false}:s)
  if(point++<0||!isolatedMode)return complete
  if(Number.isSafeInteger(s.frame)&&s.frame>0&&names.includes(s.planned)&&!planned.has(s.frame)){
   const reason=s.width!==width||s.height!==height?'resolution':'pending'
   planned.set(s.frame,{kind:s.planned,ms:null,reason})
  }
  for(const x of s.recent??[]){
   const row=planned.get(x.frame)
   if(!row||x.kind!==row.kind||row.reason!=='pending')continue
   if(x.width!==width||x.height!==height)row.reason='resolution'
   else if(x.reason)row.reason=reasonCodes.has(x.reason)?x.reason:'invalid'
   else if(!valid(x.ms)||!x.ms)row.reason='invalid'
   else {row.reason=null;row.ms=x.ms}
  }
  return complete
 }
 function data(){
  const out=base.data()
  if(!isolatedMode)return out
  out.isolated={}
  for(const kind of names){
   const samples=[],missing=[]
   for(const [frame,row] of planned){
    if(row.kind!==kind)continue
    if(row.reason)missing.push({frame,reason:row.reason})
    else samples.push({frame,width,height,ms:row.ms})
   }
   const stats=timing(samples.map(x=>x.ms))
   out.isolated[kind]={...stats,samples,missing}
   if(kind==='frame')out.gpu={...stats}
   else for(const stage of out.stages)if(stage.label===labels[kind])stage.gpu={...stats}
  }
  const {frame,history,film}=out.isolated
  // Some tile drivers round even an isolated query to command-buffer work.
  // This heuristic compares each independent observation to a whole frame.
  // It does not infer a residual by subtracting or adding any stage times.
  out.stageTiming=!(frame.count&&history.count&&film.count)?'missing':
   Math.max(history.medianMs,film.medianMs)>1.35*frame.medianMs?'overlap':'independent'
  out.coarseTiming=!!(frame.count&&history.count&&film.count&&
   Math.min(history.medianMs,film.medianMs)>.8*frame.medianMs)
  return out
 }
 function result(){
  if(!isolatedMode)return base.result()
  const r=data()
  const lines=[route+'　·　'+name+'　·　'+width+' × '+height]
  if(!r.count)return lines[0]+'\n尚无有效帧间隔'
  lines.push(r.count+' 个间隔　中位 '+r.medianMs.toFixed(1)+' ms　P95 '+r.p95Ms.toFixed(1)+' ms　总计 '+r.durationMs.toFixed(0)+' ms')
  const line=(label,x)=>label+(x.count?x.medianMs.toFixed(2)+' ms（'+x.count+' 次）':'缺测')
  lines.push(line('CPU 提交中位 ',r.cpu))
  lines.push('GPU 独立查询中位　'+names.map(k=>line(labels[k]+' ',r.isolated[k])).join('　'))
  if(r.stageTiming==='overlap'||r.coarseTiming)lines.push('分项疑似受驱动计时粒度影响，仅用整帧判断性能。')
  return lines.join('\n')
 }
 return {add,data,result,get phase(){return base.phase},get progress(){return base.progress}}
}
