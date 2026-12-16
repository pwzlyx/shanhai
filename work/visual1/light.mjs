import * as T from 'three'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {vs} from '../engine1/atmosphere.mjs'
export async function light(scene,io){
 const hdr=new HDRLoader().parse(await io.bytes('resources/river/monbachtal_riverbank_1k.hdr'))
 const env=new T.DataTexture(hdr.data,hdr.width,hdr.height,T.RGBAFormat,hdr.type)
 env.colorSpace=T.LinearSRGBColorSpace;env.flipY=true;env.minFilter=env.magFilter=T.LinearFilter
 env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true
 scene.environment=env;scene.environmentIntensity=.31;scene.environmentRotation.y=1.34
 const sun=new T.DirectionalLight(0xffdfa5,6.64),fill=new T.HemisphereLight(0xe5f2ff,0xb5ae91,.65)
 sun.position.set(-18,27,-12)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:76})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.set(4096,4096)
 sun.shadow.bias=-.00007;sun.shadow.normalBias=.0038;sun.shadow.radius=1.62
 const key=new T.DirectionalLight(0xffeedc,1.09);key.position.set(-4.5,4.7,6.6)
 const rim=new T.DirectionalLight(0xc8e8ff,.53);rim.position.set(5,3,1)
 const dir=sun.position.clone().normalize()
 const sky=new T.Mesh(new T.SphereGeometry(190,48,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{sun:{value:dir}},
  vertexShader:`varying vec3 d;void main(){d=position-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 d;uniform vec3 sun;void main(){
    vec3 r=normalize(d);float m=max(0.,dot(r,sun));
    vec3 haze=mix(vec3(1.72,1.89,1.79),vec3(.35,.69,1.19),smoothstep(.0,.58,r.y));
    gl_FragColor=vec4(haze+vec3(1.,.72,.36)*(1.38*pow(m,6.)+12.*pow(m,200.)+52.*pow(m,3300.)),1.);
  }`
 }))
 sky.name='天穹';sky.renderOrder=-400
 scene.add(sun,fill,key,rim,sky)
 scene.fog=new T.FogExp2(0xa2b5b4,.017)
 return {sun,dir,portrait(is){key.intensity=is?1.71:.36;rim.intensity=is?.87:.18},
  daylight(low){
   if(low)sun.position.set(.58,8.03,-36)
   else sun.position.set(-18,27,-12)
   dir.copy(sun.position).normalize()
   sun.intensity=low?10.8:6.64
   sun.color.setHex(low?0xffca84:0xffdfa5)
   fill.intensity=low?.79:.65
   scene.fog.color.setHex(low?0xb7b1a6:0xa2b5b4)
  }
 }
}

// Resolve high dynamic range colour and depth together. The light integral samples
// the directional light's *actual* packed shadow depth along the surface ray.
export function optics(renderer,light){
 const depth=new T.DepthTexture(1,1,T.UnsignedIntType)
 const hdr=renderer.extensions.has('EXT_color_buffer_float')
 const target=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthTexture:depth,samples:Math.min(4,renderer.capabilities.maxSamples)})
 const u={color:{value:target.texture},dist:{value:depth},texel:{value:new T.Vector2()},nearFar:{value:new T.Vector2()},focus:{value:1},aperture:{value:1},
  lightDepth:{value:null},sunMatrix:{value:light.sun.shadow.matrix},sunDir:{value:light.dir},projInv:{value:new T.Matrix4()},origin:{value:new T.Vector3()},ev:{value:1}}
 const lens=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const common=`
 #include <common>
 #include <packing>
 varying vec2 tc;
 uniform highp sampler2D color,dist,lightDepth;
 uniform vec2 texel,nearFar;
 uniform float focus,aperture,ev;
 uniform vec3 sunDir,origin;
 uniform mat4 sunMatrix,projInv;
 vec3 sampleSafe(vec2 uv){
  vec3 v=texture2D(color,uv).rgb;
  if(any(isnan(v))||any(isinf(v)))v=texture2D(color,uv+texel*1.7).rgb;
  if(any(isnan(v))||any(isinf(v)))v=vec3(.105);
  return clamp(v,vec3(0.),vec3(12.));
 }
 float viewDist(vec2 p){
  float v=texture2D(dist,p).r;
  return nearFar.x*nearFar.y/(nearFar.y+(nearFar.x-nearFar.y)*v);
 }
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
 float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 vec3 lightPath(vec3 base,float depth,float r){
  vec4 w=projInv*vec4(tc*2.-1.,1.,1.);
  vec3 axis=(w.xyz/w.w-origin)/nearFar.y;
  float len=min(42.,depth)*length(axis);
  vec3 ray=normalize(axis);float cosine=max(0.,dot(ray,sunDir));
  float lit=0.,fog=0.,stepSize=len/52.;
  for(int i=0;i<52;i++){
   float s=stepSize*(float(i)+r);
   vec3 world=origin+ray*s;
   vec3 uvz=(sunMatrix*vec4(world,1.)).xyz;
   float edge=smoothstep(.415,.5,max(abs(uvz.x-.5),abs(uvz.y-.5)));
   float z=unpackRGBAToDepth(texture2D(lightDepth,uvz.xy));
   float sun=mix(smoothstep(-.00036,.00055,z-uvz.z+.00008),.55,edge);
   float layer=(.0036+.014*exp2(-max(.0,world.y)*.68))*stepSize*smoothstep(3.6,10.,s);
   lit+=sun*layer;fog+=layer;
  }
  vec3 gold=vec3(1.,.737,.392)*(.93+pow(cosine,4.)*1.74+pow(cosine,80.)*1.85);
  return base*exp(-fog)+(vec3(.103,.204,.236)*fog+gold*lit)*(1.-.33*fog);
 }
`
 const fogged=new T.WebGLRenderTarget(1,1,{type:target.texture.type,depthBuffer:false})
 const air=new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,vertexShader:vs,fragmentShader:common+`
 void main(){
  float z=viewDist(tc),r=hash(floor(gl_FragCoord.xy));
  gl_FragColor=vec4(lightPath(sampleSafe(tc),z,r),1.);
 }`})
 const glass={...u,color:{value:fogged.texture}}
 fogged.texture.generateMipmaps=true
 fogged.texture.minFilter=T.LinearMipmapLinearFilter
 const shader=new T.ShaderMaterial({uniforms:glass,depthTest:false,depthWrite:false,vertexShader:vs,fragmentShader:common+`
 void main(){
  float z=viewDist(tc),offset=hash(floor(gl_FragCoord.xy));
  float coc=clamp(abs(1.-focus/z)*aperture,0.,.014);
  vec2 angle=vec2(cos(offset*6.28),sin(offset*6.28));
  mat2 spin=mat2(-.73737,.67549,-.67549,-.73737);
  vec3 center=sampleSafe(tc);
  vec3 rgb=center,glow=vec3(0);float weights=1.,ao=0.;
  vec2 radius=vec2(texel.x/texel.y,1.);
  for(int j=0;j<48;j++){
   float r=sqrt((float(j)+.5)/48.);angle=spin*angle;
   vec2 disk=r*radius*angle;
   vec2 p=tc+disk*coc;
   float zd=viewDist(p);
   float dz=abs(z-zd)/max(z,.01);
   float w=mix(1.,.008,smoothstep(.08,.41,dz)*(1.-smoothstep(.0008,.0049,abs(1.-focus/zd)*aperture)));
   float lod=max(0.,log2(max(.001,coc/texel.y))-.5*log2(48.));
   float blurMatch=min(coc,abs(1.-focus/zd)*aperture);
   vec3 tap=textureLod(color,p,lod*smoothstep(.0006,.003,blurMatch)).rgb;
   w*=1.+min(lum(tap)*.136,.80);
   rgb+=tap*w;weights+=w;
   if(j<16){
    vec2 delta=angle*radius*(.0023+.021*r);
    float l=viewDist(tc+delta),h=viewDist(tc-delta);
    float d=max(.0,2.*z-l-h)/z;
    ao+=smoothstep(.001,.042,d)*(1.-smoothstep(.075,.25,d));
    vec3 c=sampleSafe(tc+disk*.052);
    glow+=min(vec3(3.),max(c-vec3(.87),vec3(0.)));
   }
  }
  rgb/=weights;
  rgb*=1.-.39*ao/16.*(1.-smoothstep(.001,.004,coc));

  rgb+=glow*.0026;
  vec2 corner=tc-.5;
  rgb*=exp2(ev)*(1.-.62*dot(corner,corner));
  rgb=mix(vec3(lum(rgb)),rgb,.98);
  vec3 shade=vec3(.0025,.0065,.0095)*exp(-rgb*6.);
  rgb=max(vec3(0.),rgb+shade);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(offset-.5)*.004;
 }`})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader);quad.frustumCulled=false;lens.add(quad)
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
 function draw(scene,camera,focal,aperture,ev){
  const {width:w,height:h}=renderer.domElement
  target.setSize(w,h)
  renderer.setRenderTarget(target)
  renderer.render(scene,camera)
  u.lightDepth.value=light.sun.shadow.map.texture
  u.projInv.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
  u.origin.value.copy(camera.position);u.texel.value.set(1/w,1/h);u.nearFar.value.set(camera.near,camera.far)
  u.focus.value=focal;u.aperture.value=aperture;u.ev.value=ev
  fogged.setSize(w,h);quad.material=air;renderer.setRenderTarget(fogged);renderer.render(lens,cam)
  quad.material=shader;renderer.setRenderTarget(null);renderer.render(lens,cam)
 }
 return {draw}
}
