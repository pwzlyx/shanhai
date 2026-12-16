import * as T from 'three'
// Record the underside of the actual posed mesh. This gives a tight contact
// term for each foot and a broader, weaker occlusion under the torso.
export function contact(renderer,terrain){
 const n=1024
 const depthTexture=new T.DepthTexture(n,n,T.UnsignedIntType)
 const target=new T.WebGLRenderTarget(n,n,{depthTexture})
 const fromBelow=new T.OrthographicCamera(-4,4,4,-4,.1,5.1)
 fromBelow.position.set(0,-.6,0);fromBelow.up.set(0,0,1);fromBelow.lookAt(0,0,0)
 const depth=new T.MeshDepthMaterial({side:T.DoubleSide})
 const uniforms={underfoot:{value:depthTexture},actor:{value:0}}
 const mat=terrain.material,old=mat.onBeforeCompile
 mat.onBeforeCompile=s=>{
  old(s)
  Object.assign(s.uniforms,uniforms)
  s.vertexShader='varying vec3 groundPosition;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n groundPosition=position;')
  s.fragmentShader=`
  varying vec3 groundPosition;
  uniform highp sampler2D underfoot;
  uniform float actor;
  float occlusion(){
   if(actor==0.||max(abs(groundPosition.x),abs(groundPosition.z))>3.95)return 1.;
   vec2 uv=groundPosition.xz*.125+.5;
   float occ=0.;float core=0.;
   for(int i=0;i<24;i++){
    float r=(float(i)+.5)/24.;
    vec2 d=vec2(cos(float(i)*2.4),sin(float(i)*2.4))*r*r*.082*actor;
    float h=texture2D(underfoot,uv+d).r*5.-.5-groundPosition.y;
    occ+=(.52*exp2(-max(0.,h)*12./actor)+.48*exp2(-max(0.,h)*1.72/actor));
    float y=texture2D(underfoot,uv+d*.32).r*5.-.5-groundPosition.y;
    core+=1.-smoothstep(.012,.13*actor,y);
   }
   return max(.055,(1.-min(1.,occ*.049))*(1.-min(.9,core*.047)));
  }\n`+s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight*=occlusion();\n#include <opaque_fragment>')
 }
 return (actor,name)=>{
  uniforms.actor.value=actor?(name==='hunter'?.49:1.33):0
  if(!actor)return
  const parent=actor.parent,isolated=new T.Scene()
  isolated.overrideMaterial=depth;isolated.add(actor)
  try{renderer.setRenderTarget(target);renderer.render(isolated,fromBelow)}
  finally{renderer.setRenderTarget(null);parent.add(actor)}
 }
}
