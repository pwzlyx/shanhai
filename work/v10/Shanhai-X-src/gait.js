// +Z faces forward. The two output targets are root-local ankle transforms.
// The controller stores a world-space foothold in the moving root frame.
// No skin, animation names for a specific weapon, or renderer are needed.
import {damp, mix, saturate, smooth, wrap} from './motion-core.js'
const {PI,cos,sin,hypot,abs,min,max,floor,tanh}=Math, tau=2*PI
const free=new Set(['idle','run','guard','heal','sheathe','charge'])
const stance=(side)=>({side,x:side*.193,y:.112,z:side*.153,pitch:0,yaw:side*.164,plant:1,mode:'anchor',timer:0})
const channels=['x','z','y','yaw','pitch']

// Kinematic transition speed in reference-rig metres/s, independent of
// camera, input bindings, combat speed multipliers and the item being worn.
const walkingSpeed=1.65
const runningWeight=v=>smooth((v-walkingSpeed)/1.15)

// A cycle runs from one footfall to the next of the same foot. The length
// passed to walk() is HALF a cycle. Reuse the result buffer in the 120 Hz loop.
function sampleStride(speed,lateral,forward,out){
 const v=min(7.5,speed),across=abs(lateral)
 // Compact walking steps provide overlapping support, including side steps.
 // Adjust continuously through walk/run rather than switching on a button.
 const slow=1-smooth((v-walkingSpeed)/.86)
 const walking=min(.25+.225*v,.634)*(1-.437*across)
 const strafe=min(.153+.47*v,.31+.195*v-.004*v*v)*(1-.16*across)
 // Forward run cadence in same-foot cycles/min. Compare with the three
 // treadmill reference speeds in quality/cadence.mjs. Beyond 4.5 m/s the
 // sprint accelerates the rhythm to limit how far the feet must swing.
 const rate=68+5.8*v+1.1*max(0,v-4.5)**2
 const running=30*v/rate
 const stride=mix(strafe,running,smooth((forward-.15)/.85))
 out.stepLength=mix(stride,walking,slow)
 const reach=mix(.314-.16*across,.348-.165*across,slow)
 out.duty=min(.55,reach/out.stepLength)
 return out
}

export function createGait({scale=1}={}){
 if(!(scale>0&&Number.isFinite(scale)))throw new RangeError('Gait scale must be positive')
 // Work in the reference rig's dimensions so a taller rig takes fewer steps.
 const rest=[stance(-1),stance(1)],feet=rest.map(f=>({...f})),out={feet:[{},{}]}
 const strideSample={}
 let px,pz,heading,cycle,speed,moving,active,turnLoad
 let fastX,fastZ,slowX,slowZ,braking,previousV
 function reset(){
  px=pz=heading=undefined;cycle=speed=turnLoad=0;moving=false;active=true
  fastX=fastZ=slowX=slowZ=previousV=0;braking=false
  Object.assign(out,{run:0,sprint:0,strafe:0,longitudinal:1,sway:0,gait:0,bounce:0,phase:0,
   thrust:0,corner:0,turn:0,hipYaw:0,hipRoll:0})
  for(let i=0;i<2;i++)Object.assign(feet[i],rest[i])
  publish()
 }
 function publish(){
  for(let i=0;i<2;i++){
   const f=feet[i],o=out.feet[i]
   // Keep either toe or heel clear when the rolling sole is tilted.
   const sole=.112*cos(f.pitch)+(f.pitch>=0?.205:-.093)*sin(f.pitch)
   o.x=scale*f.x;o.y=scale*max(f.y,sole);o.z=scale*f.z
   o.yaw=f.yaw;o.pitch=f.pitch;o.plant=f.plant
  }
  return out
 }
 // Transform the previous anchor by inverse root motion, including pivoting.
 function anchor(f,dx,dz,da){
  const x=f.x,z=f.z
  f.x=cos(da)*x-sin(da)*z-dx
  f.z=sin(da)*x+cos(da)*z-dz
  f.yaw=wrap(f.yaw-da)
 }
 function walk(f,dx,dz,da,L,duty,lateral,advance,effort,dt){
  const side=f.side,off=cycle+(side===1?.5:0)
  const p=off-floor(off),u=saturate((p-duty*.5)/(1-duty))
  // During hard braking, the sole can touch before the nominal stance phase.
  // Latch that contact instead of redrawing the last few centimetres of swing.
  if(f.mode==='swing'&&abs(da)<dt*3&&u>.84&&f.timer>=.114&&f.y<.116&&abs(f.pitch)<.032){
   f.mode='anchor';f.pitch=0;f.y=.112;f.plant=1
  }
  if(f.mode==='anchor')anchor(f,dx,dz,da)
  if(f.mode==='anchor'&&(u<=0||u>.84)){
   // Lift a planted foot early if the player whips the camera around.
   if(f.x*side>.047&&hypot(f.x-.12*side,f.z)<.398&&abs(f.yaw)<.82){f.plant=1;return}
   f.mode='unlock'
  }
  // Lift before pushing the foot forward. Hold the horizontal target briefly
  // at both ends of swing so the rolling sole clears the ground first.
  const margin=.032,reachPhase=smooth((u-margin)/(1-2*margin))
  const path=(u===0||u===1) ? -2*L*(p-Math.round(p)) : L*(2*reachPhase-duty-2*(1-duty)*u)
  // Limit extension only in the air. A hard clamp or an overextended leg
  // would jerk the pelvis down each time the knee hits its reach limit.
  const extent=.355,soft=.106
  const travel=abs(path)<=extent?path:Math.sign(path)*(extent+soft*Math.tanh((abs(path)-extent)/soft))
  const across=abs(lateral),w=.135+.133*across+.017*smooth((across-.84)/.16)
  // Keep a little daylight between the boots on diagonal cross-steps.
  const x=side*min(.497,max(.089,w+side*travel*lateral))
  const z=side*(.006+.086*across)+travel*advance
  const yaw=.112*side+.28*lateral
  const flex=sin(tau*u),lift=sin(PI*u)**2+.39*flex**2
  const running=runningWeight(speed)
  const pitch=lift*(.115+.69*effort)*(.2+.92*flex)*advance
  const y=.112+lift*(.068+.162*effort)*(.97+(.18+.12*running)*flex)+.146*max(0,sin(pitch))
  if(f.mode!=='swing'){
   // Preserve the last actual pose through a direction change or a new step.
   f.ex=f.x-x;f.ez=f.z-z;f.ey=f.y-y;f.er=wrap(f.yaw-yaw);f.ep=f.pitch-pitch
   f.reach=f.mode==='unlock'?.067:0
   f.timer=0;f.mode='swing'
  }
  f.timer+=dt
  const memory=1-smooth(f.timer/.114)
  // A reversal can change the target faster than a leg can follow. A maximum
  // swing rate only applies to these interruptions, never to the planted leg.
  const ay=y+memory*f.ey-f.y+f.reach*4*memory*(1-memory)
  const ax=x+memory*f.ex-f.x,az=z+memory*f.ez-f.z
  const k=min(1,9.7*dt/max(.00001,hypot(ax,ay,az)))
  f.x+=ax*k;f.z+=az*k
  f.yaw+=wrap(yaw+memory*f.er-f.yaw)*k
  f.pitch+=(pitch+memory*f.ep-f.pitch)*k
  f.y=max(.112+.15*max(0,sin(f.pitch)),f.y+ay*k)
  f.plant=0
  if((u>=1||u<=0)&&memory<=0&&k===1){f.mode='anchor';f.plant=1}
 }
 // When braking, shortening a full running stride to a walking stride
 // in a few samples would pull both feet back through the ground. Keep
 // the current support in world space. Land the swing foot ahead of it
 // or recover a trailing foot first if it is about to run out of reach.
 function catchStep(f,dx,dz,da,dt){
  const side=f.side
  if(f.mode==='swing'&&f.y<.117&&abs(f.pitch)<.032){f.mode='anchor';f.y=.112;f.pitch=0;f.plant=1}
  if(f.mode==='anchor'&&f.z>-.266){anchor(f,dx,dz,da);return}
  if(f.mode!=='catch'){
   // The forward leg, or an already advancing knee, catches the body.
   // When the trailing leg reaches its limit, toe off earlier.
   const lead=f.z>0||(f.y>.14&&f.z>-.13)
   const reach=hypot(f.z-side*.153,f.x-side*.193)
   f.mode='catch';f.timer=0
   f.duration=lead?.07+.045*saturate((f.y-.112)/.21):.118+.062*saturate(reach/.48)
   f.h=lead?0:max(0,.088-f.y+.112)*saturate(reach/.24)
   f.kick=.056*smooth((-f.z-.265)/.097)*(1-smooth((f.y-.112)/.043))
   f.ex=f.x;f.ez=f.z;f.ey=f.y;f.er=f.yaw;f.ep=f.pitch
   const landing=lead?smooth((f.y-.119)/.114):1
   f.tx=mix(f.x,side*.193,landing)
   f.tz=mix(f.z,lead?.185:side*.153,landing)
  }
  recover(f,dx,dz,da,dt)
 }
 function recover(f,dx,dz,da,dt){
  f.timer+=dt
  const t=saturate(f.timer/f.duration),k=smooth(t)
  // Lift before translating and stop the horizontal motion before contact.
  const delay=f.ey<.116?.125:0
  const end=f.h===0?.65+.21*smooth((f.ey-.12)/.14):.86
  const travel=smooth((t-delay)/(end-delay))
  const height=mix(f.ey,.112,k)+sin(PI*t)**2*f.h+f.kick*4*t*(1-t)**2
  const locked=f.h===0&&f.ey<.141
  if(t<=delay){
   // Keep early sub-frame toe-off samples planted until the sole rises.
   const contact=1-smooth((height-.116)/.005)*smooth((f.kick-.012)/.012)
   anchor(f,dx*contact,dz*contact,da*contact)
   f.ex=f.x;f.ez=f.z;f.er=f.yaw
  }else if(locked){
   // A descending foot close to the ground already has a foothold.
   // Take up the residual world speed over the first 44% of the step.
   const w=1-.78*smooth((f.ey-.116)/.012)*(1-smooth(t/.44))
   anchor(f,dx*w,dz*w,da)
  }else if(t>=end)anchor(f,dx,dz,da)
  else{
   f.x=mix(f.ex,f.tx,travel);f.z=mix(f.ez,f.tz,travel)
   f.yaw=f.er+travel*wrap(.164*f.side-f.er)
  }
  f.y=height
  f.pitch=f.ep*(1-k);f.plant=0
  if(t>=1){f.mode='anchor';f.plant=1}
 }
 // Finish the current step; then bring the other foot in. The same small
 // corrective steps let an idle character pivot without rotating on both heels.
 function settle(f,other,dx,dz,da,dt){
  if(f.mode==='catch')return recover(f,dx,dz,da,dt)
  const side=f.side,angle=.164*side,planted=f.mode==='anchor'
  if(planted)anchor(f,dx,dz,da)
  const miss=hypot(f.x-side*.193,f.z-side*.153),spin=abs(da/dt)
  if(planted){
   // A straight stop must not lift both supports to seek the rest pose.
   if(spin<.6&&other.mode!=='anchor'&&active)return
   const busy=other.mode==='settle'&&other.timer<other.duration*.78
   if((miss<(spin>.6?.104:.052)&&abs(wrap(f.yaw-angle))<.49)||(busy&&miss<.226&&abs(wrap(f.yaw-angle))<.84))return
  }
  if(f.mode!=='settle'){
   f.mode='settle';f.timer=0;f.kick=0
   f.duration=.139+.064*saturate(miss/.4)-.058*saturate(spin/7)
   f.h=max(0,.088-f.y+.112)*max(.42,saturate(miss/.24))
   f.ex=f.x;f.ez=f.z;f.ey=f.y;f.er=f.yaw;f.ep=f.pitch
   f.tx=.193*side;f.tz=.153*side
  }
  if(planted)recover(f,0,0,0,dt) // already compensated root motion
  else recover(f,dx,dz,da,dt)
 }
 // Track velocity over two time scales, in world axes. Their difference
 // approximates acceleration averaged over the preceding support phase.
 // Project after filtering, so an in-place pivot cannot invent a turn force.
 function balance(dx,dz,da,dt,s){
  const onGround=s.state==='run'||s.state==='idle'
  const vx=dx/dt,vz=dz/dt
  if(onGround){
   fastX=damp(fastX,vx,25,dt);fastZ=damp(fastZ,vz,25,dt)
   slowX=damp(slowX,vx,6.4,dt);slowZ=damp(slowZ,vz,6.4,dt)
  }else{
   // Do not treat the previous action's lunge as a sprint stop.
   fastX=slowX=vx;fastZ=slowZ=vz
  }
  const x=fastX-slowX,z=fastZ-slowZ
  const forward=x*sin(heading)+z*cos(heading),side=x*cos(heading)-z*sin(heading)
  // A sharp pivot is a braking step, not a sustained banking turn.
  const arc=1-.72*smooth((abs(da/dt)-3)/7)
  out.thrust=damp(out.thrust,tanh(.53*forward)*arc,19,dt)
  // The stance already widens into a sidestep. Leave room to absorb a
  // direction change over that leg instead of banking like a sprint.
  const sideSupport=1-.62*smooth((abs(out.strafe)-.16)/.65)
  out.corner=damp(out.corner,tanh(.87*side)*arc*sideSupport,12,dt)
  out.turn=damp(out.turn,onGround?tanh(da/dt*.27):0,13,dt)
 }
 function step(dx,dz,da,dt,s){
  heading+=da
  const side=cos(heading)*dx-sin(heading)*dz,front=sin(heading)*dx+cos(heading)*dz
  const length=hypot(side,front),v=length/dt
  const own=free.has(s.state??'idle'),travel=own&&v>(moving?.072:.145)
  const start=travel&&!moving&&out.run<.064
  const weight=travel?saturate(v/4.84):0
  speed=damp(speed,travel?v:0,20,dt)
  out.run=damp(out.run,weight,travel?16:12,dt)
  out.sprint=damp(out.sprint,travel&&s.sprinting?1:0,12,dt)
  out.strafe=damp(out.strafe,travel?side/length:0,15,dt)
  out.longitudinal=damp(out.longitudinal,travel?front/length:1,15,dt)
  if(!own){
   // During a roll/strike the action owns both feet, not the step oscillator.
   for(let i=0;i<2;i++){
    const f=feet[i]
    for(const k of channels)f[k]=damp(f[k],rest[i][k],19,dt)
    f.mode='anchor';f.plant=0
   }
  }else if(travel){
   const lat=side/length,fwd=front/length
   const {stepLength:L,duty}=sampleStride(v,lat,fwd,strideSample)
   if(start){
    // Start off the foot already forward, or lead with the outside foot.
    const support=abs(lat)>.64?-Math.sign(lat):Math.sign(fwd)
    cycle=(support>0?.5:0)-min(.12,duty*.44)
   }
   cycle+=length/(2*L);cycle-=floor(cycle)
   if(braking)for(const f of feet)catchStep(f,side,front,da,dt)
   else for(const f of feet)walk(f,side,front,da,L,duty,lat,fwd,saturate(speed/6.5),dt)
  }else{
   if(!active)for(const f of feet){f.mode='return';f.plant=0}
   for(let i=0;i<2;i++)settle(feet[i],feet[1-i],side,front,da,dt)
  }
  moving=travel;active=own
  const phase=cycle*tau
  turnLoad=damp(turnLoad,!moving&&own?feet[1].plant-feet[0].plant:0,15,dt)
  out.phase=phase;out.gait=sin(phase)*out.run
  balance(dx,dz,da,dt,s)
  // Swinging thigh advances the hip on that side. During stance the
  // unsupported hip drops slightly. Blend these rotations out of actions.
  const weightShift=s.state==='run'||s.state==='idle'?out.run:0
  out.hipYaw=damp(out.hipYaw,-.084*sin(phase+.32)*weightShift*out.longitudinal,24,dt)
  out.hipRoll=damp(out.hipRoll,-.026*cos(phase+.32)*weightShift,24,dt)
  // Walk high over the supporting leg and lower through double support.
  // Running reverses this vertical rhythm: compress on load, rise in flight.
  const low=1-runningWeight(speed),wave=sin(phase)**2
  const walkingBob=1.28*(1-wave)-(.92+.73*abs(out.strafe))*wave
  out.bounce=out.run*mix(wave,walkingBob,low)
  out.sway=scale*(-(.034+.028*low)*cos(phase)*out.run+.026*turnLoad)
 }
 function update(s){
  const dt=max(0,s.dt??1/60),a=s.a??heading??0
  const x=s.x===undefined?(px??0)+(s.vx||0)*dt/scale:s.x/scale
  const z=s.z===undefined?(pz??0)+(s.vz||0)*dt/scale:s.z/scale
  if(dt===0&&px!==undefined)return out
  if(px===undefined||dt>.18||hypot(x-px,z-pz)>max(.9,dt*14)){
   reset();px=x;pz=z;heading=a;return out
  }
  const n=max(1,Math.ceil(dt*120-1e-7)),dx=(x-px)/n,dz=(z-pz)/n,da=wrap(a-heading)/n
  // Compare sampled speeds once per frame. Substeps see the same velocity
  // and must agree on whether the oscillator or the catch step owns the feet.
  // The decay threshold excludes easing down from sprint to normal running.
  const v=Number.isFinite(s.vx)&&Number.isFinite(s.vz)?hypot(s.vx,s.vz)/scale:hypot(dx,dz)*n/dt
  braking=(s.state==='run'||s.state==='idle')&&!s.walking&&!s.sprinting&&moving&&
    v<previousV*Math.exp((out.sprint>.1?-5:-2.5)*dt)&&abs(da)*n<dt*1.2&&cos(heading)*dz+sin(heading)*dx>.88*hypot(dx,dz)
  previousV=v
  for(let i=0;i<n;i++)step(dx,dz,da,dt/n,s)
  px=x;pz=z;heading=a
  return publish()
 }
 reset()
 return {reset,update}
}
