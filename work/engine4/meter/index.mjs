// Keep the CPU and animation-clock contract. The legacy timer never receives
// a GPU context: exactly one owner may issue TIME_ELAPSED_EXT on a draw.
import {makeMeter as cpuMeter} from '../../engine2/perf/index.mjs'
export {fitPixels,makeScaler} from '../../engine2/perf/index.mjs'
export {runRecord,count,warmup} from './record.mjs'

const kinds=['frame','history','film']
const history='时域重建',film='全屏成像'
const filmPasses=['测光与适应','高光扩散','最终合成']
const empty=()=>({frame:null,history:null,film:null})
const dimension=x=>Number.isSafeInteger(x)&&x>0?x:null

export function makeMeter(renderer,{enabled=true,now,sampleEvery=1}={}){
 if(!Number.isSafeInteger(sampleEvery)||sampleEvery<1)throw RangeError('Invalid sampling period')
 const cpu=cpuMeter({get info(){return renderer?.info}},{enabled,now})
 const queue=[],pool=[],recent=[]
 let gl=null,ext=null,closed=!enabled,frame=0,dropped=0,last=empty(),plan=null
 let item=null,active=false,inside=false,width=null,height=null
 function probe(){
  if(closed)return
  try{
   gl=renderer?.getContext?.()
   ext=gl?.getExtension?.('EXT_disjoint_timer_query_webgl2')
   if(!ext||gl.isContextLost?.()||gl.getQuery?.(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT)===0)ext=null
   if(ext)gl.getParameter(ext.GPU_DISJOINT_EXT)
  }catch{ext=null}
 }
 probe()
 function remove(q){if(q)try{gl.deleteQuery(q)}catch{}}
 function publish(entry,ms,reason=null){
  const {frame,width,height,kind}=entry
  const sample={frame,width,height,kind,ms,reason}
  // Publish completed query batches without losing all but the newest
  // reading on a slow driver. The consumer de-duplicates by draw ID.
  recent.push(sample)
  if(recent.length>16)recent.shift()
  if(reason)dropped++
  else last[kind]=sample
 }
 function abort(reason){
  if(!item)return
  if(active){
   try{gl.endQuery(ext.TIME_ELAPSED_EXT)}catch{}
   active=false
  }
  remove(item.query)
  publish(item,null,reason);item=null
 }
 function invalidate(reason){
  abort(reason)
  for(const entry of queue){remove(entry.query);publish(entry,null,reason)}
  for(const q of pool)remove(q)
  pool.length=queue.length=0;last=empty()
 }
 function fail(){invalidate('driver');ext=null}
 function poll(){
  if(!ext||closed||active)return
  try{
   if(gl.isContextLost?.()){invalidate('context');ext=null;return}
   if(gl.getParameter(ext.GPU_DISJOINT_EXT)){invalidate('disjoint');return}
   while(queue.length){
    const entry=queue[0],q=entry.query
    if(frame-entry.frame>30){
     queue.shift();remove(q);publish(entry,null,'timeout');continue
    }
    if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))return
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)){invalidate('disjoint');return}
    const ns=gl.getQueryParameter(q,gl.QUERY_RESULT)
    queue.shift()
    if(!Number.isFinite(ns)||ns<=0){remove(q);publish(entry,null,'invalid');continue}
    pool.push(q);publish(entry,ns/1e6)
   }
  }catch{fail()}
 }
 function start(){
  if(!item)return
  if(item.query){abort('repeated');return}
  try{
   // Do not stop, replace or delete another profiler's active query.
   if(gl.getQuery?.(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){abort('busy');return}
   item.query=pool.pop()||gl.createQuery()
   if(!item.query){abort('allocation');return}
   gl.beginQuery(ext.TIME_ELAPSED_EXT,item.query)
   active=true
  }catch{fail()}
 }
 function stop(){
  if(!active)return
  try{gl.endQuery(ext.TIME_ELAPSED_EXT);active=false}
  catch{fail()}
 }
 function begin(stamp,moving){
  if(closed)return
  abort('interrupted');frame++;poll()
  width=dimension(gl?.drawingBufferWidth)??dimension(renderer?.domElement?.width)
  height=dimension(gl?.drawingBufferHeight)??dimension(renderer?.domElement?.height)
  cpu.begin(stamp,moving)
  const slot=(frame-1)/sampleEvery
  plan=Number.isInteger(slot)?kinds[slot%kinds.length]:null
  if(!plan)return
  item={frame,width,height,kind:plan,query:null,filmIndex:-1}
  if(!ext){abort('unsupported');return}
  if(queue.length>=6){abort('backlog');return}
  if(plan==='frame')start()
 }
 function pass(label,fn){
  if(closed||inside)return fn()
  const i=filmPasses.indexOf(label)
  const own=item
  // For film, start with the first enabled operation. Exposure and bloom
  // are optional. Reject interrupted, repeated or out-of-order groups.
  if(own?.kind==='film'){
   if(i>=0){
    if(i<=own.filmIndex)abort('order')
    else {own.filmIndex=i;if(!active)start()}
   }else if(active)abort('order')
  }else if(own?.kind==='history'&&label===history)start()
  inside=true
  try{return cpu.pass(i>=0?film:label,fn)}
  catch(error){abort('exception');throw error}
  finally{
   inside=false
   if(item&&item===own&&active&&
     ((item.kind==='history'&&label===history)||(item.kind==='film'&&i===2)))stop()
  }
 }
 function end(){
  if(closed)return
  if(item?.kind==='frame')stop()
  if(item){
   if(!item.query||active)abort('absent')
   else {queue.push(item);item=null}
  }
  cpu.end()
 }
 function snapshot(){
  const s=cpu.snapshot(),isolated=empty()
  for(const kind of kinds){
   const sample=last[kind]
   if(!sample||sample.width!==width||sample.height!==height||frame-sample.frame>15)continue
   if(kind!=='frame'&&!s.passes.some(p=>p.label===(kind==='history'?history:film)))continue
   const {frame:id,width:w,height:h,ms}=sample
   isolated[kind]={frame:id,width:w,height:h,ms}
  }
  const whole=isolated.frame
  // Compatibility with E3 runRecord: exactly one source frame per stage
  // snapshot. The independent fields above keep both stage IDs for the UI.
  const useFilm=(isolated.film?.frame??0)>(isolated.history?.frame??0)
  const part=useFilm?isolated.film:isolated.history
  if(part)for(const p of s.passes)if(p.label===(useFilm?film:history))p.gpuMs=part.ms
  return {...s,separate:true,supported:!!ext,planned:plan,width,height,isolated,
   gpuMs:whole?.ms??null,gpuFrame:whole?.frame??null,stageFrame:part?.frame??null,
   overlap:!!(part&&whole&&part.ms>1.35*whole.ms),pending:queue.length,dropped,
   recent:recent.map(r=>({...r}))}
 }
 function reset(){
  invalidate('reset')
  frame=dropped=recent.length=0;plan=width=height=null;inside=false
  cpu.reset()
  if(!ext)probe()
 }
 function dispose(){closed=true;reset();cpu.dispose();ext=gl=null}
 return {present:cpu.present,begin,pass,end,poll,snapshot,reset,dispose}
}
