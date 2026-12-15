// Free arm motion in the pelvis frame (+Z forward). Use one gait phase for
// both arms; filter the movement angles before constructing the two rigid segments.
import {mix,smooth,damp} from './motion-core.js'
const {sin,cos,sqrt,abs}=Math

export function createArmSwing(profile){
 let walk,run,sprint,drive,upperWave,lowerWave
 function reset(){
  walk=run=sprint=upperWave=lowerWave=0
  drive=1
 }
 function update(g,dt=1/60){
  walk=damp(walk,smooth(g.run/.39),22,dt)
  // Enter and leave the flexed running pose a little behind the hips.
  run=damp(run,smooth((g.run-.34)/.56),10.5,dt)
  sprint=damp(sprint,g.sprint*run,20,dt)
  drive=damp(drive,g.longitudinal*(1-.15*abs(g.strafe)),12,dt)
  // Lead the input to offset the filter lag at running cadence. Keep the
  // forearm .14 rad behind the upper arm through each reversal.
  upperWave=damp(upperWave,sin(g.phase+.46)*drive,21,dt)
  lowerWave=damp(lowerWave,sin(g.phase+.32)*drive,21,dt)
 }
 function pose(wrist,side,shoulder,pole){
  const u=-side*upperWave,v=-side*lowerWave
  // Angles from vertical down, measured towards the front. As the arm
  // drives forward the elbow flexes, carrying the hand up and inwards.
  const upper=mix(mix(-.276,-.235+.22*u,walk),-.515-.03*sprint+(.5+.09*sprint)*u,run)
  const lower=mix(mix(.49,.334+.30*v,walk),1.013+.102*sprint+(.742+.054*sprint)*v,run)
  const ux=side*(.21+.055*run-.04*u*walk)
  const lx=-side*(.07+.36*run*smooth((v+.25)/1.25))
  const a=sqrt(1-ux*ux),b=sqrt(1-lx*lx)
  // Supply both endpoint and bend plane to the existing two-bone solver.
  // The same solver can then blend towards a grip without switching rigs.
  pole.set(ux,-cos(upper)*a,sin(upper)*a)
  wrist.copy(shoulder).addScaledVector(pole,profile.upperArm)
  wrist.x+=lx*profile.forearm
  wrist.y-=cos(lower)*b*profile.forearm
  wrist.z+=sin(lower)*b*profile.forearm
 }
 reset()
 return {reset,update,pose,get drive(){return drive}}
}
