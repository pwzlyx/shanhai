import * as T from 'three'

// Keep the user's chosen orbit intact. Only the rendered view moves in front
// of a rock or trunk. The lens widens to keep the subject at the same scale.
export function framing(ground,plants,height){
 const rocks=ground.getObjectByName('涧石与倒木')
 rocks.updateWorldMatrix(true,true)
 const objects=rocks.children.map(root=>({root,bounds:new T.Box3().setFromObject(root)}))
 const stem=plants.userData.stems
 const cast=new T.Raycaster(),point=new T.Vector3(),view=new T.PerspectiveCamera()
 const dir=cast.ray.direction
 return (camera,target)=>{
  cast.ray.origin.copy(target)
  dir.subVectors(camera.position,target)
  const length=dir.length()
  if(length<.38)return camera
  dir.normalize()
  cast.far=length+.13
  for(const {root,bounds} of objects){
   if(!cast.ray.intersectBox(bounds,point)||point.distanceTo(target)>cast.far)continue
   const [hit]=cast.intersectObject(root,true)
   if(hit&&hit.distance>.23)cast.far=Math.min(cast.far,hit.distance)
  }
  for(const sphere of stem){
   if(cast.ray.intersectSphere(sphere,point))cast.far=Math.min(cast.far,point.distanceTo(target))
  }
  for(let t=.22;t<=cast.far;t+=.09){
   cast.ray.at(t,point)
   if(point.y<Math.max(-.14,height(point.x,point.z))+.105){cast.far=t;break}
  }
  const available=Math.max(.23,cast.far-.13)
  if(available>=length-.0001)return camera
  view.copy(camera,false)
  view.position.copy(target).addScaledVector(dir,available)
  view.zoom*=Math.max(.46,available/length)
  view.updateProjectionMatrix()
  return view
 }
}
