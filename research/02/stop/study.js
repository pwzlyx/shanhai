// Volume III guide only. No scene query, gameplay state, character or attack.
const duty=.78, period=1.2, stride=1.8, pace=stride/period
const offsets={LH:0,LF:.25,RH:.5,RF:.75},feet=Object.keys(offsets)
const clamp01=x=>Math.max(0,Math.min(1,x))
const fract=x=>x-Math.floor(x)
function rootAt(t,T){
 if(t<0)return pace*t
 const u=clamp01(t/T)
 return pace*T*(u-u*u*u+.5*u*u*u*u)
}
function schedule(p0=.60,T=.72){
 // T >= 0.60 s. Even the shortest braking trajectory spans more than one swing.
 const travel=pace*T*.5,end=p0+travel/stride
 const plan={p0,T,end,travel}
 for(const foot of feet){
   const off=offsets[foot],q=fract(end-off)
   if(q<=duty+1e-10||q>1-1e-10)continue
   const liftPhase=end-q+duty,dist=(liftPhase-p0)*stride
   if(dist<0)throw new Error('swing already airborne at cue')
   let lo=0,hi=T
   for(let i=0;i<40;i++){
     const mid=(lo+hi)/2
     if(rootAt(mid,T)<dist)lo=mid;else hi=mid
   }
   plan.last={foot,lift:hi,touch:hi+period*(1-duty),from:dist-stride*duty*.5,to:travel+.08}
 }
 return plan
}
function stopPose(plan,t,variant){
 const {p0,T,last}=plan,root=rootAt(t,T)
 const phase=fract(p0+(variant==='clock'?Math.min(T,t)/period:root/stride))
 let target=null
 if(variant==='land'&&last&&t>=last.lift){
   const u=clamp01((t-last.lift)/(last.touch-last.lift)), f=last.foot
   const front=f[1]==='F',side=f[0]==='R'?1:-1
   const arc=Math.sin(Math.PI*u)**2,weight=u*u*(3-2*u)
   // Preserve the old print at release and shorten only the final swing.
   const pos=[side*((front?.54:.49)+.052*arc), (front?.25:.21)*.65*arc,
       (front?1.225:-1.225)+last.from+weight*(last.to-last.from)-root]
   target={[f]:pos}
 }
 const p=zhengPose('walk',phase,undefined,target)
 p.root=root
 return p
}
function support(p,f){
 return p[f][3][1]<=1e-7
}
function inspect(plan,variant,hz=120){
 const fixed=new Map(),delta={slip:0,air:0,peakBoneError:0,first:null}
 for(let i=0;i<=Math.ceil((plan.T+.30)*hz);i++){
  const t=i/hz,p=stopPose(plan,t,variant)
  for(const f of feet){
    const leg=p[f],realZ=p.root+leg[3][2]
    const length=f[1]==='F'?[.95,.93,.425]:[1.02,1.015,.66]
    for(let k=0;k<3;k++){
      const d=Math.hypot(...leg[k].map((v,j)=>v-leg[k+1][j]))
      delta.peakBoneError=Math.max(delta.peakBoneError,Math.abs(length[k]-d))
    }
    if(!support(p,f)){fixed.delete(f);continue}
    if(!fixed.has(f))fixed.set(f,realZ)
    delta.slip=Math.max(delta.slip,Math.abs(realZ-fixed.get(f)))
  }
 }
 const frozen=stopPose(plan,plan.T+.30,variant)
 delta.air=Math.max(...feet.map(f=>frozen[f][3][1]))
 return delta
}
