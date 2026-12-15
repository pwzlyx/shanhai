import {Vector3} from 'three'
import {damp,wrap,saturate,smooth,PoseMixer} from './motion-core.js'

// +Z is forward. All joint handles are Object3D nodes, not render meshes.
// A new quadruped supplies its bind points, resting height and action channels.
// The actor owns the world trajectory. This solver only writes local transforms.
const {sin,cos,PI,abs,min,max,hypot,sqrt,floor,atan2}=Math,TAU=2*PI
const limit=(x,r)=>min(r,max(-r,x)),frac=x=>x-floor(x)
const channels=[
 'shift','drop','push','pitch','twist','roll','dip','nod','look','tilt','open',
 'charge','reach','claw','pounce','spin','unweight','fan','lash','flinch','down','death','fury'
]
const down=new Vector3(0,-1,0)
function segment(node,start,end,axis){
 axis.subVectors(end,start)
 node.position.copy(start)
 node.scale.y=max(.001,axis.length())
 node.quaternion.setFromUnitVectors(down,axis.normalize())
}
function makeContact(leg){
 return {
  ...leg, planted:false,landed:false,loc:0,x:0,z:0,yaw:0,oldX:0,oldZ:0,
  startX:0,startZ:0,startYaw:0,tx:0,tz:0,rise:0,step:false,previous:0,
  hip:new Vector3(),knee:new Vector3(),ankle:new Vector3(),tip:new Vector3(),
  axis:new Vector3(),pole:new Vector3()
 }
}

// While a paw carries load its world position and heading do not change.
// During swing, aim for the neutral attachment at the middle of the next
// support phase. Turning in place therefore produces real lateral footsteps.
function plant(l,q,cycle,delta,duty,locomotion,first){
 const {x,z,c,s,heading,dt,turnStep,fast,moving,pose}=q
 const {side,front}=l
 const ax=x+c*l.homeX+s*l.homeZ,az=z-s*l.homeX+c*l.homeZ
 const active=front&&side===q.lead
 const free=max(pose.pounce,pose.unweight,pose.down,active?pose.reach:0)
 const p=frac(cycle+(front===(side<0)?0:.5)+(side>0?.585*fast:0))
 const t=saturate(p/duty)
 const dist=hypot(l.x-ax,l.z-az)
 const reset=first||free>.92
 if(reset){
  l.x=l.oldX=ax;l.z=l.oldZ=az;l.yaw=heading
  l.rise=0;l.step=false;l.previous=p
 }
 l.landed=l.step&&p>=duty&&l.rise>.21&&free<.01
 if(p<l.previous-.3||p>=duty)l.step=false
 const start=!reset&&t<1&&!l.step&&(moving||dist>.06)
 if(start){
  l.startX=l.x;l.startZ=l.z;l.startYaw=l.yaw
  l.step=true
  l.loc=p<=delta*1.45?0:p
  l.rise=min(1,max(.23,locomotion,dist*1.4))
 }
 l.previous=p
 let arc=0,toe=0
 if(l.step){
  const u=saturate((p-l.loc)/max(.001,duty-l.loc))
  const weight=smooth(u)
  // Estimate the future landing from the actual displacement of the anchor.
  // Limit the prediction radius on rapid direction changes or a stopped dash.
  const vx=ax-l.oldX,vz=az-l.oldZ
  const ahead=max(0,(.5+.5*duty-p)/max(.001,delta))
  // Integrate a constant-curvature path (the straight case is its limit).
  const half=turnStep*.5,angle=(ahead+1)*half
  const chord=abs(half)<1e-6?ahead:sin(ahead*half)/sin(half)
  const scale=limit(chord,(2.35+fast*2.45)/max(.0001,hypot(vx,vz)))
  const co=cos(angle),si=sin(angle)
  const tx=ax+(vx*co+vz*si)*scale,tz=az+(vz*co-vx*si)*scale
  // Replan early in swing, then commit. A stop just before contact must
  // not jerk the leg back to the socket on the next frame.
  const adaptation=(21+fast*8)*(1-smooth((u-.32)/.57))
  l.tx=start?tx:damp(l.tx,tx,adaptation,dt)
  l.tz=start?tz:damp(l.tz,tz,adaptation,dt)
  l.x=l.startX+weight*(l.tx-l.startX);l.z=l.startZ+weight*(l.tz-l.startZ)
  l.yaw=l.startYaw+wrap(heading-l.startYaw)*weight
  arc=sin(PI*u)**2*l.rise
  toe=arc*cos(PI*u)*.49
 }
 l.oldX=ax;l.oldZ=az
 // At a collision, never force an old planted foot past anatomical reach.
 const radius=.994+.157*fast,r=hypot(l.x-ax,l.z-az)
 if(r>radius){
  l.x=ax+(l.x-ax)*radius/r;l.z=az+(l.z-az)*radius/r
 }
 l.planted=!l.step&&free<.01
 const lock=1-smooth(free)
 const dx=(l.x-ax)*lock,dz=(l.z-az)*lock
 const stride=s*dx+c*dz,lateral=c*dx-s*dz
 const rise=arc*lock,reach=active?pose.reach:0
 const {hip,tip,ankle,knee,axis,pole}=l
 hip.copy(l.socket).applyMatrix4(q.body.matrix)
 hip.y+=(front?.139:.115)*rise-.062*stride-.088*fast
 hip.z+=(front?.183:.163)*stride
 hip.x+=side*.069*rise+.14*lateral
 tip.set(l.homeX+lateral,l.height+rise*(q.stepHeight+.12*fast),l.homeZ+stride)
 l.paw.rotation.set(toe*lock,.09*side+wrap(l.yaw-heading)*lock,0)
 // Override the end effector before solving the leg, keeping the chain intact.
 q.pawAction?.(l,pose,reach)
 ankle.copy(tip)
 ankle.y+=l.wristY
 ankle.z+=l.wristZ+.087*stride
 // Project the elbow/knee pole onto the plane normal to the hip–ankle line.
 // A small outward bias avoids a pole flip at the top of the lifting arc.
 axis.subVectors(ankle,hip)
 const D=max(.0001,axis.length())
 axis.multiplyScalar(1/D)
 pole.set(side*(.12+.49*reach),.03,front?-1:1)
 pole.addScaledVector(axis,-pole.dot(axis)).normalize()
 const along=(D*D+l.upperLength**2-l.lowerLength**2)/(2*D)
 const bend=sqrt(max(.011,l.upperLength**2-along*along))
 knee.copy(hip).addScaledVector(axis,min(.90*D,max(.10*D,along))).addScaledVector(pole,bend)
 segment(l.upper,hip,knee,axis);segment(l.lower,knee,ankle,axis);segment(l.wrist,ankle,tip,axis)
 l.paw.position.copy(tip)
}

export function makeQuadruped({rig,body,head,jaw,legs,tails=[],profile}){
 const feet=legs.map(makeContact),mixer=new PoseMixer(channels.length)
 const target=new Float64Array(channels.length),pose={},raw={}
 const q={body,pose,lead:profile.lead??1,stepHeight:profile.stepHeight??.41,
  pawAction:profile.pawAction,scratch:new Float64Array(profile.trackSize??4)}
 let ready=false,cycle=0,clock=0,tail=0,run=0,fast=0,track=0,lag=0,bank=0,turn=0,spin=0
 let ox=0,oz=0,oldHeading=0
 function reset(){
  ready=false;cycle=clock=tail=run=fast=track=lag=bank=turn=spin=0
  for(const foot of feet)foot.step=foot.planted=foot.landed=false
  mixer.reset()
 }
 function update(s){
  const dt=min(.1,max(0,s.dt??.016)),x=s.x??0,z=s.z??0,a=s.a??0
  if(ready&&!dt){for(const foot of feet)foot.landed=false;return false}
  if(ready&&hypot(x-ox,z-oz)>max(2.5,50*dt))reset()
  const first=!ready
  if(first){ox=x;oz=z;oldHeading=a;clock=(s.time??0)*2.79}
  const yawDelta=wrap(a-oldHeading)
  lag=limit(damp(lag-yawDelta,0,21,dt),.38)
  bank=damp(bank,limit(yawDelta/max(.001,dt)*.31,1),13,dt)
  q.hit=first?saturate(s.hit||0):damp(q.hit,saturate(s.hit||0),44,dt)
  q.rage=first?Number(!!s.rage):damp(q.rage,Number(!!s.rage),8,dt)
  for(const k of channels)raw[k]=0
  const key=profile.sample(s,raw,q)
  // Unwrap the authored rotation before blending a completed or interrupted spin.
  spin+=wrap(raw.spin-spin)
  raw.spin=spin
  for(let i=0;i<channels.length;i++)target[i]=raw[channels[i]]??0
  const out=mixer.sample(target,key,dt,profile.fade?.(s)??.142,first)
  for(let i=0;i<channels.length;i++)pose[channels[i]]=out[i]
  const {down:fallen,death,charge,flinch,fury,lash,unweight}=pose
  const base=a+lag,heading=base+pose.spin
  q.turnStep=wrap(base-oldHeading-turn)
  const travel=hypot(x-ox,z-oz),stride=travel+abs(q.turnStep)*profile.turnRadius
  const canStep=profile.canStep(s)&&!first
  const speed=canStep?stride/max(.001,dt):0
  const moving=speed>.065
  const velocity=saturate(speed/profile.trotSpeed)
  run=damp(run,velocity,14,dt)
  // Anticipate a gallop during the crouch, so diagonal contacts can change
  // to paired contacts before the root accelerates through the first stride.
  const gallop=profile.gallop?.(s)??(canStep?smooth((travel/max(.001,dt)-profile.trotSpeed-1.1)/6):0)
  fast=damp(fast,gallop,13,dt)
  const duty=.492+.224*fast
  const span=profile.stride*(1+fast*.99)
  const delta=dt*min(6.72,max(1.62,speed/span))
  if(moving||run>.001||feet.some(l=>l.step))cycle=frac(cycle+delta)
  else cycle=0
  const phase=cycle*TAU,gait=run*(1-fallen)*(1-unweight)
  const look=Number.isFinite(s.targetX)&&Number.isFinite(s.targetZ)?
   limit(wrap(atan2(s.targetX-x,s.targetZ-z)-base),.52):0
  track=damp(track,look*(1-fallen)*(1-unweight)*(1-.9*charge),10,dt)
  clock+=dt*(1-death)*(2.79+fury*1.33)
  tail+=dt*(1-death)*(1.15+fury*.851+.27*run)
  const breath=(1-death)*sin(clock),sway=(1-death)*sin(clock*.55)
  const bounce=sin(phase*2-.92)*gait
  const lean=gait*cos(phase)
  rig.rotation.y=lag+pose.spin
  body.position.set(pose.shift+.039*sway+.051*lean,
    profile.height+.034*breath+.079*bounce-pose.drop,
    .023*sway+pose.push-.063*lean*fast)
  body.rotation.set(.026*breath+.031*gait*cos(phase*2)+pose.pitch+.091*fast*lean,
    pose.twist+.034*sway+.051*gait*sin(phase)+.073*bank,
    pose.roll+.036*lean-.076*bank*gait)
  body.scale.y=1+.019*breath
  body.updateMatrix()
  head.position.y=profile.neck+.026*breath+pose.dip+.055*bounce
  head.rotation.set(.057+.028*(1-death)*sin(clock*.683)-.033*gait*cos(phase*2)+pose.nod,
    -.057*sway+.019*(1-death)*cos(clock*1.31)+track+pose.look,
    .023*(1-death)*cos(clock*.462)+pose.tilt+.026*bank)
  jaw.rotation.x=profile.jaw+.048*breath+pose.open
  q.x=x;q.z=z;q.c=cos(heading);q.s=sin(heading);q.heading=heading
  q.dt=dt;q.fast=fast;q.moving=moving
  for(const l of feet)plant(l,q,cycle,delta,duty,run,first)
  for(const deform of tails)deform(tail,pose.fan,min(1,fallen*.94+pose.pounce*.29+lash*.92),lash,fury,bank*run,flinch)
  oldHeading=a;turn=lag;ox=x;oz=z;ready=true
  return true
 }
 return {update,reset,pose,feet}
}
