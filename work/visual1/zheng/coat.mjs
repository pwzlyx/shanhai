import * as T from 'three'
import {groom} from './fibres.mjs'

// A root and a shaft sample the same point on the body. The colour field
// follows the shoulder and the whisker pad, without projection from a view.
const variation=`
 float qHead=faceMask*(1.-ear);
 float qHeight=alt-.145-.294*(flank-.316);
 float qFront=smoothstep(.21,.52,depth);
 float qOrbital=length(vec2((flank-.314)*5.52,qHeight*8.61));
 float qMuzzle=smoothstep(.07,.218,-alt)*smoothstep(.44,.81,depth);
 // Dense dark lashes, a pale lower ring and the line sweeping down from
 // the inner canthus. A second, broken line runs up to the temple.
 float qWhite=exp(-pow(abs(qOrbital-1.)*3.2,2.));
 float qSweep=abs(qHeight-.010+.69*max(.0,.24-flank)-.011*nap);
 float qUpper=exp(-pow(qSweep/.032,2.))*smoothstep(.327,.431,flank)*(1.-smoothstep(.51,.67,flank))*smoothstep(.14,.39,depth);
 float qTear=exp(-pow(abs(flank-.209+.296*(alt-.08)+.011*nap)*45.,2.));
 qTear*=smoothstep(-.085,.102,alt+.033*nap)*(1.-smoothstep(.097,.156,alt))*qFront;
 float qRim=(1.-smoothstep(.616,.81,qOrbital+.078*nap))*qFront;
 vec3 qPale=vec3(.79,.653,.44);
 float qLighter=clamp(.49*qWhite*qFront+.40*qMuzzle+.12*pale,0.,.85);
 base=mix(base,qPale*(.46+.54*shade),qLighter*qHead);
 float qLid=max(qTear*1.4,max(qUpper,qRim));
 strength=max(strength*(1.-.82*qWhite*qFront*qHead),qLid*qHead);
 // Forehead flecks become longitudinal markings above the sockets.
 float qMarks=texture2D(map,vec2(.968*flank,.649*alt-.198*depth)+.37*rake).b;
 float qCrown=smoothstep(.245,.41,alt+.014*nap)*qFront*qHead;
 strength=mix(strength,smoothstep(.19,.77,qMarks),.9*qCrown);
 vec3 qBuff=vec3(.75,.61,.47);
 if(part>6.5&&part<7.5){
   base=mix(base,qBuff,smoothstep(-.03,.39,depth)*.78);
 }
 if(part>1.5&&part<3.5){
   float toeHeight=alt+(part>2.5?.226:0.);
   base*=mix(vec3(.38,.29,.28),vec3(.91,.881,.844),smoothstep(.012,.262,toeHeight));
 }
 strength=clamp(strength*1.17,0.,1.);
 coal*=vec3(.628,.615,.659);
 // Deep chestnut at the shoulders, tawny neck guard hair, warm ochre
 // under the eyes. Retain the pale bib and the lower half of each paw.
 float qGinger=clamp((base.r-base.g)*3.6-.12,0.,1.)*(1.-.66*pale);
 base=mix(base,vec3(base.r*.72,base.g*1.031+.035*base.r,base.b*1.069),qGinger);
 base*=.89+.07*clump;
 base=mix(base,coal,strength);
`

function dye(src){
 if(!src.includes('base=mix(base,coal,'))throw Error('Unexpected Zheng undercoat')
 return src.replace('base=mix(base,coal,clamp(strength*1.09,0.,1.));',
   variation)
  .replace('vec3(1.009,.884,.858)','vec3(1.,.97,.963)')
  .replace('.37,1.72','.43,1.63')
}

const head=`
 varying vec3 hairPigment;
 varying vec3 axisView;
 varying vec3 hairBand;
`
const vertex=`
 attribute vec4 root, spine, sourcePoint, sourcePigment, grouping;
 varying vec4 zP;
 varying vec3 zN, zLock;
`
const geometry=`
  float along=position.y;
  float lean=grouping.z+along*.26;
  vec3 sideVec=normalize(cross(normal,spine.xyz));
  vec3 wide=sideVec*cos(lean)+normal*sin(lean);
  float deflect=along*(1.72-.72*along);
  transformed=root.xyz+spine.xyz*along
     +normal*(spine.w*deflect-.0012)
     +sideVec*along*along*grouping.y*length(spine.xyz)
     +wide*root.w*position.x;
  zP=sourcePoint;
  zN=normal;
  zLock=vec3(-1.,0.,sourcePigment.w);
  hairPigment=sourcePigment.rgb;
  axisView=normalMatrix*(spine.xyz+normal*spine.w*(1.72-1.44*along));
  hairBand=vec3(along,grouping.x,grouping.w);
`
const scattering=`
 // Guard hairs have two lobes along the shaft. Retain undercoat normal
 // for the diffuse field so neighbouring narrow strips do not flash.
 vec3 zV=normalize(vViewPosition);
 vec3 zT=normalize(axisView);
 float zF=1.-clamp(abs(dot(normal,zV)),0.,1.);
 float zFine=hairBand.z;
 vec3 zLobe=vec3(0.);
 #if NUM_DIR_LIGHTS > 0
  for(int i=0;i<NUM_DIR_LIGHTS;i++){
   vec3 zL=directionalLights[i].direction;
   vec3 zH=normalize(zV+zL);
   float u=dot(zH,zT)+.047*(hairBand.y-1.);
   float zPrimary=pow(max(0.,1.-(u+.16)*(u+.16)),45.);
   float zSecondary=pow(max(0.,1.-(u-.24)*(u-.24)),17.);
   float front=max(.0,dot(zL,normal));
   float through=max(.0,-dot(zL,zV))*zF;
   zLobe+=directionalLights[i].color*(.016*zPrimary+.011*zSecondary)
       *(.51*front+through)*(.29+.84*hairBand.x+.33*zFine);
  }
 #endif
 vec3 zTint=sqrt(max(vec3(0.),diffuseColor.rgb));
 vec3 zAmbient=sqrt(max(vec3(0.),reflectedLight.indirectDiffuse));
 outgoingLight=totalDiffuse*(.865+.131*hairBand.x)+totalSpecular*.105
  +zTint*(zLobe*.73+zAmbient*vec3(.934,.815,.719)*(.031+.34*zF*zF)*(.42+.75*hairBand.x));
`

function filaments(original) {
 const mat=new T.MeshStandardMaterial({map:original.map,side:T.DoubleSide,roughness:.846})
 mat.name='狰 · 梳理针毛'
 mat.customProgramCacheKey=()=> 'visual1-zheng-strands'
 mat.onBeforeCompile=(s,r)=>{
  const initial=s.vertexShader
  original.onBeforeCompile(s,r)
  s.vertexShader=head+vertex+initial.replace('#include <begin_vertex>','#include <begin_vertex>\n'+geometry)
  s.fragmentShader=head+s.fragmentShader
   .replace('#include <color_fragment>','diffuseColor.rgb*=hairPigment;')
   .replace('float card=step(0.,zLock.x),tip=max(0.,zLock.x);','float card=0.,tip=hairBand.x;')
   .replace(/vec3 zDx=[\s\S]*?#include <clearcoat_normal_fragment_begin>/,`
     normal*=faceDirection;
     diffuseColor.rgb*=hairBand.y*mix(.637,1.185,smoothstep(.05,.98,hairBand.x));
     #include <clearcoat_normal_fragment_begin>`)
   .replace(/vec3 zEye=[\s\S]*?#include <opaque_fragment>/,scattering+'\n#include <opaque_fragment>')
  if(!s.fragmentShader.includes('normal*=faceDirection;')||!s.fragmentShader.includes('zLobe'))
   throw Error('Unexpected hair material layout')
 }
 return mat
}

function tune(m){
 const fn=m.onBeforeCompile,previous=m.customProgramCacheKey()
 m.customProgramCacheKey=()=> 'visual1-zheng-'+previous
 m.onBeforeCompile=function(s,r){
  fn.call(m,s,r)
  s.fragmentShader=dye(s.fragmentShader)
 }
}

export function coat(root) {
 const seen=new Set()
 root.traverseVisible(m=>{
  const mat=m.material
  if(!m.isMesh||!mat||seen.has(mat))return
  seen.add(mat)
  if(['mane','tail','pelt'].includes(mat.name))tune(mat)
 })
 groom(root,filaments)
}
