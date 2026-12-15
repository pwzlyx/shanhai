// Resolve optical scatter before the single conversion to the display gamut.
import * as T from 'three'
import {vs} from './atmosphere.mjs'
export function makeOutput(renderer,hdr){
 const pyramid=Array.from({length:4},()=>new T.WebGLRenderTarget(1,1,{
  type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:false}))
 const ortho=new T.OrthographicCamera(-1,1,1,-1,0,2),scene=new T.Scene()
 const u={src:{value:null},pixel:{value:new T.Vector2()},first:{value:0},ev:{value:0},
  narrow:{value:pyramid[1].texture},wide:{value:pyramid[3].texture},debug:{value:false},bloom:{value:.047}}
 function pass(code){
  return new T.ShaderMaterial({uniforms:u,vertexShader:vs,depthWrite:false,depthTest:false,fragmentShader:
   'varying vec2 tc; uniform sampler2D src; uniform vec2 pixel;\n'+code})
 }
 const down=pass(`
  uniform float first;
  vec3 get(vec2 d){
   vec3 c=max(vec3(0.),texture2D(src,tc+d*pixel).rgb);
   float peak=max(c.r,max(c.g,c.b));
   if(first>.5)c*=smoothstep(.62,1.86,peak)*min(1.,8./max(.01,peak));
   return c;
  }
  void main(){
   vec3 s=get(vec2(0.))*.25;
   for(int i=0;i<4;i++){
    vec2 v=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);
    s+=.125*get(v)+.0625*get(vec2(v.x+v.y,v.x-v.y));
   }
   gl_FragColor=vec4(s,1.);
  }`)
 const print=pass(`
  uniform sampler2D narrow,wide;
  uniform float ev,bloom;
  uniform bool debug;
  vec3 film(vec3 x){
   // Compress highlights in a narrower gamut to avoid clipping a
   // single saturated channel and preserve hue through the shoulder.
   vec3 c=mix(x,vec3(dot(x,vec3(.2126,.7152,.0722))),.163);
   vec3 y=(c*(2.29*c+.085))/(c*(2.22*c+.821)+.142);
   float l=dot(y,vec3(.2126,.7152,.0722));
   y=mix(vec3(l),y,1.11-.18*smoothstep(.63,1.,l));
   return max(vec3(0.),y);
  }
  void main(){
   vec3 radiance=max(vec3(0.),texture2D(src,tc).rgb);
   vec3 glare=mix(texture2D(narrow,tc).rgb,texture2D(wide,tc).rgb,.56);
   vec3 c=debug?radiance:film((radiance+glare*bloom)*exp2(ev));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`)
 const screen=new T.Mesh(new T.PlaneGeometry(2,2),down);screen.frustumCulled=false;scene.add(screen)
 function render(image,w,h,ev,debug){
  const input=image
  screen.material=down
  for(const [k,rt] of pyramid.entries()){
   u.src.value=image;u.first.value=+(k===0)
   u.pixel.value.set(1/w,1/h)
   w=Math.max(1,w>>1);h=Math.max(1,h>>1)
   rt.setSize(w,h);renderer.setRenderTarget(rt);renderer.render(scene,ortho)
   image=rt.texture
  }
  u.src.value=input;u.ev.value=ev;u.debug.value=debug
  screen.material=print;renderer.setRenderTarget(null);renderer.render(scene,ortho)
 }
 return {render,dispose(){for(const t of pyramid)t.dispose();down.dispose();print.dispose();screen.geometry.dispose()}}
}
