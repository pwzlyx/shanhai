import {makeBeast} from '../../v10/Shanhai-X-src/beast.js'
import {sculptZheng} from './sculpt.mjs'
import assert from 'node:assert/strict'
const pair=[makeBeast(),sculptZheng(makeBeast())]
for(const actor of pair){
 const low=[1,1,1,1],high=[-1,-1,-1,-1],touch=[0,0,0,0]
 for(let i=0;i<240;i++){
  const dt=1/120,time=i*dt
  actor.update({state:'chase',speed:.815,time,dt,z:4.64*time,x:0,a:0})
  actor.root.updateMatrixWorld()
  for(let n=0;n<4;n++){
   const foot=actor.feet[n]
   let y=Infinity
   foot.paw.traverseVisible(m=>{
    if(!m.isMesh)return
    const p=m.geometry.attributes.position.array,a=m.matrixWorld.elements
    for(let j=0;j<p.length;j+=3)y=Math.min(y,p[j]*a[1]+p[j+1]*a[5]+p[j+2]*a[9]+a[13])
   })
   low[n]=Math.min(low[n],y)
   if(foot.planted){high[n]=Math.max(high[n],Math.abs(y));touch[n]++}
  }
 }
 console.log({minY:low,plantedError:high,groundedFrames:touch})
 if(actor===pair[1])for(let j=0;j<4;j++)assert(low[j]>-.001&&high[j]<.001&&touch[j]>50)
}
