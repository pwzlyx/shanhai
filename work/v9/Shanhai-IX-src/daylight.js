import * as T from 'three'

// The sky opening, directional light, projected cloud layer and post pass
// must all agree on the direction of incoming light, even in a reflection.
export const morning=new T.Vector3(-.30,.32,-1).normalize()
export function lightValley(scene,renderer){
 scene.fog=new T.FogExp2(0x91a6b1,.018)
 const sun=new T.DirectionalLight(0xffdfb6,4.25)
 sun.position.copy(morning).multiplyScalar(54)
 const sky=new T.HemisphereLight(0xe1edff,0x998366,1.62)
 const fill=new T.DirectionalLight(0xd2e4ff,.74)
 fill.position.set(8,6,5)
 scene.add(sun,sun.target,sky,fill)
 sun.castShadow=true
 const shadow=sun.shadow
 shadow.mapSize.set(2048,2048)
 Object.assign(shadow.camera,{left:-22,right:22,bottom:-19,top:19,near:3,far:109})
 shadow.camera.updateProjectionMatrix()
 shadow.normalBias=.022;shadow.bias=-.00011;shadow.radius=1.22
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
}

// A continuous field of light breaks over the valley, not a screen overlay.
// Project along the sun onto the same plane for terrain, fur and clothing.
// Generate a single, periodic 128² tile. No per-frame texture upload.
function cloudMap(){
 const n=128,values=new Float32Array(n*n)
 let seed=83129
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const smooth=x=>x*x*(3-2*x)
 for(const [freq,weight] of [[4,.53],[8,.26],[16,.13],[32,.06],[64,.02]]){
  const field=Float32Array.from({length:freq*freq},random)
  for(let i=0;i<n*n;i++){
   const x=i%n*freq/n,y=(i/n|0)*freq/n,a=x|0,b=y|0
   const s=smooth(x-a),t=smooth(y-b),j=(a+1)%freq,k=(b+1)%freq
   values[i]+=weight*((1-t)*((1-s)*field[a+b*freq]+s*field[j+b*freq])+t*((1-s)*field[a+k*freq]+s*field[j+k*freq]))
  }
 }
 const cloud=new T.DataTexture(Uint8Array.from(values,v=>255*smooth(Math.min(1,Math.max(0,(v-.21)/.57)))),n,n,T.RedFormat)
 cloud.name='章莪山 · 云隙投影'
 cloud.magFilter=cloud.minFilter=T.LinearFilter
 cloud.wrapS=cloud.wrapT=T.RepeatWrapping
 cloud.needsUpdate=true
 return cloud
}
const lightMask=`
  #include <lights_fragment_end>
  vec3 rainWorld=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
  vec2 rainPlane=rainWorld.xz-rainWorld.y*valleySun.xz/valleySun.y;
  vec2 rainUV=mat2(.94,.34,-.34,.94)*rainPlane*vec2(.027,.018)+cloudOffset;
  float rainKey=.49+.57*smoothstep(.04,.94,texture2D(cloudField,rainUV).r);
  reflectedLight.directDiffuse*=rainKey;
  reflectedLight.directSpecular*=rainKey;
`
// A rough dielectric sees broad, cool sky above and warm reflected stone
// beneath. The local metallic material already samples its own panorama.
const skyBounce=`
  vec3 rainV=normalize(vViewPosition);
  vec3 rainR=(vec4(reflect(-rainV,normal),0.)*viewMatrix).xyz;
  float rainNoV=clamp(dot(normal,rainV),0.,1.);
  float rainFresnel=.035+.40*pow(1.-rainNoV,5.);
  float rainSky=smoothstep(-.03-.38*roughnessFactor,.23+.29*roughnessFactor,rainR.y);
  vec3 rainEnv=mix(vec3(.090,.079,.065),vec3(.34,.425,.5),rainSky);
  float rainSun=pow(max(0.,dot(rainR,valleySun)),mix(52.,6.,roughnessFactor));
  rainEnv+=vec3(.54,.405,.245)*rainKey*rainSun;
  float rainVisibility=.42+.58*smoothstep(.02,.82,rainWorld.y);
  outgoingLight+=rainEnv*rainFresnel*rainVisibility*(1.-metalnessFactor)*(.15+.70*pow(1.-roughnessFactor,2.));
  #include <opaque_fragment>
`
// Darken the wet contact patch without adding six transparent cards.
// Entries hold world X/Z, inverse squared radius, and weight fading with lift.
const contactLight=`
  float soleShade=0.;
  for(int i=0;i<6;i++){
    vec4 pin=valleyFeet[i];
    vec2 gap=rainWorld.xz-pin.xy;
    float cover=max(0.,1.-dot(gap,gap)*pin.z);
    soleShade=max(soleShade,cover*cover*pin.w);
  }
  outgoingLight*=1.-.71*soleShade;
  #include <opaque_fragment>
`
export function bindDaylight(scene,hero,beast,field){
 const valleyFeet={value:Array.from({length:6},()=>new T.Vector4(0,0,0,0))}
 const foot=new T.Vector3()
 function contact(index,node,height,radius,offset){
  const pin=valleyFeet.value[index]
  if(!node){pin.w=0;return}
  foot.set(0,0,offset);node.localToWorld(foot)
  const lift=Math.max(0,foot.y-height),r=radius+.5*lift
  pin.set(foot.x,foot.z,1/(r*r),Math.max(0,1-lift/radius))
 }
 const cloudField={value:cloudMap()},cloudOffset={value:new T.Vector2()},valleySun={value:morning}
 const actors=new Set(),seen=new Set()
 for(const rig of [hero,beast])rig.root.traverse(o=>{if(o.isMesh)actors.add(o.material)})
 scene.traverse(o=>{
  const m=o.material
  if(!m||seen.has(m)||!(m.isMeshStandardMaterial||m.isMeshLambertMaterial))return
  seen.add(m)
  const actor=actors.has(m)&&m.isMeshStandardMaterial,bed=m===field?.material
  const original=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|valley-sky-1-'+Number(actor)+'-'+Number(bed)
  m.onBeforeCompile=function(shader,renderer){
   original.call(this,shader,renderer)
   Object.assign(shader.uniforms,{cloudField,cloudOffset,valleySun})
   shader.fragmentShader='uniform sampler2D cloudField;uniform vec2 cloudOffset;uniform vec3 valleySun;\n'+
      shader.fragmentShader.replace('#include <lights_fragment_end>',lightMask)
   if(bed){
    shader.uniforms.valleyFeet=valleyFeet
    shader.fragmentShader='uniform vec4 valleyFeet[6];\n'+shader.fragmentShader.replace('#include <opaque_fragment>',contactLight)
   }
   if(actor)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',skyBounce)
  }
 })
 return time=>{
  cloudOffset.value.set(.62+time*.0021,.49-time*.00068)
  const rig=hero.rig,k=rig?.profile?.scale||1
  for(let i=0;i<2;i++)contact(i,rig?.limbs?.[i]?.ankle,k*(rig?.profile?.sole||.112),.245*k,.052)
  for(let i=0;i<4;i++){
   const paw=beast.root.visible?beast.feet?.[i]:null
   contact(2+i,paw?.paw,paw?.height||.226,.60,.1)
  }
 }
}
