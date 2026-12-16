import {layCollar} from '../layers.mjs'
import {dress} from '../anatomy.mjs'
import * as T from 'three'
import {V,C,add,grid,metal,cord,smooth,sin,cos,abs,PI,TAU,exp,pow} from '../../form1/hunter/shape.mjs'

import {surface, finishGarment} from '../surface.mjs'
import {legs} from './legs.mjs'
const flax=color=>surface('twill',color)
const spline=rows=>new T.CatmullRomCurve3(rows.map(p=>V(...p)),false,'catmullrom',.42)
function loft(root,name,rows,mat,fold=0,h=52,w=72,uv=[3,3]){
 const a=spline(rows.map(([y,rx,rz])=>[rx,y,rz])),b=spline(rows.map(([, , ,x,z])=>[x||0,0,z||0]))
 const f=(u,t)=>{
  const p=a.getPoint(t),o=b.getPoint(t),q=TAU*u
  const r=fold*(.35+.31*sin(t*PI))*(.66*sin(7*q+4*t)+.36*sin(16*q-3*t)+.13*sin(22*q+t))
   +fold*(.54*sin(9*t*PI+sin(q*3)+2*q)+.21*sin(t*55-2*q))
  return V((p.x+r)*sin(q)+o.x,p.y,(p.z+r)*cos(q)+o.z)
 }
 return add(root,name,grid(w,h,f,null,(u,t)=>[u*uv[0],t*uv[1]]),mat)
}
function braid(root,name,rows,width,offset,mat,trim,embroidery){
 const path=spline(rows)
 const side=V(0,0,1)
 function f(u,t){
  const p=path.getPoint(t),axis=path.getTangent(t).cross(side).normalize()
  if(name.startsWith("肩带"))axis.lerp(V(-1,0,0),smooth(1.418,1.486,p.y)).normalize()
  const v=(2*u-1)*width
  p.addScaledVector(axis,v+offset)
  const crease=.0035*sin(PI*u)+.00135*cos(2*TAU*u+.65*sin(4*PI*t))+.0007*sin(9*PI*t+2*u)
  p.z+=crease
  return p
 }
 add(root,name,grid(38,96,f,null,(u,t)=>[u*.49,t*2.2]),mat)
 if(trim)for(const u of [.045,.94])cord(root,name+' · 滚边',Array.from({length:37},(_,i)=>f(u,i/36)),.00185,trim,65)
 if(embroidery){
  for(const k of [0,1]){
   const g=grid(2,408,(u,t)=>{
    const d=abs((t*24)%1-.5)
    const p=f(.5+.37*(k*2-1)*(4*d-1)+.025*(u-.5),t)
    p.z+=.0014;return p
   })
   add(root,'领缘 · 连方纹',g,embroidery)
  }
 }
 return f
}
function solid(root,name,at,scale,m,rx=0,ry=0,rz=0){
 const n=add(root,name,new T.SphereGeometry(1,32,22),m);n.scale.set(...scale);n.position.set(...at);n.rotation.set(rx,ry,rz);return n
}
// Wrap panels overlap at the waist. Below the vents each half falls
// independently over its own thigh. The left knee sits ahead of the right.
function skirt(root,outer,lining,thread){
 const bell=(x,w)=>exp(-x*x/(w*w))
 for(const side of [1,-1]){
  const panel=(u,t)=>{
   const across=2*u-1
   const slit=smooth(.38,1,t)
   const a=(PI*.5+.14-.218*slit)*across
   const x=sin(a),z=cos(a)*side
   const lifted=side===1?.044:.004
   const fall=t*(.469-lifted+.036*x+.012*sin(3*a+.65*side)-.036*cos(2*a-.8)+.027*bell(a+.441,.443))
   const y=1.037-fall+slit*(.092*pow(abs(across),5)+.014*sin(a*6+.71))
   const t1=a+.104*side*t+.055*sin(3*a+side)*t
   const pleat=.013*sin(7*t1+1.28*sin(2*a+side))+.005*sin(19*t1+side)+.003*sin(31*t1+4*t)
    +.019*bell(t1-.733+.26*t,.2)-.015*bell(t1-.85+.26*t,.11)
    -.008*bell(t1+.621-.57*t,.087)+.015*bell(t1+.759-.57*t,.194)
   const pull=bell(t-.23-.074*x,.084)*(.007*sin(39*t-4*a)+.006*cos(31*t+4*a))
   const radius=pleat*(.28+.74*t)+pull+.008*sin(29*t-6*a+side)*bell(t-.222,.154)
   // Set the seam inside the wrist arc. The rear panel stays beneath
   // the front return even when the two sides of a pleat coincide.
   const seam=smooth(.7,.93,abs(across))
   const rx=.165+.079*t-.006*sin(PI*t)+radius*(1-.91*seam)+.006*side*seam
   const rz=.13+.053*t+radius*(1-.87*seam)
   return V(rx*x-.012*t*t,y,z*rz-.014-.033*x*t*t+.013*sin(2*a)*t*(1-seam))
  }
  const cloth=outer.clone()
  cloth.vertexColors=true
  const g=grid(172,96,panel,(u,t)=>{
   const weight=.96+.05*sin(25*u+1.4*t)+.041*sin(53*u-4*t)
   return C(0xffffff).multiplyScalar(weight)
  },(u,t)=>[u*3.29,t*2.45])
  add(root,'袍 · '+(side===1?'前幅':'后幅'),g,cloth)
  // Fold the material back under itself to give the hem an actual edge.
  const hem=grid(172,18,(u,v)=>{
   const p=panel(u,1-.063*v*v)
   p.y-=.0035*sin(PI*v)
   const inset=1-.029*smooth(0,.54,v)
   p.x*=inset;p.z*=inset
   return p
  },null,(u,v)=>[u*3.29,v*.164])
  add(root,'袍 · 折边',hem,lining)
  const outward=(u,t,dist)=>{
   const p=panel(u,t),a=(2*u-1)*(PI*.5+.14-.218*smooth(.38,1,t))
   return p.addScaledVector(V(sin(a),0,side*cos(a)),dist)
  }
  // Woven facing, a faded selvedge and a row of staggered cloud diamonds.
  const trim=grid(216,14,(u,v)=>outward(u,.921+.076*v,.0017+.00067*sin(PI*v)),null,(u,v)=>[u*3.29,v*.18])
  add(root,'袍缘 · 靛布',trim,lining)
  for(const t of [.93,.981]){
   const edge=grid(216,3,(u,v)=>outward(u,t+.006*v,.0029),null,(u,v)=>[u*3.29,v*.013])
   add(root,'袍缘 · 跳线',edge,thread)
  }
  for(const k of [-1,1]){
   const motif=grid(640,2,(u,v)=>{
    const d=abs(2*((u*32)%1)-1)
    return outward(u,.956+k*(.004+.014*d)+.005*(v-.5),.0033)
   },null,(u,v)=>[u*3.29,v*.011])
   add(root,'袍缘 · 缂纹',motif,outer)
  }
 }
}
export function wardrobe(root){
 const outer=flax(0x48616a),lining=flax(0x788380),dark=flax(0x343f42)
 const red=surface('wool',0xa04427),grey=flax(0xc7af82)
 const boot=surface('hide',0x523729),glove=surface('hide',0x744f39),strap=surface('hide',0x80492a)
 const thread=flax(0xc7a675),edge=surface('hide',0x39251b)
 const brass=surface('metal',0xd3a25a),bronze=surface('metal',0x9a7045)
 // Torso and garment layers. Axes are world-space metres, ascending from the hem.
 dress(root,outer,glove)
 skirt(root,outer,lining,thread)
 // Folded mantle in red madder. The back sits high, the front falls in asymmetrical folds.
 function scarf(u,t){
  const a=TAU*u,d=sin(a),f=cos(a),front=Math.max(0,f),p=t*PI
  const roll=t+.073*sin(a*2+.26)+.027*sin(5*a+p-.3)+.043*d
  const phase=roll*6.13*PI+.64*sin(3*a+1.8*p)
  const ridge=(.0096*sin(phase)+.003*sin(2*phase-1.35)+.0037*sin(8*a-6*t))*sin(.16+.912*p)
  const flare=1-(1-t)**2.09
  const y=1.553-.009*d+.006*sin(3*a-.7)-.018*front
    -(.081+.074*front**3+.031*abs(f)+.031*sin(2*a+.517))*t+.0051*cos(phase)
    +.007*sin(3*a+.4)*t**2-.027*front*front*t*t*(1-d)
  const x=d*(.073+(.125-.029*front)*flare+.006*sin(p)+ridge+.011*sin(3*a+p))+.013*t*t
  const z=-.018+f*(.085+(.117+.002*front)*flare+.016*sin(p)+ridge-.011*sin(3*a+p)*t)
  return V(x,y,z)
 }
 const drape=grid(183,82,scarf,(u,t)=>C(0xffffff).multiplyScalar(.72+.25*smooth(-.7,.92,sin(4.79*PI*t+2.99*sin(4*PI*u-2*t)+1.81*sin(6*PI*u+4*t)+.5*sin(4.7*PI*t-TAU*u)))),(u,v)=>[u*4,v*1.79])
 const madder=surface('wool',0x9f452b);madder.vertexColors=true
 add(root,'绛帛 · 围领',drape,madder)
 for(let r=0;r<2;r++){
  const pts=Array.from({length:163},(_,i)=>scarf(i/162,r))
  cord(root,'绛帛 · 滚边',pts,.003,edge,171)
 }
 const hem=grid(144,14,(u,v)=>{
  const p=scarf(u,0)
  return V(p.x*(1-.43*v),p.y-.022*v+.0014*sin(v*PI),p.z*(1-.43*v))
 },null,(u,t)=>[2*u,.2*t])
 add(root,'围领 · 内衬',hem,flax(0x613525))
 const underside=grid(146,16,(u,t)=>{
  const p=scarf(u,1),q=Math.pow(t,1.6)
  return V(p.x*(1-.44*q),p.y+.018*q-.006*sin(PI*t),p.z*(1-.41*q))
 },null,(u,t)=>[3*u,.31*t])
 add(root,'围领 · 反折',underside,flax(0x42201a))
 const piping=grid(182,6,(u,t)=>{
  const p=scarf(u,.925+.052*t)
  return p.addScaledVector(V(sin(u*TAU),0,cos(u*TAU)),.0012)
 },null,(u,t)=>[4*u,.042*t])
 add(root,'围领 · 织缘',piping,flax(0xb58048))
 for(let k=0;k<2;k++){
  const g=grid(756,1,(u,t)=>{
   const v=.95+.0031*t+.016*cos(TAU*74*u+k*PI)
   return scarf(u,v).addScaledVector(V(sin(u*TAU),0,cos(u*TAU)),.0022)
  })
  add(root,'围领 · 连珠',g,thread)
 }
 // Front lapels intersect below the neck, then run to the opposite waist.
 for(const s of [1,-1]){
  const off=s===1?0:.014
  const rows=[[.076*s,1.478,.015],[.078*s,1.469,.064],[.073*s,1.459,.102],
   [.046*s,1.438,.123+off],[-.004*s,1.362,.128+off],[-.052*s,1.287,.116+off],
   [-.094*s,1.202,.104+off],[-.099*s,1.143,.105+off*.2],[-.104*s,1.110,.092],[-.105*s,1.071,.059]]
  braid(root,'交领 · 织带',rows,.037,0,lining,dark)
  const trim=rows.map(([x,y,z])=>[x-s*.024,y+.011,z+.0054])
  braid(root,'交领 · 朱砂缘',trim,.0093,0,red,edge,thread)
  braid(root,'交领 · 麻衫',trim.map(([x,y,z])=>[x-.014*s,y+.007,z-.001]),.007,0,grey)
 }
 for(const s of [-1,1]){
  const lead=s===1?.057:-.108
  function wrist(a,y,r){
   const u=smooth(.878,1.136,y)
   const z=.118-.105*u+lead
   const x=(.263+.004*sin(PI*u))*s
   return V(x+r*sin(a),y,z+r*1.056*cos(a))
  }
  // A single leather wrap follows the flexors. It narrows where it
  // slips inside the hand and re-opens at the elbow.
  function cuff(u,t,extra=0){
   const a=u*TAU
   const y=.848+.284*t+(.0066*sin(a+.32)+.003*sin(2*a+.21))*(1-.47*t)
   const tau=smooth(.02,.88,t)
   const crinkle=.0024*sin(6*a+6*t)+.0017*cos(3*a-3.5*t)
   const crease=.0027*sin(48*t+2*sin(a)-.64)*exp(-(((t-.148)/.136)**2))
   const along=.004*sin(a-2.41)*sin(PI*t)
   const r=.032+.03*tau+.005*sin(t*PI)+crinkle+crease+along+extra
   const p=wrist(a,y,r);p.z+=.006*(1-t)*cos(a)
   return p
  }
  add(root,'束袖',grid(86,87,(u,t)=>cuff(u,t),null,(u,t)=>[1.51*u,1.39*t]),glove)
  for(const [id,h,w] of [[0,.088,.093],[1,.748,.114],[2,.847,.073]]){
   const path=u=>h+(id===1?-.045:.017)*sin(TAU*u+.33)
   const band=grid(98,19,(u,t)=>cuff(u,path(u)+t*w,.0034+.001*sin(PI*t)-.004*(1-smooth(0,.12,t))),null,(u,t)=>[1.58*u,t*.165])
   add(root,'臂缚',band,id===2?red:boot)
   for(const t of [.14,.86]){
    add(root,'臂缚 · 走线',grid(288,2,(u,v)=>cuff(u,path(u)+(t+.041*v)*w,.0046+.00074*sin(44*TAU*u)),null,(u,v)=>[u*1.58,.007*v]),thread)
   }
  }
  for(const t of [0,1]){
   const turnover=grid(92,8,(u,v)=>cuff(u,t+.013*(t===0?1:-1)*v,-.013*v),null,(u,v)=>[1.42*u,.038*v])
   add(root,'束袖 · 折口',turnover,boot)
  }
 }
 legs(root,{dark,boot,glove,thread,strap})
 loft(root,'绛色束腰',[[.969,.192,.157,0,-.01],[.99,.194,.156,0,-.01],[1.008,.182,.149,0,-.01],[1.077,.174,.14,0,-.01],[1.124,.176,.136,0,-.012],[1.125,.147,.104]],red,.005)
 loft(root,'鞶带',[[1.017,.18,.152,0,-.008],[1.02,.187,.159,0,-.008],[1.086,.179,.15,0,-.009],[1.091,.175,.147,0,-.009]],strap,.0014,17)
 for(let i=0;i<2;i++){
  const pts=Array.from({length:81},(_,j)=>V(.187*sin(TAU*j/80),1.024+.058*i,.158*cos(TAU*j/80)-.007))
  cord(root,'鞶带 · 缲边',pts,.0022,edge,85)
 }
 const disc=(x,y,z,r)=>{
  const frame=add(root,'铜扣',new T.TorusGeometry(r,r*.124,10,52),brass);frame.position.set(x,y,z)
  solid(root,'铜扣 · 胎',[x,y,z-.002],[r*.99,r*.99,r*.219],bronze)
  const core=add(root,'铜扣 · 内圈',new T.TorusGeometry(r*.58,r*.069,9,40),brass);core.position.set(x,y,z+r*.19)
  for(let i=0;i<8;i++)solid(root,'铜钉',[x+r*.77*cos(i*.7854),y+r*.77*sin(i*.7854),z+r*.13],[r*.075,r*.075,r*.057],brass)
  solid(root,'玉石',[x,y,z+r*.17],[r*.43,r*.43,r*.18],metal(0x48705f,.25,.21))
 }
 disc(.018,1.052,.152,.041)
 const shoulder=[[.14,1.487,-.023],[.133,1.454,.079],[.123,1.397,.122],[.095,1.332,.151],[.041,1.274,.157],[-.036,1.205,.139],[-.112,1.143,.111],[-.155,1.072,.079],[-.187,1.051,0]]
 const strapFn=braid(root,'肩带',shoulder,.024,0,strap,edge)
 for(const u of [.12,.88]){
  const g=grid(2,300,(x,v)=>{
   const p=strapFn(u+.019*(x-.5),v)
   p.z+=.0018*sin(48*TAU*v);return p
  })
  add(root,'麻线缝针',g,thread)
 }
 disc(.065,1.298,.163,.025)
 const backstrap=[[.14,1.487,-.023],[.152,1.454,-.119],[.115,1.404,-.156],[.066,1.359,-.169],[-.009,1.274,-.17],[-.09,1.17,-.146],[-.162,1.068,-.099],[-.187,1.051,0]]
 const rear=braid(root,'肩带 · 背面',backstrap,.024,0,strap,edge)
 for(const u of [.12,.88]){
  const g=grid(2,300,(x,v)=>{
   const p=rear(u+.021*(x-.5),v)
   p.z-=.002*sin(48*TAU*v);return p
  })
  add(root,'肩带 · 背面缝针',g,thread)
 }
 const flap=grid(54,80,(u,t)=>{
  const x=-.081+.15*u-.036*t*t
  return V(x,1.015-.38*t+.005*sin(u*PI*3)-.029*sin(PI*u)*smooth(0,.41,t),
   .121+.007*sin(u*PI*5+1.58*t)+.059*smooth(.067,.21,t)+.022*t*t-.37*x*x)
 },null,(u,v)=>[u,v*2])
 add(root,'垂幅',flap,lining)
 // Knotted cord and a pierced jade ring hung from the belt.
 const knot=flax(0x581d13)
 cord(root,'佩环 · 束绳',[V(.109,1.088,.118),V(.124,1.05,.132),V(.149,.961,.143),V(.141,.906,.158)],.0042,knot,32)
 cord(root,'佩环 · 绳结',[V(.101,1.088,.12),V(.104,1.05,.14),V(.113,.962,.15),V(.14,.906,.158)],.0034,thread,32)
 const jade=add(root,'青玉环',new T.TorusGeometry(.029,.008,14,52),metal(0x356757,.19,.24))
 jade.position.set(.144,.883,.164);jade.rotation.y=.33
 for(const y of [.846,.905])solid(root,'佩绳 · 结',[.145,y,.164],[.009,.014,.014],knot)
 for(let i=0;i<11;i++){
  const a=TAU*i/11
  cord(root,'佩环 · 流苏',[V(.144,.845,.164),V(.144+.006*sin(a),.803,.172+.007*cos(a)),V(.142+.012*sin(a),.727+.018*sin(3*a),.181+.01*cos(a))],.00185,i===0?thread:red,9,4)
 }
 layCollar(root)
 // The assembled figure keeps its stance while the observer moves freely.
 for(const obj of root.children){
  if(!obj.isMesh)continue
  const pos=obj.geometry.attributes.position
  obj.updateMatrix()
  const m=obj.matrix.clone(),inv=m.clone().invert()
  for(let i=0;i<pos.count;i++){
   const v=V().fromBufferAttribute(pos,i).applyMatrix4(m)
   const u=smooth(.59,1.54,v.y),yaw=.064*u
   const x=v.x*cos(yaw)+v.z*sin(yaw),z=-v.x*sin(yaw)+v.z*cos(yaw)
   v.set(x*.941-.016*sin(PI*u),v.y+(v.x*.048)*u,z-.013*u)
   v.applyMatrix4(inv);pos.setXYZ(i,v.x,v.y,v.z)
  }
  obj.geometry.computeVertexNormals()
 }
 finishGarment(root)
}
