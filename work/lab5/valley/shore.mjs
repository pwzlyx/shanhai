// 洄水滩 · shingle and weathered stone, V10 ground pass extension.
// Retain the original wet/dry lookup, footfall ripples, parallax, daylight
// contacts and bank geometry. Data is local and synchronous in WebGL and QA.
import * as T from 'three'
import {tile} from './tile.mjs'

function bedrock(){
 const raw=atob(tile)
 if(raw.length!==512*512*4)throw Error('Unexpected valley material tile size')
 const bytes=new Uint8Array(raw.length)
 for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i)
 const t=new T.DataTexture(bytes,512,512,T.RGBAFormat)
 t.name='洄水滩 · 薄岩与石屑 / slope XY, linear Y, roughness'
 t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
 t.anisotropy=4;t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true
 return t
}

const sediment=`
 // The larger strata follow the old bed. Rotate the secondary tile into
 // the wash direction and drift it slowly with the valley's elevation.
 float shelfStrength=shoreMix*(1.-smoothstep(9.,29.,length(bedCoord)));
 mat2 shoreAxis=mat2(.8,-.6,.6,.8);
 vec2 bedWarp=.047*(broad.gr-.5)+.012*(dust.rg-.5);
 vec2 slabPoint=bedCoord+bedWarp+.021*parallax*ridge;
 vec4 ledge=texture2D(shoreStone,toStone*slabPoint*.38);
 vec4 runoff=texture2D(shoreStone,shoreAxis*slabPoint*.814+vec2(.32,.13));
 vec4 silica=texture2D(shoreStone,toShingle*bedCoord*2.22+.008*(fine.rg-.5));
 float sedimentMix=smoothstep(.21,.78,.59*slabMask+.42*dust.a+.24*(ledge.b-runoff.b));
 float mineralY=mix(runoff.b,ledge.b,sedimentMix);
 float mineralR=mix(runoff.a,ledge.a,sedimentMix);
 vec2 mineralSlope=mix((runoff.rg-.5)*shoreAxis,(ledge.rg-.5)*toStone,sedimentMix);
 vec2 sandSlope=(silica.rg-.5)*toShingle;
 float fissure=1.-smoothstep(.066,.303,mineralY);
 float sedimentHigh=smoothstep(.26,.66,mineralY+.12*(silica.b-.35));
 // Micro-islands and dark, silt-filled pockets interrupt the flat film
 // in shallow water. The V10 water table still controls inundation.
 float shallowWater=pond*(1.-depth);
 float crowns=smoothstep(.34,.615,.57*shingle.a+.29*grain.a+.36*mineralY+.23*ridge);
 float exposedWet=1.-pond+shallowWater*crowns;
 float glacial=smoothstep(.24,.89,broad.b*.69+dust.a*.39-.16*mineralR);
 vec3 weather=mix(vec3(.74,.657,.556),vec3(.81,.892,.954),glacial);
 float slateTone=clamp(.93+1.16*(mineralY-.35)+.24*(silica.b-.35),.43,1.35);
 float clayTint=smoothstep(.27,.56,bed.g+.16*(dust.a-.5));
 vec3 shoalBase=earth*weather*slateTone;
 shoalBase*=1.-.42*fissure-.28*depth;
 shoalBase*=mix(vec3(1.),vec3(.96,1.02,.87),clayTint*exposedWet);
 shoalBase+=vec3(.029,.026,.02)*sedimentHigh*exposedWet*(1.-.91*moss);
 float mica=smoothstep(.53,.72,silica.b+.084*(grain.a-.32));
 shoalBase+=vec3(.022,.021,.016)*mica*exposedWet;
 diffuseColor.rgb=mix(diffuseColor.rgb,shoalBase*bed.a,shelfStrength);
 float irregular=clamp(.86*mineralR+.21*silica.a,.19,.95);
 float gritBed=mix(.35+.62*irregular,.18+.42*irregular,wet);
 float glazed=clamp(.226+.074*irregular+.097*crowns-.032*depth,.20,.41);
 float shoreRough=mix(glazed,gritBed,exposedWet);
 roughBed=mix(roughBed,clamp(shoreRough+.079*fissure,.217,.947),shelfStrength);
`
const micro=`
 // Keep the optical normal of deeper pools distinct from the stone beneath.
 // Coarser waves survive as the material mips fade at grazing incidence.
 vec2 fractureN=mineralSlope*mix(2.32,3.28,slabMask);
 vec2 siltN=sandSlope*(.64+.64*gravel);
 vec2 baseN=rockNormal*.77+fractureN+siltN;
 vec2 skimN=waves*1.91+(.33+.33*(1.-depth))*mineralSlope;
 vec2 slope=mix(mix(rockNormal,waves,pond),mix(skimN,baseN,exposedWet),shelfStrength);
`
const luster=`
 // Avoid adding the sky twice over the shallow sunlit edge. In shade the
 // view-dependent glancing reflection survives, with damp stone below.
 float sheen=materialShine*mix(.68,.31,exposedWet)*(1.-.43*fissure*(1.-pond));
 float scattering=clamp(.055+.26*(1.-roughnessFactor)*(.68+.32*pond),.05,.32);
 scattering*=mix(.86,.285,pond);
 float glint=mix(glintRollOff*(.83-.43*pond),scattering/(scattering+peak),shelfStrength);
 outgoingLight-=sunSpec*(1.-glint);
 outgoingLight*=mix(.72+.28*cavity,1.,pond);
 vec3 overcast=mix(reflectedSky,reflectedSky*vec3(.48,.56,.602),shelfStrength);
 outgoingLight=mix(outgoingLight,overcast,mix(materialShine,sheen,shelfStrength)*fresnel);
`
const installed=new WeakMap()
export function refineShore(scene,land){
 const m=land.field?.material
 if(!m?.isMeshStandardMaterial||!land.water?.bedData)throw Error('Expected V10 alluvium material')
 if(installed.has(m))return installed.get(m)
 const base=m.onBeforeCompile,key=m.customProgramCacheKey()
 const channel={value:bedrock()},gain={value:1}
 m.customProgramCacheKey=()=>key+'|shore-stone-5'
 m.onBeforeCompile=function(s,renderer){
  base.call(this,s,renderer)
  s.uniforms.shoreStone=channel;s.uniforms.shoreMix=gain
  let f=s.fragmentShader
  const ground='float roughnessFactor=roughBed;'
  const normal='vec2 slope=mix(rockNormal,waves,pond);'
  const reflection=/outgoingLight-=sunSpec\*\(1\.-glintRollOff[\s\S]*?outgoingLight=mix\(outgoingLight,reflectedSky,materialShine\*fresnel\);/
  if(!f.includes(ground)||!f.includes(normal)||!reflection.test(f))throw Error('Ground shader contract changed')
  f=f.replace(ground,sediment+'\n'+ground).replace(normal,micro).replace(reflection,luster)
  s.fragmentShader='uniform sampler2D shoreStone; uniform float shoreMix;\n'+f
 }
 m.needsUpdate=true
 const control={setActive(on){gain.value=+!!on},get active(){return !!gain.value}}
 installed.set(m,control)
 return control
}
