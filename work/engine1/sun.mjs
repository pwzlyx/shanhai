import * as T from 'three'
// Cache the light's own view of static casters, independent of play-camera
// visibility. The original short-range shadow remains live for moving actors.
export function makeSunCache(scene,direction){
 const resolution=2048,span=43,origin=new T.Vector3()
 const ortho=new T.OrthographicCamera(-span,span,span,-span,1,158)
 ortho.position.copy(direction).normalize().multiplyScalar(82)
 ortho.lookAt(origin);ortho.updateMatrixWorld()
 const map=new T.WebGLRenderTarget(resolution,resolution,{
  depthTexture:new T.DepthTexture(resolution,resolution,T.UnsignedIntType),
  minFilter:T.NearestFilter,magFilter:T.NearestFilter
 })
 const u={eSunMatrix:{value:new T.Matrix4().multiplyMatrices(ortho.projectionMatrix,ortho.matrixWorldInverse)},
  eSunDepth:{value:map.depthTexture},eSunOn:{value:0},eForward:{value:0}}
 const cache=new T.Scene(),materials=new Map(),visited=new WeakSet()
 scene.updateMatrixWorld(true)
 scene.traverseVisible(node=>{
  const m=node.material
  if(!node.isMesh||node.isSkinnedMesh||node.isInstancedMesh||node.userData.water||node.castShadow||
     !(m?.isMeshStandardMaterial||m?.isMeshLambertMaterial)||m.transparent||!m.depthWrite)return
  const cut=m.alphaTest>0&&m.map,key=cut?m:null
  if(!materials.has(key)){
   const depth=new T.MeshDepthMaterial({side:T.DoubleSide,depthPacking:T.BasicDepthPacking,
    map:cut?m.map:null,alphaTest:cut?m.alphaTest:0})
   depth.colorWrite=false
   materials.set(key,depth)
  }
  const proxy=new T.Mesh(node.geometry,materials.get(key))
  proxy.matrixAutoUpdate=false;proxy.matrix.copy(node.matrixWorld);cache.add(proxy)
 })
 const shared=`
  uniform sampler2D eSunDepth;
  uniform mat4 eSunMatrix;
  uniform float eSunOn,eForward;
  float eSunTest(vec3 p){
   vec3 clip=(eSunMatrix*vec4(p,1.)).xyz;
   vec3 tc=clip*.5+.5;
   float fade=1.-smoothstep(.93,.999,max(abs(clip.x),abs(clip.y)));
   if(fade<=0.)return 1.;
   vec2 inv=vec2(1./${resolution}.);
   float lit=0.;
   for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    float z=texture2D(eSunDepth,tc.xy+vec2(float(i),float(j))*inv).r;
    lit+=smoothstep(-.00052,.00052,z-tc.z+.00029);
   }
   return mix(1.,lit/9.,fade);
  }
 `
 const at='getDirectionalLightInfo( directionalLight, directLight );'
 const chunk=T.ShaderChunk.lights_fragment_begin
 if(!chunk.includes(at))throw Error('Lighting interface changed')
 const expanded=chunk.replace(at,at+`
   #if UNROLLED_LOOP_INDEX == 0
    if(eSunOn>.5){
     vec3 ePosition=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
     vec3 eNormal=(vec4(normal,0.)*viewMatrix).xyz;
     directLight.color*=eSunTest(ePosition+.044*eNormal);
    }
   #endif
 `)
 function install(m){
  if(Array.isArray(m)){m.forEach(install);return}
  if(!(m?.isMeshStandardMaterial||m?.isMeshLambertMaterial)||visited.has(m))return
  visited.add(m)
  const fn=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|light-cache-1'
  m.onBeforeCompile=function(s,r){
   fn.call(this,s,r)
   Object.assign(s.uniforms,u)
   // The old cloud multiplier is applied to *all* direct lights.
   // In the new path attenuate only the first directional (the sun).
   const original=s.fragmentShader
   const cloud=original.includes('float rainKey=')&&original.includes('reflectedLight.directDiffuse*=rainKey;')
   let lighting=expanded
   if(cloud){
    lighting=lighting.replace('if(eSunOn>.5){',`
     if(eForward>.5){
      vec3 pp=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      vec2 plane=pp.xz-pp.y*valleySun.xz/valleySun.y;
      vec2 cc=mat2(.94,.34,-.34,.94)*plane*vec2(.027,.018)+cloudOffset;
      directLight.color*=.49+.57*smoothstep(.04,.94,texture2D(cloudField,cc).r);
     }
     if(eSunOn>.5){`)
    s.fragmentShader=original.replace('reflectedLight.directDiffuse*=rainKey;','if(eForward<.5)reflectedLight.directDiffuse*=rainKey;')
     .replace('reflectedLight.directSpecular*=rainKey;','if(eForward<.5)reflectedLight.directSpecular*=rainKey;')
   }
   s.fragmentShader=shared+s.fragmentShader.replace('#include <lights_fragment_begin>',lighting)
   // Forward opaque colour has a spare alpha channel offscreen. Store the
   // indirect-diffuse luminance share after local material modifications.
   // This protects direct highlights without a second geometry pass.
   if(!m.transparent&&m.blending===T.NormalBlending){
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
     #include <opaque_fragment>
     if(eForward>.5){
      vec3 wL=vec3(.2126,.7152,.0722);
      gl_FragColor.a=clamp(dot(wL,reflectedLight.indirectDiffuse)/max(.0003,dot(wL,outgoingLight)),0.,1.);
     }
    `)
   }
  }
  m.needsUpdate=true
 }
 let ready=false
 function prepare(renderer,active,forward){
  u.eForward.value=+forward
  if(!ready){
   const prev=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate
   try{
    renderer.shadowMap.autoUpdate=false
    renderer.setRenderTarget(map);renderer.clear();renderer.render(cache,ortho);ready=true
   }finally{renderer.setRenderTarget(prev);renderer.shadowMap.autoUpdate=auto}
  }
  u.eSunOn.value=+active
 }
 function dispose(){map.dispose();for(const m of materials.values())m.dispose();cache.clear()}
 return {install,prepare,u,dispose,stats:{resolution,casters:cache.children.length}}
}
