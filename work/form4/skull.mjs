import {Box3,Matrix3,Matrix4,MathUtils,Sphere,Vector3} from 'three'

const {abs,sign,exp,sqrt}=Math
const ease=MathUtils.smoothstep
const bell=(x,r)=>exp(-x*x/(r*r))
const fitted=new WeakSet()

// All attachments, including the submandibular skin, share this one
// neutral map. +Z points toward the nose. The occipital seam stays put.
function neutral(p){
 const {x,y,z}=p
 if(z<=-.42)return p
 const u=abs(x),d=sign(x)
 const weight=ease(z,-.42,.16)
 const face=ease(z,.17,.61)
 const muzzle=ease(z,.476,.891)*(1-ease(y,-.14,.095))
 const masseter=bell(z-.231,.446)*bell(y+.208,.264)*ease(u,.227,.716)
 const zygoma=bell(z-.446,.312)*bell(y-.024,.146)*ease(u,.312,.679)
 const bridge=bell(x,.213)*bell(y+.035,.251)*face
 const cheek=bell(u-.447,.142)*bell(y+.114,.118)*face
 const pad=bell(u-.29,.178)*bell(y+.292,.15)*muzzle
 const lip=ease(-y,.111,.407)*ease(z,.514,.83)*ease(u,.085,.354)
 const nasal=bell(x,.162)*bell(y+.132,.117)*ease(z,.522,.876)
 const jowl=ease(u,.251,.64)*ease(-y,.06,.464)*ease(z,-.21,.36)
 const lower=ease(-y,.402,.818)*ease(z,.163,.691)
 const rim=y-.134-.216*(u-.312)
 const orbit=bell(u-.311,.159)*bell(rim,.141)*face
 const crown=ease(y,.557,1.398)*(1-ease(u,.21,.396))
 const pinna=ease(y,.264,.712)*ease(u,.273,.641)

 // The cheekbone passes under the orbital rim. The larger masseter
 // fills the lower cheek behind a slight narrowing of the whisker pads.
 const horizontal=.028*zygoma+.026*masseter-.045*cheek-.112*jowl
  +u*(.177*bridge-.107*muzzle-.221*lower-.124*pinna+.076*crown)
  -.195*(u-.328)*orbit*ease(u,0,.074)
 const vertical=.024*zygoma-.049*masseter-.02*cheek
  -.048*rim*orbit-.159*(u-.31)*orbit
  -.021*bridge+.019*pad-.058*muzzle-.043*lip+.025*jowl
  +(.104+.067*ease(u,.094,.369))*lower
  +(.132+.008*d)*pinna-.067*crown

 // Shorten the rostrum more strongly below the eyes. Keep the rhinarium
 // forward of both maxillary pads. Round the two mandibular corners.
 const shortening=.159*ease(z,.572,1.169)+.042*ease(z,.288,.936)
 const depth=-shortening+.017*orbit+.038*bridge+.022*pad+.052*nasal
  -.018*masseter-.026*cheek-.05*lower-.03*pinna+.018*crown
 p.set(x+d*weight*horizontal*ease(u,0,.021),y+weight*vertical,z+weight*depth)
 return p
}

// Build local planes on the Form III correspondence. Distances are neutral
// head coordinates. The canthi, lid crease and arch follow a common slope.
function shape(p,canine,jaw,cavity){
 const {x,y,z}=neutral(p)
 if(z<=-.42)return p
 const u=abs(x),side=sign(x)
 const w=ease(z,-.42,-.038)
 const front=ease(z,.18,.565)
 const level=y-.128-.254*(u-.31)
 const orbit=bell(u-.313,.16)*bell(level,.115)*front
 const brow=bell(u-.304,.205)*bell(level-.115,.088)*front
 const shelf=bell(u-.44,.187)*bell(y-.010-.20*(u-.42),.094)*front
 const temple=bell(z-.16,.372)*bell(y-.245,.18)*ease(u,.358,.633)
 const arch=bell(y+.026-.193*(z-.293),.151)*bell(z-.27,.38)*ease(u,.315,.682)
 const cheek=bell(z-.251,.369)*bell(y+.215,.176)*ease(u,.272,.61)
 const stop=bell(u-.174,.088)*bell(y-.064,.13)*front
 const nasal=bell(x,.176)*bell(y+.055,.21)*front
 const crest=bell(x,.116)*bell(y-.39,.17)*front
 const snout=ease(-y,.035,.37)*ease(z,.42,.821)
 const lip=bell(u-.18,.148)*bell(y+.427,.115)*ease(z,.698,.909)
 const crease=bell(u-.359,.111)*bell(y+.26+.634*(u-.373),.168)*front
 const chin=ease(-y,.416,.694)*ease(z,.29,.671)
 const jowl=ease(-y,.19,.558)*bell(z-.34,.265)
 const ear=ease(u,.33,.665)*ease(y,.264,.65)
 // Seat the outer lip against the premolar pad where the lower mandible
 // rises behind the lower incisors. Taper the lift before the throat.
 const seal=jaw ? ease(z,.485,.774)*bell(y+.565,.095)*(.51+.49*ease(u,.034,.22)) : 0

 // Recess the eye between the bony brow and lower rim. Reduce the round
 // cheek at the jaw angle and keep a broad, forward-facing whisker pad.
 const dx=.11*(u-.318)*orbit-.036*temple+.018*arch-.042*cheek
  -.026*stop-.018*crease-.108*u*snout+.011*lip-.041*u*chin-.024*ear+.158*u*seal
 const dy=.241*level*orbit-.008*brow+.008*shelf+.035*arch-.015*temple
  -.018*cheek-.017*lip+.012*snout-.029*chin+(jaw ? .016 : -.065)*jowl+.092*ear+.068*seal
 const dz=-.035*orbit+.029*brow+.026*shelf+.025*arch-.044*cheek
  -.055*stop-.026*nasal+.026*crest-.013*crease+.024*lip
  +.008*snout+.071*chin-.032*ear+.04*seal
 // Retract both crowns together into the closed lip. Keep the original
 // canine topology and asymmetry. No change to Transform or visibility.
 if(canine)return p.set(x*.85,y+.078,z-.124)
 p.set(x+side*w*dx*ease(u,0,.164),
  y+w*dy+(cavity ? .076*bell(z-.531,.23) : 0),z+w*dz)
 return p
}

function remap(mesh,headInverse){
 const g=mesh.geometry
 const a=g.attributes
 const hairs=!!mesh.userData.fibres
 const position=hairs?a.root:a.position
 const from=headInverse.clone().multiply(mesh.matrixWorld)
 const to=from.clone().invert()
 const canine=mesh.name==='狰 · 上犬齿',jaw=mesh.parent.name==='颔'||mesh.parent.parent?.name==='颔'
 const cavity=mesh.name==='狰 · 口腔暗部'
 const warp=q=>shape(q.applyMatrix4(from),canine,jaw,cavity).applyMatrix4(to)
 const src=new Vector3(),q=new Vector3()
 const x=new Vector3(),y=new Vector3(),z=new Vector3()
 const frame=new Matrix4(),jac=new Matrix3(),dual=new Matrix3()
 const n=new Vector3(),along=new Vector3(),across=new Vector3()
 const delta=.0001
 const box=new Box3()
 const count=hairs?g.instanceCount:position.count
 function column(out,k){
  out.copy(src)
  out[k]+=delta
  return warp(out).sub(q).multiplyScalar(1/delta)
 }
 for(let i=0;i<count;i++){
  src.fromBufferAttribute(position,i)
  warp(q.copy(src))
  position.setXYZ(i,q.x,q.y,q.z)
  if(!hairs)continue

  // Transform each hair in its local follicle frame. Vectors take the
  // forward Jacobian. The surface normal takes its inverse transpose.
  // Project lift onto the new normal so the shaft cannot point inward.
  box.expandByPoint(q)
  a.sourcePoint.setXYZ(i,q.x,q.y,q.z)
  frame.makeBasis(column(x,'x'),column(y,'y'),column(z,'z'))
  jac.setFromMatrix4(frame)
  dual.copy(jac).invert().transpose()
  n.fromBufferAttribute(a.normal,i)
  along.fromBufferAttribute(a.spine,i)
  across.crossVectors(n,along).normalize().applyMatrix3(jac)
  n.applyMatrix3(dual)
  const scale=n.length()
  n.multiplyScalar(1/scale)
  along.applyMatrix3(jac)
  along.addScaledVector(n,-n.dot(along))
  position.setW(i,position.getW(i)*sqrt(across.length()))
  a.spine.setXYZW(i,along.x,along.y,along.z,a.spine.getW(i)/scale)
  a.normal.setXYZ(i,n.x,n.y,n.z)
 }
 position.needsUpdate=true
 if(hairs){
  a.normal.needsUpdate=a.spine.needsUpdate=a.sourcePoint.needsUpdate=true
  g.boundingBox=box.expandByScalar(.61)
  g.boundingSphere=g.boundingBox.getBoundingSphere(new Sphere())
 }else{
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.computeBoundingSphere()
 }
 // Corneal refraction uses the existing registered iris coordinates,
 // not the current vertex position. Bias both pupils toward one point
 // in front of the animal without rotating the lids or moving the eye.
 if(a.restEye){
  const iris=a.restEye
  for(let i=0;i<iris.count;i++){
   const u=iris.getX(i),d=sign(u)
   iris.setXYZ(i,u+.008*d-.0024,iris.getY(i)+.002,iris.getZ(i)-.0045)
  }
  iris.needsUpdate=true
 }
}

export function fitSkull(root){
 const head=root.getObjectByName('独角')
 if(!head)throw Error('No Zheng head frame')
 if(fitted.has(head))return root
 head.updateWorldMatrix(true,true)
 const headInverse=head.matrixWorld.clone().invert()
 head.traverseVisible(m=>{
  if(m.isMesh)remap(m,headInverse)
 })
 fitted.add(head)
 return root
}
