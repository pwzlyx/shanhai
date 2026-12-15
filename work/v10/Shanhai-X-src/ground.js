// Eroded shale and alluvium. Textures are regenerated deterministically with no image files.
import * as T from 'three'
const {PI,min,max,abs,sqrt,cos,sin,floor}=Math, TAU=2*PI
const sat=n=>min(1,max(0,n)),mix=(a,b,x)=>a+(b-a)*x,smooth=x=>x*x*(3-2*x)
function makeNoise(rng) {
 const tab=Float32Array.from({length:256*256},rng)
 function n(x,y,mask=255){
  const a=floor(x),b=floor(y),f=smooth(x-a),g=smooth(y-b),i=a&mask,j=(a+1)&mask,k=(b&mask)<<8,l=((b+1)&mask)<<8
  return mix(mix(tab[i+k],tab[j+k],f),mix(tab[i+l],tab[j+l],f),g)
 }
 return n
}
function texture(arr,n){
 const t=new T.DataTexture(arr,n,n,T.RGBAFormat)
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=6;t.needsUpdate=true
 return t
}
// Pack a tile's horizontal normal, occluded reflectance and elevation into RGBA.
// The same surface feeds the parallax, shading, waterline and crevice masks.
function relief(size,height,tone,scale) {
 const out=new Uint8Array(4*size*size),mask=size-1
 for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
  const i=y*size+x,left=(x-1)&mask,right=(x+1)&mask,up=((y-1)&mask)*size,down=((y+1)&mask)*size
  const dx=(height[y*size+left]-height[y*size+right])*scale
  const dz=(height[up+x]-height[down+x])*scale
  const norm=.5/sqrt(dx*dx+dz*dz+1)
  let cavity=0
  for(let r=2;r<=32;r*=4){
   const a=height[y*size+((x-r)&mask)],b=height[y*size+((x+r)&mask)]
   const c=height[x+size*((y-r)&mask)],d=height[x+size*((y+r)&mask)]
   cavity+=max(-.08,min(.62,(a+b+c+d-height[i]*4)*scale/(r*2)))
  }
  out[i*4]=255*(.5+dx*norm)
  out[i*4+1]=255*(.5+dz*norm)
  out[i*4+2]=255*sat(tone[i]*max(.14,1.-cavity*.58))
  out[i*4+3]=255*sat(height[i])
 }
 return texture(out,size)
}
function geology(noise){
 // Private stream so that changing tile resolution never shuffles the scene.
 let seed=7391291
 const ran=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
 const size=1024,count=size*size
 const sH=new Float32Array(count),sB=new Float32Array(count)
 const gH=new Float32Array(count),gB=new Float32Array(count)
 const jointSize=size/2
 const rockH=new Float32Array(jointSize*jointSize),rockB=new Float32Array(rockH.length)
 const warp=new Uint8Array(4*512*512)
 // Difference between the first two cell boundaries makes a flaking joint.
 const cells=Float32Array.from({length:128*128*3},ran)
 let mineral=0
 function joint(u,v,maskX,maskY,shift){
  const a=floor(u),b=floor(v)
  let d1=9,d2=9,id=0
  for(let y=b-1;y<=b+1;y++)for(let x=a-1;x<=a+1;x++){
   // Lookup in the sheared unit tile. Carry the horizontal wrap into
   // the vertical index so elongated strata have different flake outlines.
   const k=((x&maskX)+(((y-floor(x/(maskX+1))*shift)&maskY)<<7))*3
   const dx=x+.08+cells[k]*.84-u,dz=y+.08+cells[k+1]*.84-v
   const d=dx*dx+dz*dz
   if(d<d1){d2=d1;d1=d;id=k}
   else if(d<d2)d2=d
  }
  mineral=cells[id+2]
  return sqrt(d2)-sqrt(d1)
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=x+size*y,u=x/size,v=y/size
  const a=noise(u*4,v*4,3)-.5,b=noise(v*8,u*8,7)-.5
  const c=noise(u*16,v*16,15)-.5,d=noise(u*32,v*32,31)-.5
  const e=noise(v*64,u*64,63)-.5,f=noise(u*128,v*128,127)-.5
  const g=noise(u*256,v*256)-.5,p=ran()-.5
  const grit=.31*e+.48*f+.65*g+.58*p
  const wu=u+.033*b+.012*c+.005*e+.0015*g
  const wv=v+.026*a+.013*c-.009*d+.003*f+.0012*g
  const j=joint(wu*4,wv*16+wu*8,3,15,8),rock=mineral
  const k=joint(wu*8,wv*16+wu*8,7,15,8),chip=mineral
  const depth=.024+.013*b+.012*c+.010*e+.006*g
  const fractured=smooth(sat(.38+1.35*b+1.14*d+.64*f))
  const seam=sat(1-j/depth),bevel=sat(1-j/(depth*3.9))
  const flaw=sat(1-k/.071)*fractured
  const bed=noise(16*wu,wv*128+64*wu,15)-.5
  const bands=sin((wv*44+wu*20+bed*.24+c*1.12)*TAU)
  const terrace=smooth(sat(bands*1.62+.53))
  const vein=sat(1-abs(d+.8*c+.42*a+.27*f+.2*g)*20)*sat(2.3*c+.54)
  const shale=.49+a*.21+b*.114+c*.088+(rock-.5)*.216+chip*fractured*.088
  const erosion=seam*.077+bevel*.079+flaw*.072
  sH[i]=shale-erosion+terrace*.024+bed*.038+d*.061+grit*.021
  sB[i]=(.438+rock*.153+chip*.112*fractured+a*.19-b*.13+d*.14+bed*.15+terrace*.052+grit*.18+vein*.24)
       *(1-.33*seam-.245*flaw)*(1.-.32*bevel)
  gH[i]=.183+a*.105+b*.136+c*.101+d*.053+e*.039+f*.022+grit*.016
  gB[i]=.405+a*.095-b*.11+c*.18+d*.087+grit*.225
  if(((y|x)&1)===0){
   const m=(x/2+y*256)*4
   // Separate weathered blocks and broken cleavage. A soft local field
   // switches fractures on and off before baking depth, occlusion and
   // normals together. The ground tiles and their random stream stay intact.
   const edge=joint(8*(wu+.014*d),8*(wv+.017*c),7,7,0),mass=mineral
   const weak=smooth(sat(.42+1.38*b-1.64*c+.8*e))
   const pit=sat(1-edge/(.018+.084*weak))*(.4+.6*weak)
   const worn=sat(1-edge/.18)*weak
   const plate=sat(1-j/.073)*smooth(sat(.21+1.7*c-1.2*f))
   const lamina=smooth(sat(.54+3.2*(bed+.17*c)))
   const crust=sat((chip-.51)*2.5+1.2*d-.6*c)
   rockH[m/4]=.38+.19*mass+.12*a+.09*b+.073*d+.027*lamina+.022*grit
     +.036*crust-.17*pit-.081*worn-.074*plate
   rockB[m/4]=(.43+.19*mass+.21*a-.13*b+.16*d+.06*lamina+.071*crust+.09*grit)
     *(1-.72*pit)*(1-.45*worn)*(1-.54*plate)
   warp[m]=255*sat(.5+.71*a+.54*c+.21*d+.17*e+.12*g)
   warp[m+1]=255*sat(.5+.76*b-.42*c+.26*d+.19*f+.09*g)
   warp[m+2]=255*sat(.5+b*.2+d*.21+e*.43+f*.39+g*.55+p*.4)
   warp[m+3]=255*sat(.5+.42*a-.54*b+d*.64+f*.26+g*.28)
  }
 }
 // Random river shingle. Rounded, chipped and sand-filled pieces of three
 // different size classes settle into each other before normals are baked.
 function deposit(amount,lo,hi,heightScale){
  for(let j=0;j<amount;j++){
   const x=ran()*size,y=ran()*size
   // A lee of fine silt divides coarse bars into islands. The smaller
   // grains follow the same flow but accumulate in the sheltered gaps.
   const bar=noise(x/256+noise(x/128,y/128,7),y/64+x/256,3)
   if(ran()>(lo<2?.98:lo<6?.71:.44)+.95*(bar-.5))continue
   const radius=lo+(hi-lo)*ran()**2
   const phi=ran()*TAU,width=.39+.59*ran()
   const a=cos(phi)/radius,b=sin(phi)/radius
   const luminosity=.326+.4*ran(),flat=.48+.51*ran()
   const h=min(.68,radius*.025*heightScale)*(.73+.41*ran())
   const base=gH[floor(y)*size+floor(x)]*.76+.026
   const tilt=ran()*.55-.275,cut=ran()*.59+.57
   for(let yy=floor(y-radius);yy<=y+radius;yy++)for(let xx=floor(x-radius);xx<=x+radius;xx++){
    const dx=xx-x,dy=yy-y,k=(xx&1023)+((yy&1023)<<10)
    const u=dx*a+dy*b,v=(dy*a-dx*b)/width
    const rim=1.-max(u*u+v*v,(u*.72+v*.67)/cut)
    if(rim<=0)continue
    const profile=min(flat+u*tilt,sqrt(rim))+(gB[k]-.41)*.23
    const target=base+h*profile
    if(gH[k]>=target)continue
    const occlusion=smooth(sat(rim*3))
    gB[k]=max(.12,luminosity*(.52+.48*occlusion)+gB[k]*.44-.18+u*.06)
    gH[k]=target
   }
  }
 }
 deposit(21200,1.2,5.4,1.02)
 deposit(3350,3.2,13.6,.92)
 deposit(469,8.,29.,.79)
 return {
  rockData:{value:relief(jointSize,rockH,rockB,5.8)},
  shaleData:{value:relief(size,sH,sB,6.45)},
  gravelData:{value:relief(size,gH,gB,4.93)},
  warpData:{value:texture(warp,512)}
 }
}
const common=`
uniform float passTime;
uniform vec4 wake[6];
uniform sampler2D shaleData;
uniform sampler2D gravelData;
uniform sampler2D warpData;
uniform sampler2D bedData;
uniform sampler2D reflector;
uniform mat4 mirrorVP;
uniform float reflectionGain;
varying vec3 bedP;
// World-space impulses deposited at actual contacts. Evaluate only
// the annulus as it travels across the puddle, never at an idle actor.
vec2 stepWave(vec2 p,vec4 strike){
 float age=passTime-strike.z;
 if(strike.w==0.||age<0.||age>.95)return vec2(0.);
 vec2 radial=p-strike.xy;
 float dist=length(radial);
 float front=dist-(.066+age*1.59);
 if(front>.09||front<-.49)return vec2(0.);
 float envelope=(1.-smoothstep(.08,.95,age))*
   (1.-smoothstep(.0,.29,abs(front+.115)))*smoothstep(.0,.055,age);
 return radial/max(dist,.08)*sin(front*41.)*(strike.w*envelope);
}
`
const pigment=`
vec2 bedCoord=bedP.xz;
vec3 groundToEye=normalize(cameraPosition-bedP);
vec4 bed=texture2D(bedData,bedCoord/56.+.5);
vec4 broad=texture2D(warpData,bedCoord*.071);
vec4 dust=texture2D(warpData,bedCoord*.376);
vec4 fine=texture2D(warpData,bedCoord*1.29);
float strata=smoothstep(.392,.645,bed.b+.405*(broad.a-.5)+.34*(dust.g-.5));
float elevation=bed.r+.093*(broad.r-.5)+.048*(dust.g-.5);
mat2 toStone=mat2(.966,.259,-.259,.966);
mat2 toShingle=mat2(.666,.746,-.746,.666);
vec2 sUV=toStone*bedCoord*.167+.061*(broad.rg-.5);
vec2 gUV=toShingle*bedCoord*.296+.077*(broad.gr-.5);
vec4 grain=texture2D(gravelData,mat2(.59,-.81,.81,.59)*bedCoord*.638,-.29);
vec4 slab=texture2D(shaleData,sUV);
vec4 shingle=texture2D(gravelData,gUV);
// Relief is limited to a few centimetres and fades at grazing angles.
float oblique=smoothstep(.086,.31,groundToEye.y)*smoothstep(.307,.426,elevation);
vec2 parallax=groundToEye.xz*(oblique/max(.25,groundToEye.y));
vec2 sDelta=toStone*parallax*.0105;
vec2 gDelta=toShingle*parallax*.0096;
vec2 dSx=dFdx(sUV)*.762,dSy=dFdy(sUV)*.762;
vec2 dGx=dFdx(gUV)*.775,dGy=dFdy(gUV)*.775;
vec2 sDepth=vec2(slab.a-.49,shingle.a-.33);
vec4 sHit=textureGrad(shaleData,sUV+sDelta*sDepth.x,dSx,dSy);
vec4 gHit=textureGrad(gravelData,gUV+gDelta*sDepth.y,dGx,dGy);
sDepth=mix(sDepth,vec2(sHit.a-.49,gHit.a-.33),.61);
slab=textureGrad(shaleData,sUV+sDelta*sDepth.x,dSx,dSy);
shingle=textureGrad(gravelData,gUV+gDelta*sDepth.y,dGx,dGy);
// A shallow fill model lets finer sediment rise around the jointed
// rock. Blend height first, then roughness and colour at those boundaries.
float slabMask=smoothstep(.34,.66,strata+.92*(slab.a-.52)-.45*(shingle.a-.27));
float gravel=smoothstep(.21,.36,shingle.a+.064*(dust.r-.5));
float pockets=smoothstep(.476,.69,dust.r+.51*(fine.r-.5)-.76*(slab.a-.54));
float grains=smoothstep(.245,.413,grain.a)*mix(.75,pockets,slabMask);
float pebbles=mix(mix(shingle.b,slab.b,slabMask),grain.b,grains);
float ridge=mix(shingle.a-.215,slab.a-.52,slabMask);
elevation+=mix(.097,.179,smoothstep(.307,.445,elevation))*ridge+.022*(fine.b-.5);
float bankAA=clamp(fwidth(elevation)*.58,.008,.038);
float pond=1.-smoothstep(.377-bankAA,.377+bankAA,elevation);
float wet=1.-smoothstep(.392,.59,elevation);
float depth=1.-smoothstep(.17,.39,elevation);
float tide=smoothstep(.372,.403,elevation)*(1.-smoothstep(.403,.45,elevation));
float moss=smoothstep(.407,.619,bed.g+.51*(broad.g-.5)+.395*(dust.a-.5)+.44*(fine.g-.5)-.29*ridge)*(1.-.71*wet);
float lichen=smoothstep(.598,.71,fine.a+.21*(fine.b-.5)+.43*(dust.b-.5))*slabMask*(1.-wet)*smoothstep(.39,.57,bed.g+broad.g*.36);
// Warm ochre in the mud, charcoal quartzite pebbles, cool grey exposed
// sheets. Saturation changes with the water table rather than tint noise.
vec3 soil=mix(vec3(.064,.041,.024),vec3(.146,.102,.064),dust.r*.34+.66*broad.g);
vec3 flint=mix(vec3(.041,.044,.046),vec3(.125,.112,.088),smoothstep(.27,.74,shingle.b));
vec3 slate=mix(vec3(.069,.078,.084),vec3(.131,.112,.091),broad.a);
slate=mix(slate,vec3(.149,.128,.088),smoothstep(.60,.79,dust.r)*.61);
vec3 earth=mix(mix(soil,flint,gravel),slate,slabMask);
earth=mix(earth,mix(vec3(.036,.047,.014),vec3(.121,.145,.043),fine.b),moss);
earth=mix(earth,vec3(.156,.128,.098)*(.38+grain.b),grains);
earth=mix(earth,vec3(.15,.153,.11),lichen*.55);
float cavity=smoothstep(.075,.429,pebbles);
float value=pebbles*(.97+.78*pebbles);
earth*=(value+.219)*(.69+.40*cavity);
earth*=.852+.49*(dust.a-.5)+.78*(fine.b-.5)+.44*broad.g;
earth*=1.-wet*.324-tide*.126;
earth=mix(earth,vec3(.017,.035,.033)+earth*.48,depth*.95);
diffuseColor.rgb=earth*bed.a;
float roughBed=mix(.887-.20*pebbles+.13*moss,.354+.20*(1.-cavity)+.147*(1.-pebbles),wet);
roughBed=mix(clamp(roughBed+.18*(fine.b-.5)-.065*tide,.27,.97),.164,pond);
`
const normals=`
vec2 strataN=(slab.rg-.5)*toStone;
vec2 shingleN=(shingle.rg-.5)*toShingle;
vec2 rockNormal=mix(shingleN*1.99,strataN*1.85,slabMask)+(fine.rg-.5)*.311+(dust.gb-.5)*.11;
rockNormal=mix(rockNormal,(grain.rg-.5)*mat2(.59,-.81,.81,.59)*1.8,grains*.82);
// Conflicting wave directions and amplitudes keep the rain pool calm
// between footfalls. The shoreline blends continuously into the mud.
vec4 waveA=texture2D(warpData,bedCoord*vec2(.206,.45)+vec2(.018,-.014)*passTime);
vec4 waveB=texture2D(warpData,bedCoord.yx*vec2(.51,.35)+vec2(.012,.022)*passTime);
vec2 waves=(waveA.rg-.5)*vec2(.041,.066)+(waveB.gr-.5)*vec2(.019,.032);
if(pond>.0){
 for(int j=0;j<6;j++)waves+=.047*stepWave(bedCoord,wake[j]);
}
vec2 slope=mix(rockNormal,waves,pond);
vec3 surfaceN=normalize(vec3(slope.x,1.,slope.y));
// Broaden highlights where the normal texture is minified.
roughnessFactor=min(.99,roughnessFactor+min(.115,.23*length(fwidth(surfaceN))));
normal=normalize(mat3(viewMatrix)*surfaceN);
`
const spec=`
vec3 reflection=reflect(-groundToEye,surfaceN);
float skySharp=clamp(reflection.y,0.,1.);
float fresnel=.027+.973*pow(1.-clamp(dot(surfaceN,groundToEye),0.,1.),4.33);
vec2 skyUV=reflection.xz*1.65;
vec4 canopyPatch=texture2D(warpData,skyUV*.29);
float horizonSlope=.07+.14*canopyPatch.a+.071*canopyPatch.b+.041*sin(17.*reflection.x+7.*reflection.z);
float canopy=smoothstep(-.035,.052,skySharp-horizonSlope);
float fineLeaf=smoothstep(.34,.62,texture2D(warpData,skyUV+vec2(.12,0.)).a);
canopy*=.51+.53*fineLeaf;
vec3 reflectedSky=mix(vec3(.047,.061,.056),vec3(.49,.623,.708),canopy);
float flare=max(0.,dot(reflection,normalize(vec3(-.30,.32,-1.))));
reflectedSky+=vec3(1.,.83,.59)*(.62*pow(flare,19.)+.79*pow(flare,76.));
vec4 mirrorPoint=mirrorVP*vec4(bedP,1.);
vec2 mirrorUV=mirrorPoint.xy/max(.0001,mirrorPoint.w)*.5+.5;
vec3 eyeSlope=mat3(viewMatrix)*vec3(waves.x,0.,waves.y);
vec2 warpUV=mirrorUV+vec2(eyeSlope.x*.35,eyeSlope.z*.65)+.028*(1.-pond)*rockNormal;
vec2 edge=min(warpUV,1.-warpUV);
float mirrorWeight=reflectionGain*smoothstep(.0,.027,min(edge.x,edge.y))*step(.001,mirrorPoint.w);
vec3 mirrorColor=texture2D(reflector,clamp(warpUV,.001,.999)).rgb;
reflectedSky=mix(reflectedSky,mirrorColor,mirrorWeight);
float materialShine=(.042+.323*wet+.635*pond)*(1.-.87*moss)*bed.a*mix(cavity,1.,pond);
// The sun reflected across the pool should not turn the entire
// foreground into a white disc on the fallback 8-bit render target.
vec3 sunSpec=reflectedLight.directSpecular;
float peak=max(sunSpec.r,max(sunSpec.g,sunSpec.b));
float glintRollOff=mix(.12,1.,bed.a)/(1.+peak*(1.06-.43*pond));
outgoingLight-=sunSpec*(1.-glintRollOff*(.83-.43*pond));
outgoingLight*=mix(.72+.28*cavity,1.,pond);
outgoingLight=mix(outgoingLight,reflectedSky,materialShine*fresnel);
`
function groundShader(mat,uniforms){
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,uniforms)
  s.vertexShader='varying vec3 bedP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bedP=position;')
  s.fragmentShader=common+s.fragmentShader
    .replace('#include <map_fragment>',pigment)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughBed;')
    .replace('#include <normal_fragment_maps>',normals)
    .replace('#include <opaque_fragment>',spec+'\n#include <opaque_fragment>')
 }
}
export function makeGround(scene){
 let seed=247145
 const rng=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
 const rr=(a,b)=>a+(b-a)*rng(),n=makeNoise(rng),clk={value:0}
 const textureN=1024,tw=textureN/56,bed=new Uint8Array(textureN*textureN*4)
 function altitude(x,z){
  const channel=abs(x*.423+z*.66-1.7+sin(x*.39+3)*1.76+sin(z*.84)*.58)
  const t=n(.147*x+4.17,z*.194+10.31)*.48+n(.393*x+.48,.544*z+6.7)*.31+n(1.1*x+7.13,.95*z)*.13+n(2.9*x,2.9*z)*.06+n(6.3*x,6.3*z)*.02
  return sat(.116+t*.924-.238*max(0,1-channel*.267))
 }
 function flora(x,z){
  return sat(.49*n(.17*x-4.5,z*.233+5.27)+.31*n(x*.37,z*.427)+.2*n(2*x,2*z)+.19*sat((sqrt(x*x+z*z)-13)*.2)-.099)
 }
 // Along the NW bank, u follows the strike and d runs inland. Cut two
 // connected pools into the old bed, with a dry spit between their mouths.
 // Keep the old scatter stream intact outside this reach.
 const ax=cos(.653),az=sin(.653)
 function inlet(x,z){
  if(x>-1||z>2||x*x+z*z<14*14)return 0
  const u=ax*x-az*z
  if(u< -18||u>11)return 0
  const d=-az*x-ax*z+.021*u*u
  const bend=d+.46*sin(u*.72)+.27*sin(u*1.61)+.89*(n(x*.81,z*.72)-.5)
  const pool=(s,w,h)=>((u-s)/w)**2+((bend-18.96)/h)**2
  return smooth(sat(1.51-1.43*min(pool(2,8.3,4.34),pool(-11,6.31,2.57))))
 }
 for(let j=0;j<textureN;j++)for(let i=0;i<textureN;i++){
  const id=(j*textureN+i)*4,x=i/tw-28,z=j/tw-28
  const bedHeight=altitude(x,z)
  bed[id]=255*mix(bedHeight,min(.231,bedHeight),inlet(x,z))
  bed[id+1]=255*flora(x,z)
  // Exposure of the strata runs across the channel. At metre
  // scale its direction is shared by the scree and moss pockets.
  const along=.78*x-.63*z,across=.63*x+.78*z
  bed[id+2]=255*(.56*n(.12*along+1.27,.172*across+4.112)+.44*n(along*.31,across*.87))
  bed[id+3]=255
 }
 function stamp(x,z,r,intensity){
  const tx=(x+28)*tw,tz=(z+28)*tw,s=max(1,r*tw)
  for(let i=max(0,floor(tx-s));i<=min(textureN-1,tx+s);i++)for(let j=max(0,floor(tz-s));j<=min(textureN-1,tz+s);j++){
   let k=sat(1-((i-tx)**2+(j-tz)**2)/(s*s));if(k>0)bed[4*(j*textureN+i)+3]*=(1-k*k*intensity)
  }
 }
 // Shared event buffer, independent of either skeleton. Ring amplitudes
 // are zero until the first contact. Resetting cannot replay old contacts.
 const wake=Array.from({length:6},()=>new T.Vector4(0,0,0,0))
 let nextWake=0
 function clear(){
  nextWake=0
  for(const impulse of wake)impulse.w=0
 }
 // Foot contacts use the same water table and world-locked warp as
 // the shader. Exclude single grains and view-dependent parallax so
 // their highlights can't flip a wet footstep dry as the camera pans.
 function texel(texture,u,v,channel){
  const {data,width}=texture.image,mask=width-1
  const x=u*width-.5,y=v*width-.5,i=floor(x),j=floor(y)
  const i0=((i&mask)<<2)+channel,i1=(((i+1)&mask)<<2)+channel
  const j0=(j&mask)*width*4,j1=((j+1)&mask)*width*4
  return mix(mix(data[j0+i0],data[j0+i1],x-i),mix(data[j1+i0],data[j1+i1],x-i),y-j)/255
 }
 function submerged(x,z){
  if(abs(x)>28||abs(z)>28)return false
  const broad=texel(U.warpData.value,x*.071,z*.071,0)-.5
  const dust=texel(U.warpData.value,x*.376,z*.376,1)-.5
  return texel(U.bedData.value,x/56+.5,z/56+.5,0)+.093*broad+.048*dust<.377
 }
 function disturb(x,z,power=1){
  if(!Number.isFinite(x+z+power)||power<=0)return
  wake[nextWake].set(x,z,clk.value,min(2,power))
  nextWake=(nextWake+1)%wake.length
 }
 const U={passTime:clk,wake:{value:wake},...geology(n),reflector:{value:null},mirrorVP:{value:new T.Matrix4()},reflectionGain:{value:0},bedData:{value:texture(bed,textureN)}}
 const water={...U,clear,submerged,disturb}
 const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.64,metalness:.01})
 groundShader(mat,U)
 const field=new T.Mesh(new T.PlaneGeometry(96,96).rotateX(-PI/2),mat)
 field.receiveShadow=true;field.name='洄水滩';field.userData.water=water;scene.add(field)
 seed=1639319593 // Stable scatter stream independent of texture resolution.
 const meshData=()=>({pts:[],c:[],index:[]})
 const rocks=meshData(),leaves=meshData(),grass=meshData()
 function v(m,x,y,z,c,k=1){
  m.pts.push(x,y,z);m.c.push(c.r*k,c.g*k,c.b*k);return m.pts.length/3-1
 }
 function tri(m,i,j,k){m.index.push(i,j,k)}
 function rect(m,a,b,c,d){m.index.push(a,b,d,b,c,d)}
 const palette=(xs)=>xs.map(x=>new T.Color(x))
 const pick=xs=>xs[floor(rng()*xs.length)]
 const shale=palette([0x484441,0x423d3b,0x29292a,0x59514c,0x685b4f,0x534f48,0x6d6860,0x403d39,0x504c48,0x4f4339])
 function boulder(x,z,r,a){
  const c=pick(shale),s=sin(a),u=cos(a),w=rr(.40,.93)*r
  const h=rr(.20,.49)*r,m=r<.038?4:r<.125?6:r<.26?8:10
  const broad=r>.097,cut=rr(.69,.99),tile=rr(-.34,.34)
  const center=v(rocks,x+rr(-.12,.12)*r,h,z+rr(-.12,.12)*w,c,1.04)
  for(let i=0;i<m;i++){
   const angle=TAU*(i+rr(-.14,.14))/m
   const rx=r*min(cut,cos(angle))*rr(.87,1.09),rz=w*sin(angle)*rr(.84,1.12)
   const dx=u*rx+s*rz,dz=u*rz-s*rx,lip=1+tile*rx/r
   v(rocks,x+dx,-.14*h,z+dz,c,.34)
   if(broad)v(rocks,x+dx*.945,h*.43*lip,z+dz*.945,c,.63)
   const flat=rr(.51,.76)
   v(rocks,x+dx*flat,h*rr(.71,.94)*lip,z+dz*flat,c,rr(.85,1.035))
   const count=broad?3:2
   let k=center+1+count*i,j=center+1+count*((i+1)%m)
   for(let ring=0;ring<count-1;ring++,k++,j++)rect(rocks,k,k+1,j+1,j)
   tri(rocks,k,center,j)
  }
  stamp(x,z,r*1.77,.74)
  stamp(x+.35*r,z+1.06*r,r*1.49,.44)
 }
 // Gravel bars accumulate in short streaks along the flow. Larger
 // outcrops remain outside the playable footprint.
 for(let i=0;i<1390;i++){
  const a=rng()*TAU,r=sqrt(rng())*22.8,x=cos(a)*r,z=sin(a)*r
  const bank=altitude(x,z)
  if(bank<.345||rng()>(bank<.51?.92:.48))continue
  const flow=.57+.36*(n(x*.17,z*.22)-.5)
  const width=r>18?rr(.09,.67):.031+.128*rng()**1.86
  boulder(x,z,width,flow+rr(-.76,.76))
  const count=r>18?2:2+floor(rng()*4)
  for(let j=0;j<count;j++){
   const d=width*rr(-4.5,4.5),f=width*rr(-1.31,1.31)
   const bx=x+d*cos(flow)+f*sin(flow),bz=z-d*sin(flow)+f*cos(flow)
   boulder(bx,bz,min(bx*bx+bz*bz<18*18?.14:width,width*rr(.19,.57)),flow+rr(-1.1,1.1))
  }
 }
 const bark=palette([0x47362a,0x403126,0x32251e,0x674831]),maple=palette([0x714125,0x863629,0x8b502e,0x653221,0x7f652f,0xb4782c,0x9d5124,0x4e2f1d,0x503522])
 function twig(x,z,l,a,r,branch=false){
  let forkX,forkZ
  const c=pick(bark),i=rocks.pts.length/3
  for(let j=0;j<3;j++){
   const b=a+rr(-.22,.22),rx=x+l*j*.5*cos(b),rz=z+l*j*.5*sin(b)
   const rad=r*(1-j*.34),y=j===1?.002:-.001
   v(rocks,rx+rad*sin(a),y,rz-rad*cos(a),c,.45)
   v(rocks,rx,y+rad*1.5,rz,c,1.12)
   v(rocks,rx-rad*sin(a),y,rz+rad*cos(a),c,.45)
   if(j>0){const k=i+3*j;rect(rocks,k-3,k-2,k+1,k);rect(rocks,k-2,k-1,k+2,k+1)}
   if(j===1){forkX=rx;forkZ=rz}
   stamp(rx,rz,r*3.1,.32)
  }
  if(!branch)twig(forkX,forkZ,l*.47,a+.72,r*.51,true)
 }
 for(let i=0;i<236;i++){
  const a=rng()*TAU,r=sqrt(rng())*20,x=cos(a)*r,z=sin(a)*r
  if(altitude(x,z)>.376)twig(x,z,rr(.16,.52),rng()*TAU,rr(.005,.019))
 }
 const widths=[.23,.132,.391,.158,.195]
 for(let i=0;i<424;i++){
  const a=rng()*TAU,r=sqrt(rng())*20,x0=cos(a)*r,z0=sin(a)*r
  const pool=altitude(x0,z0)<.363
  if(pool&&rng()>.28)continue
  const spread=rr(.24,1.37),bearing=rr(-1.3,.1)
  const count=2+floor(rng()*8)
  for(let j=0;j<count;j++){
   const along=spread*rr(-1.18,1.18),off=spread*rr(-.48,.48)
   const x=x0+cos(bearing)*along-sin(bearing)*off,z=z0+sin(bearing)*along+cos(bearing)*off
   const l=rr(.062,.152),c=pick(maple)
   const b=bearing+rr(-1.4,1.4)+(rng()<.5?PI:0),u=l*cos(b),w=l*sin(b),y=rr(.001,.003)
   const twist=rr(-.14,.14),tip=rr(.003,.017)
   // Serrated fallen leaves, curled around a light-catching central vein.
   const crown=v(leaves,x+.50*u,y+.10*l+.25*tip,z+.50*w,c,1.43)
   const start=v(leaves,x,y,z,c,.46),end=v(leaves,x+u+w*twist,y+tip,z+w-u*twist,c,.91)
   for(const side of [-1,1]){
    let prev=start
    for(let k=0;k<widths.length;k++){
     const f=.205+k*.128,width=side*widths[k]*(1.+twist)
     const a=x+u*f+w*twist*f*f,d=z+w*f-u*twist*f*f,h=y+tip*f*f
     const edge=v(leaves,a+width*w,h+twist*width*l*.7,d-width*u,c,.66+.16*side)
     if(side>0)tri(leaves,crown,edge,prev)
     else tri(leaves,crown,prev,edge)
     prev=edge
    }
    if(side>0)tri(leaves,crown,end,prev)
    else tri(leaves,crown,prev,end)
   }
   stamp(x+u*.44,z+w*.44,l*.78,.68)
  }
 }
 // Tall individual stalks and feathered, partially transparent seed heads.
 const stems=palette([0x8f7743,0xb6a268,0x9b9754,0x9c9258,0x786637])
 const herb=palette([0x77713c,0x787147,0x857449,0x515639,0x60603a,0x5d6537,0x706531,0x797450])
 const floret=palette([0xe6d4ac,0xcbaf89,0xb68c62,0xf0e3be,0xf0dda7])
 const plumes=meshData();plumes.uv=[]
 function blade(x,z,h,reach,w,angle,color,stem=false){
  const i=grass.pts.length/3,s=cos(angle),t=sin(angle)
  const lean=stem?0:sin(angle*13+x*76)*.33,curve=stem?0:(1+cos(angle*23+z*35))*.157
  // A curled tip, a pale margin and a deep root, lit through the back.
  w*=.88
  v(grass,x-w*t,0,z+w*s,color,.14);v(grass,x+w*t,0,z-w*s,color,.26)
  const u=x+reach*(s*.31-t*lean*.24),b=z+reach*(t*.31+s*lean*.24),r=h*(.65+curve*.51)
  v(grass,u-w*t*.81,r,b+w*s*.81,color,.63)
  v(grass,u+w*t*.81,r+h*.009,b-w*s*.81,color,1.52)
  v(grass,x+reach*(s-t*lean),h*(1.-curve),z+reach*(t+s*lean),color,rr(1.32,1.85))
  rect(grass,i,i+1,i+3,i+2);tri(grass,i+2,i+3,i+4)
 }
 function stalk(x,z,h,a){
  const dx=h*.29*sin(a)+.17*h,dz=h*.25*cos(a),c=pick(stems),g=grass.pts.length/3
  for(let i=0;i<=2;i++){
   const t=i*.5,px=x+dx*t*t,pz=z+dz*t*t
   const e=(1-t*.58)*.008
   v(grass,px-e,t*h,pz-e*.5,c,.37+t);v(grass,px+e,t*h,pz+e*.5,c,.37+t)
   if(i){const k=g+i*2;rect(grass,k-2,k-1,k+1,k)}
  }
  let far=pick(floret),w=.06*h,m=rr(.22,.32)
  for(let i=0;i<2;i++){
   const off=a+i*PI/2,ux=cos(off)*w,uz=sin(off)*w
   const k=plumes.pts.length/3
   for(let q=0;q<3;q++){
    let t=(q-1)*m*.5+.077,px=x+dx*(1+2.7*t)+t*.38*h,pz=z+dz*(1+2.5*t),py=(1+t)*h
    v(plumes,px-ux,py,pz-uz,far,.65+q*.31);v(plumes,px+ux,py,pz+uz,far,.65+q*.31)
    plumes.uv.push(0,q/2,1,q/2)
    if(q){const i=k+2*q;rect(plumes,i-2,i-1,i+1,i)}
   }
  }
 }
 function fern(x,z,s,a){
  const c=pick(herb),u=cos(a),w=sin(a),m=grass
  let last=-1
  for(let i=0;i<10;i++){
   const t=i*.107,r=.6*s*t,px=x+u*r,pz=z+w*r,h=.45*s*sin(t*2.22)
   const idx=v(m,px-w*.006,h,pz+u*.006,c,.37+t)
   v(m,px+w*.006,h,pz-u*.006,c,.37+t)
   if(i>0)rect(m,last,last+1,idx+1,idx)
   last=idx
   for(let side of [-1,1]){
    const l=(1.-t)*s*.13,k=rr(.61,1.24)
    const b=v(m,px,h,pz,c,k*.65)
    v(m,px+l*.67*u-l*.28*side*w,h+.029*s,pz+l*.67*w+l*.28*side*u,c,k)
    v(m,px+l*.71*u-l*side*w,h+.04*s,pz+l*.71*w+l*side*u,c,k*1.42)
    v(m,px+l*.16*u-l*.48*side*w,h+.009*s,pz+l*.16*w+l*.48*side*u,c,k*.73)
    rect(m,b,b+1,b+2,b+3)
   }
  }
 }
 function bloom(x,z,h,a){
  const l=h*.16
  const s=x+l*sin(a),u=z+l*cos(a)
  blade(x,z,h,l,.005,PI/2-a,pick(herb),true)
  // Curved pale ray petals around a single warm disk.
  const petal=new T.Color(0xcabb87),pollen=new T.Color(0xc78c3d)
  const r=min(.026,h*.131),tilt=a*5
  const center=v(grass,s,h+.38*r,u,pollen,1.06)
  for(let k=0;k<6;k++){
   const phi=TAU*k/6+a,dx=r*cos(phi),dz=r*sin(phi)
   const y=h+r*(.33+.42*sin(phi+tilt))
   const start=v(grass,s+dx*.29,h+r*.17,u+dz*.29,pollen,.71)
   v(grass,s+dx*.68-dz*.32,y,u+dz*.68+dx*.32,petal,.81)
   v(grass,s+dx,y+.17*r,u+dz,petal,1.16)
   v(grass,s+dx*.74+dz*.29,y,u+dz*.74-dx*.29,petal,1)
   rect(grass,start,start+1,start+2,start+3)
   tri(grass,center,start,center+1+4*((k+1)%6))
  }
 }
 for(let i=0;i<760;i++){
  const tall=i<95,peripheral=i<456
  const a=rng()*TAU,r=peripheral?rr(15.4,22.3):rr(4,16),x0=r*cos(a),z0=r*sin(a)
  if(altitude(x0,z0)<.405)continue
  if(!peripheral&&flora(x0,z0)<.396)continue
  const bank=inlet(x0,z0)
  const base=(tall?rr(.64,1.17):(peripheral?rr(.19,.54):rr(.126,.333)))*(1-.88*bank)
  const heads=plumes.index.length,blades=grass.index.length,plumeStart=plumes.pts.length,grassStart=grass.pts.length
  if(tall){
   for(let j=0;j<13;j++)stalk(x0+rr(-.26,.26),z0+rr(-.26,.26),base*rr(.61,1.14),rng()*TAU)
  }else if(peripheral&&rng()<.13){
   for(let j=0;j<6;j++)fern(x0,z0,rr(.48,.97),j*TAU/6)
  }else if(rng()<.097){
   for(let j=0;j<6;j++)bloom(x0+rr(-.31,.31),z0+rr(-.31,.31),base*rr(.86,1.32),rng()*TAU)
  }
  if(bank<=.49)stamp(x0,z0,base*.71+.19,.68)
  for(let j=0;j<(peripheral?5:3);j++){
   let x=x0+rr(-.54,.54),z=z0+rr(-.54,.54)
   let c=pick(tall?stems:herb)
   if(bank<=.49)stamp(x,z,.179,.61)
   for(let k=0;k<(tall?13:9);k++){
    let angle=rng()*TAU,scale=base*rr(.46,1.11)
    blade(x+rr(-.066,.066),z+rr(-.066,.066),scale*rr(.41,.96),scale*rr(.19,.83),.006+base*rr(.007,.018),angle,c)
   }
  }
  // Keep the adjacent patches deterministic even when a bank is eroded.
  if(bank>.49){
   plumes.index.length=heads;grass.index.length=blades
   plumes.pts.length=plumes.c.length=plumeStart;plumes.uv.length=plumeStart/3*2
   grass.pts.length=grass.c.length=grassStart
  }
 }
 // Banks of wiry sedge grow from the same damp moss map as the soil.
 for(let j=0;j<392;j++){
  const a=rng()*TAU,r=rr(4.,20.),x0=cos(a)*r,z0=sin(a)*r
  if(flora(x0,z0)<.437||altitude(x0,z0)<.385)continue
  const c=pick(herb),scale=rr(.08,.24)*(r>15?1.6:1.)
  for(let k=0;k<7;k++){
   const x=x0+rr(-.34,.34),z=z0+rr(-.27,.27)
   stamp(x,z,.09+scale*.42,.43)
   for(let i=0;i<9;i++){
    const l=rr(.47,1.29)*scale
    blade(x+rr(-.043,.043),z+rr(-.04,.04),l,l*rr(.26,.94),rr(.004,.011),rng()*TAU,c)
   }
  }
 }
 // A run of broken slate on the outside bend. Its strata share a dip.
 // Give the cut face more sections at the water notch and the split lip,
 // preserving long planar facets between them. All dimensions in metres.
 function carveBank(){
  const savedSeed=seed,bank=meshData()
  seed=963187
  const slate=palette([0x655f55,0x59595a,0x555559,0x675f57,0x575958,0x626568])
  const moss=palette([0x626439,0x515034,0x656038,0x606843])
  // [across the bank, inland, half length, half depth, rise, dip, yaw].
  // All tall blocks sit beyond the 19.22 m camera orbit. The small flat
  // shards share the existing water plane and taper off on the walkable bed.
  function block(u,d,w,r,h,dip,turn,shoal=false){
   const depth=d-.021*u*u
   let x=ax*u-az*depth,z=-az*u-ax*depth
   const angle=.653-Math.atan(.042*u)+turn,A=cos(angle),B=sin(angle)
   const radius=Math.hypot(x,z),nx=x/radius,nz=z/radius
   const color=pick(slate),lichen=pick(moss),phase=rr(0,10),lift=rr(.08,.29)
   const cut=h>.66,chip=h<.25,drift=rr(-.22,.17)
   // Angular fracture planes. Scale the faces independently and reserve
   // close pairs of vertices for the bevels where they meet.
   const corners=[[-1,-.48],[-.72,-.92],[.19,-1],[.77,-.79],[1,-.22],
    [.92,.64],[.37,1],[-.62,.89],[-.96,.46]]
   const rim=[]
   for(const p of corners){p[0]+=rr(-.086,.086);p[1]+=rr(-.092,.092)}
   for(let j=0;j<corners.length;j++){
    const a=corners[j],b=corners[(j+1)%corners.length]
    const split=cut&&(j===1||j===2)
    const fault=.46+.18*sin(phase*2+j)
    const knots=chip?[0]:split?[.03,.16,fault-.08,fault-.023,fault,fault+.042,fault+.096,.86,.97]:
     cut&&a[1]<0?[.028,.31,.78,.97]:[.046,.949]
    for(const t of knots){
     const i=mix(a[0],b[0],t),k=mix(a[1],b[1],t)
     const gap=sat(.19-.75*k+.41*sin(5*i+phase))
     const splitDepth=split?sat(1-abs(t-fault)/.09):0
     const seam=smooth(sat(.33+.69*i*Math.sign(sin(phase))+.27*cos(phase+3*k)))
     rim.push({i,k,gap,seam,splitDepth,breakage:rr(-.032,.032),tilt:dip*i+lift*k})
    }
   }
   // Width is relative to the fracture outline. The undercut faces the
   // stream so the recess narrows and closes on the bank-facing half.
   const lip=min(.30,.44/h),joint=rr(.48,.72)
   const layers=cut?[
    [-.16,.94,.28],[0,.97,.42],[lip*.26,.83,.46],
    [lip*.58,.66,.34],[lip*.72,.69,.31],[lip*.91,.86,.44],
    [lip,.98,.69],[lip+.021,1,.94],[joint-.06,.98,.91],
    [joint-.018,.97,.66],[joint,.78,.35],[joint+.027,.96,.62],
    [joint+.058,1,.91],[.929,.989,.98],[.99,.944,1.14],[1,.84,1.17]
   ]:chip?[[-.41,1,.41],[.68,.91,.71],[1,.68,1.08]]:
    [[-.32,.99,.29],[.14,.93,.44],[.34,.88,.47],[.46,.96,.72],[.88,.98,.9],[.984,.95,1.11],[1,.75,1.17]]
   const start=bank.pts.length,N=rim.length
   let previous,reach=0
   for(const [level,width,value] of layers){
    const first=bank.pts.length/3
    for(const {i,k,gap,seam,splitDepth,breakage,tilt} of rim){
     const vein=cut&&abs(level-joint)<.07
     const outline=vein?mix(.99,width,seam):cut&&level<=lip?mix(.95,width,gap):width
     const fissure=splitDepth*(.84+.33*sin(phase+level*5))
     const scale=outline+breakage+.041*sin(4*k+3*i+phase+level*6)-fissure*.14
     const s=(i*scale+drift*level)*w,t=k*scale*r
     const dx=A*s-B*t,dz=-B*s-A*t
     reach=max(reach,-nx*dx-nz*dz)
     const height=level*h*(1+tilt+breakage+.036*cos(6*i+3*k+phase)-fissure*.074)
     const growth=smooth(sat(6*(level-.81)))*smooth(sat(2.9*n(x+dx,z+dz)-.99))
     const tint=color.clone().lerp(lichen,growth*(chip?.16:.78))
     const shade=(vein?mix(.9,value,seam):value)*(1-.51*fissure)
     v(bank,x+dx,height,z+dz,tint,shade*(.82+.36*n(x+dx,3*height+z+dz)))
    }
    if(previous!==undefined)for(let j=0;j<N;j++){
     const next=(j+1)%N
     rect(bank,previous+j,previous+next,first+next,first+j)
    }
    previous=first
   }
   const top=v(bank,x+A*w*drift,h*1.018,z-B*w*drift,color.clone().lerp(lichen,.35),1.12)
   for(let i=0;i<N;i++)tri(bank,top,previous+i,previous+(i+1)%N)
   // Move the whole rock, never flatten its leading edge onto a radius.
   // This support plane bounds the interior of every triangle, too.
   if(!shoal){
    const push=max(0,19.63+reach-radius)
    x+=nx*push;z+=nz*push
    for(let i=start;i<bank.pts.length;i+=3){
     bank.pts[i]+=nx*push;bank.pts[i+2]+=nz*push
    }
   }
   for(const a of [-.64,0,.64])stamp(x+a*w*A,z-a*w*B,r*1.42,.64)
  }
  // Two toes of bedrock with a recessed inlet. Exposed faces are broken
  // across the strike by shorter slabs fallen from the same seam.
  const outcrops=[
   [-15.2,20.8,1.95,1.25,1.28,.34,-.17],[-13.5,22.3,1.51,1.28,2.13,.21,.18],
   [-12.1,20.8,1.33,.98,1.59,-.26,.16],[-10.24,20.1,1.41,.88,.74,-.31,-.29],
   [-8.64,20.7,.76,.78,.43,-.19,.53],[-6.65,21.32,1.22,.79,.33,.23,.08],
   [-4.34,22.42,1.88,1.29,1.12,.28,-.28],[-2.86,20.82,1.35,1.18,.82,.35,.22],
   [-.55,22.04,1.83,1.33,2.21,.24,-.17],[1.53,22.96,1.68,1.62,2.72,-.1,.29],
   [1.93,20.95,1.69,1.21,1.63,.18,-.08],[3.66,21.4,.61,.93,1.51,-.15,.09],
   [4.92,21.61,1.41,1.16,1.09,-.32,-.26],[6.87,20.15,1.46,.72,.49,-.35,.22],
   [8.34,20.87,.69,.95,.36,-.24,.58]
  ]
  for(const row of outcrops)block(...row)
  for(const [u,d] of [[-16,19.8],[-12.3,19.5],[-8.2,20],[-4,20.7],[-1.59,19.91],[3.73,20],[7.44,19.83]]){
   for(let j=0;j<5;j++){
    const w=rr(.22,.83)
    block(u+rr(-1.46,1.46),d+rr(-.88,.75),w,w*rr(.38,.78),w*rr(.31,.86),rr(-.35,.36),rr(-.54,.71))
   }
  }
  // Thin, partially buried plates trail off diagonally across the pools.
  for(const [u,d,len] of [[-14.86,18.4,2.2],[-10.88,17.17,1.41],[-3.2,18.1,2.74],
   [-1.8,16.55,.82],[2.6,18.16,1.28],[4.78,16.22,1.04],[7.35,18.8,1.56]]){
   for(let j=0;j<13;j++){
    const q=rr(-1,1),w=(j===0?.74:rr(.12,.47))*(1-.49*abs(q)),s=u+q*len
    const k=d+q*len*.39+rr(-.47,.4)
    const rise=mix(.032,.082,smooth(sat((k-17.6)/.77)))
    block(s,k,w,w*rr(.36,.82),min(rise,w*.23),rr(-.32,.32),rr(-.12,.68),true)
   }
  }
  seed=savedSeed
  return bank
 }
 function seedHead(){
  const n=128,tex=new Uint8Array(n*n*4)
  function dot(x,y,a){
   let i=(floor(x)+floor(y)*n)*4
   if(x<0||y<0||x>=n||y>=n)return
   tex[i+3]=min(255,tex[i+3]+a)
  }
  tex.fill(255);for(let i=3;i<tex.length;i+=4)tex[i]=0
  for(let k=0;k<820;k++){
   const y=rng()*.93,x=n*(.5+sin(y*5)*.027)
   const dx=(rng()-.5)*n*.81*(1-y*.71),dy=n*rr(.04,.36)*(1-y*.77)
   const phi=rng()*6.28
   for(let i=0;i<28;i++){
    const t=i/28
    dot(x+dx*t+.79*sin(t*3+phi),y*n+dy*(t*.74+t*t*.26),143*(1-t*.78))
   }
  }
  return texture(tex,n)
 }
 function build(data,material,name,moves=false,bank=false){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(data.pts,3));g.setAttribute('color',new T.Float32BufferAttribute(data.c,3))
  if(data.uv)g.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2))
  g.setIndex(data.index);g.computeVertexNormals()
  if(moves){
   material.onBeforeCompile=s=>{
    s.uniforms.passTime=clk
    s.vertexShader='uniform float passTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float sway=(.034*sin(position.x*1.7+position.z*1.2-passTime*2.6)+.11*sin(position.z*.42+position.x*.64-passTime*1.38));
    transformed.x+=position.y*position.y*sway;
    transformed.z+=position.y*(.014*sin(position.x*2.5+passTime*1.83)+sway*.21);
    `)
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 foliageUp=mat3(viewMatrix)*vec3(0.,1.,0.);
      normal=normalize(normal*.57+foliageUp*.91);
      vec3 sunRay=mat3(viewMatrix)*normalize(vec3(-.30,.32,-1.));
      float grazing=pow(max(.0,dot(-normalize(vViewPosition),sunRay)),3.);
      diffuseColor.rgb*=vec3(1.)+vec3(.77,.53,.31)*grazing;
    `)
   }
  }
  const mesh=new T.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;scene.add(mesh)
  if(bank){
   mesh.userData.studyStone=true
   mesh.castShadow=true
  }
  else shoreline.push(mesh)
 }
 const talus=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.68,metalness:.013})
 talus.onBeforeCompile=function(shader){
  shader.uniforms.shaleData=U.shaleData
  shader.uniforms.rockData=U.rockData
  shader.uniforms.warpData=U.warpData
  shader.uniforms.shaleFrequency={value:this.userData.shaleFrequency??1.64}
  shader.vertexShader='varying vec3 stonePos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n stonePos=position;')
  shader.fragmentShader=`
   varying vec3 stonePos;
   uniform sampler2D shaleData,rockData,warpData;
   uniform float shaleFrequency;
   // Tri-planar relief projected in its own frame. Convert each slope to
   // that frame before blending, including across the transition to a cap.
   vec2 rockSample(sampler2D tile,vec3 p,vec3 w,out vec3 slope){
    vec4 a=texture2D(tile,p.zy+vec2(.17,.49),-.22);
    vec4 b=texture2D(tile,p.xz+vec2(.76,.12),-.22);
    vec4 c=texture2D(tile,p.xy,-.22);
    slope=vec3(0.,a.g-.5,a.r-.5)*w.x+vec3(b.r-.5,0.,b.g-.5)*w.y+vec3(c.r-.5,c.g-.5,0.)*w.z;
    return a.ba*w.x+b.ba*w.y+c.ba*w.z;
   }
   vec3 rockWeights(vec3 axis){
    vec3 s=axis*axis;s*=s;
    return s/max(.001,dot(s,vec3(1.)));
   }
  `+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    vec3 rockN=inverseTransformDirection(normal,viewMatrix);
    vec3 w=rockWeights(rockN);
    vec3 p=stonePos*shaleFrequency;
    vec4 veins=texture2D(warpData,p.zy*.39)*w.x+texture2D(warpData,p.xz*.39)*w.y+texture2D(warpData,p.xy*.39)*w.z;
    vec3 largeSlope,fineSlope;
    p.y+=.13*p.x-.09*p.z;
    vec2 block=rockSample(rockData,p+.029*(veins.rgb-.5),w,largeSlope);
    mat3 cleavage=mat3(.80,.60,0.,-.48,.64,.60,.36,-.48,.80);
    vec2 grit=rockSample(shaleData,cleavage*p*3.71,rockWeights(cleavage*rockN),fineSlope);
    float split=1.-smoothstep(.16,.47,block.x);
    float cut=1.-smoothstep(.19,.44,grit.x);
    float damp=1.-smoothstep(.05,.43,stonePos.y+.29*(veins.g-.5)+.16*(block.y-.49)-.087*split);
    float waterFilm=1.-smoothstep(.0,.112,stonePos.y+.063*(grit.y-.5)+.087*(veins.b-.5));
    float up=smoothstep(-.1,.81,rockN.y);
    float growth=.56*veins.a+.29*veins.g+.15*grit.y+.16*up+.052*split+.045*damp;
    float moss=smoothstep(.628,.74,growth)*(1.-.86*waterFilm);
    float ochre=smoothstep(.51,.69,veins.r+.2*(block.y-.5))*(1.-moss);
    float quartz=smoothstep(.656,.79,grit.x+.19*(veins.b-.5))*(1.-split);
    vec3 rockColor=diffuseColor.rgb*mix(vec3(.92,.975,1.02),vec3(1.29,1.05,.74),ochre);
    rockColor*=max(.34,1.02+1.6*(block.x-.56)+1.52*(grit.x-.57)+.77*(veins.g-.5));
    rockColor=mix(rockColor,vec3(.26,.24,.187)*(.52+block.x),quartz*.5);
    vec3 lichen=mix(vec3(.039,.052,.019),vec3(.124,.136,.046),veins.r)*(.32+1.23*grit.x);
    diffuseColor.rgb=mix(rockColor,lichen,moss*.87)*(1.-.27*damp-.13*waterFilm);
    vec3 bump=2.12*largeSlope+1.65*(fineSlope*cleavage);
    bump-=rockN*dot(bump,rockN);
    normal=normalize(normal+mat3(viewMatrix)*bump*(1.-.41*waterFilm));
    float filtered=min(.105,.19*length(fwidth(bump)));
    roughnessFactor=clamp(.74+.19*(veins.g-.5)+.095*split+.15*moss-.13*quartz-.21*damp-.24*waterFilm+filtered,.23,.98);
   `)
   .replace('#include <opaque_fragment>','outgoingLight*=(1.-.36*split)*(1.-.26*cut);\n#include <opaque_fragment>')
  // The inset shelf and adjacent forest rock cross the same fog layer.
  if(this.userData.shaleFrequency)shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',
   T.ShaderChunk.fog_fragment.replace('fogDensity * fogDensity','.48 * fogDensity * fogDensity'))
 }
 const shoreline=[]
 const shelf=talus.clone()
 shelf.onBeforeCompile=talus.onBeforeCompile
 shelf.customProgramCacheKey=()=>'bank-rock-r2'
 shelf.userData.shaleFrequency=.345
 build(carveBank(),shelf,'西涧 · 水蚀断岸',false,true)
 build(rocks,talus,'碎石与朽木')
 build(leaves,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),'落叶')
 build(grass,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),'风动草茎',true)
 build(plumes,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:seedHead(),alphaTest:.32,emissive:0x53422d}),'芒穗',true)
 return {field,shoreline,water,update(time){
  if(time<clk.value)clear()
  for(const impulse of wake)if(time-impulse.z>.95)impulse.w=0
  clk.value=time
 }}
}
