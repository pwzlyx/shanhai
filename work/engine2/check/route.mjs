import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {cameraAt,count,warmup,runRecord} from '../route.mjs'

function play(read){
 const route=runRecord('测试',1280,720)
 const camera=new PerspectiveCamera(40,16/9,.05,200)
 const frames=[]
 let now=0
 for(let frame=1;frame<=warmup+1+count;++frame){
  const cold=frame<=warmup+1
  now+=cold?250:frame%12===0?30:13
  cameraAt(camera,route.phase)
  frames.push([...camera.matrixWorld.elements,...camera.projectionMatrix.elements])
  const done=route.add(now,{frame,cpuMs:cold?5:.4,...read(frame)})
  assert.equal(done,frame===warmup+1+count)
 }
 return {value:route.result(),frames}
}
test('identical path with or without timing support, no warmup bias',()=>{
 const bare=play(()=>({gpuMs:null,passes:[]}))
 const timed=play(frame=>({gpuFrame:frame-1,gpuMs:8,passes:[]}))
 assert.deepEqual(timed.frames,bare.frames)
 assert.match(bare.value,/180 帧.*中位 13.0 ms.*P95 30.0 ms.*CPU 提交中位 0.4 ms.*GPU 未取得读数/)
 const a=bare.frames[warmup],b=bare.frames.at(-1)
 assert(a.every((n,i)=>Math.abs(b[i]-n)<1e-9))
 assert.notDeepEqual(a,bare.frames[warmup+count/2])
})
test('reject delayed warmup queries and repeated frames, retain per-pass medians',()=>{
 const bench=play(frame=>{
  const id=Math.floor((frame-2)/3)*3+1
  const gas=id<=warmup?99:5
  return {gpuFrame:id,gpuMs:gas+2,passes:[{label:'主画面',gpuMs:gas},{label:'镜像',gpuMs:2}]}
 })
 assert.match(bench.value,/GPU 中位 7.0 ms（60 次采样）/)
 assert.match(bench.value,/主画面 5.00.*镜像 2.00/)
})
