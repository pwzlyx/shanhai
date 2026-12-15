import * as T from 'three'
// Cache the light's own view of static casters, independent of play-camera
// visibility. The original short-range shadow remains live for moving actors.
export function makeSunCache(scene,direction,options={}){
 const {resolution=2048,span=43,soft=false,center=[0,0,0]}=options
 const origin=new T.Vector3().fromArray(center)
 const ortho=new T.OrthographicCamera(-span,span,span,-span,1,158)
 ortho.position.copy(direction).normalize().multiplyScalar(82).add(origin)
 ortho.lookAt(origin);ortho.updateMatrixWorld()
 const map=new T.WebGLRenderTarget(resolution,resolution,{
  depthTexture:new T.DepthTexture(resolution,resolution,T.UnsignedIntType),
  minFilter:T.NearestFilter,magFilter:T.NearestFilter
 })
 const u={eSunMatrix:{value:new T.Matrix4().multiplyMatrices(ortho.projectionMatrix,ortho.matrixWorldInverse)},
  eSunDepth:{value:map.depthTexture},eSunOn:{value:0},eForward:{value:0}}
 const casters=[],cache=new T.Scene(),materials=new Map(),visited=new WeakSet()
 scene.updateMatrixWorld(true)
 scene.traverseVisible(node=>{
  const m=node.material
  if(!node.isMesh||node.isSkinnedMesh||(node.isInstancedMesh&&!soft)||node.userData.water||(node.castShadow&&!soft)||
     !(m?.isMeshStandardMaterial||m?.isMeshLambertMaterial)||m.transparent||!m.depthWrite)return
  if(soft&&node.castShadow)casters.push(node)
  const cut=m.alphaTest>0&&m.map,key=cut?m:null
  if(!materials.has(key)){
   const depth=new T.MeshDepthMaterial({side:T.DoubleSide,depthPacking:T.BasicDepthPacking,
    map:cut?m.map:null,alphaTest:cut?m.alphaTest:0})
   depth.colorWrite=false
   materials.set(key,depth)
  }
  const proxy=node.isInstancedMesh?new T.InstancedMesh(node.geometry,materials.get(key),node.count):new T.Mesh(node.geometry,materials.get(key))
  if(node.isInstancedMesh)proxy.instanceMatrix.copy(node.instanceMatrix)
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
   ${soft?`
   // A short blocker search estimates the penumbra in light-space metres.
   // Use the same footprint under camera motion, including the reflection pass.
   float blocked=0.,separation=0.;
   vec2 tap=vec2(.91,.415);
   mat2 rotor=mat2(-.73737,.67549,-.67549,-.73737);
   for(int i=0;i<6;i++){
    float d=tc.z-texture2D(eSunDepth,tc.xy+tap*inv*(1.4+float(i)*.71)).r;
    float hit=step(.0013,d);
    separation+=hit*d;blocked+=hit;tap=rotor*tap;
   }
   float radius=clamp(.84+(separation/max(blocked,1.))*157.*.012*${resolution.toFixed(1)}/${(2*span).toFixed(2)},.84,5.8);
   float lit=0.;
   for(int i=0;i<13;i++){
    vec2 delta=tap*inv*radius*sqrt((float(i)+.1)/13.);
    float z=texture2D(eSunDepth,tc.xy+delta).r;
    lit+=smoothstep(-.00025,.00025,z-tc.z+.00018+radius*.00006);
    tap=rotor*tap;
   }
   return mix(1.,lit/13.,fade);
   `:`
   float lit=0.;
   for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    float z=texture2D(eSunDepth,tc.xy+vec2(float(i),float(j))*inv).r;
    lit+=smoothstep(-.00052,.00052,z-tc.z+.00029);
   }
   return mix(1.,lit/9.,fade);
   `}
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
     directLight.color*=eSunTest(ePosition+${soft?(span*1.72/resolution).toFixed(6):'.044'}*eNormal);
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
 function dispose(){map.dispose();for(const o of cache.children)if(o.isInstancedMesh)o.dispose();for(const m of materials.values())m.dispose();cache.clear()}
 return {install,prepare,u,dispose,casters,stats:{resolution,casters:cache.children.length}}
}
