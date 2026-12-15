import * as T from 'three'
import {saturate} from './motion-core.js'
const {sqrt,min,max,abs}=Math
const vec=(...p)=>new T.Vector3(...p)
const q=()=>new T.Quaternion()
const down=vec(0,-1,0)

// Bind dimensions live here, not in the animation clips. Lengths are in
// actor space. This rig uses rigid attachments for the existing armour.
export const standardBody=Object.freeze({
 scale:1,hips:.105,hipY:-.031,height:.929,neck:.709,
 shoulders:.226,shoulderY:.483,upperArm:.337,forearm:.33,thigh:.429,shin:.404,
 sole:.112,reachAllowance:.091,
 // Fitting allowance for a carried item below the brim, over the collar.
 strapDrop:.06,strapPadding:.02
})
export function makeBiped(config={}){
 const profile={...standardBody,...config}
 for(const [name,x] of Object.entries(profile)){
  const offset=name==='hipY'||name==='strapDrop'||name==='strapPadding'
  if(!Number.isFinite(x)||(!offset&&x<=0))throw Error('Invalid body dimension '+name)
 }
 const root=new T.Group(),bones=Object.create(null)
 root.name='Hunter';root.scale.setScalar(profile.scale)
 function joint(parent,name,x=0,y=0,z=0){
  const b=new T.Bone()
  b.name=name;b.position.set(x,y,z);parent.add(b);bones[name]=b;return b
 }
 const body=joint(root,'pelvis',0,profile.height)
 const torso=joint(body,'spine'),head=joint(torso,'head',0,profile.neck)
 const limbs=[-1,1].map(side=>{
  const prefix=side<0?'left.':'right.'
  const thigh=joint(body,prefix+'thigh',profile.hips*side,profile.hipY)
  const shin=joint(thigh,prefix+'shin',0,-profile.thigh)
  const ankle=joint(shin,prefix+'foot',0,-profile.shin)
  const clavicle=joint(torso,prefix+'clavicle',side*.078,profile.shoulderY)
  const arm=joint(clavicle,prefix+'upperArm',side*(profile.shoulders-.078))
  const fore=joint(arm,prefix+'forearm',0,-profile.upperArm)
  const hand=joint(fore,prefix+'hand',0,-profile.forearm)
  return {side,thigh,shin,ankle,clavicle,arm,fore,hand}
 })
 const weapon=joint(body,'weapon'),tip=joint(weapon,'tip'),base=joint(weapon,'edge'),gourd=joint(body,'flask')
 const sockets={weapon,tip,base,gourd,primary:limbs[0].hand,support:limbs[1].hand}
 const links=[[body,head],[weapon,tip]]
 for(const l of limbs)links.push([body,l.thigh],[l.thigh,l.shin],[l.shin,l.ankle],[head,l.arm],[l.arm,l.fore],[l.fore,l.hand])
 links.push([limbs[0].arm,limbs[1].arm])
 return {root,body,torso,head,limbs,sockets,bones,links,profile}
}

// Two fixed-length bones point down in local bind space. Solve the elbow
// or knee in its bend plane, then convert both rotations to local space.
// The end target is softened near full extension instead of scaling limbs.
export function twoBone(upper,lower,end,L1,L2){
 const direction=vec(),pivot=vec(),normal=vec(),a=vec(),b=vec(),previous=vec()
 const upperQ=q(),lowerQ=q(),inverse=q()
 const span=L1+L2,lo=abs(L1-L2)+.001
 // Parallel-transport each local frame as the limb turns. Restore twist
 // towards bind pose gradually when safely away from the antipodal direction.
 const swing=q(),canonical=q(),oldDir=vec()
 let ready=false
 function orient(d,rotation,dt){
  if(!ready){rotation.setFromUnitVectors(down,d);return}
  oldDir.copy(down).applyQuaternion(rotation)
  rotation.premultiply(swing.setFromUnitVectors(oldDir,d))
  const w=saturate((.96-d.y)/.42)
  if(w>0)rotation.slerp(canonical.setFromUnitVectors(down,d),1-Math.exp(-dt*w*11))
  rotation.normalize()
 }
 function solve(start,goal,pole,parentRotation,endOrientation,soft=.026,grip=1,dt=1/60){
  direction.subVectors(goal,start)
  const len=direction.length()
  if(len<1e-7)direction.copy(down);else direction.multiplyScalar(1/len)
  let r=max(lo,len)
  if(soft>0&&r>span-soft)r=span-soft*Math.exp(-(r-span+soft)/soft)
  r=min(r,span-1e-6)
  const along=(L1*L1-L2*L2+r*r)/(2*r)
  const perpendicular=sqrt(max(0,L1*L1-along*along))
  normal.copy(pole).addScaledVector(direction,-pole.dot(direction))
  if(normal.lengthSq()<.003)normal.copy(previous).addScaledVector(direction,-previous.dot(direction))
  if(normal.lengthSq()<.00001){
   normal.set(abs(direction.x)<.7?1:0,abs(direction.x)<.7?0:1,0)
   normal.addScaledVector(direction,-normal.dot(direction))
  }
  previous.copy(normal.normalize())
  pivot.copy(direction).multiplyScalar(along).addScaledVector(normal,perpendicular)
  a.copy(pivot).normalize()
  b.copy(direction).multiplyScalar(r).sub(pivot).normalize()
  orient(a,upperQ,dt);orient(b,lowerQ,dt);ready=true
  upper.quaternion.copy(upperQ)
  if(parentRotation)upper.quaternion.premultiply(inverse.copy(parentRotation).invert())
  lower.quaternion.copy(upperQ).invert().multiply(lowerQ)
  end.quaternion.copy(lowerQ).invert().multiply(endOrientation)
  if(grip<1)end.quaternion.slerp(identity,1-saturate(grip))
  return len-r
 }
 const identity=q()
 solve.reset=()=>{ready=false;previous.set(0,0,0)}
 return solve
}
