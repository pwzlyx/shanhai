// Near-field obscurance and one diffuse bounce in view space. Distances in m.
// Three r180, normal WebGL depth [0,1], linear colour in and out.
import * as T from 'three'

const vertexShader=`
 void main(){gl_Position=vec4(position.xy,0.,1.);}
`
const space=`
 uniform highp sampler2D cameraZ;
 uniform mat4 invProj;
 uniform vec2 extent,small;
 uniform float ortho,unit;
 const float reach=44.;
 vec2 uvAt(vec2 texel){return (texel+.5)/extent;}
 vec2 anchor(vec2 tile){return min(2.*tile+vec2(1.),extent-1.);}
 vec3 positionAt(vec2 xy){
   vec2 c=clamp(xy,vec2(0.),extent-1.);
   float d=texelFetch(cameraZ,ivec2(c),0).r;
   if(d>=1.)return vec3(0.,0.,-reach-1.);
   vec4 h=invProj*vec4(uvAt(c)*2.-1.,d*2.-1.,1.);
   return h.xyz/max(h.w,1.e-7);
 }
 // Resolve the shorter of the two one-sided differences on each axis.
 // At a silhouette, do not estimate a tangent from the sky behind a paw.
 vec3 surfaceNormal(vec2 xy,vec3 p){
   vec3 l=p-positionAt(xy-vec2(1.,0.)),r=positionAt(xy+vec2(1.,0.))-p;
   vec3 b=p-positionAt(xy-vec2(0.,1.)),t=positionAt(xy+vec2(0.,1.))-p;
   vec3 dx=(xy.x<1.||(xy.x<extent.x-1.&&abs(l.z)>abs(r.z)))?r:l;
   vec3 dy=(xy.y<1.||(xy.y<extent.y-1.&&abs(b.z)>abs(t.z)))?t:b;
   vec3 n=cross(dx,dy);
   return n*inversesqrt(max(dot(n,n),1.e-24));
 }
 // Conventional cameras see the positive side of the normal in ray space,
 // but a perspective silhouette can have negative view z. Use octahedral
 // encoding of the entire sphere, including this narrow grazing region.
 vec2 octWrap(vec2 v){return (1.-abs(v.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),v));}
 vec2 encodeN(vec3 n){
   n/=max(dot(abs(n),vec3(1.)),1.e-8);
   return .5+.5*(n.z<0.?octWrap(n.xy):n.xy);
 }
 vec3 decodeN(vec2 e){
   vec2 v=e*2.-1.;
   vec3 n=vec3(v,1.-abs(v.x)-abs(v.y));
   if(n.z<0.)n.xy=octWrap(n.xy);
   return normalize(n);
 }
 // 16-bit fixed-point linear depth, independent of renderable float support.
 vec2 packD(float d){
   float code=floor(clamp(d/reach,0.,1.)*65535.+.5);
   return vec2(floor(code/256.),mod(code,256.))/255.;
 }
 float unpackD(vec2 v){return dot(v,vec2(256.,1.))*(reach/257.);}
 vec3 fromD(vec2 tile,float d){
   vec4 p=invProj*vec4(uvAt(anchor(tile))*2.-1.,0.,1.);
   return vec3(p.xy*mix(-d/min(-1.e-7,p.z),1./max(p.w,1.e-7),ortho),-d);
 }
 float metresPerPixel(float d){return unit*mix(d,1.,ortho);}
`
const prepare=space+`
 void main(){
   vec2 xy=anchor(floor(gl_FragCoord.xy));
   vec3 p=positionAt(xy);
   vec3 n=surfaceNormal(xy,p);
   gl_FragColor=vec4(encodeN(n),packD(-p.z));
 }
`
const estimate=space+`
 uniform highp sampler2D guide,radiance;
 uniform int steps;
 void main(){
   vec2 tile=floor(gl_FragCoord.xy);
   vec4 g=texelFetch(guide,ivec2(tile),0);
   float d=unpackD(g.ba);
   if(d>42.||d<.001){gl_FragColor=vec4(0.);return;}
   vec3 p=fromD(tile,d),normal=decodeN(g.rg);
   const float radius=.56;
   float pixelSize=metresPerPixel(d);
   float r=clamp(.5*radius/max(pixelSize,.00001),2.,76.);
   float bias=.003+min(.018,.41*pixelSize);
   // The interleaved sequence is fixed in raster space. Short samples take
   // priority over distant ones. No changing RNG or temporal history here.
   float phase=fract(52.982*fract(dot(tile,vec2(.06711056,.00583715))));
   vec2 ray=vec2(cos(6.2831853*phase),sin(6.2831853*phase));
   const mat2 turn=mat2(-.73736888,.67549029,-.67549029,-.73736888);
   float occ=0.;
   vec3 bounce=vec3(0.);
   float invCount=1./float(steps);
   for(int i=0;i<20;i++){
     if(i>=steps)break;
     float t=(float(i)+.57)*invCount;
     ray=turn*ray;
     vec2 u=tile+floor(ray*max(1.,r*t*sqrt(t))+.5);
     if(any(lessThan(u,vec2(0.)))||any(greaterThanEqual(u,small)))continue;
     vec4 q=texelFetch(guide,ivec2(u),0);
     float z=unpackD(q.ba);
     if(abs(z-d)>=radius)continue;
     vec3 delta=fromD(u,z)-p;
     float len2=dot(delta,delta);
     if(len2>=radius*radius||len2<1.e-9)continue;
     float invLen=inversesqrt(len2);
     vec3 line=delta*invLen;
     float receive=max(0.,dot(normal,line)-.061-bias*invLen);
     float emit=max(0.,-dot(decodeN(q.rg),line));
     float falloff=1.-len2/(radius*radius);
     float form=receive*falloff*falloff;
     // A grazing obstacle can occlude the hemisphere. Only an opposing
     // surface that actually faces this point can return coloured light.
     occ+=form*(.43+.57*emit);
     vec3 sampleLight=max(texelFetch(radiance,ivec2(anchor(u)),0).rgb,vec3(0.));
     float l=dot(sampleLight,vec3(.2126,.7152,.0722));
     bounce+=form*emit*sampleLight/(1.+.87*l);
   }
   float scale=invCount*(1.-smoothstep(24.,42.,d));
   gl_FragColor=vec4(clamp(bounce*scale*2.,0.,1.),min(1.,occ*scale*3.35));
 }
`
const compose=space+`
 uniform highp sampler2D guide,irradiance,radiance;
 uniform bool debugAO;
 void main(){
   vec2 xy=floor(gl_FragCoord.xy);
   vec4 src=texelFetch(radiance,ivec2(xy),0);
   vec3 p=positionAt(xy);
   float d=-p.z;
   if(d>=42.||d<.001){
     gl_FragColor=debugAO?vec4(1.):src;
     return;
   }
   vec3 n=surfaceNormal(xy,p);
   vec2 centre=(xy-1.)*.5;
   vec2 tile=floor(xy*.5);
   float footprint=min(.067,metresPerPixel(d));
   float planeTol=.004+1.07*footprint;
   float depthTol=.017+5.1*footprint;
   vec4 sum=vec4(0.);
   float total=0.;
   // Upsample only indirect lighting. Preserve every original full-resolution
   // colour texel and reject half-res neighbours on another surface.
   for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
     vec2 u=tile+vec2(float(i),float(j));
     if(any(lessThan(u,vec2(0.)))||any(greaterThanEqual(u,small)))continue;
     vec4 g=texelFetch(guide,ivec2(u),0);
     float z=unpackD(g.ba);
     if(abs(z-d)>.17+3.*depthTol)continue;
     float cosine=max(0.,dot(n,decodeN(g.rg)));
     float planeError=dot(n,fromD(u,z)-p)/planeTol;
     float jump=(z-d)/depthTol;
     vec2 off=u-centre;
     float w=exp2(-.82*dot(off,off)-1.8*planeError*planeError-.42*jump*jump);
     w*=smoothstep(.45,.96,cosine);
     sum+=texelFetch(irradiance,ivec2(u),0)*w;
     total+=w;
   }
   // Thin geometry may have no representative in the half-resolution grid.
   // In that case smoothly fall back to the unmodified pixel.
   vec4 indirect=sum/max(total,.52);
   if(debugAO){gl_FragColor=vec4(vec3(1.-indirect.a),1.);return;}
   vec3 receiver=clamp(sqrt(max(src.rgb,vec3(0.))*1.32),0.,.87);
   vec3 returned=indirect.rgb*.23*receiver;
   gl_FragColor=vec4(src.rgb*(1.-.58*indirect.a*clamp(src.a,0.,1.))+returned,src.a);
 }
`

export function makeIndirect(renderer,hdr){
 const type=hdr?T.HalfFloatType:T.UnsignedByteType
 function target(label,storage,filter){
  const r=new T.WebGLRenderTarget(1,1,{
   type:storage,minFilter:filter,magFilter:filter,depthBuffer:false,stencilBuffer:false,
   generateMipmaps:false,colorSpace:T.NoColorSpace
  })
  r.texture.name='Near field / '+label
  return r
 }
 const guide=target('view normals + depth',T.UnsignedByteType,T.NearestFilter)
 const field=target('irradiance + obscurance',type,T.NearestFilter)
 const output=target('linear colour',type,T.LinearFilter)
 const scene=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const uniforms={
  cameraZ:{value:null},radiance:{value:null},
  guide:{value:guide.texture},irradiance:{value:field.texture},
  invProj:{value:new T.Matrix4()},extent:{value:new T.Vector2()},small:{value:new T.Vector2()},
  unit:{value:1},ortho:{value:0},steps:{value:20},debugAO:{value:false}
 }
 const programs=[prepare,estimate,compose].map((fragmentShader,i)=>new T.ShaderMaterial({
  name:'IndirectPass'+i,uniforms,vertexShader,fragmentShader,
  depthTest:false,depthWrite:false,toneMapped:false,blending:T.NoBlending
 }))
 const tri=new T.BufferGeometry()
 tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
 const mesh=new T.Mesh(tri,programs[0]);mesh.frustumCulled=false;scene.add(mesh)
 let disposed=false
 function draw(rt,i){
  mesh.material=programs[i]
  renderer.setRenderTarget(rt)
  renderer.render(scene,lens)
 }
 function render(source,depth,camera,width,height,high,debug=false){
  if(disposed)throw Error('Indirect pass disposed')
  const w=Math.max(1,Math.floor(width)),h=Math.max(1,Math.floor(height))
  const sw=Math.ceil(w/2),sh=Math.ceil(h/2)
  guide.setSize(sw,sh);field.setSize(sw,sh);output.setSize(w,h)
  uniforms.extent.value.set(w,h);uniforms.small.value.set(sw,sh)
  uniforms.cameraZ.value=depth;uniforms.radiance.value=source
  uniforms.invProj.value.copy(camera.projectionMatrixInverse)
  uniforms.unit.value=2/(Math.abs(camera.projectionMatrix.elements[5])*h)
  uniforms.ortho.value=camera.isOrthographicCamera?1:0
  uniforms.steps.value=high?20:10
  uniforms.debugAO.value=!!debug
  const prior=renderer.getRenderTarget()
  const priorFace=renderer.getActiveCubeFace?.()??0,priorMip=renderer.getActiveMipmapLevel?.()??0
  try{draw(guide,0);draw(field,1);draw(output,2)}
  finally{renderer.setRenderTarget(prior,priorFace,priorMip)}
  return output.texture
 }
 function dispose(){
  if(disposed)return
  disposed=true
  scene.remove(mesh);tri.dispose();for(const m of programs)m.dispose()
  guide.dispose();field.dispose();output.dispose()
  uniforms.cameraZ.value=uniforms.radiance.value=null
 }
 return {render,dispose}
}
