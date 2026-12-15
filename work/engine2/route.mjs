// Geometry, timing and sample sequence are identical between measured takes.
// No wall-clock movement integration and no automatic scaling in benchmark mode.
import {Vector3} from 'three'
const mix=(a,b,t)=>a+(b-a)*t
const percentile=(xs,k)=>xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*k)-1]
export const warmup=12,count=180
export function cameraAt(camera,a){
 const t=.5-.5*Math.cos(a*2*Math.PI)
 const z=mix(18.36,1.93,t),step=(8.66-z)/5.74
 const h=Math.max(0,Math.min(1,step))
 camera.position.set(2.52-3.66*t+.26*Math.sin(a*2*Math.PI),1.48+1.42*h*h*(3-2*h),z)
 camera.lookAt(new Vector3(0,3.485-.42*t,-3.9*t))
 camera.fov=35+17*t;camera.updateProjectionMatrix();camera.updateMatrixWorld()
}
export function runRecord(name,width,height){
 const intervals=[],device=[],submit=[],stages=new Map()
 let last=0,frame=-warmup,previous=-1
 return {
  get phase(){return Math.max(0,frame)/count},
  get progress(){return frame<0?'预热 '+(frame+warmup+1)+' / '+warmup:'第 '+frame+' / '+count+' 帧'},
  add(now,s){
   if(frame>0){
    intervals.push(now-last);submit.push(s.cpuMs)
    if(s.gpuMs!=null&&s.gpuFrame>warmup&&s.gpuFrame>previous){
     device.push(s.gpuMs);previous=s.gpuFrame
     for(const row of s.passes){
      if(!Number.isFinite(row.gpuMs))continue
      if(!stages.has(row.label))stages.set(row.label,[])
      stages.get(row.label).push(row.gpuMs)
     }
    }
   }
   last=now;return ++frame>count
  },
  result(){
   const gpu=device.length?'GPU 中位 '+percentile(device,.5).toFixed(1)+' ms（'+device.length+' 次采样）':'GPU 未取得读数'
   const costs=[...stages].map(([label,values])=>[label,percentile(values,.5)])
    .sort((a,b)=>b[1]-a[1]).map(([label,ms])=>label+' '+ms.toFixed(2)).join('　')
   return name+'　'+width+' × '+height+'　'+intervals.length+' 帧　中位 '+percentile(intervals,.5).toFixed(1)+
    ' ms　P95 '+percentile(intervals,.95).toFixed(1)+' ms　CPU 提交中位 '+percentile(submit,.5).toFixed(1)+' ms　'+gpu+(costs&&stages.size>1?'\n各阶段 GPU 中位（ms）　'+costs:'')
  }
 }
}
