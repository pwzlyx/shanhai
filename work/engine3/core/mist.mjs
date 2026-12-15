// Integrate a short layer of terrain mist. Terminate at scene depth so the
// foreground keeps its silhouette, with no upscaled half-resolution edge.
import * as T from 'three'
import {vs} from '../../engine1/atmosphere.mjs'
export function makeMist(renderer,hdr,cache,dir,density){
 const result=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:hdr?T.HalfFloatType:T.UnsignedByteType})
 const u={...cache.u,src:{value:null},zmap:{value:null},eye:{value:new T.Vector3()},
  inv:{value:new T.Matrix4()},sun:{value:dir},strength:{value:density},offset:{value:0},diagnostic:{value:false}}
 const shader=new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,vertexShader:vs,fragmentShader:`
 varying vec2 tc;
 uniform highp sampler2D src,zmap,eSunDepth;
 uniform mat4 inv,eSunMatrix;
 uniform vec3 eye,sun;
 uniform float eSunOn,strength,offset;
 uniform bool diagnostic;
 float lit(vec3 p){
  vec3 v=(eSunMatrix*vec4(p,1.)).xyz;
  float edge=smoothstep(.94,1.,max(abs(v.x),abs(v.y)));
  vec3 t=v*.5+.5;
  return mix(smoothstep(-.00056,.00056,texture2D(eSunDepth,t.xy).r-t.z+.00012),1.,edge);
 }
 void main(){
  float d=texture2D(zmap,tc).r;
  vec4 q=inv*vec4(tc*2.-1.,d*2.-1.,1.);
  vec3 p=q.xyz/q.w;
  if(diagnostic){
   gl_FragColor=vec4(vec3(.025+.86*(d>.999999?1.:lit(p))),1.);return;
  }
  vec3 diff=p-eye;
  float distanceToEye=max(.0001,length(diff));
  vec3 ray=diff/distanceToEye;
  vec3 c=texture2D(src,tc).rgb;
  float span=min(distanceToEye,51.);
  float cosine=clamp(dot(ray,sun),-1.,1.);
  float phase=.148+.089*inversesqrt(pow(1.49-1.40*cosine,3.));
  // A common transmittance plus one direct-light integral replaces a
  // three-channel recurrence. Offset within each interval for temporal AA.
  float stepLength=span/12.;
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+offset);
  float trans=1.,beam=0.;
  for(int i=0;i<12;i++){
   float x=stepLength*(float(i)+noise);
   vec3 s=eye+x*ray;
   float fog=.00215+.0097*exp2(-max(s.y,0.)*.63);
   float loss=clamp(stepLength*fog*strength*smoothstep(1.,11.,x),0.,.1);
   float a=loss*(1.-.5*loss);
   beam+=trans*a*mix(1.,lit(s),eSunOn);
   trans*=1.-a;
  }
  vec3 sky=vec3(.13,.235,.361)*(1.-trans);
  vec3 light=vec3(.91,.63,.31)*phase*beam;
  gl_FragColor=vec4(mix(c,trans*c+sky+light,d>.999999?.16:1.),1.);
 }`})
 const scene=new T.Scene(),camera2D=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader)
 quad.frustumCulled=false;scene.add(quad)
 function render(image,z,camera,w,h,high,index,debug){
  result.setSize(w,h)
  u.src.value=image;u.zmap.value=z;u.eye.value.setFromMatrixPosition(camera.matrixWorld)
  u.inv.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
  u.diagnostic.value=debug;u.offset.value=index*.61803399%1
  renderer.setRenderTarget(result);renderer.render(scene,camera2D)
  return result.texture
 }
 return {render,dispose(){quad.geometry.dispose();shader.dispose();result.dispose()}}
}
