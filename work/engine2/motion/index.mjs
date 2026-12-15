// Extends the frozen Render I temporal pass. Both operate in linear light.
// One full-screen reconstruction pass. The history stores linear radiance in
// RGB and eye-space depth in A. Keep jitter out of the history coordinate
// system: a stationary camera must accumulate the same texel without drift.
import * as T from 'three'
import {makeVelocity,unpackVelocity} from './velocity.mjs'

const vertexShader=`
void main(){gl_Position=vec4(position.xy,0.,1.);}
`
const originalFilter=` vec3 past=opponent(old.rgb/old.a);
 vec3 center=opponent(now),lo=center,hi=center,sum=center,sq=center*center;
 for(int y=-1;y<=1;++y)for(int x=-1;x<=1;++x){
  if(x==0&&y==0)continue;
  ivec2 q=clamp(id+ivec2(x,y),ivec2(0),ivec2(sizePx)-1);
  vec3 c=opponent(texelFetch(currentRGB,q,0).rgb);
  lo=min(lo,c);hi=max(hi,c);sum+=c;sq+=c*c;
 }
 vec3 mean=sum/9.;
 vec3 sigma=sqrt(max(sq/9.-mean*mean,vec3(0.)));
 vec3 extent=sigma*(dynamicScene?1.25:1.72)+.0001;
 lo=max(lo,mean-extent);hi=min(hi,mean+extent);
 vec3 mid=(lo+hi)*.5;
 vec3 outside=abs(past-mid)/max((hi-lo)*.5,vec3(.0001));
 float shrink=max(1.,max(outside.x,max(outside.y,outside.z)));
 vec3 clipped=mid+(past-mid)/shrink;
 // Samples with matching geometry can reuse more history. Keep the
 // conservative camera fallback for untracked foliage and water.
 float mismatch=length(past-center)/(.018+.16*max(center.x,mean.x)+1.65*length(sigma));
 float reactive=stationary&&!dynamicScene?0.:smoothstep(.35,1.8,mismatch);
 float motion=smoothstep(1.,42.,length(travel));
 float weight=min(blend,dynamicScene?(tracked?.67:.46):.875)*old.a*(1.-motion*(tracked?.35:.61))*(1.-reactive*(dynamicScene?.94:.58));
 gl_FragColor.rgb=mix(now,max(vec3(0.),radiance(clipped)),weight);`
const rebuild=filter=>`
uniform highp sampler2D currentRGB,currentZ,history;
uniform vec2 sizePx;
uniform mat4 toPrevious;
uniform vec4 previousZ,eyeZ;
uniform float blend;
uniform bool stationary,dynamicScene;
${unpackVelocity}

// Reversible luma / opponent colour coordinates for neighbourhood testing.
vec3 opponent(vec3 c){
 return vec3(dot(c,vec3(.25,.5,.25)),(c.r-c.b)*.5,(c.g-(c.r+c.b)*.5)*.5);
}
vec3 radiance(vec3 c){return vec3(c.x-c.z+c.y,c.x+c.z,c.x-c.z-c.y);}

#ifdef HISTORY_HALF
 float packZ(float z){return min(z,65504.);}
 float unpackZ(float z){return z;}
 float depthLimit(float z){return .002+.006*max(z,.75);}
#else
 float packZ(float z){return min(log2(1.+z)*.10,1.);}
 float unpackZ(float z){return exp2(z*10.)-1.;}
 // Half an 8-bit bin of this logarithm is ~1.37% of (1+z). Keep
 // quantisation alone from reducing stationary history confidence.
 float depthLimit(float z){return .030*(1.+z);}
#endif

// Reject each tap before bilinear interpolation. A depth-filtered average
// across a silhouette can otherwise invent a surface that never existed.
vec4 tap(ivec2 p,float expected){
 vec4 c=texelFetch(history,clamp(p,ivec2(0),ivec2(sizePx)-1),0);
 float delta=abs(unpackZ(c.a)-expected);
 float threshold=depthLimit(expected);
 float visible=1.-smoothstep(.5*threshold,threshold,delta);
 return vec4(c.rgb*visible,visible);
}
float depthAt(ivec2 id){
 float d=texelFetch(currentZ,clamp(id,ivec2(0),ivec2(sizePx)-1),0).r*2.-1.;
 return -(eyeZ.x*d+eyeZ.y)/(eyeZ.z*d+eyeZ.w);
}
void main(){
 ivec2 id=ivec2(gl_FragCoord.xy);
 vec3 now=texelFetch(currentRGB,id,0).rgb;
 float ndc=texelFetch(currentZ,id,0).r*2.-1.;
 float invW=eyeZ.z*ndc+eyeZ.w;
 float depth=-(eyeZ.x*ndc+eyeZ.y)/invW;
 gl_FragColor=vec4(now,packZ(depth));
 if(blend<=0.||invW<=0.)return;

 vec4 clip=vec4(gl_FragCoord.xy*(2./sizePx)-1.,ndc,1.);
 vec4 prev=toPrevious*clip;
 vec4 flow=flowAt(id);
 if(flow.a>1.5)return;
 bool tracked=flow.a>.5;
 if(!tracked&&(prev.w<=0.||any(greaterThan(abs(prev.xyz),vec3(prev.w*1.00001)))))return;
 vec2 oldPx=tracked?gl_FragCoord.xy+flow.xy:(stationary?gl_FragCoord.xy:(prev.xy/prev.w*.5+.5)*sizePx);
 if(any(lessThan(oldPx,vec2(0.)))||any(greaterThan(oldPx,sizePx)))return;
 vec2 travel=oldPx-gl_FragCoord.xy;
 float expected=tracked?flow.z:(stationary?depth:-dot(previousZ,clip)/invW);
 vec4 old;
 if(stationary&&!tracked){
  old=tap(id,expected);
  if(!dynamicScene&&old.a<1.){
   // A static silhouette is hit on only part of the jitter cycle. Treat
   // this as subpixel coverage only if one of the adjacent current
   // surfaces has the missing depth. A full disocclusion still rejects.
   vec4 prior=texelFetch(history,id,0);
   float z=unpackZ(prior.a);
   float dx=min(abs(depthAt(id+ivec2(1,0))-z),abs(depthAt(id-ivec2(1,0))-z));
   float dy=min(abs(depthAt(id+ivec2(0,1))-z),abs(depthAt(id-ivec2(0,1))-z));
   if(min(dx,dy)<depthLimit(z))old=vec4(prior.rgb,1.);
  }
 }else{
  vec2 f=fract(oldPx-.5);
  ivec2 p=ivec2(floor(oldPx-.5));
  old=mix(mix(tap(p,expected),tap(p+ivec2(1,0),expected),f.x),
          mix(tap(p+ivec2(0,1),expected),tap(p+ivec2(1,1),expected),f.x),f.y);
 }
 if(old.a<.04)return;
${filter}
}
`

// The centre followed by a seven-point star has zero mean over one cycle.
// Offsets are in source pixels and remain inside their reconstruction cell.
const offsets=Array.from({length:8},(_,i)=>{
 const angle=(i-1)*Math.PI*6/7+.19
 return i?[.435*Math.cos(angle),.435*Math.sin(angle)]:[0,0]
})

export function makeMotion(renderer,hdr,tuning=null){
 const fragmentShader=rebuild(originalFilter)
 const stats={tracked:0,visible:0,skinned:0,dynamic:0,morph:0,draws:0,history:0,
  vectorFormat:hdr?'RGBA16F':'RGBA8 (11+11+8+2)'}
 const velocity=makeVelocity(renderer,hdr,stats)
 const targets=[0,1].map(i=>{
  const rt=new T.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false,
   type:hdr?T.HalfFloatType:T.UnsignedByteType,format:T.RGBAFormat,
   minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false})
  rt.texture.name='Temporal history '+i
  return rt
 })
 const uniforms={
  hasVelocity:{value:false},velocityField:{value:null},currentRGB:{value:null},currentZ:{value:null},history:{value:null},sizePx:{value:new T.Vector2()},
  toPrevious:{value:new T.Matrix4()},previousZ:{value:new T.Vector4()},eyeZ:{value:new T.Vector4()},
  stationary:{value:false},dynamicScene:{value:false},blend:{value:0}
 }
 const material=new T.ShaderMaterial({uniforms,defines:hdr?{HISTORY_HALF:1}:{},
  vertexShader,fragmentShader,depthTest:false,depthWrite:false,toneMapped:false,blending:T.NoBlending})
 const alternate=tuning?.filter?new T.ShaderMaterial({uniforms,defines:material.defines,vertexShader,
  fragmentShader:rebuild(tuning.filter),depthTest:false,depthWrite:false,toneMapped:false,blending:T.NoBlending}):null
 const stage=tuning?.pass??((label,fn)=>fn())
 // Render the diagnostic to its own attachment so toggling it never
 // feeds a false colour back into temporal history.
 const visual=new T.ShaderMaterial({uniforms,defines:material.defines,
  vertexShader,fragmentShader:`
   uniform highp sampler2D currentRGB;
   ${unpackVelocity}
   void main(){
    ivec2 id=ivec2(gl_FragCoord.xy);
    vec4 v=flowAt(id);
    vec3 rgb=texelFetch(currentRGB,id,0).rgb;
    float l=dot(rgb,vec3(.2126,.7152,.0722));
    vec3 base=vec3(.009+.21*l/(l+.46));
    vec3 c=base;
    if(v.a>1.5)c=mix(base,vec3(.72,.15,.045),.56);
    else if(v.a>.5){
     // Colour wheel encodes visible travel, opposite to the lookup vector.
     float speed=length(v.xy);
     vec2 axis=-v.xy/max(.0001,speed);
     vec3 hue=.5+.48*vec3(axis.x,-.5*axis.x+.866*axis.y,-.5*axis.x-.866*axis.y);
     c=mix(base+vec3(.01,.045,.05),hue,smoothstep(.02,.28,speed)*(.31+.68*speed/(speed+6.)));
    }
    gl_FragColor=vec4(c,1.);
   }
  `,depthTest:false,depthWrite:false,toneMapped:false,blending:T.NoBlending})
 const debugTarget=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 debugTarget.texture.name='Motion field diagnostic'
 const scene=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
 quad.frustumCulled=false
 scene.add(quad)
 const stable=new T.Matrix4(),perturbed=new T.Matrix4(),inverse=new T.Matrix4()
 const prevProjection=new T.Matrix4(),prevView=new T.Matrix4(),oldFromClip=new T.Matrix4()
 const position=new T.Vector3(),lastPosition=new T.Vector3(),rotation=new T.Quaternion(),lastRotation=new T.Quaternion()
 let count=0,write=0,prepared=null
 function jitter(camera,w,h,index=0){
  const [x,y]=offsets[index&7],projection=camera.projectionMatrix
  prepared=camera
  stable.copy(projection)
  const e=projection.elements
  if(camera.isOrthographicCamera){e[12]+=2*x/w;e[13]+=2*y/h}
  else {e[8]-=2*x/w;e[9]-=2*y/h}
  perturbed.copy(projection)
  camera.projectionMatrixInverse.copy(projection).invert()
 }
 function reset(){count=0;stats.history=0;velocity.reset()}
 function resolve(source,depth,camera,w,h,moving=false,debugVelocity=false){
  if(w!==targets[0].width||h!==targets[0].height){
   for(const rt of targets)rt.setSize(w,h)
   reset()
  }
  if(prepared!==camera||!perturbed.equals(camera.projectionMatrix))stable.copy(camera.projectionMatrix)
  prepared=null
  position.setFromMatrixPosition(camera.matrixWorld)
  rotation.setFromRotationMatrix(camera.matrixWorld)
  const a=stable.elements,b=prevProjection.elements
  if(count&&(lastPosition.distanceToSquared(position)>.5625||Math.abs(lastRotation.dot(rotation))<.996||
    Math.abs(a[0]/b[0]-1)>.08||Math.abs(a[5]/b[5]-1)>.08||Math.abs(a[8]-b[8])>.1||
    Math.abs(a[9]-b[9])>.1||a[11]!==b[11]||a[10]!==b[10]||a[14]!==b[14]))reset()
  const u=uniforms
  u.stationary.value=stable.equals(prevProjection)&&camera.matrixWorldInverse.equals(prevView)
  u.dynamicScene.value=!!moving
  u.blend.value=count/(count+1)
  u.currentRGB.value=source.texture??source
  u.currentZ.value=depth
  const drawVelocity=()=>velocity.draw(camera,depth,w,h,stable,prevProjection,count>0,moving||debugVelocity)
  const vectors=stats.tracked&&(moving||debugVelocity)?stage('表面运动',drawVelocity):drawVelocity()
  u.hasVelocity.value=!!vectors
  u.velocityField.value=vectors??u.currentRGB.value
  u.history.value=count?targets[1-write].texture:u.currentRGB.value
  u.sizePx.value.set(w,h)
  inverse.copy(stable).invert()
  const e=inverse.elements
  u.eyeZ.value.set(e[10],e[14],e[11],e[15])
  oldFromClip.multiplyMatrices(prevView,camera.matrixWorld).multiply(inverse)
  const z=oldFromClip.elements
  u.previousZ.value.set(z[2],z[6],z[10],z[14])
  u.toPrevious.value.multiplyMatrices(prevProjection,oldFromClip)
  const out=targets[write],before=renderer.getRenderTarget()
  try{
   renderer.setRenderTarget(out)
   if(alternate&&tuning.enabled())quad.material=alternate
   stage('时域重建',()=>renderer.render(scene,ortho))
   if(debugVelocity){
    debugTarget.setSize(w,h)
    renderer.setRenderTarget(debugTarget)
    quad.material=visual;renderer.render(scene,ortho)
   }
  }finally{quad.material=material;renderer.setRenderTarget(before)}
  prevView.copy(camera.matrixWorldInverse)
  prevProjection.copy(stable)
  lastPosition.copy(position)
  lastRotation.copy(rotation)
  write=1-write
  stats.history=Math.min(count+1,8)
  count=Math.min(count+1,7)
  return debugVelocity?debugTarget.texture:out.texture
 }
 function dispose(){
  for(const rt of targets)rt.dispose()
  quad.geometry.dispose()
  alternate?.dispose();material.dispose();visual.dispose();debugTarget.dispose();velocity.dispose()
  uniforms.currentRGB.value=uniforms.currentZ.value=uniforms.history.value=uniforms.velocityField.value=prepared=null
  reset()
 }
 return {track:velocity.track,jitter,resolve,reset,dispose,stats}
}
