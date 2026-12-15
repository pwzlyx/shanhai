// Three r180 / post-sculpt groom. The lab4 pass allocates coatPart and
// initializes the shared linear RGBA coat atlas on this instance only.
const touched=new WeakSet(),combed=new WeakSet()
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))
const byte=x=>Math.round(255*clamp(x,0,1))

// Periodic grooming field. Fibres are drawn in bundles of different lengths.
// R carries shaft contrast, G carries the transverse normal slope, B the dyed
// areas in the undercoat, A the shadow of overlapping locks. No frame noise.
function groom(texture){
 if(combed.has(texture))return
 const {width:n,height,data}=texture.image
 if(n!==1024||height!==n||data.length!==n*n*4)throw Error('Expected the linear Zheng atlas')
 const mask=n-1,count=n*n
 const fibre=new Float32Array(count),lock=new Float32Array(count),pigment=new Float32Array(count)
 let state=701809
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 // Small locks bend as a unit. Short flyaways leave their parent lock only
 // near the tip, avoiding the white noise of independent strand directions.
 for(let j=0;j<4450;j++){
  const x=rand()*n,y=Math.floor(rand()*n),len=Math.floor(24+rand()*63)
  const radius=3+6*rand(),lean=(rand()-.5)*len*.22,bow=(rand()-.5)*radius*1.34
  const warm=(rand()-.48)*.64
  for(let k=0;k<len;k++){
   const t=k/len,envelope=4*t*(1-t),z=lean*t+bow*envelope
   const center=x+z,w=radius*(1-.66*t*t)
   const row=((y+k)&mask)*n
   for(let i=Math.floor(center-w);i<=center+w;i++){
    const a=(i-center)/w,s=Math.max(0,1-a*a)
    lock[row+(i&mask)]+=envelope*s*s*(warm+.11*a)
   }
  }
  for(let l=0;l<9;l++){
   const root=x+(rand()-.5)*radius*1.85,rise=(rand()-.5)*.7
   const h=len*(.51+.68*rand()),start=y+Math.floor(rand()*len*.21)
   const shade=(rand()-.52)*.72+warm*.17
   const split=(rand()-.5)*radius*.65
   for(let k=0;k<h;k++){
    const t=k/h,m=4*t*(1-t),u=k/len
    const center=root+u*lean+(4*u*(1-u))*bow+rise*m+split*t*t
    const i=Math.floor(center),row=((start+k)&mask)*n,f=center-i
    const c=shade*m
    fibre[row+(i&mask)]+=c*(1-f)
    fibre[row+((i+1)&mask)]+=c*f
   }
  }
 }
 // Feather the edges of the inherited markings. All taps wrap in both axes.
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x
  let sum=0
  for(let d=-4;d<=4;d++)sum+=(5-Math.abs(d))*data[4*(y*n+((x+d)&mask))+2]
  pigment[i]=sum/(25*255)
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  let dye=0
  for(let d=-5;d<=5;d++)dye+=(6-Math.abs(d))*pigment[((y+d)&mask)*n+x]
  const i=y*n+x,p=4*i,a=y*n+((x-1)&mask),b=y*n+((x+1)&mask)
  data[p]=byte(.50+.88*fibre[i]+.13*lock[i]+.54*(data[p]/255-.48))
  data[p+1]=byte(.50+.72*(fibre[a]-fibre[b])+.52*(lock[a]-lock[b])+.48*(data[p+1]/255-.5))
  data[p+2]=byte(dye/36)
  data[p+3]=byte(.495+.78*lock[i]+.25*(data[p+3]/255-.49))
 }
 texture.needsUpdate=true
 combed.add(texture)
}
const vary='varying vec4 zP; varying vec3 zN; varying vec3 zLock;\n'
const decl='attribute float coatRegion,hairLayer,hairWidth,coatPart;\n'
const setBind='zP=vec4(position,coatRegion); zN=normal; zLock=vec3(hairLayer,hairWidth,coatPart);'
const furCode=`
 vec3 bindP=zP.xyz;
 float region=zP.w,part=zLock.z;
 float flank=abs(bindP.x),alt=bindP.y,depth=bindP.z;
 float card=step(0.,zLock.x),tip=max(0.,zLock.x);
 float pale=0.,crimson=0.,density=1.,dust=0.,shadowRoot=1.;
 float bodyMask=0.,limbMask=0.,faceMask=0.,ear=0.;
 vec2 combUV=vMapUv,pigUV=vMapUv,sleeveUV=vMapUv;
 float armBlend=0.,blade=0.;
 vec3 plane=bindP;
 vec3 lobes=zN*zN;
 lobes*=lobes;
 lobes/=max(1.e-6,dot(lobes,vec3(1.)));
 if(part>7.5){
  // One turn around the tail, constant along transported rings. The narrow
  // black collar and ivory brush use their original arc-length coordinates.
  float phase=fract(.61803399*(part-8.));
  float ring=vMapUv.x/.32+phase;
  combUV=vec2(ring,vMapUv.y*2.34);
  pigUV=vec2(ring,vMapUv.y*2.05+.036*sin(6.2831853*ring)+phase*.67);
  density=1.-smoothstep(.777,.861,vMapUv.y);
  shadowRoot=.91+.084*smoothstep(.02,.42,vMapUv.y);
  crimson=.69;
 }else if(region>1.5&&region<2.5){
  bodyMask=1.;
  // Along the back the coat grows away from the nape, falling toward
  // the belly. Rotate the comb around the elbow into a vertical nap.
  float sleeve=smoothstep(-.26,.63,-alt)*smoothstep(.31,.55,flank)*smoothstep(.09,.51,depth);
  float backLeg=smoothstep(.65,1.076,-depth)*smoothstep(-.09,.66,-alt)*smoothstep(.25,.56,flank);
  float top=smoothstep(.12,.82,alt);
  combUV=vec2(.56*alt-.284*depth-.261*top*flank,.47*depth+.214*alt);
  combUV+=vec2(.068*bindP.x,.033*bindP.x);
  combUV.x+=.021*sin(4.9*alt+depth*2.2)+.024*sin(3.6*depth-1.76*alt);
  // Cross-fade two calibrated combs instead of interpolating positions in
  // texture space. This prevents radial streaks on the bent foreleg.
  vec2 fore=vec2(.461*flank-.463*depth+.129*alt,.63*alt+.094*depth+.31);
  // Pivot the neck comb down and out over the scapula, independently
  // from the almost horizontal crest. No second texture is introduced.
  blade=smoothstep(.64,1.064,depth)*(1.-smoothstep(1.86,2.146,depth));
  blade*=smoothstep(.08,.353,flank)*(1.-smoothstep(.908,1.146,flank));
  blade*=smoothstep(.036,.423,alt)*(1.-smoothstep(.89,1.184,alt));
  vec2 neck=vec2(.527*flank-.39*depth+.324*alt,.68*alt+.183*depth);
  fore=mix(fore,neck,smoothstep(.0,.271,alt));
  vec2 thigh=vec2(.38*flank-.43*depth+.105*alt-.49,.58*alt-.089*depth-.59);
  sleeveUV=mix(fore,thigh,step(.0,-depth));
  armBlend=max(max(sleeve,backLeg),blade*.82);
  // Increase density on distal surfaces without stretching the shoulder.
  plane=vec3(.574,.588,.554)*bindP;
  plane.y-=.11*max(0.,-alt-.44);
  float belly=smoothstep(.18,.62,-alt)*(1.-smoothstep(.47,.86,flank));
  float chest=smoothstep(.92,1.61,depth)*(1.-smoothstep(.23,.67,flank))*smoothstep(-.12,.55,-alt);
  pale=max(belly*(1.-.72*backLeg),chest);
  pale=max(pale,backLeg*(.13+.55*smoothstep(.71,1.53,-alt)));
  pale=max(pale,sleeve*(.63*smoothstep(.79,1.61,-alt)+.36*(1.-smoothstep(.42,.71,flank))));
  crimson=.28+.71*smoothstep(-.36,.55,alt);
  shadowRoot=1.-.17*sleeve*(1.-smoothstep(.4,.73,flank));
 }else if(region>.5){
  faceMask=1.;
  float bridgeRadius=sqrt(flank*flank+.0081);
  float arc=atan(alt+.11,bridgeRadius+.057);
  float radial=length(vec2(bridgeRadius+.057,alt+.11));
  combUV=vec2(arc*(.29+.24*bridgeRadius)+.063*depth,radial*.83-.37*depth+.041*alt);
  combUV.x+=.016*sin(10.*alt+3.*depth);
  pigUV=vec2(.82*flank-.59*depth,.981*alt+.048*bindP.x+.093*depth);
  float orbit=abs(alt-.143-.30*(flank-.318))+.50*abs(flank-.318);
  ear=max(step(3.5,region),smoothstep(.32,.49,alt)*smoothstep(.38,.55,flank)*(1.-smoothstep(-.37,-.14,depth)));
  float cheek=smoothstep(.241,.514,flank)*smoothstep(.110,.371,-alt);
  pale=max(cheek,.82*smoothstep(.48,.81,depth)*smoothstep(.086,.213,-alt));
  pale*=1.-.46*smoothstep(.742,.902,depth)*(1.-smoothstep(.048,.24,flank));
  float lid=exp(-pow(abs(alt-.062-.29*(flank-.31))*26.,2.)-pow(abs(flank-.32)*6.,2.));
  pale=max(pale,lid*.55*smoothstep(.37,.59,depth));
  density=smoothstep(.043,.129,orbit)*(1.-ear)*(1.-smoothstep(.57,.83,depth));
  density*=.42+.55*smoothstep(.12,.47,flank+.47*alt);
  crimson=.35+.55*smoothstep(.05,.42,alt);
  shadowRoot=1.-.31*exp(-pow(orbit*8.2,2.))*smoothstep(.24,.55,depth);
 }else if(part>1.5&&part<6.5){
  limbMask=1.;
  bool paw=part<3.5;
  float ux=part<2.5?alt:alt+.21;
  combUV=paw?vec2(.9*bindP.x+.22*depth,.83*depth-.39*alt):
                     vec2(.54*bindP.x-.58*depth+.036*alt,.63*alt-.083*depth);
  float fine=paw?1.07:part<4.5?.96:part<5.5?.76:.613;
  plane=bindP*fine+vec3(.147,.131*part,-.256);
  if(paw){
   pale=.84-.41*smoothstep(.29,.49,ux);
   dust=1.-smoothstep(.025,.19,ux);
   density=.38*(1.-smoothstep(.06,.29,depth));
  }else{
   pale=part<4.5?.12+.65*smoothstep(.06,1.02,-alt):part<5.5?.12+.26*smoothstep(.25,.87,-alt):.027;
   crimson=part<4.5?.06:part<5.5?.32:.59;
   density=part<4.5?.84:1.;
  }
 }else{
  combUV=vec2(vMapUv.x*1.21,vMapUv.y*1.51);
  density=0.;
 }
 // Three scales of curved guard hair with coherent, darker locks beneath.
 // Subpixel shafts fade through the existing trilinear mip chain.
 vec4 under=texture2D(map,combUV*vec2(.41,.37)+vec2(.18,.27));
 vec2 flow=combUV+vec2(.006*(under.a-.5),.009*(under.r-.5));
 vec4 shaft=texture2D(map,flow);
 vec4 detail=texture2D(map,flow*vec2(2.341,2.621)+vec2(.022*combUV.y+.17,.46));
 float clump=.82*(under.a-.495)+.54*(shaft.a-.495);
 float nap=.83*(shaft.r-.5)+.58*(detail.r-.5)+.52*(under.r-.5);
 float slope=.66*(shaft.g-.5)+.29*(detail.g-.5)+.49*(under.g-.5);
 if(bodyMask>.5){
  vec4 down=texture2D(map,sleeveUV);
  vec4 tips=texture2D(map,sleeveUV*vec2(2.09,1.973)+vec2(.13,.45));
  nap=mix(nap,.83*(down.r-.5)+.67*(tips.r-.5),armBlend)*(1.-.122*blade);
  slope=mix(slope,.73*(down.g-.5)+.48*(tips.g-.5),armBlend);
  clump=mix(clump,.88*(down.a-.495)+.47*(tips.a-.495),armBlend);
 }
 // Feather the radial muzzle into a short vertical nap along the bridge.
 if(faceMask>.5){
  float bridgeFlow=(1.-smoothstep(.027,.163,flank))*smoothstep(.47,.809,depth);
  vec4 nasal=texture2D(map,vec2(.893*bindP.x+.043*alt,1.27*alt-.39*depth));
  nap=mix(nap,.91*(nasal.r-.5)+.13*nap,bridgeFlow);
  slope=mix(slope,.71*(nasal.g-.5),bridgeFlow);
  clump=mix(clump,.83*(nasal.a-.495),bridgeFlow);
 }
 // Let tips break across the dye boundary in the direction of growth.
 vec2 rake=vec2(.014*clump+.009*nap,.018*clump+.041*nap);
 float pigment;
 if(bodyMask+limbMask>.5){
  vec3 warp=vec3(.063*plane.z,.071*plane.x,.048*plane.y);
  vec3 combed=plane+warp+vec3(.015*clump,.011*nap,.015*nap);
  float left=texture2D(map,combed.yz+rake).b;
  float up=texture2D(map,combed.xz+rake).b;
  float front=texture2D(map,combed.xy+rake).b;
  pigment=dot(lobes,vec3(left,up,front));
  float dots=texture2D(map,vec2(plane.y+.47*plane.x,plane.z+.77*plane.x)*1.74+rake).b;
  pigment=max(pigment,.53*smoothstep(.32,.93,dots)*(.52+.48*pale));
 }else pigment=texture2D(map,pigUV+rake).b;
 float ink=smoothstep(.029,.831,pigment+.081*nap+.039*clump)*density;
 if(card>.5){
  float across=zLock.y/max(.216,1.-.795*tip);
  vec4 tuft=texture2D(map,vec2(.014*across+vMapUv.x*.24,.067*tip+vMapUv.y*.27));
  float root=tuft.r-.5;
  float border=.833-abs(across)+.42*root+.15*clump-.15*tip*tip;
  float exposed=mix(.86,.953,step(6.5,part));
  float maxTip=exposed+.173*root+.183*(tuft.a-.5);
  if(faceMask>.5){
   // Reduce castellation on the lid seam and the horn root.
   float eyeGate=abs(alt-.148-.34*(flank-.32))+.37*abs(flank-.32);
   float socket=smoothstep(.43,.567,depth)*(1.-smoothstep(.09,.21,eyeGate));
   float horn=smoothstep(.47,.59,alt)*(1.-smoothstep(.19,.28,flank))*(1.-ear);
   if(socket>.22||horn>.51)discard;
   maxTip*=1.-.29*max(socket,horn);
  }
  if(border<0.||tip>maxTip)discard;
  nap+=.13*root;
 }
 if(region>2.5&&region<3.5){
  float edge=max(abs(vMapUv.x/.157-1.),vMapUv.y/.466);
  if(edge>.902+.092*nap+.111*clump)discard;
 }
 vec3 source=diffuseColor.rgb;
 float oldPale=smoothstep(.238,.532,source.g);
 float shade=smoothstep(.012,.326,source.r);
 // Pigment is specified in linear RGB. Large cream zones on the V10
 // vertex paint remain visible only at the chin, throat and undersides.
 float keepIvory=faceMask>.5?.15:part>6.5?.98:part<1.5&&bodyMask<.5?.81:.68;
 pale=max(pale,oldPale*keepIvory);
 pale=clamp(pale+(.211*clump+.087*nap)*pale*(1.-pale)*3.,0.,1.);
 float red=clamp(crimson+.26*clump+.17*nap,0.,1.);
 vec3 umber=mix(vec3(.398,.133,.047),vec3(.407,.050,.021),red);
 float sourceShade=clamp(.45+source.r*1.17,.22,1.16);
 vec3 base=mix(source*vec3(.88,.84,.79),umber*sourceShade,.66*shade);
 vec3 buff=mix(vec3(.337,.211,.109),vec3(.621,.461,.302),.35+.54*shade);
 if(part>6.5&&part<7.5)buff=vec3(.703,.553,.376);
 if(part>7.5){
  float collar=smoothstep(.811,.88,vMapUv.y);
  base=mix(base,source*.87,collar);
  pale*=1.-.73*collar;
 }
 base=mix(base,buff*(.32+.68*shade),pale*(1.-ear));
 base*=mix(vec3(1.),vec3(.38,.32,.28),dust);
 vec3 coal=mix(vec3(.022,.015,.012),vec3(.052,.033,.024),clamp(.45+clump+nap*.61,0.,1.));
 float strength=ink*(1.-.45*pale);
 if(faceMask>.5){
  // Follow the malar arch with a band of rusty guard hair. The warm side
  // plane meets a narrower pale muzzle and a pale lower eyelid.
  float sidePlane=smoothstep(.154,.46,flank);
  float browLine=alt-.145-.282*(flank-.317);
  float guardEye=exp(-pow(abs(browLine)*9.,2.)-pow(abs(flank-.32)*6.,2.))*smoothstep(.37,.565,depth);
  float forehead=smoothstep(.153,.343,alt+.046*clump+.026*nap)*(1.-ear);
  vec3 neckRed=mix(vec3(.357,.044,.018),vec3(.501,.063,.018),clamp(.51+clump+.27*nap,0.,1.));
  base=mix(base,neckRed*(.58+.49*shade),.77*forehead*(1.-guardEye));
  float lidLight=exp(-pow(abs(browLine+.081)*32.,2.)-pow(abs(flank-.32)*6.9,2.))*smoothstep(.395,.59,depth);
  float crestLight=exp(-pow(abs(browLine-.084+.026*nap)*32.,2.)-pow(abs(flank-.315)*6.1,2.))*smoothstep(.34,.523,depth);
  base=mix(base,vec3(.867,.693,.433),.68*lidLight+.60*crestLight);
  float bridge=smoothstep(.521,.748,depth)*(1.-smoothstep(.047,.191,flank+.014*nap-.16*alt));
  bridge*=smoothstep(-.186,-.092,alt)*(1.-smoothstep(.129,.226,alt));
  float pad=smoothstep(.455,.83,depth)*smoothstep(.069,.21,-alt);
  float beard=smoothstep(.133,.353,-alt+.054*clump+.032*nap);
  float copper=sidePlane*(1.-smoothstep(.126,.286,alt))*(1.-smoothstep(.209,.401,-alt));
  copper*=1.-smoothstep(.51,.79,depth);
  vec3 cheek=mix(vec3(.436,.069,.019),vec3(.582,.297,.121),smoothstep(-.058,.239,-alt-.024*clump));
  base=mix(base,cheek*(.76+.32*shade),copper*.88*(1.-guardEye));
  float sideLight=smoothstep(.312,.591,flank)*(1.-smoothstep(.74,.87,depth))*smoothstep(.105,.347,-alt+.039*nap+.044*clump);
  base=mix(base,vec3(.622,.411,.222)*(.71+.31*shade),.64*sideLight);
  base=mix(base,vec3(.643,.436,.251)*(.59+.41*shade),pad*.21);
  base=mix(base,vec3(.298,.102,.04)*(.51+.47*shade),.87*bridge);
  base*=mix(vec3(1.),vec3(1.034,.972,.911),beard*(1.-.82*pad));
  float chin=smoothstep(.305,.53,-alt);
  shadowRoot*=1.-.089*chin;
  // Sparse oval dots turn around the facial plane. Their spacing diminishes
  // toward the nose. They are filtered in the same mip chain as the pelt.
  vec2 malar=vec2(.73*flank-.78*depth,alt*1.05-.129*depth+.093*flank);
  float dark=texture2D(map,malar+rake*.82+vec2(.16,.142)).b;
  float band=copper*smoothstep(.034,.138,.156-alt+.29*(flank-.31));
  float bridgeMarks=texture2D(map,vec2(flank*1.53-depth*.44,alt*1.29)+rake*.45).b;
  float nearNose=smoothstep(.187,.364,flank)*smoothstep(.524,.697,depth);
  nearNose*=(1.-smoothstep(.716,.866,depth))*smoothstep(-.167,-.017,alt)*(1.-smoothstep(.017,.102,alt));
  strength=mix(strength*.98,band*smoothstep(.124,.771,dark),band);
  strength*=1.-.42*beard;
  strength=max(strength,nearNose*.81*smoothstep(.19,.79,bridgeMarks));
  // A fine dark canthal sweep and short guard hairs break up the eye
  // socket. The streak fades in bind space before the whisker pad.
  float lineY=browLine-.042-.083*(flank-.264)+.016*nap;
  float canthus=exp(-pow(abs(lineY)*48.,2.)-pow(abs(flank-.451)*9.5,2.))*smoothstep(.298,.463,depth);
  strength=max(strength,.82*canthus);
  float mantle=smoothstep(.33,.59,flank)*(1.-smoothstep(.11,.32,alt))*(1.-smoothstep(.15,.56,depth));
  base=mix(base,vec3(.732,.498,.281)*(.75+.25*shade),mantle*(.16+.48*beard));
  strength*=1.-mantle*beard*.32;
  // Three staggered whisker rows, preserving the sculpted whisker sockets.
  float whisker=0.;
  for(int i=0;i<3;i++){
   float k=float(i);
   float along=depth+.13*flank-.027*k+.006*nap;
   float offset=abs(fract(10.94*along)-.5)*.0914;
   float y=alt+.066+.049*k+.177*(depth-.601)-.032*(flank-.28)+.005*nap;
   whisker=max(whisker,1.-smoothstep(.006,.021,length(vec2(.86*offset,y))));
  }
  whisker*=smoothstep(.46,.63,depth)*(1.-smoothstep(.911,1.02,depth))*smoothstep(.078,.164,flank);
  strength=max(strength,.86*whisker);
  // Leave the carved ears and naturally dark lash lines fully intact.
  base=mix(base,source*.94,ear);
  strength*=1.-ear;
 }
 base=mix(base,coal,clamp(strength*1.09,0.,1.));
 if(bodyMask>.5||part>7.5){
  float mantleRed=bodyMask>.5?smoothstep(-.21,.48,alt):1.-smoothstep(.71,.845,vMapUv.y);
  base*=mix(vec3(1.),vec3(1.009,.884,.858),mantleRed*(1.-pale)*(1.-ink));
 }
 // A common terminal colour removes the ring between animated wrists
 // and feet. Body-space height is measured down from the torso origin.
 float cuff=bodyMask*smoothstep(1.235,1.48,-alt);
 if(part>1.5&&part<3.5){
  float pawHeight=alt+(part>2.5?.226:0.);
  cuff=smoothstep(.168,.354,pawHeight);
 }else if(part>3.5&&part<4.5){
  cuff=smoothstep(-.03,.83,-alt);
 }
 if(cuff>0.){
  vec3 sock=vec3(.488,.329,.182)*(.976+.137*clump);
  base=mix(base,sock,cuff);
  shadowRoot=mix(shadowRoot,1.,cuff);
 }
 float thickness=clamp(.98+1.49*nap+.81*clump,.37,1.72);
 float fringe=card*(-.107+.203*tip);
 float paleTip=smoothstep(.093,.36,nap+.19*clump)*(.42+.58*tip);
 // The light guard hair over a spot scatters a little warm light too.
 base+=vec3(.084,.055,.032)*paleTip*(.38+.62*strength);
 diffuseColor.rgb=base*thickness*shadowRoot*(1.+fringe);
`
const napNormal=`
 // Derivatives are evaluated on animated positions. The fibres stay attached
 // when the scapula slides, a planted paw squashes, or a tail changes angle.
 vec3 zDx=dFdx(-vViewPosition),zDy=dFdy(-vViewPosition);
 vec2 zUx=mix(dFdx(combUV),dFdx(sleeveUV),armBlend);
 vec2 zUy=mix(dFdy(combUV),dFdy(sleeveUV),armBlend);
 if(card>.5&&!gl_FrontFacing)normal=-normal;
 vec3 zAcross=zDx*zUy.y-zDy*zUx.y;
 zAcross-=normal*dot(zAcross,normal);
 zAcross*=sign(zUx.x*zUy.y-zUx.y*zUy.x)*inversesqrt(max(1.e-20,dot(zAcross,zAcross)));
 vec3 zAlong=cross(normal,zAcross);
 normal=normalize(normal+zAcross*(slope*.465+.111*clump)+zAlong*(.093*clump+.044*nap));
`
const reflectance=`
 vec3 zEye=normalize(vViewPosition);
 float zGrazing=1.-clamp(abs(dot(zEye,normal)),0.,1.);
 float zSky=clamp(.51+.59*inverseTransformDirection(normal,viewMatrix).y,0.,1.);
 float zSweep=0.;
 #if NUM_DIR_LIGHTS > 0
  vec3 zHalf=zEye+directionalLights[0].direction;
  zHalf*=inversesqrt(max(1.e-8,dot(zHalf,zHalf)));
  float zAxis=dot(zHalf,zAlong)+.13*slope+.073*clump;
  zSweep=pow(max(0.,1.-zAxis*zAxis),18.)*max(0.,dot(normal,zHalf));
 #endif
 // Both grazing scatter and the directional glint are attenuated by the
 // existing lights. No white emissive rim or independent environment map.
 vec3 zScatter=sqrt(max(vec3(0.),reflectedLight.indirectDiffuse*diffuseColor.rgb));
 vec3 zGlint=sqrt(max(vec3(0.),reflectedLight.directDiffuse*diffuseColor.rgb));
 outgoingLight=totalDiffuse*(.835+.17*zSky)+totalSpecular*.205+totalEmissiveRadiance;
 outgoingLight+=zScatter*vec3(1.,.90,.78)*(.052+.47*zGrazing*zGrazing)*(.34+.66*zSky)*(.87+.39*tip+.39*nap);
 outgoingLight+=zGlint*zSweep*(.172+.133*tip+.117*nap);
`

export function refineCoat(actor){
 if(!actor?.root?.isObject3D)throw Error('refineCoat expects a Zheng actor')
 actor.root.traverse(mesh=>{
  const mat=mesh.material
  if(!mesh.isMesh||!['pelt','mane','tail'].includes(mat?.name))return
  if(!mesh.geometry.attributes.coatPart)throw Error('Run refineFur before refineCoat')
  if(touched.has(mat))return
  const kind=mat.name,tail=kind==='tail'
  groom(mat.map)
  mat.onBeforeCompile=shader=>{
   shader.vertexShader=vary+(tail?'attribute float coatPart;\n':decl)+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n'+(tail?'zP=vec4(0.);zN=normal;zLock=vec3(-1.,0.,coatPart);':setBind))
   shader.fragmentShader=vary+shader.fragmentShader.replace('#include <map_fragment>','')
    .replace('#include <color_fragment>','#include <color_fragment>\n'+furCode)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(.824-.146*nap-.118*clump-.061*tip,.596,.953);')
    .replace('#include <normal_fragment_maps>',napNormal)
    .replace('#include <opaque_fragment>',reflectance+'\n#include <opaque_fragment>')
  }

  mat.customProgramCacheKey=()=> 'zheng-lab5-coat-v8-'+kind
  mat.needsUpdate=true
  touched.add(mat)
 })
 return actor
}
