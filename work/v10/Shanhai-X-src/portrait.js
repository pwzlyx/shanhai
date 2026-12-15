import * as T from 'three'

// Millimetres in head space. All layers bind to the existing head joint.
// The neck belongs to the moving body and enters the underside of the jaw.
export function buildPortrait(head){
 const root=new T.Group()
 root.name='束发 · 练功者'
 head.add(root)
 const {sin,cos,abs,max,min,exp,PI}=Math,tau=PI*2
 const V=(x,y,z)=>new T.Vector3(x,y,z)
 const color=(hex,amount=1)=>new T.Color(hex).multiplyScalar(amount)
 const mix=(a,b,w)=>a+(b-a)*w
 const bell=(u,w)=>exp(-u*u/(w*w))
 let coords=[],shades=[],triangles=[],uv=[],seams=[]
 function grid(n,m,sample,closed=false,flip=false){
  const stride=n+1,base=coords.length/3
  for(let j=0;j<=m;j++)for(let i=0;i<stride;i++){
   const [p,c,u=i/n,v=j/m]=sample(i/n,j/m)
   uv.push(u,v)
   if(closed&&i===n)seams.push([base+j*stride,base+j*stride+n])
   coords.push(p.x*.001,p.y*.001,p.z*.001)
   shades.push(c.r,c.g,c.b)
   if(j<m&&i<n){
    const a=base+stride*j+i,b=a+1,c=a+stride,d=b+stride
    if(flip)triangles.push(a,c,b,b,c,d)
    else triangles.push(a,b,c,b,d,c)
   }
  }
 }
 function bake(name,roughness,surface={}){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  g.setAttribute('color',new T.Float32BufferAttribute(shades,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(triangles);g.computeVertexNormals()
  // Split UVs for filtering, retain one smooth normal across the seam.
  const norms=g.attributes.normal,tmp=V()
  for(const [i,j] of seams){
   tmp.fromBufferAttribute(norms,i).add(V().fromBufferAttribute(norms,j)).normalize()
   for(const id of [i,j])norms.setXYZ(id,tmp.x,tmp.y,tmp.z)
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness,side:T.DoubleSide,...surface})
  material.name=name
  const mesh=new T.Mesh(g,material)
  mesh.castShadow=mesh.receiveShadow=true;mesh.name=name;root.add(mesh)
  coords=[];shades=[];triangles=[];uv=[];seams=[]
 }
 // Horizontal sections: height, half width, plane at the ears, front and back.
 // Tighter sampling through the nose and lips keeps their profiles continuous.
 const skull=[
  [-115,4,68,75,60],[-114,17,63,83,51],[-111,26,57,89,38],[-106,36,45,93,20],
  [-100,45,34,94,3],[-94,49,24,93,-14],[-89,53,16,91,-25],[-84,57,10,90,-38],
  [-79,60,6,91,-47],[-75,61,3,92,-56],[-71,62,2,93,-61],[-67,63,1,93,-66],
  [-63,63,0,93,-72],[-59,63,-1,93,-77],[-55,63,-2,93,-81],[-51,64,-3,93,-86],
  [-49,64,-3,93,-87],[-47,65,-3,93,-88],[-45,65,-3,93,-89],[-42,66,-3,93,-91],
  [-39,67,-3,93,-93],[-35,68,-3,92,-95],[-30,71,-3,91,-97],[-24,72,-3,90,-99],
  [-18,73,-3,90,-101],[-13,74,-3,90,-103],[-8,74,-3,90,-104],[-3,74,-3,90,-105],
  [1,74,-3,91,-106],[6,74,-3,92,-107],[11,74,-3,94,-108],[17,74,-3,95,-109],
  [24,75,-4,94,-110],[32,76,-4,94,-111],[43,77,-5,93,-111],[54,77,-5,91,-110],
  [63,75,-6,87,-107],[72,72,-7,81,-103],[82,67,-8,73,-97],[92,61,-10,61,-88],
  [102,52,-12,46,-77],[110,43,-14,33,-64],[116,32,-15,17,-51],[120,20,-16,4,-37],
  [122,4,-16,-12,-21]
 ]
 function section(y){
  let i=1
  while(i<skull.length-1&&skull[i][0]<y)i++
  const a=skull[i-1],b=skull[i],w=(y-a[0])/(b[0]-a[0])
  return a.map((v,k)=>mix(v,b[k],w))
 }
 // Relief relative to the facial plane. The eyes, brows, lips and nostrils
 // below query this same surface so they follow the cheek and nose contours.
 function relief(x,y){
  const X=abs(x)
  return 4.8*bell(X-33,23)*bell(y-10-.12*(X-32),8)
   -6.8*bell(X-33,17)*bell(y+3,10)
   +4.8*bell(X-48,16)*bell(y+21,16)
   -2.6*bell(X-52,17)*bell(y+50,22)
   +11*bell(x,10)*bell(y+22,24)
   +19*bell(x,11)*bell(y+38,10)
   +9*bell(X-13,5.5)*bell(y+43,6)
   -1.9*bell(X-20+.3*(y+43),3.3)*bell(y+53,12)
   +3*bell(x,4)*bell(y+48,5)
   -1.6*bell(x,4)*bell(y+57,5)
   +2.6*bell(x,20)*bell(y+69,12)
   +1.9*bell(x,22)*bell(y+99,10)
 }
 function front(x,y){
  const [,r,z,f]=section(y)
  return z+(f-z)*Math.pow(max(0,1-x*x/(r*r)),.39)+relief(x,y)
 }
 function feature(x,y,d,c){return [V(x,y,front(x,y)+d),c]}
 function skullPoint(a,y){
  const [,r,z,f,b]=section(y),x=r*sin(a),c=cos(a)
  return V(x,y,c>0?z+(f-z)*Math.pow(c,.78)+relief(x,y):z+(z-b)*c)
 }
 const line=[[0,59],[.21,63],[.45,59],[.75,46],[.91,27],[1.15,21],[1.23,-9],[1.37,-7],[1.46,10],[1.67,9],[1.83,-31],[2.05,-53],[2.51,-64],[PI,-69]]
 function hairline(a){
  const t=abs(a-PI)
  let i=1
  while(i<line.length-1&&line[i][0]<t)i++
  const [l,s]=line[i-1],[r,e]=line[i]
  return mix(s,e,(t-l)/(r-l))+.94*sin(a*17)+.58*sin(51*a)
 }
 grid(84,skull.length-1,(u,v)=>{
  const a=u*tau-.59*sin(u*tau),y=skull[Math.round(v*(skull.length-1))][0]
  const p=skullPoint(a,y),X=abs(p.x)
  // Inset only the scalp beneath the hair, leaving the visible face intact.
  const hidden=min(1,max(0,(y-hairline((a+PI)%tau)+2)/18))
  p.x*=1-.21*hidden
  p.z*=1-.14*hidden
  const cheek=bell(X-44,24)*bell(y+27,18)
  const eye=bell(X-32,21)*bell(y+4,13)
  const jaw=bell(y+86,25)*(1-.72*bell(p.x,28))+bell(y+100,16)*.3
  const stubble=bell(p.x,24)*bell(y+57,7)
  const nostril=bell(X-9,12)*bell(y+48,4)
  const c=color(0xb98161).lerp(color(0xc36048),.43*cheek)
   .lerp(color(0x53382f),.71*eye+.72*nostril)
   .lerp(color(0x504340),.57*jaw+.47*stubble)
   .lerp(color(0x6a4029),.25*bell(y-hairline((a+PI)%tau),9))
   .multiplyScalar(1-.22*bell(X-70,13)-.13*bell(y+76,13)+.018*sin(a*172+y*1.8))
  return [p,c,u,(y+115)/240]
 },true)
 // Seal the small underside of the chin at low viewing angles.
 const chinPole=coords.length/3
 coords.push(0,-.1153,.068);shades.push(...color(0x7a4e3e).toArray());uv.push(.5,0)
 for(let i=0;i<84;i++)triangles.push(i+1,i,chinPole)
 const faceUV=uv.length
 for(const side of [-1,1]){
  // The curved rim of each ear folds around a recessed concha.
  const rim=[0,5,7,4,10,12,8,0]
  grid(22,rim.length-1,(u,v)=>{
   const a=tau*u,fold=rim[Math.round(v*(rim.length-1))]
   v=.02+.98*v
   const y=-20+31*v*cos(a),z=3+12*v*sin(a)-.19*(y+20)
   const x=69+fold+4.5*cos(a)*v-3*sin(a)*v
   return [V(side*x,y,z),color(0xc57959,.65+.032*fold+.14*cos(a)*v)]
  },true,side<0)
  // Upper lashes, lower lid, then a tapered swept brow.
  function lid(u,top){
   const x=16+33*u
   const line=-5+3*u
   return [side*x,line+(top?4.7-.9*u:-3.2)*sin(PI*u)**.77]
  }
  for(const top of [true,false])grid(24,4,(u,v)=>{
   const [x,y]=lid(u,top)
   const shade=top?[0x27191a,0x3c241b,0xb77a55,0x80503b,0x96634c]:[0x855640,0xa6654d,0xb97e58,0xa2694a,0xa46c50]
   return feature(x,y+(top?1:-1)*v*4.6,1.1+1.2*sin(v*PI)-1.6*v,color(shade[Math.round(4*v)]))
  },false,(side===-1)===top)
  grid(18,4,(u,v)=>{
   const x=side*(13+46*u),y=6.2+7*sin(2.32*u)-1.7*u-1.3*u**5
   const w=(5+3.25*sin(PI*u))*(1.025-u**3)*min(1,.29+u*8)
   const f=(v-.5)*w
   return feature(x,y+f,.85+.45*sin(v*PI),color(v===0||v===1?0x75503b:0x301e17,.79+.19*sin(67*u)))
  },false,side<0)
  grid(12,3,(u,v)=>feature(side*(5+10*u),-48+2*u+2.6*(.025+sin(PI*u))*(v-.5),.75,color(0x472b21,.64+.5*v)),false,side<0)
 }
 for(const upper of [true,false])grid(24,5,(u,v)=>{
  const x=54*u-27,w=.025+sin(PI*u)**.74
  const h=w*(upper?4.1+1.6*bell(abs(x)-6,3):5.6)
  const y=-70+1.2*w-.66*bell(x,4)+v*(upper?h:-h)
  const c=color(upper?0x824435:0xa75246).lerp(color(0xb78161),v**4)
  return feature(x,y,(2.2+1.65*sin(PI*v)-2.2*v*v)*w+.15,v===0?color(0x502e29):c)
 },false,!upper)
 // Sample a neutral texel on the much smaller secondary features.
 for(let i=faceUV;i<uv.length;i++)uv[i]=.5
 bake('面部 · 暖肤',.84,complexion())
 for(const side of [-1,1]){
  grid(30,10,(u,v)=>{
   const x=16+33*u,w=.015+sin(PI*u)**.77
   const y=-5+3*u+mix(-3.2,4.7-.9*u,v)*w
   const r=Math.hypot(x-31.9,y+2.6)
   const c=color(r<3?0x160e0c:r<5?0x4b2b1a:r<6.3?0x211712:0xb09680,.55+.36*sin(PI*v)-.11*v)
   c.lerp(color(0xffefe0),.87*bell(side*(x-31.9)+2.2,.9)*bell(y+.9,.87))
   return feature(side*x,y,.91+1.9*sin(PI*v)*w,c)
  },false,side<0)
 }
 bake('眼 · 棕黑',.26)

 // Pulled hair tracks converge on the knot. Place the hairline on the skull
 // itself, then interpolate over the cranium in ellipsoid coordinates.
 const tilt=.52,up=V(0,cos(tilt),-sin(tilt)),axis=V(0,sin(tilt),cos(tilt))
 const origin=V(0,13,-10),radius=V(84,116,111)
 function hair(a,v,offset=0){
  const p=skullPoint(a+PI,hairline((a+tau)%tau)).sub(origin).divide(radius)
  const q=p.clone().normalize()
  const theta=Math.acos(max(-1,min(1,q.dot(up))))
  const tangent=q.addScaledVector(up,-q.dot(up)).normalize()
  const d=theta*(1-v)
  // Deeper locks at the temples; flatten into a tight tie at the crown.
  const lock=.015*sin(a*15+.7*v)+.008*cos(a*27+v*3)+.006*cos(41*a-5*v)
  const span=1+(p.length()-.955)*exp(-12*v)+lock*(1-v*v)
  return tangent.multiplyScalar(sin(d)).addScaledVector(up,cos(d)).multiplyScalar(span+offset).multiply(radius).add(origin)
 }
 grid(136,15,(u,v)=>{
  const a=u*tau
  const grain=1+.27*sin(32*a+v)+.25*cos(a*27)+.19*cos(19*a+v*5)
  return [hair(a,v*.98),color(0x332a25,grain*(.83+.39*sin(v*PI))),u+.006*sin(8*a+v*6),v]
 },true)
 // Tapered wisps soften the nape and break up the sideburn silhouette.
 for(const side of [-1,1])for(let j=0;j<25;j++){
  const x=j<7?PI-(1.23+.02*j):.055*(j-6)+.023*sin(j*101.3)
  const length=j<7?5+13*(.5+.5*cos(j*5.11)):2+9*cos(j)**2
  grid(2,9,(u,v)=>{
   const a=side*(x+(u-.5)*(.003+.063*v)+.057*cos(j*5.11)*(1-v)**2)
   const point=hair(a,v*.25,.008+.023*cos(j)*cos(j)*sin(v*PI)-.02*v)
   point.y-=length*(1-v)**3; point.z+=2*(1-v)**2
   point.x+=side*3.2*(1-v)**2
   return [point,color(j%3?0x2a201c:0x382b22,.83+.35*u+.24*v),u*.05,v]
  },false,side<0)
 }
 // Short gathered bun with crossed cinnabar bindings.
 const base=V(0,102,-56)
 function radial(a,h,r){return base.clone().addScaledVector(up,h).addScaledVector(axis,r*cos(a)).add(V(r*sin(a),0,0))}
 const knot=[[0,35],[14,31],[20,26],[33,27],[38,36],[48,39],[58,36],[65,29],[68,17],[65,7],[60,1]]
 grid(56,knot.length-1,(u,v)=>{
  const a=tau*u,[h,r]=knot[Math.round(v*(knot.length-1))]
  const phase=a+1.87*v
  return [radial(a,h+1.2*sin(phase*6),r+1.5*cos(phase*9)),color(0x302825,1+.42*cos(phase*9)+.21*sin(phase*19)),u+.24*v,v]
 },true)
 for(let i=0;i<4;i++)grid(36,5,(u,v)=>{
  const a=tau*u,f=2.65*sin(PI*v)
  const h=17+4.6*i+6*v+2.5*sin(a+.3*i+1)
  return [radial(a,h,30+f+1.7*cos(a*2)),color(i===2?0xc25236:0x9f2b1e,.5+f*.26),v*.03,u]
 },true)
 // Bronze gilded lashings cinch the four silk turns at the back.
 for(const k of [-1,1])grid(6,5,(u,v)=>{
  const a=PI+.15*k+(u-.5)*.126+.13*k*(v-.5)
  return [radial(a,17+20*v,35+sin(PI*u)),color(0xb08b51,.56+.64*sin(PI*u)),u*.06,v]
 })
 bake('束发 · 朱绳',.71,combTexture())
 return root
}

// A periodic texture follows the pull of the hair and the wrap of the tie.
// Mipmap the fibre contrast to avoid crawling bright lines in moving shots.
function combTexture(){
 const width=512,height=128,rgba=new Uint8Array(4*width*height),relief=new Uint8Array(rgba.length)
 const {sin,cos,PI,min}=Math
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const a=x*PI*2/width,v=y*PI*2/height
  const angle=a+.008*sin(6*a+v)+.004*sin(31*a+2*v)
  const f=.63+.23*cos(93*angle)+.13*cos(51*a+v)+.19*sin(184*angle-.3*cos(17*a))
  const tuft=.57*cos(23*angle+v)+.26*sin(37*a-v)+.17*sin(13*angle-2*v)
  const h=min(255,255*f*(1+.32*tuft)),i=4*(y*width+x)
  rgba[i]=rgba[i+1]=rgba[i+2]=h
  rgba[i+3]=255
  relief[i]=min(255,85+.46*h+45*tuft)
  relief[i+1]=196-43*tuft-42*(f-.65)
  relief[i+3]=255
 }
 const map=tile(rgba,width,height),bumpMap=tile(relief,width,height)
 return {map,bumpMap,roughnessMap:bumpMap,bumpScale:.00083}
}

function complexion(){
 const width=512,height=256,pixel=new Uint8Array(4*width*height),detail=new Uint8Array(pixel.length)
 let seed=0x83ba7
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const falloff=(d,r)=>Math.exp(-d*d/(r*r))
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const y=j/height*240-115,u=Math.min(i,width-i)/width
  const h=falloff(y+96+490*u*u,19)*falloff(u,.27)+.68*falloff(y+60,5)*falloff(u,.098)
  const rough=.04*rnd()+.055*rnd()**7
  const dots=(rnd()**4)*h
  const bloom=.38*Math.sin(i*.207+Math.cos(j*.11))+.3*Math.sin(j*.125+i*.155)+.32*Math.cos(j*.31-i*.43)
  const temple=falloff(u-.182,.069)*falloff(y+18,55)
  const nose=falloff(u,.047)*falloff(y+26,23)
  const brow=falloff(y-29,19)*falloff(u,.169)
  // Map the temple and eye socket back to the same polar distribution
  // used by the skull. Occlusion stays anchored while the head turns.
  const az=u*2*Math.PI, x=72*Math.sin(az-.59*Math.sin(az))
  const well=falloff(x-30,20)*falloff(y+5,11)
  const side=falloff(x-12,5)*falloff(y+27,20)
  const hollow=falloff(x-44,15)*falloff(y+52,27)
  const groove=falloff(x-17+.34*(y+45),3.9)*falloff(y+53,13)
  const lip=falloff(x,19)*falloff(y+77,4.8)
  const flush=falloff(x-43,17)*falloff(y+23,13)
  const wear=falloff(y+14-.09*(x-30),2.8)*falloff(x-32,14)
  const tone=.946-rough-.72*dots+.077*bloom-.09*temple
     -falloff(u,.29)*(.21*well+.11*side+.125*hollow+.105*groove+.16*lip+.16*wear)
  const texel=n=>Math.round(255*Math.max(0,Math.min(1,n)))
  const k=(j*width+i)*4
  pixel[k]=texel(tone+.047*flush);pixel[k+1]=texel(tone-.035*rnd()-.053*flush)
  pixel[k+2]=texel(tone-.047*rnd()-.033*temple-.056*flush);pixel[k+3]=255
  detail[k]=130+44*bloom+43*(rnd()-.5)-72*dots
  detail[k+1]=208-54*nose-30*brow+22*dots+16*bloom
  detail[k+3]=255
 }
 const bumpMap=tile(detail,width,height)
 return {map:tile(pixel,width,height),bumpMap,roughnessMap:bumpMap,bumpScale:.00039}
}
function tile(rgba,width,height){
 const map=new T.DataTexture(rgba,width,height)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.generateMipmaps=true
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.needsUpdate=true
 return map
}
