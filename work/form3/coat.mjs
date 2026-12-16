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
 float qLighter=clamp(.33*qWhite*qFront+.274*qMuzzle+.12*pale,0.,.85);
 base=mix(base,qPale*(.46+.54*shade),qLighter*qHead);
 float qLid=max(qTear*.87,max(qUpper,qRim));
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
 float qCheek=smoothstep(.29,.54,flank)*(1.-smoothstep(.44,.82,depth));
 float qRuff=smoothstep(.076,.32,-alt+.044*clump);
 float qCrest=smoothstep(.24,.41,alt);
 vec3 qSable=mix(vec3(.414,.173,.082),vec3(.354,.121,.058),qCrest);
 qSable=mix(qSable,vec3(.666,.48,.295),qRuff);
 base=mix(base,qSable,qHead*(.436*qCheek+.47*qCrest)*(1.-qWhite*qFront));
 if(qHead>.5){
  vec2 flecks=vec2(.764*flank+.271*depth,.698*alt-.396*depth)+rake*.091;
  vec4 brow=texture2D(inkPelt,flecks);
  float crown=smoothstep(.19,.398,alt)*(1.-.85*qWhite*qFront);
  strength=max(strength,crown*max(brow.r,brow.g));
  base=mix(base,vec3(.531,.181,.041),.398*crown*(1.-brow.b));
 }
 if(part>.5&&part<1.5)base=mix(base,vec3(.759,.545,.336),.35);
 if(qHead>.5){
  // Keep small hairs around the orbit instead of an unbroken black ring.
  float lashes=clamp(.75+.32*clump+.32*nap,0.,1.);
  strength*=mix(1.,lashes,qFront*(1.-smoothstep(.67,1.2,qOrbital)));
  float chinShadow=smoothstep(.23,.52,-alt)*(1.-smoothstep(.55,.88,depth));
  shadowRoot*=1.-.47*chinShadow;
 }
 strength=clamp(strength*1.08,0.,1.);
 coal*=vec3(.736,.726,.752);
 base=mix(base,coal,strength);
`

const pattern=`
 // A continuous undercoat keyed to the volume and its surface directions.
 // Coordinates are in the thorax frame, shared by shafts and underfur.
 if(bodyMask>.5){
  vec3 axis=normalize(zN);
  float fore=smoothstep(.28,.76,depth);
  float hip=smoothstep(.68,1.18,-depth);
  float leg=smoothstep(.103,.588,-alt)*max(max(fore,hip),smoothstep(.334,.592,flank));
  float distal=leg*smoothstep(.676,1.34,-alt);
  float ribs=(1.-hip)*(1.-fore);
  float border=.036*sin(depth*7.26+.66*flank)+.063*clump+.041*nap;
  float ventral=smoothstep(.017,.34,-alt+border-.19*axis.y)*ribs*(1.-smoothstep(.261,.542,flank));
  float bib=smoothstep(.71,1.40,depth)*(1.-smoothstep(.175,.477,flank));
  bib*=smoothstep(-.179,.248,-alt+border+.081*axis.z);
  float inner=leg*max(1.-smoothstep(.221,.444,flank),smoothstep(.25,.92,-axis.x*sign(bindP.x))*.723);
  float underside=smoothstep(.016,.59,-alt)*(1.-smoothstep(.216,.416,flank));
  float hock=leg*smoothstep(.785,1.56,-alt+border);
  pale=max(max(ventral,bib),max(inner,underside));
  pale=max(pale,hock*(.206+.286*hip));
  float sock=-alt+border+.045*sin(flank*24.+depth*10.62)-.056*axis.y;
  pale=max(pale,.798*smoothstep(1.322,1.677,sock));
  float saddle=alt-.05-.165*ribs+.243*fore+.214*hip+border-.126*flank+.167*axis.y;
  float auburn=max(smoothstep(-.151,.56,saddle),.72*leg*(1.-distal)*(1.-inner));
  float streak=.5+.5*sin(depth*4.31+alt*2.6+.62*sin(flank*8.1));
  vec3 tawny=mix(vec3(.354,.151,.073),vec3(.514,.258,.114),streak);
  vec3 rust=mix(vec3(.246,.075,.039),vec3(.392,.136,.061),.16+.753*streak);
  vec3 wool=mix(vec3(.503,.314,.172),vec3(.736,.543,.342),.58+.21*axis.y+.12*streak);
  base=mix(mix(tawny,rust,auburn),wool,pale);
  // Normal-weighted charts keep rings round around the outside of a
  // knee. Crossfade complete marks, never their UVs, in the overlap.
  vec3 u=bindP*vec3(.474,.478,.419)+.024*sin(bindP.zxy*4.48+bindP.yzx*1.61)+.009*sin(bindP.yzx*8.26);
  u+=vec3( .006*nap+.004*clump,.004*clump-.006*nap,.006*clump+.004*nap);
  vec3 w=abs(axis);
  w=w*w*w;
  w*=w;
  w/=max(.001,dot(w,vec3(1.)));
  vec4 sideMark=texture2D(inkPelt,u.zy+.094*bindP.x);
  vec4 backMark=texture2D(inkPelt,u.xz+.064*alt);
  vec4 brisket=texture2D(inkPelt,u.xy-.064*depth);
  vec4 mark=w.x*sideMark+w.y*backMark+w.z*brisket;
  float halo=smoothstep(.072,.648,mark.b+.064*clump);
  float ring=smoothstep(.058,.564,mark.r+.053*nap+.051*clump);
  float spot=smoothstep(.091,.731,mark.g+.076*clump);
  float speckle=smoothstep(.082,.634,mark.a+.045*nap);
  float edge=mix(max(spot*.92,ring),max(spot,speckle),smoothstep(.125,.962,distal));
  strength=edge*(1.-.311*pale)*(1.-.681*bib)*(1.-smoothstep(1.384,1.656,sock));
  float mantle=.5+.5*sin(3.72*depth-5.09*alt+1.46*sin(4.1*bindP.x+.72*depth));
  strength*=(1.-.54*ventral)*(.77+.23*mantle)*(1.-.28*smoothstep(.62,.93,alt));
  base=mix(base,vec3(.279,.087,.038),.517*halo*(1.-pale)*(1.-distal));
  vec3 inkBrown=mix(vec3(.027,.016,.012),vec3(.072,.038,.023),.48+.34*streak+.17*clump);
  base=mix(base,inkBrown,strength*.957);
  base*=mix(vec3(1.),vec3(.425,.336,.286),smoothstep(1.588,1.836,-alt));
  // The underfur is occluded in the axilla, between the inward-facing
  // legs and under the neck. Preserve the pattern on the outside planes.
  float armpit=leg*fore*(1.-smoothstep(.16,.64,flank))*(1.-distal);
  float inward=smoothstep(.27,.98,-axis.x*sign(bindP.x));
  float lower=smoothstep(.94,1.85,-alt)*smoothstep(.31,.96,-axis.y);
  shadowRoot=(1.-.28*inner-.29*armpit)*(1.-.31*inward*leg)*(1.-.49*lower);
  float mottled=texture2D(inkPelt,u.xy*.635+.031*depth).a;
  base*=.94+.19*clump+.12*nap-.17*mottled;
 }else if(part>7.5){
  float t=vMapUv.y;
  float s=vMapUv.x/.32;
  float phase=(part-8.)*.271;
  float stripe=sin(6.283185*(s+.064*sin(13.42*t+phase)));
  vec2 uvTail=vec2(s+.029*sin(16.*t)+phase,1.176*t+.024*stripe+phase);
  vec3 mark=texture2D(inkPelt,uvTail+vec2(.006*clump,.004*nap)).rgb;
  float spot=smoothstep(.13,.76,max(mark.r,mark.g*.938));
  float belly=smoothstep(.069,.991,stripe);
  vec3 tailBase=mix(vec3(.304,.097,.047),vec3(.489,.237,.096),belly);
  float collar=smoothstep(.798,.879,t+.007*clump+.005*nap+.014*stripe);
  base=mix(tailBase,vec3(.041,.023,.012),max(collar,spot*.874));
  shadowRoot=.864+.128*smoothstep(.05,.312,t);
 }else if(part>6.5){
  float plume=smoothstep(.014,.214,depth+.018*nap);
  base=mix(vec3(.063,.032,.018),vec3(.774,.579,.352),plume);
 }else if(limbMask>.5){
  float h=alt+(part>2.5?.226:0.);
  float soil=part<3.5?1.-smoothstep(.016,.21,h):0.;
  vec3 warmPaw=mix(vec3(.728,.511,.29),vec3(.593,.38,.217),smoothstep(.14,.428,h));
  base=mix(base,warmPaw*(1.-.65*soil),.746);
 }
`

function dye(src){
 if(!src.includes('base=mix(base,coal,'))throw Error('Unexpected Zheng undercoat')
 return src.replace('base=mix(base,coal,clamp(strength*1.09,0.,1.));',
   variation)
  .replace('vec3(1.009,.884,.858)','vec3(1.,.97,.963)')
  .replace('float thickness=clamp(.98+1.49*nap+.81*clump,.37,1.72);',
    pattern+'\n float thickness=clamp(1.+.386*nap+.374*clump,.79,1.21);')
  .replace('slope*.465+.111*clump','slope*.263+.083*clump')
  .replace('.093*clump+.044*nap','.073*clump+.029*nap')
  .replace('vec3(.084,.055,.032)*paleTip','vec3(.027,.018,.011)*paleTip')
  .replace('(.172+.133*tip+.117*nap)','(.102+.071*tip+.044*nap)')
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
  axisView=normalMatrix*(spine.xyz+normal*spine.w*(1.72-1.44*along)
    +sideVec*2.*along*grouping.y*length(spine.xyz));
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
 mat.customProgramCacheKey=()=> 'form3-zheng-strands-'+attached
 mat.onBeforeCompile=(s,r)=>{
  const initial=s.vertexShader
  original.onBeforeCompile(s,r)
  s.vertexShader=head+vertex+initial.replace('#include <begin_vertex>','#include <begin_vertex>\n'+geometry)
  if(attached)s.vertexShader='attribute vec3 sourceNormal;\n'+s.vertexShader
   .replace('zN=normal;','zN=sourceNormal;')
   .replace('spine.w*deflect-.0012','spine.w*deflect')
  s.fragmentShader=head+s.fragmentShader
   .replace('#include <color_fragment>','diffuseColor.rgb*=hairPigment;')
   .replace('float card=step(0.,zLock.x),tip=max(0.,zLock.x);','float card=0.,tip=hairBand.x;')
   .replace(/vec3 zDx=[\s\S]*?#include <clearcoat_normal_fragment_begin>/,`
     normal*=faceDirection;
     diffuseColor.rgb*=hairBand.y*mix(.873,1.094,smoothstep(.05,.98,hairBand.x));
     #include <clearcoat_normal_fragment_begin>`)
   .replace(/vec3 zEye=[\s\S]*?#include <opaque_fragment>/,scattering+'\n#include <opaque_fragment>')
  if(!s.fragmentShader.includes('normal*=faceDirection;')||!s.fragmentShader.includes('zLobe'))
   throw Error('Unexpected hair material layout')
 }
 return mat
}

function tune(m,pigment,attached){
 const fn=m.onBeforeCompile,previous=m.customProgramCacheKey()
 m.customProgramCacheKey=()=> 'form3-zheng-'+attached+'-'+previous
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
 const seen=new Set(),pigment=rosettes()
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

// Pigment islands with a warm centre, two to five broken lobes, and flecks
// between them. The fourth channel stores smaller, denser ankle flecks.
function rosettes(){
 const size=1024
 const ink=new Uint8Array(size*size*4)
 let state=15971
 const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 const {floor,sin,cos,atan2,sqrt,max,PI}=Math
 function dab(cx,cy,rad,channel,open){
  const ratio=.746+.383*rng()
  const phase=rng()*PI*2,dx=cos(phase),dy=sin(phase)
  const weight=.841+rng()*.159
  const arcs=2+floor(4*rng())
  const crescent=.475+.153*rng()
  const gap=.401+.451*rng()
  const margin=2*rad
  for(let u=floor(cx-margin);u<cx+margin;u++)for(let v=floor(cy-margin);v<cy+margin;v++){
   const x=((u-cx)*dx+(v-cy)*dy)/rad
   const y=(-(u-cx)*dy+(v-cy)*dx)/(rad*ratio)
   const a=atan2(y,x)
   const d=sqrt(x*x+y*y)
   if(d>1.52)continue
   const wave=.082*sin(3*a+phase)+.059*sin(a*7+phase*3.4)+.031*cos(13*a)+.017*sin(21*a+phase)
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
 // Variable-radius packing on the tile torus breaks rows and preserves
 // breathing room between neighbouring rosettes across texture seams.
 const islands=[]
 for(let i=0;i<920&&islands.length<126;i++){
  const x=rng()*size,y=rng()*size,r=23+23*rng()
  const occupied=islands.some(([a,b,s])=>{
   const dx=Math.abs(x-a),dy=Math.abs(y-b)
   return Math.min(dx,size-dx)**2+Math.min(dy,size-dy)**2<(.97*(r+s))**2
  })
  if(occupied)continue
  islands.push([x,y,r])
  dab(x,y,r,0,rng()<.962)
 }
 for(let i=0;i<164;i++)dab(rng()*size,rng()*size,6+11*rng(),1,rng()<.128)
 for(let x=0;x<16;x++)for(let y=0;y<16;y++){
  const step=size/16,cx=(x+.17+.517*rng()+.45*(y%2))*step,cy=(y+.129+.673*rng())*step
  dab(cx,cy,step*(.166+.159*rng()),3,false)
 }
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
