import * as T from 'three'
import {V,C,add,grid,fibers,matte,metal,cord,lerp,sat,smooth,rng,sin,cos,abs,PI,TAU,exp,pow} from './shape.mjs'
const gauss=x=>exp(-(x*x))
function hairline(a){
 const k=abs(a)
 return 2.908+.105*gauss((k-.34)/.233)+.049*sin(4*a)-.375*smooth(.47,.90,k)
 -.243*smooth(.82,1.12,k)-.916*gauss((k-1.2)/.146)-.44*smooth(1.20,1.47,k)
 -1.67*smooth(1.65,2.37,k)+.039*sin(19*a)+.018*cos(32*a)
}
function scalp(a,t,extra=0){
 const theta=lerp(Math.asin((hairline(a)-1.96)/2.24),1.57,t)
 const s=sin(t*PI)
 const angle=a+.24*s*sin(a+.17)+.12*s+.013*sin(17*a+6*t)*s
 const r=cos(theta),fluting=(.035*sin(a*28+5*t)+.041*sin(a*13-2*t)+.018*sin(a*56+6*t))
 const lift=.06+extra+s*.225+fluting*(.4+s)
 return V((1.698+lift)*r*sin(angle),1.96+(2.21+lift)*sin(theta)+.058*s,
  .096+(2.264+lift)*r*cos(angle)-.77*t**4)
}
const up=V(0,1,0),normal=p=>p.clone().sub(V(0,1.89,0)).normalize()
export function groom(root,z){
 const R=rng(281094),loops=fibers(),hairs=fibers(),loose=fibers(),shave=fibers()
 const body=matte(0x1c1514,.76)
 const cap=grid(219,43,(u,v)=>scalp((u-.5)*TAU,v,-.091))
 add(root,'发 · 黑鬓底层',cap,body)
 const ink=()=>C(0x33251d).multiplyScalar(.36+R()**2*1.15)
 for(let i=0;i<3080;i++){
  const a=(i+R())/3080*TAU-PI,ts=-.006+R()*.053,jitter=.049*(R()-.5)
  const stray=R()>.943,r=.004+R()*.017,fuzz=stray?.04+R()*.12:R()*.043
  const path=Array.from({length:12},(_,k)=>{
   const t=k/11,off=.006*sin(k*1.27+a*6)+jitter*t
   return scalp(a+off,lerp(ts,.988,t),r+sin(t*PI)*fuzz-.19*pow(1-t,19))
  })
  const c=ink(),width=.004+.0055*R()
  hairs.curve(path,t=>width*(.5+.52*sin(PI*t)),t=>c.clone().multiplyScalar(.8+.25*sin(PI*t)),19,normal)
 }
 for(let j=0;j<1320;j++){
  const a=(j+R())/1320*2.02-1.01
  const p=scalp(a,.008,.038),k=R(),x=p.x+(R()-.5)*.13,y=p.y-.032-.138*k*k
  const d=z(x,y)
  if(d<.8||y>3.14)continue
  const base=V(x,y,d+.001)
  hairs.curve([base,V(x+.024,y+.084,d+.024),scalp(a,.065,.041),scalp(a,.212,.039)],t=>.0038*(.25+sin(PI*t)),ink().lerp(C(0x754838),.18),8,normal)
 }
 hairs.mesh(root,'发 · 顺向梳理',.56)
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
    const stray=R()>.91,dx=R()*.132-.067,dz=R()*.19-.098,span=R()*.3-.15
    const path=p.map(([x,y,z],k)=>V(side*(x+dx+k*span*.064+.041*sin(k+dx*10)),y+k*span+(stray?.11*R():0),z+dz+.042*cos(k*1.4+dz*10)))
    loose.curve(path,stray?.003:.0085,ink(),11,V(side*.6,0,1))
   }
  }
 }
 // Asymmetrical loose wisps float clear of the temple.
 for(let j=0;j<50;j++){
  const dx=.09*(R()-.5),dy=.26*(R()-.5)
  const path=[V(.55+dx,3.17,1.77),V(.66+dx,2.96,2.07),V(.995+dx,2.76,1.987),
   V(1.242+dx,2.421+dy,1.88),V(1.247+2*dx,2.143+dy*2,1.7),V(1.312+2*dx,1.928+2*dy,1.55)]
  loose.curve(path,.0024+.0027*R(),ink(),16)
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
