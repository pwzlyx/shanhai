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
 if(bodyMask>.5){
   float ringPhase=step(0.,bindP.x);
   float waist=smoothstep(.85,1.73,abs(depth));
   vec2 rooted=vec2(depth*.308+.053*flank,alt*.327+.153*flank);
   rooted+=vec2(.041*sin(2.73*alt+2.19*depth),.031*sin(4.52*depth+.583*alt));
   rooted+=vec2(.0032*nap,.0035*clump)+ringPhase*vec2(.165,.611);
   vec2 ridge=vec2(depth*.341,bindP.x*.35)+vec2(.023*sin(flank*7.),.026*sin(depth*6.7));
   vec3 island=mix(texture2D(inkPelt,rooted).rgb,texture2D(inkPelt,ridge).rgb,smoothstep(.51,.918,zN.y));
   float big=smoothstep(.08,.79,island.r+.081*nap+.055*clump);
   float small=smoothstep(.12,.847,island.g+.04*clump);
   float leg=smoothstep(.32,.946,-alt);
   float ring=max(big,small*.879);
   strength=mix(strength,max(ring,.375*strength),(.911-.23*leg)*(1.-.617*pale)*smoothstep(.08,.302,flank+.58*max(0.,alt)));
   base*=1.-.29*island.b*(1.-leg);
   base*=1.-.128*waist*smoothstep(.36,.65,flank);
 }
 if(qHead>.5){
   vec2 headUV=vec2(flank*.37-depth*.34,alt*.456+.021*sin(8.4*depth))+.113*rake;
   vec2 cheekSpots=texture2D(inkPelt,headUV).rg;
   float cheekWeight=smoothstep(.37,.505,flank)*(1.-smoothstep(.578,.891,depth))*(1.-smoothstep(.147,.385,-alt));
   strength=max(strength,(.89*cheekSpots.r+.921*cheekSpots.g)*cheekWeight);
   float tear=exp(-pow(abs(flank-.176+.30*alt+.019*nap)*43.,2.))*qFront;
   strength=max(strength,tear*.842*smoothstep(-.132,.077,alt)*(1.-smoothstep(.16,.213,alt)));
   // Tapered rows of dark follicles radiate from the nose to the cheek.
   float pad=smoothstep(.143,.213,flank)*(1.-smoothstep(.394,.51,flank))*smoothstep(.66,.828,depth);
   float arc=(alt+.406-.315*(flank-.192)+.007*nap-.027*sin(8.1*flank))/.054;
   float bulb=flank*17.04+.43*floor(arc)+.073*nap;
   vec2 pit=fract(vec2(arc,bulb))-.5;
   float dotMask=1.-smoothstep(.119,.398,length(pit*vec2(1.21,.916)));
   float comb=smoothstep(.0,.667,arc)*(1.-smoothstep(3.85,4.3,arc));
   strength=max(strength,pad*comb*(.747*dotMask+.116));
   float chin=smoothstep(.18,.38,-alt)*smoothstep(.249,.731,depth);
   base=mix(base,vec3(.52,.421,.316),.514*chin*(1.-strength));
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
   zLobe+=directionalLights[i].color*(.024*zPrimary+.014*zSecondary)
       *(.51*front+through)*(.196+.852*hairBand.x+.782*zFine);
  }
 #endif
 vec3 zTint=sqrt(max(vec3(0.),diffuseColor.rgb));
 vec3 zAmbient=sqrt(max(vec3(0.),reflectedLight.indirectDiffuse));
 outgoingLight=totalDiffuse*(.865+.131*hairBand.x)+totalSpecular*(.11+.317*zFine)
  +zTint*(zLobe*.73+zAmbient*vec3(.934,.815,.719)*(.024+.377*zF*zF)*(.42+.75*hairBand.x));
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
     diffuseColor.rgb*=hairBand.y*mix(.539,1.263,smoothstep(.05,.98,hairBand.x));
     #include <clearcoat_normal_fragment_begin>`)
   .replace(/vec3 zEye=[\s\S]*?#include <opaque_fragment>/,scattering+'\n#include <opaque_fragment>')
  if(!s.fragmentShader.includes('normal*=faceDirection;')||!s.fragmentShader.includes('zLobe'))
   throw Error('Unexpected hair material layout')
 }
 return mat
}

function tune(m,pigment){
 const fn=m.onBeforeCompile,previous=m.customProgramCacheKey()
 m.customProgramCacheKey=()=> 'visual1-zheng-'+previous
 m.onBeforeCompile=function(s,r){
  fn.call(m,s,r)
  s.uniforms.inkPelt={value:pigment}
  s.fragmentShader='uniform sampler2D inkPelt;\n'+dye(s.fragmentShader)
 }
}

export function coat(root) {
 const seen=new Set(),pigment=rosettes()
 root.traverseVisible(m=>{
  const mat=m.material
  if(!m.isMesh||!mat||seen.has(mat))return
  seen.add(mat)
  if(['mane','tail','pelt'].includes(mat.name))tune(mat,pigment)
 })
 groom(root,filaments)
}

// Pigment islands with a warm centre, two to five broken lobes, and flecks
// between them. The tiling period is larger than the length of the rib cage.
function rosettes(){
 const size=1024
 const ink=new Uint8Array(size*size*4)
 let state=15971
 const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 const {floor,sin,cos,atan2,sqrt,max,PI}=Math
 function dab(cx,cy,rad,channel,open){
  const ratio=.612+.542*rng()
  const phase=rng()*PI*2,dx=cos(phase),dy=sin(phase)
  const weight=.841+rng()*.159
  const arcs=2+floor(4*rng())
  const crescent=.07+.522*rng()
  const gap=.38+.33*rng()
  const margin=2*rad
  for(let u=floor(cx-margin);u<cx+margin;u++)for(let v=floor(cy-margin);v<cy+margin;v++){
   const x=((u-cx)*dx+(v-cy)*dy)/rad
   const y=(-(u-cx)*dy+(v-cy)*dx)/(rad*ratio)
   const a=atan2(y,x)
   const d=sqrt(x*x+y*y)
   if(d>1.52)continue
   const wave=.113*sin(3*a+phase)+.073*sin(a*7+phase*3.4)+.039*cos(13*a)+.026*sin(21*a+phase)
   const w=d+wave+.093*x*y+.049*sin(4*x+phase)-.047*cos(9*y+phase)
   const lobe=sin(a*arcs+phase+.451*sin(4*a))+.173*cos(11*a)+.134*sin(21*a)
   const border=1.-T.MathUtils.smoothstep(w,.916,1.142)
   const core=T.MathUtils.smoothstep(w,crescent-.116,crescent+.084)
   const chip=T.MathUtils.smoothstep(lobe+gap,-.21,.27)
   const mask=open?core*chip:1
   const index=4*((u&1023)+size*(v&1023))+channel
   ink[index]=max(ink[index],Math.round(255*border*weight*mask))
   if(channel===0)ink[index+2]=max(ink[index+2],Math.round(255*border*(1.-mask)))
  }
 }
 for(let x=0;x<11;x++)for(let y=0;y<11;y++){
  const step=size/11,cx=(x+.16+.68*rng())*step,cy=(y+.13+.74*rng())*step
  dab(cx,cy,step*(.316+.218*rng()),0,rng()<.904)
 }
 for(let i=0;i<367;i++)dab(rng()*size,rng()*size,5+16*rng(),1,rng()<.128)
 const tex=new T.DataTexture(ink,size,size)
 tex.name='狰 · 金钱斑与碎斑'
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.generateMipmaps=true
 tex.magFilter=T.LinearFilter
 tex.minFilter=T.LinearMipmapLinearFilter
 tex.anisotropy=4
 tex.needsUpdate=true
 return tex
}
