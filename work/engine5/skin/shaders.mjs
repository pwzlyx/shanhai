export const common=`
 uniform bool sh5Enabled;
 uniform sampler2D sh5Atlas;
 float sh5Bell(float x,float w){x/=w;return exp(-x*x);}
 float sh5Oval(vec2 p,vec2 size){vec2 d=p/size;return exp(-dot(d,d));}
 vec3 sh5Relief(vec3 n,vec3 view,float height){
  vec3 x=-dFdx(view),y=-dFdy(view);
  vec3 u=cross(y,n),v=cross(n,x);
  float det=dot(u,x);
  vec3 slope=sign(det)*(dFdx(height)*u+dFdy(height)*v)/max(abs(det),1.e-10);
  return normalize(n-slope*min(1.,.19/max(.0001,length(slope))));
 }
`
export const face=`
 if(sh5Enabled){
  vec3 p=sh5Point;
  float x=abs(p.x),y=p.y,z=p.z,zone=sh5Zone;
  vec2 a=vec2(x,y);
  vec2 coord=vec2(p.x+.37*z,y+.13*z);
  vec4 tone=texture2D(sh5Atlas,coord*.0041)-.5;
  vec4 pores=texture2D(sh5Atlas,mat2(.834,.552,-.552,.834)*coord*.0119+.012*vec2(tone.g,tone.a))-.5;
  float open=smoothstep(25.,68.,z);
  float tip=sh5Oval(a-vec2(0.,-36.),vec2(15.,13.));
  float cheek=sh5Oval(a-vec2(42.,-29.),vec2(19.,14.));
  float fold=sh5Bell(x-19.+.36*(y+48.),3.2)*sh5Bell(y+54.,15.);
  float socket=sh5Oval(a-vec2(31.,.6),vec2(19.,9.8));
  float bag=y+11.9-.104*(x-32.)-.016*(x-32.)*(x-32.);
  float crease=sh5Bell(bag,1.45)*sh5Bell(x-33.,14.);
  float bridge=sh5Oval(a-vec2(0.,-12.),vec2(9.,26.));
  float nostril=sh5Oval(a-vec2(10.2,-47.6),vec2(6.8,2.5));
  float wing=sh5Oval(a-vec2(17.,-43.),vec2(5.1,5.2));
  float freckle=smoothstep(.168,.33,pores.g+.45*tone.r)*cheek;
  float flush=.24*cheek+.48*tip+.35*wing+.11*socket;
  float lipShadow=sh5Bell(y+76.,3.1)*sh5Bell(x,17.);
  float corner=sh5Oval(a-vec2(25.6,-70.),vec2(5.,2.7));
  float browTension=sh5Bell(x-5.+.14*(y-13.),1.6)*sh5Bell(y-12.,8.);
  float side=sh5Bell(x-14.-.27*(y+31.),3.5)*sh5Bell(y+27.,17.);
  float lines=.65*sh5Bell(y-28.+.003*x*x+.61*tone.g,1.12)+.43*sh5Bell(y-34.+.003*x*x+.84*tone.a,.94);
  float wrinkle=(.14*lines*sh5Bell(x,31.)+.36*browTension)*open;
  float spec=clamp(.42*bridge+.65*tip+.28*cheek+.26*sh5Bell(y-23.,18.),0.,1.);
  float tint=.22*tone.g+.14*pores.g+.11*tone.a+.13*pores.r;
  float depth=.000178*pores.r+.000096*tone.r+.00009*tone.g;
  if(zone<.5){
   float relief=.084*side+.27*socket+.14*crease+.17*fold+.66*nostril+.18*wing+.23*lipShadow+.29*corner+.21*wrinkle;
   vec3 pigment=vec3(.82,.885,1.048)+vec3(.083,-.11,-.091)*flush*open;
   pigment*=1.+vec3(-.098,.183,.194)*cheek*open;
   pigment*=1.+tint-.27*freckle-open*relief;
   pigment+=vec3(.04,.048,.057)*bridge;
   diffuseColor.rgb*=pigment;
   depth+=open*(.00025*cheek-.00027*crease-.00018*fold-.00042*wrinkle);
   roughnessFactor=clamp(.631-.259*spec+.13*tone.g+.22*pores.r,.34,.78);
  }else if(zone<1.5){
   diffuseColor.rgb*=vec3(.78,.836,1.024)*(1.+tint-.35*sh5Bell(x-71.,4.));
   roughnessFactor=.57;
  }else if(zone<3.5){
   float u=clamp((x-16.)/33.,0.,1.);
   float lid=y+5.-3.*u-(zone<2.5?4.7-.9*u:-3.2)*pow(max(0.,sin(3.141593*u)),.77);
   float rim=sh5Bell(lid,.78);
   float edge=sh5Bell(abs(lid)-3.8,1.8);
   vec3 skin=vec3(.26,.112,.077)*(1.+tint-.16*edge);
   diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.84,.73,.83),skin,.56*(1.-rim));
   diffuseColor.rgb*=1.-.38*sh5Bell(x-16.,4.);
   roughnessFactor=.6-.178*rim;
   if(zone>2.5)diffuseColor.rgb*=vec3(.83,.77,.76);
  }else if(zone>4.5&&zone<5.5){
   diffuseColor.rgb*=vec3(.33,.27,.28);
   roughnessFactor=.78;
  }else if(zone>5.5){
   float join=sh5Bell(y+69.4+.35*sin(.23*x),.75);
   float fade=smoothstep(12.,27.,x);
   float groove=.5+.5*cos(4.8*p.x+1.76*sin(.18*p.x)+.21*y+1.23*tone.a+1.56*pores.g);
   vec3 lip=zone<6.5?vec3(.161,.047,.035):vec3(.212,.082,.061);
   vec3 body=mix(lip,vec3(.296,.129,.078),fade);
   diffuseColor.rgb=mix(diffuseColor.rgb,body,.7)*(1.-.57*join-.24*corner+.18*tone.a-.12*groove);
   roughnessFactor=(zone<6.5?.56:.43)+.086*groove;
   depth+=.000055*groove;
  }
  if(abs(zone-4.)>.5)normal=sh5Relief(nonPerturbedNormal,vViewPosition,depth);
 }
`
export const eyes=`
 if(sh5Enabled){
  float x=abs(sh5Point.x),y=sh5Point.y;
  float u=clamp((x-16.)/33.,0.,1.);
  float line=y+5.-3.*u;
  float arc=pow(max(0.,sin(u*3.141593)),.77);
  float top=(4.7-.9*u)*arc-line,low=3.2*arc+line;
  vec2 q=vec2(x-31.95,y+2.48);
  float r=length(q);
  float aa=clamp(fwidth(r)*.6,.055,1.04);
  float angle=atan(q.y,q.x+.00001);
  float border=1.-smoothstep(5.49-aa,5.86+aa,r);
  float pupil=1.-smoothstep(2.12-aa,2.42+aa,r);
  float rim=smoothstep(4.37,5.47,r);
  float halo=sh5Bell(r-2.96,.47);
  float fibres=sin(angle*38.+1.5*sin(6.*angle)+.71*r)*sin(angle*15.-.35*r);
  float ray=cos(angle*21.+.86*sin(7.*angle)+.62*r);
  float red=sh5Bell(x-17.,3.5)+.47*sh5Bell(x-47.,4.);
  vec3 white=vec3(.253,.224,.214)*vec3(1.-.48*red,1.-.69*red,1.-.71*red);
  vec3 iris=vec3(.075,.034,.015)*(1.+.21*fibres+.165*ray+.27*halo-.62*rim-.062*q.y);
  vec3 eye=mix(white,mix(iris,vec3(.0038,.0025,.0021),pupil),border);
  float lid=.244+.756*smoothstep(-.2,2.95,top);
  float edge=.5+.5*smoothstep(-.19,1.95,low);
  diffuseColor.rgb=eye*lid*edge*(.69+.31*arc);
  float side=sign(sh5Point.x);
  vec2 eyeQ=vec2(q.x*side,q.y);
  vec3 bent=normalize(sh5Axis+vec3(0.));
  vec3 tangent=normalize(sh5Side),up=normalize(cross(bent,tangent));
  vec3 rounded=normalize(bent+(eyeQ.x*tangent+eyeQ.y*up)*.070);
  normal=normalize(mix(rounded,nonPerturbedNormal,.14+.46*smoothstep(5.,14.,r)));
  roughnessFactor=mix(.38,.218,border);
 }
`
export const eyeReflection=`
 if(sh5Enabled){
  vec2 q=vec2((abs(sh5Point.x)-31.95)*sign(sh5Point.x),sh5Point.y+2.48);
  vec3 dir=normalize(vViewPosition);
  vec3 axis=normalize(sh5Axis),right=normalize(sh5Side);
  vec2 glance=vec2(dot(dir,right),dot(dir,cross(axis,right)));
  vec2 g=q-vec2(-1.77,1.35)-glance*3.55;
  float w=clamp(length(fwidth(q)),.18,1.34);
  float pin=sh5Oval(g,vec2(.54,.49)+w*.2);
  float speck=sh5Oval(g-vec2(.97,.21),vec2(.21,.18)+w*.15);
  float strip=sh5Oval(g-vec2(1.6,-3.3),vec2(1.2,.29)+w*.13);
  float env=clamp(dot(reflectedLight.indirectDiffuse+reflectedLight.directDiffuse,vec3(2.))+.33,.26,1.);
  outgoingLight+=env*vec3(.84,.88,.94)*(pin+.56*speck+.118*strip)/(1.+w*.4);
 }
`
export const cloth=`
 if(sh5Enabled){
  vec4 skinDetail=texture2D(sh5Atlas,vMapUv*vec2(1.84,2.17))-.5;
  vec4 weave=texture2D(sh5Atlas,vMapUv*vec2(.44,.41))-.5;
  vec4 field=texture2D(sh5Atlas,vec2(hp.x+.56*hz,hy-.32*hz)*.88)-.5;
  float height5=.0;
  float warm=.13*skinDetail.g+.175*weave.g+.16*field.g;
  if(skinCover>.36){
   float joint=sh5Bell(hy-.152,.044)+.65*sh5Bell(hy+.246,.028);
   float sun=smoothstep(.194,.25,hx)*smoothstep(-.02,.48,hy);
   float vessel=sh5Bell(hx-.218-.014*sin(15.*hy)-.007*weave.g,.0034)*sh5Bell(hy+.103,.124);
   float worn=smoothstep(.12,.32,field.g+skinDetail.g*.4+.22*weave.g);
   float tendon=sh5Bell(hx-.239-.017*sin(19.*hy),.008)*sh5Bell(hy+.071,.131);
   float flexor=sh5Bell(hx-.205-.008*cos(32.*hy),.009)*sh5Bell(hy-.228,.072);
   float arm=smoothstep(.135,.199,hx);
   vec3 flush=vec3(.081,-.094,-.085)*joint+vec3(-.079,-.094,-.11)*sun;
   vec3 colour=vec3(.864,.872,.962)+flush*arm+vec3(warm-.18*worn+.087*tendon-.132*flexor);
   colour-=vec3(.123,.055,.041)*vessel;
   diffuseColor.rgb*=mix(vec3(1.),colour,skinCover);
   height5=.000232*skinDetail.r+.00016*weave.r+.00081*tendon+.00066*vessel;
   roughnessFactor=clamp(.545+.18*field.g+.127*skinDetail.r-.062*sun,.39,.69);
  }else if(sash>.25){
   float lining=sh5Bell(hy-.078,.0035)+sh5Bell(hy-.034,.0036);
   float thread=.55+.45*cos(690.*hp.x+49.*hz);
   float wrap=sin(315.*hy+23.*hz+9.*hp.x+.9*weave.a);
   diffuseColor.rgb*=vec3(.821,.643,.597)*(1.+.24*wrap+.28*field.a+.38*weave.b);
   diffuseColor.rgb+=vec3(.17,.076,.023)*lining*(.6+.4*thread);
   height5=.0006*wrap+.00043*weave.b+.00086*lining;
   roughnessFactor=.63+.14*field.g;
  }else if(clothCut.w<.5){
   // Woven yoke follows the same shoulder seam on both sides. The second
   // stitch line and folded edge follow the curved crossover on the chest.
   float join=hy-.416-.34*hx;
   float seam=abs(join);
   float frontCut=min(abs(hp.x-.53*(hy-.384)),abs(hp.x+.53*(hy-.384))+.85*max(0.,.382-hy));
   float edge=mix(min(hx,seam),frontCut,hFront);
   float opening=smoothstep(.076,.112,hy)*(1.-smoothstep(.512,.55,hy));
   float rim=(1.-smoothstep(.009,.017+hAA,edge))*opening*(hFront+hRear);
   float stitch=sh5Bell(edge-.008,.0015+.53*hAA)*opening*(hFront+hRear);
   float thread=.58+.42*cos(671.*(hy+.56*hx)+.39*field.g);
   float cuff=sh5Bell(hx-.141+.012*cos(17.*hy),.013)*smoothstep(.31,.46,hy);
   float pleat=hy-.37*hx+.022*sin(12.*hx+hz*7.)+.006*field.a;
   float tension=sh5Bell(hy-.282,.123)*hRear*(.64+press);
   float rib=hPleat(pleat-.254,.014)+.72*hPleat(pleat-.223,.009);
   float pinch=hPleat(hy+.19*hx-.153+.006*field.a,.009);
   float wear=clamp(.39*sh5Bell(hy-.11,.044)+.44*sh5Bell(hy-.39,.095)*sh5Bell(hx,.076)+.34*field.a,0.,1.);
   vec3 dye=vec3(.755,.781,.826)*(.98+.25*field.a+.19*weave.a+.36*weave.b+.134*pinch+.28*tension*rib-.32*wear);
   float hood=smoothstep(.0,.045,join)*hRear;
   dye*=mix(vec3(1.),vec3(.47,.628,.723),hood);
   diffuseColor.rgb*=dye;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.032,.065,.071)*(1.+.56*weave.b+.46*weave.a),.79*max(rim,cuff));
   diffuseColor.rgb+=vec3(.135,.081,.038)*thread*stitch;
   height5=.00056*weave.b+.0018*rim+.00092*stitch+.0034*rib*tension+.00127*pinch;
   roughnessFactor=clamp(.81+.124*weave.b-.19*wear-.115*rim,.45,.97);
  }else{
   float grime=smoothstep(.42,.84,-hy+.131*field.g+.038*weave.a);
   float fold=sin(hy*133.+.7*weave.a+19.*hx+17.*hz)*sh5Bell(hy+.454,.118);
   float stripe=sh5Bell(hz-.008,.008+hAA)*smoothstep(.125,.155,hx);
   diffuseColor.rgb*=vec3(.711,.757,.825)*(1.+.33*weave.b+.25*field.a+.28*fold-.52*stripe);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.036,.027,.022)*(1.+.52*weave.a),.56*grime);
   height5=.00061*weave.b+.0013*fold+.0017*stripe;
   roughnessFactor=clamp(roughnessFactor-.24*grime+.116*weave.b,.45,.955);
  }
  normal=sh5Relief(normal,vViewPosition,height5);
 }
`
