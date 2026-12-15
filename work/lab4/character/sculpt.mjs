import {reshapePaws} from './paws.mjs'
// Shape study for the original V10 rig. Run once before replacing materials.
// The eye shader reads object-space positions, so the orbit centre stays fixed.
import * as T from 'three'
import {comb} from './comb.mjs'
import {whiskers} from './whiskers.mjs'
const {abs,exp,cos,sin,min,max,sqrt,PI}=Math
const sat=t=>min(1,max(0,t)),s=t=>sat(t)**2*(3-2*sat(t)),g=(x,w)=>exp(-(x*x)/(w*w))
const tint=new T.Color()
function dye(c,hex,t){return c.lerp(tint.setHex(hex),sat(t))}
const changed=new WeakSet()
function bend(m,fn,normals=true){
 const geom=m.geometry,{position:p,color:c}=geom.attributes
 const color=new T.Color(),q=new T.Vector3()
 for(let i=0;i<p.count;i++){
  q.fromBufferAttribute(p,i);color.fromBufferAttribute(c,i)
  fn(q,color,i)
  p.setXYZ(i,q.x,q.y,q.z);c.setXYZ(i,color.r,color.g,color.b)
 }
 p.needsUpdate=c.needsUpdate=true
 if(normals)geom.computeVertexNormals()
 geom.computeBoundingSphere();geom.computeBoundingBox()
}
function face(q,c,i,part){
 const {x,y,z}=q,u=abs(x),d=x<0?-1:1,F=s((z-.12)*4),r=(u-.319)/.099
 const mask=s((z-.22)*4),eyeY=y-.145-.037*r
 const eyeLock=g(u-.319,.178)*g(eyeY,.112)*mask
 const bridge=g(u,.146)*g(y-.106,.188)*F
 const ridge=g(u-.32,.204)*g(eyeY-.105,.071)*mask
 const cheek=g(u-.492,.131)*g(y+.011,.122)*F
 const hollow=g(u-.425,.125)*g(y+.153,.08)*F
 const brow=g(u-.19,.058)*g(y-.336,.195)*F
 const lip=g(u-.169,.206)*g(y+.21,.129)*F
 const mouth=s((.072-y)*5.1)*s((z-.26)*2.8)
 const chin=s((.05-y)*3.7)*s((z-.17)*2.3)
 // Hollow the temple and sweep outward over the zygomatic arch.
 q.x+=d*(-.056*s((u-.36)*3.26)+.052*cheek-.022*hollow-.051*u*mouth-.027*brow)
 q.y+=.031*cheek-.051*lip-.021*mouth+.015*ridge+.011*brow
 q.z+=.103*chin+.041*lip-.018*hollow+.039*cheek+.046*bridge-.026*ridge-.025*brow
 // Keep eye, wet lid, dark rim and surrounding skin on a shared aperture.
 q.y+=(.355*eyeY-.013*r)*eyeLock
 q.z+=.005*eyeLock
 const recess=g(eyeY,.143)*g(u-.319,.213)*mask
 q.x-=d*.0189*r*recess
 q.y-=(.087*eyeY+.002*r)*recess
 q.z-=.008*recess
 if(part==='iris'||part==='rim'){
  const aperture=sqrt(((u-.319)/.099)**2+(eyeY/.042)**2)
  q.z-=.007*s((aperture-.98)*4)
  return
 }
 if(part==='lip'){
  // Turn down the central seam and bury the black upper lip under the whisker pads.
  q.y+=.014-.006*cos(u*16);q.z-=.09;q.x*=.776
  c.multiplyScalar(.55)
  return
 }
 if(part!=='skin'&&part!=='undercoat')return
 const whiskerPad=g(u-.196,.17)*g(y+.17,.149)*F
 const mouthEdge=g(u-.18,.222)*g(y+.261,.053)*F
 const line=g(u,.021)*g(y+.192,.087)*F
 const fold=g(u-.259,.126)*g(y+.182,.083)*F
 q.z+=.055*mouthEdge-.021*line+.123*g(u,.069)*g(y+.207,.138)*F+.014*fold
 q.x+=d*.014*fold
 q.y-=.008*fold+.036*g(u,.152)*g(y+.245,.124)*F
 q.y-=.023*mouthEdge
 const lash=g(eyeY+.067,.025)*g(u-.304,.129)*F
 const tear=g(u-.206-.32*(y-.111),.029)*g(y-.072,.086)*F
 const eyebrow=g(eyeY-.093,.044)*g(u-.335,.161)*F
 const flank=g(u-.54,.163)*g(y+.199,.091)
 dye(c,0xe7c592,.54*eyebrow+.48*flank)
 dye(c,0xefdbb5,.63*whiskerPad+.64*lash+.38*mouthEdge)
 dye(c,0x9b4b26,.65*bridge)
 dye(c,0x1a100d,.87*tear+.89*line)
 // Individual whisker follicles lie in staggered rows following the lip.
 if(u>.13&&u<.435&&y<-.039&&y>-.26&&z>.41){
  const col=(u-.142)/.054
  for(let k=0;k<3;k++){
   const h=y+.094+.044*k-.133*(u-.255)-.179*(u-.208)**2
   const b=(Math.round(col+.36*k)-col-.36*k)*.054
   const spot=g(h,.012)*g(b,.016)
   dye(c,0x2a1611,.98*spot)
   q.z-=.006*spot
  }
 }
 // A looser fan of irregular dark cheek spots and a pale brow stripe.
 if(u>.33&&u<.688&&y>-.214&&y<.259&&z>.083){
  const row=(y+.171-.26*(u-.35))/.082
  const k=Math.round(row),v=(u-.372)/.079+.34*k+.25*sin(12*y)
  const h=row-k,j=v-Math.round(v)
  const spot=g(h,.309)*g(j,.306)*s((u-.354)*9)*s((.244-y)*10)
  dye(c,0x241912,1.46*spot)
 }
}
function nose(q,c,i){
 // The alae taper back into the muzzle. Dense rings use a common face-space
 // surface, including the nasal cleft and the inward curling nostril margins.
 const j=i-440,u=j%65/32-1,v=Math.floor(j/65)/36,a=abs(u)
 const x=u*(.168-.021*v*v)
 const y=-.069-.014*a-.01*g(a,.116)-v*(.199-.132*a**1.57)
 const t=(a-.654)/.245,w=(y+.173-.015*t+.023*t*t)/.024
 const r=sqrt(t*t+w*w),h=1-s((r-.341)*1.51),roll=g(r-1.113,.236)
 const cleft=g(a,.042)*s((v-.292)*1.97)
 const z=1.071+.118*sin(.21+2.24*v)-.047*a*a-.034*h+.012*roll-.016*cleft-.113*g(v,.108)-.115*a**6-.116*v**12
 q.set(x,y,z)
 c.setHex(0x805048);dye(c,0x412622,.18+.696*v+.331*a)
 c.multiplyScalar((1-.967*h)*(1+.34*roll)*(1-.71*cleft))
}
function ear(q,c){
 const d=Math.sign(q.x),x=abs(q.x),y=q.y,z=q.z
 // Cupped ear with a pinched upper third, pale inner rim and a dark base.
 const u=(.243*(x-.596)-.136*(y-.467))/.064494
 const v=(.099*(x-.596)+.21*(y-.467))/.064494
 const tip=s((v+.06)*1.14)
 q.x=d*(.578+.184*u*(1-.347*tip)+.097*v)
 q.y=.481-.062*u+.309*v+.036*tip
 q.z=z+.158+.048*v+.041*(1-u*u)*tip-.092*s((-v-.27)*1.52)
 dye(c,0xc5a078,.17+.22*s((v+.42)*.95))
}
function keratin(q,c,i,full){
 const k=full?min(1,Math.floor(i/49)/78):min(.39,Math.floor(i/49)*.326/25)
 const a=2*PI*(i%49)/48
 const y=q.y,z=q.z
 const center=.29+.119*sin(k*3.3)-.45*k*k
 const wave=1-.036*sin(k*86+.45*sin(9*a))*(1-k)
 const width=(.765+.057*sin(k*4.71))*(wave+.011*sin(a*8+k*11))
 q.x=q.x*width+.012*k*sin(4*k)
 q.y=.467+.652*(y-.463)+.041*k
 q.z=.262+.043*sin(k*3.9)-.198*k*k+(z-center)*width
 const growth=(.5+.5*cos(43*k+.29*sin(4*a)))**9
 dye(c,0xd3b17e,.15*growth+.213*k+.07*(1-k))
 c.multiplyScalar(.879+.21*growth)
}
function coat(q,c,i,kind){
 const {x,y,z}=q,u=abs(x),d=Math.sign(x)
 const influence=s((z+.32)*1.71)*s((2.33-z)*2.36)
 const collar=g(z-1.403,.648)*g(y-.312,.558)
 const chest=g(z-1.411,.419)*g(y+.448,.368)*g(u,.459)
 const blade=g(z-.913+.49*y,.214)*g(y-.323,.651)*g(u-.846,.265)
 const groove=g(z-.645+.49*y,.215)*g(y-.291,.593)*g(u-.879,.234)
 const humerus=g(z-.78,.339)*g(y+.225,.387)*g(u-.96,.238)
 const elbow=g(z-.377,.25)*g(y+.837,.234)*g(u-.725,.225)
 const axilla=g(z-.95,.25)*g(y+.57,.275)*g(u-.397,.176)
 const flanks=g(z+.652,.611)*g(y-.047,.631)
 q.x+=d*(.081*blade-.046*groove+.049*humerus+.041*axilla)+x*(.09*collar-.081*flanks)
 q.y+=.121*collar+.089*blade+.092*axilla-.109*chest-.032*elbow+.047*influence*s((y-.25)*2)
 q.z+=-.098*elbow+.058*chest
 dye(c,0xe5bf89,.78*chest+.31*axilla)
 if(kind==='mane'){
  const tip=[0,0,.48,.48,1][i%5]
  const seed=Math.floor(i/5),j=.65+.32*sin(seed*1.867)
  const dew=s((-y-.081)*3.15)
  q.x+=x*tip*.077
  q.y+=tip*j*(.113-.303*dew)
  q.z-=tip*j*(.17-.097*dew)
 }
}
export function sculptZheng(actor){
 if(changed.has(actor))return actor
 const skull=actor.root.getObjectByName('独角'),jaw=actor.root.getObjectByName('颔')
 const main=actor.root.getObjectByName('狰 · 颧弓、眼眶、吻部')
 if(!main||main.geometry.attributes.position.count!==13751||!jaw)throw Error('Expected the V10 Zheng skull topology')
 const ears=[12505,13128]
 const headGroom=actor.root.getObjectByName('狰 · 颊毛与眉弓底毛')
 bend(main,(q,c,i)=>{
  if(ears.some(start=>i>=start&&i<start+348))ear(q,c)
  else if(i>=10005&&i<12505){
   q.x*=.82;q.z=.277+(q.z-.318)*.811;q.y+=.037
  }else face(q,c,i,i<10005?'skin':'rim')
 })
 for(const m of skull.children){
  if(m===main||m===headGroom||!m.isMesh)continue
  const kind=m.material.name
  if(kind==='iris')bend(m,(q,c,i)=>face(q,c,i,'iris'))
  if(kind==='wet')bend(m,(q,c,i)=>i<440?face(q,c,i,'rim'):nose(q,c,i))
  if(kind==='tissue'&&!m.userData.groom)bend(m,(q,c,i)=>{
   // Reuse the lip loops. Every cross-section sits on a sample of the
   // reshaped whisker pad, leaving a fine dark mouth seam at rest.
   if(i>=634&&i<766||i>=986&&i<1118){
    const d=i<766?-1:1,j=i-(d<0?634:986)
    const col=30-3*Math.floor(j/12),t=col/30,a=2*PI*(j%12)/11
    const v=17*145+72+d*col,w=main.geometry.attributes.position
    const l=.011+.003*sin(t*PI)
    const ang=1.55*s((t-.46)*2)
    q.set(w.getX(v)+d*sin(ang)*cos(a)*l,w.getY(v)-.003+l*sin(a)+.016*g(t,.14),w.getZ(v)+cos(ang)*cos(a)*l+.005)
    c.setHex(0x281416)
    return
   }
   const rim=(i>=414&&i<634)||(i>=766&&i<986)
   if(i>=1118){q.z+=.073;q.y-=.096;q.x*=.624}
   else face(q,c,i,rim?'rim':'lip')
  })
  if(m.name==='狰 · 触须')whiskers(m,main)
  if(kind==='enamel')bend(m,(q,c)=>{
   const u=abs(q.x)
   q.x*=.824;q.y=-.204+.42*(q.y+.204);q.z-=.024
   if(u>.247&&q.z>.705){q.x*=.966;q.z-=.043}
   c.multiplyScalar(.83)
  })
 }
 for(const m of jaw.children)if(m.isMesh)bend(m,(q,c)=>{
  const t=s((q.z+.09)*1.079)
  q.x*=.903
  q.y+=.181*t-.011
  q.z+=.161*t
  if(m.material.name==='enamel'){q.y-=.084;q.z-=.061}
  if(m.material.name==='tissue'){q.y-=.055;q.z-=.074;c.multiplyScalar(.7)}
  if(m.material.name==='wet'){q.y-=.032;q.z-=.05}
  if(m.material.name==='mane'){q.y-=.038*s((-q.y-.033)*6);q.y+=.029*g(q.z-.405,.248);dye(c,0xe4c9a1,.42*t)}
 })
 skull.traverse(m=>{
  if(m.isMesh&&m.material.name==='horn')bend(m,(q,c,i)=>keratin(q,c,i,m.geometry.attributes.position.count===3871))
 })
 for(const [name,kind] of [['肩胛、胸廓与前肢','trunk'],['肩背底毛','guard'],['鬃与胸饰毛','mane']]){
  const mesh=actor.root.getObjectByName('狰 · '+name)
  bend(mesh,(q,c,i)=>coat(q,c,i,kind),kind==='trunk')
 }
 bend(headGroom,(q,c,i)=>{
  if(q.y>.32&&abs(q.x)>.421&&q.z<.043){ear(q,c);return}
  face(q,c,i,'undercoat')
  const layer=[0,0,.48,.48,1][i%5],j=Math.floor(i/5)
  const t=s((abs(q.x)-.368)*3.27)*s((.672-q.z)*3.37)
  q.x*=1-.097*t
  q.y-=t*(.048+.161*layer)*s((.25-q.y)*2.39)
  q.z-=t*layer*(.095+.047*sin(j*7.61))
 },false)
 comb(headGroom,main,ears)
 comb(actor.root.getObjectByName('狰 · 颊毛大束'),main,ears,true)
 reshapePaws(actor)
 changed.add(actor)
 return actor
}
