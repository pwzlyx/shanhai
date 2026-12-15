// Linear radiance through the last draw. Exposure uses a high and a low byte
// even on the RGBA8 path. Never interpolate packed values in texture space.
import * as T from 'three'
import {vs} from '../../engine1/atmosphere.mjs'
export function makeOptics(renderer,hdr,pass=(label,draw)=>draw(),vertexMinPixels=1024*1024){
 // Preserve both exposure bytes. Bloom never carries negative light
 // or alpha, so its transient targets can use a single 32-bit RGB word.
 const target=(format,type)=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,format,type})
 const meter=()=>target(T.RGFormat,T.UnsignedByteType)
 const glow=()=>hdr?target(T.RGBFormat,T.UnsignedInt101111Type):target(T.RGBAFormat,T.UnsignedByteType)
 const tile=hdr?target(T.RGFormat,T.HalfFloatType):meter()
 const adapt=[meter(),meter()],core=glow(),halo=glow()
 tile.setSize(8,8)
 const u={src:{value:null},delta:{value:-1},prior:{value:null},fine:{value:core.texture},wide:{value:halo.texture},
  automatic:{value:true},ev:{value:0},clarity:{value:0},texel:{value:new T.Vector2()},diagnostic:{value:false}}
 const scene=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const meshes=[]
 const gainVS=`
  uniform highp sampler2D prior;
  uniform bool automatic,diagnostic;
  uniform float ev;
  varying vec2 tc;
  flat out highp float gain;
  void main(){
   float offset=0.;
   if(automatic&&!diagnostic){
    vec2 digits=floor(texelFetch(prior,ivec2(0),0).rg*255.+.5);
    offset=dot(digits,vec2(256.,1.))*(2./65535.)-1.;
   }
   gain=exp2(ev+offset);
   tc=uv;
   gl_Position=vec4(position.xy,0.,1.);
  }`
 function program(body,vertexShader=vs){
  const m=new T.ShaderMaterial({uniforms:u,vertexShader,depthTest:false,depthWrite:false,
   blending:T.NoBlending,toneMapped:false,fragmentShader:`
    varying vec2 tc;
    uniform highp sampler2D src,prior;
    uniform vec2 texel;
    const vec3 Y=vec3(.2126,.7152,.0722);
    float priorEV(){
     vec2 digits=floor(texelFetch(prior,ivec2(0),0).rg*255.+.5);
     return dot(digits,vec2(256.,1.))*(2./65535.)-1.;
    }
   `+body})
  meshes.push(m);return m
 }
 // Stratified log-luminance average. Four bilinear lookups on the input
 // image per axis, giving a stable 32x32 screen distribution.
 const measure=program(`
  void main(){
   float l=0.;
   for(int y=0;y<4;y++)for(int x=0;x<4;x++){
    vec3 c=texture2D(src,tc+(vec2(float(x),float(y))-1.5)/32.).rgb;
    l+=clamp(log2(max(.002,dot(Y,c))),-7.,2.);
   }
   float weight=1.-.68*smoothstep(.09,.68,length(tc-.5));
   gl_FragColor=vec4((l/16.+7.)*(weight/9.),weight,0.,1.);
  }`)
 const adaptEV=program(`
  uniform float delta;
  void main(){
   vec2 total=vec2(0.);
   for(int y=0;y<4;y++)for(int x=0;x<4;x++)
    total+=texture2D(src,(vec2(float(x),float(y))+.5)/4.).rg;
   float mean=total.r/max(.001,total.g)*9.-7.;
   float goal=clamp(( -3.37-mean)*.55,-.68,.93);
   float before=priorEV();
   float ev=delta<0.?goal:mix(before,goal,1.-exp(-delta*(goal>before?2.05:4.15)));
   float pair=floor(clamp(ev*.5+.5,0.,1.)*65535.+.5);
   gl_FragColor=vec4(floor(pair/256.)/255.,mod(pair,256.)/255.,0.,1.);
  }`)
 // At 1/4 and 1/16 resolution, each fetch integrates a 2x2 footprint.
 // Suppress isolated HDR outliers before filtering, never after upsampling.
 function reduce(first){
  return program(`
   vec3 sampleAt(vec2 v){
    vec3 c=max(vec3(0.),texture2D(src,tc+texel*v).rgb);
    ${first?'float l=dot(c,Y); c*=smoothstep(.55,1.8,l)*min(1.,6./max(l,.01));':''}
    return c;
   }
   void main(){
    vec3 x=sampleAt(vec2(-1.,-1.))+sampleAt(vec2(-1.,1.))+
           sampleAt(vec2(1.,-1.))+sampleAt(vec2(1.,1.));
    gl_FragColor=vec4(x*.25,1.);
   }`)
 }
 const first=reduce(true),second=reduce(false)
 // Prefer a fragment fetch on small screens to avoid a vertex-stage
 // dependency on the just-written meter. Above one megapixel the reduced
 // fragment work outweighs that dependency on the reference device.
 function composite(vertex){
  return program(`
  #define SHANHAI_FILM4
  ${vertex?'#define VERTEX_GAIN':''}
  uniform highp sampler2D fine,wide;
  uniform bool diagnostic;
  uniform float clarity;
  #ifdef VERTEX_GAIN
   flat in highp float gain;
   #define READ_LEVEL(s,uv) textureLod(s,uv,0.)
  #else
   uniform float ev;
   uniform bool automatic;
   #define READ_LEVEL(s,uv) texture2D(s,uv)
  #endif
  vec3 response(vec3 x){
   float m=dot(x,Y);
   // Luminance shoulder rolls off hot reflections. Blend into neutral
   // highlights while keeping a separation between lit and shaded timber.
   vec3 t=mix(x,vec3(m),.095);
   vec3 y=t*(2.38*t+.063)/(t*(2.36*t+.80)+.161);
   float v=dot(y,Y);
   return clamp(mix(vec3(v),y,1.13-.21*smoothstep(.57,.99,v)),0.,1.);
  }
  void main(){
   vec3 c=max(vec3(0.),texelFetch(src,ivec2(gl_FragCoord.xy),0).rgb);
   if(!diagnostic){
    // Opposed bilinear footprints keep the two-tap estimate centred.
    vec3 a=READ_LEVEL(src,tc+texel*vec2(.72,.72)).rgb;
    vec3 b=READ_LEVEL(src,tc-texel*vec2(.72,.72)).rgb;
    float l=dot(c,Y);
    float high=(l-.5*dot(a+b,Y))/(l+.035);
    c*=1.+clarity*clamp(high,-.38,.38);
    vec3 flare=mix(READ_LEVEL(fine,tc).rgb,READ_LEVEL(wide,tc).rgb,.65);
    #ifndef VERTEX_GAIN
     float gain=exp2(ev+(automatic?priorEV():0.));
    #endif
    c=response((c+flare*.038)*gain);
   }
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`,vertex?gainVS:vs)
 }
 const finish=composite(true),compact=composite(false)
 // A single large triangle removes the internal diagonal and its helper
 // fragments. UVs interpolate to [0,1] in the visible viewport.
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
 geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2))
 const quad=new T.Mesh(geometry,finish)
 quad.frustumCulled=false;scene.add(quad)
 function draw(mat,src,out){
  u.src.value=src;quad.material=mat;renderer.setRenderTarget(out);renderer.render(scene,ortho)
 }
 let ready=false,slot=0
 function render(src,w,h,{auto,ev,clarity},dt,debug){
  if(auto&&!debug&&(!ready||dt>0))pass('测光与适应',()=>{
   draw(measure,src,tile)
   u.prior.value=ready?adapt[1-slot].texture:tile.texture
   u.delta.value=ready?Math.min(.12,dt):-1
   draw(adaptEV,tile.texture,adapt[slot])
   slot=1-slot;ready=true
  })
  if(!debug)pass('高光扩散',()=>{
   core.setSize(Math.max(1,w>>2),Math.max(1,h>>2))
   halo.setSize(Math.max(1,w>>4),Math.max(1,h>>4))
   u.texel.value.set(1/w,1/h);draw(first,src,core)
   u.texel.value.set(1/core.width,1/core.height);draw(second,core.texture,halo)
  })
  u.diagnostic.value=debug;u.automatic.value=auto
  u.prior.value=ready?adapt[1-slot].texture:tile.texture
  u.ev.value=ev;u.clarity.value=clarity;u.texel.value.set(1/w,1/h)
  pass('最终合成',()=>draw(w*h>=vertexMinPixels?finish:compact,src,null))
 }
 function dispose(){
  for(const obj of [...meshes,tile,...adapt,core,halo,quad.geometry])obj.dispose()
 }
 return {render,dispose,reset(){ready=false}}
}
