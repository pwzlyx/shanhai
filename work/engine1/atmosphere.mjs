// World-length extinction integration along the camera ray. Opaque depth
// terminates each ray. In-scattering samples the same sun atlas as surfaces.
import * as T from 'three'
export const vs='varying vec2 tc; void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}'
export function makeAtmosphere(renderer,hdr,cache,dir,density=1){
 const output=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:hdr?T.HalfFloatType:T.UnsignedByteType})
 const uniforms={...cache.u,image:{value:null},depthImage:{value:null},toWS:{value:new T.Matrix4()},
  eye:{value:new T.Vector3()},sunDir:{value:dir},offset:{value:0},medium:{value:density},quality:{value:1},diagnostic:{value:0}}
 const shader=new T.ShaderMaterial({uniforms,vertexShader:vs,depthTest:false,depthWrite:false,fragmentShader:`
 varying vec2 tc;
 uniform highp sampler2D image,depthImage,eSunDepth;
 uniform mat4 toWS,eSunMatrix;
 uniform vec3 eye,sunDir;
 uniform float offset,medium,quality,eSunOn,diagnostic;
 float visibility(vec3 pos){
  vec3 p=(eSunMatrix*vec4(pos,1.)).xyz;
  float border=smoothstep(.935,1.,max(abs(p.x),abs(p.y)));
  vec3 uv=p*.5+.5;
  return mix(smoothstep(-.0007,.0007,texture2D(eSunDepth,uv.xy).r-uv.z+.00017),1.,border);
 }
 void main(){
  float z=texture2D(depthImage,tc).r;
  vec4 q=toWS*vec4(tc*2.-1.,z*2.-1.,1.);
  vec3 point=q.xyz/q.w,ray=point-eye;
  float dist=max(.0001,length(ray));
  ray/=dist;
  if(diagnostic>.5){
   float a=z>.999999?1.:visibility(point);
   gl_FragColor=vec4(vec3(.025+.86*a),1.);return;
  }
  // Far mountain materials already include their own aerial perspective.
  // Only integrate the local layer up to the edge of the sun volume.
  float travel=min(dist,46.);
  float n=quality>.5?24.:10.;
  float ds=travel/n;
  float hash=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+offset);
  float mu=clamp(dot(ray,sunDir),-1.,1.);
  float phase=.183*.5775/pow(1.4225-1.30*mu,1.5)+.139;
  vec3 sky=vec3(.115,.210,.336);
  vec3 sun=vec3(.91,.625,.331)*phase;
  vec3 scatter=vec3(0.);
  float T=1.;
  for(int i=0;i<24;i++){
   if(float(i)>=n)break;
   float along=(float(i)+hash)*ds;
   vec3 pos=eye+along*ray;
   float rho=.0035+.007*exp(-max(pos.y,0.)*.295);
   rho*=smoothstep(.8,13.,along);
   float stepT=exp(-ds*rho*medium);
   float direct=mix(1.,visibility(pos),eSunOn);
   scatter+=T*(1.-stepT)*(sky+sun*direct);
   T*=stepT;
  }
  vec3 lit=texture2D(image,tc).rgb;
  // The background sky already contains the solar disk.
  float farAir=z>.999999?.24:1.;
  gl_FragColor=vec4(mix(lit,lit*T+scatter,farAir),1.);
 }`})
 const scene=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const screen=new T.Mesh(new T.PlaneGeometry(2,2),shader);screen.frustumCulled=false;scene.add(screen)
 function render(image,depth,camera,w,h,high,index,debug){
  output.setSize(w,h)
  uniforms.toWS.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
  uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld)
  uniforms.image.value=image;uniforms.depthImage.value=depth
  uniforms.offset.value=(index*.61803399)%1;uniforms.quality.value=+high;uniforms.diagnostic.value=+debug
  renderer.setRenderTarget(output);renderer.render(scene,ortho)
  return output.texture
 }
 return {render,dispose(){screen.geometry.dispose();shader.dispose();output.dispose()}}
}
