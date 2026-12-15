import {groomFace} from './nap.mjs'
// Local sculpt fitted to the lab4 Zheng. Cornea and rig are read-only.
import * as T from 'three'
import {whiskers} from '../../lab4/character/whiskers.mjs'
const {abs,min,max,sin,cos,exp,sqrt,PI,sign}=Math
const smooth=x=>{x=max(0,min(1,x));return x*x*(3-2*x)}
const fall=(v,w)=>exp(-v*v/(w*w))
const done=new WeakSet(),tone=new T.Color()
const darken=(c,amount)=>c.lerp(tone.setHex(0x1e1513),min(1,amount))
function edit(mesh,fn,smoothNormals=true){
 const geom=mesh.geometry,{position:p,color:c,uv}=geom.attributes
 const q=new T.Vector3(),col=new T.Color()
 for(let i=0;i<p.count;i++){
  q.fromBufferAttribute(p,i);col.fromBufferAttribute(c,i)
  fn(q,col,i,uv)
  p.setXYZ(i,q.x,q.y,q.z);c.setXYZ(i,col.r,col.g,col.b)
 }
 p.needsUpdate=c.needsUpdate=uv.needsUpdate=true
 if(smoothNormals)geom.computeVertexNormals()
 geom.computeBoundingSphere();geom.computeBoundingBox()
}
// Muzzle and maxilla share one displacement, even on the wet nasal plane.
// Loosen the jowl beneath the cheekbone and turn the corners down.
function face(q,c){
 const {x,y,z}=q,u=abs(x),d=sign(x),f=smooth((z-.15)*3.5)
 const jaw=fall(y+.182,.234),lip=fall(y+.326,.161)
 const eyeHeight=y-.146-.265*(u-.316)
 const cheek=fall(u-.48,.18)*fall(y+.037,.179)*f
 const pad=fall(u-.279,.151)*jaw*f, arch=fall(u-.426,.19)*fall(eyeHeight-.088,.101)*f
 const orbital=fall(u-.315,.156)*fall(eyeHeight,.079)*f
 const hollow=fall(u-.311,.179)*fall(eyeHeight+.085,.052)*f
 const tear=fall(u-.225+.41*(y-.098),.037)*fall(y-.088,.089)*f
 const temple=fall(u-.58,.173)*fall(y-.285,.229)
 const mouth=smooth((u-.126)*3.72)*lip*smooth((z-.168)*3.1)
 const nose=smooth((z-.701)*1.87)
 q.x+=x*(.057*jaw*fall(z-.205,.611)+.048*temple)+d*(.006*pad+.014*cheek-.023*arch-.014*orbital)
 q.y+=.004*pad-.064*mouth-.032*arch-.027*cheek-.019*nose+.008*orbital
 q.z+=-.144*nose+.03*cheek-.024*pad+.048*arch-.027*hollow-.032*tear+.013*temple
 // Use a broad bridge between the canthi instead of an acute central ridge.
 q.z+=f*(.042*fall(u-.157,.069)-.054*fall(u,.103))*fall(y-.141,.223)
 q.z-=.051*fall(u-.088,.062)*fall(y+.163,.078)*smooth((z-.78)*5)
 q.z+=.067*fall(u,.24)*fall(y-.523,.123)*fall(z-.431,.182)
 q.y+=.046*fall(u,.234)*fall(y-.545,.123)*fall(z-.298,.155)
 q.z+=.062*fall(u-.617,.179)*fall(y+.228,.168)*fall(z-.208,.381)
 darken(c,.71*tear+.32*orbital+.23*fall(eyeHeight+.123,.022)*fall(u-.359,.115)*f)
}
const pinna=[
 [.001,-.154,0x211714],[.297,-.15,0x2a1e17],[.541,-.118,0x412a1d],
 [.673,-.04,0x735436],[.751,.018,0xae8357],[.824,.054,0xb4926c],
 [.91,.046,0x846143],[.997,-.003,0x5c3926],[1.01,-.061,0x482b20],
 [.834,-.147,0x76462b],[.55,-.228,0x924325],[.001,-.253,0x723f2d]]
function ear(q,c,index,d){
 const [r,z,col]=pinna[Math.floor(index/29)],a=(index%29)*PI/14
 const u=r*cos(a),v=r*sin(a)
 const root=smooth((-v-.12)*1.28),crest=smooth((v-.09)*1.16)
 const fold=fall(u-.263+.27*v,.149)*fall(v+.123,.527)
 const bowl=fall(u+.11,.476)*fall(v+.07,.541)
 const notch=fall(u-.828,.138)*fall(v+.341,.131)
 const x=.574+.233*u*(1-.083*crest)+.088*v-.085*root-.017*notch
 const y=.516+.322*v-.072*u-.019*u*u+.011*sin(3*a)*r+.016*d*v
 const depth=-.067-.128*v-.15*u+z+.067*fold-.029*bowl-.017*notch
 q.set(d*x,y,depth)
 c.setHex(col).multiplyScalar(1+.17*sin(a*4+.22*d)-.61*bowl+.31*fold)
}
function horn(q,c,i,uv,full){
 const last=full?78:25
 if(i>=(last+1)*49){
  q.x*=.937;q.y=.716+.926*(q.y-.716);q.z-=.091
  return
 }
 const t=Math.floor(i/49)/last*(full?1:.326)
 const a=(i%49)/48,angle=2*PI*a
 // Nonuniform keratin sheets intersect the main flutes at different pitches.
 const theta=angle+.247*t
 const wave=.031*cos(7*angle+2*t)+.014*sin(12*angle+t)+.017*sin(4*theta-4*t)
 let cut=0,ridge=0
 for(const [k,h] of [[.115,.019],[.207,.02],[.317,.016],[.478,.014],[.579,.016],[.745,.015]]){
  const p=t-k+.013*sin(2*angle+11*k)+.006*cos(5*angle+3*t)+.021*cos(angle-9*k)
  const strength=.57+.36*cos(theta+9*k)
  cut+=strength*fall(p,h*.6);ridge+=strength*fall(p+.016,h)
 }
 const width=(.205*(1-t)**.752+.0029)*(1+wave+.039*ridge-.047*cut)
 const cx=.027*sin(t*2.71)*t,cy=.483+.836*t-.125*fall(t,.189)
 const cz=.251-.422*t+.212*t*t-.031*sin(PI*t)-.038*fall(t,.177)
 const tilt=Math.atan((-.422+.424*t-.031*PI*cos(PI*t))/.836)
 q.set(cx+width*cos(angle),cy+.912*width*sin(angle)*sin(tilt),cz-.912*width*sin(angle)*cos(tilt))
 uv.setXY(i,a,t)
 c.setHex(0x42322d).lerp(tone.setHex(0x937553),smooth(t*1.121))
 c.lerp(tone.setHex(0xd6b680),.19*ridge+.146*smooth((t-.75)*4))
 c.multiplyScalar((1-.32*cut+.104*sin(theta*17+.38*sin(t*11))+.063*sin(theta*21+2*t)))
}
// Cast a +Z ray onto the deformed face rings to bury the outer rows of
// the eyelid into the actual orbital margin, independent of camera angle.
function support(g){
 const p=g.attributes.position.array,tri=[]
 for(let r=26;r<54;r++)for(let j=75;j<119;j++){
  const i=145*r+j
  for(const [a,b,c] of [[i,i+1,i+146],[i,i+146,i+145]]){
   const x=p[3*a],y=p[3*a+1],z=p[3*a+2]
   const X=p[3*b]-x,Y=p[3*b+1]-y,Z=p[3*b+2]-z
   const U=p[3*c]-x,V=p[3*c+1]-y,W=p[3*c+2]-z
   const det=X*V-Y*U
   if(abs(det)>1e-8)tri.push({x,y,z,X,Y,Z,U,V,W,det})
  }
 }
 return (px,py)=>{
  let depth=-10
  for(const t of tri){
   const dx=px-t.x,dy=py-t.y
   if(abs(dx)>.064||abs(dy)>.052)continue
   const u=(dx*t.V-dy*t.U)/t.det,v=(dy*t.X-dx*t.Y)/t.det
   if(u>=-.0001&&v>=-.0001&&u+v<=1.0001)depth=max(depth,t.z+u*t.Z+v*t.W)
  }
  return depth
 }
}
function lids(actor,main,wet,skin){
 const depth=support(main.geometry)
 const eye=actor.root.getObjectByName('狰 · 角膜').geometry.attributes.position
 for(const [d,start] of [[-1,0],[1,495]]){
  for(let j=0;j<=54;j++){
   const a=j*PI/27,u=cos(a),v=sin(a)
   const A=start+440+j,x=abs(eye.getX(A)),y=eye.getY(A),z=eye.getZ(A)
   const hood=max(0,v),lower=max(0,-v),tear=fall(u+1,.185)
   // Three existing layers bridge cornea, wet rim, tarsus and fur.
   function ring(m,base,r,dx,dz,c){
    const i=base+55*r+j,p=m.geometry.attributes
    const xx=x+u*dx*.92,yy=y+dx*(v+.195*u)
    const land=depth(xx,yy),ridge=z-.77*(xx-x)+dz
    const weight=smooth((dx-.012)/(.066-.023*tear))
    const zz=land<0?ridge:ridge+(land+(.024*hood+.012*lower)*(1-weight)-.018*weight-ridge)*weight
    p.position.setXYZ(i,d*xx,yy,zz)
    if(c){tone.setHex(c);p.color.setXYZ(i,tone.r,tone.g,tone.b)}
   }
   const upper=.014*hood+.002*lower+.001*tear
   const w=d<0?0:220,h=d<0?414:766,f=d<0?12853:13476
   ring(wet,w,0,-upper,.008+.018*hood,0x261816)
   ring(wet,w,1,-.42*upper,.009+.011*hood,0x472923)
   ring(wet,w,2,.003,.011+.009*hood,0x321c16)
   ring(wet,w,3,.007,.008+.005*hood,0x1a110f)
   ring(skin,h,0,.005,.008+.008*hood,0x1b110f)
   ring(skin,h,1,.012,.009+.01*hood,0x24140f)
   ring(skin,h,2,.023+.009*tear,.009+.009*hood,0x42241c)
   ring(skin,h,3,.042+.014*tear,-.042,0x301a14)
   ring(main,f,0,.011+.005*tear,.006+.008*hood,0x251712)
   ring(main,f,1,.024+.009*tear,.013+.016*hood,hood>.1?0x784327:0x804925)
   ring(main,f,2,.037+.012*tear,.009+.013*hood,hood>.1?0xb17c48:0xc28d5c)
   ring(main,f,3,.058+.017*tear,.002+.013*hood,hood>.1?0xc68443:0xd1a975)
   ring(main,f,4,.089+.017*tear,-.048,0x905433)
  }
 }
 for(const m of [wet,skin,main]){
  const g=m.geometry
  g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true
  g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox()
 }
}
export function refineHead(actor){
 if(done.has(actor))return actor
 const by=n=>actor.root.getObjectByName(n),skull=by('独角'),jaw=by('颔'),main=by('狰 · 颧弓、眼眶、吻部')
 const wet=skull.children.find(m=>m.material?.name==='wet'),skin=skull.children.find(m=>m.material?.name==='tissue'&&!m.userData.groom)
 if(main.geometry.attributes.position.count!==13751||wet.geometry.attributes.position.count!==2845)
  throw Error('Expected lab4 sculptZheng topology')
 edit(main,(q,c,i)=>{
  if(i<10005)face(q,c)
  if(i>=12505&&i<12853||i>=13128&&i<13476){
   const side=i<13128?-1:1
   ear(q,c,i-(side<0?12505:13128),side)
   main.geometry.attributes.coatRegion.setX(i,4)
  }
  if(i>=10005&&i<12505){q.z-=.15;q.y-=.141}
 })
 edit(wet,(q,c,i)=>{
  if(i<440)return
  // A rounded alar wing wraps into a recessed nares cavity. Both the
  // physical relief and the wetness mask use the same asymmetric arch.
  const j=i-440,u=j%65/32-1,v=Math.floor(j/65)/36,a=abs(u)
  const X=(a-.59)/.249,Y=(v-.527+.079*X-.055*X*X)/.174
  const R=sqrt(X*X+Y*Y)
  const hole=1-smooth((R-.52)/.5),rim=fall(R-1.065,.181)
  const groove=fall(a,.057)*smooth((v-.073)*2.09)
  const ala=fall(a-.727,.214)
  const width=.158-.049*v*v+.006*ala
  const x=u*width
  const y=-.083-.011*a*a-.006*fall(a,.21)-v*(.194-.105*a**1.71)+.011*ala
  const z=.957+.102*sin(.369+2.25*v)-.078*a*a+.022*ala
   -.071*hole+.011*rim-.023*groove-.157*fall(v,.123)-.123*a**6-.133*v**10
  q.set(x,y,z)
  c.setHex(0x8d5647).lerp(tone.setHex(0x492922),.13+.59*v+.21*a)
  c.multiplyScalar((1-.995*hole)*(1+.25*rim)*(1-.804*groove))
 })
 edit(skin,(q,c,i)=>{
  if(i>=634&&i<766||i>=986&&i<1118){
   const d=i<766?-1:1,j=i-(d<0?634:986)
   const col=30-3*Math.floor(j/12),t=col/30,a=2*PI*(j%12)/11
   const p=main.geometry.attributes.position,A=17*145+72+d*col
   const l=(.005+.005*sin(PI*t))*smooth((.96-t)*4),side=1.48*smooth((t-.46)*2.21)
   q.set(p.getX(A)+d*sin(side)*cos(a)*l,p.getY(A)+l*sin(a)+.008*fall(t,.135),p.getZ(A)+cos(side)*l*cos(a)-.025*t*t)
   c.setHex(0x2a1612)
  }else if(i<414||i>=1118)face(q,c)
 })
 for(const mesh of jaw.children)if(mesh.isMesh)edit(mesh,(q,c)=>{
  const f=smooth((q.z-.36)/.66)
  q.x*=1.149-.1*f
  q.y-=.029*f+.024*smooth((abs(q.x)-.122)*5)
  q.z-=.112*f
  if(mesh.material.name==='mane'){
   q.y-=.031*fall(q.z-.724,.234)*smooth((.091-q.y)*7)
   q.z+=.022*fall(q.y+.047,.145)*f
  }
 },mesh.material.name!=='mane')
 skull.traverse(m=>{
  if(!m.isMesh)return
  if(m.material.name==='horn')edit(m,(q,c,i,uv)=>horn(q,c,i,uv,m.geometry.attributes.position.count===3871))
  if(m.material.name==='enamel'&&m.parent===skull)edit(m,(q,c)=>face(q,c))
 })
 whiskers(by('狰 · 触须'),main)
 lids(actor,main,wet,skin)
 groomFace(actor,main)
 done.add(actor)
 return actor
}
