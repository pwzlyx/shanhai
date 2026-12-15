import * as T from 'three'
const {sin,cos,PI,abs,max,min,floor}=Math,tau=PI*2
const mix=(a,b,s)=>a+(b-a)*s,clip=x=>max(0,min(1,x)),smooth=x=>clip(x)**2*(3-2*clip(x))
const rng=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)

// One seamless field per material family. The hair field stores strand value,
// lateral slope, broken rosettes and clump density in separate linear channels.
function animalMap(fur){
 const n=fur?512:256,texels=new Uint8Array(n*n*4),sample=rng(463528)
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
 const locks=noise(58,17),bundles=noise(143,21),fuzz=noise(341,55),fibres=noise(n,72)
 const m=fur?11:23
 const sites=Array.from({length:m*m},(_,i)=>{
  const a=sample()*tau
  return [(.13+.74*sample()),(.13+.74*sample()),.23+.232*sample(),.226+.252*sample(),cos(a),sin(a),sample()]
 })
 const byte=x=>floor(255*clip(x))
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const u=i/n,v=j/n,k=4*(j*n+i)
  const a=warp(u,v),b=warp2(u,v),c=breaks(u,v),d=cloud(u,v)
  const x=u+.021*a+.006*b+.0019*c+.005*sin(tau*(2*v+u))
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
    const rosette=smooth((t[6]-.16)*7)
    const shape=dist*(1.82-.82*rosette)+.36*b+.35*c+.14*flow+.067*grain
    const inner=smooth((.43-shape+flow*.36)*4.1)*rosette
    const gap=smooth((s-abs(r+.6*c)-.07)*3.6)*smooth((t[6]-.25)*5)
    const chip=smooth((abs(r)-.67+1.4*c)*3.1)*smooth((t[6]-.36)*5)
    const edge=smooth((1.21-shape)*2.6)
    spot=max(spot,edge*(1-.81*inner)*(1-.94*gap)*(1-.75*chip)*(.92+.075*t[6]))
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
    vec2 hairUV=vMapUv;
    vec4 field=texture2D(map,hairUV);
    vec4 detail=texture2D(map,hairUV*vec2(3.63,2.13)+vec2(.163,.314));
    float fibres=field.r*.59+detail.r*.83-.678;
    float lock=field.a-.49;
    float level=clamp(1.0+fibres*1.06+lock*.84,.25,1.82);
    float marking=0.;
    float coatTip=0.;
    float drag=field.g-.5+.44*(detail.g-.5);
   `
   if(kind==='pelt')mapCode+=`
    marking=clamp(field.b*1.05+.31*detail.b*(.9-field.b),0.,1.)*(1.-.82*smoothstep(.29,.69,vColor.g));
    level*=.88+.26*detail.a;
   `
   if(kind==='tail')mapCode+=`
    float band=sin(vMapUv.y*31.7+lock*2.91+fibres*1.26+sin(vMapUv.x*24.+vMapUv.y*14.)*.79);
    marking=max(field.b*.74,smoothstep(.31,.88,band)*(.76+.23*detail.b));
   `
   if(kind==='mane'||kind==='pelt')mapCode+=`
    coatTip=max(0.,growth.x);
    float fray=.55*fibres+.29*lock;
    // Split broad clumps into tapered groups of fibres along the tip.
    // The signal is mip filtered with the rest of the moving coat.
    if(growth.x>=0.){
      float width=.97-.64*coatTip;
      if(growth.x>.873+.79*fray||abs(growth.y)>width+.7*fray) discard;
    }
    level*=1.+.075*fibres+.11*coatTip;
   `
   mapCode+=`
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.019,.035,.044)+vec3(.004,.003,.0028),marking);
    diffuseColor.rgb*=level*mix(vec3(.78,.70,.62),vec3(1.14,1.14,1.18),clamp(.56+lock+fibres*.39,0.,1.));
    float furLuma=dot(diffuseColor.rgb,vec3(.26,.64,.10));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(furLuma),.145)*vec3(.82,.83,.86);
    float surfaceRoughness=clamp(.79-.29*fibres-.18*lock,.53,.97);
    float relief=drag*mix(.47,.63,coatTip);
    float crossRelief=(detail.a-.49)*.147;
   `
   finish=`
    // The sheen follows the combed fibre axis. Surface lift depends on
    // world up and actual direct light, never on camera pitch.
    vec3 viewN=normalize(vViewPosition);
    vec3 strand=cross(normal,tangentU);
    float rim=1.-clamp(abs(dot(viewN,normal)),0.,1.);
    float sky=clamp(.52+inverseTransformDirection(normal,viewMatrix).y*.66,0.,1.);
    float comb=1.-abs(dot(viewN,strand));
    float sweep=0.;
    #if NUM_DIR_LIGHTS > 0
      vec3 halfSun=directionalLights[0].direction+viewN;
      halfSun*=inversesqrt(max(1.e-8,dot(halfSun,halfSun)));
      float axial=dot(halfSun,strand)+.28*drag;
      sweep=pow(max(0.,1.-axial*axial),9.)*max(0.,dot(normal,halfSun));
    #endif
    vec3 silk=sqrt(diffuseColor.rgb+.003)*vec3(1.,.92,.84);
    totalDiffuse*=.85+.22*sky;
    outgoingLight=totalDiffuse+totalSpecular*.34+totalEmissiveRadiance;
    outgoingLight+=silk*(.025+.31*rim*rim)*(.23+.77*sky)*(.34+.66*comb)*(.52+.38*coatTip+.56*field.r);
    outgoingLight+=sqrt(max(reflectedLight.directDiffuse,vec3(0.)))*(.057+.093*coatTip)*sweep;
   `
  }else if(kind==='iris'){
   // Model-space cornea keeps the pupil centered as the jaw and skull turn.
   mapCode=`
    float sideSign=sign(localP.x);
    vec2 eye=vec2((abs(localP.x)-.316)*1.038-(localP.z-.694)*.16,localP.y-.145-(abs(localP.x)-.316)*.216);
    eye/=vec2(.059,.055);
    float radius=length(eye);
    float angle=atan(eye.y,eye.x+.0001);
    float ray=texture2D(map,vec2(angle*.31831,radius*.109)).r;
    float pupil=smoothstep(.47,.54,length(eye*vec2(1.04,.79))+.13*(ray-.5));
    vec3 amber=mix(vec3(.18,.041,.004),vec3(.69,.315,.053),clamp(.34+ray-.55*eye.y,0.,1.));
    amber*=.33+1.24*ray;
    amber*=.5+.55*smoothstep(.39,.72,radius)+.33*ray;
    vec3 inner=mix(vec3(.002,.001,.0008),amber,pupil*(1.-smoothstep(.73,1.12,radius)));
    inner*=1.-.66*smoothstep(.22,.73,eye.y);
    diffuseColor.rgb=inner*.66;
    float surfaceRoughness=.22;
    vec2 reflected=eye-vec2(-sideSign*.235,.34);
    totalEmissiveRadiance=diffuse*(inner*.31+vec3(.028,.04,.057)*smoothstep(.07,.72,eye.y)+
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
    diffuseColor.rgb*=.91+.39*pits+.27*rough;
    float surfaceRoughness=clamp(.37-.27*pits-.35*rough,.21,.59);
    surfaceRoughness=mix(.95,surfaceRoughness,smoothstep(.002,.018,vColor.r));
    float relief=.27*pits+.19*(small.b-.6);
    float crossRelief=.43*rough;
   `
   if(kind==='enamel')mapCode+=`
    float tartar=1.-smoothstep(.0,.52,vMapUv.y+etch*.18+.1*rough);
    diffuseColor.rgb*=mix(vec3(1.,.99,.95),vec3(.84,.57,.39),tartar)*(.94+.52*etch+.26*rough);
    float surfaceRoughness=.39-.24*rough+.16*tartar;
    float relief=.154*etch;
    float crossRelief=.091*rough;
   `
   if(kind==='horn')mapCode+=`
    float rut=clamp(.91+1.46*etch+.74*age+.37*rough,.24,1.53);
    float chips=1.-smoothstep(.12,.34,small.r+.28*age);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.078,.033),.67*chips)*rut;
    float surfaceRoughness=clamp(.52-.51*etch+.24*chips,.34,.91);
    float relief=.91*etch+.63*(small.r-.5);
    float crossRelief=.58*age+.21*rough;
   `
   if(kind==='tissue')mapCode+=`
    diffuseColor.rgb*=.91+.34*pits+.52*rough;
    float surfaceRoughness=.46-.18*rough;
    float relief=.09*pits;
    float crossRelief=.07*rough;
   `
   finish=`
    vec3 ref=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float fresnel=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    outgoingLight+=vec3(.64,.77,.87)*smoothstep(.08,.8,ref.y)*(.022+.086*fresnel*fresnel)*(1.-surfaceRoughness);
   `
  }
  if(kind!=='iris')normalCode=`
   vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
   vec2 uvX=dFdx(vMapUv),uvY=dFdy(vMapUv);
   ${kind==='mane'||kind==='pelt'?'if(!gl_FrontFacing&&growth.x>=0.) normal=-normal;':''}
   vec3 tangentU=dpX*uvY.y-dpY*uvX.y;
   tangentU-=normal*dot(normal,tangentU);
   tangentU*=sign(uvX.x*uvY.y-uvY.x*uvX.y)*inversesqrt(max(1e-20,dot(tangentU,tangentU)));
   normal=normalize(normal+relief*tangentU+crossRelief*cross(normal,tangentU));
  `
  const decl=kind==='iris'?'varying vec3 localP;':(kind==='mane'||kind==='pelt')?'varying vec2 growth;':''
  const setV=kind==='iris'?'localP=position;':(kind==='mane'||kind==='pelt')?'growth=vec2(hairLayer,hairWidth);':''
  shader.vertexShader=decl+((kind==='mane'||kind==='pelt')?'attribute float hairLayer, hairWidth;':'')+'\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+setV)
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
