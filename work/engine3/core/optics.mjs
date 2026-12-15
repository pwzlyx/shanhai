// Linear radiance through the last draw. Exposure uses a high and a low byte
// even on the RGBA8 path. Never interpolate packed values in texture space.
import * as T from 'three'
import {vs} from '../../engine1/atmosphere.mjs'
export function makeOptics(renderer,hdr,pass){
 const target=(floating=false)=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,
  type:hdr&&floating?T.HalfFloatType:T.UnsignedByteType})
 const tile=target(true),adapt=[target(),target()],core=target(true),halo=target(true)
 tile.setSize(8,8)
 const u={src:{value:null},delta:{value:-1},prior:{value:null},fine:{value:core.texture},wide:{value:halo.texture},
  automatic:{value:true},ev:{value:0},clarity:{value:0},texel:{value:new T.Vector2()},diagnostic:{value:false}}
 const scene=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const meshes=[]
 function program(body){
  const m=new T.ShaderMaterial({uniforms:u,vertexShader:vs,depthTest:false,depthWrite:false,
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
 const finish=program(`
  uniform highp sampler2D fine,wide;
  uniform bool automatic,diagnostic;
  uniform float ev,clarity;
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
   vec3 c=max(vec3(0.),texture2D(src,tc).rgb);
   if(!diagnostic){
    // Opposed bilinear footprints keep the two-tap estimate centred.
    vec3 a=texture2D(src,tc+texel*vec2(.72,.72)).rgb;
    vec3 b=texture2D(src,tc-texel*vec2(.72,.72)).rgb;
    float l=dot(c,Y);
    float high=(l-.5*dot(a+b,Y))/(l+.035);
    c*=1.+clarity*clamp(high,-.38,.38);
    vec3 flare=mix(texture2D(fine,tc).rgb,texture2D(wide,tc).rgb,.65);
    float e=ev+(automatic?priorEV():0.);
    c=response((c+flare*.038)*exp2(e));
   }
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),finish)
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
  pass('最终合成',()=>draw(finish,src,null))
 }
 function dispose(){
  for(const obj of [...meshes,tile,...adapt,core,halo,quad.geometry])obj.dispose()
 }
 return {render,dispose,reset(){ready=false}}
}
