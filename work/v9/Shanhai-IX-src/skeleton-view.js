import * as T from 'three'

// World-space debug view of the live rig. It is hidden from the water camera.
export function skeletonView(rig){
 const group=new T.Group()
 const prop=rig.sockets.weapon
 const links=rig.links.filter(([a])=>a!==prop)
 const joints=[...new Set(links.flat())]
 const marker=rig.links.find(([a])=>a===prop)
 if(marker){links.push(marker);joints.push(...marker)}
 const lines=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(links.length*6),3),colors=[]
 for(const [a] of links){
  const c=new T.Color(a===rig.sockets.weapon?0xffac4b:a.name.startsWith('left.')?0x67e3ed:0xfff2c7)
  colors.push(c.r,c.g,c.b,c.r,c.g,c.b)
 }
 lines.setAttribute('position',p);lines.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const bright={transparent:true,depthTest:false,depthWrite:false,fog:false}
 const segments=new T.LineSegments(lines,new T.LineBasicMaterial({...bright,vertexColors:true}))
 const nodes=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({...bright,color:0xffd57a}),joints.length)
 const temp=new T.Matrix4(),v=new T.Vector3()
 segments.frustumCulled=nodes.frustumCulled=false
 segments.renderOrder=20;nodes.renderOrder=21;group.renderOrder=20
 group.add(segments,nodes);group.visible=false
 function draw(enabled){
  group.visible=!!enabled
  if(!enabled)return
  rig.root.updateMatrixWorld(true)
  const skip=marker&&!prop.visible?2:0
  lines.setDrawRange(0,links.length*2-skip)
  nodes.count=joints.length-skip
  let i=0
  for(const pair of links)for(const bone of pair){
   v.setFromMatrixPosition(bone.matrixWorld);p.setXYZ(i++,v.x,v.y,v.z)
  }
  for(let j=0;j<joints.length;j++){
   v.setFromMatrixPosition(joints[j].matrixWorld)
   nodes.setMatrixAt(j,temp.makeScale(.028,.028,.028).setPosition(v))
  }
  nodes.instanceMatrix.needsUpdate=p.needsUpdate=true
 }
 return {draw,group}
}
