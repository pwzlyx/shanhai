// 山海行 · 狰 · 绑定空间毛皮。Three r180 / offline, runs once after sculptZheng.
import * as T from 'three'
const furKinds=new Set(['pelt','mane','tail'])
const done=new WeakSet(),packed=new WeakSet()
const sat=x=>Math.max(0,Math.min(1,x))
const fade=x=>{x=sat(x);return x*x*(3-2*x)}

// Keep V10's combed fibre, slope and undercoat channels. Replace its open
// leopard rings with asymmetric, mostly solid charcoal flecks. The texture
// belongs to this animal's material factory and has not yet been uploaded.
function pigment(tex){
 if(packed.has(tex))return
 const {data,width:n,height}=tex.image
 if(n!==height||!(data instanceof Uint8Array)||data.length!==4*n*n)throw Error('Expected the packed V10 coat field')
 let seed=0x8219b7
 const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let k=2;k<data.length;k+=4)data[k]=0
 const cells=13,s=n/cells
 for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
  const x=(i+.1+.8*rng())*s,y=(j+.09+.82*rng())*s
  const a=6.283*rng(),c=Math.cos(a),h=Math.sin(a)
  const w=s*(.21+.245*rng()),l=w*(.64+.53*rng())
  const rosette=rng()<.27?.36+.46*rng():.04+.165*rng(),dark=.76+.24*rng()
  const tear=.13+.22*rng(),pinch=2*rng()-1,split=rng()<.21
  const r=Math.ceil(1.55*Math.max(w,l))
  for(let v=-r;v<=r;v++)for(let u=-r;u<=r;u++){
   const k=4*((Math.floor(x+u+n)%n)+n*(Math.floor(y+v+n)%n))
   const shaft=data[k]/255-.48,tuft=data[k+3]/255-.49
   const dx=(c*u+h*v)/w,dy=(c*v-h*u)/l
   const xx=dx+.21*dy*dy*pinch+.136*tuft,yy=dy+.14*dx*pinch+.43*shaft+.34*tuft
   const q=xx*xx+yy*yy+.43*tuft+.18*shaft
   const body=fade((1.25-q)*1.65)
   const core=fade((.41-q-.17*xx+.12*yy+.16*tuft)*3.9)
   const chip=split?fade((yy-.08)*2.3)*fade((tear-Math.abs(xx-.27*yy)+.32*tuft)*5):0
   data[k+2]=Math.max(data[k+2],Math.round(255*dark*body*(1-rosette*core)*(1-.87*chip)))
  }
 }
 tex.needsUpdate=true
 packed.add(tex)
}

// Generic coatRegion=0 contains several distinct pieces in V10. Preserve
// coatRegion for other passes, add a compact part label to resolve the feet.
function classify(o){
 let p=o
 while(p){
  if(p.name==='颔')return 1
  if(/\.paw$/.test(p.name))return p.name.startsWith('fore')?2:3
  if(/\.wrist$/.test(p.name))return 4
  if(/\.lower$/.test(p.name))return 5
  if(/\.upper$/.test(p.name))return 6
  if(p.name==='独角')return 0
  if(p.name==='豹躯')return o.parent===p?0:7
  p=p.parent
 }
 return 0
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
 vec2 combUV=vMapUv,pigUV=vMapUv;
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
  float sleeve=smoothstep(.00,.55,-alt)*smoothstep(.31,.55,flank)*smoothstep(.06,.54,depth);
  float top=smoothstep(.12,.82,alt);
  vec2 mantle=vec2(.60*alt-.207*depth-.354*top*flank,.43*depth+.19*alt);
  vec2 fore=vec2(.61*flank-.46*depth+.045*alt,.54*alt+.12*depth);
  combUV=mix(mantle,fore,sleeve)+vec2(.035*bindP.x,.048*bindP.x);
  // Increase density on distal surfaces without stretching the shoulder.
  plane=vec3(.61,.62,.59)*bindP;
  plane.y-=.11*max(0.,-alt-.44);
  float belly=smoothstep(.225,.56,-alt)*(1.-smoothstep(.42,.83,flank));
  float chest=smoothstep(.92,1.61,depth)*(1.-smoothstep(.23,.67,flank))*smoothstep(-.12,.55,-alt);
  pale=max(belly,chest);
  pale=max(pale,sleeve*(.63*smoothstep(.60,1.52,-alt)+.36*(1.-smoothstep(.42,.71,flank))));
  crimson=.28+.71*smoothstep(-.36,.55,alt);
  shadowRoot=1.-.17*sleeve*(1.-smoothstep(.4,.73,flank));
 }else if(region>.5){
  faceMask=1.;
  float arc=atan(alt+.11,flank+.075);
  float radial=length(vec2(flank+.075,alt+.11));
  combUV=vec2(arc*(.29+.24*flank)+.063*depth,radial*.83-.37*depth+.041*alt);
  combUV.x+=.016*sin(10.*alt+3.*depth);
  pigUV=vec2(.82*flank-.57*depth,.91*alt+.075*bindP.x+.086*depth);
  float orbit=abs(alt-.143-.30*(flank-.318))+.50*abs(flank-.318);
  ear=smoothstep(.32,.49,alt)*smoothstep(.38,.55,flank)*(1.-smoothstep(-.37,-.14,depth));
  float cheek=smoothstep(.29,.55,flank)*smoothstep(.017,.288,-alt);
  pale=max(cheek,.86*smoothstep(.565,.877,depth)*smoothstep(.03,.153,-alt));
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
  float fine=paw?1.07:part<4.5?.92:part<5.5?.77:.671;
  plane=bindP*fine+vec3(.147,.131*part,-.256);
  if(paw){
   pale=.84-.41*smoothstep(.29,.49,ux);
   dust=1.-smoothstep(.025,.19,ux);
   density=.38*(1.-smoothstep(.06,.29,depth));
  }else{
   pale=part<4.5?.24+.57*smoothstep(.02,1.,-alt):part<5.5?.17+.25*smoothstep(.25,.87,-alt):.04;
   crimson=part<4.5?.06:part<5.5?.32:.59;
   density=part<4.5?.84:1.;
  }
 }else{
  combUV=vec2(vMapUv.x*1.21,vMapUv.y*1.51);
  density=0.;
 }
 vec4 bundle=texture2D(map,combUV*vec2(.57,.49));
 vec2 rootUV=combUV+vec2(.006*(bundle.a-.5),.019*(bundle.r-.49));
 vec4 shaft=texture2D(map,rootUV);
 vec4 fibres=texture2D(map,rootUV*vec2(2.21,1.46)+vec2(.019*combUV.y+.36,.173));
 float clump=bundle.a-.49;
 float nap=(shaft.r-.479)*.82+(fibres.r-.479)*.54+(bundle.r-.479)*.59;
 float slope=(shaft.g-.5)*.83+(fibres.g-.5)*.38+(bundle.g-.5)*.43;
 vec2 rake=vec2(.009*clump+.006*nap,.013*clump+.032*nap);
 float pigment=0.;
 if(bodyMask+limbMask>.5){
  float left=texture2D(map,plane.yz+rake+.043*plane.x).b;
  float up=texture2D(map,plane.xz+rake+.057*plane.y).b;
  float front=texture2D(map,plane.xy+rake-.069*plane.z).b;
  pigment=dot(lobes,vec3(left,up,front));
 }else pigment=texture2D(map,pigUV+rake).b;
 float ink=smoothstep(.074,.87,pigment+.121*nap+.087*clump)*density;
 // Sparse, smaller marks interrupt the primary spots at the edges of
 // the pale undercoat. Keep both the large and small marks on the skin.
 if(bodyMask+limbMask>.5){
  float freckle=texture2D(map,vec2(plane.y+.46*plane.x,plane.z+.79*plane.x)*1.78+rake).b;
  ink=max(ink,smoothstep(.49,.91,freckle)*(.46+.33*clump)*density);
 }
 float cover=1.;
 if(card>.5){
  // Splitting tapered locks keeps soft hair at the silhouette without
  // depth sorting, blending or a camera-dependent dither pattern.
  float across=zLock.y/max(.26,1.-.73*tip);
  vec4 splitHair=texture2D(map,vec2(.020*across+vMapUv.x*.19,.094*tip+vMapUv.y*.41));
  cover=.855-abs(across)+.82*(splitHair.r-.48)+.23*clump;
  if(cover<.025||tip>.93+.36*(splitHair.r-.48))discard;
  nap+=.31*(splitHair.r-.48);
 }
 if(region>2.5&&region<3.5){
  float edge=max(abs(vMapUv.x/.157-1.),vMapUv.y/.466);
  if(edge>.899+.159*nap+.177*clump)discard;
 }
 vec3 source=diffuseColor.rgb;
 float oldPale=smoothstep(.27,.57,source.g);
 pale=clamp(max(pale,oldPale*.78)+(.157*nap+.25*clump)*pale*(1.-pale)*3.,0.,1.);
 float rust=smoothstep(.035,.28,source.r-source.g)*(1.-oldPale);
 vec3 auburn=source*mix(vec3(1.025,.763,.55),vec3(1.036,.556,.405),crimson);
 vec3 base=mix(source,auburn,rust);
 // Preserve carved dark folds and contact grime in cream areas.
 float occlusion=smoothstep(.014,.223,source.r);
 vec3 buff=vec3(.724,.536,.338)*(.39+.61*occlusion)*(.88+.22*clump);
 base=mix(base,buff,pale*(1.-.73*oldPale)*(1.-ear));
 // The bridge stays rust coloured to the rhinarium. Keep the two
 // moustache pads pale, and preserve the dark groove below the nose.
 float bridge=faceMask*smoothstep(.583,.839,depth)*smoothstep(-.202,-.119,alt);
 bridge*=1.-smoothstep(.056,.206,flank+.018*nap-.14*alt);
 bridge*=1.-smoothstep(.075,.197,alt);
 base=mix(base,vec3(.334,.094,.035)*(.72+.27*occlusion),.93*bridge);
 base*=mix(vec3(1.),vec3(.39,.33,.32),dust);
 float strength=ink*(1.-.62*pale)*(1.-.31*faceMask);
 vec3 coal=vec3(.017,.010,.008)+base*vec3(.027,.041,.056);
 base=mix(base,coal,clamp(strength*1.14,0.,1.));
 // Pigment follows the zygomatic plane onto the upper cheek. Break up
 // the hard buff / copper boundary and stipple the whisker pads in rows.
 if(faceMask>.5){
  float u=depth+.28*flank;
  float v=alt-.16*depth-.025*flank;
  float outer=smoothstep(.12,.42,flank)*(1.-smoothstep(.015,.135,alt));
  float below=1.-smoothstep(-.295,-.095,v+.067*nap+.022*clump);
  float mantle=outer*below*(1.-smoothstep(.93,1.20,u))*(1.-smoothstep(.26,.50,-alt));
  float warm=mantle*(.28+.72*(1.-smoothstep(.10,.37,-alt)));
  base=mix(base,base*vec3(1.03,.62,.33),warm);
  vec2 q=vec2((u+.027*nap+.015*clump)*8.35,(v+.017*nap+.011*clump)*10.);
  float row=floor(q.y);
  q.x+=row*.41;
  vec2 cellID=floor(q);
  float seed=fract(sin(dot(cellID,vec2(17.29,47.13)))*415.432);
  vec2 cell=fract(q)-.5;
  cell.x+=.35*(seed-.5)+.24*cell.y;
  cell.y+=.29*(fract(seed*47.1)-.5);
  float stipple=1.-smoothstep(.18,.34,length(cell*vec2(1.,1.13))+.068*nap+.15*(seed-.5));
  float whisker=0.;
  for(int j=0;j<3;j++){
   float k=float(j);
   float along=depth-.025*k+.012*nap;
   float offset=abs(fract(10.75*along)-.5)*.093;
   float y=alt+.117+.052*k+.19*(depth-.64)-.06*(flank-.29)+.007*nap;
   whisker=max(whisker,1.-smoothstep(.007,.021,length(vec2(.82*offset,y))));
  }
  whisker*=smoothstep(.57,.75,depth)*(1.-smoothstep(.965,1.05,depth))*smoothstep(.092,.182,flank);
  float flecks=max(stipple*mantle*.94,whisker*.97);
  base=mix(base,coal,flecks);
 }
 float value=clamp(.96+1.32*nap+.51*clump,.27,1.83);
 value*=shadowRoot*(1.+card*(-.133+.361*tip));
 diffuseColor.rgb=base*value*mix(vec3(.89,.77,.68),vec3(1.075,1.12,1.145),clamp(.55+clump+.86*nap,0.,1.));
`
const napNormal=`
 // Derivatives are evaluated on animated positions. The fibres stay attached
 // when the scapula slides, a planted paw squashes, or a tail changes angle.
 vec3 zDx=dFdx(-vViewPosition),zDy=dFdy(-vViewPosition);
 vec2 zUx=dFdx(combUV),zUy=dFdy(combUV);
 if(card>.5&&!gl_FrontFacing)normal=-normal;
 vec3 zAcross=zDx*zUy.y-zDy*zUx.y;
 zAcross-=normal*dot(zAcross,normal);
 zAcross*=sign(zUx.x*zUy.y-zUx.y*zUy.x)*inversesqrt(max(1.e-20,dot(zAcross,zAcross)));
 vec3 zAlong=cross(normal,zAcross);
 normal=normalize(normal+zAcross*(slope*.655+.13*clump)+zAlong*(.124*clump+.077*nap));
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
 outgoingLight=totalDiffuse*(.88+.133*zSky)+totalSpecular*.205+totalEmissiveRadiance;
 outgoingLight+=zScatter*vec3(1.,.90,.78)*(.071+.71*zGrazing*zGrazing)*(.34+.66*zSky)*(.87+.39*tip+.39*nap);
 outgoingLight+=zGlint*zSweep*(.164+.181*tip+.071*nap);
`
function install(mat){
 if(done.has(mat))return
 const kind=mat.name,tail=kind==='tail',original=mat.onBeforeCompile
 if(furKinds.has(kind)){
  pigment(mat.map)
  mat.onBeforeCompile=shader=>{
   shader.vertexShader=vary+(tail?'attribute float coatPart;\n':decl)+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n'+(tail?'zP=vec4(0.);zN=normal;zLock=vec3(-1.,0.,coatPart);':setBind))
   shader.fragmentShader=vary+shader.fragmentShader.replace('#include <map_fragment>','')
    .replace('#include <color_fragment>','#include <color_fragment>\n'+furCode)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(.824-.146*nap-.118*clump-.061*tip,.596,.953);')
    .replace('#include <normal_fragment_maps>',napNormal)
    .replace('#include <opaque_fragment>',reflectance+'\n#include <opaque_fragment>')
  }
 }else if(['wet','iris','horn','enamel','tissue'].includes(kind)){
  mat.onBeforeCompile=function(shader,renderer){
   original.call(this,shader,renderer)
   if(kind==='iris'){
    shader.fragmentShader=shader.fragmentShader
     .replace('vec2(1.07,.789)','vec2(1.07,.686)')
     .replace('vec2(.059,.055)','vec2(.06,.061)')
     .replace(/vec2 reflected=eye-[\s\S]*?;\s*totalEmissiveRadiance=diffuse[\s\S]*?;/,
      'totalEmissiveRadiance=diffuse*(inner*.227);')
     .replace('#include <opaque_fragment>',`
       vec3 zV=normalize(vViewPosition);
       vec3 zR=reflect(-zV,normal);
       vec3 zWorldR=inverseTransformDirection(zR,viewMatrix);
       float zGlaze=smoothstep(.52,.91,zWorldR.y);
       float zAperture=smoothstep(.31,.81,zWorldR.y);
       float zKey=0.;
       #if NUM_DIR_LIGHTS > 0
        zKey=pow(max(dot(zR,directionalLights[0].direction),0.),87.);
       #endif
       #if NUM_DIR_LIGHTS > 1
        zKey+=pow(max(dot(zR,directionalLights[1].direction),0.),119.)*.71;
       #endif
       vec3 zSkySpec=vec3(.056,.071,.083)*zGlaze+vec3(.015,.021,.031)*zAperture;
       outgoingLight+=diffuse*(zSkySpec+vec3(1.,.93,.87)*zKey*.79);
       #include <opaque_fragment>`)
    return
   }
   const patch={
    // Separate moist leather and rough keratin from hard polished enamel.
    wet:'diffuseColor.rgb*=vec3(1.32,.91,.72); surfaceRoughness=clamp(surfaceRoughness+.051-.047*small.r,.235,.92);',
    horn:'diffuseColor.rgb*=vec3(.94,.925,.91)*(.91+.24*mineral.g); surfaceRoughness=clamp(surfaceRoughness+.043,.38,.86); crossRelief*=1.25;',
    enamel:'diffuseColor.rgb*=vec3(.981,.92,.828); surfaceRoughness=clamp(surfaceRoughness+.064,.28,.61);',
    tissue:'surfaceRoughness=clamp(surfaceRoughness+.055,.26,.87);'
   }[kind]
   shader.fragmentShader=shader.fragmentShader.replace('float roughnessFactor=surfaceRoughness;',patch+'\nfloat roughnessFactor=surfaceRoughness;')
  }
 }else return
 mat.customProgramCacheKey=()=> 'zheng-lab4-pelage-v4-'+kind
 mat.needsUpdate=true
 done.add(mat)
}
export function refineFur(actor){
 if(!actor?.root?.isObject3D)throw Error('refineFur expects a makeBeast actor')
 let tailCount=0
 actor.root.traverse(o=>{
  if(!o.isMesh||!o.material?.name)return
  const m=o.material,g=o.geometry
  if(m.name==='tail'){
   const phase=8+tailCount++
   if(!g.attributes.coatPart)g.setAttribute('coatPart',new T.Uint8BufferAttribute(new Uint8Array(g.attributes.position.count).fill(phase),1))
  }
  if(m.name==='mane'||m.name==='pelt'){
   const count=g.attributes.position.count
   if(!g.attributes.coatPart)g.setAttribute('coatPart',new T.Uint8BufferAttribute(new Uint8Array(count).fill(classify(o)),1))
   for(const [key,value] of [['hairLayer',-1],['hairWidth',0],['coatRegion',0]]){
    if(!g.attributes[key])g.setAttribute(key,new T.Float32BufferAttribute(new Float32Array(count).fill(value),1))
   }
  }
  install(m)
 })
 return actor
}
