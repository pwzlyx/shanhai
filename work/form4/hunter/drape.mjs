// Garment panels stay on their original UVs. Coordinates in the cutting
// pattern and all seam, fold and clearance measurements here are mm.
import {Vector3} from 'three'
const {abs,sin,cos,exp,min,max,atan2,sign,hypot,PI}=Math
const peak=(x,w)=>exp(-(x*x)/(w*w))
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const width=(a,b,c,d,x)=>smooth(a,b,x)*smooth(d,c,x)
// A raised edge and its narrower trough share one centreline. Longitudinal
// tension flattens the ridge without moving the stitch or texture coordinates.
const flap=(x,w)=>peak(x,w)-.67*peak(x-w*1.04,w*.49)
const upper='连肩衣身',pants='袴'
const arm=/^(连掌手套|束袖|臂缚)/
const belt=/^(绛色束腰|鞶带|铜扣|铜钉|玉石|肩带|佩环|佩绳|青玉环|麻线|垂幅|交领|领缘)/
const panel=/^(袍|垂幅)/
const scarf=/^(绛帛|围领)/
const hide=/^(鞶带|肩带|麻线|束袖|臂缚|足履|绑腿|腿缠|连掌手套)/

// Undo the small rest yaw from the original sewing pattern. Apply the
// same map to the turned edges, piping and trim before skinning.
function flat(v){
 const x=1000*v.x,y=1000*v.y,z=1000*v.z
 let k=smooth(590,1540,y),a,b
 for(let j=0;j<2;j++){
  const q=k*.064,u=(x+16*sin(PI*k))/.941,h=z+13*k
  a=u*cos(q)-h*sin(q);b=u*sin(q)+h*cos(q)
  k=smooth(590,1540,y-.048*a*k)
 }
 return v.set(a,y-.048*a*k,b)
}
function drape(v){
 const {x,y,z}=v,k=smooth(590,1540,y),q=.064*k
 return v.set((.941*(x*cos(q)+z*sin(q))-16*sin(PI*k))*.001,(y+.048*x*k)*.001,(z*cos(q)-x*sin(q)-13*k)*.001)
}

// Derive a coordinated upper sleeve and back from the old continuous
// cloth support. Proximal cap, triceps, biceps and elbow have different
// axes and allowance. Never scale the sleeve about the centre of the body.
function shirt(v,c,i){
 const {x,y,z}=v,a=abs(x),side=sign(x),t=smooth(1480,1114,y)
 const X=198+67*t+8*peak(y-1315,108),Z=-33+44*t+(side>0?57:-108)*t*t
 const dx=a-X,dz=z-Z,r=hypot(dx,dz*.862),f=atan2(dx,dz*.862)
 const d=sin(f),front=cos(f)
 const sleeve=smooth(149+21*peak(y-1210,145),212,a)*width(1086,1139,1429,1470,y)
 const back=smooth(-32,-88,z)*smooth(202,138,a)*width(1096,1138,1426,1485,y)
 let fold=0,occlusion=0
 if(sleeve>0){
  const cap=peak(y-1375,59),arm=peak(y-1287,80),elbow=peak(y-1151,51)
  const h=y-1160+side*12+29*d+10*cos(2*f+.45)+12*front
  const k=y-1231+side*5-41*d+19*front+8*sin(2*f-.74)
  const nip=peak(y-1182,64)
  const gathers=6.1*flap(h,12)*nip+4.2*flap(h-31-11*d,13)*nip
    +4.9*flap(k,14)*peak(y-1220,80)*(1-.47*front)
    +3.7*flap(k-38-13*d,9)*peak(y-1244,58)
  // Off-centre bias folds taper from underarm and disappear into the cap.
  const raglan=y-1325+51*d-47*front+6*sin(4*f+side)
  const bias=5.2*flap(raglan,17)*arm+4.1*flap(raglan-27+24*d,11)*peak(y-1350,69)
    +3.1*sin(8*f+.017*y+side)*peak(y-1256,130)+1.4*sin(13*f-.009*y+side)*nip
  const ease=52+3*elbow+7*cap+1.5*arm+2.8*front*arm
  const fit=(ease-r)*min(.72,.64*arm+.61*elbow+.5*cap)
  fold=gathers+bias
  const push=sleeve*(fit+fold)*smooth(25,51,r)
  v.x+=side*(push*d-8*cap*sleeve-7*arm*sleeve)
  v.z+=push*front*1.13+(side<0?14:4)*sleeve*peak(y-1281,73)
  occlusion+=sleeve*(.21*peak(h-12,6)*nip+.17*peak(k-14,7)*arm)
 }
 if(back>0){
  // The sling bears diagonally from one shoulder blade to the opposite
  // hip. Cloth above that line is in shear, below it the slack fans to
  // the waist. Two differently loaded scapulae support the yoke.
  const sling=y-1286-1.196*x+.00034*x*x
  const clearance=smooth(29,66,abs(sling))
  const blade=peak(a-97+.27*(y-1379),49)*peak(y-1374-13*side,68)
  const fascia=8.4*blade-5.8*peak(x+2,26)*peak(y-1350,92)
  const tight=peak(sling,37)*width(1070,1160,1417,1456,y)
  const pull=y-1302+.51*x-.0017*x*x
  const tuck=y-1162-.275*x+.0013*x*x+6*sin(.032*x)
  const gather=x+.39*(y-1150)+5*sin(.023*y)
  const shear=9.5*flap(pull,16)*peak(x-86,78)+6.3*flap(pull-34-.18*x,12)*peak(x-114,55)
    +6.8*flap(sling+94-.22*x,17)*peak(x-78,83)+5.6*flap(sling-71-.39*x,20)*peak(x+62,69)
    +4.7*flap(y-1344-.39*x-.0018*x*x,12)*peak(x+91,70)
  const waist=(6.9*flap(tuck,15)+4.6*flap(tuck-36+.15*x,11))*peak(x-8,115)
   +peak(y-1160,73)*(4.8*flap(gather-38,13)+3.6*flap(gather-87,10)+4.8*flap(gather+42,14)
     +3.4*flap(gather+81,11)+1.26*sin(.22*gather))
  const seam=x+4*sin((y-1125)*.018)
  const centre=1.8*peak(abs(seam)-5,3.6)-1.5*peak(seam,2.6)
  const ridge=clearance*(shear+waist+centre)
  v.z-=back*(fascia*(1-.81*tight)+ridge-4.8*tight+5*peak(y-1172,60))
  fold+=back*ridge
  occlusion+=back*(.25*tight+.17*peak(seam,4)+.16*peak(tuck-16,8)*clearance)
 }
 // Stitched join from the collar towards the rear armhole. The broad
 // shoulder sustains tension across that seam, the lower back is free.
 const yoke=y-1471+.79*a+.0007*a*a+.09*x
 const shoulder=smooth(-32,-77,z)*width(64,96,173,215,a)
 v.z-=shoulder*(2.9*peak(yoke-5,5.1)-2.4*peak(yoke+2,3.9)+1.5*peak(yoke+8,5))
 occlusion+=shoulder*.34*peak(yoke+1,3.6)
 // The torso blouses slightly over the belt, leaving room to bend.
 const blouse=peak(y-1156,39)*smooth(166,141,a)
 const tuck=smooth(1138,1103,y)*smooth(178,152,a)
 v.x+=x*(.056*blouse-.075*tuck)
 v.z+=min(0,z+20)*(.038*blouse-.056*tuck)
 if(c){
  const bright=smooth(-3,7,fold)
  c.setXYZ(i,max(.18,c.getX(i)*(1-occlusion)),.11+bright*.63,.078+.37*bright+.18*peak(y-1165,53))
 }
}

function knee(v){
 const {x,y,z}=v,s=sign(x),w=width(393,419,568,664,y)
 if(!w)return
 // Compress along the outer seam of the bent leg. Leave a broad smooth
 // patch over the patella. Slanted folds end behind its two bony corners.
 const pz=s>0?-84:62
 const ax=135-.154*(y-470),az=pz+(s>0?23:17)-pz*smooth(479,740,y)+9
 const dx=abs(x)-ax,dz=z-az,f=atan2(dx,dz),d=sin(f),c=cos(f),r=hypot(dx,dz)
 const gather=peak(y-429,34),rear=smooth(.83,-.28,c)
 const q=y-469+24*d+5*sin(3*f+.3*s)+s*4
 const e=y-506-22*d-10*c
 const seam=2.1*peak(d-1,.019)
 const cut=60+3*peak(y-430,24)+12*smooth(506,616,y)+8*c**4+5*max(c,0)
 const tuck=rear*(4.3*flap(q,10)+4.8*flap(e,12)+2.3*flap(e-29+24*d,9))
 const pressure=peak(y-484,30)*(6*max(c,0)**7-6*max(-c,0)**4)
 const push=w*((cut-r)*(.42+.36*gather+.31*peak(y-491,37))+tuck+pressure+seam)
 v.x+=s*push*d;v.z+=push*c
}

function wrap(v,name){
 const {x,y,z}=v,theta=atan2(x,z+16)
 if(scarf.test(name)){
  const rear=smooth(25,-126,z),edge=smooth(55,153,hypot(x,z+16))
  const pull=y-1471+12*sin(2*theta+.9)+8*cos(5*theta)+17*sin(theta)
  const p=3.4*flap(pull,9)+2.8*flap(pull-25-7*cos(3*theta),7)+3*sin(7*theta+.023*y)
  v.y+=edge*(p+8*sin(3*theta-.87)+5*cos(6*theta+1.2)-9*rear)
  v.x+=edge*sin(theta)*(p-5)
  v.z+=edge*cos(theta)*(p-5*rear)
 }
 if(panel.test(name)){
  const r=hypot(x,z+12),side=2*smooth(-65,65,z)-1
  const t=smooth(992,586,y),q=x+.24*(y-850)*side+6*sin(.021*y+side)
  const h=y-895+.36*x+8*sin(.028*x)
  const diagonal=y-807-.51*x+.0015*x*x
  const crease=7*flap(q-44,13)+6.8*flap(q+77,12)+6*flap(q+137,14)
    +8*flap(h,16)*peak(x-84,84)+4*flap(h+46,12)*peak(x-119,66)
    +smooth(-20,-152,z)*(8.8*flap(diagonal,16)+5*flap(diagonal+44+.21*x,12))*peak(x+107,68)
  const free=smooth(987,921,y)
  const p=free*(crease+2.6*sin(8*theta+.024*y)+1.3*sin(19*theta-.011*y))
  v.x+=sin(theta)*p-12*t*t
  v.z+=cos(theta)*p-5*t*side
  v.y+=t*t*(11*sin(5*theta+1.4)+7*cos(8*theta-.7)+5*cos(12*theta))
  if(r>118&&y>941){
   const tuck=smooth(118,158,r)*smooth(941,982,y)*smooth(1061,1011,y)
   v.x-=sin(theta)*tuck*10;v.z-=cos(theta)*tuck*13
  }
 }
 if(belt.test(name)||name===upper){
  const waist=smooth(894,995,y)*smooth(1232,1102,y)*(name===upper?smooth(211,132,abs(x)):1)
  v.y+=waist*(5.6*sin(theta+.48)+4.5*sin(3*theta-.1)-.084*(y-1047))
  if(name==='绛色束腰'){
   const crease=2.9*flap(y-990+9*sin(2*theta)-7*sin(3*theta+.4),7)
   v.z+=cos(theta)*crease;v.x+=sin(theta)*crease
  }
  if(name.startsWith('肩带')&&z<-65){
   v.z+=width(1074,1159,1319,1362,y)*(8-2*sin(.027*y))-3*peak(y-1381,32)
  }
 }
 // Waist layers use the same cinch. Preserve front projection for the
 // clasp while drawing the broad sides in towards the oblique muscles.
 if(belt.test(name)||panel.test(name)){
  const tight=width(861,973,1107,1196,y)
  v.x*=1-.104*tight
  v.z*=1-.046*tight
 }
 if(arm.test(name)){
  const s=sign(x),t=smooth(878,1136,y),u=width(857,930,1086,1143,y)
  const dx=abs(x)-263-4*sin(PI*t),dz=z-118+105*t-(s>0?57:-108)
  const f=atan2(dx,dz),crease=peak(y-940,57)*2.4*flap(y-932+11*cos(f+1.3),9)
  const palm=smooth(884,804,y),roll=palm*(s>0?.13:.255)
  v.x+=s*(u*(-.10*dx+crease*sin(f))+palm*8+dx*(cos(roll)-1)+dz*sin(roll))
  v.z+=u*(-.09*dz+crease*cos(f))+dz*(cos(roll)-1)-dx*sin(roll)
 }
}

// The old spline turns back through itself between the end rows of
// the belt and behind the scarf. Register these strips on a monotone
// longitudinal coordinate. The other coordinate (height of the fold)
// and both stitched edges stay fixed. No indices or UVs are changed.
function unfold(g,collar){
 const {position:p,uv}=g.attributes
 let stride=1
 while(stride<p.count&&uv.getY(stride)===uv.getY(0))stride++
 const count=p.count/stride
 if(!Number.isInteger(count)||count<2)throw Error('Invalid cloth strip')
 const along=new Float64Array(count),goal=new Float64Array(count)
 const v=new Vector3()
 for(let i=0;i<stride;i++){
  for(let j=0;j<count;j++){
   flat(v.fromBufferAttribute(p,j*stride+i))
   along[j]=collar?hypot(v.x,v.z+16)-v.y:v.y
  }
  const span=along[count-1]-along[0],gap=.41*span/(count-1)
  if(!(gap>0))throw Error('Inverted sewing direction')
  goal.set(along)
  for(let j=1;j<count-1;j++)goal[j]=max(goal[j],goal[j-1]+gap)
  for(let j=count-2;j>0;j--)goal[j]=min(goal[j],goal[j+1]-gap)
  for(let pass=0;pass<4;pass++){
   for(let j=1;j<count-1;j++)goal[j]=.5*goal[j]+.25*(goal[j-1]+goal[j+1])
  }
  for(let j=1;j<count-1;j++){
   const k=j*stride+i,delta=goal[j]-along[j]
   flat(v.fromBufferAttribute(p,k))
   if(collar){
    const a=atan2(v.x,v.z+16)
    v.y-=delta*.5;v.x+=sin(a)*delta*.5;v.z+=cos(a)*delta*.5
   }else v.y+=delta
   drape(v)
   p.setXYZ(k,v.x,v.y,v.z)
  }
 }
}

export function tailor(model){
 const v=new Vector3()
 for(const m of model.children){
  if(!m.isMesh)continue
  const {name,geometry:g}=m
  if(![upper,pants].includes(name)&&![arm,scarf,belt,panel,hide].some(r=>r.test(name)))continue
  if(name===upper||name.startsWith('袍 · ')||name===pants){
   m.material=m.material.clone()
   m.material.userData.spec.wear=name===pants?.35:.49
   m.material.userData.spec.wet=.15
   m.material.normalScale.multiplyScalar(1.18)
  }else if(hide.test(name)&&m.material.userData.stock==='hide'){
   m.material=m.material.clone()
   m.material.clearcoat*=.44
   m.material.roughness=1
   m.material.userData.spec.wear=.57
  }
  m.updateMatrix()
  const inv=m.matrix.clone().invert()
  const {position:p,color:c}=g.attributes
  for(let i=0;i<p.count;i++){
   flat(v.fromBufferAttribute(p,i).applyMatrix4(m.matrix))
   if(name===upper)shirt(v,c,i)
   if(name===pants)knee(v)
   wrap(v,name)
   drape(v).applyMatrix4(inv)
   p.setXYZ(i,v.x,v.y,v.z)
  }
  if(name==='绛帛 · 围领'||name==='鞶带')unfold(g,name==='绛帛 · 围领')
  p.needsUpdate=true
  g.computeVertexNormals()
 }
}

// Pose-dependent compression is evaluated from binding coordinates every
// time. Keep the leg, torso, and forearm regions used by the common rig.
export function clothBinding(m,binding,part){
 const apply=binding(m.geometry,m.matrixWorld.clone(),null,part)
 const top=m.name===upper,leg=m.name===pants,skirt=panel.test(m.name)
 if(!top&&!leg&&!skirt)return apply
 return (state,pose)=>apply({warp(v,region){
  const {x,y,z}=v
  const h=1000*y,a=abs(x)*1000,s=sign(x)
  if(skirt){
   // Front cloth rides up over the advanced knee, while the long back
   // panel trails the rear thigh. Hem, facing and outer trim move as one.
   const free=pose*smooth(928,578,h)
   const leading=smooth(-.014,.116,z)*smooth(.066,-.16,x)
   const trail=smooth(-.038,-.125,z)*smooth(-.11,.131,x)
   v.y+=free*(.022*leading-.014*trail)
   v.z+=free*(.015*leading-.018*trail)
  }else if(leg){
   const d=(a-125)/72,back=smooth(9,-56,z*1000-(s===1?-61:79))
   v.z-=.0048*pose*back*flap(h-480-28*d-5*s,11)
  }else{
   if(h<1320&&a>173){
    const dz=1000*z-(s>0?44:-94),d=(a-237)/63
    const push=.0047*pose*flap(h-1171+21*d+s*9,12)*smooth(-12,52,dz)*smooth(173,221,a)
    v.z+=push
   }
   // Forward lean lengthens the fabric over the scapulae, leaving a
   // diagonal line of slack where the sling meets the lumbar region.
   const shear=pose*width(1094,1152,1345,1438,h)*smooth(-.056,-.132,z)*smooth(178,134,a)
   const pull=h-1280-1260*x
   v.z-=.0058*shear*(flap(pull+78,14)+.76*flap(pull-85,18))
  }
  return state.warp(v,region)
 }})
}
