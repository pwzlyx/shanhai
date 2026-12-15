// Shared actor-space motion. This layer consumes only a body profile, a
// simulation sample and the gait oscillator. It neither imports equipment
// nor adds world height: the world root already follows the jump trajectory.
import {createArmSwing} from './arm-swing.js'
import {createGait} from './gait.js'
import {jumpPhase} from './movement.js'
import {mix,saturate,smooth} from './motion-core.js'

const {sin,cos,PI,max,exp,abs,tanh}=Math
const ground=new Set(['idle','run','sheathe','guard','charge','heal'])
const bell=(x,c,w)=>exp(-(((x-c)/w)**2))
const pulse=(u,peak)=>smooth(u/peak)*(1-smooth((u-peak)/(1-peak)))

// There is one instance per actor. No gait phase or dominant leg is shared.
export function createBodyActions(profile){
 const gait=createGait(),arms=createArmSwing(profile),scale=profile.scale
 const frame={begin,reset,apply,foot,freeHand}
 const pushOff=[{},{}]
 let g,state,t,breath,jumping,drive,loading,air,flight,landing,balance,plant,extension
 let previousLean,previousBank,dt
 function reset(){
  gait.reset();arms.reset()
  previousLean=previousBank=undefined
  drive=1
  jumping=false
 }
 function begin(sample){
  dt=sample.dt??1/60
  state=sample.state;t=saturate(sample.t||0);breath=sin(sample.time*2.49)
  const jump=state==='jump',roll=state==='roll'
  const s=scale===1?sample:{...sample,x:sample.x/scale,z:sample.z/scale,
   vx:(sample.vx||0)/scale,vz:(sample.vz||0)/scale}
  // Let the standing foot finish pushing off. In flight the step controller
  // releases its anchors. Reactivate it just before contact so a moving
  // landing can immediately roll into the next step.
  if(jump){
   const phase=jumpPhase(t,sample.jumpProfile)
   flight=phase.flight
   loading=pulse(phase.anticipation,.54)
   plant=smooth((phase.anticipation-.22)/.78)
   air=smooth(flight/.29)*(1-smooth((flight-.63)/.37))
   // Carry the limbs through the apex instead of freezing in a tuck.
   // The front knee unfolds while the trailing heel continues to rise.
   extension=2*smooth((flight-.13)/.70)-1
   landing=pulse(phase.landing,.37)
   balance=smooth((phase.anticipation+flight*5-.16)/2.18)*(1-smooth((flight-.59)/.41))
   g=gait.update(flight>0&&flight<.955?s:{...s,state:'run'})
   if(!jumping){
    pushOff[0].valid=pushOff[1].valid=false
    // Leave the currently weighted leg behind; raise the other knee.
    const [left,right]=g.feet
    drive=left.y>right.y+.012?-1:right.y>left.y+.012?1:right.z>=left.z?1:-1
   }
  }else g=gait.update(s)
  arms.update(g,sample.dt)
  jumping=jump
  frame.gait=g
  frame.grounded=ground.has(state)
  frame.groundTrack=frame.grounded||jump
  frame.rollAngle=roll?2*PI*(.26*t+.74*smooth((t-.03)/.922)):0
  frame.bob=roll?.121*bell(t,.46,.192)-.101*bell(t,.172,.077)-.113*bell(t,.805,.076):0
  frame.breath=breath
  frame.reachOut=jump?balance:0
  return frame
 }
 // A free torso sheds the grip's static lean and yaw. Carry the same
 // direction change through the rib cage and both shoulders.
 // Channels 14..18 are the common action weights consumed by the rig.
 function apply(out){
  const free=(jumping||state==='run'||state==='idle'||state==='sheathe')?1-saturate(out[12]):0
  out[6]=mix(out[6],.044,free)+(.205*g.run+.157*g.sprint)*mix(g.longitudinal,arms.drive,free)
  out[7]=mix(out[7],-.018,free)+.202*g.gait*mix(1,.55*arms.drive,free)
  out[8]+=.092*g.run-.046*g.bounce-.005*breath
  out[10]+=g.sway;out[11]+=.014*breath-.146*g.run*g.strafe
  // The pelvis transfers weight ahead of a push and back under braking.
  // Keep the cost of an abrupt change in the posture, never in root travel.
  const load=.38+.62*free
  out[6]+=load*(.145*g.thrust-.012*g.bounce)
  out[7]+=load*.068*g.turn
  out[8]+=load*(.032*abs(g.thrust)+.017*abs(g.corner))
  out[9]+=.042*load*g.thrust
  out[10]+=.046*load*g.corner
  // A carried item's static bank should not habitually bias one turn.
  out[11]=mix(out[11],-.146*g.run*g.strafe,free*g.run)-load*.223*g.corner-.92*g.hipRoll
  // A tight reversal can ask for a full opposite lean in a few frames.
  // Filter the locomotion layer through takeoff and landing. The
  // jump accent below and the weapon's action clock remain independent.
  if(state==='run'||state==='idle'||jumping){
   if(previousLean!==undefined&&dt>0){
    const step=-Math.expm1(-37*dt),limit=2.25*dt
    const x=(out[6]-previousLean)*step,z=(out[11]-previousBank)*step
    const angle=Math.hypot(x,z),k=angle>0?tanh(angle/limit)*limit/angle:1
    out[6]=previousLean+k*x;out[11]=previousBank+k*z
   }
   previousLean=out[6];previousBank=out[11]
  }else previousLean=previousBank=undefined
  out[14]=state==='roll'?sin(t*PI):0
  out[15]=state==='dead'?smooth(t*1.4):0
  out[16]=state==='heal'?sin(t*PI):0
  out[17]=state==='heal'?smooth(t/.236)*(1-smooth((t-.749)/.225)):0
  out[18]=state==='charge'?smooth(t*3.12):0
  if(!jumping)return
  // Compress the pelvis while feet are still anchored, extend at takeoff,
  // then absorb the landing. The chest rotates opposite the leading hip.
  out[6]+=.18*loading+.085*air+.195*landing
  out[7]+=(.23-.062*extension)*drive*air
  out[8]+=.118*loading+(.034-.014*extension)*air+.162*landing
  out[9]-=.046*loading+.023*air+.061*landing
  out[10]+=.029*drive*(air-loading)
  out[11]+=.074*drive*air
 }
 function foot(f,side,tuck,dead){
  f.y+=profile.sole-.112
  if(jumping&&flight<.5){
   // Keep the final support leg extended through liftoff. Retain the last
   // local targets through the first half of the flight, independent of
   // the ground oscillator relaxing its world-space contact anchors.
   const pose=pushOff[side===1?1:0]
   if(flight===0||!pose.valid){
    if(side!==drive){
     f.y=mix(f.y,profile.sole,plant)
     f.pitch*=1-plant
     f.z=mix(f.z,-(.153+.072*g.run)*g.longitudinal,plant*g.run)
    }
    pose.x=f.x;pose.y=f.y;pose.z=f.z;pose.pitch=f.pitch;pose.yaw=f.yaw;pose.valid=true
   }else{
    f.x=pose.x;f.y=pose.y;f.z=pose.z;f.pitch=pose.pitch;f.yaw=pose.yaw
   }
  }
  if(jumping&&air>0){
   const lead=side===drive
   // Bring the driving knee up first; trail the other toe, then extend
   // both legs towards their new contact points before landing.
   const lift=lead?.338-.048*extension:.222+.044*extension
   f.x=mix(f.x,side*(lead?.16:.183),air)
   f.z=mix(f.z,lead?.234+.092*extension:-.334-.061*extension,air)
   f.y=mix(f.y,profile.sole+lift,air)
   f.pitch=mix(f.pitch,lead?.19-.122*extension:.59+.09*extension,air)
   f.yaw=mix(f.yaw,side*.092,air)
   f.plant=0
   f.y=max(f.y,profile.sole*cos(f.pitch)+(f.pitch>=0?.205:-.093)*sin(f.pitch))
  }
  if(state==='roll'){
   f.x=side*(.184-.041*tuck);f.z=side*.15+.176*tuck
   f.y+=.032*tuck;f.plant=0;f.pitch+=.356*tuck
  }
  if(dead){f.x+=side*.099*dead;f.z-=.261*dead}
 }
 // The socket layer later blends each free target into its grip using the
 // actual per-hand occupancy. A two-handed hold therefore stays intact.
 function freeHand(out,side,shoulder,pole){
  arms.pose(out,side,shoulder,pole)
  if(!jumping)return
  let x=out.x*side,y=out.y,z=out.z
  const forward=side!==drive
  x+=.038*loading+.099*landing
  // Running arms already carry momentum. Use a smaller preparatory
  // backswing than on a standing jump to avoid a one-beat reversal.
  z-=.135*loading*(1-.85*g.run)
  y+=.054*landing
  x=mix(x,forward?.337:.414,balance)
  y=mix(y,forward?.262+.146*air-.079*extension:.022+.059*extension,balance)
  z=mix(z,forward?.516-.041*extension:-.214+.095*extension,balance)
  out.set(side*x,y,z)
 }
 reset()
 return frame
}
