import {makeBiped} from '../biped.js'
import {animateBiped} from '../humanoid.js'
import {greatsword} from '../greatsword.js'

// Fukuchi RK, Fukuchi CA, Duarte M (2017), PeerJ 5:e3298, Table 4.
// Source https://doi.org/10.7717/peerj.3298 . Transcribed group means and SD,
// not raw motion data. A stride is the interval between SAME-side foot strikes.
export const cohort = [
  {speed:2.5, stride:1.86, strideSD:.11, cadence:80.82, cadenceSD:4.63},
  {speed:3.5, stride:2.46, strideSD:.15, cadence:85.68, cadenceSD:5.27},
  {speed:4.5, stride:2.96, strideSD:.20, cadence:91.74, cadenceSD:6.69}
]

export function compareCadence(){
  const hz=120
  return cohort.map(ref=>{
    const rig=makeBiped(), actor=animateBiped(rig,greatsword)
    const step=rig.limbs.map(()=>({up:false,last:null,n:0,elapsed:0}))
    for(let k=0;k<=11*hz;k++){
      const t=k/hz,z=ref.speed*t
      rig.root.position.set(0,0,z)
      actor.update({time:t,dt:1/hz,x:0,y:0,z,a:0,t:0,state:'run',sheathed:true,speed:ref.speed,sprinting:false})
      rig.root.updateMatrixWorld(true)
      rig.limbs.forEach((l,i)=>{
        const y=l.ankle.matrixWorld.elements[13], f=step[i]
        if(!Number.isFinite(y))throw Error('跑步标尺采样出现无效坐标')
        if(y>=.16) f.up=true
        if(f.up && y<=.116){
          f.up=false
          if(k<hz)return
          if(f.last!==null){f.elapsed+=k-f.last;f.n++}
          f.last=k
        }
      })
    }
    if(!step.every(f=>f.n>=5&&f.elapsed>0))throw Error('跑步标尺缺少完整周期 '+ref.speed)
    const n=step[0].n+step[1].n, period=(step[0].elapsed+step[1].elapsed)/hz/n
    const stride=ref.speed*period, cadence=60/period
    return {ref,n,stride,cadence,deltaPct:100*(cadence/ref.cadence-1)}
  })
}
