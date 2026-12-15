// node test-ankle.mjs [../v3/hero.js] [60]
// Measures rendered ankle bones after the root, pose mixer and two-bone IK.
// The optional extra module is the original V3 model, not a dependency.
import assert from 'node:assert/strict'
import {Vector3,Quaternion} from 'three'
import {makeHero} from './hero.js'
const {min,max,sin,cos,hypot,abs,exp,round}=Math
const hz=+(process.argv[3]||60),dt=1/hz
const paths=[
 ['walk',0,2.65,0],['jog',0,4.81,0],['sprint',0,7.05,0],
 ['back',0,-2.65,0],['strafe',2.65,0,0],['arc',0,4.81,1.8],
 ['pivot',0,0,2.94],['brake',0,7.05,0]
]
const pos=new Vector3(),up=new Vector3(),turn=new Quaternion()
function measure(h,[name,side,forward,yaw]){
 const p={state:'idle',x:0,y:0,z:0,vx:0,vz:0,a:.37,speed:0,dt,time:0,t:0,sheathed:forward>3}
 const ankles=h.rig?h.rig.limbs.map(l=>l.ankle):[5,11].map(i=>h.root.children[0].children[i])
 const prev=[null,null],m=[]
 let minY=1,maxY=0,contacts=0,total=0,samples=0
 const brake=name==='brake',count=round((brake?2:3.5)*hz)
 h.reset?.()
 for(let i=0;i<count;i++){
  const t=i*dt
  const scale=brake&&t>=1?exp(-20*(t-1)):1-exp(-16*t)
  p.a+=dt*yaw
  p.vx=scale*(side*cos(p.a)+forward*sin(p.a))
  p.vz=scale*(forward*cos(p.a)-side*sin(p.a))
  p.x+=dt*p.vx;p.z+=dt*p.vz;p.time=t
  p.speed=min(1,hypot(p.vx,p.vz)/5.25)
  p.state=p.speed>.053?'run':'idle';p.sprinting=forward>6&&(!brake||t<1)
  h.root.position.set(p.x,0,p.z);h.root.rotation.y=p.a
  h.update(p);h.root.updateMatrixWorld(true)
  // Ignore transient startup poses. Braking is measured from key release.
  if(t<(brake?1:.5))continue
  for(let j=0;j<2;j++){
   const prevFoot=prev[j],bone=ankles[j]
   bone.getWorldPosition(pos);bone.getWorldQuaternion(turn)
   up.set(0,1,0).applyQuaternion(turn)
   const {x,y,z}=pos
   assert(Number.isFinite(x+y+z+up.y),'invalid ankle')
   // Both models use the same boot. The reference ankle-to-sole height is
   // 112 mm. Allow 4 mm contact tolerance and ~2 degrees of boot inclination.
   const flat=abs(y-.112)<=.004&&up.y>=.99939
   minY=min(minY,y);maxY=max(maxY,y);samples++
   if(flat){
    contacts++
    if(prevFoot?.flat){
     const travel=hypot(x-prevFoot.x,z-prevFoot.z)*1000
     m.push(travel);total+=travel
    }
   }
   prev[j]={x,y,z,flat}
  }
 }
 assert(m.length>0,name+' has no observable planted samples')
 m.sort((a,b)=>a-b)
 return {name,pairs:m.length,grounded:round(contacts/samples*100)+'%',meanMM:+(total/m.length).toFixed(3),
  p95MM:+m[Math.floor(.95*m.length)].toFixed(3),peakMM:+m.at(-1).toFixed(3),
  minYmm:round(minY*1000),maxYmm:round(maxY*1000)}
}
function run(make){
 const h=make()
 return paths.map(p=>measure(h,p))
}
if(process.argv[2]){
 console.log('Comparison',process.argv[2],hz,'Hz')
 console.table(run((await import(process.argv[2])).makeHero))
}
console.log('Current',hz,'Hz')
const table=run(makeHero)
console.table(table)
