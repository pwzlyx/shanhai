import * as T from 'three'

// Static sweep in the body frame. The rings, arc UVs, dark collars, pale
// tips and follicles share one transported frame on each of the five arcs.
const curves=[
 [[-.28,.039,-1.754],[-.54,-.052,-2.26],[-.76,-.37,-2.93],[-1.01,-.936,-3.55],[-1.24,-1.16,-4.38],[-1.18,-1.118,-5.12]],
 [[-.14,.039,-1.754],[-.22,-.013,-2.35],[-.28,-.231,-3.19],[-.44,-.55,-3.99],[-.42,-.489,-4.79],[-.329,-.408,-5.45]],
 [[0,.039,-1.754],[-.032,.441,-2.33],[-.11,.817,-3.05],[-.25,1.166,-3.86],[-.269,1.534,-4.48],[-.179,1.667,-5.18]],
 [[.14,.039,-1.754],[.315,.287,-2.34],[.51,.51,-3.12],[.67,.89,-3.69],[.714,1.095,-4.204],[.63,1.052,-4.666]],
 [[.28,.039,-1.754],[.66,.016,-2.32],[1.1,-.041,-3.07],[1.252,.182,-3.713],[1.21,.349,-4.34],[1.165,.308,-4.877]]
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
   const radius=.17-.073*t+.002*Math.sin(k*.92)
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
  tuft.scale.set(1.205,1.196,1.17)
  const ends=tuft.children.find(m=>m.material?.name==='mane').geometry
  const h=ends.attributes.position
  for(let j=0;j<h.count;j++){
   const t=T.MathUtils.clamp(h.getZ(j)/.57,0,1)
   h.setY(j,h.getY(j)-.246*t*t)
  }
  ends.computeVertexNormals()
  ends.computeBoundingSphere()
 })
}
