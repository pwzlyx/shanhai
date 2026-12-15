// Offline CPU bakes. RG = signed tangent slopes, B = pigmentation, A = roughness.
// Both maps are linear data, use mip filtering and follow the sculpt in bind space.
import * as T from 'three'
const {min,max,floor,abs,sqrt,imul}=Math
const clamp=x=>max(0,min(1,x)),byte=x=>Math.round(255*clamp(x))
function ease(x){x=clamp(x);return x*x*(3-2*x)}
function seed(s){
 return ()=>((s=(imul(s,1664525)+1013904223)>>>0)/4294967296)
}
// Smooth, periodic in the circumferential coordinate. Do not join base to tip.
function field(random,n,m){
 const grid=Float32Array.from({length:n*(m+1)},()=>random()*2-1)
 return (u,v)=>{
  const a=(u-floor(u))*n,b=clamp(v)*(m-.000001)
  const i=floor(a),j=floor(b),x=ease(a-i),y=ease(b-j)
  const p=j*n+i,q=p+(i===n-1?1-n:1)
  return (grid[p]*(1-x)+grid[q]*x)*(1-y)+(grid[p+n]*(1-x)+grid[q+n]*x)*y
 }
}
function bake(name,w,h,wrap,paint){
 const pixels=new Uint8Array(w*h*4),height=new Float32Array(w*h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=y*w+x
  height[k]=paint((x+.5)/w,(y+.5)/h,pixels,k*4)
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=y*w+x
  const left=x?k-1:wrap?k+w-1:k,right=x<w-1?k+1:wrap?k-w+1:k
  const du=height[left]-height[right],dv=height[y?k-w:k]-height[y<h-1?k+w:k]
  pixels[4*k]=byte(.5+.25*du)
  pixels[4*k+1]=byte(.5+.25*dv)
 }
 const tex=new T.DataTexture(pixels,w,h)
 tex.name=name
 tex.wrapS=wrap?T.RepeatWrapping:T.ClampToEdgeWrapping
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
 tex.anisotropy=4;tex.generateMipmaps=true;tex.needsUpdate=true
 return tex
}

let hornMap
function hornBake(){
 if(hornMap)return hornMap
 const rnd=seed(72937),noise=(x,y)=>field(rnd,x,y)
 const swell=noise(6,8),rag=noise(26,39),streak=noise(54,8)
 const shaft=noise(159,12),thread=noise(427,53),scratch=noise(246,241)
 const scuff=noise(9,16),mottle=noise(81,86),dust=noise(512,510)
 // Unequal growth intervals; each lip has a chipped edge and a recessed flank.
 // The six strongest folds follow the geometry in character/head.mjs.
 // Short secondary ridges grow through only part of the circumference.
 const bands=[.045,.115,.207,.317,.382,.478,.579,.645,.745,.855,.938]
 const depths=[.18,1,.91,1.16,.53,1.08,1,.45,1.03,.72,.57]
 const curves=bands.map(k=>Float32Array.from({length:1024},(_,x)=>{
  const angle=(x+.5)*Math.PI/512
  return k-.013*Math.sin(2*angle+11*k)-.006*Math.cos(5*angle+3*k)-.021*Math.cos(angle-9*k)
 }))
 const erode=noise(15,19),crackle=noise(81,194),scrape=noise(33,415)
 hornMap=bake('狰 · 角质纵丝与层缘',1024,1024,true,(u,v,out,i)=>{
  const drift=swell(u,v),jag=rag(u,v),fleck=mottle(u,v),sand=dust(u,v)
  const warp=u+.016*drift+.0026*jag+.023*v*v
  const a=streak(warp,v),b=shaft(warp,v),c=thread(warp+.00065*fleck,v)
  const streaks=.51*a+.32*b+.17*c
  const y=v+(.0051*jag+.0034*fleck+.0031*b+.0017*sand)*(1-.44*v)
  const x=floor(u*1024)
  let index=0
  while(index+1<bands.length&&y>(curves[index][x]+curves[index+1][x])*.5)index++
  const d=(curves[index][x]-y-.005)/(1.1-.32*v)
  const chip=scuff(u,v),cut=scratch(warp,v)
  const rough=erode(u,v),scale=crackle(warp,v)
  const strength=depths[index]*ease(.68+.73*chip+.46*rough+.32*jag+.42*fleck)
  const ledge=strength*ease(1-abs(d-.0018)/.0058)
  const seam=strength*ease(1-abs(d+.0052)/.0045)
  const lip=strength*ease(1-abs(d-.006)/.019)
  const split=ease(1-abs(d-.014-.002*fleck)/.0032)*ease(.4+.77*jag-.61*rough)
  const scab=ease((.46*rough+.38*fleck+.38*scale+.27*sand-.36)*4)*(.37+lip)
  const stria=scrape(warp,v+.037*drift+.012*jag+.0011*cut)
  const score=ease((-b-.37+.23*cut)*1.67)*ease(.53+.62*chip)
  const wear=ease((v-.55)*2.51+.21*chip+.17*jag)
  const pit=ease((-.61-cut+.17*fleck)*4.5)
  out[i+2]=byte(.393+.256*streaks+.085*jag+.093*sand+.092*fleck+.076*drift+
    .323*ledge+.108*lip-.254*seam-.275*score+.121*wear-.19*pit+
    .193*split+.465*scab+.099*stria+.089*scale)
  out[i+3]=byte(.54-.188*wear-.119*ledge+.126*seam+.124*score+.111*fleck+.087*sand-.049*b+.13*scab)
  return (1-.48*wear)*(1.07*a+.612*b+.286*c+.081*sand+.122*cut-.29*pit-.83*score+
    1.26*lip+1.16*ledge-1.63*seam+.39*split+.66*scab+.109*stria+.134*scale)
 })
 return hornMap
}

// Intersect a 3-D cellular field with the actual nasal plane. Cell scale stays
// fixed on the curling alae and at the centre cleft despite the steep UV stretch.
const noseStart=440,cols=65,rows=37
const noseMaps=new WeakMap()
function noseBake(g){
 const p=g.attributes.position
 if(noseMaps.has(p))return noseMaps.get(p)
 if(p.count!==noseStart+rows*cols)throw Error('Expected V10 wet rims and 65×37 nose grid')
 const rnd=seed(407025)
 const offsets=Float32Array.from({length:4*16384},()=>rnd())
 const mottling=field(rnd,27,14),pore=field(rnd,327,231),damp=field(rnd,9,5)
 const xyz=p.array
 const result=bake('狰 · 鼻镜湿膜与皮纹',1024,512,false,(u,v,out,i)=>{
  const a=u*(cols-1),b=v*(rows-1),x=floor(a),y=floor(b)
  const ix=a-x,iy=b-y,k=3*(noseStart+y*cols+x)
  // Millimetre-scale clusters, not a UV checkerboard.
  const sample=j=>{
   const t=k+j,s=t+cols*3
   return 137*((xyz[t]*(1-ix)+xyz[t+3]*ix)*(1-iy)+(xyz[s]*(1-ix)+xyz[s+3]*ix)*iy)
  }
  const X=sample(0),Y=sample(1),Z=sample(2),px=floor(X),py=floor(Y),pz=floor(Z)
  let first=12,second=12,colour=0
  for(let h=pz-1;h<=pz+1;h++)for(let l=py-1;l<=py+1;l++)for(let j=px-1;j<=px+1;j++){
   const s=((imul(j,73856093)^imul(l,19349663)^imul(h,83492791))&16383)*4
   const dx=X-j-.12-.76*offsets[s],dy=Y-l-.12-.76*offsets[s+1],dz=Z-h-.12-.76*offsets[s+2]
   const d=dx*dx+dy*dy+dz*dz
   if(d<first){second=first;first=d;colour=offsets[s+3]-.5}
   else if(d<second)second=d
  }
  const grain=pore(u,v),tone=mottling(u,v),film=damp(u,v)
  const ridge=ease((sqrt(second)-sqrt(first)+.013*grain)*6.6)
  const crown=ridge*(1-.48*clamp(first))
  const dry=ease((v-.56)*2.28+.37*film+.19*tone)
  out[i+2]=byte(.312+.383*crown+.257*colour*ridge+.105*grain+.095*tone+.09*film)
  out[i+3]=byte(.364-.124*crown+.114*dry+.061*grain+.071*tone+.048*film+.081*colour*ridge)
  return .992*crown+.097*grain+.106*tone+.137*colour*ridge
 })
 noseMaps.set(p,result)
 return result
}

// Derive both tangent directions from the surface. The sign matters for the
// downward V of the nose. Degenerate UVs on the horn caps give a zero offset.
const relief=`
 vec3 zdX=dFdx(-vViewPosition),zdY=dFdy(-vViewPosition);
 vec2 zdU=dFdx(zdUV),zdV=dFdy(zdUV);
 float zdSign=sign(zdU.x*zdV.y-zdU.y*zdV.x);
 vec3 zdT=zdSign*(zdX*zdV.y-zdY*zdU.y);
 vec3 zdB=zdSign*(zdY*zdU.x-zdX*zdV.x);
 zdT-=zdN*dot(zdT,zdN);
 zdB-=zdN*dot(zdB,zdN);
 zdT*=inversesqrt(max(dot(zdT,zdT),1.e-23));
 zdB*=inversesqrt(max(dot(zdB,zdB),1.e-23));
 vec2 zdSlope=zdSample.rg*2.-1.;
 vec3 zdNormal=normalize(zdN+zdGain*(zdT*zdSlope.x+zdB*zdSlope.y));
`
function keratin(old){
 const mat=old.clone()
 mat.map=hornBake()
 mat.customProgramCacheKey=()=> 'zheng-lab5-keratin-1'
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','')
   .replace('#include <color_fragment>',`
    vec2 zdUV=vMapUv;
    vec4 zdSample=texture2D(map,zdUV);
    float zdVary=zdSample.b;
    float zdHeight=smoothstep(.05,.96,zdUV.y);
    vec3 zdTint=mix(vec3(.071,.050,.041),vec3(.234,.17,.102),zdHeight);
    float zdBone=smoothstep(.54,.95,zdVary);
    zdTint=mix(zdTint,vec3(.63,.506,.326),.66*zdBone);
    diffuseColor.rgb*=zdTint*clamp(.12+1.87*zdVary,.14,1.53)*(.87+.23*sqrt(vColor.r));
    float zdGain=.94;
   `)
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(zdSample.a,.305,.86);')
   .replace('#include <normal_fragment_maps>','vec3 zdN=normal;\n'+relief+'\nnormal=zdNormal;')
 }
 return mat
}
function nostrils(mesh){
 // The original material also belongs to the tongue. Only the upper wet mesh
 // gets a clone. Its first 440 vertices are eyelid rims and keep the old BRDF.
 const g=mesh.geometry,old=mesh.material,mat=old.clone(),texture=noseBake(g)
 const a=new Uint8Array(g.attributes.position.count)
 a.fill(1,noseStart)
 g.setAttribute('zdNasal',new T.Uint8BufferAttribute(a,1))
 // bindDaylight wraps both the tongue and the nose later. Capture the current
 // function now, otherwise the tongue's wrapper adds the sky uniforms twice.
 const original=old.onBeforeCompile,key=old.customProgramCacheKey()
 mat.customProgramCacheKey=()=> 'zheng-lab5-rhinarium-1-'+key
 mat.onBeforeCompile=function(shader,renderer){
  original.call(this,shader,renderer)
  shader.uniforms.zdCells={value:texture}
  shader.vertexShader='attribute float zdNasal; varying float zdMask;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nzdMask=zdNasal;')
  shader.fragmentShader='uniform sampler2D zdCells; varying float zdMask;\n'+shader.fragmentShader
   .replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    vec2 zdUV=vec2(.5+vMapUv.x/.78,vMapUv.y*2.);
    vec4 zdSample=texture2D(zdCells,zdUV);
    float zdOuter=smoothstep(.006,.043,vColor.r);
    // Dry, darker outside wing, softer glints than the damp central pad.
    float zdWing=smoothstep(.56,.92,abs(vMapUv.x)/.39);
    float zdGain=(.76-.12*zdWing)*zdOuter;
    if(zdMask>.5){
     vec3 zdLeather=vColor.rgb*vec3(1.11,.988,.812)+vec3(.021,.008,.0035)*zdOuter;
     diffuseColor.rgb=diffuse*zdLeather*(.338+1.234*zdSample.b)*(1.-.131*zdWing);
     roughnessFactor=mix(.88,clamp(zdSample.a+.012+.122*zdWing,.232,.62),zdOuter);
    }
   `)
   .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nvec3 zdN=normal;')
   .replace('#include <clearcoat_normal_fragment_begin>',relief+`
    if(zdMask>.5) normal=zdNormal;
    #include <clearcoat_normal_fragment_begin>
   `)
   .replace('#include <opaque_fragment>',`
    if(zdMask>.5) outgoingLight=totalDiffuse+totalSpecular*zdOuter*(1.-.16*zdWing)+totalEmissiveRadiance;
    #include <opaque_fragment>
   `)
 }
 return mat
}
const done=new WeakSet()
export function refineDetail(actor){
 if(done.has(actor))return actor
 const head=actor.root.getObjectByName('独角')
 const wet=head.children.find(m=>m.isMesh&&m.material.name==='wet')
 const horns=[]
 head.traverse(m=>{if(m.isMesh&&m.material.name==='horn')horns.push(m)})
 if(!wet||horns.length!==2)throw Error('Expected Zheng nose and both horn states')
 wet.material=nostrils(wet)
 const material=keratin(horns[0].material)
 for(const m of horns)m.material=material
 done.add(actor)
 return actor
}
