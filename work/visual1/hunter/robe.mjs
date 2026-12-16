import * as T from 'three'
import {V,C,add,grid,matte,metal,cord,lerp,sat,smooth,rng,sin,cos,abs,PI,TAU,exp,pow} from './shape.mjs'

function cloth(){
 const N=512,R=rng(301799),bytes=new Uint8Array(N*N*4)
 for(let i=0;i<N;i++)for(let j=0;j<N;j++){
  const a=i*.125*TAU,b=j*.125*TAU
  const weft=sin(a+sin(b)*.32),warp=sin(b+cos(a)*.32)
  const w=.714+(.027*sin(a/2)+.063*weft+.089*warp+.1*weft*warp)
   +.05*sin(a/8)*cos(b/16)+.046*sin(a/32)*cos(b/8)+.12*(R()-.5)
  const f=255*sat(w)
  bytes.set([f,f,f,255],(i*N+j)*4)
 }
 const t=new T.DataTexture(bytes,N,N)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter
 t.generateMipmaps=true;t.needsUpdate=true;t.anisotropy=4
 return (color,roughness=.83)=>new T.MeshPhysicalMaterial({color,roughness,map:t,bumpMap:t,bumpScale:.000115,side:T.DoubleSide,
  sheen:.16,sheenRoughness:.76,sheenColor:C(color).lerp(C(0x7c8381),.08)})
}
const spline=rows=>new T.CatmullRomCurve3(rows.map(p=>V(...p)),false,'catmullrom',.42)
function loft(root,name,rows,mat,fold=0,h=52,w=72,uv=[3,3]){
 const a=spline(rows.map(([y,rx,rz])=>[rx,y,rz])),b=spline(rows.map(([, , ,x,z])=>[x||0,0,z||0]))
 const f=(u,t)=>{
  const p=a.getPoint(t),o=b.getPoint(t),q=TAU*u
  const r=fold*(.35+.31*sin(t*PI))*(.66*sin(7*q+4*t)+.36*sin(16*q-3*t)+.13*sin(22*q+t))
   +fold*(.54*sin(9*t*PI+sin(q*3)+2*q)+.21*sin(t*55-2*q))
  const folds=name==='外袖'?smooth(.07,.26,t)*(.0029*sin(q*7+8*t+1.3*sin(12*t+q*2))
   +.0022*sin(q*4.0+26*t+sin(3*q))+.0016*sin(q*3+45*t+2*sin(9*t+q*2))
   +.0026*sin(6*q-11*t)*sin(PI*t)):0
  return V((p.x+r+folds)*sin(q)+o.x,p.y,(p.z+r+folds)*cos(q)+o.z)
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
export function wardrobe(root){
 const flax=cloth()
 const outer=flax(0x243b3d),lining=flax(0x405457),dark=flax(0x191d1d),red=flax(0x842e1e),grey=flax(0xc9b592)
 const boot=flax(0x322421,.65),glove=flax(0x45302b,.52),strap=flax(0x673a29,.56),
 thread=matte(0xa37648),edge=matte(0x2e1a12),brass=metal(0xbe9154,.82,.39),bronze=metal(0x614329,.68,.51)
 // Torso and garment layers. Axes are world-space metres, ascending from the hem.
 loft(root,'袍 · 身',[[.93,.166,.132,0,-.014],[1.05,.148,.109,0,-.017],[1.135,.157,.122,0,-.015],
  [1.27,.177,.123,0,-.018],[1.37,.205,.131,0,-.019],[1.428,.235,.123,0,-.026],
  [1.476,.217,.112,0,-.026],[1.498,.144,.102,0,-.024],[1.511,.088,.079,0,-.021],[1.51,.015,.015]],outer,.0073,92,128,[6,3])
 loft(root,'袍 · 下摆',[[.556,.252,.207,0,-.012],[.62,.244,.202,0,-.018],[.78,.224,.177,0,-.013],[.9,.21,.158,0,-.012],[.975,.181,.139,0,-.008],[1.053,.151,.121]],outer,.0074,78,112,[7,3])
 // Folded mantle in red madder. The back sits high, the front falls in asymmetrical folds.
 function scarf(u,t){
  const a=TAU*u,d=sin(a),f=cos(a),front=Math.max(0,f),p=t*PI
  const flare=1-(1-t)**3.37,phase=4.79*p+2.99*sin(a*2-2*t)+1.81*sin(3*a+4*t)+.5*sin(4.7*p-a)
  const crumple=(.005*sin(phase)+.003*sin(1.87*phase+a)+.002*sin(2*p+7*a))*sin(.23+.86*p)
  const y=1.555+.011*d+.007*sin(a*3+.7)+.004*sin(2.5*t+a)-.012*front
   -(.069+.078*front**3+.019*abs(f)-.006*sin(a*3-.4))*t+.002*sin(phase)+.011*sin(a*2+.4)*t**2
  const x=d*(.069+(.125-.013*front)*flare+.004*sin(p)+crumple+.007*sin(3*a+p))
  const z=-.013+f*(.085+(.107+.004*front)*flare+.012*sin(p)+crumple-.012*sin(3*a+p)*t)
  return V(x,y,z)
 }
 const drape=grid(183,82,scarf,(u,t)=>C(0xffffff).multiplyScalar(.72+.25*smooth(-.7,.92,sin(4.79*PI*t+2.99*sin(4*PI*u-2*t)+1.81*sin(6*PI*u+4*t)+.5*sin(4.7*PI*t-TAU*u)))),(u,v)=>[u*4,v*1.79])
 const madder=flax(0x713829);madder.vertexColors=true
 add(root,'绛帛 · 围领',drape,madder)
 for(let r=0;r<2;r++){
  const pts=Array.from({length:163},(_,i)=>scarf(i/162,r))
  cord(root,'绛帛 · 滚边',pts,.003,edge,171)
 }
 const hem=grid(144,14,(u,v)=>{
  const p=scarf(u,0)
  return V(p.x*(1-.43*v),p.y-.022*v+.0014*sin(v*PI),p.z*(1-.43*v))
 },null,(u,t)=>[2*u,.2*t])
 add(root,'围领 · 内衬',hem,flax(0x43261f))
 const underside=grid(146,16,(u,t)=>{
  const p=scarf(u,1),q=Math.pow(t,1.6)
  return V(p.x*(1-.44*q),p.y+.018*q-.006*sin(PI*t),p.z*(1-.41*q))
 },null,(u,t)=>[3*u,.31*t])
 add(root,'围领 · 反折',underside,flax(0x42201a))
 const piping=grid(182,6,(u,t)=>{
  const p=scarf(u,.925+.052*t)
  return p.addScaledVector(V(sin(u*TAU),0,cos(u*TAU)),.0012)
 },null,(u,t)=>[4*u,.042*t])
 add(root,'围领 · 织缘',piping,flax(0xa54b2b))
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
  const firstArm=root.children.length
  const arm=(x,y,z,w,h)=>[y,w*.84,h*.93,s*(x-.023),z]
  loft(root,'外袖',[
   arm(.27,1.097,.018,.068,.079),arm(.272,1.134,.007,.086,.093),arm(.264,1.168,-.013,.076,.078),
   arm(.249,1.197,-.029,.082,.092),arm(.243,1.29,-.038,.084,.093),arm(.228,1.406,-.03,.087,.103),
   arm(.211,1.467,-.022,.064,.077),arm(.184,1.488,-.024,.034,.06),arm(.18,1.487,-.025,.005,.01)
  ],outer,.008,87)
  loft(root,'束袖',[
   arm(.263,.879,.104,.046,.046),arm(.267,.92,.091,.047,.052),
   arm(.271,1.029,.045,.062,.058),arm(.27,1.125,.012,.067,.067),arm(.269,1.171,.002,.069,.074)
  ],dark,.002)
  for(let i=0;i<7;i++){
   const t=i/7,y=lerp(.894,1.073,t),r=.046+.017*t,z=lerp(.1,.024,t)
   loft(root,'臂缚',[[y,r+.002,r+.002,.247*s,z],[y+.026,r+.004,r+.004,.247*s,z-.01],[y+.034,r+.002,r+.002,.247*s,z-.013]],i===5?red:boot,.0018,7,48)
  }
  solid(root,'掌套',[s*.246,.846,.118],[.037,.077,.054],glove,-.41)
  for(let i=0;i<4;i++){
   const a=.073+.024*i,b=.785-.011*sin(i*PI/3)
   solid(root,'屈指',[s*.243,b,a],[.0165,.046,.0152],glove,.12,0,-s*.27)
   solid(root,'指节',[s*.227,b-.024,a-.004],[.0135,.032,.0131],glove,.12,0,-s*.85)
  }
  solid(root,'拇指',[s*.223,.833,.148],[.018,.054,.019],glove,-.23,0,-s*.32)
  const armParts=root.children.slice(firstArm)
  for(const o of armParts){
   if(o.name==='外袖'||o.name==='束袖'||o.name==='臂缚'){
    const p=o.geometry.attributes.position
    for(let i=0;i<p.count;i++){
     const x=p.getX(i),y=p.getY(i),z=p.getZ(i),t=smooth(1.437,.914,y)
     p.setXYZ(i,x+s*(.018*t+.009*sin(t*PI))-.019*s*smooth(1.2,1.46,y),y,z+(s===1?.057:-.108)*t)
    }
    o.geometry.computeVertexNormals()
   }else{
    o.position.z+=s===1?.057:-.108;o.position.x+=s*.018
   }
  }
  const px=.148*s,pz=s===1?-.084:.062
  loft(root,'袴',[[.301,.059,.073,px,pz],[.388,.08,.089,px,pz],[.431,.084,.096,px,pz],
   [.49,.08,.091,px,pz],[.54,.084,.098,px*.86,pz*.46],[.685,.085,.114,px*.66,pz*.19],[.792,.076,.101,px*.52,pz*.05],[.851,.071,.081,px*.49,0]
  ],dark,.004)
  loft(root,'足履',[[.007,.067,.142,px,pz+.061],[.023,.071,.144,px,pz+.062],[.071,.069,.139,px,pz+.058],
   [.102,.062,.105,px,pz+.022],[.153,.054,.068,px,pz],[.235,.058,.069,px,pz],[.31,.066,.078,px,pz],[.391,.078,.09,px,pz],[.394,.062,.08,px,pz]],boot,.0031)
  loft(root,'底',[[0,.064,.137,px,pz+.061],[.007,.07,.147,px,pz+.061],[.025,.07,.147,px,pz+.061],[.026,.069,.143,px,pz+.061]],dark,0,8,56)
  for(let i=0;i<4;i++){
   const y=.18+.051*i,r=.06+.006*i
   loft(root,'绑腿',[[y,r,r+.017,px,pz],[y+.014,r+.005,r+.019,px,pz],[y+.023,r+.003,r+.016,px,pz]],glove,.002,7,32)
  }
 }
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
  const x=-.081+.15*u-.048*t*t
  return V(x,1.015-.38*t+.005*sin(u*PI*3)-.029*sin(PI*u)*smooth(0,.41,t),
   .107+.009*sin(u*PI*5+1.58*t)+.092*smooth(.073,.22,t)+.021*t*t-.44*x*x)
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
 // Settle folded panels around the belt and shape the lower hem.
 for(const obj of root.children){
  if(!obj.isMesh)continue
  const pos=obj.geometry.attributes.position
  if(obj.name==='袍 · 下摆'){
   for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),a=Math.atan2(x,z)
    const k=smooth(.985,.556,y),r=1+k*(.04*sin(a*6+2.6*y)+.022*cos(a*13-y))
    pos.setXYZ(i,x*r,y+k*(.029*cos(a*2)+.014*sin(5*a)),z*r)
   }
   obj.geometry.computeVertexNormals()
  }
 }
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
}
