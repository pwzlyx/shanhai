// One registered horizontal plane per view. Elevated puddles can keep IBL.
// Mirrors use a separate frustum, with the reflection plane as near clip.
import * as T from 'three'
export function makePlanar(scene,hdr){
 const surfaces=[],mats=new Set()
 let height
 scene.traverse(n=>{
  const h=n.userData.planar?.height
  if(!n.isMesh||!Number.isFinite(h)||!n.material?.isMeshStandardMaterial)return
  if(height==null)height=h
  if(h===height){surfaces.push(n);mats.add(n.material)}
 })
 const rt=surfaces.length?new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType}):null
 const mirror=new T.PerspectiveCamera(),eye=new T.Vector3(),at=new T.Vector3()
 const clip=new T.Plane(),four=new T.Vector4(),q=new T.Vector4(),mvp=new T.Matrix4()
 const u={shMirror:{value:rt?.texture},shFromWorld:{value:mvp},shWet:{value:0}}
 function install(m){
  if(!mats.has(m))return
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|sh-plane'
  m.onBeforeCompile=function(s,r){
   prior.call(this,s,r)
   Object.assign(s.uniforms,u)
   s.fragmentShader='uniform sampler2D shMirror; uniform mat4 shFromWorld; uniform float shWet;\n'+
    s.fragmentShader.replace('#include <opaque_fragment>',`
    if(shWet>.5){
     vec3 p=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
     vec3 n=(vec4(normal,0.)*viewMatrix).xyz;
     vec4 q=shFromWorld*vec4(p,1.);
     vec2 uv=(q.xy/max(q.w,.001))*.5+.5+.047*n.xz;
     float border=2.*max(abs(uv.x-.5),abs(uv.y-.5));
     float f=.035+.955*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),5.);
     vec3 pool=texture2D(shMirror,uv).rgb;
     outgoingLight=mix(outgoingLight,pool,f*(1.-smoothstep(.86,1.,border)));
    }
    #include <opaque_fragment>`)
  }
 }
 function render(renderer,camera,width,heightPx,enabled){
  u.shWet.value=0
  if(!rt||!camera.isPerspectiveCamera||!enabled||!surfaces.some(m=>m.visible))return
  camera.updateWorldMatrix(true,false);camera.getWorldPosition(eye)
  if(eye.y<height+.028)return
  const frustum=new T.Frustum().setFromProjectionMatrix(mvp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  if(!surfaces.some(m=>m.visible&&frustum.intersectsObject(m)))return
  const scale=Math.min(.53,760/width)
  rt.setSize(Math.max(1,Math.floor(width*scale)),Math.max(1,Math.floor(heightPx*scale)))
  mirror.copy(camera,false);mirror.position.copy(eye);mirror.position.y=2*height-eye.y
  camera.getWorldDirection(at);at.y*=-1;at.add(mirror.position)
  mirror.up.set(0,1,0).transformDirection(camera.matrixWorld);mirror.up.y*=-1
  mirror.lookAt(at);mirror.updateMatrixWorld(true)
  // Inverse projection maps the far clip corner opposite the clipping plane.
  clip.setComponents(0,1,0,-height-.009).applyMatrix4(mirror.matrixWorldInverse)
  four.set(...clip.normal.toArray(),clip.constant)
  const projection=mirror.projectionMatrix,el=projection.elements
  q.set(Math.sign(four.x)||1,Math.sign(four.y)||1,1,1).applyMatrix4(camera.projectionMatrixInverse)
  const dot=four.dot(q)
  if(dot<.0001)return
  four.multiplyScalar(2/dot)
  el[2]=four.x;el[6]=four.y;el[10]=four.z+1;el[14]=four.w
  mirror.projectionMatrixInverse.copy(projection).invert()
  mvp.multiplyMatrices(projection,mirror.matrixWorldInverse)
  const old=renderer.getRenderTarget(),vis=surfaces.map(s=>s.visible),auto=renderer.shadowMap.autoUpdate
  try{
   for(const m of surfaces)m.visible=false
   renderer.shadowMap.autoUpdate=false
   renderer.setRenderTarget(rt);renderer.render(scene,mirror)
   u.shWet.value=1
  }finally{
   renderer.shadowMap.autoUpdate=auto
   surfaces.forEach((m,i)=>{m.visible=vis[i]})
   renderer.setRenderTarget(old)
  }
 }
 return {install,render,dispose(){rt?.dispose()},surfaces:surfaces.length}
}
