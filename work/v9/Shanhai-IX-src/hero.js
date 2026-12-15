import {buildTrainingBody} from './training-body.js'
import {buildDuanyue} from './duanyue-model.js'
import {makeBiped} from './biped.js'
import {animateBiped} from './humanoid.js'
import {greatsword} from './greatsword.js'
import {createClothUpdater} from './cloth.js'
import * as T from 'three'

// +Z forward. Stacked iron lamellae, coarse hemp, dyed hide, wool and aged steel.
export function makeHero({profile,weapon=greatsword,buildWeapon=buildDuanyue}={}){
 const {sin,cos,PI:pi,min,max,sqrt,abs,floor}=Math,tau=2*pi
 const V=(...p)=>new T.Vector3(...p),clamp=n=>min(1,max(0,n)),mix=(a,b,f)=>a+(b-a)*f,ease=t=>(t=clamp(t),t*t*(3-2*t))
 // Preserve the reference mesh sequence for knots, nicks and fringe.
 let seed=761266727
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),r=(a,b)=>mix(a,b,rand()),pick=a=>a[floor(rand()*a.length)]
 const ink=0x181b1d,cloth=0x323941,grey=0x545654,bronze=0xb18b5b,brass=0xe0c18c,leather=0x482c22,black=0x160f0c,hilt=0x74513d,silver=0x9da6af,red=0x813025,oxblood=0x451d1a
 const rig=makeBiped(profile)
 const {body,torso,head,limbs,sockets:{weapon:sword,gourd}}=rig
 // The seeds for mesh details and for painting are independent. Never regenerate
 // a binding knot, blade nick or loose lock because of a different texel count.
 let paintSeed=3230171
 const noise=()=>((paintSeed=Math.imul(1664525,paintSeed)+1013904223>>>0)/4294967296)
 const grain=Float32Array.from({length:65536},noise),fract=t=>t-floor(t)
 function field(u,v){
  let x=floor(u),y=floor(v),a=x&255,b=(x+1)&255,c=(y&255)*256,d=((y+1)&255)*256
  const f=ease(u-x)
  return mix(mix(grain[c+a],grain[c+b],f),mix(grain[d+a],grain[d+b],f),ease(v-y))
 }
 const lineMask=(x,w)=>1-ease(abs(x)/w),repeat=x=>fract(x+.5)-.5
 // Painted linear tint, relief and packed roughness/metallic. Mipmaps keep the
 // weave from sparkling as the camera pulls away. Non-tiling panels have a hem.
 function surface(name,w,h,depth,paint,metal=false,panel=false,boost=2){
  const rgb=new Uint8ClampedArray(w*h*4),orm=new Uint8ClampedArray(w*h*4),normal=new Uint8ClampedArray(w*h*4),relief=new Float32Array(w*h)
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
   let u=(x+.5)/w,v=(y+.5)/h
   const a=field(x*.034,y*.028),b=field(x*.115,y*.11),c=field(x*.392,y*.362)
   const [r,g,b1,z,rgh,m=0,alpha=1]=paint(u,v,a,b,c,noise(),k)
   let p=k*4
   rgb[p]=r*255/boost;rgb[p+1]=g*255/boost;rgb[p+2]=b1*255/boost;rgb[p+3]=alpha*255
   orm[p]=orm[p+3]=255;orm[p+1]=rgh*255;orm[p+2]=m*255;relief[k]=z
  }
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
   let a=(relief[k-(x?1:0)]-relief[k+(x<w-1?1:0)])*depth,b=(relief[k-(y?w:0)]-relief[k+(y<h-1?w:0)])*depth
   const d=127/sqrt(a*a+b*b+1),p=k*4
   normal[p]=128+a*d;normal[p+1]=128+b*d;normal[p+2]=128+d;normal[p+3]=255
  }
  function tex(buffer){
   const t=new T.DataTexture(new Uint8Array(buffer.buffer),w,h)
   t.name='Hunter/'+name
   t.wrapS=t.wrapT=panel?T.ClampToEdgeWrapping:T.RepeatWrapping
   t.generateMipmaps=true;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;t.needsUpdate=true
   return t
  }
  const roughnessMap=tex(orm)
  const m=new T.MeshStandardMaterial({name,vertexColors:true,side:T.DoubleSide,roughness:1,metalness:metal?1:0,
   map:tex(rgb),normalMap:tex(normal),roughnessMap,metalnessMap:metal?roughnessMap:null})
  m.color.setRGB(boost,boost,boost)
  if(metal)m.userData.metal=true
  return m
 }
 // Fine cracks follow the pull of the shoulder straps. The high points
 // are paler and smoother than the creases where the dye has settled.
 const hide=surface('Tanned hide',256,256,1.18,(u,v,a,b,c,n)=>{
  const fissure=lineMask(b-.48+.21*(a-.5),.104),crease=lineMask(field(u*7,v*19+a*2)-.46,.061)
  const polish=ease((a+.49*b-.69)*2.6),f=(.35+.44*a+.35*b+.41*c+.36*n)*(1-.41*fissure-.36*crease)
  return [f*1.08,f*(.93+.48*polish),f*(.86+.48*polish),.14*c+.22*b+.23*a-.12*fissure-.19*crease+.06*n,.78-.29*polish+.13*(c-.5)]
 })
 const harness=surface('Saddle stitches',128,256,1.46,(u,v,a,b,c,n)=>{
  const x=min(u,1-u),y=repeat(v*12+.09*a),d=x-.174-.027*y
  const twine=lineMask(d,.03)*lineMask(y,.49),hole=lineMask(d,.055)*lineMask(abs(y)-.31,.19)
  const seam=lineMask(x-.12,.018),crack=lineMask(field(u*7,v*17+a*2)-.46,.053)
  const f=(.38+.66*a+.34*b+.33*n+.28*c)*(1-.53*crack-.73*hole-.52*seam)*(.5+.5*ease(x*7))
  return [f*1.14+twine*4,f*.94+twine*4,f*.82+twine*3,.16*b+.18*c+.08*n+.37*twine-.29*hole-.21*seam-.13*crack,.66-.23*a+.17*twine]
 },false,false,4)
 // Narrow tipped tufts with lengthwise highlights and a recessed root.
 const hair=surface('Guard hairs',128,128,.88,(u,v,a,b,c,n)=>{
  const strand=field(u*79+.72*a,v*3),f=.26+.88*strand+.28*b+.37*n
  return [f,.98*f,.95*f,strand*.38+.09*b+.04*n,.78-.28*strand]
 })
 // Prepaint the occlusion under the brim, sockets and scarf. Mapping in local
 // XY keeps the brows aligned with the eyes when the head turns.
 const face=surface('Under the brim',256,128,1.16,(u,v,a,b,c,n)=>{
  const x=abs(u-.5)*.206,y=.02+.1*v
  const brow=lineMask(x-.048,.043)*lineMask(y-.075-(x-.04)*.23,.014)
  const socket=lineMask(x-.046,.032)*lineMask(y-.065-(x-.04)*.12,.021)
  const bridge=lineMask(x,.016)*lineMask(y-.049,.04),sleep=lineMask(y-.056-(x-.04)*.13,.003)*lineMask(x-.046,.022)
  const f=(.4+.2*a+.08*b+.11*c+.14*n)*(.39+.61*ease(v*4))*(1-.85*ease((v-.49)*2.35))*(1-.63*socket-.33*sleep)*(1-.76*brow)*(.8+.54*bridge)
  return [f,f*.95,f*.94,.018*n+.027*c+1.6*bridge-1.2*socket-.17*sleep,.81-.21*bridge]
 },false,true)
 const eye=surface('Amber eyes',64,32,.28,(u,v)=>{
  const x=abs(u-.5),d=sqrt(x*x+(v-.5)**2*.05)
  const lid=ease(min(v,1-v)*3.2),iris=ease((.178-d)*47),pupil=ease((.097-d)*99)
  const glint=lineMask(u-.436,.037)*lineMask(v-.64,.105)
  const f=(.163-.076*iris-.069*pupil)*lid
  return [f+glint,f*(1-.54*iris)+glint,f*(1-.78*iris)+glint,0,.35]
 },false,true,1)
 // The water-darkened collar has a dense, opaque base. Successive rows
 // of tapered locks follow a common grain rather than a radial spray.
 const pelt=surface('Tipped undercoat',64,64,.56,(u,v,a,b,c,n)=>{
  const strand=field(u*19+.36*a,v*1.8),root=.57+.57*ease(v)
  const f=(.26+.86*strand+.26*n+.22*b)*root
  const density=field(u*25+.19*a,v*2.1)+.16*b
  return [f,f*.98,f*.97,.37*strand+.057*n,.82-.19*strand,0,density>.24+.33*v?1:0]
 },false,true)
 pelt.alphaTest=.44
 const nap=surface('Overlapping fur',128,128,.82,(u,v,a,b,c,n)=>{
  const tuft=field(u*24+a*1.45,v*3),strand=field(u*72+a*3.4,v*5)
  const f=(.14+.64*tuft+.44*strand+.22*n+.33*b)*(.56+.6*a)
  return [f,f*.96,f*.9,.31*tuft+.17*strand+.08*n,.71+.14*n]
 })
 const wicker=surface('Split bamboo',256,512,1.31,(u,v,a,b,c,n)=>{
  const x=14*u+.092*(b-.5)+.11*sin(14*v),y=33*v+.21*(a-.5)+.07*(b-.5)
  const dx=fract(x),dy=fract(y),warp=((floor(x)+floor(y))&1)!==0
  const cross=warp?dx:dy,along=warp?dy:dx
  const edge=ease(min(cross,1-cross)*7),bend=sin(pi*along),arch=sin(pi*cross)
  const fibre=warp?field(x*10,v*6):field(y*10,u*5)
  const gap=ease(min(dx,1-dx)*10)*ease(min(dy,1-dy)*10)
  const wash=field(u*3-.17*b,3*v+.05*c)
  const wet=ease((v-.78+.33*(wash-.5)+.19*(b-.5))/.21)+.41*ease((.09-v)*14)
  const rib=lineMask(repeat(u*2),.04)+lineMask((v-.637),.019)+lineMask(v-.18,.026)
  const cane=warp?field(floor(x)*12,.77*v):field(u*1.52,floor(y)*4)
  const f=(.09+.91*edge)*(.64+.33*bend+.11*gap)*(.31+.58*fibre+.62*a+.48*n+.2*c)*(warp?1.18:.82)*(.56+.64*cane)*(1-.58*wet)*(1-.51*rib)*(.72+.4*wash)
  return [f,f*(1.04+.16*b),f*(1+.36*a+.26*wet),.44*edge+.23*arch+.43*bend+.12*fibre+.07*c+.04*n,.83-.32*wet-.15*fibre]
 })
 const steel=surface('Forged scales',256,256,1.36,(u,v,a,b,c,n)=>{
  const grit=field(u*2+v*3,v*87),pits=ease((.26-c)*6)*ease((.52-b)*5)
  const scratch=lineMask(field(u*1.5,v*21-u*9)-.53,.049)*ease(2*a-.35)
  const patina=ease((a+.5*b-.86)*3.3),f=.39+.49*b+.41*grit+.39*a+.26*n+scratch*.58-.33*pits
  return [f*(1-.38*patina),f*(.99+.13*patina),f*(1.02+.13*patina),.11*c+.11*b+.12*grit-.15*pits-.097*scratch+.053*n,.32+.13*b+.085*c+.20*patina-.11*scratch,.68-.38*patina+.15*scratch]
 },true)
 const edge=steel.clone();edge.roughness=.71;edge.metalness=.68
 // Lamellar plate atlas: each tile has its own dark overlapping top, worn
 // rolled rim, rivet seats and traces of verdigris below the leather laces.
 const scales=surface('Blue iron lamellae',512,256,1.49,(u,v,a,b,c,n)=>{
  u=fract(u*4);v=fract(v*2)
  const d=min(u,1-u,1-v),lip=ease((.089-d)*16),occlusion=.33+.67*ease(v*2.06)
  const seat=lineMask(abs(u-.5)-.24,.12)*lineMask(v-.28,.25)
  const pits=ease((.34-c)*7)*ease((.53-b)*5),grit=field(u*4+v,v*51)
  const scuff=lineMask(field(u*2,v*5+u*3)-.43,.043)*ease(2*b-.52)
  const patina=ease((a+.41*b+.17*seat-.83)*4.1),polish=lip*(.67+.39*b)+scuff*.44
  // Rolled highlights end at a darkened shoulder. Leather laces leave
  // narrow oxide streaks in the low spots beneath each fixing.
  const rim=lineMask(d-.089,.024),cut=lineMask(d-.124,.018)
  const weep=lineMask(abs(u-.5)-.24+.045*(a-.5),.094)*lineMask(v-.55,.42)*(.47+.53*b)
  const rust=clamp(patina*(.39*weep+.45*seat+.51*pits+.22*cut)+.17*weep)
  const f=(.31+.32*b+.13*grit+.37*a+.16*n+polish*.99-.2*pits+.26*rim-.38*cut)*occlusion*(1-.6*seat)
  return [f*(.86-.24*patina+.27*lip+.61*rust),f*(1.01+.08*patina-.28*rust),f*(1.12-.21*lip-.73*rust),.39*sin(u*pi)+.31*sin(v*pi)-.36*lip-.16*seat+.08*c+.08*b+.06*grit-.09*pits-.075*scuff+.04*n-.11*cut,.34+.13*b+.16*patina-.12*polish+.12*rust,.71-.25*patina+.16*lip-.34*rust]
 },true)
 function weave(x,y){
  const f=cos(tau*x),g=cos(tau*y)
  return .25*(f+g)+.5*max(f,g)+.24*cos(pi*x)*cos(pi*y)
 }
 const hemp=surface('Coarse ramie',256,256,.65,(u,v,a,b,c,n)=>{
  const thread=weave(u*53+.14*a,v*52+.14*b),fold=sin(tau*(v*4+a*.42+u*.8))
  const f=.43+.37*b+.21*c+.32*n+.44*a+.49*thread+.17*fold
  return [f*.88,f,f*1.08,.17*thread+.35*a+.08*n+.26*fold,.79+.15*c]
 })
 // Draw a scrolling cloud in thread, with a curl inside each rounded lobe.
 // Distance rasterization keeps the lines continuous as the cloth wrinkles.
 const W=384,H=512,embroidery=new Float32Array(W*H)
 function stitch(x,y,w){
  for(let j=max(0,floor(y-w));j<=min(H-1,y+w);j++)
   for(let i=max(0,floor(x-w));i<=min(W-1,x+w);i++){
    const k=j*W+i
    embroidery[k]=max(embroidery[k],ease(1-((i-x)**2+(j-y)**2)/(w*w)))
   }
 }
 function scroll(x,y,s,d){
  function stroke(ax,ay,bx,by,cx,cy,dx,dy,w0,w1){
   for(let i=0;i<=200;i++){
    const t=i*.005,k=1-t
    const cubic=(a,b,c,e)=>a*k*k*k+3*b*k*k*t+3*c*k*t*t+e*t*t*t
    stitch(x+s*d*cubic(ax,bx,cx,dx),y+s*cubic(ay,by,cy,dy),s*mix(w0,w1,t))
   }
  }
  stroke(-123,93,-66,34,39,70,54,3,1,7)
  stroke(54,3,70,-63,-28,-69,-20,-14,7,4)
  stroke(-20,-14,-14,25,39,1,13,-15,4,2)
  stroke(13,-15,3,-22,-3,-4,11,-7,2,5)
  stroke(-17,-31,-57,-49,-91,-2,-61,16,4,3)
  stroke(-61,16,-42,28,-29,0,-48,-1,3,5)
  stroke(-94,55,-56,19,-23,53,8,16,1,4)
  stroke(8,16,-14,37,-53,18,-69,37,2,1)
  stroke(-87,31,-109,-2,-55,-73,-17,-50,2,1)
  stroke(34,-61,91,-39,56,35,106,30,1,4)
  stroke(106,30,138,26,118,-18,101,-2,4,2)
  stroke(101,-2,88,12,119,19,107,6,2,4)
  stroke(22,56,60,13,96,77,129,38,1,6)
  stroke(45,60,96,39,99,96,153,28,1,3)
  stroke(153,28,175,-7,129,-50,64,-43,3,1)
  stroke(-119,104,-79,74,-6,68,24,82,4,1)
 }
 scroll(168,137,.97,1);scroll(220,301,.94,-1);scroll(128,430,.7,1)
 const brocade=surface('Cloud brocade',W,H,1.17,(u,v,a,b,c,n,k)=>{
  const x=min(u,1-u),d=min(x,(1-v)*1.35),hems=1-ease((d-.056)*124)
  const thread=weave(u*84+.11*a,v*112+.15*b),fold=sin(tau*(u*7+.32*a+.27*v))
  const soaked=field(8*u+1.7*b,2*v+.47*a)
  const stain=ease((v+.19*(soaked-.5)+.16*(b-.5)+.08*(n-.5)-.75)*5.9)
  const inlay=(lineMask(d-.018,.007)+lineMask(d-.048,.006)+lineMask(d-.081,.004))
  const knots=lineMask(d-.032,.014)*lineMask(repeat((x<(1-v)*1.35?v*52:u*36)),.34)
  const couch=lineMask(d-.097,.005)*lineMask(repeat(x<(1-v)*1.35?v*64:u*48),.36)
  const cloudThread=embroidery[k]*.82+couch*.81
  const gold=(inlay+.87*knots+cloudThread)*(1-.86*stain)*(.22+.56*b+.26*n+.21*a)
  const f=(.41+.33*a+.29*b+.27*c+.33*n+.26*thread+.21*fold)*(1-.41*stain)*(.5+.5*ease(v*6))
  return [f*(.84+hems*.75+gold*4.04+stain*.51),f*(1.05-.16*hems+gold*2.48+stain*.08),f*(1.14-.42*hems+gold*.86-.31*stain),.15*thread+.3*a+.15*fold+.13*gold-.16*lineMask(d-.062,.009)+.06*n,.9-.22*gold+.06*b-.33*stain,0,x+.008>max(0,v-.87)*.21*field(u*102,v*3)&&v<.954+.046*field(u*158,v*3)?1:0]
 },false,true,6)
 brocade.alphaTest=.48
 const scarf=surface('Sun-bleached vermilion',128,512,.97,(u,v,a,b,c,n)=>{
  const x=min(u,1-u),grain=field(u*106,v*9),thread=weave(u*28,v*122)
  const band=lineMask(x-.067,.021)+.69*lineMask(x-.118,.012)
  const fold=cos(tau*(u*3+.24*a+.6*v)),fray=ease((v-.68)*3.7),rub=fray+.3*a+.21*grain
  const f=(.45+.43*a+.21*b+.29*n+.15*thread+.21*grain+.24*fold)*(1-.39*fray)
  // Faded silk running stitches, a narrow woven chevron and a folded welt.
  const loose=field(u*99,v*2),welt=lineMask(x-.094,.021)
  const zig=lineMask(x-.154-.052*abs(repeat(v*44)*2),.021)
  const stitch=lineMask(x-.049,.016)*lineMask(repeat(v*72),.41)
  const trim=(band*.65+zig*.45+stitch*.94)*(.25+.61*grain+.37*b)*(.96-.62*fray)
  const base=f*(1-.44*welt)
  return [base*(.97+.62*trim),base*(.73+.67*rub+4.6*trim),base*(.72+.58*rub+2.12*trim),.13*thread+.27*a+.17*grain+.28*fold+.17*trim-.097*welt,.66+.14*b-.12*fold-.18*trim,0,x>.042*loose+.067*fray*loose&&v<.867+.149*loose?1:0]
 },false,true,4)
 scarf.alphaTest=.46
 // Batch per articulated part. Optional smooth normals at the folded seams.
 let ps=[],cs=[],uv=[],ns=[],ids=[],swordParts=false
 const shade=new T.Color(),cache=new Map()
 function tone(k,f=1){shade.set(k).multiplyScalar(f);return shade.getHex()}
 function point(v,k,u,w,n,f=1){
  if(!cache.has(k))cache.set(k,new T.Color(k))
  const c=cache.get(k)
  ps.push(...v);cs.push(c.r*f,c.g*f,c.b*f);uv.push(u??(v[0]+v[2]*.83)*1.65,w??(v[1]+v[2]*.37)*1.65);ns.push(...(n||[0,0,0]))
  return ps.length/3-1
 }
 function tri(a,b,c,k,na,nb,nc){ids.push(point(a,k,null,null,na),point(b,k,null,null,nb),point(c,k,null,null,nc))}
 function quad(a,b,c,d,k){let i=point(a,k);point(b,k);point(c,k);point(d,k);ids.push(i,i+1,i+2,i,i+2,i+3)}
 function patch(a,b,c,d,k,l,t,r,bottom,bright=1){
  const i=point(a,k,l,t,null,bright);point(b,k,r,t,null,bright);point(c,k,r,bottom,null,bright);point(d,k,l,bottom,null,bright)
  ids.push(i,i+1,i+2,i,i+2,i+3)
 }
 function bake(parent,mat=hemp){
  const g=new T.BufferGeometry()
  for(const [tag,list,sz] of [['position',ps,3],['color',cs,3],['uv',uv,2]])g.setAttribute(tag,new T.Float32BufferAttribute(list,sz))
  g.setIndex(ids);g.computeVertexNormals()
  const normal=g.getAttribute('normal')
  for(let j=0;j<ns.length;j+=3)if(abs(ns[j])+abs(ns[j+1])+abs(ns[j+2])>.1)normal.setXYZ(j/3,ns[j],ns[j+1],ns[j+2])
  const mesh=new T.Mesh(g,mat);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);ps=[];cs=[];uv=[];ns=[];ids=[];return mesh
 }
 // Ring rows are [y, x-radius, z-radius, colour, offset-x, offset-z].
 function lathe(rows,n=20,fold=0){
  let last
  for(let j=0;j<rows.length;j++){
   let [y,rx,rz,k,x=0,z=0]=rows[j],ring=[]
   for(let i=0;i<=n;i++){
    const a=i/n*tau,h=1+fold*(sin(7*a+2*y)+.53*cos(11*a-2*y)+.36*sin(17*a+6*y))
    ring.push([x+rx*sin(a)*h,y+fold*.035*sin(8*a+5*y),z+rz*cos(a)*h])
   }
   if(last){
    const prev=rows[j-1],dy=y-prev[0],dr=(rx+rz-prev[1]-prev[2])/2
    for(let i=0;i<=n;i++){
     const a=i*tau/n,nn=V(sin(a)*dy,-dr,cos(a)*dy).normalize().toArray()
     const col=Array.isArray(k)?k[i%k.length]:k,f=1+fold*(sin(7*a+3*y)*2.15+cos(11*a)*1.32)
     const sx=swordParts?2:n>26?4:2,sy=swordParts?2:3.7
     let l=point(last[i],col,i/n*sx,prev[0]*sy,nn,f),m=point(ring[i],col,i/n*sx,y*sy,nn,f)
     if(i)ids.push(l-2,l,m,l-2,m,m-2)
    }
   }
   last=ring
  }
 }
 function band(y,rx,rz,h,k,n=20,x=0,z=0){lathe([[y,rx,rz,0,x,z],[y+h,rx,rz,k,x,z]],n)}
 function rod(a,b,r0,k,r1=r0,n=5){
  const A=V(...a),B=V(...b),w=B.clone().sub(A).normalize(),u=w.clone().cross(abs(w.y)>.92?V(0,0,1):V(0,1,0)).normalize(),v=w.clone().cross(u)
  const len=A.distanceTo(B)
  for(let i=0;i<=n;i++){
   const t=i*tau/n,N=u.clone().multiplyScalar(cos(t)).addScaledVector(v,sin(t)),q=N.toArray()
   const rodU=swordParts?null:i/n*max(.061,r0*20)
   const a=point(A.clone().addScaledVector(N,r0).toArray(),k,rodU,swordParts?null:0,q),b=point(B.clone().addScaledVector(N,r1).toArray(),k,rodU,swordParts?null:len*3.7,q)
   if(i)ids.push(a-2,a,b,a-2,b,b-2)
  }
 }
 function line(points,w,k,n=4){for(let j=1;j<points.length;j++)rod(points[j-1],points[j],w,k,w,n)}
 function cord(a,b,sag,w,k,n=6){
  const l=[]
  for(let j=0;j<=n;j++){let u=j/n;l.push([mix(a[0],b[0],u),mix(a[1],b[1],u)-sin(u*pi)*sag,mix(a[2],b[2],u)])}
  line(l,w,k)
 }
 function ell(x,y,z,rx,h,d,k,n=12,m=8){
  const rows=[];for(let a=0;a<=m;a++){let q=-pi/2+a*pi/m;rows.push([y+h*sin(q),rx*cos(q),d*cos(q),k,x,z])}
  lathe(rows,n)
 }
 function rivet(p,n,r,k){
  const a=V(...p),d=V(...n).normalize()
  rod(a.toArray(),a.addScaledVector(d,.68*r).toArray(),r,k,r*.56)
  rod(a.toArray(),a.addScaledVector(d,.11*r).toArray(),r*.57,brass,0)
 }
 // Broad iron cuirass and stitched undertunic.
 lathe([[-.14,.227,.147],[.018,.177,.138,ink],[.188,.187,.144,cloth],[.325,.238,.176,grey],[.482,.241,.152,cloth],[.564,.117,.096,ink],[.596,.093,.092,ink],[.649,.085,.083,0x6c4533]],36,.035)
 lathe([[.021,.187,.165],[.1,.191,.17,red],[.121,.197,.161,oxblood],[.148,.18,.158,red]],36,.02)
 bake(torso)
 // Iron scales secured in alternating rows with burnished edges and cord loops.
 function plates(y,rx,rz,h,n,off=0,start=-pi,end=pi,x=0,z=0,tint=0x52575a){
  for(let i=0;i<n;i++){
   const delta=(end-start)/n,a=start+(i+.5+off)*delta
   const v=(u,f,l=0)=>{let b=a+delta*u;return [x+sin(b)*(rx+f*.012+l),y-h*f,z+cos(b)*(rz+f*.012+l)]}
   const c=tone(tint,r(.76,1.36))
   const l=v(-.49,0),m=v(0,0,.001),rr=v(.49,0),ll=v(-.48,.84),mm=v(0,.97,.002),le=v(.48,.84)
   // Each scale owns one of eight UV tiles; both facets share the ridge.
   const tx=((i+floor(y*19))&3)*.25,ty=((i+floor(y*9))&1)*.5
   patch(l,m,mm,ll,c,tx+.003,ty+.004,tx+.125,ty+.493,1.14)
   patch(m,rr,le,mm,c,tx+.125,ty+.004,tx+.247,ty+.493)
   patch(ll,mm,v(0,1,.003),v(-.4,.91),tone(silver,.67),tx+.01,ty+.462,tx+.125,ty+.497)
   patch(mm,le,v(.4,.91),v(0,1,.003),tone(silver,.52),tx+.125,ty+.462,tx+.232,ty+.497)
   quad(l,v(-.52,0,-.005),v(-.52,.8,-.005),ll,ink)
   if(i%2===0)quad(v(-.2,.22,.002),v(-.07,.34,.003),v(.04,.6,.003),v(-.04,.56,.003),tone(silver,r(.45,.86)))
   for(let side of [-1,1]){
    const u=.24*side
    quad(v(u-.044,.13,.002),v(u+.046,.12,.002),v(u+.046,.45,.004),v(u-.044,.45,.004),pick([leather,hilt,oxblood]))
   }
   if(i%3===0)rivet(v(0,.36,.002),[sin(a),0,cos(a)],.0044,bronze)
  }
 }
 for(let i=0;i<5;i++)plates(.484-.068*i,.245-.017*max(0,i-1),.173-.005*max(0,i-1),.079,24,(i%2)*.5)
 bake(torso,scales)
 const buckles=[]
 // Harness follows the shoulders in front and wraps the back.
 for(let d of [-1,1]){
  const nodes=[[.194,.488,.132],[.119,.392,.171],[.053,.325,.189],[-.029,.245,.182],[-.102,.167,.148],[-.147,.106,.121]]
  for(let j=0;j<nodes.length-1;j++){
   const p=(i,w,z)=>[nodes[i][0]+w,nodes[i][1]-w*.85,d*(nodes[i][2]+z)]
   for(let [l,r,k] of [[-.033,-.026,hilt],[-.026,.024,leather],[.024,.031,hilt]])
    patch(p(j,l,.008),p(j,r,.008),p(j+1,r,.008),p(j+1,l,.008),k,(l+.033)/.064,0,(r+.033)/.064,1)
   if(j===1||j===3)buckles.push(()=>{rod(p(j,-.03,.013),p(j,.03,.013),.008,bronze);rivet(p(j,0,.023),[0,0,d],.006,brass)})
  }
 }
 bake(torso,harness)
 for(let s of [-1,1]){
  line([[s*.124,.534,-.081],[s*.217,.46,-.121],[s*.211,.327,-.108],[s*.164,.164,-.097]],.014,hilt,6)
  rod([s*.131,.536,.108],[s*.068,.44,.167],.025,leather,.039,6)
 }
 lathe([[-.019,.193,.157],[-.009,.212,.17,hilt],[.073,.21,.173,leather],[.089,.206,.173,hilt],[.105,.194,.169,black]],36)
 for(let i=0;i<22;i++){const a=i*tau/22;let sn=sin(a),co=cos(a)
  if(i%3===1)rod([.215*sn,-.016,.173*co],[.215*sn,.096,.175*co],.014,hilt,.013,6)
  buckles.push(()=>rivet([.214*sn,.041,.176*co],[sn,0,co],.0095,bronze))
 }
 bake(torso,hide)
 for(const draw of buckles)draw()
 for(let j of [-1,1]){
  line([[-.055,.081,.187*j],[.055,.081,.187*j],[.055,-.009,.187*j],[-.055,-.009,.187*j],[-.055,.081,.187*j]],.008,bronze)
  rod([-.051,.035,.19*j],[.014,.035,.19*j],.006,brass)
 }
 bake(torso,steel)
 lathe([[-.11,.041,.041,0,-.143,-.16],[-.09,.084,.048,0x342018,-.14,-.164],[.028,.086,.046,leather,-.142,-.16],[.054,.075,.044,hilt,-.143,-.16],[.069,.041,.039,leather,-.143,-.16]],12)
 quad([-.223,.043,-.183],[-.078,.043,-.202],[-.123,-.043,-.217],[-.153,-.058,-.209],hilt)
 rivet([-.142,-.027,-.215],[0,0,-1],.011,brass)
 for(let j=0;j<3;j++)cord([-.164,.003,-.199],[.136,.041,-.159],.15+j*.017,.004,[bronze,black,leather][j],12)
 bake(torso,hide)
 // The cross-body strap compresses the back of the collar. Flatten the
 // guard hairs and the undercoat together, without a hard clipping plane.
 function compressMantle(){
  for(let i=2;i<ps.length;i+=3){
   if(ps[i]<-.105)ps[i]=-.105-.077*Math.tanh((-ps[i]-.105)/.077)
  }
 }
 // Soft undercoat and clustered guard hairs. At grazing angles the bent
 // ribbons share a smooth envelope normal to keep the collar from sparkling.
 lathe([[.41,.201,.14],[.438,.271,.174,0x403832],[.466,.301,.203,0x53463c],[.504,.276,.204,0x675442],[.56,.213,.182,0x796650],[.593,.138,.129,0x463a2b]],42,.036)
 for(let j=0;j<ps.length/3;j++)uv[2*j+1]=clamp((ps[3*j+1]-.4)*5.26)
 compressMantle();bake(torso,nap)
 function fur(p,h,w,a,lean,k,roll){
  const side=cos(a),front=sin(a),dir=r(-.26,.26)+.28*sin(a*6+.4)+.17*sin(a*19)
  const u=[w*side,roll*h*.03,-w*front],q=[p[0]+front*h*lean*.81+h*dir*side*.36,p[1]-h*.44,p[2]+side*h*lean*.81-h*dir*front*.36]
  const end=[p[0]+front*h*lean+h*dir*side,p[1]-h,p[2]+side*h*lean-h*dir*front]
  const add=(p,f)=>p.map((c,j)=>c+f*u[j])
  const n=(u,b)=>V(front+side*u,b,side-front*u).normalize().toArray()
  const idx=point(add(p,-1),k,0,0,n(-.36,.68),.39)
  point(add(p,1),k,1,0,n(.36,.68),.39)
  point(add(q,-.72),k,0,.48,n(-.32,.39),.96)
  point(add(q,.79),k,1,.48,n(.32,.39),1.08)
  point(end,k,.5,1,n(dir,.15),1.26)
  ids.push(idx,idx+3,idx+1,idx,idx+2,idx+3,idx+2,idx+4,idx+3)
 }
 for(let i=0;i<2900;i++){
  const a=rand()*tau,s=sin(a),c=cos(a),m=rand()
  const h=.593-.137*m+.008*sin(a*17)
  const big=r(.065,.15),t=.54+.57*abs(s)+.11*max(0,-c)+.09*sin(a*12)
  const x=s*(.159+m*.156)+r(-.008,.008),z=c*(.137+.089*m)+r(-.007,.007)
  const k=pick([0x857864,0x796850,0x8d7961,0x9e8d78,0x655340,0x91806d,0x756452])
  const toneBand=.61+.33*cos(a*8)+.29*sin(a*17)+.15*sin(a*31)
  fur([x,h,z],t*big,r(.003,.012),a-.08*s,r(.33,.66),tone(k,(.74+.48*toneBand)*(.68+.62*ease(1-m))),r(-1,1))
 }
 compressMantle();bake(torso,pelt)
 // Bias-cut neck wrap, folded around the jaw in two opposing layers.
 for(let layer=0;layer<2;layer++){
  const begin=ps.length
  lathe([[.538,.133,.12],[.555,.184,.17,oxblood],[.568,.183,.17,red],[.584,.162,.157,0x752721],[.595,.166,.159,red],[.612,.151,.149,0x9a3f2a],[.623,.116,.105,oxblood]],42,.028)
  for(let i=begin;i<ps.length;i+=3){
   const k=layer===1?-1:1,x=ps[i],z=ps[i+2]
   ps[i]*=1-layer*.16;ps[i+2]*=1-layer*.15
   ps[i+1]+=.042*layer+.135*k*x+.031*z+.006*sin(x*39+k*z*18)
  }
 }
 ell(.115,.587,-.177,.07,.052,.073,red)
 for(let i=0;i<4;i++){
  const x=.077+.019*i
  line([[x,.636,-.15],[x+.013,.622,-.221],[x-.011,.585,-.248],[x-.016,.549,-.208]],.009,i===2?oxblood:red,5)
 }
 bake(torso,hemp)
 // Face, weathered cloth mask and asymmetric side locks under the brim.
 lathe([[-.082,.041,.07],[-.045,.071,.104,ink],[.021,.094,.115,0x885941],[.091,.099,.124,0xb9805c],[.172,.091,.109,0x3d261b],[.196,.041,.046,ink]],26)
 for(let j=0;j<ps.length/3;j++){
  uv[2*j]=.5+ps[3*j]/.206
  uv[2*j+1]=(ps[3*j+1]-.02)/.1
 }
 bake(head,face)
 lathe([[-.085,.091,.111],[.002,.105,.139,0x2c302f],[.032,.102,.137,0x272727],[.04,.102,.136,0x463928]],26,.016)
 bake(head,hemp)
 for(const d of [-1,1]){
  const first=ps.length/3
  ell(d*.046,.064,.109,.018,.0046,.009,0xdec4a3)
  for(let j=first;j<ps.length/3;j++){
   uv[2*j]=.5+(ps[3*j]-d*.046)/.038
   uv[2*j+1]=.5+(ps[3*j+1]-.064)/.01
  }
 }
 bake(head,eye)
 // Shadowed locks beneath the crown; separate from the tied hair at the neck.
 for(let j=-36;j<=36;j++){
  const a=j*.049,x=Math.sin(a),z=-Math.cos(a)
  const k=pick([0x2b211d,0x1a1715,0x332823,0x201d1a])
  const mid=[x*.104,.064,z*.127]
  rod([x*.073,.171,z*.099],mid,.012,k,.013,4)
  rod(mid,[x*.101,r(-.073,-.033),z*.124-.011],.013,k,.005,4)
 }
 for(let d of [-1,1]){
  rod([d*.021,.077,.122],[d*.089,.088,.067],.0042,black,.006)
  rod([d*.117,.095,.043],[d*.093,-.034,.067],.009,black)
  line([[d*.194,.125,0],[d*.113,.057,.033],[d*.096,-.022,.066],[d*.032,-.073,.113]],.004,hilt)
  for(let i=0;i<9;i++)rod([d*.09,.118,r(.001,.083)],[d*r(.105,.123),r(-.143,-.058),r(.013,.09)],r(.006,.014),pick([ink,black,0x332a23]),0,4)
 }
 bake(head,hair)
 // Broad, worn split-cane douli. Alternating warp, weft, rain grooves and a broken hem.
 const reed=[0x926943,0xb89466,0x6c4a2e,0xa27a4e,0x83603d,0x705138,0x987957]
 const hat=(a,u,d=0)=>[sin(a)*u,.306-.485*u-.145*u*u+u*u*(.042*sin(4*a)+.017*sin(8*a))+d,cos(a)*u]
 const N=88,caneTone=new T.Color(0xae8859)
 for(let i=0;i<N;i++){
  const a=tau*i/N,b=tau*(i+1)/N,edgeR=r(.389,.404)
  const k=shade.set(pick(reed)).lerp(caneTone,.58).multiplyScalar(.83).getHex()
  for(let j=0;j<22;j++){
   let u=.043+j*.0157,v=u+.0165
   const c=tone(k,(j+i)%2?r(.91,1.16):r(.85,1.11))
   patch(hat(a,u),hat(b,u),hat(b,v),hat(a,v),c,i/8,(u-.043)/.347,(i+1)/8,(v-.043)/.347)
   if(j%3===0)rod(hat(a,u,.002),hat(b,u,.002),.0016,pick(reed),.0016,3)
  }
  if(i%4===0){
   rod(hat(a,.05,.001),hat(a,.395,.002),.0027,0x493627,.0038,4)
   rod(hat(a,.05,-.005),hat(a,.393,-.005),.0041,0x412813,.0031,4)
  }
  for(const [u,k,w] of [[.056,0x3b261a,.005],[.106,hilt,.003],[.267,0x423022,.003],[.349,hilt,.002],[.379,0x492d1f,.006],[.391,0x3c2d24,.006]])rod(hat(a,u),hat(b,u),w,k,w,4)
  tri(hat(a,.39,0),hat(b,.39),hat((a+b)*.5,edgeR+.005,-.005),tone(k,.71))
  // Whipstitched binding catches a little light at the broken rim.
  if(i%2===0){
   const lashing=i%8===0?0x99342b:0xa37948
   rod(hat(a,.36,.004),hat(b,.388,.007),.0028,lashing,.0024,4)
   rod(hat(b,.388,.007),hat(b,.392,-.007),.0024,lashing,.0024,4)
  }
  if(i%3===0)rod(hat(a,.356),hat(a,r(.392,.421),r(-.02,0)),.002,k,0,3)
 }
 bake(head,wicker)
 lathe([[.266,.058,.058],[.287,.062,.062,leather],[.294,.057,.057,bronze],[.318,.035,.035,leather],[.326,0,0,hilt]],32)
 bake(head,steel)
 // Gather locks towards the nape, clear of the stowed item silhouette.
 for(let i=0;i<50;i++){
  const x=r(-.054,.054),z=r(-.154,-.12),k=pick([0x221d1b,0x2a2422,0x1c1816,0x161312])
  const start=[x,.753,z],q=[x*.59+.025,.578,z-.059],u=[x*.92+.048,.5,z-.068],end=[x*.71+.076,r(.398,.452),z-.062]
  rod(start,q,.012,k,.006,4);rod(q,u,.007,k,.009,4);rod(u,end,.009,k,0,4)
 }
 band(.566,.047,.029,.027,oxblood,18,.024,-.195)
 bake(torso,hair)
 // Fixed V4 stream entry points isolate the item from body and clothing
 // detail. A different mesh may consume any number of random samples.
 seed=4152638941
 swordParts=true
 const lightBlade=buildWeapon(sword,{lathe,band,rod,bake,tri,quad,rivet,line,rand,r,pick,tone,ease,clamp,mix,min,max,bronze,hilt,black,brass,leather,hide,steel,edge})
 swordParts=false
 seed=1168167857
 // Wooden medicine gourd in a net sling.
 lathe([[-.118,0,0],[-.106,.043,.043,leather],[-.069,.073,.073,hilt],[-.028,.078,.078,0x905630],[.003,.058,.058,0x8d4f2c],[.028,.036,.036,leather],[.059,.055,.055,0x884c29],[.086,.045,.045,0xab6539],[.109,.017,.017,hilt],[.132,.022,.022,bronze],[.14,.027,.027,black],[.166,.024,.024,hilt],[.168,0,0,leather]],22)
 for(let i=0;i<6;i++){const a=i*tau/6;line([[-.112,-.031],[-.071,-.072],[-.029,-.079],[.007,-.057],[.036,-.027]].map(([y,r])=>[r*sin(a),y,r*cos(a)]),.0042,leather)}
 band(-.039,.079,.079,.009,leather);band(.017,.048,.048,.013,red);bake(gourd,hide)
 for(const {side,thigh,shin,ankle,arm,fore,hand} of limbs){
  lathe([[.029,.09,.09],[-.125,.115,.116,cloth],[-.213,.11,.112,cloth],[-.236,.109,.118,0x42474a],[-.266,.101,.112,0x252629],[-.31,.102,.117,cloth],[-.347,.094,.106,0x42474a],[-.412,.074,.083,ink]],24,.036)
  bake(thigh)
  lathe([[.065,.072,.074],[-.007,.085,.088,black],[-.052,.078,.089,hilt],[-.18,.073,.086,leather,0,-.009],[-.261,.057,.068,leather],[-.329,.049,.066,ink],[-.405,.052,.068,black]],18)
  for(let j=0;j<7;j++){
   const a=j*.037,y=-.083-a,r=.079-.019*j/6
   band(y,r+.001,r+.012,.016,j%3?ink:hilt,16)
   rivet([side*r,y+.005,0],[side,0,0],.005,bronze)
  }
  bake(shin,hide)
  // Kneecap and overlapping shin lames. The lower cuffs stay above the ankle.
  ell(0,-.022,.073,.074,.084,.047,0x495259)
  for(let j=0;j<3;j++){
   const y=-.109-j*.068,w=.069-.006*j,z=.089-.007*j
   const rim=j===0?bronze:0x746d5e
   for(const d of [-1,1]){
    const a=[0,y,z+.008],b=[d*w,y+.016,.043],c=[d*w*.85,y-.052,.045],e=[0,y-.074,z+.005]
    quad(a,b,c,e,0x555a5b)
    rod(c,e,.0038,rim,.004)
    rivet([w*d*.57,y-.029,z*.79],[d*.29,0,1],.0047,brass)
   }
  }
  bake(shin,steel)
  lathe([[-.112,.072,.149,0,0,.056],[-.095,.071,.152,black,0,.056],[-.079,.072,.153,leather,0,.056],[-.056,.069,.145,ink,0,.054],[-.033,.063,.134,leather,0,.053],[.011,.061,.087,0x35251e,0,.01],[.061,.057,.071,0x251c19]],20)
  for(let j=0;j<4;j++)band(-.032+.023*j,.064,.081,.011,j==3?hilt:ink,16,0,.003)
  bake(ankle,hide)
  lathe([[.072,.039,.048],[.017,.099,.105,ink],[-.06,.089,.102,cloth],[-.115,.091,.098,cloth],[-.179,.096,.103,0x3c4141],[-.228,.092,.097,cloth],[-.251,.104,.103,0x383831],[-.284,.087,.094,0x2c2e2f],[-.308,.095,.096,cloth],[-.34,.073,.078,ink]],20,.048)
  bake(arm)
  lathe([[.091,.01,.01],[.071,.087,.093,0x53565a],[.034,.124,.118,0x505761],[-.006,.139,.154,0x393e42],[-.072,.121,.12,ink]],24)
  bake(arm,steel)
  for(let j=0;j<4;j++){
   const y=.044-j*.054,x=side*(j*.012+.023),radius=.122-.008*j
   plates(y,radius,radius+.016,.061,9,0,side<0?-pi-.65:-.65,side<0?.65:pi+.65,x,.003,j===0?0x8c7653:j===3?0x6f614d:0x5c6060)
   band(y-.058,radius+.004,radius+.023,.008,j==3?bronze:hilt,24,x)
  }
  bake(arm,scales)
  lathe([[.068,0,0],[.026,.071,.083,ink],[-.008,.079,.084,cloth],[-.06,.081,.084,hilt],[-.094,.078,.081,leather],[-.26,.053,.061,black],[-.328,.047,.055,leather]],20)
  for(let j=0;j<6;j++){
   let radius=.054+j*.0055
   band(-.275+j*.043,radius,radius+.006,.019,j%2?hilt:leather,16)
   rivet([side*radius,-.269+j*.043,0],[side,0,0],.005,bronze)
  }
  bake(fore,hide)
  // Slightly overlapping splints held by two bronze rivets per plate.
  for(let j=-2;j<=2;j++){
   const a=j*.51+side*pi*.5
   const p=(u,v,d=0)=>{
    const r=.086-.026*v+d
    return [r*sin(a+u),-.075-.188*v+.008*abs(j),r*cos(a+u)]
   }
   const n=[sin(a),0,cos(a)]
   for(const dir of [-1,1]){
    quad(p(0,0,.004),p(dir*.25,.08),p(dir*.235,.94),p(0,1,.003),dir>0?0x626465:0x494c4f)
    rod(p(dir*.25,.08),p(0,0,.004),.0029,bronze,.0032)
    rod(p(dir*.235,.94),p(0,1,.003),.0022,hilt,.0029)
   }
   for(const v of [.17,.82])rivet(p(0,v,.003),n,.0046,bronze)
  }
  bake(fore,steel)
  ell(0,.002,0,.054,.071,.06,leather)
  for(let i=0;i<4;i++){
   let y=(i-1.5)*.025
   rod([-.033,y,.016],[.032,y,.034],.017,pick([hilt,leather]),.015,7)
   rod([.032,y,.034],[.044,y,-.003],.015,0x4d3629,.014)
  }
  rod([-.043,.046,.012],[-.009,.013,.056],.022,leather,.017)
  bake(hand,hide)
 }
 // Sewn panels and the scarf deform continuously, including the frayed edges.
 const strips=[]
 function strip(parent,n,m,fn,color,material=brocade){
  let P=[],UV=[],C=[],idx=[]
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const x=i/n,y=j/m,l=j*(n+1)+i,k=new T.Color(color(x,y,i,j))
   P.push(0,0,0);if(material===scales)UV.push(x*1.75,y*3);else UV.push(x,y);C.push(k.r,k.g,k.b)
   if(i<n&&j<m)idx.push(l,l+1,l+n+2,l,l+n+2,l+n+1)
  }
  const geo=new T.BufferGeometry(),attr=new T.Float32BufferAttribute(P,3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',attr);geo.setAttribute('uv',new T.Float32BufferAttribute(UV,2));geo.setAttribute('color',new T.Float32BufferAttribute(C,3));geo.setIndex(idx)
  const mesh=new T.Mesh(geo,material);mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;parent.add(mesh)
  strips.push(createClothUpdater(geo,n,m,fn))
 }
 for(let side of [-1,1]){
  for(let back of [1,-1]){
   const fringe=Array.from({length:29},()=>r(-.028,.05))
   strip(body,28,13,(u,v,i,j,t,run,up,spin,gait)=>{
    const y=v*(1+v**5*fringe[i])
    const a=(.09+y*.11)+u*(1.62-y*.17),f=sin(4*y-t*3.5+side),fold=.021*sin(26*u-2*y+.8*side)+.009*cos(49*u+y)
    const len=(back===1?.644:.438)+.095*sin(4.73*u+side*.7)+.039*side
    const ra=.209+y*(.166+.041*f)+.102*up*y+fold
    const x=ra*sin(a),z=-(ra-.028)*cos(a)*back
    return [x*side+.039*y*y+.128*y*spin,.045-y*len*(1-.67*up-.126*run)+y*y*.081*f,z-run*y*(back===1?.41:.094)+y*up*.063+side*gait*y*(back===1?.101:.237)]
   },(x,y,i,j)=>tone(back===1?0x485252:0x3d4343,r(.74,1.17)*(1-.12*y)))
  }
  strip(body,16,12,(x,y,i,j,t,run,up,spin,gait)=>{
   const a=.82+x*1.26-.12*y,rr=.226+.177*y+.02*y*cos(y*9-t*3+side)+.12*up*y+.008*cos(21*x)
   return [side*rr*sin(a)+.11*y*spin,.038-y*(.408-.19*up-.079*run-.073*x)-.016*sin(15*x)*y,-(rr-.024)*cos(a)-y*run*.236+y*up*.079+gait*side*y*.127]
  },(x,y,i,j)=>tone(i===0||i===16||j===12?hilt:j%2===0?0x474345:i%3===0?0x87705a:0x646362,r(.72,1.13)),scales)
 }
 for(let j=0;j<3;j++){
  const fray=Array.from({length:11},()=>r(-.066,.067))
  strip(torso,10,24,(x,y,i,k,t,run,up,spin)=>{
   const u=y*(1+fray[i]*y**6),wave=sin(9*u-3*t+j*.6),open=ease(y*7),amp=(.032+.051*u)*open
   const w=(x-.5)*(j===0?.146:j===1?.076:.027)*(1-.35*y**5)*(.32+.68*open)
   return [.115+u*(.813-.164*j-.24*run)+.112*u*wave+.18*w+.224*u*spin,.586-u*(.519+.168*j-.287*run)+amp*wave+w*(.77+.23*cos(u*6.5-t))+.148*up*y+.011*sin(7*x+5*y)+.006*cos(14*x-6*y+j),-.189-.029*open-u*(.478+.53*run)+.117*u*cos(6.3*u-3.4*t)+w*sin(u*6.7-t)-.009*sin(9*x+5*y)+.004*cos(17*x-5*y)]
  },(x,y,i,k)=>tone(j===2?0x63231e:j===1?0x86352d:0x9c392c,r(.84,1.15)*(1-.14*y)),scarf)
 }
 // Heavy rear tabard beneath the panels. Stone-grey thread, darker waterline.
 strip(body,16,14,(x,y,i,j,t,run,up,spin,gait)=>{
  const u=y*(1+.04*cos(13*x)),f=cos(7*u-3*t),w=(x-.5)*(.24+.14*u)
  return [w+.017+u*u*(.055*spin-.014*f),-.015-u*.531*(1-.56*up-.113*run)+.046*f*u,-.184-u*(.156+.365*run)-.026*cos(17*x+3*u)-.062*f*u]
 },(x,y,i,j)=>tone(0x6e5940,r(.85,1.15)*(1-.16*y)))
 // The two appearances share the exact same skeleton. Keep the old
 // attachments on their parents, swapping visibility instead of reparenting.
 const armor=[]
 function collect(node){
  if(node===sword||node===gourd)return
  if(node.isMesh){armor.push(node);return}
  for(const child of node.children)collect(child)
 }
 collect(rig.root)
 const fitted=buildTrainingBody(rig)
 let outfit='training',drawn=false,drinking=false,inspectItem=false
 function showProps(){
  sword.visible=outfit==='armor'||drawn||inspectItem
  gourd.visible=outfit==='armor'||drinking
 }
 // Swapping into armour during a paused frame needs the current cloth
 // driver, even when the strips did not participate in any prior draw.
 const clothPose=[0,0,0,0,0]
 const motion=animateBiped(rig,weapon,(time,run,up,spin,gait,charge)=>{
  lightBlade?.(charge)
  clothPose[0]=time;clothPose[1]=run;clothPose[2]=up;clothPose[3]=spin;clothPose[4]=gait
  if(outfit==='armor')for(const render of strips)render(time,run,up,spin,gait)
 })
 const advance=motion.update
 Object.defineProperty(motion,'outfit',{get:()=>outfit})
 motion.setOutfit=name=>{
  if(name!=='training'&&name!=='armor')throw new RangeError('Unknown outfit')
  if(name==='armor'&&outfit!==name)for(const render of strips)render(...clothPose)
  outfit=name
  for(const mesh of armor)mesh.visible=name==='armor'
  fitted.mesh.visible=fitted.hair.visible=name==='training'
  showProps()
 }
 motion.inspectWeapon=on=>{inspectItem=!!on;showProps()}
 motion.update=s=>{
  drawn=!s.sheathed||s.state==='sheathe'
  drinking=s.state==='heal'
  showProps()
  advance(s)
 }
 motion.setOutfit('training')
 motion.update({state:'idle',sheathed:true,dt:0})
 motion.reset()
 return motion
}
