// No renderer or game imports. Coordinates are metres and radians. Durations
// are seconds, while time inside a clip is normalized to [0, 1].
export const saturate=x=>Math.max(0,Math.min(1,x))
export const smooth=x=>(x=saturate(x),x*x*(3-2*x))
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const damp=(a,b,lambda,dt)=>a+(b-a)*-Math.expm1(-lambda*Math.max(0,dt))
export const mix=(a,b,t)=>a+(b-a)*t

// A shape-preserving Hermite track. Components at a local extremum receive
// zero tangent. Intermediate keys do not force a full stop at each knot.
export function track(keys){
 if(!keys.length)throw Error('Missing motion keys')
 const n=keys[0].length-1
 for(let i=0;i<keys.length;i++){
  const k=keys[i]
  if(!n||k.length!==n+1||!k.every(Number.isFinite)||i&&k[0]<=keys[i-1][0])
   throw Error('Invalid or unordered key '+i)
 }
 const m=keys.map((k,i)=>{
  const a=keys[i-1],b=keys[i+1],v=new Float64Array(n)
  if(!a||!b)return v
  const h=k[0]-a[0],l=b[0]-k[0]
  for(let j=0;j<n;j++){
   const p=(k[j+1]-a[j+1])/h,q=(b[j+1]-k[j+1])/l
   if(p*q>0)v[j]=3*(l+h)/((2*l+h)/p+(l+2*h)/q)
  }
  return v
 })
 return (t,out=new Float64Array(n))=>{
  let i=0
  while(i+1<keys.length&&keys[i+1][0]<t)i++
  const a=keys[i],b=keys[i+1]
  if(!b||t<=a[0]){for(let j=0;j<n;j++)out[j]=a[j+1];return out}
  const h=b[0]-a[0],f=(t-a[0])/h,g=1-f,k=f*f*(3-2*f)
  for(let j=0;j<n;j++)out[j]=mix(a[j+1],b[j+1],k)+h*f*g*(g*m[i][j]-f*m[i+1][j])
  return out
 }
}

// Preserve the previous output and its velocity on an interruption. The old
// pose coasts briefly while the new track gains weight. At the deadline the
// authored track is exact, with no permanent low-pass delay on fast swings.
// Inputs and outputs are separate. All buffers are reused, one mixer per rig.
export class PoseMixer {
 constructor(size){
  this.size=size
  for(const k of ['out','velocity','origin','drift'])this[k]=new Float64Array(size)
  this.reset()
 }
 reset(){this.initial=false;this.duration=this.elapsed=0;this.velocity.fill(0)}
 sample(target,key,dt,duration=.14,forceSnap=false){
  if(target.length!==this.size)throw Error('Pose channel count changed')
  if(forceSnap||!this.initial){
   this.reset();this.initial=true;this.key=key;this.out.set(target);return this.out
  }
  if(!(dt>0))return this.out
  if(this.key!==key){
   this.key=key;this.elapsed=0;this.duration=duration
   this.origin.set(this.out);this.drift.set(this.velocity)
  }
  this.elapsed+=dt
  const t=this.duration>0?saturate(this.elapsed/this.duration):1
  const w=smooth(t),coast=this.elapsed*(1-t)**2
  for(let j=0;j<this.size;j++){
   const old=this.out[j]
   const v=t===1?target[j]:mix(this.origin[j],target[j],w)+coast*this.drift[j]
   this.velocity[j]=(v-old)/dt;this.out[j]=v
  }
  return this.out
 }
}

// Spherical distances are not needed for scalar channels. Use unwrapped angles
// there, then construct a quaternion once for binding to the scene hierarchy.
export function clampAngleStep(current,goal,maxStep){
 const delta=wrap(goal-current)
 return current+Math.min(maxStep,Math.max(-maxStep,delta))
}
