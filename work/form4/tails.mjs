import * as T from 'three'

// Static sweep in the body frame. The rings, arc UVs, dark collars, pale
// tips and follicles share one transported frame on each of the five arcs.
// Digitised landmarks of the upper, middle and lower arcs in the side
// drawing. Depth order is designed to keep each brush clear of the rump.
const curves=[
 [[-.28,.039,-1.754],[-.47,-.078,-2.16],[-.63,-.377,-2.63],[-.75,-.641,-3.09],[-.84,-.725,-3.53],[-.83,-.657,-3.94]],
 [[-.14,.039,-1.754],[-.16,-.148,-2.28],[-.21,-.407,-2.79],[-.28,-.891,-3.33],[-.34,-1.091,-3.96],[-.32,-.976,-4.57]],
 [[0,.039,-1.754],[-.06,.279,-2.21],[-.16,.759,-2.73],[-.22,.998,-3.18],[-.30,.981,-3.78],[-.29,.969,-4.18],[-.22,1.228,-4.73],[-.19,1.306,-4.965]],
 [[.14,.039,-1.754],[.258,.183,-2.29],[.37,.487,-2.89],[.458,.609,-3.32],[.474,.529,-3.94],[.446,.384,-4.53],[.432,.616,-5.24],[.39,.632,-5.45]],
 [[.28,.039,-1.754],[.55,.113,-2.34],[.72,.195,-3.01],[.834,.058,-3.55],[.89,-.128,-4.05],[.853,-.146,-4.45],[.836,.029,-4.892],[.781,.037,-5.14]]
]
export function tails(root){
 const body=root.getObjectByName('豹躯'),nodes=body.children.slice()
 const all=nodes.filter(m=>m.material?.name==='tail')
 if(all.length!==5)throw Error('Expected five Zheng tail chains')
 all.forEach((mesh,i)=>{
  const tuft=nodes[nodes.indexOf(mesh)+1]
  const curve=new T.CatmullRomCurve3(curves[i].map(a=>new T.Vector3(...a)))
  const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal
  const u=new T.Vector3(1,0,0),v=new T.Vector3(),w=new T.Vector3()
  if(p.count!==45*17||!tuft?.isGroup)throw Error('Unexpected tail layout')
  for(let k=0;k<=44;k++){
   const t=k/44,center=curve.getPointAt(t)
   curve.getTangentAt(t,w)
   u.addScaledVector(w,-u.dot(w)).normalize()
   v.crossVectors(w,u).normalize()
   const radius=.152-.059*t+.002*Math.sin(k*.92)
   for(let j=0;j<17;j++){
    const a=j*Math.PI/8,dx=Math.cos(a),dy=Math.sin(a)
    const norm=u.clone().multiplyScalar(dx).addScaledVector(v,dy)
    const q=center.clone().addScaledVector(norm,radius)
    const h=k*17+j
    p.setXYZ(h,q.x,q.y,q.z)
    n.setXYZ(h,norm.x,norm.y,norm.z)
   }
   if(k===44)tuft.position.copy(center)
  }
  p.needsUpdate=n.needsUpdate=true
  mesh.geometry.computeBoundingBox()
  mesh.geometry.computeBoundingSphere()
  tuft.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(u,v,w))
  tuft.scale.set(1.117,1.066,1.097)
 })
}
