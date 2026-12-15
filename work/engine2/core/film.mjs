// RGB stays linear until the output pass. A fixed-size log-luminance meter
// adapts to the scene without a CPU readback. Its 1x1 history also fits RGBA8.
import * as T from 'three'
import {vs} from '../../engine1/atmosphere.mjs'
export function makeFilm(renderer,hdr,stage=(_,draw)=>draw()){
 const target=(w,h,float=false)=>new T.WebGLRenderTarget(w,h,{
  type:float&&hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:false})
 const light=target(32,32),tiles=target(4,4),adapt=[target(1,1),target(1,1)]
 const bloom=Array.from({length:4},()=>target(1,1,true))
 const u={src:{value:null},pixel:{value:new T.Vector2()},history:{value:null},automatic:{value:true},
  delta:{value:0},first:{value:0},ev:{value:0},clarity:{value:.16},debug:{value:false},
  core:{value:bloom[1].texture},wide:{value:bloom[3].texture}}
 const ortho=new T.OrthographicCamera(-1,1,1,-1,0,2),scene=new T.Scene()
 const programs=[]
 function pass(code){
  const mat=new T.ShaderMaterial({vertexShader:vs,uniforms:u,depthWrite:false,depthTest:false,
   fragmentShader:'varying vec2 tc; uniform sampler2D src,history; uniform vec2 pixel; const vec3 Y=vec3(.2126,.7152,.0722);\n'+code})
  programs.push(mat);return mat
 }
 const meter=pass(`
  void main(){
   float v=0.;
   for(int y=0;y<3;y++)for(int x=0;x<3;x++){
    vec2 uv=tc+(vec2(float(x),float(y))-1.)/96.;
    v+=clamp(log2(max(dot(texture2D(src,uv).rgb,Y),.002)), -7.,2.);
   }
   float weight=1.-.68*smoothstep(.09,.68,length(tc-.5));
   gl_FragColor=vec4((v/9.+7.)*(weight/9.),weight,0.,1.);
  }`)
 const sum=pass(`
  void main(){
   vec2 mean=vec2(0.);
   for(int y=0;y<8;y++)for(int x=0;x<8;x++)
    mean+=texture2D(src,tc+(vec2(float(x),float(y))-3.5)/32.).rg;
   gl_FragColor=vec4(mean/64.,0.,1.);
  }`)
 const exposure=pass(`
  uniform float delta;
  void main(){
   vec2 mean=vec2(0.);
   for(int y=0;y<4;y++)for(int x=0;x<4;x++)
    mean+=texture2D(src,(vec2(float(x),float(y))+.5)/4.).rg;
   float average=mean.x/max(mean.y,.0001)*9.-7.;
   float target=clamp((-3.42-average)*.55,-.68,.93);
   float prior=texture2D(history,vec2(.5)).r*2.-1.;
   float k=delta<0.?1.:1.-exp(-delta*(target>prior?2.05:4.15));
   gl_FragColor=vec4(mix(prior,target,k)*.5+.5,0.,0.,1.);
  }`)
 const down=pass(`
  uniform float first;
  vec3 tap(vec2 p){
   vec3 c=max(vec3(0.),texture2D(src,tc+pixel*p).rgb);
   float b=max(max(c.x,c.y),c.z);
   return first>.5?c*smoothstep(.66,1.7,b)*min(1.,7./max(.01,b)):c;
  }
  void main(){
   vec3 b=tap(vec2(0.))*.25;
   for(int i=0;i<4;i++){
    vec2 v=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);
    b+=.125*tap(v)+.0625*tap(vec2(v.x+v.y,v.x-v.y));
   }
   gl_FragColor=vec4(b,1.);
  }`)
 const print=pass(`
  uniform sampler2D core,wide;
  uniform bool automatic,debug;
  uniform float ev,clarity;
  vec3 film(vec3 x){
   // A gentle shoulder in a compressed gamut, restoring chroma in midtones.
   vec3 t=mix(x,vec3(dot(x,Y)),.145);
   vec3 y=(t*(2.29*t+.082))/(t*(2.22*t+.829)+.145);
   float l=dot(y,Y);
   return max(vec3(0.),mix(vec3(l),y,1.13-.19*smoothstep(.56,1.,l)));
  }
  void main(){
   vec3 a=max(vec3(0.),texture2D(src,tc).rgb),c=a;
   if(!debug){
    vec3 soft=.25*(texture2D(src,tc+vec2(pixel.x,0.)).rgb+texture2D(src,tc-vec2(pixel.x,0.)).rgb+
       texture2D(src,tc+vec2(0.,pixel.y)).rgb+texture2D(src,tc-vec2(0.,pixel.y)).rgb);
    float l=dot(a,Y),diff=l-dot(soft,Y);
    float local=clamp(diff/(l+.028),-.4,.4);
    a*=1.+local*clarity;
    vec3 glow=mix(texture2D(core,tc).rgb,texture2D(wide,tc).rgb,.54);
    float exposure=ev+(automatic?texture2D(history,vec2(.5)).r*2.-1.:0.);
    c=film((a+.05*glow)*exp2(exposure));
   }
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),print)
 quad.frustumCulled=false;scene.add(quad)
 let next=0,ready=false
 function draw(mat,input,out){
  u.src.value=input;quad.material=mat;renderer.setRenderTarget(out);renderer.render(scene,ortho)
 }
 function render(image,w,h,{ev,auto,clarity},dt,debug){
  if(auto&&!debug&&(!ready||dt>0))stage('测光与适应',()=>{
   draw(meter,image,light);draw(sum,light.texture,tiles)
   u.delta.value=ready?Math.min(.12,dt):-1
   u.history.value=ready?adapt[1-next].texture:tiles.texture
   draw(exposure,tiles.texture,adapt[next])
   ready=true;next=1-next
  })
  u.history.value=ready?adapt[1-next].texture:tiles.texture
  u.automatic.value=auto;u.ev.value=ev;u.debug.value=debug;u.clarity.value=clarity
  if(!debug)stage('高光扩散',()=>{
   let a=w,b=h,input=image
   for(const [k,rt] of bloom.entries()){
    u.first.value=+(k===0);u.pixel.value.set(1/a,1/b)
    a=Math.max(1,a>>1);b=Math.max(1,b>>1);rt.setSize(a,b)
    draw(down,input,rt);input=rt.texture
   }
  })
  u.pixel.value.set(1/w,1/h);stage('最终合成',()=>draw(print,image,null))
 }
 function dispose(){
  for(const resource of [light,tiles,...adapt,...bloom,...programs,quad.geometry])resource.dispose()
 }
 return {render,reset(){ready=false},dispose}
}
