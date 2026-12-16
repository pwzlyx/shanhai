import * as T from 'three'
import {fuse,oval,bone,shell} from './volume.mjs'
const {sin,cos,exp,abs,min,max,sqrt,PI}=Math,step=T.MathUtils.smoothstep
const bump=(x,w)=>exp(-x*x/(w*w))
const thread=(x,y,z,t)=>[x*4.2+z*2.9,y*5.9+.07*sin(x*15+z*14),t,t,t]

// Cross sections are measured at the waist, rib cage, shoulder girdle and collar.
// The sleeve axis advances around the elbow, following the asymmetry of the stance.
const sections=[
 [1.044,.126,.09,-.008],[1.092,.154,.115,-.012],[1.128,.15,.12,-.014],
 [1.184,.157,.118,-.021],[1.25,.176,.123,-.014],[1.31,.19,.13,-.012],
 [1.373,.204,.133,-.018],[1.406,.209,.131,-.021],[1.445,.208,.112,-.025],
 [1.481,.178,.097,-.022],[1.506,.104,.079,-.016],[1.524,.06,.052,-.015]
]
function section(y){
 let i=1;while(i<sections.length-1&&sections[i][0]<y)i++
 const a=sections[i-1],b=sections[i],f=Math.min(1,Math.max(0,(y-a[0])/(b[0]-a[0])))
 const c=sections[Math.max(0,i-2)],d=sections[Math.min(sections.length-1,i+1)]
 // Cubic interpolation preserves the shoulder slope across measurements.
 return [1,2,3].map(k=>{
  const a1=(b[k]-c[k])/(b[0]-c[0]),b1=(d[k]-a[k])/(d[0]-a[0])
  return a[k]+(b[k]-a[k])*f*f*(3-2*f)+(b[0]-a[0])*f*(1-f)*((1-f)*a1-f*b1)
 })
}
function clothSurface(){
 const cache=new Map()
 function cut(x,y,z){
  if(!cache.has(y))cache.set(y,section(y))
  const [w,d,cz]=cache.get(y),s=x<0?-1:1,u=abs(x),back=z<cz
  const p=step(1.48-y,0,.366),fore=s===1?.057:-.108
  const az=-.033+.044*p+fore*p*p,ax=.196+.069*p
  const a=Math.atan2(x,z-cz),t=step(y,1.074,1.188)*(1-step(y,1.385,1.507))
  // Each fold fans out from one underarm and dies before the opposite seam.
  const left=y-1.216+.41*x-.83*x*x+.009*sin(19*x)
  const right=y-1.148-.72*x+.52*x*x-.008*cos(18*x)
  const fold=(u,r)=>bump(u,r)-.64*bump(u-r*1.34,r*.67)
  const stress=t*(
   .0068*fold(left,.021)*bump(x+.124,.093)+.0062*fold(left+.064,.016)*bump(x+.082,.11)
   +.0068*fold(right,.019)*bump(x-.108,.099)+.0044*fold(right+.048+.09*x,.015)*bump(x-.071,.128)
   +.0039*sin(72*y+1.36*sin(16*x)+x*7+2*a)*bump(y-1.133,.071)
   +.0027*sin(11*a+1.7*sin(3*a-9*y)+14*y)*bump(y-1.28,.134))
  const shoulder=back?.013*bump(u-.106+.31*(y-1.395),.06)*bump(y-1.398,.081)-.008*bump(x,.026)*bump(y-1.377,.147):.007*bump(u-.088,.062)*bump(y-1.358,.066)
  const main=cz-z
  const torso=max(1.042-y,y-1.516,(sqrt((x/w)**2+(main/d)**2)-1)*d-stress-shoulder-.003*sin(7*a+21*y)*t)
  if(u<.101||y<1.066)return torso
  const f=Math.atan2((u-ax)*1.18,z-az)
  const t0=y-1.167+.017*sin(2*f+4*y)+.009*sin(5*f-13*y)
  const elbow=bump(y-1.18,.092)
  const tuck=(.0054*sin(108*t0+1.35*s+.64*cos(f*3))+.0026*sin(157*t0+2*f+.6*s))*elbow
  const f1=4*f+(.6+1.45*p)*sin(18*y+f)+.8*sin(f*3+11*y)
  const wrinkle=(.0048*sin(f1)+.0029*sin(9*f-7*y+2*sin(f*3+y*22)))*step(y,1.085,1.15)*(1-step(y,1.38,1.485))
  const thick=.062+.013*bump(y-1.157,.049)+.018*bump(y-1.413,.078)+.006*bump(y-1.302,.08)
  const cap=max(y-1.392,0)
  const arm=sqrt((u-ax)**2+((z-az)*.835)**2+(.83*cap)**2)-thick-tuck-wrinkle
  const cuff=max(1.096-y,.005*sin(8*f)*bump(y-1.096,.014)+1.095-y)
  return fuse(torso,max(arm,cuff),.012+.041*step(y,1.25,1.41))
 }
 return shell([-.372,1.01,-.266],[.372,1.56,.241],.0045,cut,(x,y,z)=>{
  const band=bump(abs(x)-.172,.032)*bump(y-1.267,.109)
  return thread(x,y,z,1.06-band*.4+.075*sin(53*y+32*x))
 })
}
function glove(){
 const parts=[]
 const add=(a,b,r,t,joint)=>parts.push([bone(a,b,r,t),joint])
 // Local +X is the back of the hand. Four proximal joints form a shallow
 // arch across the knuckles. The thumb opposes them on the palm side.
 const lengths=[.058,.074,.079,.071]
 for(let i=0;i<4;i++){
  const z=(i-1.53)*.024,sz=.84+.044*i,L=lengths[i]
  const y=-.02+abs(i-2)*.0045
  const a=[.004,y+.009,z],b=[.006,y-.37*L,z+z*.09],c=[-.006-.145*L,y-.74*L,z*1.12],d=[-.022-.31*L,y-.827*L,z*1.055]
  add(a,b,.0134*sz,.0126*sz,.002);add(b,c,.012*sz,.0114*sz,.003);add(c,d,.0115*sz,.0095*sz,.003)
  add([.009,.041,z*.58],a,.013,.014,.004)
 }
 add([-.012,.033,.021],[-.029,.008,.038],.018,.015,.009)
 add([-.029,.008,.038],[-.037,-.016,.045],.016,.014,.005)
 add([-.037,-.016,.045],[-.045,-.039,.031],.014,.011,.003)
 const field=(x,y,z)=>{
  let q=oval(x,y-.016,z,.026,.052,.05)
  q=fuse(q,oval(x,y-.06,z+.01,.033,.04,.04),.016)
  for(const [part,k] of parts)q=fuse(q,part(x,y,z),k)
  return q
 }
 return shell([-.07,-.115,-.082],[.065,.115,.08],.00166,field,(x,y,z)=>thread(x,y,z,.81+.15*cos(107*y+cos(68*z))+.15*step(x,.002,.019)))
}
export function dress(root,outer,leather){
 const make=(name,g,m)=>{
  const mesh=new T.Mesh(g,m.clone());mesh.material.vertexColors=true
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);return mesh
 }
 make('连肩衣身',clothSurface(),outer)
 const template=glove()
 for(const s of [-1,1]){
  const g=template.clone()
  if(s<0){
   g.scale(-1,1,1)
   const ids=g.index.array
   for(let i=0;i<ids.length;i+=3)[ids[i],ids[i+1]]=[ids[i+1],ids[i]]
  }
  g.translate(.263*s,.831,.128+(s>0?.057:-.108))
  g.computeVertexNormals()
  make('连掌手套',g,leather)
 }
}
