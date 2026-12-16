import {humanProfile} from './profiles/human.mjs'
import {solve} from './core/rig.mjs'
import {field} from './core/envelope.mjs'
import * as T from 'three'
import {fuse,oval,bone,shell} from '../form1/volume.mjs'
const {sin,cos,exp,abs,min,max,sqrt,PI}=Math,step=T.MathUtils.smoothstep
const bump=(x,w)=>exp(-x*x/(w*w))
const thread=(x,y,z,t)=>[x*4.2+z*2.9,y*5.9+.07*sin(x*15+z*14),t,t,t]

// Cross sections are measured at the waist, rib cage, shoulder girdle and collar.
// The sleeve axis advances around the elbow, following the asymmetry of the stance.
const sections=[
 [1.044,.126,.09,-.008],[1.092,.154,.115,-.012],[1.128,.146,.118,-.014],
 [1.184,.15,.121,-.021],[1.25,.176,.123,-.014],[1.31,.19,.13,-.012],
 [1.373,.2,.135,-.018],[1.406,.204,.131,-.021],[1.445,.195,.115,-.025],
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
function clothSurface(support){
 const cache=new Map()
 function cut(x,y,z){
  if(!cache.has(y))cache.set(y,section(y))
  const [w,d,cz]=cache.get(y),s=x<0?-1:1,u=abs(x),back=z<cz
  const p=step(1.48-y,0,.366),fore=s===1?.057:-.108
  const az=-.033+.044*p+fore*p*p,ax=.198+.067*p+.008*bump(y-1.315,.108)
  const a=Math.atan2(x,z-cz),t=step(y,1.074,1.188)*(1-step(y,1.385,1.507))
  // Trace drape along the shoulder strap and let the waistband interrupt
  // the longer folds. Widen a crease as its distance from the anchor grows.
  const fold=(h,r)=>bump(h,r)-.67*bump(h-r*1.38,r*.71)
  const sling=y-1.291-1.119*x-.33*x*x
  const reach=step(y,1.076,1.236)*(1-step(y,1.358,1.49))
  const seam=-(back?.009:.005)*bump(sling,.044)*reach
  const tension=back?
   .008*fold(sling-.074-.17*x,.024)*bump(x+.078,.09)
   +.007*fold(sling+.084-.104*sin(x*6),.026)*bump(x-.082,.099)
   +.005*fold(sling+.145+.54*x*x,.014)*bump(x-.093,.079):
   .007*fold(y-1.25+.42*x-.46*x*x,.026)*bump(x+.124,.091)
   +.007*fold(y-1.21-.53*x+1.46*x*x,.021)*bump(x-.108,.085)
  const hem=y-1.151+.033*sin(13*x+.03)+.029*sin(8.2*x-2.1)+.015*cos(3*a)
  const stress=seam+t*(tension+.0086*fold(hem,.018)*bump(x-.057,.163)
   +.0065*fold(hem-.057-.13*x,.028)*bump(x+.064,.151)
   +.0029*sin(16*a+1.5*sin(2*a+25*y)+8*y)*bump(y-1.204,.102)
   +.0031*sin(27*a+.73*sin(a*6-19*y)+25*y)*bump(y-1.211,.085))
  const shoulder=back?.016*bump(u-.101+.34*(y-1.398),.048)*bump(y-1.398,.086)-.011*bump(x,.033)*bump(y-1.381,.115)
   :.009*bump(u-.084,.063)*bump(y-1.357,.063)-.004*bump(u-.154,.023)*bump(y-1.398,.085)
  const main=cz-z
  const torso=max(1.042-y,y-1.516,(sqrt((x/w)**2+(main/d)**2)-1)*d-stress-shoulder-.003*sin(7*a+21*y)*t)
  if(u<.101||y<1.066)return torso
  const f=Math.atan2((u-ax)*1.18,z-az)
  const t0=y-1.167+.036*sin(f+s*.33)+.006*sin(3*f-6*y)
  const elbow=bump(y-1.168,.068)
  const tuck=(.0071*sin(98*t0+1.35*s+.64*cos(f*3))+.0026*sin(157*t0+2*f+.6*s))*elbow
  const f1=4*f+(.6+1.45*p)*sin(18*y+f)+.8*sin(f*3+11*y)
  const wrinkle=(.0048*sin(f1)+.0029*sin(9*f-7*y+2*sin(f*3+y*22)))*step(y,1.085,1.15)*(1-step(y,1.38,1.485))
  const thick=.059-.022*(1-step(y,1.094,1.139))+.015*bump(y-1.157,.045)+.022*bump(y-1.391,.072)+.008*bump(y-1.315,.042)
   -.006*bump(y-1.234,.032)+.007*bump(y-1.292+.031*cos(f),.03)*cos(f)
   -.005*fold(y-1.374+.047*cos(f-.55),.016)
  const cap=max(y-1.379,0)
  const arm=sqrt((u-ax)**2+((z-az)*.835)**2+(.9*cap)**2)-thick-tuck-wrinkle
  const cuff=max(1.084-y,.005*sin(8*f)*bump(y-1.096,.014)+1.082-y)
  return fuse(torso,max(arm,cuff),.012+.041*step(y,1.25,1.41))
 }
 // Solid support is sampled from the shared muscle field. Keep the
 // authored cloth allowance except where the body actually pushes on it.
 const fitted=(x,y,z)=>{
  const cloth=cut(x,y,z)
  if(y<1.12||y>1.479||cloth<-.025)return cloth
  const clearance=support(x,y,z)-.006
  const mask=max(1.124-y,y-1.475,clearance)
  return fuse(cloth,mask,.006)
 }
 return shell([-.372,1.01,-.266],[.372,1.56,.241],.0045,fitted,(x,y,z)=>{
  const band=bump(abs(x)-.172,.032)*bump(y-1.267,.109)
  return thread(x,y,z,1.03-band*.37+.039*sin(53*y+32*x))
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
 const rig=solve(humanProfile())
 make('连肩衣身',clothSurface(field(rig)),outer)
 const template=glove()
 for(const s of [-1,1]){
  const g=template.clone()
  if(s<0){
   g.scale(-1,1,1)
   const ids=g.index.array
   for(let i=0;i<ids.length;i+=3)[ids[i],ids[i+1]]=[ids[i+1],ids[i]]
  }
  const [x,y,z]=rig.joints['carpus'+(s>0?'R':'L')]
  g.translate(x,y-.007,z)
  g.computeVertexNormals()
  make('连掌手套',g,leather)
 }
}
