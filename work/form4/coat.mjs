import * as T from 'three'
import {groom} from './fibres.mjs'
import {width,height,pixels,palette} from './pigment.mjs'

// Sampled swatches are observations in sRGB. Decode first, then rebalance
// their exposure into an albedo palette. Neither marks nor shafts contain
// the source painting's highlights, shading or silhouette.
const dyeColour=(swatch,gain)=>'vec3('+palette[swatch].map((v,i)=>
 (T.ColorManagement.colorSpaceToWorking(new T.Color(v/255,0,0),T.SRGBColorSpace).r*gain[i]).toFixed(5)
).join(',')+')'
const pattern=`
 vec3 darkFur=${dyeColour('ink',[.43,.49,.56])};
 vec3 oxide=${dyeColour('red',[1.38,1.69,1.64])};
 vec3 bronze=${dyeColour('copper',[1.39,1.40,1.39])};
 vec3 wool=${dyeColour('ruff',[1.58,1.66,1.64])};
 vec3 ivory=${dyeColour('ivory',[1.25,1.27,1.26])};
 vec3 axis=normalize(zN);
 vec3 base=diffuseColor.rgb;
 vec2 fineUV=combUV*vec2(1.37,1.91)+.031*vec2(clump,nap);
 float grain=texture2D(inkPelt,fineUV).a-.5;
 vec2 disturb=vec2(.010*clump+.016*grain,.021*nap+.014*grain);
 float strength=0.;
 if(bodyMask>.5){
  float fore=smoothstep(.27,.80,depth);
  float hip=smoothstep(.60,1.17,-depth);
  float leg=smoothstep(.07,.56,-alt)*max(max(fore,hip),smoothstep(.45,.7,flank));
  float distal=leg*smoothstep(.65,1.4,-alt);
  float ribs=(1.-hip)*(1.-fore);
  float line=.049*sin(depth*8.4+.64*flank)+.063*clump+.06*nap+.054*grain;
  float down=-alt+line-.104*axis.y;
  float ventral=smoothstep(.038,.372,down+.12-.157*depth)*ribs;
  float bib=smoothstep(.93,1.67,depth)*(1.-smoothstep(.41,.79,flank));
  bib*=smoothstep(-.31,.24,down+.086*axis.z);
  float inner=leg*max(1.-smoothstep(.272,.532,flank),smoothstep(.37,.85,-axis.x*sign(bindP.x)));
  float socks=smoothstep(1.27,1.68,down+.055*sin(flank*27.+depth*12.2));
  float underside=smoothstep(-.02,.28,down)*(1.-smoothstep(.28,.55,flank));
  pale=clamp(max(max(ventral,bib),max(inner,underside))+.39*distal+.71*socks,0.,1.);
  float saddle=smoothstep(-.21,.52,alt+.186*fore+.14*hip-.153*ribs+.139*axis.y+line);
  float auburn=max(saddle,.74*leg*(1.-distal));
  // The same extracted scalar field is sampled on three anatomical
  // planes. Blend coverage, not RGB, before thresholding the ink.
  vec3 q=bindP+.038*sin(bindP.zxy*5.1+bindP.yzx*1.9)+.015*sin(bindP.yzx*10.6);
  q.y+=.054*sin(4.6*depth+2.7*flank);
  q.z+=.13*flank+.11*alt;
  vec3 w=abs(axis);
  w=w*w*w;w*=w;w/=max(.001,dot(w,vec3(1.)));
  vec2 f=vec2(.781,1.203);
  vec4 side=texture2D(inkPelt,-q.zy*f+disturb);
  vec4 back=texture2D(inkPelt,-q.zx*f+disturb+vec2(.27,.19));
  vec4 chest=texture2D(inkPelt,-q.xy*f+disturb+vec2(.53,.28));
  vec4 dye=side*w.x+back*w.y+chest*w.z;
  float dots=texture2D(inkPelt,vec2(-q.z+q.x*.71,-q.y+.32*q.x)*vec2(1.55,2.18)+disturb).b;
  dots=mix(dots,texture2D(inkPelt,vec2(q.x-.25*q.z,-q.y)*vec2(1.46,2.4)+disturb).r,w.z);
  float burn=clamp(.226+.404*auburn+.58*(dye.g-.48)+.19*clump,0.,1.);
  base=mix(bronze,oxide,burn);
  base*=.86+.24*dye.g+.10*grain;
  base=mix(base,mix(wool,ivory,.12+.3*socks),pale);
  strength=mix(smoothstep(.31,.64,dye.r+.08*nap+.061*grain),
   smoothstep(.35,.71,dots),smoothstep(.19,.66,distal));
  strength*=1.-smoothstep(1.32,1.64,down);
  strength*=(1.-.71*ventral)*(1.-.68*bib)*(1.-.33*inner);
  float axilla=fore*leg*(1.-distal)*(1.-smoothstep(.11,.51,flank));
  shadowRoot=(1.-.15*inner-.29*axilla)*(1.-.41*smoothstep(.95,1.71,-alt)*smoothstep(.35,.91,-axis.y));
  shadowRoot*=1.-.41*smoothstep(1.61,1.84,-alt);
 }else if(part>7.5){
  float t=vMapUv.y,s=vMapUv.x/.32,phase=(part-8.)*.381;
  float wrap=6.2831853*s;
  float ripple=.056*sin(22.*t+phase+wrap);
  vec4 dye=texture2D(inkPelt,vec2(-2.93*t+phase+.032*sin(wrap),s+ripple+phase)+disturb);
  float guard=smoothstep(.864,.953,t+.017*nap+.016*clump+ripple*.31);
  float low=smoothstep(.087,.991,.5+.5*axis.y);
  base=mix(bronze,oxide,clamp(.27+.52*low+.29*dye.g,0.,1.));
  base=mix(base,wool,.31*(1.-low));
  strength=max(guard,.946*smoothstep(.29,.74,dye.r));
  shadowRoot=.7+.30*smoothstep(.04,.27,t);
 }else if(part>6.5){
  float feather=depth+.045*clump+.033*nap+.027*grain+.041*sin(27.*bindP.x+12.*alt);
  base=mix(wool,ivory,smoothstep(.014,.36,feather));
  strength=1.-smoothstep(-.056,.098,feather);
 }else if(part>.5&&part<1.5){
  base=mix(wool,ivory,.39+.21*clump);
  shadowRoot*=.68+.26*smoothstep(.1,.84,depth);
 }else if(faceMask>.5){
  // Malar pigment stays on the outward plane. The socket is defined by
  // the modelled lid with a narrow pale edge, not a painted dark disc.
  float h=alt-.142-.21*(flank-.313);
  float socket=length(vec2((flank-.314)*5.9,h*9.7));
  float faceFront=smoothstep(.32,.55,depth);
  float maskEye=(1.-smoothstep(.69,1.19,socket))*faceFront;
  float ridge=exp(-pow(abs(h-.077+.02*nap)*18.,2.)-pow(abs(flank-.298)*6.6,2.))*faceFront;
  float lowLid=exp(-pow(abs(h+.066+.01*nap)*31.,2.)-pow(abs(flank-.323)*7.35,2.))*faceFront;
  float muzzle=smoothstep(.44,.81,depth)*smoothstep(.061,.211,-alt+.028*nap);
  float jowl=smoothstep(.052,.284,-alt+.081*clump+.063*nap+.039*grain);
  float bridge=(1.-smoothstep(.041,.21,flank))*smoothstep(.36,.726,depth)*(1.-smoothstep(.16,.34,alt));
  float cheek=smoothstep(.132,.357,flank)*(1.-smoothstep(.67,.865,depth));
  float crest=smoothstep(.186,.46,alt);
  vec2 temple=vec2(1.54*depth-1.21*flank+.094*bindP.x,2.49*alt-.28*depth)+.64*disturb;
  vec4 fleck=texture2D(inkPelt,temple);
  vec4 brow=texture2D(inkPelt,vec2(2.84*flank-.57*depth+.14*bindP.x,2.*alt-.88*depth)+disturb);
  float warmth=clamp(.43+.39*cheek+.34*crest+.19*fleck.g-.75*bridge,0.,1.);
  vec3 guard=mix(bronze,oxide*vec3(.735,.91,.984),warmth);
  guard=mix(guard,wool,jowl);
  guard=mix(guard,ivory,max(.93*muzzle,max(.82*ridge,.95*lowLid)));
  guard*=1.-.29*maskEye;
  base=mix(guard,base*.88,ear);
  float marks=mix(fleck.b,brow.b,smoothstep(.13,.30,alt));
  float densityFace=smoothstep(.31,.72,marks+.089*nap);
  float pad=smoothstep(.404,.588,depth)*(1.-smoothstep(.852,.974,depth));
  vec2 vibrissae=vec2(2.12*depth-1.41*flank,3.62*alt+.91*flank-.61*depth)+.55*disturb;
  vec4 roots=texture2D(inkPelt,vibrissae);
  float whiskers=pad*smoothstep(.025,.123,-alt)*(1.-smoothstep(.334,.45,-alt));
  whiskers*=smoothstep(.077,.185,flank)*smoothstep(.54,.86,roots.r+.055*nap);
  float darkLid=exp(-pow(abs(h-.018-.12*(flank-.29)+.005*nap)*71.,2.));
  darkLid*=smoothstep(.301,.413,flank)*(1.-smoothstep(.449,.56,flank))*faceFront;
  strength=densityFace*max(.982*cheek,.93*crest)*(1.-.56*jowl)*(1.-.76*muzzle);
  strength=max(.924*whiskers,max(.83*darkLid,strength*(1.-maskEye)*(1.-bridge)))*(1.-ear);
  float tear=abs(flank-.181-.32*(alt-.081)-.017*nap);
  float canthus=smoothstep(-.126,.01,alt)*(1.-smoothstep(.082,.112,alt))*faceFront;
  strength=max(strength,.83*canthus*(1.-smoothstep(.006,.029,tear)));
  shadowRoot=1.-.26*maskEye-.29*smoothstep(.27,.59,-alt)*(1.-faceFront);
 }else{
  base=mix(base,wool,.63);
 }
 base=mix(base,darkFur*(.965+.17*clump),clamp(strength,0.,1.));
 float thickness=clamp(1.+.446*nap+.376*clump+.181*grain,.684,1.28);
 diffuseColor.rgb=base*thickness*shadowRoot;
`

function dye(src){
 const zone=/vec2 rake=vec2[\s\S]*?diffuseColor\.rgb=base\*thickness\*shadowRoot\*\(1\.\+fringe\);/
 if(!zone.test(src))throw Error('Unexpected Zheng undercoat')
 return src.replace(zone,pattern)
  .replace('slope*.465+.111*clump','slope*.36+.11*clump+.14*grain')
  .replace('.093*clump+.044*nap','.085*clump+.061*nap')
  .replace('(.172+.133*tip+.117*nap)','(.136+.089*tip+.05*nap)')
}

function patternTexture(){
 const tex=new T.DataTexture(pixels(),width,height)
 tex.name='狰 · 胁斑、赤褐、颧斑与毛束纹理'
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.generateMipmaps=true
 tex.magFilter=T.LinearFilter
 tex.minFilter=T.LinearMipmapLinearFilter
 tex.anisotropy=4
 tex.needsUpdate=true
 return tex
}
const head=`
 varying vec3 hairPigment;
 varying vec3 axisView;
 varying vec3 hairBand;
 varying vec2 gather;
`
const vertex=`
 attribute vec4 root, spine, sourcePoint, sourcePigment, grouping, lock;
 varying vec4 zP;
 varying vec3 zN, zLock;
`
const geometry=`
  float along=position.y;
  float lean=grouping.z+along*(.21+.73*lock.x);
  vec3 sideVec=normalize(cross(normal,spine.xyz));
  vec3 wide=sideVec*cos(lean)+normal*sin(lean);
  // Follicles remain on the triangle. Raised roots curl towards a
  // shared tuft centre. Differentiate this same curve for the BRDF.
  float arch=.83+.52*lock.z+.35*lock.y;
  float deflect=along*(1.+arch*(1.-along));
  float wave=lock.x*.066;
  float lateral=along*(grouping.y*along+wave*(1.-along));
  float len=length(spine.xyz);
  vec3 curl=vec3(0.,1.,-.31)*lock.w*len*(.29+.23*lock.y);
  transformed=root.xyz+spine.xyz*along
     +normal*spine.w*deflect
     +sideVec*lateral*len+curl*along*along
     +wide*root.w*position.x;
  zP=sourcePoint;
  zN=normal;
  zLock=vec3(-1.,0.,sourcePigment.w);
  hairPigment=sourcePigment.rgb;
  axisView=normalMatrix*(spine.xyz+normal*spine.w*(1.+arch*(1.-2.*along))
    +sideVec*(2.*along*grouping.y+wave*(1.-2.*along))*len+2.*along*curl);
  gather=vec2(grouping.y,lock.z);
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
   vec3 zH=zV+zL;
   zH*=inversesqrt(max(1.e-8,dot(zH,zH)));
   float u=dot(zH,zT)+.047*(hairBand.y-1.);
   float zCuticle=mix(.139,.093,zFine);
   float zPrimary=pow(max(0.,1.-(u+zCuticle)*(u+zCuticle)),mix(61.,25.,zFine));
   float zSecondary=pow(max(0.,1.-(u-.208)*(u-.208)),mix(21.,10.,zFine));
   float front=max(.0,dot(zL,normal));
   float through=max(.0,-dot(zL,zV))*zF;
   zLobe+=directionalLights[i].color*(.016*zPrimary+.009*zSecondary)
       *(.51*front+through)*(.28+.773*hairBand.x)*(.96+.259*zFine);
  }
 #endif
 vec3 zTint=sqrt(max(vec3(0.),diffuseColor.rgb));
 vec3 zAmbient=sqrt(max(vec3(0.),reflectedLight.indirectDiffuse));
 outgoingLight=totalDiffuse*(.876+.119*hairBand.x)+totalSpecular*(.086+.166*zFine)
  +zTint*(zLobe*.68+zAmbient*vec3(.934,.815,.719)*(.024+.247*zF*zF)*(.42+.75*hairBand.x));
`

function filaments(original,attached) {
 const mat=new T.MeshStandardMaterial({map:original.map,side:T.DoubleSide,roughness:.846})
 mat.name='狰 · 梳理针毛'
 mat.customProgramCacheKey=()=> 'form4-zheng-strands-'+attached
 mat.onBeforeCompile=(s,r)=>{
  const initial=s.vertexShader
  original.onBeforeCompile(s,r)
  s.vertexShader=head+vertex+initial.replace('#include <begin_vertex>','#include <begin_vertex>\n'+geometry)
  if(attached)s.vertexShader='attribute vec3 sourceNormal;\n'+s.vertexShader
   .replace('zN=normal;','zN=sourceNormal;')
  s.fragmentShader=head+s.fragmentShader
   .replace('#include <color_fragment>','diffuseColor.rgb*=hairPigment;')
   .replace('float card=step(0.,zLock.x),tip=max(0.,zLock.x);','float card=0.,tip=hairBand.x;')
   .replace(/vec3 zDx=[\s\S]*?#include <clearcoat_normal_fragment_begin>/,`
     normal*=faceDirection;
     vec3 shaftDir=normalize(axisView);
     vec3 bundle=cross(normal,shaftDir);
     normal=normalize(normal-.68*bundle*gather.x-.37*shaftDir*dot(shaftDir,normal));
     float separation=clamp(.61+gather.y*.33,0.,1.);
     diffuseColor.rgb*=hairBand.y*mix(.68,1.19,smoothstep(.02,.94,hairBand.x))*(.91+.09*separation);
     #include <clearcoat_normal_fragment_begin>`)
   .replace(/vec3 zEye=[\s\S]*?#include <opaque_fragment>/,scattering+'\n#include <opaque_fragment>')
  if(!s.fragmentShader.includes('normal*=faceDirection;')||!s.fragmentShader.includes('zLobe'))
   throw Error('Unexpected hair material layout')
 }
 return mat
}

function tune(m,pigment,attached){
 const fn=m.onBeforeCompile,previous=m.customProgramCacheKey()
 m.customProgramCacheKey=()=> 'form4-zheng-'+attached+'-'+previous
 m.onBeforeCompile=function(s,r){
  fn.call(m,s,r)
  if(attached){
   s.vertexShader='attribute vec3 coatBindPosition,coatBindNormal;\n'+s.vertexShader
    .replace('zP=vec4(position,coatRegion); zN=normal;','zP=vec4(coatBindPosition,coatRegion); zN=coatBindNormal;')
   if(!s.vertexShader.includes('zN=coatBindNormal;'))throw Error('Missing undercoat binding')
  }
  s.uniforms.inkPelt={value:pigment}
  s.fragmentShader='uniform sampler2D inkPelt;\n'+dye(s.fragmentShader)
 }
}

export function coat(root) {
 const seen=new Set(),pigment=patternTexture()
 const body=root.getObjectByName('狰 · 肩胛、胸廓与前肢')
 if(body){
  // Keep the body shader separate from any other part sharing its dye.
  const g=body.geometry,mat=body.material
  g.setAttribute('coatBindPosition',g.attributes.position.clone())
  g.setAttribute('coatBindNormal',g.attributes.normal.clone())
  body.material=mat.clone()
  body.material.onBeforeCompile=mat.onBeforeCompile
  body.material.customProgramCacheKey=mat.customProgramCacheKey
 }
 root.traverseVisible(m=>{
  const mat=m.material
  if(!m.isMesh||!mat||seen.has(mat))return
  seen.add(mat)
  if(['mane','tail','pelt'].includes(mat.name))tune(mat,pigment,m===body)
 })
 groom(root,mat=>filaments(mat,mat===body?.material))
}
