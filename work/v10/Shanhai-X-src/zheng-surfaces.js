import * as T from 'three'
const {sin,cos,PI,abs,max,min,floor}=Math,tau=PI*2
const mix=(a,b,s)=>a+(b-a)*s,clip=x=>max(0,min(1,x)),smooth=x=>clip(x)**2*(3-2*clip(x))
const rng=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)

// One seamless field per material family. The hair field stores strand value,
// lateral slope, broken rosettes and clump density in separate linear channels.
function animalMap(fur){
 const n=fur?1024:512,texels=new Uint8Array(n*n*4),sample=rng(463528)
 function noise(w,h){
  const a=Float32Array.from({length:w*h},()=>sample()-.5)
  return (x,y)=>{
   x*=w;y*=h
   const ix=floor(x),iy=floor(y),u=(ix%w+w)%w,v=(iy%h+h)%h*w
   const r=(u+1)%w,s=(v+w)%a.length
   const fx=smooth(x-ix),fy=smooth(y-iy)
   return mix(mix(a[v+u],a[v+r],fx),mix(a[s+u],a[s+r],fx),fy)
  }
 }
 const warp=noise(9,11),warp2=noise(26,23),breaks=noise(57,48),cloud=noise(6,5)
 const locks=noise(74,26),bundles=noise(195,52),fuzz=noise(409,107),fibres=noise(n,153)
 const m=fur?9:26
 const sites=Array.from({length:m*m},(_,i)=>{
  const a=sample()*tau
  return [(.13+.74*sample()),(.13+.74*sample()),.314+.18*sample(),.28+.211*sample(),cos(a),sin(a),sample()]
 })
 const byte=x=>floor(255*clip(x))
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const u=i/n,v=j/n,k=4*(j*n+i)
  const a=warp(u,v),b=warp2(u,v),c=breaks(u,v),d=cloud(u,v)
  const x=u+.014*a+.004*b+.0011*c+.004*sin(tau*(2*v+u))
  const flow=locks(x,v),fold=bundles(x+.004*flow,v),hair=fuzz(x+.002*fold,v)
  const fibre=fibres(x,v),grain=sample()-.5
  const p=u*m+.31*a+.134*b+.068*c+.031*hair
  const q=v*m+.33*warp(v,u)+.16*warp2(v,u)+.112*breaks(v,u)+.143*fibre+.093*hair
  let first=6,next=6,spot=0
  for(let y=floor(q)-1;y<=floor(q)+1;y++)for(let x=floor(p)-1;x<=floor(p)+1;x++){
   const t=sites[((y+m)%m)*m+(x+m)%m],dx=p-x-t[0],dy=q-y-t[1]
   if(fur){
    if(abs(dx)>.626||abs(dy)>.632)continue
    const r=(dx*t[4]+dy*t[5])/t[2],s=(dy*t[4]-dx*t[5])/t[3]
    const dist=r*r+s*s
    if(dist>1.65)continue
    // Pigment flows over the coat, with torn edges and interrupted rosettes
    // rather than one repeated hard annulus at each seed.
    const rosette=smooth((t[6]-.076)*6)
    const shape=dist*(1.82-.82*rosette)+.227*b+.224*c+.107*flow+.041*grain
    const inner=smooth((.463-shape+flow*.16)*6.4)*rosette
    const gap=smooth((s-abs(r+.6*c)-.07)*3.6)*smooth((t[6]-.25)*5)
    const chip=smooth((abs(r)-.67+1.4*c)*3.1)*smooth((t[6]-.36)*5)
    const edge=smooth((1.21-shape)*2.6)
    spot=max(spot,edge*(1-.953*inner)*(1-.94*gap)*(1-.75*chip)*(.92+.075*t[6]))
   }else{
    const ds=dx*dx+dy*dy
    if(ds<first){next=first;first=ds}else next=min(ds,next)
   }
  }
  if(fur){
   texels[k]=byte(.48+.59*fibre+.55*hair+.43*fold+.28*flow+.16*grain)
   texels[k+2]=byte(spot)
   texels[k+3]=byte(.49+.37*d+.37*a+.34*b+.38*flow+.13*fold)
  }else{
   // Axial keratin grooves, transverse age rings, and rounded nose papillae.
   const band=sin(tau*(v*17+.33*a+.16*b+.073*c))
   texels[k]=byte(.5+.39*fold+.33*hair+.36*flow+.35*d+.22*grain+.16*b)
   texels[k+1]=byte(.56+.21*band-.24*smooth((-band-.63)*3)+.19*c+.2*grain+.26*d)
   texels[k+2]=byte(.21+.73*smooth((next-first)*6)-.49*first+.17*grain+.12*c)
   texels[k+3]=byte(.5+.28*d+.24*a+.26*b+.22*c+.36*grain)
  }
 }
 if(fur)for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=4*(j*n+i)
  texels[k+1]=byte(.5+(texels[k+4*(i? -1:n-1)]-texels[k+4*(i===n-1?1-n:1)])/330)
 }
 const tex=new T.DataTexture(texels,n,n)
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter
 tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true
 return tex
}

// Use the scene's standard light, shadow and fog paths. Only the response of
// the surface changes. The longitudinal UV follows each animated body part.
function tissue(map,kind){
 const mat=new T.MeshStandardMaterial({map,side:T.DoubleSide,vertexColors:true,roughness:.8})
 mat.name=kind
 mat.customProgramCacheKey=()=>kind
 mat.onBeforeCompile=shader=>{
  const fur=['pelt','mane','tail'].includes(kind)
  let mapCode='',normalCode='',finish=''
  if(fur){
   mapCode=`
    // Comb along stable *bind* coordinates, before the shoulder is displaced
    // by the skeleton. A hair card and its backing see the same colour field.
    vec2 hairUV=vMapUv, dappleUV=vMapUv;
    float flank=0., maskFace=0., ruff=0., flush=1., creamMask=0.;
    float coatTip=0., cardWidth=0., isLock=0.;
   `
   if(kind!=='tail')mapCode+=`
    vec3 fp=coatSpace.xyz;
    float side=abs(fp.x), depth=fp.z;
    float region=coatSpace.w;
    coatTip=max(0.,growth.x);
    isLock=step(0.,growth.x);cardWidth=growth.y;
    if(region>1.5&&region<2.5){
      // Along the spine the hair falls diagonally. At the wrist it runs
      // towards the paw. Do not continue one flattened cylindrical UV down
      // the underarm where it stretches through the attack animation.
      flank=1.;
      float sleeve=smoothstep(.17,.7,-fp.y)*smoothstep(.23,.43,side)*smoothstep(.01,.38,depth);
      float crown=smoothstep(.14,.78,fp.y);
      vec2 backUV=vec2(.47*fp.y-.29*crown*side+.036*depth,.48*depth-.188*fp.y);
      vec2 foreUV=vec2(.53*side-.273*depth,.55*fp.y+.13*depth);
      hairUV=mix(backUV,foreUV,sleeve)+vec2(.04*fp.x,.027*fp.x);

      creamMask=smoothstep(.21,.76,-fp.y)*(1.-smoothstep(.218,.505,side));
      flush=.83+.39*smoothstep(-.71,.514,fp.y);
    }else if(region>.5){
      // The muzzle is a fan: a short nap up the nasal bridge, then a
      // continuous arc under the orbital ridge into the sideburns.
      maskFace=1.;

      float arc=atan(fp.y+.108,.093+side);
      float radial=length(vec2(.083+side,fp.y+.108));
      hairUV=vec2(arc*(.327+.192*side),radial*.863-.297*depth+fp.y*.046);
      hairUV.x+=.069*depth+.031*sin(fp.y*9.+side*3.1);
      hairUV.y+=.052*sin(fp.y*6.7+depth*3.);
      dappleUV=vec2(side*.69-depth*.33,fp.y*.862+.103*fp.x-.063*depth);
      ruff=smoothstep(.362,.637,side)*(1.-smoothstep(-.036,.57,depth));
      creamMask=smoothstep(.612,.89,depth)*smoothstep(-.027,.112,-fp.y);
      flush=.78+.24*smoothstep(-.061,.361,fp.y);
    }else{
      hairUV=vMapUv*vec2(1.33,1.14);
      dappleUV=vMapUv*vec2(.59,.82);
      flush=.71;
    }
   `
   mapCode+=`
    vec4 field=texture2D(map,hairUV);
    vec4 detail=texture2D(map,vec2(2.187*hairUV.x+.095*hairUV.y,1.836*hairUV.y-.052*hairUV.x)+vec2(.163,.314));
    float fibres=(field.r-.5)*.9+(detail.r-.5)*.644;
    float lock=field.a-.5;
    float level=clamp(.98+fibres*.94+.31*lock,.48,1.49);
    float marking=0.;
    float drag=(field.g-.5)*.68+(detail.g-.5)*.34;
    float warm=clamp((vColor.r-vColor.g)*4.8,0.,1.);

    float snow=max(creamMask,smoothstep(.279,.61,vColor.g));
   `
   if(kind==='tail')mapCode+=`
    // A single ink band sits beneath an ivory brush. The pigment is
    // bound to arc position so stripes do not slide as the fan opens.
    float fade=1.-smoothstep(.773,.869,vMapUv.y+.026*lock+.012*fibres);
    marking=(.76*field.b+.24*detail.b)*fade;
   `
   else mapCode+=`
    float rosette;
    vec2 fuzzWarp=vec2(.0091*lock,.0123*fibres);
    if(flank>.5){
      // Blend near the silhouette in bind space: a frontal sleeve never
      // inherits the infinitely long stripe of a grazing side projection.
      vec3 w2=coatN*coatN;
      w2*=w2;
      vec3 weight=w2/max(.00001,dot(w2,vec3(1.)));
      vec3 coords=fp*vec3(.55,.51,.475);
      coords*=1.+.26*smoothstep(.39,1.36,-fp.y);
      float pSide=texture2D(map,coords.yz+fuzzWarp+.08*coords.x).b;
      float pUp=texture2D(map,coords.xz+fuzzWarp+.11*coords.y).b;
      float pFront=texture2D(map,coords.xy+fuzzWarp-.13*coords.z).b;
      float spots=dot(weight,vec3(pSide,pUp,pFront));
      rosette=smoothstep(.06,.86,spots);
    }else{
      rosette=texture2D(map,dappleUV+fuzzWarp).b;
    }
    marking=rosette*(1.-.84*snow)*(.89+.093*warm);
    if(maskFace>.5){
      float eyeSafe=smoothstep(.064,.176,abs(fp.y-.15-.36*(side-.318))+.47*abs(side-.318));
      float bush=smoothstep(.294,.585,side)+smoothstep(.195,.482,fp.y)*.87;
      float shield=clamp(bush,.0,1.)*eyeSafe*(1.-smoothstep(.44,.838,depth));
      marking*=shield*(1.-.4*ruff);
      float eyeRing=exp(-pow(abs(fp.y-.151-.364*(side-.316))*9.1,2.)-pow(abs(side-.321)*4.78,2.));
      level*=1.-.23*eyeRing;
      float paleLid=exp(-pow(abs(fp.y-.059-.42*(side-.313))*23.6,2.)-pow(abs(side-.324)*5.7,2.));
      creamMask=max(creamMask,paleLid*.442);
      float cheekUnder=smoothstep(.44,.69,side)*smoothstep(.15,.39,-fp.y);
      creamMask=max(creamMask,cheekUnder*.44);
      if(region>2.5){
        float edge=max(abs(vMapUv.x/.157-1.),vMapUv.y/.466);
        if(edge>.914+.156*fibres+.176*lock) discard;
      }
    }else if(flank<.5) marking*=${kind==='pelt'?'.94':'.11'};
    if(isLock>.5){
      // Fine split strands and a narrowing outside edge. For tiny cards,
      // automatically select coverage from the mip that fits this pixel.
      float taper=1.-.72*coatTip;
      vec4 frizz=texture2D(map,vMapUv*vec2(2.047,1.312));
      float cover=.844-abs(cardWidth)/max(.19,taper)+.96*(frizz.r-.5)+.224*(frizz.a-.5);
      if(cover<.05||coatTip>.832+.45*(frizz.r-.5)) discard;
      level*=.94+.128*coatTip+.14*(frizz.r-.5);
    }
   `
   mapCode+=`
    vec3 base=diffuseColor.rgb;
    // Rust-red shafts, honey at the centre of the rosette and an ivory
    // undercoat. Preserve a little colour inside even the darkest markings.
    vec3 rust=base*vec3(1.009,.748,.607)*mix(vec3(1.),vec3(1.025,.82,.79),clamp(flush-.71,0.,.64)*1.55);
    base=mix(base,rust,warm*(1.-snow)*.93);
    base=mix(base,vec3(.848,.763,.617),creamMask*.455);
    float hairEnergy=clamp(fibres+.5,0.,1.);
    base*=vec3(.97,.963,.931)+(.117*hairEnergy);
    base*=level*mix(vec3(.824,.70,.618),vec3(1.09,1.075,1.064),clamp(.59+lock+fibres*.43,0.,1.));
    diffuseColor.rgb=mix(base,base*vec3(.044,.044,.053)+vec3(.0031,.0021,.0014),min(1.,marking*1.076));
    float surfaceRoughness=clamp(.825-.127*fibres-.103*lock,.614,.935);
    float relief=drag*.486;
    float crossRelief=(detail.a-.5)*.126;
   `
   finish=`
    vec3 viewN=normalize(vViewPosition);
    vec3 strand=cross(normal,tangentU);
    float rim=1.-clamp(abs(dot(viewN,normal)),0.,1.);
    float sky=clamp(.52+inverseTransformDirection(normal,viewMatrix).y*.66,0.,1.);
    float comb=1.-abs(dot(viewN,strand));
    float sweep=0.;
    #if NUM_DIR_LIGHTS > 0
      vec3 halfSun=directionalLights[0].direction+viewN;
      halfSun*=inversesqrt(max(1.e-8,dot(halfSun,halfSun)));
      float axial=dot(halfSun,strand)+.18*drag;
      sweep=pow(max(0.,1.-axial*axial),13.)*max(0.,dot(normal,halfSun));
    #endif
    vec3 silk=sqrt(diffuseColor.rgb+.003)*vec3(1.,.904,.778);
    totalDiffuse*=.807+.235*sky;
    outgoingLight=totalDiffuse+totalSpecular*.19+totalEmissiveRadiance;
    outgoingLight+=silk*(.02+.334*rim*rim)*(.26+.74*sky)*(.44+.56*comb)*(.43+.23*coatTip+.57*field.r);
    outgoingLight+=sqrt(max(reflectedLight.directDiffuse,vec3(0.)))*(.09+.056*coatTip)*sweep;
   `
  }else if(kind==='iris'){
   // Model-space cornea keeps the pupil centered as the jaw and skull turn.
   mapCode=`
    float sideSign=sign(localP.x);
    vec2 eye=vec2((abs(localP.x)-.317)*1.038-(localP.z-.694)*.16,localP.y-.145-(abs(localP.x)-.317)*.201);
    eye/=vec2(.059,.055);
    float radius=length(eye);
    float angle=atan(eye.y,eye.x+.0001);
    float ray=.71*texture2D(map,vec2(angle*.31831+.007*radius,radius*.061)).r
          +.29*texture2D(map,vec2(angle*.159155-.008*radius,radius*.031)).a;
    float pupil=smoothstep(.401,.47,length(eye*vec2(1.07,.789))+.106*(ray-.5));
    vec3 amber=mix(vec3(.18,.041,.004),vec3(.69,.315,.053),clamp(.34+ray-.55*eye.y,0.,1.));
    amber*=.171+1.49*ray;
    amber*=.5+.55*smoothstep(.39,.72,radius)+.33*ray;
    vec3 inner=mix(vec3(.002,.001,.0008),amber,pupil*(1.-smoothstep(.73,1.12,radius)));
    inner*=1.-.81*smoothstep(.163,.69,eye.y);
    diffuseColor.rgb=inner*.66;
    float surfaceRoughness=.168;
    vec2 reflected=eye-vec2(-sideSign*.235,.34);
    totalEmissiveRadiance=diffuse*(inner*.31+vec3(.038,.056,.078)*smoothstep(.07,.72,eye.y)+
     vec3(1.7,1.72,1.68)*(1.-smoothstep(.05,.165,length(reflected*vec2(.8,1.28))))+
     .47*(1.-smoothstep(.015,.09,length(reflected-vec2(sideSign*.34,-.08)))));
   `
  }else{
   mapCode=`
    vec4 mineral=texture2D(map,vMapUv);
    vec4 small=texture2D(map,vMapUv*vec2(2.24,1.41)+vec2(.27,.5));
    float etch=mineral.r-.5;
    float pits=mineral.b-.6;
    float age=mineral.g-.5;
    float rough=mineral.a-.5;
   `
   if(kind==='wet')mapCode+=`
    diffuseColor.rgb*=vec3(1.041,.894,.818)*(.926+.58*pits+.315*rough);
    diffuseColor.rgb*=.84+.19*small.b;
    float surfaceRoughness=clamp(.298-.35*pits-.27*rough,.19,.57);
    surfaceRoughness=mix(.95,surfaceRoughness,smoothstep(.002,.018,vColor.r));
    float relief=.479*pits+.223*(small.b-.6);
    float crossRelief=.43*rough;
   `
   if(kind==='enamel')mapCode+=`
    float tartar=1.-smoothstep(.05,.496,vMapUv.y+etch*.28+.14*rough);
    float rootWear=smoothstep(.36,.95,vMapUv.y);
    float fleck=texture2D(map,vec2(vMapUv.x*.493,vMapUv.y*.25)).r-.5;
    diffuseColor.rgb*=vec3(1.032,1.006,.937)*(.987+.126*fleck);
    diffuseColor.rgb*=mix(vec3(1.,.99,.95),vec3(.84,.57,.39),tartar)*(.94+.52*etch+.26*rough);
    float surfaceRoughness=.324-.24*rough+.17*tartar-.052*rootWear;
    float relief=.154*etch;
    float crossRelief=.091*rough;
   `
   if(kind==='horn')mapCode+=`
    float vein=texture2D(map,vec2(vMapUv.x*1.37+.007*age,vMapUv.y*.64)).r-.49;
    float rut=clamp(.936+.895*etch+.634*vein+.69*age+.474*rough,.26,1.51);
    float chips=1.-smoothstep(.083,.247,small.r+.37*age);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.078,.033),.67*chips)*rut;
    float surfaceRoughness=clamp(.52-.51*etch+.24*chips,.34,.91);
    float relief=.685*etch+.611*vein+.43*(small.r-.5);
    float crossRelief=.58*age+.21*rough;
   `
   if(kind==='tissue')mapCode+=`
    diffuseColor.rgb*=.92+.292*pits+.64*rough;
    diffuseColor.rgb*=vec3(1.193,.793,.762);
    float oldIvory=smoothstep(.071,.318,vColor.r);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.78,1.08,1.143),oldIvory);
    float surfaceRoughness=mix(clamp(.368-.173*rough-.09*small.g,.23,.54),.81,oldIvory);
    float relief=.09*pits;
    float crossRelief=.07*rough;
   `
   finish=`
    vec3 ref=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float fresnel=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    float moist=1.-surfaceRoughness;
    float aperture=smoothstep(.36,.78,ref.y);
    float streak=smoothstep(.774,.937,dot(ref,vec3(-.298,.773,.559)));
    outgoingLight+=vec3(.521,.642,.756)*(aperture*.02+.11*fresnel*fresnel+.031*streak)*moist*moist;
    outgoingLight+=vec3(.088,.103,.124)*streak*moist*moist*moist*(.98+.72*pits);
   `
  }
  if(kind!=='iris')normalCode=`
   vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
   vec2 uvX=dFdx(${fur?'hairUV':'vMapUv'}),uvY=dFdy(${fur?'hairUV':'vMapUv'});
   ${kind==='mane'||kind==='pelt'?'if(!gl_FrontFacing&&growth.x>=0.) normal=-normal;':''}
   vec3 tangentU=dpX*uvY.y-dpY*uvX.y;
   tangentU-=normal*dot(normal,tangentU);
   tangentU*=sign(uvX.x*uvY.y-uvY.x*uvX.y)*inversesqrt(max(1e-20,dot(tangentU,tangentU)));
   normal=normalize(normal+relief*tangentU+crossRelief*cross(normal,tangentU));
  `
  const decl=kind==='iris'?'varying vec3 localP;':(kind==='mane'||kind==='pelt')?'varying vec2 growth;varying vec4 coatSpace;varying vec3 coatN;':''
  const setV=kind==='iris'?'localP=position;':(kind==='mane'||kind==='pelt')?'growth=vec2(hairLayer,hairWidth);coatSpace=vec4(position,coatRegion);coatN=normal;':''
  shader.vertexShader=decl+((kind==='mane'||kind==='pelt')?'attribute float hairLayer, hairWidth, coatRegion;':'')+'\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+setV)
  shader.fragmentShader=decl+'\n'+shader.fragmentShader.replace('#include <map_fragment>','')
    .replace('#include <color_fragment>','#include <color_fragment>\n'+mapCode)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=surfaceRoughness;')
    .replace('#include <normal_fragment_maps>',normalCode)
    .replace('#include <opaque_fragment>',finish+'\n#include <opaque_fragment>')
 }
 return mat
}

// Per-instance materials: animations can tint this beast without affecting
// another instance. Groomed geometry also supplies hairLayer and hairWidth.
export function makeZhengSurfaces(){
 const fur=animalMap(true),hard=animalMap(false)
 const coat=tissue(fur,'mane'),spotted=tissue(fur,'pelt'),tail=tissue(fur,'tail')
 const skin=tissue(hard,'tissue'),wet=tissue(hard,'wet'),eyes=tissue(hard,'iris')
 const keratin=tissue(hard,'horn'),enamel=tissue(hard,'enamel')
 function update(pose){
  const {charge,fury,flinch,death}=pose
  for(const m of [coat,spotted,tail])m.emissive.setRGB(.0008+.014*fury+.011*charge+.078*flinch,.0005+.002*fury+.018*flinch,.0004+.004*flinch)
  eyes.color.setRGB(1.15+.66*fury,1.02-.33*fury,.86-.22*fury).multiplyScalar(1-.997*death)
 }
 return {coat,spotted,tail,skin,wet,eyes,keratin,enamel,update}
}
