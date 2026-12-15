// Local directional shadow. Install after makeSunCache, before any render.
// The tracked subtrees own their geometry, skeleton, textures and materials.
import * as T from 'three'

const resolution=1024
const fragment=`
 uniform highp sampler2D shContactDepth;
 uniform mat4 shContactMatrix;
 uniform float shContactStep;
 uniform bool shContactOn;
 float shContactVisibility(vec3 world){
  vec3 clip=(shContactMatrix*vec4(world,1.)).xyz;
  vec3 t=clip*.5+.5;
  // Project the geometric receiver plane, independent of the shading normal.
  // Take derivatives before the local-frustum branch. Slope is depth/texel.
  const float size=${resolution}.;
  vec3 n=cross(dFdx(t),dFdy(t));
  vec2 slope=-n.xy*(n.z/(n.z*n.z+1.e-30))/size;
  slope=clamp(slope,vec2(-4.*shContactStep),vec2(4.*shContactStep));
  float edge=max(abs(clip.x),abs(clip.y));
  if(edge>=.995||abs(clip.z)>=1.)return 1.;
  vec2 p=t.xy*size-.5;
  vec2 centre=floor(p+.5);
  float lit=0.;
  // Quadratic B-spline weights sum to one and vary smoothly across texels.
  for(int y=-1;y<=1;++y)for(int x=-1;x<=1;++x){
   vec2 tap=centre+vec2(float(x),float(y));
   vec2 delta=tap-p;
   vec2 r=abs(delta),tail=1.5-r;
   vec2 w=mix(.75-r*r,.5*tail*tail,step(vec2(.5),r));
   float z=texture2D(shContactDepth,(tap+.5)/size).r;
   float gap=z-t.z-dot(delta,slope)+.43*shContactStep;
   lit+=w.x*w.y*smoothstep(-.2*shContactStep,.2*shContactStep,gap);
  }
  return mix(lit,1.,smoothstep(.90,.995,edge));
 }
`

// Gather visibility terms before applying the first directional light. Other
// light types, fill lights, the cloud multiplier and indirect light stay intact.
function patch(source){
 const at='getDirectionalLightInfo( directionalLight, directLight );'
 const code=source.replace('#include <lights_fragment_begin>',T.ShaderChunk.lights_fragment_begin)
 const start=code.indexOf(at),end=code.indexOf('RE_Direct(',start)
 const native=/directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]+);/
 const solar=/directLight\.color\*=(eSunTest\([^;]+);/
 const block=code.slice(start,end)
 if(start<0||end<0||!native.test(block)||block.includes('eSunTest')&&!solar.test(block))
  throw Error('Contact shadows require Three r180 lighting and installation after the sun cache')
 const combined=block.replace(at,at+`
   #if UNROLLED_LOOP_INDEX == 0
    float shStaticVis=1.,shNativeVis=1.;
   #endif
 `).replace(solar,'shStaticVis=$1;').replace(native,`
   #if UNROLLED_LOOP_INDEX == 0
    shNativeVis=$1;
   #else
    $&
   #endif
 `)+`
   #if UNROLLED_LOOP_INDEX == 0
    if(shContactOn){
     vec3 shWorld=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
     directLight.color*=min(min(shStaticVis,shNativeVis),shContactVisibility(shWorld));
    }else{
     directLight.color*=shStaticVis;
     directLight.color*=shNativeVis;
    }
   #endif
 `
 return fragment+code.slice(0,start)+combined+code.slice(end)
}

export function makeContact(renderer,scene,dir){
 if(!scene?.isScene||!dir?.isVector3||!Number.isFinite(dir.lengthSq())||!dir.lengthSq())throw TypeError('Expected Scene and a direction to the sun')
 const map=new T.WebGLRenderTarget(resolution,resolution,{
  format:T.RedFormat,depthTexture:new T.DepthTexture(resolution,resolution,T.UnsignedIntType),
  magFilter:T.NearestFilter,minFilter:T.NearestFilter
 })
 const view=new T.OrthographicCamera(),casters=new T.Scene()
 // Retain a single depth target and proxy set across changes of direction.
 const basis=new T.Matrix4(),inverse=new T.Matrix4(),captured=new T.Vector3()
 function orient(){
  if(captured.distanceToSquared(dir)<1.e-14)return
  captured.copy(dir);view.position.copy(dir).normalize()
  view.up.set(0,1,0)
  if(Math.abs(view.position.y)>.99999)view.up.set(0,0,1)
  view.lookAt(0,0,0);view.updateMatrixWorld()
  basis.extractRotation(view.matrixWorld);inverse.copy(basis).transpose()
 }
 const u={shContactOn:{value:false},shContactStep:{value:0},shContactDepth:{value:null},shContactMatrix:{value:new T.Matrix4()}}
 const stats={resolution,tracked:0,span:3,texel:6/resolution}
 const roots=new Map(),records=new Map(),hooks=new Map(),bounds=new WeakMap()
 const box=new T.Box3(),part=new T.Box3(),shift=new T.Box3(),project=new T.Matrix4(),point=new T.Vector3()
 const depth=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false})
 const hidden=new T.MeshDepthMaterial({visible:false})
 const cuts=new Map()
 let disposed=false
 function install(m){
  if(Array.isArray(m)){m.forEach(install);return}
  if(!(m?.isMeshStandardMaterial||m?.isMeshLambertMaterial)||hooks.has(m))return
  const before=m.onBeforeCompile,key=m.customProgramCacheKey,id=key.call(m)
  function after(s,r){
   before.call(this,s,r)
   Object.assign(s.uniforms,u);s.fragmentShader=patch(s.fragmentShader)
  }
  m.onBeforeCompile=after;m.customProgramCacheKey=()=>id+'|sh-contact-1';m.needsUpdate=true
  hooks.set(m,()=>{if(m.onBeforeCompile===after){m.onBeforeCompile=before;m.customProgramCacheKey=key;m.needsUpdate=true}})
 }
 function track(root){
  if(!root?.isObject3D||disposed)throw TypeError('Expected a live Object3D')
  roots.set(root,(roots.get(root)||0)+1);stats.tracked=roots.size
  let released=false
  return ()=>{
   if(released||disposed)return
   released=true
   if(roots.get(root)>1){roots.set(root,roots.get(root)-1);return}
   roots.delete(root);stats.tracked=roots.size
   for(const [mesh,p] of records){
    let a=mesh
    while(a&&!roots.has(a))a=a.parent
    if(!a){casters.remove(p);records.delete(mesh)}
   }
   if(!roots.size)off()
  }
 }
 function material(m){
  if(!m?.visible||!m.depthWrite||!m.colorWrite||m.transparent||m.isShaderMaterial)return hidden
  if(!m.alphaTest&&!m.displacementMap)return depth
  let d=cuts.get(m)
  if(!d){d=depth.clone();cuts.set(m,d)}
  const map=m.alphaTest?m.map??null:null,alpha=m.alphaTest?m.alphaMap??null:null,displacement=m.displacementMap??null
  if(map!==d.map||alpha!==d.alphaMap||displacement!==d.displacementMap)d.needsUpdate=true
  d.map=map;d.alphaMap=alpha;d.alphaTest=m.alphaTest;d.opacity=m.opacity
  d.displacementMap=displacement;d.displacementScale=m.displacementScale??1;d.displacementBias=m.displacementBias??0
  return d
 }
 function bound(attr){
  const version=attr.isInterleavedBufferAttribute?attr.data.version:attr.version
  let b=bounds.get(attr)
  if(!b||b.version!==version){b={version,box:new T.Box3().setFromBufferAttribute(attr)};bounds.set(attr,b)}
  return b.box
 }
 function include(mesh){
  if(!mesh.isMesh||mesh.isInstancedMesh||mesh.isBatchedMesh||records.get(mesh)?.visible)return
  const g=mesh.geometry,pos=g?.attributes.position
  if(!pos?.count||pos.isGLBufferAttribute||!g.drawRange.count||mesh.isSkinnedMesh&&!mesh.skeleton)return
  const mats=Array.isArray(mesh.material)?mesh.material.map(material):material(mesh.material)
  if(mats===hidden||Array.isArray(mats)&&!mats.some(m=>m!==hidden))return
  let p=records.get(mesh)
  if(!p){
   p=mesh.isSkinnedMesh?new T.SkinnedMesh(g,mats):new T.Mesh(g,mats)
   p.matrixAutoUpdate=false;p.frustumCulled=false
   records.set(mesh,p);casters.add(p)
  }
  p.visible=true;p.geometry=g;p.material=mats;p.matrix.copy(mesh.matrixWorld)
  p.morphTargetInfluences=mesh.morphTargetInfluences
  // Bounds only frame the light. The depth vertex shader evaluates the full
  // skin and morph deformation using this frame's live buffers.
  part.copy(bound(pos))
  if(g.morphAttributes.position?.length){
   stats.morph++
   for(const [i,a] of g.morphAttributes.position.entries()){
    const weight=p.morphTargetInfluences[i]
    if(!weight)continue
    if(!g.morphTargetsRelative){part.union(bound(a));continue}
    shift.copy(bound(a))
    part.min.addScaledVector(weight>0?shift.min:shift.max,weight)
    part.max.addScaledVector(weight>0?shift.max:shift.min,weight)
   }
  }
  if(p.isSkinnedMesh){
   stats.skinned++
   p.skeleton=mesh.skeleton;p.bindMode=mesh.bindMode
   p.bindMatrix.copy(mesh.bindMatrix);p.bindMatrixInverse.copy(mesh.bindMatrixInverse)
   for(const bone of p.skeleton.bones)if(bone)box.expandByPoint(point.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse))
  }
  if(pos.usage===T.DynamicDrawUsage||pos.usage===T.StreamDrawUsage)stats.dynamic++
  box.union(part.applyMatrix4(project.multiplyMatrices(inverse,p.matrix)))
  stats.casters++
  stats.draws+=Array.isArray(mats)?g.groups.filter(gr=>mats[gr.materialIndex]?.visible).length:1
 }
 function fit(){
  const dim=box.getSize(point),extent=Math.max(dim.x,dim.y)
  let span=stats.span
  while(extent>span*1.7)span*=2
  while(span>3&&extent<span*.75)span/=2
  const texel=2*span/resolution,far=Math.max(32,Math.ceil(dim.z+6*span))
  stats.span=span;stats.texel=texel
  box.getCenter(point)
  point.x=Math.round(point.x/texel)*texel;point.y=Math.round(point.y/texel)*texel
  point.z=Math.ceil(box.max.z)+span
  view.position.copy(point).applyMatrix4(basis)
  Object.assign(view,{left:-span,right:span,top:span,bottom:-span,near:.05,far})
  view.updateProjectionMatrix();view.updateMatrixWorld()
  u.shContactMatrix.value.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse)
  u.shContactStep.value=texel/(far-view.near)
 }
 function off(){
  u.shContactOn.value=false;u.shContactDepth.value=null
  Object.assign(stats,{active:false,casters:0,draws:0,skinned:0,morph:0,dynamic:0})
 }
 function render(enabled=true){
  off()
  if(disposed||!enabled||!roots.size)return false
  orient();box.makeEmpty()
  for(const p of records.values())p.visible=false
  for(const root of roots.keys()){
   let a=root
   while(a&&a!==scene&&a.visible)a=a.parent
   if(a!==scene||!scene.visible)continue
   root.parent?.updateWorldMatrix(true,false);root.updateMatrixWorld(true)
   root.traverseVisible(include)
  }
  for(const [mesh,p] of records)if(!p.visible){casters.remove(p);records.delete(mesh)}
  if(!stats.casters||box.isEmpty()||!Number.isFinite(box.getSize(point).lengthSq()))return false
  fit()
  const target=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
  const auto=renderer.autoClear,shadow=renderer.shadowMap,{autoUpdate,needsUpdate}=shadow
  try{
   shadow.autoUpdate=false;shadow.needsUpdate=false;renderer.autoClear=false
   renderer.setRenderTarget(map);renderer.clear(false,true,false);renderer.render(casters,view)
   u.shContactDepth.value=map.depthTexture;u.shContactOn.value=stats.active=true
   return true
  }finally{
   renderer.setRenderTarget(target,face,level);renderer.autoClear=auto
   shadow.autoUpdate=autoUpdate;shadow.needsUpdate=needsUpdate
  }
 }
 function dispose(){
  if(disposed)return
  disposed=true;off();stats.tracked=0
  for(const undo of hooks.values())undo()
  for(const d of cuts.values())d.dispose()
  hooks.clear();cuts.clear();records.clear();casters.clear();roots.clear()
  depth.dispose();hidden.dispose();map.dispose()
 }
 off()
 return {install,track,render,dispose,stats}
}
