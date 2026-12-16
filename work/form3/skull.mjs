import {Box3,Matrix3,Matrix4,MathUtils,Sphere,Vector3} from 'three'

const {abs,sign,exp,sqrt}=Math
const ease=MathUtils.smoothstep
const bell=(x,r)=>exp(-x*x/(r*r))
const fitted=new WeakSet()

// All attachments, including the submandibular skin, share this one
// neutral map. +Z points toward the nose. The occipital seam stays put.
function shape(p){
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

function remap(mesh,headInverse){
 const g=mesh.geometry
 const a=g.attributes
 const hairs=!!mesh.userData.fibres
 const position=hairs?a.root:a.position
 const from=headInverse.clone().multiply(mesh.matrixWorld)
 const to=from.clone().invert()
 const warp=q=>shape(q.applyMatrix4(from)).applyMatrix4(to)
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
