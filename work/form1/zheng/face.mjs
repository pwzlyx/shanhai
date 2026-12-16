import * as T from 'three'


// Keep the eye apertures and their lids registered. Carry the lips, pads,
// nostrils and whisker follicles through the same deformation in head space.
export function sculpt(root){
 const head=root.getObjectByName('独角')
 const p=new T.Vector3()
 const ease=T.MathUtils.smoothstep
 const inverse=head.matrixWorld.clone().invert()
 head.traverseVisible(m=>{
  if(!m.isMesh)return
  if(m.userData.groom)return
  // In this closed-mouth pose only the exposed pair breaks the lip line.
  if(m.material.name==='enamel'){m.visible=false;return}
  const g=m.geometry,a=g.attributes
  if(m.material.name==='iris')g.setAttribute('restEye',a.position.clone())
  const from=new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld)
  const back=from.clone().invert()
  for(let i=0;i<a.position.count;i++){
   p.fromBufferAttribute(a.position,i).applyMatrix4(from)
   const {x,y,z}=p,u=Math.abs(x)
   const snout=ease(z,.34,.91)*(1-ease(y,-.061,.114))
   const pad=ease(z,.36,.82)*ease(u,.096,.234)*(1-ease(y,-.087,.025))
   const ear=a.coatRegion?.getX(i)===4?ease(y,.324,.85):0
   p.y+=-.056*snout+.016*pad+.053*ear
   const hollow=ease(u,.37,.58)*ease(z,.05,.37)*(1-ease(y,.015,.157))*ease(y,-.37,-.11)
   p.x*=1+.046*pad-.055*ear-.126*hollow
   p.z+=.018*snout+.028*ear-.021*hollow
   const d=Math.sign(x)
   // The mouth and lower jaw remain concentric above the hyoid. Raise
   // the upper lip slightly over the canines without pushing out the chin.

   const forward=ease(z,.34,.85)
   const cheek=bell(u-.562,.204)*bell(y+.098,.204)*ease(z,.048,.36)
   const ridge=bell(u-.406,.235)*bell(y-.273-.28*(u-.318),.061)*ease(z,.31,.554)
   const hollowOrb=bell(u-.341,.173)*bell(y-.074-.27*(u-.32),.051)*ease(z,.31,.54)
   const mask=bell(u-.31,.174)*bell(y-.153,.174)*ease(z,.32,.55)
   const muzzle=ease(z,.355,.805)*(1-ease(y,-.18,.061))
   const chin=m.parent.name==='颔'
   const button=bell(u-.258,.133)*bell(y+.201,.116)*ease(z,.59,.812)
   if(m.material.name==='horn'){
    const k=ease(y,.465,1.31)
    p.x*=1+.18*(1-k)
    p.z+=-.129*k+.285*k*k
    p.y+=.073*k
   }else{
    // Lower the inner brows. Each lid rim shares the same deformation as the cornea.
    p.y+=mask*(-.24*(y-.146)+.046*(u-.35)-.008)
    p.z+=.089*ridge-.014*hollowOrb
    p.x+=d*(.017*ridge+.055*cheek)
    p.y-=.029*ridge+.031*cheek
    p.x*=1+.079*muzzle-.061*ease(y,.056,.42)*(1-ear)
    p.y-=.043*muzzle+.043*button
    p.z+=.091*muzzle+.036*button+.055*cheek
    if(chin){
     p.y-=.089*forward
     p.x*=1.049
     p.z+=.002*forward
    }else{
     p.y+=(.065*bell(u-.288,.099)-.164*ease(u,.288,.469)+.026*bell(u,.065))*ease(z,.24,.67)*bell(y+.327,.141)
     p.z+=.038*bell(y-.483,.128)*bell(z-.288,.184)*bell(x,.248)
    }
    // Break up the transition between forehead and keratin socket.
    const hairline=bell(y-.601,.105)*bell(z-.213,.209)*bell(u-.184,.104)
    p.y+=(.061+.021*Math.sin(66*x+12*z))*hairline
    p.x+=d*.128*ear
    p.y-=ear*(.167+.032*d+.09*ease(u,.57,.73))
    p.z-=.162*ear
    const brow=ease(y,.14,.296)*(1-ease(y,.384,.59))*ease(z,.42,.621)*bell(x,.195)
    p.z+=brow*(.029+.014*Math.cos(59*x+4*y))
    if(m.material.name==='wet'&&i>=440){
     p.x*=1.062
     p.y-=.005
    }
   }
   p.applyMatrix4(back)
   a.position.setXYZ(i,p.x,p.y,p.z)
  }
  a.position.needsUpdate=true
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.computeBoundingSphere()
 })
 maw(head)
 whiskers(head.getObjectByName('狰 · 触须'),head.getObjectByName('狰 · 颧弓、眼眶、吻部'))
}

function replaceShader(material,key,transform){
 const previous=material.onBeforeCompile
 material.customProgramCacheKey=()=>key
 material.onBeforeCompile=function(s,r){
  previous.call(material,s,r)
  if(material.name==='iris')s.vertexShader='attribute vec3 restEye;\n'+s.vertexShader.replace('zhEyeP=position;', 'zhEyeP=restEye;')
  s.fragmentShader=transform(s.fragmentShader)
 }
}

// Vary specular width across the soft wing, the wet nasal plane and the
// nostril recess. The tiny anterior surface of the eye reflects the same
// surroundings as the rest of the scene when the HDR map is available.
export function optics(root){
 const head=root.getObjectByName('独角')
 // Under MSAA an edge sample of a subpixel horn ring can evaluate an
 // extrapolated, slightly negative colour at the pixel centre. Prevent
 // sqrt of this value from contaminating the HDR resolve and lens filter.
 const horn=head.children
  .flatMap(node=>node.children).find(m=>m.material?.name==='horn').material
 replaceShader(horn,'visual1-zheng-keratin',source=>source
  .replace('sqrt(vColor.r)','sqrt(clamp(vColor.r,0.,1.))')
  .replace('normal=zdNormal;',`
    if(any(isnan(zdNormal))||any(isinf(zdNormal)))zdNormal=zdN;
    normal=zdNormal;`))
 const cornea=head.getObjectByName('狰 · 角膜').material
 replaceShader(cornea,'visual1-zheng-cornea',source=>source
  .replace('vec2(1.,.768)','vec2(1.,.716)')
  .replace('.243-pupilAA,.259+pupilAA','.281-pupilAA,.292+pupilAA')
  .replace('vec3(.702,.339,.070)','vec3(.714,.441,.14)')
  .replace('vec3(.278,.093,.021)','vec3(.232,.136,.037)')
  .replace('float meniscus=',`
   #ifdef USE_ENVMAP
    vec3 skyImage=getIBLRadiance(viewEye,cornea,.067);
    windowEye=windowEye*.44+min(vec3(8.),skyImage)*(.186+fresEye)*openingEye;
   #endif
   float meniscus=`))
 const nose=head.children.find(m=>m.material?.name==='wet').material
 replaceShader(nose,'visual1-zheng-dermis',source=>source
  .replace('(.76-.12*zdWing)','(.96-.16*zdWing)')
  .replace('vec3(1.11,.988,.812)','vec3(.466,.559,.572)')
  .replace('zdSample.a+.012+.122*zdWing,.232,.62','zdSample.a+.018+.148*zdWing,.263,.65')
  .replace('totalSpecular*zdOuter*(1.-.16*zdWing)','min(totalSpecular,vec3(.33,.321,.307))*zdOuter*(.819-.198*zdWing)'))
}

const bell=(x,w)=>Math.exp(-x*x/(w*w))
const P=(...a)=>new T.Vector3(...a)
function tooth(d){
 const shape=new T.CatmullRomCurve3([P(.291*d,-.305,.959),P(.337*d,-.407,.97),P(.348*d,-.516,.947),P(.351*d,-.624+.009*d,.888)])
 const g=new T.TubeGeometry(shape,26,1,19,false)
 const p=g.attributes.position,c=new T.Color(),rgb=[]
 for(let i=0;i<p.count;i++){
  const k=Math.floor(i/20)/26
  const root=shape.getPointAt(k)
  const angle=i%20*Math.PI/9.5
  const r=.075*(1-k)**.544+.001
  const q=P().fromBufferAttribute(p,i).sub(root)
  q.x*=.814
  q.multiplyScalar(r*(1+.024*Math.sin(angle*7+k))).add(root)
  p.setXYZ(i,q.x,q.y,q.z)
  c.setHex(0x6d321e).lerp(new T.Color(0xe9d6aa),T.MathUtils.smoothstep(k,.19,.723)).multiplyScalar(.94+.06*Math.sin(14*angle+k))
  rgb.push(...c.toArray())
 }
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.computeVertexNormals()
 return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.409}))
}

function maw(head){
 const lining=new T.MeshStandardMaterial({color:0x251211,roughness:.43})
 const cavity=new T.Mesh(new T.SphereGeometry(1,58,28),lining)
 cavity.scale.set(.394,.089,.299)
 cavity.position.set(0,-.496,.69)
 cavity.name='狰 · 口腔暗部'
 head.add(cavity)
 const main=head.getObjectByName('狰 · 颧弓、眼眶、吻部').geometry.attributes.position
 for(const d of [-1,1]){
  const tusk=tooth(d)
  tusk.name='狰 · 上犬齿'
  tusk.castShadow=tusk.receiveShadow=true
  head.add(tusk)
  const path=[]
  for(let j=0;j<=31;j+=2){
   const anchor=P().fromBufferAttribute(main,145*17+72+d*j)
   anchor.y-=.006
   anchor.z+=.004
   path.push(anchor)
  }
  const rim=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),48,.014,10,false),lining)
  rim.name='狰 · 唇缘'
  head.add(rim)
 }
}

function whiskers(mesh,face){
 let seed=2661
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const a=face.geometry.attributes.position,p=[],colors=[],idx=[]
 for(const d of [-1,1])for(let i=0;i<35;i++){
  const brow=i>=29
  const row=brow?46+Math.floor(6*rnd()):21+(i%4)*2+Math.round(rnd()*1.5)
  const col=brow?12+Math.round(11*rnd()):10+Math.floor(i/4)*2+Math.round(rnd()*2.4)
  const origin=P().fromBufferAttribute(a,row*145+72+d*col)
  const length=(brow?.22:.726)*(.34+rnd()*.86)
  const h=brow?.157+.118*rnd():.042*(row-25)-rnd()*.25
  const z=brow?-.12:-.051-.285*rnd()
  const arch=(brow?.099:.118)+.128*rnd()
  const width=(brow?.00135:.00205)*(.617+.68*rnd())
  const pigment=new T.Color(rnd()<.109?0x74655b:0xefe5d2)
  const start=p.length/3,steps=25
  for(let j=0;j<=steps;j++){
   const t=j/steps,m=t*(1-t)
   const center=P(origin.x+d*length*t,origin.y+h*t+arch*m*2.06,origin.z+z*t*t+.215*m-.012)
   const dir=P(d*length,h+arch*2.06*(1-2*t),2*z*t+.215*(1-2*t)).normalize()
   const up=P().crossVectors(dir,P(0,0,1)).normalize(),front=P().crossVectors(dir,up)
   const tone=new T.Color(0x6e5141).lerp(pigment,T.MathUtils.smoothstep(t,0,.255))
   for(let k=0;k<5;k++){
    const r=width*(1-.955*t),phase=k*Math.PI*.4
    const q=center.clone().addScaledVector(up,r*Math.cos(phase)).addScaledVector(front,r*Math.sin(phase))
    p.push(...q.toArray())
    colors.push(...tone.toArray())
    if(j){
     const a=start+(j-1)*5+k,b=start+(j-1)*5+(k+1)%5
     idx.push(a,b,a+5,b,b+5,a+5)
    }
   }
  }
 }
 mesh.geometry=new T.BufferGeometry()
 mesh.geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
 mesh.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 mesh.geometry.setIndex(idx)
 mesh.geometry.computeVertexNormals()
 mesh.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.54})
}
