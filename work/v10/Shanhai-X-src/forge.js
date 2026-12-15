import * as T from 'three'

// Surface synthesis runs once at startup. A small linear-light panorama supplies
// the rough reflection lobes of the metals, independently of the pool camera.
const {abs,cos,sin,max,min,floor,exp,PI}=Math, tau=PI*2
const sat=x=>min(1,max(0,x)),smooth=x=>sat(x)**2*(3-2*sat(x))
function tex(data,w,h){
 const map=new T.DataTexture(data,w,h)
 map.generateMipmaps=true;map.wrapS=T.RepeatWrapping;map.minFilter=T.LinearMipmapLinearFilter
 map.magFilter=T.LinearFilter;map.anisotropy=2;map.needsUpdate=true
 return map
}
function makeGrain(){
 let state=557291
 const values=Float32Array.from({length:65536},()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296))
 return (x,y)=>{
  const X=floor(x),Y=floor(y),a=smooth(x-X),b=smooth(y-Y),i=(X&255),j=(X+1)&255,l=(Y&255)*256,r=((Y+1)&255)*256
  return (values[l+i]*(1-a)+values[l+j]*a)*(1-b)+(values[r+i]*(1-a)+values[r+j]*a)*b
 }
}
function panorama(noise){
 const w=512,h=256,data=new Uint8Array(w*h*4)
 for(let i=0;i<w;i++){
  const a=(i/w-.5)*tau,dx=sin(a),dz=cos(a)
  const u=28+dx*8,v=21+dz*8
  const crag=.07+noise(u,v)*.25+noise(5*u,v*5)*.07+.056*noise(17*u,17*v)
  for(let j=0;j<h;j++){
   const phi=(j/h-.5)*PI,y=sin(phi),x=dx*cos(phi),z=dz*cos(phi)
   const gap=smooth((y-crag)*38),cloud=noise(x*4+6,z*4+11),leaf=noise(u*11+y*4,v*11+y*14)
   const sun=max(0,-.275*x+.293*y-.916*z)**34
   const rim=exp(-(((y+.07+.12*x-.08*z)*12)**2))
   const valley=max(0,.68*x+.16*y+.72*z)**18+max(0,-.88*x+.19*y+.43*z)**15
   const stone=.034+.075*leaf+.064*cloud+.19*rim*leaf
   const pool=noise(x*5+7,z*5+31)*.21+.042+rim*.086
   const base=y>0?stone:pool
   const sky=gap*(.69+.41*cloud-.33*y)
   const light=sun*(.58+gap*1.46)+valley*(.15+.94*leaf)
   const p=4*(j*w+i)
   data[p]=min(255,87*(base+sky*.93+light*1.05))
   data[p+1]=min(255,87*(base*(.9+.22*y)+sky*1.06+light*.93))
   data[p+2]=min(255,87*(base*(.79+.38*y)+sky*1.19+light*.8))
   data[p+3]=255
  }
 }
 return tex(data,w,h)
}
// RG = micro-relief in blade coordinates, B = the folded grain and polished
// hairlines, A = oxides & pits. Keep the long axis registered to the mesh.
function grainMap(n){
 const W=256,H=2048,d=new Uint8Array(W*H*4),relief=new Float32Array(W*H)
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const k=i+j*W,x=i/W-.5,y=j/H*6
  const cloud=n(x*4+1,y*3),hammer=n(x*19,y*14),etch=n(x*61,y*44)
  const band=x*15+n(x*6,y*2.8)*2.7+(cloud-.5)*1.55+hammer*.37+etch*.042
  const fold=sin(tau*band)*.57+sin(tau*band*2.16+.84)*.25+sin(tau*(band*3.84+.4))*.18
  const tooth=n(212*x+.93*y,y*1.7)
  const chip=n(x*141,y*157),salt=n(x*230,y*235)
  const oxide=smooth((.26*cloud+.3*hammer+.18*chip+.26*etch-.465)*4.8)
  const pits=(smooth((chip+etch*.47-1.17)*6.5)+smooth((salt-.9)*12))*(.12+.88*oxide)
  const t=.50+.19*fold+.32*(tooth-.5)+.29*(hammer-.5)+.18*(salt-.5)-pits*.43
  relief[k]=.79*hammer+cloud*.55+.125*etch+.095*tooth+.060*fold-.22*pits
  d[k*4+2]=sat(t)*255;d[k*4+3]=sat(oxide*.9+pits*.55)*255
 }
 // Incised strokes vary in angle and length with the polished bands.
 // Keep their colour, tarnish and height co-registered before mip filtering.
 for(let i=0;i<390;i++){
  const x=128+(i&1?-1:1)*(39+72*n(7.7,i*2.1)),y=345+n(i*1.6,8.7)*1485
  const a=(i%3===0?.1:1.26)+.78*(n(9.17,i*3.2)-.5)
  const len=7+38*n(i*1.8,4.21)**2,dx=cos(a),dy=sin(a)
  for(let t=0;t<len;t++){
   const k=floor(x+(i&1?1:-1)*t*dx)+W*floor(y+t*dy)
   const w=sin(PI*t/len)*.54
   d[k*4+2]=min(255,d[k*4+2]+181*w)
   d[k*4+3]*=1-.87*w
   relief[k]-=.21*w
  }
 }
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  let k=i+j*W
  d[k*4]=sat(.5+1.72*(relief[k-(i>0)]-relief[k+(i<W-1)]))*255
  d[k*4+1]=sat(.5+1.72*(relief[k-W*(j>0)]-relief[k+W*(j<H-1)]))*255
 }
 return tex(d,W,H)
}

// The two gold channels follow the taper of the original mesh. A broken
// diamond meander lies inside the recess rather than across the entire blade.
const steelFace=`
 float h=forgeP.y;
 float w=h<.44?.101+.055*smoothstep(.22,.44,h):
  h<1.84?.156-.019*(h-.44)/1.4:.137*pow(clamp((2.235-h)/.395,0.,1.),.88);
 float u=abs(forgeP.x)/max(w,.003),du=clamp(.61*fwidth(u),.004,.13);
 float lip=smoothstep(.784-du,.784+du,u);
 float ridge=1.-smoothstep(.101-du,.101+du,u);
 float groove=(1.-ridge)*(1.-smoothstep(.306-du,.306+du,u));
 float level=abs(u-.552+.031*sin(h*32.)+.014*sin(h*53.));
 float wave=1.-smoothstep(.133-du,.142+du,level);
 float rub=smoothstep(.54,.89,u+.06*grain.b);
 float lamina=(grain.b-.5)*(1.32-.63*lip);
 float root=1.-smoothstep(.39,.83,h+.14*(grain.a-.5));
 float oxide=clamp(grain.a*(.54+.42*groove-.46*rub+.24*root),0.,1.);
 vec3 face=mix(vec3(.084,.112,.125),vec3(.282,.308,.319),wave*.24+.21*grain.b+.45*rub);
 face=mix(face,vec3(.23,.244,.228),ridge);
 face=mix(face,vec3(.019,.026,.025),groove);
 face=mix(face,vec3(.494,.551,.572),lip);
 float tip=smoothstep(.959-du,.978+du,u);
 vec3 metal=mix(face,vec3(.85,.89,.91),tip);
 float keyLine=abs(u-.315);
 float chisel=abs(fract((h-.403)*6.66)-.5);
 float diamond=abs(chisel*.242+abs(u-.204)-.088);
 float gilded=1.-smoothstep(.013-du,.018+du,keyLine);
 float fret=1.-smoothstep(.009-du,.012+du,diamond);
 float etch=clamp(max(gilded*(.8+.2*sin(h*5.)),fret*groove*.88)*(1.-smoothstep(1.46,1.92,h))*(1.-.7*grain.a),0.,1.);
 metal=mix(metal,vec3(.48,.31,.145),etch);
 metal=mix(metal,vec3(.104,.077,.057),oxide*.76);
 metal*=1.-.24*root;
 metal*=1.-.41*(1.-smoothstep(.006,.021,abs(u-.765)+.031*grain.a));
 diffuseColor.rgb=metal*clamp(1.+lamina,.18,1.66)*(.74+.26*smoothstep(.31,.49,h));
 float fRough=clamp(.382-.16*lip+.227*groove+.31*oxide-.073*rub-lamina*.15,.191,.84);
 float fMetal=.82-.19*groove-.28*oxide;
 float micro=.235-.14*lip+.09*oxide;
`
const fitting=`
 float rim=smoothstep(.264,.52,diffuseColor.r);
 vec2 motif=vec2(abs(forgeP.x),forgeP.y-.221);
 float bosses=length(motif);
 float fillet=1.-smoothstep(.0014,.0039,min(abs(bosses-.031),abs(bosses-.046)));
 float lozenge=abs(motif.x+abs(motif.y)*.77-.077);
 float chasing=1.-smoothstep(.0014,.0044,lozenge);
 float relief=max(chasing,fillet);
 float polish=clamp(.49*rim+.64*grain.b+.58*relief,0.,1.);
 float fieldDark=(1.-smoothstep(.0007,.004,abs(lozenge-.009)))+.7*(1.-smoothstep(.001,.008,abs(bosses-.05)));
 float decay=smoothstep(.27,.76,grain.a+.18*(.47-grain.b)+.27*fieldDark)*(1.-.85*rim)*(1.-.74*relief);
 vec3 bronze=mix(vec3(.089,.044,.021),vec3(.51,.308,.14),polish);
 bronze*=(.39+1.21*max(.0,diffuseColor.r)+.27*relief)*(1.-.57*min(1.,fieldDark));
 bronze=mix(bronze,vec3(.037,.068,.052)*(.41+.82*grain.b),decay);
 float jade=1.-smoothstep(.026,.030,bosses);
 bronze=mix(bronze,vec3(.014,.071,.053)*(.36+1.35*grain.b),jade);
 diffuseColor.rgb=bronze*(.65+.74*grain.b);
 float fRough=mix(.57-.21*polish+.24*decay,.195,jade);
 float fMetal=mix(.81-.43*decay,.07,jade);
 float micro=mix(.33+.12*decay,.095,jade);
`
const grip=`
 float cap=1.-smoothstep(-.36,-.334,forgeP.y)+smoothstep(.136,.157,forgeP.y);
 float braid=abs(fract(forgeP.y*29.41+forgeP.x*12.6)-.5);
 float twist=(.5+.5*sin(184.8*forgeP.y+forgeP.x*54.))*(.18+.82*smoothstep(.018,.117,braid));
 float highStitch=smoothstep(.047,.146,diffuseColor.r);
 vec3 hide=mix(vec3(.033,.009,.007),vec3(.14,.039,.018),twist*.39+highStitch*.64);
 diffuseColor.rgb=mix(hide,vec3(.53,.25,.071)*(.52+diffuseColor.r),cap)*(.44+1.03*grain.b);
 float fRough=.82-.17*grain.b-.23*cap-.14*twist;
 float fMetal=.04+.71*cap;
 float micro=.38;
`
const inscription=`
 diffuseColor.rgb=vec3(.52,.35,.16)*(.69+.52*grain.b-.37*grain.a);
 float fRough=.253+.16*grain.a;
 float fMetal=.68;
 float micro=.12;
`
function addReflection(mat,env,marks,part=-1){
 const original=mat.onBeforeCompile,key=mat.customProgramCacheKey()
 mat.customProgramCacheKey=()=>key+'|ridge-light-4-'+part
 mat.onBeforeCompile=function(shader,renderer){
  original.call(this,shader,renderer)
  shader.uniforms.metalSky={value:env}
  if(part!==-1){
   shader.uniforms.etching={value:marks}
   const decl='varying vec3 forgeP,forgeU,forgeV;\n'
   shader.vertexShader=decl+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    forgeP=position;forgeU=normalMatrix[0];forgeV=normalMatrix[1];`)
   shader.fragmentShader=decl+'uniform sampler2D etching;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 markUV=forgeP.xy*vec2(2.97,${part===2?'.43':'.495'})+vec2(.5,${part===2?'.011':'.19'});
     vec4 grain=texture2D(etching,markUV);
     ${part===1?`vec4 abrasion=texture2D(etching,vec2(forgeP.y+forgeP.z*.36,-forgeP.x)*vec2(4.,.93)+vec2(-.33,.62));
     grain=mix(grain,abrasion,.52);grain.a=clamp(grain.a*1.38-.09,0.,1.);`:''}
     ${[grip,fitting,steelFace,inscription][part]}
    `)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=fRough;')
    .replace('#include <metalnessmap_fragment>','float metalnessFactor=fMetal;')
    .replace('#include <normal_fragment_maps>',`
     vec3 shift=normalize(forgeU)*(grain.r-.5)+normalize(forgeV)*(grain.g-.5);
     normal=normalize(normal+shift*micro);
    `)
  }
  shader.fragmentShader='uniform sampler2D metalSky;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 metalView=normalize(vViewPosition);
   vec3 reflectedDir=inverseTransformDirection(reflect(-metalView,normal),viewMatrix);
   vec2 envUV=vec2(atan(reflectedDir.x,reflectedDir.z),asin(clamp(reflectedDir.y,-1.,1.)))*vec2(.159154943,.318309886)+.5;
   vec3 valleyLight=textureLod(metalSky,envUV,.52+6.9*pow(roughnessFactor,1.46)).rgb*2.93;
   float glancing=pow(1.-clamp(dot(metalView,normal),.0,1.),5.);
   vec3 F0=mix(vec3(.035),diffuseColor.rgb,metalnessFactor);
   vec3 specTint=mix(F0,vec3(1.),glancing*(1.-.55*roughnessFactor));
   outgoingLight+=valleyLight*specTint*(1.-.71*roughnessFactor)*${part===2?'1.25':part===1?'.88':part===3?'1.28':'.69'};
   #include <opaque_fragment>
  `)
 }
}
export function dressMetal(hero){
 const grain=makeGrain(),env=panorama(grain),marks=grainMap(grain)
 const sword=hero.root.getObjectByName('duanyue')||hero.tip.parent
 const plated=new Set()
 hero.root.traverse(o=>{if(o.isMesh&&o.parent!==sword&&o.material.userData.metal)plated.add(o.material)})
 for(const mat of plated)addReflection(mat,env)
 sword.children.filter(o=>o.isMesh).forEach((m,i)=>{
  const mat=m.material=new T.MeshStandardMaterial({name:['Grip','Bronze','Steel','Inlay'][i],vertexColors:true,side:T.DoubleSide})
  addReflection(mat,env,marks,i)
 })
}
