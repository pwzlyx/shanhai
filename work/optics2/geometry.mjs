import assert from 'node:assert/strict'

// Orthographic first-hit error over common foreground pixels. The
// silhouette IoU uses the union so missing regions stay measurable.
export function geometryErrors(a,b){
 let union=0,count=0,dist=0,dot=0,border=0
 const errors=[]
 for(let k=0;k<a.depth.length;k++){
  const x=a.depth[k],y=b.depth[k]
  if(!Number.isFinite(x)&&!Number.isFinite(y))continue
  union++
  if(!Number.isFinite(x)||!Number.isFinite(y)){border++;continue}
  const mm=1000*Math.abs(x-y)
  dist+=mm;count++;errors.push(mm)
  let d=0
  for(let j=0;j<3;j++)d+=a.normal[3*k+j]*b.normal[3*k+j]
  dot+=Math.acos(Math.max(-1,Math.min(1,d)))*180/Math.PI
 }
 assert(count>0&&union===count+border)
 errors.sort((a,b)=>a-b)
 return {iou:count/union,depthMeanMM:dist/count,depthP95MM:errors[Math.floor(.95*count)],
  normalMeanDeg:dot/count,pixels:count,xor:border}
}
