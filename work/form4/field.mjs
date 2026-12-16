import model from './network.json' with {type:'json'}
import {Vector3,MathUtils} from 'three'
import {drive} from '../form3/drive.mjs'

// Learned zero set in the actor frame, Y vertical, Z towards the nose.
// Symmetry about the local spine is broken only by the downstream muscles.
function value(y,z){
 let r=0
 for(const [f,g,p,w] of model.units)r+=w*Math.sin(f*z+g*(y-1.85)+p)
 return r
}
export const implicit=(x,y,z)=>x*x-value(y,z)
const {min,max,abs,exp,sqrt}=Math
const bell=(v,r)=>exp(-v*v/(r*r))
const mix=(a,b,k)=>a+(b-a)*k
const smooth=MathUtils.smoothstep
const clamp=(a,b,c)=>min(c,max(a,b))
const base=-2.14,step=.04,n=108
export function inferred(z){
 const zero=(lo,hi)=>{
  for(let i=0;i<24;i++){
   const x=(lo+hi)/2
   if(value(x,z)>0)hi=x
   else lo=x
  }
  return hi
 }
 const b=zero(.74,1.911),t=zero(3.1,1.911)
 const radii=Array.from({length:21},(_,j)=>sqrt(max(0,value(mix(b,t,j/20),z))))
 const r=max(...radii)
 if(r<.26||t-b<.6||radii.slice(1,-1).some(x=>!x))throw Error('Invalid implicit station '+z)
 return [t,b,r,...radii]
}
const targets=Array.from({length:n},(_,i)=>inferred(base+step*i))
// Estimate levels from the bind pose once. Ignore appendages when finding
// the ventral line; include the outside faces of both shoulder blades.
function sourceStations(g,neutral){
 const p=g.attributes.position,v=new Vector3()
 const rows=targets.map(()=>[-Infinity,Infinity,-Infinity])
 for(let i=0;i<p.count;i++){
  neutral.warp(v.fromBufferAttribute(p,i))
  const j=Math.round((v.z-base)/step)
  const x=abs(v.x-.036-.031*v.z)
  if(!rows[j])continue
  rows[j][0]=max(rows[j][0],v.y)
  if(x<.127)rows[j][1]=min(rows[j][1],v.y)
  if(v.y>1.475)rows[j][2]=max(rows[j][2],x)
 }
 if(rows.flat().some(x=>!Number.isFinite(x)))throw Error('Missing registration ring')
 return rows
}
function blur(rows,radius){
 return rows.map((row,i)=>row.map((_,k)=>{
  let v=0,w=0
  for(let j=-radius;j<=radius;j++){
   const s=bell(j,radius*.56)
   v+=s*rows[clamp(i+j,0,n-1)][k];w+=s
  }
  return v/w
 }))
}
export function register(profile,shell,fit){
 const source=blur(sourceStations(shell,drive(profile,fit,{shape:1,pose:0})),5)
 const changes=blur(targets.map(([top,low,r,...radii],i)=>{
  const [a,b,w]=source[i]
  return [top-a,low-b,r/w-1,a,b,...radii.map((x,j)=>j===0||j===20?0:x/r/sqrt(j*(20-j)*.01)-1)]
 }),4)
 return changes
}
// Parallel transport on indexed rest coordinates. Avoid resampling a
// neighbouring rib as it glides and avoid pinching the inside of a knee.
export function articulate(profile,fit,changes,params){
 const state=drive(profile,fit,params)
 const {shape:t=1,pose:q=0}=params
 const bind=drive(profile,fit,{shape:1,pose:0})
 const rest=new Vector3()
 function warp(v){
  bind.warp(rest.copy(v))
  const {x,y,z}=rest
  const s=x>0?1:-1,u=abs(x),h=x-.036-.031*z
  const j=clamp((z-base)/step,0,n-1.001),a=Math.floor(j)
  const row=changes[a],next=changes[a+1]
  const at=k=>mix(row[k],next[k],j-a)
  const y0=at(4),y1=at(3),p=clamp((y-y0)/(y1-y0),0,1)
  const k=19.999*p,idx=Math.floor(k)
  const breadth=at(2),chord=mix(at(5+idx),at(6+idx),k-idx)
  const weight=params.applyField===false?0:t*smooth(z,-2.61,-1.78)*(1-smooth(z,1.98,2.63))
  const fore=smooth(z,-.467,.442)
  // Keep the sternum on the centreline as the inner armpit slides.
  const support=smooth(y,.489,1.367)*smooth(z,.01,.63)
  const leg=mix(smooth(u,.01,.24),smooth(u,.02,.462),support)
  const upper=smooth(y,.68,1.64)
  const trunk=weight*mix(1,upper,leg)
  state.warp(v)
  // Radial transport to the inferred contour. A compliant skin layer
  // retains lateral relief from the muscle envelope.
  v.y+=trunk*mix(at(1),at(0),p)*.90
  v.x+=trunk*h*(.82*breadth+.62*chord*smooth(p,.02,.22)*(1-smooth(p,.86,1)))
  // Move both feet closer to the sagittal plane. Outside this cone
  // keep the clearance for the independently gliding upper arms.
  const ground=1-smooth(y,.25,1.76)
  const centre=(.62+fore*.07)*s
  v.x-=t*leg*((.24+.054*fore)*s*ground+.054*s*(1-upper))
  // Carry weight on the inner ridge of the radius, keeping the toes apart.
  v.x-=t*s*leg*.092*bell(y-.81,.468)
  v.x-=t*(x-centre)*(.097*ground+.061*(1-upper))*leg
  // Set the stepping arc. Swing and stance differ, while the ankle
  // compensates for the shin. Preserve toe length in the stance band.
  const R=s===1
  const l=mix(smooth(u,.003,.184),smooth(u,.012,.613),support)
  const arc=(1-smooth(y,.23,1.956))*l
  const wrist=1-smooth(y,.14,.86)
  const reach=mix(R?-.831:.575-.258*(1-t),R?.098:-.853+.353*(1-t),fore)
  v.z+=q*arc*reach+q*t*l*wrist*mix(R?-.112:.082,.037,fore)
  v.y+=q*l*(1-smooth(y,.39,1.22))*fore*(!R?.241+.053*(1-q):0)
  // Pull the unweighted digits under the carpus as the opposite pad lands.
  if(!R){
   const swing=q*l*fore*(1-smooth(y,.204,.687))
   const angle=.532*swing,c=Math.cos(angle),sn=Math.sin(angle)
   const dy=y-.34,dz=z-1.586
   v.z+=sn*dy+(c-1)*dz-.048*swing
   v.y+=(c-1)*dy-sn*dz
  }
  // Lengthen the throat and carry the poll below the shoulder line.
  v.y-=(.084*t+.189*q)*smooth(z,1.24,2.32)*smooth(y,.77,1.57)
  v.y-=t*.117*bell(z+.31,.646)*bell(y-1.32,.49)
  // Tension along the spine, scapular glide, gluteal plane, rib transitions
  // and the distal tendons are smaller than the cross-section correction.
  const blade=z-1.19+.74*(y-1.97)-.093*s*q
  const flank=z+1.55+.49*(y-1.74)
  const shoulder=(.043*bell(blade,.214)-.023*bell(blade+.255,.165))*bell(y-1.998,.469)
  const thigh=(.046*bell(flank,.205)-.043*bell(flank-.241,.117))*bell(y-1.62,.584)
  const ribs=.009*Math.sin(30*z-13*y)*bell(y-1.81,.315)*bell(z-.14,.481)
  v.x+=t*s*smooth(u,.156,.674)*(shoulder+thigh+ribs)
  // Load thickens the near forearm, without shifting the paw or elbow.
  if(R){
   const extension=t*(.15+.139*q)*smooth(u,.175,.42)*fore*
     smooth(y,.153,.493)*(1-smooth(y,.79,1.28))
   v.z+=extension*(z-1.716+.694*y)
  }
  const toe=smooth(u,.06,.28)*(1-smooth(y,.14,.428))
  v.y-=t*toe*max(0,y-.011)*.197
  v.y-=t*.025*bell(h,.093)*smooth(y,2.32,2.71)
  return v
 }
 const joints={}
 for(const [key,pos] of Object.entries(profile.joints))joints[key]=warp(new Vector3(...pos)).toArray()
 return {...state,joints,warp}
}
