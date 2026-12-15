import * as T from 'three'
const {PI,sin,cos,exp,abs,max,min,floor}=Math
const tau=2*PI, mix=(a,b,f)=>a+(b-a)*f
const smooth=(a,b,v)=>{const t=min(1,max(0,(v-a)/(b-a)));return t*t*(3-2*t)}

// Periodic, deterministic terrain. Relief is continuous across the south seam.
export function makeHorizon(scene){
 let seed=38398
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const n=256,bytes=new Uint8Array(4*n*n)
 for(let i=0;i<bytes.length;i++)bytes[i]=rnd()*255
 const field=new T.DataTexture(bytes,n,n,T.RGBAFormat)
 field.wrapS=field.wrapT=T.RepeatWrapping;field.magFilter=T.LinearFilter;field.minFilter=T.LinearMipmapLinearFilter;field.generateMipmaps=true;field.needsUpdate=true
 const U={field:{value:field},clock:{value:0},air:{value:scene.fog?.color||new T.Color(0x91a6b1)},sun:{value:new T.Vector3(-.30,.32,-1).normalize()}}
 function mesh(name,g,fs,more={}){
  const m=new T.Mesh(g,new T.ShaderMaterial({uniforms:U,side:T.DoubleSide,
   vertexShader:`varying vec3 P,N; varying vec2 coord;
    void main(){coord=uv;N=normal;
    P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
   fragmentShader:`varying vec3 P,N; varying vec2 coord; uniform float clock; uniform vec3 air,sun;uniform sampler2D field;
    float fb(vec2 p){
     mat2 rot=mat2(.8,.6,-.6,.8);
     float f=texture2D(field,p*.00390625).r*.49;
     p=rot*p*2.07;f+=texture2D(field,p*.00390625).g*.25;
     p=rot*p*2.09;f+=texture2D(field,p*.00390625).b*.145;
     p=rot*p*2.12;f+=texture2D(field,p*.00390625).a*.073;
     f+=texture2D(field,p*.0081).r*.042;return f;
    }
    void main(){vec3 d=normalize(P-cameraPosition);float shine=max(0.,dot(d,sun));
    vec3 mist=mix(air,vec3(.925,.724,.492),.82*pow(shine,16.));
    ${fs}
    #include <colorspace_fragment>
    }`,...more}))
  m.name=name;scene.add(m);return m
 }
 // Two drifting decks. A narrower warm edge lights the thin part of the cloud.
 const sky=mesh('破云',new T.SphereGeometry(277,36,32),`
   vec2 q=d.xz/max(.065,d.y+.096)*2.35+clock*vec2(.009,-.003);
   float warp=fb(q*.65);
   float density=fb(q+warp*1.6);
   float cloud=smoothstep(.325,.682,density);
   float high=fb(q*vec2(.61,1.56)+warp*2.4);
   vec3 heaven=mix(mist*1.35,vec3(.107,.22,.332),smoothstep(.015,.74,d.y));
   vec3 c=mix(heaven,mix(vec3(.855,.843,.768),vec3(.163,.21,.252),cloud),smoothstep(.07,.52,cloud));
   c=mix(c,vec3(.79,.809,.791),smoothstep(.395,.732,high)*.34);
   float edge=smoothstep(.34,.493,density)*(1.-smoothstep(.493,.62,density));
   c+=vec3(1.,.736,.45)*(pow(shine,6.)*.15+pow(shine,72.)*(.53+.47*edge)+pow(shine,813.)*1.71+pow(shine,8550.)*6.8)*(1.-cloud*.76);
   gl_FragColor=vec4(c,1.);
 `,{side:T.BackSide,depthWrite:false})
 sky.frustumCulled=false;sky.renderOrder=-500
 function surface(xyz,uv,idx){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals()
  return g
 }
 // angular value noise, interpolated across height for tilted bedding
 function noise(u,n,k){
  const x=u*n,l=floor(x),f=smooth(0,1,x-l)
  const h=i=>bytes[((i%n)*761+k*1021)&262143]/255
  return mix(h(l),h(l+1),f)
 }
 const pts=[],uv=[],index=[],pines=[],pineUV=[],pineIdx=[]
 // Distant skyline silhouettes. Each spray has its own height and lean.
 function summit(x,y,z,a,h,layer){
  const j=pines.length/3,w=h*(.196+.235*rnd()),dx=cos(a)*w,dz=sin(a)*w,lean=w*(rnd()-.5)*1.48
  const sides=4
  for(let i=0;i<=sides;i++){
   const f=i/sides,b=mix(1.12,.74,f)*(1.-.85*smooth(.54,1.,f))*(.69+.66*rnd())+.055
   const X=x+lean*f,Y=y+h*(f-.21)
   pines.push(X-dx*b,Y,z-dz*b,X+dx*b,Y+.085*h*(rnd()-.5),z+dz*b)
   pineUV.push(f,4*layer+1,f,4*layer+3)
   if(i){const q=j+2*i;pineIdx.push(q-2,q-1,q,q-1,q+1,q)}
  }
 }
 // The waterfall is placed at the saddle of the front escarpment. Two
 // offset passes beyond it keep the sun opening from reading as a cut-out.
 const az=.074,crest=16.7,ledge=49.5
 const lipHeight=q=>crest-.09*q+.115*sin(2.74*q)+.075*cos(4.08*q)+.46*smooth(1.51,2.82,abs(q))
 for(let layer=0;layer<3;layer++){
  const N=[1056,822,646][layer],H=[18,10,7][layer],start=pts.length/3
  const R=[52,91,145][layer],amplitude=[21.5,41,69][layer]
  for(let i=0;i<=N;i++){
   const u=i/N,a=u*tau-PI,k=layer*73
   const f=(freq,id)=>noise(u,freq,k+id)-.5
   const mass=.93+.62*f(9,3)+.78*f(19,5)+.34*f(54,9)
   const tower=1-abs(f(27,14))*2,spur=smooth(.29,.93,tower)
   const ravine=[-.296,-.345,-.268][layer],open=smooth(.022,[.32,.42,.54][layer],abs(a-ravine))
   const h=amplitude*(mass+.24*spur)*mix([.055,.166,.212][layer],1,open)
   const crown=amplitude*(.105*f(89,11)+.056*f(186,6)+.030*f(354,18))*(.32+.68*open)
   const edge=abs(a-az)
   const bank=layer===0?1-smooth(.061,.148,edge):0
   const bed=layer===0?1-smooth(.022,.097,edge):0
   const lip=smooth(.041,.102,edge)
   const shoulder=layer===0?1-smooth(.018,.096,abs(a+.057)):0
   const knoll=mix(h+crown,16.72+3.89*f(61,71)+2.6*f(121,18),shoulder)
   const weather=.79*f(53,88)+.28*f(213,16)+.87*(smooth(-.248,-.147,f(79,13))-.65)
   const erode=1-smooth(.013,.052,abs(a+.012))
   const crag=layer ? .64*weather : 1.27*(weather-erode)*smooth(.037,.068,edge)
   const slope=crag+mix(knoll,lipHeight(max(-3,min(3,(a-az)*ledge)))+(5.7+2.3*f(43,7))*lip+.39*f(186,6)+lip*(1.21*f(98,13)+1.82*f(157,46)),bank)
   // The cut of the lip leaves the exposed walls with short flat benches.
   const wear=1.43*f(169,73)+.44*f(338,47)
   const bench=1.27*floor(slope/1.27+.5)+wear
   const top=mix(slope,bench,.76*bank*smooth(.045,.071,edge))
   const radius=R*(1+.165*f(12,20)+.149*f(24,27)+.062*f(55,8)-.064*spur)
   const strike=f(16,28)*.021,flt=f(43,34),rib=f(97,35)*1.69+f(197,36)*.86
   for(let y=0;y<=H;y++){
    const v=y/H,l=u+1+strike*(1-v)+.0019*sin(2.2*v+.9*f(25,44))
    const strata=.77*noise(l,44,k+16)+.23*noise(l,91,k+17)
    const joint=smooth(.32,.57,strata)
    const step=.54*noise(v+.19*flt+1,7,k+49)+.46*noise(v+.23*flt+1,16,k+50)
    const slab=noise(l+.00032*y,90,k+21)*.66+step*.34
    const shelf=smooth(.49,.64,slab)
    const cut=.74*joint+.44*step-.42*strata+.41*shelf+.33*noise(l,104,k+49+y)
    const angle=a+.016*(1-v)*flt+.0016*sin(25*v+flt*2.6)
    const ht=mix(-3,top,v)+.63*sin(PI*v)*(noise(l,130,k+y)-.5)
    let radiusHere=radius+R*.17*(v-.41)+R*.119*(cut-.76)+.61*rib+1.52*f(69,51)+.44*f(198,61+y)
    // Dark buttresses break up planar sheets beside the exposed falls.
    const fin=smooth(.085,.26,noise(l+.75,81,94)-.52)
    const apron=1-smooth(.28,.76,v)
    radiusHere-=R*(.044*apron+.029*fin*(1.-.47*v))
    radiusHere+=.53*(step-.5)+.26*(shelf-.5)
    radiusHere=mix(radiusHere,ledge+.74*(v-.78)+.34*rib+.43*f(185,61+y),bed)
    if(!layer)radiusHere-=(1.5+1.8*joint+1.1*step+2.2*fin+.91*f(97,36))*lip*bank
    const x=sin(angle)*radiusHere,z=-cos(angle)*radiusHere
    pts.push(x,ht,z);uv.push(u*tau*R,layer)
    if(y*i){const q=start+i*(H+1)+y;index.push(q,q-1,q-H-1,q-1,q-H-2,q-H-1)}
    if(y===H&&layer<2&&bed<.15&&noise(u,28,k+53)>.28&&rnd()>.258){
     const height=(.35+.47*joint+1.48*rnd())*(1+layer*.24)
     summit(x,ht,z,a,height,layer)
    }
    if(y===H&&!layer&&bank>.45&&edge>.059&&f(230,91)>.04){
     const state=seed
     seed^=Math.imul(i,0x9e3779b9)
     summit(x,ht,z,a,1.38+1.6*f(319,6),layer)
     seed=state
    }
   }
  }
 }
 mesh('层岩',surface(pts,uv,index),`
  float dist=distance(cameraPosition,P);
  vec3 facet=normalize(cross(dFdx(P),dFdy(P)));
  vec3 smoothN=normalize(N);smoothN*=sign(dot(smoothN,facet));
  vec3 n=normalize(mix(smoothN,facet,.22));
  vec2 wall=vec2(coord.x+.082*P.y,P.y);
  float cleft=fb(wall*vec2(.17,.168)+vec2(2.85,2.18));
  vec2 w=wall+vec2(1.67,.97)*(cleft-.5);
  w.y-=wall.x*.27;
  vec4 cell=texture2D(field,w*vec2(.009,.0017));
  float rib=fb(w*vec2(.91,.205));
  float seam=abs(rib-.394);
  float breaks=fb(w*vec2(.56,1.86)+vec2(1.,.13*wall.x));
  float joint=1.-smoothstep(.01,.081,abs(cleft+.32*cell.a-.59));
  float bed=smoothstep(.36,.61,breaks+.26*(cell.a-.5));
  float chips=texture2D(field,w*vec2(.022,.043)).a;
  float streak=smoothstep(.33,.62,cell.r*.27+rib*.73);
  float damp=1.-smoothstep(.019,.084,seam);
  // Minerals follow tilted bedding split by near-vertical faults. The
  // tiny shelves catch sky light on one edge while occluding the other.
  vec2 chipUV=(w+vec2(.46*breaks,.25*rib))*vec2(.011,.032);
  vec4 flake=texture2D(field,chipUV);
  float plane=breaks+.185*(flake.b-.5)+.28*(cell.r-.5);
  float vein=plane-.526;
  float fissure=1.-smoothstep(.014,.055,abs(vein));
  float bevel=1.-smoothstep(.01,.045,abs(vein-.063));
  float split=1.-smoothstep(.01,.047,abs(rib+.053*(chips-.56)-.59));
  float granite=clamp(.72*breaks+.26*cell.g+.31*(rib-.48)+.30*(chips-.48),0.,1.);
  float flora=smoothstep(.542,.68,breaks*.29+cleft*.64+.36*max(n.y,0.)+.302*(cell.a-.5)+.13*(chips-.4));
  float light=smoothstep(-.27,.76,dot(n,sun)+.41*(rib-.48)+.38*(bed-.51));
  vec3 c=mix(vec3(.013,.023,.027),vec3(.137,.143,.133),granite);
  c=mix(c,vec3(.021,.047,.026)*(.63+cell.g*.77),flora*.89);
  c*=.42+.47*streak+.49*bed-.34*damp+.25*chips;
  c*=1.-.53*joint;
  c+=vec3(.229,.181,.109)*light*(.23+granite)*(.46+.54*cell.g)*(1.-.52*flora);
  float nearWall=1.-smoothstep(55.,118.,dist);
  float baseBreak=.46+.54*smoothstep(.25,.58,cell.g);
  float shelf=(bevel*.48-fissure*.49)*baseBreak-.31*split;
  c*=1.+nearWall*(shelf+.42*(flake.a-.5));
  c+=vec3(.061,.052,.042)*nearWall*bevel*baseBreak*(.38+.62*light);
  float shadow=1.-smoothstep(2.32,6.3,abs(P.x-3.44));
  c*=1.-.43*shadow*smoothstep(44.,47.,-P.z)*(1.-smoothstep(16.,18.,P.y));
  float vapour=fb(vec2(w.x*.143+clock*.03,P.y*.54+coord.y*5.));
  float bank=exp(-max(0.,P.y)*.168)*(.39+.68*vapour);
  float altitude=smoothstep(.0,1.,coord.y);
  float falloff=(max(0.,dist-26.)*.0075+bank*.56+.098*(vapour-.5))*(1.+altitude*.43);
  float f=clamp(1.-exp(-falloff),.057,.907);
  gl_FragColor=vec4(mix(c,mist*mix(.57,1.,smoothstep(47.,167.,dist)),f),1.);
 `)
 mesh('崖松',surface(pines,pineUV,pineIdx),`
   float dist=distance(cameraPosition,P);
   // Ragged, tiered sprays in the same draw as the ridge-line trunks.
   float layer=floor(coord.y*.25),edge=abs(coord.y-4.*layer-2.);
   vec4 spray=texture2D(field,vec2(P.x+P.z*.28,P.y)*vec2(.052,.081));
   float shelf=sin(P.y*21.+P.z*3.5+P.x*1.62);
   float canopy=.81+.19*shelf+.35*(spray.g-.5)-.28*smoothstep(.76,1.,coord.x);
   float open=smoothstep(.145,.28,coord.x);
   if(edge>mix(.136,canopy,open))discard;
   float bank=exp(-max(0.,P.y)*.168)*.67;
   float f=1.-exp(-(max(0.,dist-26.)*.0075+bank*.56)*(1.+layer*.43));
   vec3 pine=vec3(.012,.027,.02)*(.55+.85*coord.x+.62*spray.r);
   gl_FragColor=vec4(mix(pine,mist*mix(.57,1.,smoothstep(47.,167.,dist)),f),1.);
 `)
 // The crest rolls forward over a recessed channel, then separates into a
 // curtain and finer veils. Quadratic drop gives a constant-gravity flow UV.
 const water=[],waterUV=[],waterIdx=[]
 function spill(offset,width,speed,drift,startY=0,foot=-1.1){
  const start=water.length/3,rows=startY?14:24,cols=width>1?10:5
  for(let r=0;r<=rows;r++)for(let i=0;i<=cols;i++){
   const t=r/rows,f=i/cols,drop=t*t
   const spread=(f-.5)*width*(.97+.51*drop+.52*drop*drop)
   const q=offset+spread+drift*t+.109*sin(drop*8.+f+offset)
   const d=(startY?44.88:ledge+1.03)-(speed+.41*sin(f*10+offset))*t+.084*sin(f*23.+offset)
   const head=(startY||lipHeight(q)+.17)+.054*sin(f*4+offset)
   water.push(d*sin(az)+q*cos(az),mix(head,foot,drop),-d*cos(az)+q*sin(az))
   // A two-unit offset encodes the shorter flight above or below the shelf.
   waterUV.push(f,t+((startY||foot>0)?2:0))
   if(i*r){const k=start+r*(cols+1)+i;waterIdx.push(k,k-cols-1,k-1,k-1,k-cols-1,k-cols-2)}
  }
 }
 // A broken lip splits the right stream over a lower shelf at the talus.
 spill(-1.86,.48,5.62,-.55);spill(-.59,2.33,6.53,-.27);spill(.83,1.39,5.91,-.21)
 spill(1.08,.51,7.13,.54);spill(-.97,.86,7.19,-.71)
 spill(2.25,.65,5.87,.36,0,8.24)
 spill(2.68,1.46,3.84,.75,9.16);spill(2.39,.82,4.26,-.58,9.33)
 mesh('飞瀑',surface(water,waterUV,waterIdx),`
    float lane=floor(coord.y*.5),t=coord.y-2.*lane;
    float flow=t*mix(7.3,5.08,step(.5,lane))-clock*3.74;
    float spray=smoothstep(.24,.99,t);
    float lateral=P.x+(.18+.48*spray)*(fb(P.xy*vec2(.85,.32))-.5)+.12*spray*sin(P.y+clock*.37);
    vec2 flowUV=vec2(lateral*4.6,flow);
    float streak=fb(flowUV*vec2(1.74,1.58));
    vec4 droplets=texture2D(field,(flowUV*vec2(3.1,2.26)+P.z)*.00390625);
    float stream=fb(vec2(lateral*2.41,flow*.52));
    float clot=fb(vec2(lateral*.86,flow*1.63+P.z*.06));
    float w=abs(coord.x-.5+(.14+.26*spray)*(streak-.5))+.162*(stream-.5);
    float value=(1.-smoothstep(.12,.48,w))*smoothstep(.004,.098,t)*(1.-smoothstep(.89,.999,t));
    float white=smoothstep(.347,.706,.28*streak+.30*stream+.12*droplets.g+.30*clot);
    float light=smoothstep(.21,.94,white)+.22*spray;
    vec3 waterColour=mix(mist*.61,vec3(.703,.735,.709),.14+.65*light);
    gl_FragColor=vec4(waterColour,value*(.13+.673*white+.078*spray)*(.84+.16*droplets.b));
 `,{transparent:true,depthWrite:false})
 // Wind lifts spray from the plunge pool and the higher impact shelf.
 // Keep both sheets in one transparent draw in front of the falling water.
 const froth=[],splashUV=[],foamIdx=[]
 function foam(x,y,z,w,h,shelf){
  const i=froth.length/3
  for(let side of [-1,1])for(let u of [-1,1]){
   froth.push(x+.5*w*u,y+.5*h*side,z)
   splashUV.push(.5+.5*u,.5+.5*side+2*shelf)
  }
  foamIdx.push(i,i+1,i+2,i+2,i+1,i+3)
 }
 foam(6.01,9.28,-43.51,3.71,3.53,1)
 foam(3.73,2.98,-40.34,15.67,9.24,0)
 mesh('水沫',surface(froth,splashUV,foamIdx),`
   float shelf=step(1.5,coord.y);
   float height=coord.y-2.*shelf;
   vec2 q=vec2(coord.x-.5,height-mix(.19,.47,shelf));
   float base=fb(P.xy*vec2(.38,.89)-clock*vec2(.09,.24));
   float drift=fb(P.xy*vec2(.87,.93)-clock*vec2(.27,.53)+base);
   float fade=1.-smoothstep(.08,.49,length(q*vec2(1.,.67+.41*shelf)+vec2(.09,.089)*(drift-.5)));
   fade*=smoothstep(.0,.11,height)*(1.-smoothstep(.83,1.,height));
   float a=fade*smoothstep(.26,.68,base*.46+drift*.54+.12);
   gl_FragColor=vec4(mix(mist*.8,vec3(.754,.808,.79),drift),a*mix(.73,.48,shelf));
 `,{transparent:true,depthWrite:false})
 return (t,c)=>{U.clock.value=t;sky.position.copy(c.position)}
}
