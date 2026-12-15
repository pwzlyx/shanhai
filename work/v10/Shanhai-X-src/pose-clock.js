import {mix,wrap,saturate} from './motion-core.js'

// Draw between two simulation samples. Do not interpolate discrete contact
// events or wrap normalized t across two different clips.
const channels=['x','y','z','speed','vx','vz','block','flash','hit','charge']
function actor(before,current,f,out){
 Object.assign(out,current)
 for(const k of channels){
  if(Number.isFinite(before[k])&&Number.isFinite(current[k]))out[k]=mix(before[k],current[k],f)
 }
 out.a=before.a+wrap(current.a-before.a)*f
 if(before.state===current.state&&before.t<=current.t&&before.d===current.d)
  out.t=mix(before.t,current.t,f)
}
export class Presentation{
 constructor(){
  this.p={};this.b={}
  this.display={p:{},b:{},keys:null,dist:0}
  this.reset()
 }
 reset(){this.source=null;this.frozen=false}
 beforeStep(d){
  this.source=d;this.frozen=false
  Object.assign(this.p,d.p);Object.assign(this.b,d.b)
 }
 read(d,alpha,freeze=false){
  if(d!==this.source)return d
  if(freeze)this.frozen=true
  const f=this.frozen?1:saturate(alpha)
  const out=this.display
  actor(this.p,d.p,f,out.p);actor(this.b,d.b,f,out.b)
  out.keys=d.keys;out.result=d.result;out.clock=d.clock
  out.dist=Math.hypot(out.p.x-out.b.x,out.p.z-out.b.z)
  return out
 }
}
