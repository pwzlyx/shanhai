// Re-rasterize only registered moving surfaces into a screen-space flow field.
// XY = previous minus current unjittered coordinates in pixels. Z = previous
// view depth of the *same material point*, not current fragment depth.
// Status 0 = no coverage, 1 = usable vector, 2 = reject history.
import * as T from 'three'

const vertexShader=`
 #include <skinning_pars_vertex>
 #include <morphtarget_pars_vertex>
 uniform mat4 oldViewModel,oldProjection,stableProjection;
 varying vec4 thenClip,nowClip;
 varying float thenDepth;
 #ifdef USE_SKINNING
  uniform mat4 oldBind,oldUnbind;
  uniform highp sampler2D oldBones;
  mat4 beforeBone(float index){
   int j=int(index);
   return mat4(texelFetch(oldBones,ivec2(0,j),0),texelFetch(oldBones,ivec2(1,j),0),
               texelFetch(oldBones,ivec2(2,j),0),texelFetch(oldBones,ivec2(3,j),0));
  }
 #endif
 #ifdef USE_MORPHTARGETS
  uniform float oldInfluence[MORPHTARGETS_COUNT],oldBase;
 #endif
 #ifdef CPU_DEFORMED
  uniform highp sampler2D oldPositions;
 #endif
 void main(){
  // Use r180's position chunks for the live surface so the original
  // silhouette and the depth test agree, including pose correctives.
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinbase_vertex>
  #include <skinning_vertex>
  vec4 eye=modelViewMatrix*vec4(transformed,1.);
  gl_Position=projectionMatrix*eye;
  nowClip=stableProjection*eye;
  vec3 before=position;
  #ifdef CPU_DEFORMED
   int stride=textureSize(oldPositions,0).x;
   before=texelFetch(oldPositions,ivec2(gl_VertexID%stride,gl_VertexID/stride),0).xyz;
  #endif
  #ifdef USE_MORPHTARGETS
   before*=oldBase;
   for(int i=0;i<MORPHTARGETS_COUNT;++i){
    if(oldInfluence[i]!=0.)before+=getMorph(gl_VertexID,i,0).xyz*oldInfluence[i];
   }
  #endif
  #ifdef USE_SKINNING
   vec4 v=oldBind*vec4(before,1.);
   vec4 posed=(beforeBone(skinIndex.x)*v)*skinWeight.x+
              (beforeBone(skinIndex.y)*v)*skinWeight.y+
              (beforeBone(skinIndex.z)*v)*skinWeight.z+
              (beforeBone(skinIndex.w)*v)*skinWeight.w;
   before=(oldUnbind*posed).xyz;
  #endif
  vec4 oldEye=oldViewModel*vec4(before,1.);
  thenClip=oldProjection*oldEye;
  thenDepth=-oldEye.z;
 }
`

const fragmentShader=`
 uniform highp sampler2D surfaceZ;
 uniform vec2 viewportPx;
 uniform bool validPrevious;
 varying vec4 thenClip,nowClip;
 varying float thenDepth;
 void main(){
  // Never overwrite a foreground occluder or fill in cutout holes.
  float z=texelFetch(surfaceZ,ivec2(gl_FragCoord.xy),0).r;
  if(abs(z-gl_FragCoord.z)>.00000048)discard;
  bool ok=validPrevious&&thenClip.w>0.&&thenDepth>0.&&
          all(lessThanEqual(abs(thenClip.xyz),vec3(thenClip.w*1.00001)));
  vec2 delta=ok?(thenClip.xy/thenClip.w-nowClip.xy/nowClip.w)*viewportPx*.5:vec2(0.);
  #ifdef HISTORY_HALF
   gl_FragColor=vec4(delta,min(max(thenDepth,0.),65504.),ok?1.:2.);
  #else
   // Store two signed 11-bit values at 1/8 pixel, 8-bit log depth,
   // and two status bits. Reject overflow instead of sampling a false tap.
   vec2 q=floor(delta*8.+.5)+1024.;
   ok=ok&&all(greaterThanEqual(q,vec2(0.)))&&all(lessThan(q,vec2(2048.)));
   if(!ok)q=vec2(0.);
   float depth=clamp(log2(1.+max(thenDepth,0.))*.1,0.,1.);
   float h=dot(floor(q/256.),vec2(1.,8.))+(ok?64.:128.);
   gl_FragColor=vec4(mod(q,256.)/255.,depth,h/255.);
  #endif
 }
`
export const unpackVelocity=`
 uniform bool hasVelocity;
 uniform highp sampler2D velocityField;
 vec4 flowAt(ivec2 id){
  if(!hasVelocity)return vec4(0.);
  vec4 f=texelFetch(velocityField,id,0);
  #ifdef HISTORY_HALF
   return f;
  #else
   vec4 q=floor(f*255.+.5);
   vec2 hi=mod(floor(q.aa/vec2(1.,8.)),8.);
   return vec4((q.rg+hi*256.-1024.)*.125,exp2(f.b*10.)-1.,floor(q.a/64.));
  #endif
 }
`

function storage(width,height){
 const t=new T.DataTexture(new Float32Array(width*height*4),width,height,T.RGBAFormat,T.FloatType)
 t.needsUpdate=true
 return t
}

function createRecord(mesh,common,hdr){
 const g=mesh.geometry,p=g.attributes.position
 const skinned=!!mesh.isSkinnedMesh,pose=g.morphAttributes.position?.length||0
 const deformed=p.usage===T.DynamicDrawUsage||p.usage===T.StreamDrawUsage
 const uniforms={...common,oldViewModel:{value:new T.Matrix4()},validPrevious:{value:false}}
 const bones=skinned?storage(4,mesh.skeleton.bones.length):null
 const stride=Math.min(512,p.count)
 const positions=deformed?storage(stride,Math.ceil(p.count/stride)):null
 if(skinned){
  uniforms.oldBones={value:bones}
  uniforms.oldBind={value:new T.Matrix4()}
  uniforms.oldUnbind={value:new T.Matrix4()}
 }
 if(pose){
  uniforms.oldInfluence={value:new Float32Array(pose)}
  uniforms.oldBase={value:1}
 }
 if(positions)uniforms.oldPositions={value:positions}
 const defines=hdr?{HISTORY_HALF:1}:{}
 if(deformed)defines.CPU_DEFORMED=1
 const material=new T.ShaderMaterial({uniforms,defines,vertexShader,fragmentShader,
  side:mesh.material.side,toneMapped:false,blending:T.NoBlending})
 // Proxies borrow the original buffers. They never join the game scene,
 // modify the skeleton's hierarchy, or replace any source material.
 const proxy=skinned?new T.SkinnedMesh(g,material):new T.Mesh(g,material)
 proxy.matrixAutoUpdate=false;proxy.matrixWorldAutoUpdate=false;proxy.frustumCulled=false
 if(skinned)proxy.skeleton=mesh.skeleton
 const record={mesh,proxy,g,p,skeleton:mesh.skeleton,skinned,pose,deformed,valid:false,
  prepare(valid){
   uniforms.validPrevious.value=record.valid&&valid
   proxy.matrixWorld.copy(mesh.matrixWorld)
   if(skinned){
    proxy.bindMatrix.copy(mesh.bindMatrix)
    proxy.bindMatrixInverse.copy(mesh.bindMatrixInverse)
   }
   if(pose)proxy.morphTargetInfluences=mesh.morphTargetInfluences
   material.side=mesh.material.side
  },
  capture(camera){
   uniforms.oldViewModel.value.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld)
   if(bones){
    const data=bones.image.data
    data.set(mesh.skeleton.boneMatrices.subarray(0,data.length));bones.needsUpdate=true
    uniforms.oldBind.value.copy(mesh.bindMatrix)
    uniforms.oldUnbind.value.copy(mesh.bindMatrixInverse)
   }
   if(pose){
    const weights=mesh.morphTargetInfluences
    uniforms.oldInfluence.value.set(weights)
    uniforms.oldBase.value=g.morphTargetsRelative?1:1-weights.reduce((a,b)=>a+b,0)
   }
   if(positions){
    const data=positions.image.data
    for(let j=0,i=0;j<p.count;j++,i+=4){
     data[i]=p.getX(j);data[i+1]=p.getY(j);data[i+2]=p.getZ(j)
    }
    positions.needsUpdate=true
   }
   record.valid=true
  },
  dispose(){material.dispose();bones?.dispose();positions?.dispose();proxy.removeFromParent()}
 }
 return record
}

export function makeVelocity(renderer,hdr,stats){
 const rt=new T.WebGLRenderTarget(1,1,{
  type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:true,
  minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false})
 rt.texture.name='Surface motion and previous eye depth'
 const scene=new T.Scene(),roots=new Set(),records=new Map(),clear=new T.Color()
 scene.matrixWorldAutoUpdate=false
 const common={surfaceZ:{value:null},viewportPx:{value:new T.Vector2()},
  oldProjection:{value:new T.Matrix4()},stableProjection:{value:new T.Matrix4()}}
 const seen=new Set()
 function reset(){
  for(const r of records.values())r.valid=false
 }
 function track(root){
  if(!root?.isObject3D)throw new TypeError('track(root) expects a Three.js Object3D')
  roots.add(root);stats.tracked=roots.size
  return ()=>{
   if(!roots.delete(root))return
   stats.tracked=roots.size
   root.traverse(o=>{const r=records.get(o);if(r){r.dispose();records.delete(o)}})
  }
 }
 function draw(camera,depth,w,h,stable,previous,valid,active){
  Object.assign(stats,{visible:0,skinned:0,morph:0,dynamic:0,draws:0})
  seen.clear()
  for(const root of roots){
   let visible=true
   for(let a=root.parent;a;a=a.parent)if(!a.visible){visible=false;break}
   if(!visible)continue
   root.traverseVisible(mesh=>{
    if(!mesh.isMesh||mesh.isInstancedMesh||mesh.isBatchedMesh||!mesh.layers.test(camera.layers)||seen.has(mesh))return
    const m=mesh.material,p=mesh.geometry?.attributes.position
    if(!m?.visible||!p||m.transparent||!m.depthWrite||m.displacementMap||!m.colorWrite)return
    seen.add(mesh)
    let r=records.get(mesh)
    if(r&&(r.g!==mesh.geometry||r.p!==p||r.skeleton!==mesh.skeleton)){
     r.dispose();records.delete(mesh);r=null
    }
    if(!r){
     r=createRecord(mesh,common,hdr)
     scene.add(r.proxy);records.set(mesh,r)
    }
    stats.visible++;if(r.skinned)stats.skinned++
    if(r.pose)stats.morph++
    if(r.deformed)stats.dynamic++
    r.proxy.visible=true
    r.proxy.layers.mask=mesh.layers.mask
    if(active)r.prepare(valid)
   })
  }
  for(const [mesh,r] of records)if(!seen.has(mesh)){
   // A detached child may have been removed while its actor remains
   // registered. Keep merely hidden parts, retire abandoned resources.
   let parent=mesh
   while(parent&&!roots.has(parent))parent=parent.parent
   if(!parent){r.dispose();records.delete(mesh)}
   else {r.proxy.visible=false;r.valid=false}
  }
  const render=active&&stats.visible>0
  if(render){
   rt.setSize(w,h)
   common.surfaceZ.value=depth
   common.viewportPx.value.set(w,h)
   common.stableProjection.value.copy(stable)
   common.oldProjection.value.copy(previous)
   const before=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),auto=renderer.autoClear
   const shadows=renderer.shadowMap.autoUpdate
   renderer.getClearColor(clear)
   try{
    renderer.shadowMap.autoUpdate=false
    renderer.autoClear=false;renderer.setClearColor(0,0)
    renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,camera)
    stats.draws=stats.visible
   }finally{
    renderer.setRenderTarget(before);renderer.setClearColor(clear,alpha)
    renderer.autoClear=auto;renderer.shadowMap.autoUpdate=shadows
   }
  }
  // Snapshot AFTER the velocity shader has consumed the previous pose.
  for(const mesh of seen)records.get(mesh).capture(camera)
  return render?rt.texture:null
 }
 function dispose(){
  for(const r of records.values())r.dispose()
  records.clear();roots.clear();seen.clear();rt.dispose();common.surfaceZ.value=null
 }
 return {track,draw,reset,dispose}
}
