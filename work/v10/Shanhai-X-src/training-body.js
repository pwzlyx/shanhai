import * as T from 'three'
import {buildPortrait} from './portrait.js'

const {sin,cos,PI,abs,min,max,exp,sqrt}=Math
const tau=PI*2, clamp=x=>min(1,max(0,x))
const ramp=(a,b,x)=>{const v=clamp((x-a)/(b-a));return v*v*(3-2*v)}
const bell=(x,w)=>exp(-x*x/(w*w))
const mix=(a,b,f)=>a+(b-a)*f
const warm=0xb9805e, flax=0xc2b28f, teal=0x304749, indigo=0x364b58, red=0x9a3828,
      trim=0xc39357, thread=0x907257, cord=0x3e2a22, ink=0x20282c

// R and G store coarse flax and fine twill. B and A store irregular dye
// fields sampled at body scale. Generate once in linear space and mip-filter.
function loom(){
 const n=256,data=new Uint8Array(n*n*4)
 let state=97331
 function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 function field(w,h){
  const pixels=Float32Array.from({length:w*h},random)
  return (u,v)=>{
   const x=u*w,y=v*h,i=Math.floor(x),j=Math.floor(y)
   const p=(s,t)=>pixels[(s%w)+(t%h)*w],a=ramp(0,1,x-i),b=ramp(0,1,y-j)
   return mix(mix(p(i,j),p(i+1,j),a),mix(p(i,j+1),p(i+1,j+1),a),b)
  }
 }
 const warp=field(30,5),weft=field(6,42),broad=field(9,8),fine=field(36,29)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=x/n,v=y/n,i=(y*n+x)*4,grain=random()-.5
  const a=warp(u,v)-.5,b=weft(u,v)-.5
  const h=cos(tau*(42*u+a*.27)),k=cos(tau*(45*v+b*.31))
  const cross=cos(tau*(21*u+22*v))
  data[i]=255*clamp(.5+.31*a+.26*b+.12*(h+k)+.13*cross*(h-k)+.15*grain)
  data[i+1]=255*clamp(.5+.24*cos(tau*(29*u+31*v+.25*a))+.13*h+.3*a+.24*b+.19*grain)
  data[i+2]=255*clamp(.66*broad(u,v)+.34*fine(u,v)+.13*grain)
  data[i+3]=255*clamp(fine(u,v)+.28*grain)
 }
 const map=new T.DataTexture(data,n,n)
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
 map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=map.needsUpdate=true
 return map
}

function clothSurface(height){
 const mat=new T.MeshStandardMaterial({name:'山行 · 素麻与靛布',vertexColors:true,map:loom(),roughness:.8})
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float panel; attribute vec2 finishMask; varying vec2 hunterMask; varying vec4 clothCut;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n clothCut=vec4(position-vec3(0.,'+height.toFixed(6)+',0.),panel);hunterMask=finishMask;')
  shader.fragmentShader=`
   varying vec4 clothCut;
   varying vec2 hunterMask;
   float hBand(float x,float w){float d=x/w;return exp2(-1.44*d*d);}
   // Compressed fabric folds have a steep, shaded trough and a wide crest.
   float hPleat(float x,float w){
    return .72*hBand(x-w,w*1.52)-hBand(x+.52*w,w*.68);
   }
  `+shader.fragmentShader.replace('#include <map_fragment>','').replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 hp=clothCut.xyz;
   float hx=abs(hp.x),hy=hp.y,hz=hp.z;
   float hAA=clamp(.5*fwidth(hy)+.32*fwidth(hp.x),.001,.012);
   vec2 hPlane=vec2(hp.x+.58*hz,hy+.19*hz);
   vec4 yarn=texture2D(map,vMapUv)-.5;
   vec4 bundle=texture2D(map,vMapUv*vec2(.38,.29))-.5;
   vec4 dye=texture2D(map,hPlane*2.9)-.5;
   vec4 slub=texture2D(map,vec2(hy-hz,hx+.37*hz)*6.7)-.5;
   float grain=.65*dye.b+.35*slub.a;
   float hDepth=.0,hRough=.83;
   float skinCover=smoothstep(.16,.84,hunterMask.x);
   float sash=smoothstep(.1,.85,hunterMask.y);
   float hFront=smoothstep(.006,.073,hz),hRear=1.-smoothstep(-.076,-.011,hz);
   float waver=.005*dye.b+.002*slub.b;
   // Compare deformed area with bind-space area. Squeezed cloth keeps
   // stronger fold relief when the runner bends a knee or leans forward.
   float hBind=length(cross(dFdx(hp),dFdy(hp)));
   float hNow=length(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
   float press=clamp(1.-hNow/max(hBind,1.e-9),-.18,.4);
   if(skinCover>.0){
    float flush=hBand(hy-.146,.058)+.5*hBand(hy-.444,.074)+.6*hBand(hy+.257,.049);
    float sun=smoothstep(.192,.272,hx)*smoothstep(.05,.45,hy);
    float pore=.21*slub.a+.15*dye.a;
    float tendon=hBand(hx-.246-.021*sin(hy*19.)-.006*grain,.015)*hBand(hy+.034,.113);
    float flex=hBand(hy-.152-.26*hz+.004*grain,.008)*smoothstep(.008,.033,hz);
    float inner=1.-smoothstep(.168,.237,hx);
    vec3 pigment=vec3(.905,.857,.89)+vec3(.125,.156,.158)*grain;
    pigment+=vec3(.019,-.086,-.065)*flush-vec3(.078,.101,.08)*sun;
    pigment+=vec3(.028,.052,.069)*inner-vec3(.066,.037,.028)*tendon-vec3(.13,.17,.16)*flex;
    diffuseColor.rgb*=mix(vec3(1.),pigment+vec3(pore*.23),skinCover);
    hRough=mix(.74,.638-.12*sun+.178*grain+.087*slub.a,skinCover);
    hDepth=.00025*slub.a+.00020*dye.a+.0011*tendon-.0012*flex;
   }else if(sash>.25){
    float wrap=cos(283.*hy+17.*hz+9.*hp.x+3.*grain);
    diffuseColor.rgb*=vec3(.88,.79,.77)+.12*wrap+.34*yarn.g+.33*grain;
    hDepth=.00077*wrap+.0011*yarn.g;
    hRough=.74+.12*grain;
   }else if(clothCut.w<.5){
    float edge=hp.x-.53*(hy-.384);
    float edgeB=abs(hp.x+.53*(hy-.384))+.85*max(0.,.382-hy);
    float lap=min(abs(edge),edgeB);
    float opening=smoothstep(.073,.097,hy)*(1.-smoothstep(.541,.56,hy));
    float seam=min(abs(hy-.416-.34*hx),hx);
    float upperFront=smoothstep(-.004,.033,hz);
    float trimD=mix(seam,lap,upperFront);
    float joinBand=(upperFront+hRear)*opening;
    float width=mix(.004,.012,upperFront);
    float piping=(1.-smoothstep(width-hAA,width+hAA,trimD))*joinBand;
    float trench=hBand(trimD-width,.003+hAA)*joinBand;
    float stitch=hBand(trimD-.59*width,.0016+hAA*.55)*joinBand;
    float thread=.75+.25*cos(457.*(hy+hx*.42));
    float belly=hy+.31*hx-.007*sin(hp.x*31.)+waver;
    float ripple=hy-.24*hx+.012*sin(hp.x*21.+.9)+waver;
    float folds=(hPleat(belly-.166,.014)+.68*hPleat(belly-.21,.013))*smoothstep(.024,.124,hx);
    folds+=.75*hPleat(ripple-.129,.014)*hBand(hp.x+.028,.137);
    folds+=.86*hPleat(ripple-.274,.013)*smoothstep(.032,.156,hx);
    folds+=.7*hPleat(hy+.52*hx-.448+waver,.012)*smoothstep(.047,.122,hx);
    folds+=hRear*.65*hPleat(hy-.32*hx-.302+waver,.017);
    folds*=opening*(1.+press);
    float sweat=clamp(.65*hBand(hy-.406,.09)*smoothstep(.087,.169,hx)+
     .52*hRear*hBand(hx,.062)*hBand(hy-.391,.149)+.40*hBand(hy-.104,.037)+.24*grain,0.,1.);
    vec3 hemp=vec3(.884,.91,.952)*(.969+.47*yarn.r+.34*bundle.r+.19*slub.r+.38*grain+.239*folds-.27*sweat);
    hemp*=1.-.37*trench-.25*hBand(edge+.023,.013)*hFront*opening;
    hemp=mix(hemp,vec3(.265,.352,.35)+.3*yarn.r,piping*mix(.54,.9,upperFront));
    hemp+=vec3(.46,.34,.23)*stitch*thread;
    diffuseColor.rgb*=hemp;
    hDepth=.00145*yarn.r+.00068*bundle.r+.00055*slub.r+.0034*folds+.0017*piping-.0019*trench+.00076*stitch;
    hRough=.88+.1*grain-.18*sweat+.08*yarn.r;
   }else if(clothCut.w<1.5){
    float t=-hy+.34*(hx-.11)+waver+.014*sin(34.*hx+15.*hz+hy*9.);
    float v=-hy-.59*(hx-.11)+.16*hz+waver+.012*cos(41.*hx-18.*hz+hy*7.);
    float knee=hBand(hy+.456,.096);
    float crease=hPleat(t-.364,.014)*hBand(hx-.127,.071)+.87*hPleat(t-.408-.3*hz,.012);
    crease+=hPleat(v-.493,.014)*hBand(hx-.103,.073)+.71*hPleat(v-.53+.36*hz,.013);
    crease+=.87*hPleat(v-.129,.016)*hBand(hx-.089,.101)+.52*hPleat(v-.181,.019)*hRear;
    crease+=.84*hPleat(t-.714,.014)*hBand(hx-.115,.056);
    crease*=.96+.65*press-.74*hFront*knee;
    float sideCut=abs(hz+.011+.006*sin(12.*hy));
    float side=smoothstep(.12,.151,hx);
    float welt=side*hBand(sideCut,.006+hAA);
    float stitch=side*hBand(sideCut-.011,.0019+.44*hAA);
    float splash=smoothstep(.586,.832,-hy+.085*dye.b+.038*slub.b);
    float wear=clamp(.73*knee*hFront+.54*hRear*hBand(hy+.086,.092)+.45*stitch+.25*dye.b,0.,1.);
    diffuseColor.rgb*=vec3(.97,1.02,1.06)*(1.+.48*yarn.g+.28*bundle.g+.58*grain+.32*crease-.4*welt-.46*splash);
    diffuseColor.rgb+=vec3(.031,.035,.032)*wear;
    hDepth=.0014*yarn.g+.0006*bundle.g+.0033*crease-.0021*welt+.0011*stitch;
    hRough=.864+.14*grain-.14*wear-.28*splash;
   }else{
    hRough=.67+.18*grain-.21*smoothstep(.88,.99,-hy);
    diffuseColor.rgb*=.87+.5*yarn.g+.47*grain;
    hDepth=.001*yarn.g;
   }
  `).replace('#include <roughnessmap_fragment>',`
   float roughnessFactor=clamp(hRough,.38,.978);
  `).replace('#include <normal_fragment_maps>',`
   // Surface gradient in view space. One height field crosses all panels.
   vec3 hpX=-dFdx(vViewPosition),hpY=-dFdy(vViewPosition);
   vec3 hs=cross(hpY,normal),ht=cross(normal,hpX);
   float hDet=dot(hpX,hs);
   vec3 relief=(dFdx(hDepth)*hs+dFdy(hDepth)*ht)*sign(hDet)/max(abs(hDet),1.e-9);
   normal=normalize(normal-relief*min(1.,.53/max(length(relief),.0001)));
  `)
 }
 return mat
}

// Evaluate the same local pose for the CPU vertex queries, the depth pass,
// and the colour pass. This is deliberately independent of elapsed time.
class TrainingSkin extends T.SkinnedMesh {
 updateMatrixWorld(force){
  if(this.drivers){
   const weights=this.morphTargetInfluences
   for(const {arm,fore,index} of this.drivers){
    const a=arm.quaternion,f=fore.quaternion
    // Z and Y components of the rotated upper arm axis (local -Y).
    const reach=-2*(a.y*a.z+a.x*a.w)
    weights[index]=Math.tanh(2*reach)
    weights[index+1]=ramp(.035,1.06,2*(a.x*a.x+a.z*a.z))
    weights[index+2]=ramp(.055,1.65,2*(f.x*f.x+f.z*f.z))
   }
   // An occluded silhouette with the same skin must use the same poses.
   for(const child of this.children)if(child.geometry===this.geometry&&child.skeleton===this.skeleton)
    child.morphTargetInfluences=weights
  }
  super.updateMatrixWorld(force)
 }
}

// Bake a relative normal for every corrective. Sharing the UV-seam normals
// matters on the bent forearm as much as in the neutral pose.
function finishSkin(g,weld,shapes){
 const normalAt=geo=>{
  geo.computeVertexNormals()
  const normal=geo.attributes.normal,b=new T.Vector3(),q=new T.Vector3()
  for(const [i,j] of weld){
   if(i===j)continue
   b.fromBufferAttribute(normal,i).add(q.fromBufferAttribute(normal,j)).normalize()
   normal.setXYZ(i,b.x,b.y,b.z);normal.setXYZ(j,b.x,b.y,b.z)
  }
  return normal.array
 }
 const normals=normalAt(g),base=g.attributes.position.array
 const temp=new T.BufferGeometry(),work=new T.BufferAttribute(base.slice(),3)
 temp.setAttribute('position',work);temp.setIndex(g.index)
 g.morphTargetsRelative=true
 g.morphAttributes.position=[];g.morphAttributes.normal=[]
 for(const {name,change} of shapes){
  const delta=new T.BufferAttribute(new Float32Array(base.length),3)
  delta.name=name
  for(let i=0;i<change.length;i+=4)delta.setXYZ(change[i],change[i+1],change[i+2],change[i+3])
  for(let i=0;i<base.length;i++)work.array[i]=base[i]+delta.array[i]
  const n=normalAt(temp).slice()
  for(let i=0;i<n.length;i++)n[i]-=normals[i]
  g.morphAttributes.position.push(delta)
  g.morphAttributes.normal.push(new T.BufferAttribute(n,3))
 }
}

// All coordinates below are relative to the bind pelvis. The actor root and
// its optional uniform scale enter through the bind matrix exactly once.
export function buildTrainingBody(rig){
 const {profile:p,root,body,torso,head,limbs}=rig
 let panel=0
 const panels=[],finish=[],points=[],uv=[],dye=[],weights=[],joints=[],triangles=[]
 const colors=new Map(),bones=[body,torso,head,...limbs.flatMap(l=>[l.arm,l.fore,l.hand,l.thigh,l.shin,l.ankle])]
 const shapes=[]
 const drivers=limbs.map(({side,arm,fore})=>{
  const index=shapes.length
  for(const name of ['reach','lift','flex'])shapes.push({name:arm.name+'.'+name,change:[]})
  return {side,arm,fore,index}
 })
 const sculpt=(s,channel,i,x,y,z)=>{
  const id=drivers[s<0?0:1].index+channel
  shapes[id].change.push(i,s*x,y,z)
 }
 const paint=(c,k=1)=>{if(!colors.has(c))colors.set(c,new T.Color(c));const t=colors.get(c);dye.push(k*t.r,k*t.g,k*t.b)}
 const blend=(first,second=first,f=0)=>[bones.indexOf(first),bones.indexOf(second),clamp(f)]
 function pin(x,y,z,c,tint,bind,u=0,v=0){
  const i=points.length/3
  panels.push(panel);points.push(x,y+p.height,z);paint(c,tint);uv.push(u,v)
  finish.push(+(c===warm||c===0xb57957||c===0xb97f5f),+(c===red||c===cord))
  joints.push(bind[0],bind[1],0,0);weights.push(1-bind[2],bind[2],0,0)
  return i
 }
 // Loops pass from the crown to the sole. The last sector has a distinct
 // texture coordinate. Its normal is welded after solving the entire surface.
 const weld=[]
 const loop=(n,fn)=>{
  const row=[]
  for(let j=0;j<=n;j++)row.push(fn(tau*j/n,j/n,j))
  weld.push([row[0],row[n]])
  return row
 }
 function join(a,b){
  if(!a)return b
  for(let i=0;i<a.length-1;i++)
   if(a[i]!=null&&a[i+1]!=null&&b[i]!=null&&b[i+1]!=null)
    triangles.push(a[i],b[i],a[i+1],a[i+1],b[i],b[i+1])
  return b
 }
 const spine=y=>blend(body,torso,ramp(.005,.27,y))
 const h=p.shoulderY
 let line
 // Neck, collar and the sloping trapezius. The neckline and waist lie on
 // the same weighted surface as the rib cage, even in a deep forward bend.
 const rows=[
  [p.neck-.028,.052,.054,-.01,warm],[p.neck-.063,.054,.055,-.012,warm],
  [h+.105,.056,.057,-.01,warm],[h+.084,.063,.065,-.011,warm],
  [h+.081,.068,.069,-.011,teal],[h+.076,.079,.074,-.01,teal],
  [h+.074,.082,.077,-.01,trim],[h+.071,.086,.078,-.01,flax],
  ...Array.from({length:21},(_,j)=>{
   const i=j-4
   return [h+.038-.012*i,0,0,0,flax,i]
  }),
  [h-.166,.177,.114,-.003,flax],[h-.177,.175,.114,-.003,flax],
  [.291,.172,.113,-.002,flax],[.275,.169,.11,-.001,flax],[.252,.163,.109,0,flax],
  [.211,.146,.103,-.001,flax],[.175,.14,.100,-.004,flax],
  [.15,.139,.101,-.006,flax],[.128,.139,.104,-.008,flax],
  [.105,.143,.107,-.009,flax],[.094,.145,.108,-.009,flax],
  [.086,.15,.113,-.009,red],[.079,.151,.114,-.009,red],
  [.076,.151,.114,-.009,trim],[.073,.15,.113,-.009,red],
  [.057,.148,.113,-.009,red],[.043,.151,.116,-.01,red],
  [.029,.154,.119,-.011,red],[.026,.155,.119,-.011,cord],
  [.018,.155,.118,-.011,ink],[.006,.16,.119,-.012,indigo],
  [-.024,.17,.121,-.014,indigo]
 ]
 // On each side a 16 by 12 opening in the torso has a perimeter of 56.
 // Its edge follows the armhole around the acromion and under the axilla.
 // Keep those exact vertex IDs, including at the four changes in direction.
 const n=64,span=56,openings=new Map([[-1,[]],[1,[]]])
 function chest(j,i,a){
  const t=min(12,max(0,i)),front=j<=16
  const slot=j<=8?6-t:j>=24?22+t:t===0?j-2:58-j
  const k=sin(tau*slot/span),l=cos(tau*slot/span)
  const borderX=.136+.02*k*k+.012*max(0,-k)
  const borderY=h-.037+.095*k+.002*k*k
  const borderZ=-.006+.091*l
  const f=min(1,j/8,(32-j)/8),arc=(1-cos(.82*f))/(1-cos(.82))
  const level=h+.038-.012*t
  const centre=front?.103+.019*bell(t-9,5):-.109-.016*bell(t-8,5)
  let x=borderX*sin(.82*f)/sin(.82)
  let y=mix(level,borderY,arc)
  let z=mix(centre,borderZ,arc)
  if(i<0){
   const w=-i/5
   x=mix(x,.086*abs(sin(a)),w)
   y=mix(y,h+.071,w)
   z=mix(z,-.01+.078*cos(a),w)
  }else if(i>12){
   const w=(i-12)/5
   x=mix(x,.179*abs(sin(a)),w)
   y=mix(y,h-.156,w)
   z=mix(z,-.002+.116*cos(a),w)
  }
  return [x,y,z,slot]
 }
 for(const [level,rx,rz,cz,c,zone] of rows){
  line=join(line,loop(n,(a,u,j)=>{
   const side=sin(a),s=j>32?-1:1,l=min(j,n-j)
   if(zone>0&&zone<12&&l>8&&l<24)return null
   const [dist,y,depth,slot]=zone==null?[abs(side)*rx,level,cz+rz*cos(a)]:chest(l,zone,a)
   const x=s*dist,z=cos(a),face=max(0,z),back=max(0,-z)
   const waist=bell(y-.135,.066),rib=bell(y-h+.091,.105)
   const stitch=bell(dist-.11-.35*(y-.28),.005)
   const pec=(.021*bell(dist-.084,.064)-.008*bell(x,.017))*bell(y-h+.080,.068)
   const clavicle=.011*bell(y-h+.013-.21*dist,.015)*bell(dist-.092,.068)
   const blade=bell(y-h+.084-.19*dist,.079)*bell(dist-.104,.052)
   const spineEdge=bell(y-h+.028-.19*dist,.019)*bell(dist-.093,.081)
   const scapula=.035*blade+.011*spineEdge+.012*bell(dist-.051,.031)*rib
   const groove=.014*bell(x,.023)*bell(y-.33,.2)
   const wrap=(.0024*sin(98*y+2.4*side)+.002*sin(164*y-4*z))*waist
   const tension=.004*sin(106*(y+.37*dist)+.6*side)*bell(y-.323,.055)*bell(dist-.113,.06)
   const folds=.0023*sin(8*a+3*y)*bell(y-.265,.149)+wrap+tension
   const collar=bell(y-h-.085,.031)
   const trap=.012*bell(dist-.074,.05)*bell(y-h-.075,.046)
   const dy=-.039*face**4*collar-.01*back*collar+trap+
      .009*side*bell(y-.052,.044)+waist*.007*sin(5*a+1)+.008*abs(side)*bell(y+.024,.04)
   const tone=(1-.19*stitch-.10*back*bell(x,.017)-.065*rib*face*bell(x,.012))*
     (1+wrap*20+.038*sin(13*a+17*y)-.16*bell(y-.089,.011))
   const v=y>.575?blend(torso,head,ramp(.566,.66,y)):spine(y)
   const idx=pin(x+side*folds,y+dy,depth+z*folds+face*(pec+clavicle)-back*(scapula-groove),c,tone,v,7*u,6*y)
   if(zone>=0&&zone<=12&&l>=8&&l<=24)
    openings.get(s)[(s*slot+span)%span]=idx
   if(y>.22&&dist>.001){
    const tissue=ramp(0,.133,dist)*bell(y-h+.041,.125)
    const bladeMove=back*blade*ramp(0,.04,dist)
    sculpt(s,0,idx,.018*bladeMove-.004*tissue,.011*bladeMove,
     .016*tissue+.016*bladeMove-.009*back*spineEdge*ramp(0,.06,dist))
    sculpt(s,1,idx,.006*tissue,.039*tissue+.009*bladeMove,-.008*bladeMove)
   }
   return idx
  }))
 }
 const hips=line
 // Each trouser leg takes half the pelvis loop. The inside edges share a
 // crotch curve so a high knee cannot open a gap at the top of the thigh.
 for(const {side:s,thigh,shin,ankle,arm,fore,hand} of limbs){
  panel=1
  const hip=p.hipY,knee=hip-p.thigh,heel=knee-p.shin
  line=loop(n,(a,u,i)=>{
   if((s>0&&i<=n/2)||(s<0&&i>=n/2))return hips[i]
   if(i===0||i===n)return hips[0]
   const z=cos(a),k=sin(a)**2
   return pin(0,-.024-.086*sqrt(k),-.014+.121*z,indigo,.77,blend(body),7*u,-.3)
  })
  const leg=[
   [.039,.094,.126,-.015],[.078,.096,.122,-.014],[.11,.094,.118,-.012],
   [.15,.092,.111,-.009],[.19,.089,.105,-.003],[.233,.084,.098,.001],
   [.28,.079,.092,.004],[.328,.069,.082,.005],[.357,.064,.073,.006],
   [.387,.060,.068,.007],[.411,.061,.069,.008],[.43,.061,.068,.008],
   [.453,.057,.063,.006],[.469,.054,.06,.003],[.487,.053,.059,-.004],
   [.516,.057,.064,-.01],[.55,.061,.07,-.014],[.59,.063,.069,-.017],
   [.627,.06,.064,-.017],[.674,.053,.059,-.015],[.706,.047,.055,-.012],
   [.742,.041,.05,-.008],[.765,.038,.047,-.005],[.797,.038,.046,0],
   [.815,.04,.05,0],[.844,.038,.048,.002],[.864,.031,.041,.005]
  ]
  for(const [v,rx,rz,oz] of leg){
   const y=v<.429?hip-v*p.thigh/.429:knee-(v-.429)*p.shin/.404
   line=join(line,loop(n,(a,u)=>{
    const k=sin(a)*s,l=cos(a),patella=bell(v-.427,.04),tibia=bell(v-.581,.125)
    const inner=bell(k+1,.45),outer=bell(k-1,.4)
    const quad=.007*bell(v-.224,.11)*outer+.008*bell(v-.334,.063)*inner
    const inset=.005*bell(l,.36)*patella
    const pinch=.009*max(0,-l)*bell(v-.453,.05)
    const slack=.0019*sin(v*195+3*l+4*k)*(bell(v-.366,.041)+bell(v-.739,.055))
    const r=rx+quad+inset+slack
    const x=s*(min(.102,p.hips)-.018*bell(v-.070,.117)+r*k)
    const z=oz+l*(rz+quad+slack-pinch)+(.006*tibia+.004*patella)*max(0,l)**9
    const bind=v<.2?blend(body,thigh,ramp(-.05,.105,v)):v<.64?
      blend(thigh,shin,ramp(.362,.494,v)):blend(shin,ankle,ramp(.77,.85,v))
    const seam=outer*bell(l-.06,.11)
    const color=v>.775?ink:v>.745?thread:l>0&&k>.986?teal:indigo
    return pin(x,y,z,color,1+.12*patella+.41*seam+slack*60-.10*inner,v<.2?
      blend(body,thigh,bind[2]*(1-.75*inner*bell(v,.079))):bind,4*u,6*v)
   }))
  }
  panel=3
  // Cloth shoes have a low instep, cupped heel and broad toe. Match the
  // physical sole used by the ankle solver rather than offsetting the legs.
  line=null
  for(const [e,w,d,o,c] of [
    [.044,.036,.047,-.002,ink],[.028,.044,.056,0,ink],[.021,.045,.06,.002,thread],
    [.016,.046,.064,.004,ink],[-.001,.047,.078,.012,ink],
    [-.025,.05,.106,.035,teal],[-.034,.051,.125,.051,teal],[-.043,.053,.132,.056,teal],
    [-.057,.055,.139,.06,ink],[-.075,.056,.141,.06,ink],[-.083,.057,.14,.06,thread],
    [-.089,.058,.141,.06,cord],[-.104,.057,.14,.06,cord],[-.112,.052,.131,.059,ink],[-.112,.001,.002,.057,ink]
   ]){
   line=join(line,loop(32,(a,u)=>{
    const toe=max(0,cos(a)),k=sin(a)
    const lift=.017*toe**4*ramp(0,-.098,e)
    return pin(p.hips*s+w*k*(1+.17*cos(a))-.007*s*toe,heel+e*p.sole/.112+lift,o+d*cos(a),
      c,1+.08*cos(6*a),blend(ankle),4*u,6*e)
   }))
  }
  // Guide each loop separately at the armpit, front and shoulder crest.
  // The first four loops turn the sleeveless binding back against the skin.
  // The inner curve climbs *up* to the fold before descending into the arm.
  const socket=openings.get(s)
  line=socket.concat(socket[0])
  const across=p.shoulders-.226
  for(const [xi,xc,xo,yi,yc,yo,d,o,w,c,gain] of [
   [.173,.145,.165,-.125,-.037, .058,.094,-.006,.016,flax,1],
   [.176,.151,.172,-.122,-.037, .058,.095,-.006,.032,teal,1.1],
   [.179,.155,.176,-.119,-.037, .057,.094,-.006,.044,trim,.89],
   [.180,.156,.177,-.117,-.037, .053,.090,-.006,.048,teal,.65],
   [.182,.160,.182,-.115,-.037, .052,.088,-.005,.064,warm,.75],
   [.185,.168,.191,-.113,-.037, .051,.086,-.004,.095,warm,.92],
   [.188,.176,.203,-.112,-.037, .049,.085,-.004,.134,warm,1],
   [.191,.183,.215,-.112,-.038, .046,.086,-.004,.18,warm,1],
   [.193,.190,.227,-.114,-.040, .043,.088,-.003,.23,warm,1],
   [.194,.196,.237,-.117,-.043, .039,.089,-.003,.28,warm,1],
   [.193,.202,.247,-.120,-.047, .034,.088,-.002,.34,warm,1],
   [.191,.207,.257,-.123,-.053, .026,.086,-.002,.405,warm,1],
   [.188,.211,.266,-.126,-.061, .017,.083,-.002,.47,warm,1],
   [.185,.215,.274,-.129,-.070, .006,.080,-.002,.53,warm,1],
   [.182,.218,.280,-.132,-.080,-.008,.078,-.002,.595,warm,1],
   [.179,.221,.284,-.135,-.091,-.023,.076,-.001,.66,warm,1],
   [.176,.223,.286,-.138,-.103,-.041,.074,-.001,.73,warm,1],
   [.173,.224,.286,-.143,-.114,-.059,.071,-.001,.8,warm,1],
   [.171,.225,.285,-.149,-.125,-.078,.069,0,.865,warm,1],
   [.170,.226,.283,-.154,-.136,-.098,.067,0,.925,warm,1],
   [.170,.226,.282,-.160,-.148,-.121,.066,0,.97,warm,1],
   [.170,.226,.281,-.167,-.161,-.145,.066,0,.994,warm,1]
  ]){
   panel=c===warm?2:0
   line=join(line,loop(span,(a,u)=>{
    const k=sin(a)*s,z=cos(a),inside=max(0,-k),outer=max(0,k)
    const rise=ramp(.045,.55,w),fall=ramp(1.02,.58,w)
    const deltoid=rise*fall
    const high=yc+.5*k*(yo-yi)+k*k*(.5*(yo+yi)-yc)
    const axis=xc+.5*k*(xo-xi)+k*k*(.5*(xo+xi)-xc)
    const groove=.006*bell(w-.22-.15*outer,.112)*max(0,z)
    const wing=.004*bell(w-.44,.245)*max(0,-z)*max(0,-z)
    const ruffle=.004*bell(k-.47-.24*w,.24)*deltoid-
     .004*bell(w-.85-.11*outer,.11)*max(0,-z)
    const x=axis+across*ramp(0,.68,w)+k*(ruffle+wing)
    const depth=o+z*(d+ruffle+wing-groove)-.005*inside*deltoid
    const blendArm=clamp(w+w*(1-w)*(.40*outer-.68*inside))
    const idx=pin(s*x,h+high-.005*outer*bell(w-.12,.21),depth,c,gain*(1-.30*inside*(1-w)-12*groove+.035*outer),
     blend(torso,arm,blendArm),2*u,high*6)
    // Slide the shoulder blade with arm swing. On high reaches the
    // trapezius rises and the underside opens around the joint.
    const joint=(1-w)*bell(high+.041,.125)
    sculpt(s,0,idx,(-.004+.008*max(0,-z))*joint,.004*max(0,-z)*joint,
     (.016+.008*max(0,-z))*joint+.01*deltoid)
    sculpt(s,1,idx,.006*joint+.012*outer*deltoid,.039*joint+.02*deltoid*(outer-.66*inside),
     -.005*max(0,-z)*joint+.009*z*deltoid)
    sculpt(s,2,idx,.002*k*rise*ramp(.68,1,w),0,.007*max(0,z)*rise*ramp(.68,1,w))
    return idx
   }))
  }
  // The elbow fold, olecranon and tendon have different longitudinal
  // profiles. The posterior side must remain convex through flexion.
  for(const [v,r,d,o,c=warm] of [
    [.177,.055,.065,0],[.189,.055,.065,0],[.204,.055,.064,.001],
    [.218,.054,.063,.001],[.232,.053,.062,.002],[.245,.051,.060,.002],
    [.258,.049,.057,.001],[.270,.047,.054,0],[.280,.046,.051,-.001],
    [.290,.045,.048,-.002],[.300,.044,.046,-.003],[.308,.043,.044,-.004],
    [.315,.043,.043,-.005],[.322,.043,.042,-.006],[.328,.043,.042,-.007],
    [.334,.043,.042,-.007],[.340,.043,.042,-.007],[.346,.043,.043,-.006],
    [.352,.043,.044,-.004],[.359,.044,.045,-.002],[.366,.045,.046,0],
    [.374,.046,.048,.001],[.384,.047,.049,.002],[.395,.048,.05,.003],
    [.407,.048,.051,.004],[.421,.047,.051,.005],[.438,.046,.051,.005],
    [.455,.044,.049,.005],[.473,.042,.046,.005],[.493,.04,.044,.004],
    [.514,.038,.042,.004],[.533,.036,.04,.003],[.551,.034,.038,.002],
    [.568,.032,.036,.001],[.587,.031,.035,0],
    [.605,.030,.035,0],[.61,.031,.036,0,cord],[.616,.032,.037,0,red],
    [.627,.032,.036,0,red],[.636,.031,.036,0,cord],[.65,.03,.035,0,cord],
    [.66,.028,.034,0,warm],[.676,.028,.036,0],[.69,.024,.029,.002]]){
   const y=v<.337?h-v*p.upperArm/.337:h-p.upperArm-(v-.337)*p.forearm/.33
   line=join(line,loop(span,(a,u)=>{
    const k=s*sin(a),z=cos(a),outer=max(0,k),inside=max(0,-k)
    const front=max(0,z),back=max(0,-z),bend=bell(v-.337,.034)
    const biceps=bell(v-.221,.061)*ramp(.167,.208,v)
    const triceps=bell(v-.23,.066)*ramp(.167,.216,v)
    const olecranon=bell(v-.333,.019)*back**6
    const hollow=bell(v-.328-.005*k,.011)*front**3
    const tendon=bell(v-.433,.074)*bell(k-.69+1.4*(v-.4),.29)*front
    const flexor=bell(v-.397,.056)*inside
    const mass=.006*triceps*back+.006*biceps*front**3+.011*olecranon-
     .004*hollow+.006*tendon+.004*flexor+.005*bend*abs(k)**5+.0025*bell(v-.322,.051)*back
    const x=s*(p.shoulders+k*(r+mass)+.003*bell(v-.4,.042))
    // Share the inside bend over a wider interval. A very short blend
    // would reverse the skin along the inner radius at a right angle.
    const spread=.052+.043*front+.026*inside
    const bind=v<.5?blend(arm,fore,ramp(.337-spread,.337+spread,v)):
     blend(fore,hand,ramp(.643,.683,v)*.72)
    const idx=pin(x,y,o+z*(d+mass),c,1-.08*inside-.08*hollow+.075*outer+.05*triceps*back,bind,2*u,4*v)
    const belly=bell(v-.207,.068),bone=bell(v-.337,.035)
    const bulge=.005*belly+.006*bone+.003*flexor
    sculpt(s,2,idx,k*bulge,.006*biceps*front-.004*flexor,
     .010*belly*front**2-.005*triceps*back-.021*bone*back**3-.003*hollow-
     .008*bell(v-.337,.048)*front**2+.006*tendon)
    return idx
   }))
  }
  // Relaxed half-closed hands. Separate tapered fingers and thumbs share
  // the wrist's orientation, including the existing two-handed grip.
  const wrist=h-p.upperArm-p.forearm,held=blend(hand)
  function knuckle(x,y,z,w,l,d,angle,c){
   let prev
   for(let j=0;j<=8;j++){
    const b=.001+(PI-.002)*j/8,ca=cos(angle),sa=sin(angle)
    prev=join(prev,loop(12,(a,u)=>{
     const i=w*sin(a)*sin(b),v=l*cos(b)
     return pin(s*p.shoulders+x+i*ca-v*sa,wrist+y+v*ca+i*sa,z+d*cos(a)*sin(b),c,.98+.05*cos(a),held,u,b)
    }))
   }
  }
  knuckle(0,-.025,0,.03,.052,.045,0,warm)
  for(let j=0;j<4;j++){
   const z=.032-.021*j,len=[.026,.029,.027,.022][j]
   knuckle(-.004*s,-.064+.004*j,z,.012,len,.0108,-s*.35,0xb57957)
   knuckle(-.023*s,-.084+.004*j,z,.011,.019,.0101,-s*1.25,warm)
  }
  knuckle(-.024*s,-.024,.032,.014,.033,.016,-s*.73,warm)
  knuckle(-.043*s,-.044,.023,.011,.021,.014,-s*.43,0xb97f5f)
 }
 const g=new T.BufferGeometry()
 for(const [key,ar,k] of [['position',points,3],['uv',uv,2],['color',dye,3],['skinWeight',weights,4]])
  g.setAttribute(key,new T.Float32BufferAttribute(ar,k))
 g.setAttribute('panel',new T.Float32BufferAttribute(panels,1))
 g.setAttribute('finishMask',new T.Float32BufferAttribute(finish,2))
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
 g.setIndex(triangles)
 finishSkin(g,weld,shapes)
 const mesh=new TrainingSkin(g,clothSurface(p.height))
 mesh.drivers=drivers
 mesh.name='练功服 · 贴身蒙皮'
 mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false
 root.add(mesh)
 root.updateMatrixWorld(true)
 mesh.bind(new T.Skeleton(bones),root.matrixWorld)
 const hair=buildPortrait(head)
 return {mesh,hair}
}
