import * as T from 'three'
import {twoBone} from './biped.js'
import {PoseMixer,wrap,smooth,saturate,damp} from './motion-core.js'
import {createBodyActions} from './body-actions.js'
import {attackFor} from './weapon.js'
const {sin,cos,max,min,sqrt}=Math
const v=()=>new T.Vector3(),q=()=>new T.Quaternion()

// The controller knows only the biped, sockets and action-set contract.
// Skin, armour, particle effects, input bindings and combat do not enter here.
export function animateBiped(rig,initialWeapon,onPose=()=>{}){
 const {root,body,torso,head,profile:P,limbs,sockets}=rig
 const {weapon:mount,tip,base,gourd}=sockets
 const actions=createBodyActions(P),blend=new PoseMixer(19),channels=new Float64Array(19)
 const feetMixer=new PoseMixer(10),targets=new Float64Array(10)
 const invBody=q(),invTorso=q(),axis=v(),across=v(),cross=v(),basis=new T.Matrix4(),delta=v(),pickup=v()
 const strap=q(),strapAngles=new T.Euler(0,0,0,'YXZ'),backAnchor=v()
 const sides=limbs.map(l=>({
  ...l,foot:v(),feet:{},shoulder:v(),socket:v(),pole:v(),goal:v(),footQ:q(),heelDown:true,
  solveLeg:twoBone(l.thigh,l.shin,l.ankle,P.thigh,P.shin),
  solveArm:twoBone(l.arm,l.fore,l.hand,P.upperArm,P.forearm)
 }))
 let weapon,carry=1,forced,prevState='',elapsed=0,torsoLag=0,footfall=0,landedFoot=null
 let transitionKey='',headYaw=0,rawYaw=0,backWeight=0,anchorDistance=0
 const api={update,reset,equip,rig,root,tip,base,get footfall(){return footfall},get landedFoot(){return landedFoot},
  get trailWindow(){return weapon.trailWindow},get weapon(){return weapon},get pose(){return blend.out}}
 function reset(){
  actions.reset();blend.reset();feetMixer.reset()
  for(const l of sides){l.solveArm.reset();l.solveLeg.reset();l.heelDown=true}
  forced=true;prevState=transitionKey='';carry=1;elapsed=torsoLag=headYaw=footfall=backWeight=0;landedFoot=null
 }
 function equip(def){
  if(!def||typeof def.sample!=='function'||!def.grips?.length||!(def.tip>def.base))throw Error('Invalid motion set')
  weapon=def;mount.name=weapon.id
  base.position.y=def.base;tip.position.y=def.tip
  if(def.carry){
   // Project a point between the shoulder blades onto the bind-pose
   // shaft. The resulting strap location is local to this loadout.
   const [yaw,pitch,,x,y,z]=def.carry
   axis.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))
   backAnchor.set(x,y,z)
   anchorDistance=max(0,min(def.tip,delta.set(0,.85*P.shoulderY,0).sub(backAnchor).dot(axis)))
   backAnchor.addScaledVector(axis,anchorDistance)
   backAnchor.y-=P.strapDrop;backAnchor.z-=P.strapPadding
  }
  if(!transitionKey)reset()
 }
 // A common motion frame is consumed by the spine and both hands.
 function update(s){
  const dt=min(.1,max(0,s.dt??1/60))
  if(!forced&&dt===0)return
  const state=s.state||'idle',t=saturate(s.t||0),time=s.time??elapsed
  if(!s.state||s.time==null)s={...s,state,time}
  elapsed+=dt
  const roll=state==='roll',slash=state==='slash'
  const active=slash?attackFor(s,weapon.rules):null
  // Jump is continuously weighted over the ground pose, with its own
  // anticipation clock. Starting another blend would hide the push-off.
  const key=weapon.id+'/'+(active?active.id+'-'+s.chain:state==='run'||state==='jump'?'idle':state)
  const {gait:g,breath,grounded,groundTrack,rollAngle,bob}=actions.begin(s)
  const desired=state==='sheathe'?(s.sheathed?1-smooth(t):smooth(t)):+!!s.sheathed
  if(forced||state==='sheathe'||prevState==='sheathe')carry=desired
  else carry+=min(dt*2.81,max(-dt*(slash?4.04:3.64),desired-carry))
  // Overlay locomotion and breathing after evaluating the weapon track.
  weapon.sample(channels,s,g,carry)
  if(!forced){
   const base=key===transitionKey?rawYaw:blend.out[0]
   channels[0]=base+wrap(channels[0]-base)
  }
  rawYaw=channels[0]
  actions.apply(channels)
  const duration=weapon.blendTime?.[state]??.155
  const c=blend.sample(channels,key,dt,duration,forced)
  const [yaw,tilt,spin,x,y,z,lean,twist,sink,shift,sway,bank,grabA,grabB,tuck,dead,drink,lift,wind]=c
  body.position.set(sway,P.height-sink+bob,shift)
  body.rotation.set(rollAngle,g.hipYaw,.24*bank+.062*tuck+g.hipRoll)
  invBody.copy(body.quaternion).invert()
  // The pose owns the chest's absolute twist. Remove pelvic yaw from
  // the spine to keep the shoulders opposing the advancing thigh.
  torso.rotation.set(lean,twist-g.hipYaw,bank,'YXZ')
  invTorso.copy(torso.quaternion).invert()
  torsoLag=forced?twist:damp(torsoLag,twist,15,dt)
  headYaw=damp(headYaw,s.lookYaw||0,12,dt)
  head.rotation.set(-lean*.43+.06+.036*wind+.49*dead-.068*g.thrust,
   -torsoLag*.65-.36*g.run*(twist-torsoLag)+.019*sin(.89*time)+headYaw+.11*g.turn,
   -.37*bank+.115*g.corner)
  // Keep ground targets in actor space; explicitly pass authority to authored
  // foot tracks in attacks, and hand it back over a short blend on recovery.
  const footKey=groundTrack?'ground':key
  for(let i=0;i<2;i++){
   const l=sides[i],f=l.feet,k=i*5
   Object.assign(f,g.feet[i])
   weapon.feet?.(s,i,f)
   actions.foot(f,l.side,tuck,dead)
   targets[k]=f.x;targets[k+1]=f.y;targets[k+2]=f.z;targets[k+3]=f.pitch;targets[k+4]=f.yaw
  }
  const legs=feetMixer.sample(targets,footKey,dt,groundTrack?.164:.099,forced)
  let ceiling=body.position.y
  for(let i=0;i<2;i++){
   const l=sides[i],k=i*5
   l.foot.fromArray(legs,k)
   const hip=delta.copy(l.thigh.position).applyQuaternion(body.quaternion)
   const hsq=(l.foot.x-sway-hip.x)**2+(l.foot.z-shift-hip.z)**2
   const reach=P.thigh+P.shin-.006
   const top=l.foot.y-hip.y+sqrt(max(.20,reach**2-hsq))
   if(!roll)ceiling=min(ceiling,top)
  }
  body.position.y=max(body.position.y-.148,ceiling)
  for(let i=0;i<2;i++){
   const l=sides[i],k=i*5
   l.foot.sub(body.position).applyQuaternion(invBody)
   if(roll)l.foot.lerp(pickup.set(.152*l.side,-.341,.183+.088*l.side),smooth(tuck*1.62))
   l.pole.set(.23*l.side,.055,1)
   l.ankle.rotation.set(legs[k+3],legs[k+4],0,'YXZ')
   l.footQ.copy(l.ankle.quaternion).premultiply(invBody)
   if(roll)l.footQ.slerp(invTorso,smooth(tuck*1.72))
   l.solveLeg(l.thigh.position,l.foot,l.pole,null,l.footQ,.009,1,dt)
   const down=l.feet.plant>.75
   if(!forced&&down&&!l.heelDown&&g.run>.17&&grounded){
    footfall++;landedFoot=l.ankle
   }
   l.heelDown=down
  }
  // The prop drives the hand sockets. Translate both grip targets together
  // into reachable space. Scapula protraction covers the remaining margin.
  const pitch=roll||carry>.05?tilt:max(tilt,Math.asin(max(-1,min(1,(.072-y-body.position.y)/weapon.tip))))
  axis.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))
  across.set(-sin(yaw)*sin(pitch),cos(pitch),-cos(yaw)*sin(pitch))
  mount.position.set(x,y,z)
  mount.quaternion.setFromRotationMatrix(basis.makeBasis(across,axis,cross.crossVectors(across,axis)))
  mount.rotateY(spin)
  // Keep the carried prop against the moving back. Let the strap pivot
  // in roll so the ground-side end does not swing into the ground. Fade
  // this offset out before grip constraints take control of the prop.
  const strapped=s.sheathed&&(state==='idle'||state==='run'||state==='jump')?1:0
  backWeight=forced?strapped:damp(backWeight,strapped,18,dt)
  const attach=backWeight*(1-smooth(max(grabA,grabB)))*smooth((carry-.5)/.5)
  if(attach>0&&weapon.carry){
   strapAngles.set(lean*attach,(twist-g.hipYaw)*attach,.04*Math.tanh(bank/.04)*attach)
   strap.setFromEuler(strapAngles)
   mount.quaternion.premultiply(strap)
   axis.applyQuaternion(strap)
   delta.copy(backAnchor).applyQuaternion(torso.quaternion).addScaledVector(axis,-anchorDistance)
   mount.position.lerp(delta,attach)
  }
  const reach=P.upperArm+P.forearm-.012
  for(const l of sides){
   l.shoulder.set(l.side*P.shoulders,P.shoulderY,0).applyQuaternion(torso.quaternion)
   l.grab=l.side<0?grabA:grabB
  }
  for(let pass=0;pass<3;pass++)for(let i=0;i<2;i++){
   const l=sides[i],a=weapon.grips[i]
   if(a==null||l.grab<.08)continue
   delta.copy(mount.position).addScaledVector(axis,a).sub(l.shoulder)
   const len=delta.length(),excess=len-reach-P.reachAllowance
   if(excess>0)mount.position.addScaledVector(delta,-excess*smooth((l.grab-.08)/.9)/len)
  }
  for(let i=0;i<2;i++){
   const l=sides[i],k=l.side
   l.socket.copy(mount.position).addScaledVector(axis,weapon.grips[i]??0)
   actions.freeHand(l.goal,k,l.shoulder,l.pole)
   const grasp=saturate(l.grab)
   l.goal.lerp(l.socket,grasp)
   // A straight line from a low wrist to an over-shoulder grip can pass
   // through the elbow pole. Arc around it only during the hand-off.
   const arc=4*grasp*(1-grasp)*smooth((l.socket.y-l.shoulder.y+.21)/.24)*smooth((l.shoulder.z-l.socket.z+.1)/.18)
   l.goal.z+=arc*.18
   l.goal.x+=arc*.065*k
   if(k===1){
    l.goal.lerp(pickup.set(.057,.657,.275),drink).lerp(pickup.set(.379,-.219,.192),dead)
    gourd.position.set(.226,-.053,-.059).lerp(l.goal,lift)
    gourd.rotation.set(-1.44*drink,.018*breath,-.34+.447*drink+.093*g.gait)
   }
   delta.subVectors(l.goal,l.shoulder)
   const distance=delta.length(),h=distance-reach
   l.shoulder.addScaledVector(delta,min(P.reachAllowance,max(0,h))/max(.001,distance))
   l.arm.position.copy(l.shoulder).applyQuaternion(invTorso).sub(l.clavicle.position)
   const occupied=smooth(max(l.grab,actions.reachOut,tuck,k===1?max(drink,dead):0))
   l.pole.lerp(pickup.set((.84+.66*actions.reachOut*(1-l.grab))*k,-.84+.39*wind,-.72),occupied)
   l.pole.z-=arc*.4
   l.solveArm(l.shoulder,l.goal,l.pole,torso.quaternion,mount.quaternion,.01,l.grab,dt)
  }
  onPose(time,g.run,max(tuck,dead,1.73*sink),-.96*torsoLag,g.gait,s.charge||0)
  transitionKey=key;prevState=state;forced=false
 }
 equip(initialWeapon)
 return api
}
