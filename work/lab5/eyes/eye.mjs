// One corneal mesh per pair, with a recessed iris plane measured in head
// space. Keep the V10 rig's material object: its animated tint is still live.
import * as T from 'three'
const done=new WeakSet()

// Polar fibre coordinates avoid a pinched UV seam. Keep striations, crypts
// and granulation linear in the texture; filter them down at gameplay scale.
function stroma(){
 const w=512,h=128,data=new Uint8Array(w*h*4)
 let seed=370357
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const values=Float32Array.from({length:65536},rand)
 const sat=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t
 function noise(x,y,n){
  x*=n
  const a=Math.floor(x),b=Math.floor(y),i=a&(n-1),j=(a+1)&(n-1)
  const k=(b*512)&65535,l=(k+512)&65535
  const u=x-a,v=y-b,p=u*u*(3-2*u),q=v*v*(3-2*v)
  return mix(mix(values[k+i],values[k+j],p),mix(values[l+i],values[l+j],p),q)
 }
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const index=(j*w+i)*4,r=(j+.5)/h,t=(i+.5)/w
  const x=t+.009*(noise(t,r*4,32)-.5)+.0025*(noise(t,r*11,128)-.5)
  const broad=noise(x,r*3,32),strand=noise(x,r*3.5,128),fine=noise(x,r*6,512)
  const crypt=noise(x,r*19,64),grain=noise(t,r*66,256)
  const line=.39+.052*(broad-.5)+.097*(noise(t,4,32)-.5)+.045*(strand-.5)
  const collar=Math.exp(-((r-line)**2)/.00055)
  const fibres=.23*broad+.31*strand+.32*fine+.14*grain
  data[index]=Math.round(255*sat(fibres))
  data[index+1]=Math.round(255*sat(.57*crypt+.24*grain+.19*collar))
  data[index+2]=Math.round(255*sat(.62*collar+.22*broad+.16*noise(t,r*2,16)))
  data[index+3]=Math.round(255*grain)
 }
 const map=new T.DataTexture(data,w,h,T.RGBAFormat)
 map.name='狰 · 虹膜放射纤维';map.wrapS=T.RepeatWrapping
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
 map.anisotropy=4;map.generateMipmaps=true;map.needsUpdate=true
 return map
}

const varying='varying vec3 zhEyeP; varying vec3 zhViewX; varying vec3 zhViewY; varying vec3 zhViewZ;\n'
const vertex=`
 zhEyeP=position;
 // Outward horizontal, up, and gaze for each half of the bilateral mesh.
 float sideEye=sign(position.x);
 zhViewX=normalize(mat3(modelViewMatrix)*vec3(.81915*sideEye,0.,-.57358));
 zhViewY=normalize(mat3(modelViewMatrix)*vec3(0.,1.,0.));
 zhViewZ=normalize(mat3(modelViewMatrix)*vec3(.57358*sideEye,0.,.81915));
`
const layer=`
 // Approximate the anterior aqueous layer by intersecting the refracted
 // view direction with a plane. Position and depth below are in metres.
 vec3 oculus=vec3(abs(zhEyeP.x)-.3209,zhEyeP.y-.148,zhEyeP.z-.682);
 vec3 surfaceEye=vec3(dot(oculus,vec3(.81915,0.,-.57358)),oculus.y,
     dot(oculus,vec3(.57358,0.,.81915)));
 vec3 viewEye=normalize(vViewPosition);
 vec3 axisEye=normalize(zhViewZ);
 vec3 curved=normalize(axisEye+zhViewX*(surfaceEye.x*8.6-.130)+zhViewY*(surfaceEye.y*10.42-.041));
 vec3 cornea=normalize(mix(curved,normal,.25));
 vec3 incident=refract(-viewEye,cornea,.727);
 float depthEye=clamp(.020+surfaceEye.z,.001,.024);
 float pathEye=depthEye/max(.43,-dot(incident,axisEye));
 vec2 through=surfaceEye.xy+pathEye*vec2(dot(incident,zhViewX),dot(incident,zhViewY));
 vec2 disk=(through-vec2(-.002,.008))/vec2(.078,.068);
 float radial=length(disk);
 float polar=atan(disk.y,disk.x+.00001)*.159154943;
 vec2 metricEye=disk*vec2(1.,.768);
 float edgeP=length(metricEye);
 vec4 weave=texture2D(map,vec2(polar,radial));
 float pupilAA=clamp(fwidth(edgeP),.009,.065);
 float reveal=smoothstep(.243-pupilAA,.259+pupilAA,edgeP+.036*(weave.g-.5));
 vec2 rimUV=(vMapUv-vec2(.16,.14))/vec2(.16,.14);
 float arch=sqrt(max(.001,1.-rimUV.x*rimUV.x))*(.962-.183*abs(rimUV.x));
 float fromTop=arch-rimUV.y;
 float fromBottom=arch+rimUV.y;
 float shade=mix(.14,1.,smoothstep(.05,1.17,fromTop));
 float gap=min(fromTop,fromBottom);
 float cavity=smoothstep(.01,.34,gap);
 float border=smoothstep(.78,1.025,radial+.05*(weave.r-.5));
 float fold=clamp(1.+2.18*(weave.r-.5)+.66*(weave.g-.42)+.25*(weave.b-.23),.32,1.62);
 float outer=smoothstep(.31,.88,radial);
 vec3 pigment=mix(vec3(.278,.093,.021),vec3(.702,.339,.070),outer);
 pigment=mix(pigment,vec3(.406,.134,.018),max(.0,.71*weave.b-.17));
 pigment*=fold*(.73+.47*smoothstep(.35,.83,radial));
 // Dark umber around the limbus, warm sclera at the corners, no luminous pupil.
 vec3 sclera=mix(vec3(.021,.009,.005),vec3(.078,.043,.029),smoothstep(.98,1.29,radial));
 vec3 inner=mix(vec3(.0032,.0018,.0013),mix(pigment,sclera,border),reveal);
 diffuseColor.rgb=diffuse*inner*shade*(.19+.81*cavity);
 // Iris depth gives a stronger light response on the lower crescent.
 diffuseColor.rgb*=1.+.34*max(0.,-disk.y);
 normal=normalize(axisEye-zhViewX*disk.x*.20-zhViewY*disk.y*.22);
`
const glazing=`
 vec3 returned=reflect(-viewEye,cornea);
 vec3 worldEye=inverseTransformDirection(returned,viewMatrix);
 float wetEdge=1.-smoothstep(.021,.092,abs(fromBottom-.108));
 float browCut=smoothstep(.002,.28,fromTop);
 float fresEye=.024+.24*pow(1.-clamp(dot(viewEye,cornea),0.,1.),4.);
 float openingEye=smoothstep(.04,.57,worldEye.y);
 float crestEye=smoothstep(.46,.85,worldEye.y);
 vec3 glint=vec3(0.);
 #if NUM_DIR_LIGHTS > 0
  for(int f=0;f<NUM_DIR_LIGHTS;f++){
   vec3 sunEye=directionalLights[f].direction;
   float ca=clamp(dot(returned,sunEye),0.,1.);
   glint+=directionalLights[f].color*(.95*pow(ca,310.)+.089*pow(ca,54.));
  }
 #endif
 vec3 windowEye=(vec3(.45,.64,.82)*openingEye+vec3(.86,.93,.98)*crestEye)*fresEye;
 // Fixed bright breaks in the two valley walls. Their reflection tracks
 // the actual corneal normal; intensity comes from the hemisphere light.
 #if NUM_HEMI_LIGHTS > 0
  float openingWest=clamp(dot(worldEye,normalize(vec3(-.57,.309,.79))),0.,1.);
  float openingEast=clamp(dot(worldEye,normalize(vec3(.53,.256,.812))),0.,1.);
  float beams=pow(openingWest,206.)+.78*pow(openingEast,271.);
  windowEye+=hemisphereLights[0].skyColor*beams*.59;
 #endif
 float meniscus=wetEdge*(.3+.7*max(0.,dot(viewEye,cornea)))*smoothstep(.27,.74,arch);
 vec3 tearFilm=meniscus*vec3(.034,.027,.019);
 outgoingLight=totalDiffuse+diffuse*((windowEye+glint)*browCut*(.19+.81*cavity)+tearFilm);
 normal=cornea;
`
export function refineEyes(actor){
 const mesh=actor.root.getObjectByName('狰 · 角膜')
 if(!mesh?.isMesh||mesh.material.name!=='iris'||mesh.geometry.attributes.position.count!==990)throw Error('Expected V10 paired corneal rings')
 const mat=mesh.material
 if(done.has(mat))return actor
 mat.map=stroma()
 mat.roughness=.21
 mat.customProgramCacheKey=()=> 'zheng-cornea-5'
 mat.onBeforeCompile=shader=>{
  shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+vertex)
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>','')
    .replace('#include <color_fragment>','')
    .replace('#include <normal_fragment_maps>',layer)
    .replace('#include <opaque_fragment>',glazing+'\n#include <opaque_fragment>')
 }
 mat.needsUpdate=true;done.add(mat)
 return actor
}
