import * as T from 'three'
import {V,C,add,grid,fibers,matte,metal,cord,lerp,sat,smooth,rng,sin,cos,abs,PI,TAU,exp,pow} from './shape.mjs'
const gauss=x=>exp(-(x*x))
function hairline(a){
 const k=abs(a)
 return 2.956+.125*gauss((k-.34)/.233)+.049*sin(4*a)-.375*smooth(.47,.90,k)
 -.243*smooth(.82,1.12,k)-.916*gauss((k-1.2)/.146)-.44*smooth(1.20,1.47,k)
 -1.67*smooth(1.65,2.37,k)+.039*sin(19*a)+.018*cos(32*a)
}
function scalp(a,t,extra=0){
 const theta=lerp(Math.asin((hairline(a)-1.96)/2.24),1.57,t)
 const s=sin(t*PI)
 const angle=a+.24*s*sin(a+.17)+.12*s+.013*sin(17*a+6*t)*s
 const r=cos(theta),fluting=(.035*sin(a*28+5*t)+.041*sin(a*13-2*t)+.018*sin(a*56+6*t))
 const lift=.06+extra+s*.165+fluting*(.4+s)-.152*pow(1-t,8)
 return V((1.698+lift)*r*sin(angle),1.96+(2.21+lift)*sin(theta)+.058*s,
  .096+(2.264+lift)*r*cos(angle)-.77*t**4)
}
const up=V(0,1,0),normal=p=>p.clone().sub(V(0,1.89,0)).normalize()
export function groom(root,z){
 const R=rng(281094),loops=fibers(),hairs=fibers(),loose=fibers(),shave=fibers()
 const body=matte(0x1c1514,.76)
 const cap=grid(219,43,(u,v)=>scalp((u-.5)*TAU,v,-.091))
 add(root,'发 · 黑鬓底层',cap,body)
 const ink=()=>C(0x2b211c).multiplyScalar(.36+R()**2*1.15)
 for(let i=0;i<3080;i++){
  const a=(i+R())/3080*TAU-PI,ts=-.002+R()*.101,jitter=.049*(R()-.5)
  const stray=R()>.943,r=.004+R()*.017,fuzz=stray?.04+R()*.12:R()*.043
  const path=Array.from({length:12},(_,k)=>{
   const t=k/11,off=.006*sin(k*1.27+a*6)+jitter*t
   return scalp(a+off,lerp(ts,.988,t),r+sin(t*PI)*fuzz-.055*pow(1-t,19))
  })
  const c=ink(),width=.004+.0055*R()
  hairs.curve(path,t=>width*(.08+.42*smooth(0,.18,t)+.52*sin(PI*t)),t=>c.clone().multiplyScalar(.8+.25*sin(PI*t)),19,normal)
 }
 for(let j=0;j<2080;j++){
  const a=(j+R())/2080*2.02-1.01
  const p=scalp(a,.008,.038),k=R(),x=p.x+(R()-.5)*.13,y=p.y-.013-.204*k*k
  const d=z(x,y)
  if(d<.8||y>3.23)continue
  const base=V(x,y,d-.009)
  const shift=k*(.05+.102*R())+.02*sin(12*a)
  const d1=z(x+shift,y+.066)
  hairs.curve([base,V(x+shift,y+.073,d1+.017),scalp(a+.035,.094,.041),scalp(a+.025,.22,.038)],t=>.0046*(.1+sin(PI*t)),ink().lerp(C(0x754838),.12),10,normal)
 }
 const soft=rng(33417)
 for(let k=0;k<843;k++){
  const a=soft()*1.64-.82,p=scalp(a,.006,.055),v=soft()
  const x=p.x+.091*(soft()-.5),y=p.y-.111-.19*v**2,z0=z(x,y),angle=.225*sin(6*a)+.07*soft()
  if(z0<.94)continue
  const path=[V(x,y,z0-.002),V(x+angle*.29,y+.072,z(x+angle*.29,y+.072)+.016),
   V(x+angle*.41,y+.165,z(x+angle*.41,y+.165)+.027),scalp(a,.08,.06),scalp(a+.02,.17,.068)]
  hairs.curve(path,t=>(.0025+.0013*v)*sin(PI*t),C(0x452e22).multiplyScalar(.32+.28*soft()),11,normal)
 }
 hairs.mesh(root,'发 · 顺向梳理',.62)
 // A folded topknot held in two crossed turns of red linen.
 function loop(a,t){
  const angle=a+1.1*t
  return V(.02+.49*sin(TAU*t)+sin(angle)*(.17+.14*sin(t*PI)),
   4.20+.765*sin(t*PI)+.123*sin(t*TAU)+.16*cos(angle),
   -.784-.412*t+.28*sin(t*TAU+.32)+.29*cos(angle))
 }
 for(let i=0;i<619;i++){
  const a=i/619*TAU
  const path=Array.from({length:16},(_,j)=>loop(a+.04*R(),j/15))
  loops.curve(path,.012+.012*R(),ink(),22,normal,false)
 }
 for(let i=0;i<140;i++){
  const a=TAU*(R()-.5),w=R()*.05
  const p=Array.from({length:12},(_,k)=>scalp(a,k*.076,.03+w+(k/11)*R()*.19))
  loops.curve(p,.003,C(0x44332a),23,normal)
 }
 loops.mesh(root,'髻 · 束发',.63)
 const heart=add(root,'髻 · 结芯',new T.SphereGeometry(1,36,24),body)
 heart.scale.set(.545,.394,.441);heart.position.set(.018,4.45,-.977)
 const ribbon=matte(0x71342a,.86)
 for(let j=0;j<4;j++){
  const band=grid(64,6,(u,v)=>{
   const a=u*TAU
   return V((.565+.04*j)*sin(a),4.205+j*.064+.059*cos(2*a+j)+.078*v,.49*cos(a)-.751-.061*j)
  })
  add(root,'束髻 · 绛布',band,ribbon)
 }
 const brass=metal(0xc59859,.76)
 cord(root,'发簪 · 锤铜',[V(-1.235,4.22,-.883),V(.19,4.39,-.878),V(1.044,4.48,-.85)],.046,brass)
 const finial=add(root,'簪首',new T.TorusGeometry(.109,.029,12,36),brass);finial.position.set(1.134,4.49,-.85)
 for(const side of [-1,1]){
  // Loose locks tucked around and behind the ears.
  const paths=[
   [[1.19,2.51,1.55],[1.58,2.18,1.19],[1.63,1.53,.85],[1.58,.96,.86],[1.54,.42,.98]],
   [[1.61,2.04,.72],[1.66,1.64,.53],[1.67,1.27,.49],[1.57,.85,.47],[1.56,.51,.49]],
   [[1.68,1.54,-.74],[1.62,1.02,-.589],[1.52,.42,-.24],[1.48,-.44,-.27],[1.22,-1.90,.23]],
   [[1.54,1.62,-.62],[1.63,1.18,-.55],[1.74,.31,-.74],[1.54,-.77,-.82],[1.21,-1.91,-.58]]
  ]
  if(side===-1)paths.push([[.84,2.97,2.09],[1.19,2.75,1.91],[1.21,2.14,1.88],[1.36,1.51,1.76],[1.46,1.15,1.79]])
  for(const [index,p]of paths.entries()){
   for(let j=0;j<(index===4?36:85);j++){
    const stray=R()>.91,dx=R()*.132-.067,dz=R()*.19-.098,span=R()*.48-.24
    const path=p.map(([x,y,z],k)=>V(side*(x+dx+k*span*.064+.041*sin(k+dx*10)),y+k*span+(stray?.11*R():0),z+dz+.042*cos(k*1.4+dz*10)))
    loose.curve(path,stray?.003:.0085,ink(),11,V(side*.6,0,1))
   }
  }
 }
 // Asymmetrical loose wisps float clear of the temple.
 for(let j=0;j<50;j++){
  const dx=.09*(R()-.5),dy=.26*(R()-.5)
  const path=[V(.55+dx,3.17,1.523),V(.66+dx,2.96,2.07),V(.995+dx,2.76,1.987),
   V(1.242+dx,2.421+dy,1.88),V(1.247+2*dx,2.143+dy*2,1.7),V(1.312+2*dx,1.928+2*dy,1.55)]
  loose.curve(path,.0024+.0027*R(),ink(),16)
 }
 const wet=rng(29463)
 for(const side of [-1,1]){
  for(let i=0;i<(side===1?56:129);i++){
   const v=wet(),r=wet(),height=side>0?.56:.12,jitter=wet()*.04-.02
   const row=[V((.32+v*.42)*side,3.37+jitter,1.568),V((.56+v*.27)*side,3.02+jitter,1.882+.116*r),
    V((.72+v*.19)*side,2.81+jitter,2.037+.082*r),
    V((1.04+v*.183)*side,2.39+jitter,1.96+r*.069),V((1.16+v*.17)*side,1.79+height*.46,1.75+r*.084),
    V((1.215+.18*v)*side,1.31+height+r*.19,1.686-.071*v),V((1.23+.232*v)*side,.87+height+.31*r,1.59-.13*v)]
   row[6].y+=wet()*.79-.39
   const w=.0025+wet()*.00152
   loose.curve(row,t=>w*sin(PI*t)**.63,C(0x261813).multiplyScalar(.48+v*.71),21)
  }
  // Damp wisps slip around the nape.
  for(let j=0;j<66;j++){
   const d=.2*wet(),q=.23*wet()
   loose.curve([V(side*1.196,1.35,-1.37),V(side*(1.172+q),.529,-1.59-d),
    V(side*(1.095+q),-.21,-1.447-d),V(side*(1.106+q),-.853-d,-1.627)],.0043,
    C(0x34221c).multiplyScalar(.49+wet()),11,V(side*.51,0,-1))
  }
 }
 // Thin broken strands break the seam where the temple meets the ear.
 for(const side of [-1,1])for(let i=0;i<278;i++){
  const a=side*(.364+.33*wet()),v=wet(),k=wet()
  const path=[scalp(a,.44,.01),scalp(a,.224,.058),scalp(a,.13,.073),
   V(side*(.49+.37*v),3.027+.172*k,1.978+.116*v),V(side*(.91+.31*v),2.698+.136*k,2.075-.076*v),
   V(side*(1.172+.282*v),2.247+.27*k,1.983-.162*v),V(side*(1.37+.195*v),1.688+.64*k,1.644-.047*v)]
  loose.curve(path,t=>.0053*sin(PI*t)**.67,C(0x2c211c).multiplyScalar(.41+.81*wet()),19,normal)
 }
 for(const side of [-1,1])for(let i=0;i<274;i++){
  const a=side*(.61+.68*wet()),p=scalp(a,.087,.063),bias=.31*wet(),k=wet()
  const path=[p,scalp(a+.018,.051,.042),scalp(a,.019,.066),
   scalp(a+.019,-.005,.12).add(V(side*.052,-.111*k,.015)),scalp(a+.044,-.02,.135).add(V(-side*.039,-.14-bias,.06))]
  loose.curve(path,t=>.0055*sin(PI*t)**.75,C(0x2e2018).multiplyScalar(.49+wet()),11,normal)
 }
 loose.mesh(root,'鬓边垂发',.64)
 // Short growth at the chin and upper lip follows the deformed scan.
 for(let i=0;i<27500;i++){
  let x=R()*2.36-1.18,y=R()*1.46-.61
  const k=abs(x),chin=gauss((y+.275-.16*k)/.24)*gauss(x/.88),side=gauss((k-1.08)/.26)*gauss((y-.21)/.43),
   lip=gauss((y-.723+.37*k)/.085)*smooth(.55,.31,k)*smooth(.03,.125,k)
  if(R()>Math.max(chin,side,lip)*.76)continue
  const len=(.019+R()*.044)*(1+chin*.45),sx=(R()-.53)*.05+x*lip*.084
  const path=[0,.55,1].map(t=>{
   const X=x+t*sx,Y=y-len*t
   return V(X,Y,z(X,Y)+.021*t)
  })
  if(path.every(p=>p.z>1.14))shave.curve(path,.0022,ink().lerp(C(0x71513d),.52),3)
 }
 shave.mesh(root,'髭 · 短须',.68)
}
