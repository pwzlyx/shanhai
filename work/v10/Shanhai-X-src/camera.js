import {Vector3} from 'three'
import {damp,mix,saturate,smooth,wrap} from './motion-core.js'

const {min,max,PI,cos,sin,atan2,hypot,exp,sqrt}=Math
const clamp=(x,a,b)=>min(b,max(a,x))
// Distances are metres. Pitch is measured down from horizontal, in radians.
// A preset changes composition only. Input and combat remain with the caller.
export const shots=Object.freeze([
 Object.freeze({name:'标准',distance:4.52,height:1.16,side:.55,fov:46}),
 Object.freeze({name:'全身',distance:5.70,height:1.08,side:.16,fov:48}),
 Object.freeze({name:'近肩',distance:3.68,height:1.19,side:.72,fov:45})
])
const subjects=[
 [-1.26,1.22,5.8,.052,.055,2.67,33],
 [-.86,1.15,5.8,1.08,.13,2.82,34],
 [1.54,2.11,-2.54,-.49,.084,4.43,39],
 [2.2,.02,1.58,.19,.35,4.9,40],
 [-10.8,.68,-17.5,.69,.08,6.5,40],
 [3.05,3.46,-7.45,2.82,.12,8.22,36],
 [-.85,1.26,5.8,2.53,.12,1.53,32],
 [-.85,1.586,5.8,3.41,.046,1.12,30]
]
// Bearing from the actor to the observation camera. At -π/2, +Z
// (forward in actor space) projects to screen right.
const studyAngles=[0,-PI/2,0,PI]
const defaultPitch=.158
const orbitLimit=19.22 // Valley's first band of shoreline trees, clear of the arena.
// Available horizontal distance along a camera boom before reaching the trees.
function freeLength(x,z,dx,dz){
 const dot=x*dx+z*dz
 return sqrt(max(0,dot*dot+orbitLimit**2-x*x-z*z))-dot
}

export function createCameraRig(lens){
 const recoil=new Vector3(),eye=new Vector3(),aim=new Vector3(),opening=new Vector3(),openingAim=new Vector3()
 const state={focusDistance:0,cinema:1,shake:0}
 let yaw,requestedYaw,pitch,requestedPitch,locking,turnSpeed,recentering,zoom,blend,drift,orbit
 let back,side,high,lead,fov,press,lock,near,lift,boost,age,kick,lagX,lagZ,lastX,lastZ
 let index=0,feedback=true,lastType='',ready=false
 // Only the presentation camera orbits. yaw remains the input reference.
 let studyIndex,studyAz,studySpeed,studyMix,studyLead,studyRange,studyAltitude
 let studyZoom,studyPitch
 function clearStudy(){
  studyIndex=studySpeed=studyMix=studyLead=studyZoom=0
  studyRange=4.45;studyAltitude=studyPitch=.074
 }
 function study(i){
  if(!Number.isInteger(i)||i<0||i>=studyAngles.length)throw new RangeError('Unknown study view')
  studyIndex=i
  return i
 }
 function reset(){
  clearStudy()
  yaw=requestedYaw=.243;pitch=requestedPitch=defaultPitch
  locking=recentering=ready=false;lastType='';orbit=lastX=lastZ=undefined
  turnSpeed=zoom=blend=drift=press=lock=near=boost=lift=lead=age=kick=lagX=lagZ=0
  const s=shots[index]
  back=s.distance;side=s.side;high=s.height;fov=s.fov
  state.shake=0;state.focusDistance=back;state.cinema=1
 }
 function look(dx,dy,locked){
  if(studyIndex){
   studyPitch=clamp(studyPitch+dy*.002,-.105,.39)
   return
  }
  if(!locked&&dx){requestedYaw=wrap(requestedYaw+dx*.00248);recentering=false}
  if(dy)requestedPitch=clamp(requestedPitch+dy*.002,-.12,.70)
 }
 function recenter(p,locked=false){
  if(!locked){requestedYaw=wrap(PI-p.a);recentering=true}
  requestedPitch=defaultPitch;zoom=0
 }
 function zoomBy(n){
  if(studyIndex)studyZoom=clamp(studyZoom+n,-.46,1.6)
  else zoom=clamp(zoom+n,-1.12,2)
 }
 function choose(i){
  if(!Number.isInteger(i)||!shots[i])throw new RangeError('Unknown camera preset')
  index=i;zoom=0
  return shots[i].name
 }
 function impact(amount){
  if(!feedback)return
  kick=min(.20,max(kick,amount));age=0
 }
 function setFeedback(value){feedback=!!value;if(!feedback)kick=0}

 function rotate(dt,p,b,locked,small){
  if(locking!==locked){
   // Discard unsatisfied tracking error at handoff. Otherwise manual
   // sensitivity catches up to the old auto-target in a single frame.
   if(locked||!recentering){requestedYaw=yaw;recentering=false}
   turnSpeed=0;locking=locked
  }
  if(locked){
   const dx=b.x-p.x,dz=p.z-b.z,r=hypot(dx,dz)
   // A crossing through the pivot has no well-defined bearing.
   if(r>.86)requestedYaw=atan2(dx,dz)-(.32+.55*near)*(1-.85*small)
   const desired=clamp(wrap(requestedYaw-yaw)*9.8,-4.15,4.15)*smooth((r-.65)/.75)
   turnSpeed=damp(turnSpeed,desired,24,dt)
   yaw=wrap(yaw+turnSpeed*dt)
  }else{
   const error=wrap(requestedYaw-yaw),cap=(recentering?4.65:19)*dt
   yaw=wrap(yaw+clamp(damp(0,error,recentering?11:39,dt),-cap,cap))
   if(Math.abs(error)<.008)recentering=false
  }
  pitch=damp(pitch,requestedPitch,25,dt)
 }

 function followRoot(p,dt){
  if(lastX===undefined||hypot(p.x-lastX,p.z-lastZ)>2){
   lagX=lagZ=0
  }else if(dt>0){
   // Exact first-order response to a linearly travelling root. Smooth
   // starts and stops without inheriting the hip or head oscillator.
   const c=19*dt,f=exp(-c),m=(1-f)/c
   lagX=f*lagX+m*(p.x-lastX);lagZ=f*lagZ+m*(p.z-lastZ)
   const scale=min(1,.43/max(1e-8,hypot(lagX,lagZ)))
   lagX*=scale;lagZ*=scale
  }
  lastX=p.x;lastZ=p.z
 }
 function compose(dt,real,d,solo,small,portrait){
  const {p,b}=d,s=shots[index],tracking=!!d.keys.lock&&!solo
  followRoot(p,dt)
  lock=damp(lock,+tracking,8.5,real)
  // A free camera has no opponent input. Even the focal plane and FOV
  // are independent of the opponent until the player requests a lock.
  near=damp(near,tracking?smooth((7-d.dist)/4.7):0,7,real)
  lead=damp(lead,tracking?min(2.2,d.dist*.24):0,8.5,real)
  rotate(real,p,b,tracking,small)
  boost=damp(boost,+!!p.sprinting,5.8,dt)
  press=damp(press,p.state==='charge'?saturate(p.charge||0):0,7,dt)
  lift=damp(lift,.42*(p.y||0)+(tracking?.17*min(b.y||0,2.5):0),9,dt)
  side=damp(side,(s.side+.07*press+.26*lock+.16*near)*(1-small*.76),9,real)
  high=damp(high,s.height+.04*lock+.04*near,8,real)
  const goal=max(3.30,s.distance+zoom+.24*boost-.27*press)+1.15*small+.50*lock+.47*near
  back=damp(back,goal,8.7,real)
  const x=sin(yaw),z=-cos(yaw),e=pitch+.22*near
  const cx=p.x-lagX-z*side,cz=p.z-lagZ+x*side
  const boom=back*cos(e),avail=freeLength(cx,cz,-x,-z)
  const range=min(boom,max(1.28,avail))
  const wall=saturate((boom-range)/max(1,boom-1.35))
  const wanted=s.fov+small*6+portrait*10+boost*2.4-press*2.6+2.8*lock+1.1*near+wall*(15+4*near)
  fov=damp(fov,wanted,9,real)
  // When the boom shortens, aim through the player plane. At full
  // extension we look ahead, but at the bank that would crop feet.
  const depth=range+lagX*x+lagZ*z
  const narrow=smooth((4.48-depth)/2.12)
  const slope=Math.tan(e)
  const base=mix(high+lift+(lead-(depth-range))*slope*.7,1.00+.21*near+.83*(p.y||0)+.32*lift,narrow)
  const eyeY=max(.22,base+depth*slope)
  eye.set(cx-x*range,eyeY,cz-z*range)
  aim.set(cx+x*lead,eyeY-(range+lead)*slope,cz+z*lead)
  state.focusDistance=eye.distanceTo(aim)
  age+=real
  if(kick>0){
   const a=kick*exp(-14*age)
   if(a<.0008)kick=0
   // A small, decaying recoil without rolling the horizon.
   eye.addScaledVector(recoil.subVectors(eye,aim).normalize(),a*.47*sin(42*age))
   eye.y+=a*.19*sin(58*age);aim.y-=a*.085*sin(39*age)
   state.shake=a
  }else state.shake=0
  eye.y=max(.18,eye.y)
  blend=saturate(blend+real/.46)
 }

 // Interpolate around the runner in polar coordinates. A linear eye
 // blend from front to rear would travel straight through the actor.
 function observe(p,facing,dt){
  const pos=lens.position
  const dx=pos.x-aim.x,dz=pos.z-aim.z
  const az=atan2(dx,dz),alt=atan2(pos.y-aim.y,hypot(dx,dz))
  const target=studyIndex?facing+studyAngles[studyIndex]:az
  if(studyMix===0)studyAz=az
  if(!ready||lastType!=='play'){
   studyAz=target;studyMix=1
  }
  let error=wrap(target-studyAz)
  // At an abrupt reversal, keep turning on the side already chosen.
  if(Math.abs(error)>3.03&&error*studySpeed<0)error+=Math.sign(studySpeed)*2*PI
  const rate=clamp(10*error,-4.6,4.6)
  studySpeed=damp(studySpeed,rate,23,dt)
  studyAz=wrap(studyAz+studySpeed*dt)
  if(studyIndex)studyMix=min(1,studyMix+dt/.38)
  else if(Math.abs(error)<.35)studyMix=max(0,studyMix-dt/.34)
  if(!studyMix){studySpeed=0;return}

  const w=smooth(studyMix)
  const axis=studyIndex?studyAz:az+wrap(studyAz-az)*w
  studyLead=damp(studyLead,studyIndex===1?.16:0,10,dt)
  studyRange=damp(studyRange,4.45+studyZoom,12,dt)
  studyAltitude=damp(studyAltitude,studyPitch,15,dt)
  const x=sin(axis),z=cos(axis),offset=studyLead*min(1,lens.aspect)
  aim.set(mix(aim.x,p.x+z*offset,w),mix(aim.y,.89+.84*(p.y||0),w),mix(aim.z,p.z-x*offset,w))
  const angle=mix(alt,studyAltitude,w)
  // Keep the apparent height approximately fixed even where the bank
  // shortens the boom. Allow extra room for a forward foot in perspective.
  const radius=mix(state.focusDistance,studyRange,w)
  const boom=radius*cos(angle)
  const length=min(boom,max(1.28,freeLength(aim.x,aim.z,x,z)))
  pos.set(aim.x+x*length,max(.22,aim.y+length*Math.tan(angle)),aim.z+z*length)
  const distance=pos.distanceTo(aim)
  const field=2*Math.atan(.287*max(1,.74/lens.aspect))*180/PI
  const half=radius*Math.tan(mix(lens.fov,field,w)*PI/360)+.124*(radius-distance)
  lens.fov=2*Math.atan(half/distance)*180/PI
  state.focusDistance=distance;state.shake*=1-w;state.cinema*=1-w
 }

 function update(dt,real,d,title=false,inspect=null,solo=false,facing=d.p.a){
  const type=inspect?.practice?'drill':inspect?'study':title?'title':'play'
  if((!solo||type!=='play')&&(studyIndex||studyMix))clearStudy()
  if(ready&&type===lastType&&dt===0&&real===0){
   lens.updateProjectionMatrix();lens.updateMatrixWorld()
   return state
  }
  const {p,b}=d,ratio=lens.aspect,small=saturate((1.5-ratio)*1.15),portrait=+(ratio<.92)
  drift+=real
  opening.set(.14*sin(.23*drift),1.47+.03*sin(.33*drift),11.24+small*2.35+portrait*3.6+.19*cos(.34*drift))
  openingAim.set(-.36+small*.74,1.49,-2.7)
  const menuFov=37+small*4+portrait*14
  if(type==='play'){
   compose(dt,real,d,solo,small,portrait)
   const w=smooth(blend)
   lens.position.copy(opening).lerp(eye,w)
   aim.lerp(openingAim,1-w)
   state.cinema=1-w
   state.focusDistance=mix(opening.distanceTo(openingAim),state.focusDistance,w)
   lens.fov=mix(menuFov,fov,w)
   if(solo&&(studyIndex||studyMix))observe(p,facing,real)
  }else{
   blend=0;state.shake=0;state.cinema=1
   if(type==='title'){
    aim.copy(openingAim);lens.position.copy(opening)
    state.focusDistance=opening.distanceTo(aim);lens.fov=menuFov
   }else{
    let az,alt
    if(type==='drill'){
     orbit=orbit===undefined?p.a:orbit+wrap(p.a-orbit)*(1-exp(-10*dt))
     az=orbit+inspect.x;alt=inspect.y
     state.focusDistance=6.19*inspect.range*max(1,1.54/ratio)
     aim.set(p.x+.57*sin(orbit),1.76,p.z+.57*cos(orbit));lens.fov=43
    }else{
     const [cx,cy,cz,a,v,r,field]=subjects[inspect.index]
     az=a+inspect.x;alt=clamp(v+inspect.y,inspect.index===4?.06:inspect.index===3?.092:-.15,1.08)
     aim.set(cx,cy,cz);state.focusDistance=r*inspect.range*max(1,1.32/ratio)
     if(inspect.index===2){
      const k=smooth((.61-cos(az+.28))/.96)
      aim.x=mix(cx,b.x,k);aim.y=mix(cy,1.68,k);aim.z=mix(cz,b.z,k)
      state.focusDistance+=1.52*k
     }
     lens.fov=field
    }
    eye.set(sin(az)*cos(alt),sin(alt),cos(az)*cos(alt))
    lens.position.copy(aim).addScaledVector(eye,state.focusDistance)
    lens.position.y=max(.2,lens.position.y)
   }
  }
  lens.lookAt(aim);lens.updateProjectionMatrix();lens.updateMatrixWorld()
  ready=true;lastType=type
  return state
 }
 reset()
 return {reset,study,get studyIndex(){return studyIndex},look,zoomBy,impact,recenter,choose,setFeedback,update,
   cycle:()=>choose((index+1)%shots.length),
   get preset(){return shots[index].name},get yaw(){return yaw},get feedback(){return feedback}}
}
