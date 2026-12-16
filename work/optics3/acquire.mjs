// The simulated sensor hands the solver only masks, calibrated intensity stacks
// and a list of permitted depth samples. Empty pixels are never depth samples.
import {observe} from '../optics2/observations.mjs'
import {occlude} from './shadows.mjs'
import {capture} from './photometric.mjs'
import {cameraAngles,resolution,span,hasDepth,standardSeed} from './protocol.mjs'
export function acquire(mesh,seed=standardSeed,shadow=true){
 return cameraAngles.map(([yaw,pitch],j)=>{
  const v=observe(mesh,yaw,pitch,resolution,span,true)
  const photo=capture(v,seed+13*j)
  return {photo,sensor:v.depth,cast:shadow?occlude(mesh,photo,v.depth):null}
 })
}
export function sample(shots,opt,seed=standardSeed){
 let total=0,readings=0,spikes=0,images=0
 const data=shots.map(({photo,sensor,cast},j)=>{
  const {size:n,mask,span,right,up,eye}=photo
  let s=(seed+331*j)>>>0
  const rand=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
  const anchors=new Float32Array(mask.length).fill(NaN)
  for(const b of mask)total+=b
  const k=opt.stride
  if(hasDepth(j,opt.views)&&k>0){
   for(let y=k>>1;y<n;y+=k)for(let x=k>>1;x<n;x+=k){
    const i=y*n+x
    if(!mask[i])continue
    let d=sensor[i]
    if(opt.noise){
     d+=(rand()+rand()+rand()+rand()-2)*.0015
     if(rand()<.02){d+=(rand()<.5?-1:1)*.009;spikes++}
    }
    readings++;anchors[i]=d
   }
  }
  const v={size:n,mask,span,right,up,eye,anchors}
  if(opt.method==='integrate'&&!opt.noImages&&hasDepth(j,opt.lit||16)){
   Object.assign(v,{lights:photo.lights,images:opt.cast?cast:photo.images})
   images+=v.images.length
  }
  return v
 })
 return {data,counts:{total,readings,spikes,images}}
}
