// Local +Z forward, +Y up. Times in seconds, lengths in metres.
// The simulation owns root translation. Body layers only sample the phases.
export const jumpProfile=Object.freeze({
 takeoff:.1,flight:.6,land:.7,recovery:.15,seconds:.85,height:.6
})
export const movementProfile=Object.freeze({
 walk:1.65,run:4.81,drawn:2.65,sprint:7.05,
 acceleration:16,braking:20,speedReference:5.25,
 airAcceleration:3.2,airDrag:.11,airTurn:2.6,jump:jumpProfile
})

// Merge only the fields a character changes. Durations determine the two
// derived timestamps, so a partial override cannot desynchronise the clip.
export function defineMovement(overrides={}){
 if(overrides===movementProfile)return movementProfile
 const profile={...movementProfile}
 for(const [key,value] of Object.entries(overrides)){
  if(key==='jump')continue
  if(!Object.hasOwn(profile,key)||!Number.isFinite(value)||value<=0)
   throw new RangeError('Invalid movement.'+key)
  profile[key]=value
 }
 if(overrides.jump!==undefined){
  const jump={...jumpProfile}
  for(const [key,value] of Object.entries(overrides.jump)){
   if(key==='land'||key==='seconds')continue
   if(!Object.hasOwn(jump,key)||!Number.isFinite(value)||value<=0)
    throw new RangeError('Invalid jump.'+key)
   jump[key]=value
  }
  jump.land=jump.takeoff+jump.flight
  jump.seconds=jump.land+jump.recovery
  profile.jump=Object.freeze(jump)
 }
 return Object.freeze(profile)
}
// Saturate endpoints with enough tolerance for accumulated 120 Hz steps.
const unit=x=>x<=1e-10?0:x>=1-1e-10?1:x
export function jumpPhase(t,profile=jumpProfile){
 const elapsed=t*profile.seconds
 const anticipation=unit(elapsed/profile.takeoff)
 const flight=unit((elapsed-profile.takeoff)/profile.flight)
 const landing=unit((elapsed-profile.land)/profile.recovery)
 return {anticipation,flight,landing,height:4*profile.height*flight*(1-flight)}
}

export function groundRate(profile,sheathed,walk,sprint){
 return walk?profile.walk:!sheathed?profile.drawn:sprint?profile.sprint:profile.run
}

function integrate(p,dt,profile){
 p.x+=p.vx*dt;p.z+=p.vz*dt
 p.speed=Math.min(1,Math.hypot(p.vx,p.vz)/profile.speedReference)
}

export function driveGround(p,dt,dir,strength,rate,profile=movementProfile){
 const desired=rate*strength,x=Math.sin(dir)*desired,z=Math.cos(dir)*desired
 const acc=1-Math.exp(-dt*(desired?profile.acceleration:profile.braking))
 p.vx+=(x-p.vx)*acc;p.vz+=(z-p.vz)*acc
 integrate(p,dt,profile)
}

// Cap the velocity correction, including reversals, independently of the
// intended ground speed. With no input, carry the takeoff momentum.
export function driveAir(p,dt,dir,strength,rate,profile=movementProfile){
 if(strength){
  const dx=Math.sin(dir)*rate*strength-p.vx,dz=Math.cos(dir)*rate*strength-p.vz
  const length=Math.hypot(dx,dz),f=length?Math.min(1,profile.airAcceleration*dt/length):0
  p.vx+=dx*f;p.vz+=dz*f
 }else{
  const f=Math.exp(-profile.airDrag*dt)
  p.vx*=f;p.vz*=f
 }
 integrate(p,dt,profile)
}
