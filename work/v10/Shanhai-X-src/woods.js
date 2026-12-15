// Layered slate, wind-trained pines and weathered deciduous thickets. World coordinates.
import * as T from 'three'
export function makeWoods(scene) {
 const {sin,cos,PI,pow,min,max,abs,floor,hypot}=Math, tau=2*PI
 let seed=2728073
 const rand=(a=0,b=1)=>a+(b-a)*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),
 pick=a=>a[floor(rand()*a.length)],mix=(a,b,f)=>a+(b-a)*f, sat=f=>max(0,min(1,f)), V=(x,y,z)=>new T.Vector3(x,y,z),
 at=(a,r,y)=>V(sin(a)*r,y,-cos(a)*r), off=(p,a,d,h)=>at(a,d,h).add(p),
 brown=[0x503827,0x73583b,0x504434,0x67513d], greens=[0x617143,0x495c3d,0x445b4d,0x506c59,0x3e5341,0x737241], ochre=[0x935230,0x835837,0x9d723c,0x764431,0x995932,0xb98645,0x9c613a,0x986647]
 function tint(hex,k=1){return new T.Color(hex).multiplyScalar(k)}
 
 // Tileable pigment, split lines and roughness at three scales.
 const table=Float32Array.from({length:65536},()=>rand())
 function noise(x,y,s,t=s) {
  x*=s;y*=t;const i=floor(x),j=floor(y)
  let a=x-i,b=y-j;a*=a*(3-2*a);b*=b*(3-2*b)
  const l=i&(s-1),r=(i+1)&(s-1),u=(j&(t-1))<<8,v=((j+1)&(t-1))<<8
  return mix(mix(table[l+u],table[r+u],a),mix(table[l+v],table[r+v],a),b)
 }
 function finish(pixels,n,srgb){
  const tex=new T.DataTexture(pixels,n,n,T.RGBAFormat)
  tex.wrapT=tex.wrapS=T.RepeatWrapping;tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
  if(srgb)tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=2;tex.needsUpdate=true;return tex
 }
 // Periodic cellular joints. The gap between nearest planes marks a fracture,
 // while the id of each plate controls its mineral colour and recession.
 function fault(u,v,s,t){
  u*=s;v*=t
  let x0=floor(u),y0=floor(v),f=9,g=9,plate=0
  for(let y=y0-1;y<=y0+1;y++)for(let x=x0-1;x<=x0+1;x++){
   let key=(x&(s-1))+((y&(t-1))<<8)
   let dx=x-u+.14+.72*table[key],dy=y-v+.14+.72*table[key^32427]
   let r=dx*dx+dy*dy+.34*abs(dx*dy)
   if(r<f){g=f;f=r;plate=table[key^49713]}else if(r<g)g=r
  }
  return {gap:(g-f)/(.53+f+g),plate}
 }
 function stratum(bark){
  // RGB is albedo, A is the growth mask. The second texture holds
  // two normal components, ambient occlusion and roughness, in order.
  const n=512, data=new Uint8Array(n*n*4), relief=new Uint8Array(n*n*4), h=new Float32Array(n*n)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const k=4*(j*n+i),x=i/n,y=j/n, a=noise(x,y,4),b=noise(x+.23,y+.46,8),c=noise(x,y,32),d=noise(x,y,128),e=rand()
   let value,ao,hue,gloss,moss
   if(bark){
    const u=x+.105*a+.036*b+.014*c+.004*d+.0018*e,v=y+.048*b+.016*c+.008*d
    let seam=fault(u,v,16,8),flake=fault(u,v,32,16)
    let deep=sat(1-4.7*seam.gap),split=sat(1-6*flake.gap),fibre=noise(u,v,128,16)
    let grain=noise(u,v,256,64)
    ao=(1-.68*deep)*(1-.38*split)
    let r=.22*seam.plate+.15*flake.plate+.19*fibre+.12*grain+.09*e+.09*d-.24*deep-.12*split
    h[k>>2]=r
    value=.36+.94*r+.21*b+.16*grain-.16*deep-.08*split
    hue=-.021+.13*(b-.5)-.13*deep
    gloss=.83+.15*c
    moss=sat(.69*a+.19*b+.28*d+.22*e-.23)
   } else {
    // Break long seams by cross-cutting the bedding with displaced joints.
    const u=x+.124*a+.039*b+.019*c+.006*d+.002*e
    const v=y+.046*noise(x+.1,y,4)+.021*b+.009*c+.004*d+.0026*e
    const seam=fault(u+.041*sin(tau*v),v+.028*sin(tau*u),4,8)
    const shelf=fault(u+.024*seam.plate,v+.017*sin(tau*u)+.018*seam.plate,8,32)
    const grain=noise(u,v,128,256), gabbro=noise(u,v,16,64),salt=noise(u,v,8,16)
    const fracture=sat((noise(x+.2,y+.47,8,8)+.21*c-.25)*2)
    const joint=sat(1-seam.gap*12)*fracture,wear=sat(1-seam.gap*3.2)*fracture,chip=sat(1-shelf.gap*8)*sat((salt-.23)*3)
    const vein=sat(1-abs(noise(u+.16,v+.77,8,8)-.54)*27)*sat((gabbro-.27)*3.8)
    const ledge=sat(1-abs(noise(u,v,8,32)-.4)*11)*sat((b-.16)*1.7)
    const flint=sat((.53*d+.33*grain+.14*e-.66)*8)
    ao=(1-.77*joint)*(1-.33*wear)*(1-.54*chip)*(1-.36*ledge)
    let r=.16*seam.plate+.18*shelf.plate+.12*gabbro+.09*d+.08*grain+.07*e+.07*c
    h[k>>2]=r-.31*joint-.13*wear-.16*chip-.1*ledge+.076*vein+.026*flint
    hue=.135*(a-.5)+.083*(salt-.56)+.032*(seam.plate-.5)
    value=.227+.91*r+.22*a+.19*salt+.34*vein+.17*flint-.215*joint-.087*wear-.154*chip-.15*ledge
    gloss=.65+.23*c+.09*joint-.14*vein
    moss=sat(.42*b+.37*c+.26*d+.11*e+.16*salt-.14)
   }
   data[k]=255*sat(value+hue);data[k+1]=255*sat(value);data[k+2]=255*sat(value-hue*1.2);data[k+3]=255*moss
   relief[k+2]=255*ao;relief[k+3]=255*sat(gloss)
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const k=j*n+i, m=n-1
   let dx=(h[j*n+((i-1)&m)]-h[j*n+((i+1)&m)])*3.6,dy=(h[((j-1)&m)*n+i]-h[((j+1)&m)*n+i])*3.6
   const w=127/Math.sqrt(dx*dx+dy*dy+1)
   relief[4*k]=128+w*dx;relief[4*k+1]=128+w*dy
  }
  const mat=new T.MeshStandardMaterial({map:finish(data,n,true),vertexColors:true,roughness:1,side:T.DoubleSide})
  mat.userData.surface=finish(relief,n,false)
  return mat
 }
 const stone=stratum(false),wood=stratum(true)
 // Twigs and needle sprays painted into cutout textures; no asset downloads.
 function foliage(pine){
  const size=512,cv=document.createElement('canvas');cv.width=cv.height=size;let c=cv.getContext('2d')
  const line=(x,y,u,v,w,k)=>{c.strokeStyle='rgb('+k+','+k+','+k+')';c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
  c.lineCap='round'
  function twig(x,y,a,len,n,w){
   let u=x+sin(a)*len,v=y-cos(a)*len
   line(x,y,u,v,w,floor(rand(66,110)))
   if(n>0){
    const count=pine?5:4
    for(let i=0;i<count;i++) {
     const off=rand(.9,1.1)*(.4+.59*i/(count-1)),drift=i===count-1?rand(-.44,.44):(i%2?1:-1)*rand(.54,1.21)
     twig(mix(x,u,off),mix(y,v,off),a+drift,len*rand(.53,.67),n-1,w*.62)
    }
   }else{
    for(let j=0;j<(pine?10:4);j++){
     let k=floor(rand(80,252)),alpha=a+rand(-1.76,1.76),l=rand(.42,1.18)*len
     const s=rand(.1,1),m=mix(x,u,s),p=mix(y,v,s),dx=sin(alpha)*l,dy=-cos(alpha)*l
     if(pine){
      line(m,p,m+dx,p+dy,rand(1.51,2.16),k)
     }else{
      let w=rand(.153,.32)
      const grad=c.createLinearGradient(m,p,m+dx,p+dy)
      grad.addColorStop(0,'rgb('+(.45*k)+','+(.36*k)+','+(.27*k)+')')
      grad.addColorStop(.61,'rgb('+k+','+(k*rand(.67,1.3))+','+(k*.63)+')')
      grad.addColorStop(1,'rgb('+(k*1.34)+','+(k*1.23)+','+(k*.88)+')')
      c.fillStyle=grad;c.beginPath();c.moveTo(m,p)
      c.quadraticCurveTo(m+dx*.4-dy*w,p+dy*.4+dx*w,m+dx,p+dy)
      c.quadraticCurveTo(m+dx*.76+dy*w,p+dy*.76-dx*w,m,p);c.fill()
      line(m,p,m+dx*.84,p+dy*.84,.73,floor(k*1.13))
     }
    }
   }
  }
  for(let k=-1;k<=1;k++)twig(256,497,rand(-.07,.07)+k*.5,rand(142,164),3,5)
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.NoColorSpace;tex.anisotropy=4
  return new T.MeshLambertMaterial({map:tex,alphaTest:.32,side:T.DoubleSide,vertexColors:true})
 }
 const needles=foliage(true),foliageMat=foliage(false)
 // Undergrowth at the high-water line. Thick central veins and lobed
 // pinnae stay readable as the fronds recede into the mip chain.
 function bracken(){
  const cv=document.createElement('canvas')
  cv.width=cv.height=512
  const c=cv.getContext('2d')
  for(let i=0;i<15;i++){
   const a=rand(-.59,.59),x=rand(195,316),h=rand(228,468)
   const bend=rand(-.23,.23)
   const P=t=>[x+h*(sin(a)*t+t*t*bend),512-h*cos(a)*t]
   c.lineWidth=2.81;c.strokeStyle='#73966a';c.beginPath();c.moveTo(x,512)
   for(let j=1;j<19;j++)c.lineTo(...P(j/18))
   c.stroke()
   const leaf=rand(.82,1.27)
   for(let j=0;j<16;j++)for(let side of [-1,1]){
    const t=.19+.047*j+rand(-.02,.02),[u,v]=P(t)
    const span=h*.11*rand(.89,1.34)*(.28+.72*sin(PI*t))
    const dir=a+side*(1.28-.51*t)+2*t*bend
    const dx=sin(dir)*span,dy=-cos(dir)*span
    const value=floor(leaf*(96+97*t)*rand(.77,1.27))
    c.fillStyle='rgb('+value+','+(1.07*value)+','+(.73*value)+')'
    c.beginPath();c.moveTo(u,v)
    c.quadraticCurveTo(u+.4*dx-.31*dy,v+.4*dy+.31*dx,u+dx,v+dy)
    c.quadraticCurveTo(u+.48*dx+.26*dy,v+.48*dy-.26*dx,u,v);c.fill()
   }
  }
  const map=new T.CanvasTexture(cv)
  map.colorSpace=T.NoColorSpace;map.anisotropy=4
  return new T.MeshLambertMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.33})
 }
 const ferns=bracken()
 // Keep placement independent of the number of samples used by the materials.
 seed=322633611
 let breeze={value:0}
 function tune(material,leaves) {
  material.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n if(gl_FragCoord.w>.243) discard;')
   // Blend the distant buttresses and pine crowns into the same warm
   // sunlit air as the cliff wall. Preserve cool mist near the arena.
   shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
    #ifdef USE_FOG
     float depth=length(vViewPosition);
     float canyon=smoothstep(29.,50.,depth);
     float haze=mix(vFogDepth,depth,canyon);
     float glow=0.;
     #if NUM_DIR_LIGHTS > 0
      glow=pow(max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction)),16.);
     #endif
     vec3 farAir=mix(fogColor,vec3(.925,.724,.492),.82*glow)*.57;
     vec3 localAir=mix(fogColor,farAir,canyon);
     #ifdef FOG_EXP2
      float fogFactor=1.-exp(-.48*fogDensity*fogDensity*haze*haze);
     #else
      float fogFactor=smoothstep(fogNear,fogFar,haze);
     #endif
     gl_FragColor.rgb=mix(gl_FragColor.rgb,localAir,fogFactor);
    #endif`)
   if(!leaves){
    shader.uniforms.uRelief={value:material.userData.surface}
    shader.vertexShader='varying vec3 wPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwPosition=position;')
    shader.fragmentShader='uniform sampler2D uRelief;\nvarying vec3 wPosition;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <opaque_fragment>','outgoingLight*=cavity;\n#include <opaque_fragment>')
   }
   if(material===stone){
    // World-aligned planar projections prevent stretching on shelves and keep
    // mineral seams continuous around boulders, independently of the mesh UVs.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
     vec3 uw=inverseTransformDirection(normal,viewMatrix);
     vec3 face=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
     vec3 p=wPosition*vec3(.164,.215,.164);
     p.y+=.088*p.x-.131*p.z;
     vec3 weights=uw*uw;
     weights*=weights;
     weights/=max(.001,dot(weights,vec3(1.)));
     vec2 sideU=p.zy+vec2(.41,.57),capU=p.xz+vec2(.11,.31),faceU=p.xy;
     vec4 pigment=texture2D(map,sideU,-.35)*weights.x+texture2D(map,capU,-.35)*weights.y+texture2D(map,faceU,-.35)*weights.z;
     vec4 sx=texture2D(uRelief,sideU,-.3),sy=texture2D(uRelief,capU,-.3),sz=texture2D(uRelief,faceU,-.3);
     vec4 relief=sx*weights.x+sy*weights.y+sz*weights.z;
     // A single oblique projection collapses to horizontal stripes on
     // the west bank. Project chips in a second, tilted three-axis frame.
     mat3 fracture=mat3(.80,.60,0.,-.48,.64,.60,.36,-.48,.80);
     vec3 detailPos=fracture*p*3.87;
     vec3 fw=fracture*uw;
     fw*=fw;fw*=fw;fw/=max(.001,dot(fw,vec3(1.)));
     vec4 fine=texture2D(map,detailPos.zy,-.23)*fw.x+texture2D(map,detailPos.xz,-.23)*fw.y+texture2D(map,detailPos.xy,-.23)*fw.z;
     vec4 fx=texture2D(uRelief,detailPos.zy,-.23),fy=texture2D(uRelief,detailPos.xz,-.23),fz=texture2D(uRelief,detailPos.xy,-.23);
     vec4 fineSurface=fx*fw.x+fy*fw.y+fz*fw.z;
     float bed=texture2D(map,p.zy*.64).a*weights.x+texture2D(map,p.xz*.64).a*weights.y+texture2D(map,p.xy*.64).a*weights.z;
     vec3 perturb=vec3(0.,sx.g-.5,sx.r-.5)*weights.x+vec3(sy.r-.5,0.,sy.g-.5)*weights.y+vec3(sz.r-.5,sz.g-.5,0.)*weights.z;
     vec3 chipSlope=vec3(0.,fx.g-.5,fx.r-.5)*fw.x+vec3(fy.r-.5,0.,fy.g-.5)*fw.y+vec3(fz.r-.5,fz.g-.5,0.)*fw.z;
     perturb+=(chipSlope*fracture)*.55;
     normal=normalize(mix(normal,face,.26));
     vec3 slope=mat3(viewMatrix)*perturb;
     normal=normalize(normal+2.96*(slope-normal*dot(normal,slope)));
     float cavity=(.27+.73*relief.b)*(.24+.76*fineSurface.b);
     float moisture=1.-smoothstep(.035,.68,wPosition.y+.33*(bed-.50)-.16*(1.-relief.b));
     float verdure=pigment.a*.45+fine.a*.29+bed*.26+.15*max(uw.y,0.)+.044*moisture;
     float moss=smoothstep(.616,.738,verdure)*(1.-.71*moisture);
     float crust=smoothstep(.654,.76,fine.a+.12*(pigment.g-.5))*(1.-.7*moss);
     vec3 slate=diffuseColor.rgb*pigment.rgb*(.54+fine.rgb*1.08)*(.43+1.16*bed);
     vec3 algae=vec3(.082,.095,.032)*(.25+1.38*fine.g)*(.38+1.19*pigment.g);
     diffuseColor.rgb=mix(slate,algae,moss);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.31,.18)*(.4+fine.g),crust*.71);
     diffuseColor.rgb*=1.-.39*moisture;
     roughnessFactor=clamp(relief.a+.14*moss-.39*moisture-.083*crust,.27,.99);
    `)
   }
   if(material===wood){
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
     vec4 bark=texture2D(map,vMapUv,-.38);
     vec4 grooves=texture2D(uRelief,vMapUv,-.38);
     vec4 peel=texture2D(map,vMapUv*vec2(.67,1.61),-.33);
     vec3 tu=cross(dFdy(-vViewPosition),normal)*dFdx(vMapUv.x)-cross(dFdx(-vViewPosition),normal)*dFdy(vMapUv.x);
     vec3 tangent=tu*inversesqrt(max(dot(tu,tu),1e-15));
     vec3 axis=cross(normal,tangent)*faceDirection;
     normal=normalize(normal+1.84*(tangent*(grooves.r-.5)+axis*(grooves.g-.5)));
     float cavity=.19+.81*grooves.b;
     float wet=1.-smoothstep(.25,1.8,wPosition.y);
     float moss=smoothstep(.53,.81,bark.a*.43+peel.a*.57+.15*wet);
     diffuseColor.rgb*=bark.rgb*(.69+.88*peel.g)*1.47;
     float fleck=smoothstep(.698,.789,peel.a+.25*(bark.g-.4));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.204,.155)*bark.g,fleck);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.093,.039)*(.43+bark.r),moss);
     roughnessFactor=grooves.a-.18*wet;
    `)
   }
   if(leaves){
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
    // Bend the normals over each spray and gently favour the sky-facing tips.
    vec3 sky=mat3(viewMatrix)*vec3(0.,1.,0.);
    vec3 facing=normalize(vViewPosition);
    vec3 tipNormal=vec3(.91*(vMapUv.x-.5),1.42*(leaf.r-.48),.07);
    normal=normalize(.32*normal+.26*facing+sky*(.41+.69*vMapUv.y)+tipNormal);`)
    .replace('#include <map_fragment>',`
    vec4 leaf=texture2D(map,vMapUv,-.23);
    diffuseColor.a*=leaf.a;
    diffuseColor.rgb*=leaf.rgb/max(.4,leaf.a);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.27,.53,.2))),.095);
    float branchOcclusion=.81+.19*sin(woodPosition.x*1.12+woodPosition.z*.61+woodPosition.y*1.93);
    vec3 cool=vec3(.74,.84,.92),warm=vec3(1.079,1.04,.898);
    float light=smoothstep(.024,.84,vMapUv.y*.70+leaf.g*.34+.29*(branchOcclusion-.79));
    diffuseColor.rgb*=mix(cool,warm,light);
    float edgeOn=abs(dot(normalize(vNormal),normalize(vViewPosition)));
    diffuseColor.a*=smoothstep(.039,.244,edgeOn);
    `).replace('#include <opaque_fragment>',`
    float through=0.;
    #if NUM_DIR_LIGHTS > 0
     through=pow(max(0.,dot(normalize(vViewPosition),-directionalLights[0].direction)),4.);
    #endif
    float tip=smoothstep(.2,.94,vMapUv.y);
    outgoingLight*=mix(.48,.90,tip)*(.74+.34*branchOcclusion);
    outgoingLight+=diffuseColor.rgb*vec3(1.21,1.04,.73)*(.084+.144*tip+through*(.16+.83*tip));
    #include <opaque_fragment>`)
    shader.uniforms.windPhase=breeze
    shader.fragmentShader='varying vec3 woodPosition;\n'+shader.fragmentShader
    shader.vertexShader='varying vec3 woodPosition; uniform float windPhase;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      woodPosition=position;
      transformed.x+=uv.y*.039*(.5*sin(position.z*1.04+windPhase*.7+position.y*.96)+sin(position.x*.73+windPhase*1.76));
      transformed.y+=uv.y*.034*sin(position.y*.6+windPhase*2.15+position.x*.91);`)
   }
  }
  material.customProgramCacheKey=()=>leaves?'woodland-breeze-r6':material===stone?'woodland-rock-r6':'woodland-bark-r5'
 }
 tune(wood,false);tune(stone,false);tune(needles,true);tune(foliageMat,true);tune(ferns,true)
 // A tight horizontal bounding polytope per batch avoids submitting the back of
 // the ravine. The foliage is allowed extra reach for the vertex wind offset.
 const bounds=[],axes=16,step=tau/axes,s=sin(step),nx=Array.from({length:axes},(_,j)=>cos(j*step)),nz=Array.from({length:axes},(_,j)=>sin(j*step))
 const frustum=new T.Frustum(), projection=new T.Matrix4()
 function enclose(mesh,xyz) {
  const edge=new Float32Array(axes).fill(-Infinity)
  let low=Infinity,high=-Infinity
  for(let i=0;i<xyz.length;i+=3){
   const x=xyz[i],y=xyz[i+1],z=xyz[i+2]
   low=min(low,y);high=max(high,y)
   for(let j=0;j<axes;j++)edge[j]=max(edge[j],x*nx[j]+z*nz[j])
  }
  bounds.push({mesh,edge,low,high})
 }
 function batch(name,material){
  const xyz=[],rgb=[],uv=[],idx=[]
  function vert(p,color,c,u,v){
   const j=xyz.length/3
   xyz.push(p.x,p.y,p.z);rgb.push(color.r*c,color.g*c,color.b*c);uv.push(u,v);return j
  }
  function belt(j,n){
   for(let i=j;i<j+n;i++)idx.push(i,i+1,i+n+1,i+1,i+n+2,i+n+1)
  }
  function bake(){
   if(!idx.length)return
   let geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere()
   const mesh=new T.Mesh(geo,material);mesh.name=name;mesh.receiveShadow=material===stone||material===wood
   mesh.castShadow=false;scene.add(mesh);enclose(mesh,xyz)
  }
  return {vert,belt,bake,idx}
 }
 let rock,limb,oak,pine
 function outcrop(p,a,w,h,d,detail=1) {
  // Differently tilted bedding planes, overhangs and lithic inclusions.
  const col=tint(pick([0x76787b,0x65625d,0x928d85,0x736d66,0x757a75,0x656b6d]),rand(.75,1.16))
  const ca=cos(a),sa=sin(a),cutX=rand(-.14,.16),cutZ=rand(-.26,.23),tilt=rand(-.22,.21),lean=rand(-.18,.18)
  const sides=detail===2?11:detail?8:5,sideProfiles=[],jag=rand(.38,.72)
  const layers=detail===2?[-.17,0,.24,.42,.46,.48,.63,.7,.72,.76,.94,1,1.02]:detail?[ -.28,.06,.58,.77,.91,1,1.03]:[-.5,.66,1]
  let offset=rand(),uvh=rand(),u=offset
  for(let i=0;i<sides;i++){
   const a=tau*(i+rand(-.19,.16))/sides,warp=q=>Math.sign(q)*pow(abs(q),jag),r=rand(.78,1.12)
   let x=warp(cos(a))*r,z=warp(sin(a))*r
   if(i)u+=hypot(w*(x-sideProfiles[i-1].x),d*(z-sideProfiles[i-1].z))*.28
   sideProfiles.push({x,z,u,wave:rand(-.045,.045),flute:rand(.73,1.1)})
  }
  const moss=tint(pick([0x665f45,0x807a59,0x776d4e,0x674f3b]),rand(.7,1.18))
  let last
  for(let j=0;j<layers.length;j++){
   let q=layers[j],crevice=detail===2&&(j===4||j===8),rr=(j===layers.length-1?.024:q>=1?.65:q>.92?.86:q>.84?.92:crevice?.67:1)*rand(.91,1.08)
   let under=crevice?.33:q<0?.25:q<.1?.53:1
   let m=q>.88?col.clone().lerp(moss,sat((q-.86)*rand(3,9))):col
   let first,shade,pos,firstShade,start
   for(let i=0;i<=sides;i++){
    let E=sideProfiles[i%sides],f=E.wave+rand(-.028,.028)
    if(i===sides){pos=first;shade=firstShade}
    else{
     const xx=(E.x*rr*rand(.93,1.055)+tilt*q)*w,zz=(E.z*rr*rand(.93,1.055)+lean*q)*d
     const y=h*(q+f)+cutX*xx+cutZ*zz
     pos=V(p.x+xx*ca-zz*sa,p.y+y,p.z+zz*ca+xx*sa)
     shade=E.flute*under*rand(.76,1.14)*sat(.28+.64*pos.y)
     if(i===0){first=pos;firstShade=shade}
    }
    let uvX=i===sides?u+hypot(w*(E.x-sideProfiles[sides-1].x),d*(E.z-sideProfiles[sides-1].z))*.28:E.u
    const point=rock.vert(pos,m,shade,uvX,.37*pos.y+(q>.93?.22*rr*d:0)+uvh)
    if(!i)start=point
   }
   if(j)rock.belt(last,sides)
   last=start
  }
 }
 // Swept bark tubes with changing radial frame, root flare and rain-darkened joints.
 function branch(path,radii,col,segments=6) {
  let v=rand(),x=V(rand(-.2,.2),0,1).normalize(),start,previous
  let ridges=Array.from({length:segments},()=>rand(.8,1.26))
  for(let i=0;i<path.length;i++) {
   let p=path[i],ax=path[min(path.length-1,i+1)].clone().sub(path[max(0,i-1)]).normalize()
   if(abs(ax.dot(x))>.98)x.set(1,0,0)
   x.addScaledVector(ax,-ax.dot(x)).normalize()
   const y=ax.clone().cross(x)
   if(i)v+=p.distanceTo(path[i-1])*.51
   for(let j=0;j<=segments;j++){
    const a=tau*j/segments,rad=radii[i]*ridges[j%segments],shade=sat(.2+p.y)*rand(.63,1)
    const q=p.clone().addScaledVector(x,cos(a)*rad).addScaledVector(y,sin(a)*rad)
    const id=limb.vert(q,col,shade,j/segments*max(.36,radii[0]*4.78),v)
    if(j===0)start=id
   }
   if(i)limb.belt(previous,segments)
   previous=start
  }
 }
 function spray(o,angle,len,width,tilt,color,needles=true,roll=0){
  // Tangent planes fan out from each branch tip. The woody part is anchored.
  const target=needles?pine:oak,across=V(cos(angle),0,sin(angle)),forward=at(angle,cos(tilt),sin(tilt))
  const side=across.clone().multiplyScalar(cos(roll)).addScaledVector(across.clone().cross(forward),sin(roll)).multiplyScalar(width*.5)
  const tip=o.clone().addScaledVector(forward,len),shade=rand(.76,1.47)
  const left=sin(angle*8.33+o.x+o.z)>.0?1:0
  const j=target.vert(o.clone().sub(side),color,.54,left,0)
  target.vert(o.clone().add(side),color,.45,1-left,0)
  target.vert(tip.clone().sub(side),color,shade,left,1)
  target.vert(tip.add(side),color,shade,1-left,1)
  target.belt(j,1)
 }
 function crown(o,theta,diam,needle,c,shade,n){
  const base=rand(-.22,.22),low=needle?-.4:-.9
  for(let i=0;i<n;i++) {
   const a=theta+i*2.4, w=rand(.71,1.14)*diam,rest=off(o,a,rand(-.11,.08)*diam,rand(-.15,.1)*diam)
   let col=c.clone().multiplyScalar(shade*rand(.68,1.27))
   // Each crown carries both fresh growth and shaded, older foliage.
   const tone=sin(a*4.2+o.x*.64+o.z)
   col.r*=1+tone*(needle?.19:.14)
   col.g*=1-tone*(needle?.08:.19)
   col.b*=1-tone*.17
   // A mix of fans, drooping tips and upright young growth.
   const rise=(i===0?1.42:i%4===1?.78:rand(low,.48))+base
   spray(rest,a,w*(needle?.73:.92),w,rise,col,needle,rand(-.91,.91))
  }
 }
 function tree(o,a,h,needle=true,hero=false,dead=false) {
  const bend=rand(-1,1),curve=hero?rand(.3,.43):rand(.08,.235),bark=tint(pick(brown),rand(.74,1.11)),leaf=tint(pick(needle?greens:ochre),rand(.86,1.37))
  const p=[o.clone().add(V(0,-.52,0))],r=[],thick=h*(hero?.044:rand(.017,.032)),steps=hero?14:9
  r.push(thick*1.65)
  for(let i=1;i<=steps;i++) {
   const t=i/steps,sway=t+sin(t*PI*2+1)*bend*.32
   const point=off(o,a+sin(t*5)*.68*bend,curve*h*sway,t*h)
   point.x+=rand(-.011,.011)*h;point.z+=rand(-.017,.017)*h
   p.push(point);r.push(thick*(pow(1-t,.82)+.018))
  }
  branch(p,r,bark,hero?10:6)
  if(hero)for(let k=0;k<9;k++) {
   const a=k*2.4,base=p[1].clone().lerp(o,.7),end=off(o,a,thick*rand(2,6),-.19)
   branch([p[1],off(base,a,thick*1.5,.04),off(o,a,thick*2.7,.13),end],[thick*.5,thick*.44,thick*.26,.012],bark,5)
  }
  for(let i=0;i<(hero?16:8);i++) {
   let t=(i+.22)/(hero?16:8), j=floor((.19+t*.74)*steps)+1
   const base=p[j].clone(),theta=a+i*2.399+rand(-.46,.46),long=h*rand(.21,.38)*(1-t*.52),broken=dead||rand()<(t<.13?.67:.12)
   const R=thick*(broken?.17:.41)*(1-.7*t)
   const elbow=off(base,theta,long*.44,rand(-.21,.31)*long)
   const rise=needle?rand(-.21,.22):rand(.28,1.04)
   const shoulder=off(elbow,theta+rand(-.51,.51),long*.44,rise*long*.45)
   const tip=off(shoulder,theta+rand(-.67,.67),long*.32,long*(.13+rise*.27))
   if(broken){
    const slump=base.clone().lerp(shoulder,.28)
    branch([base,slump,elbow],[R,R*.67,.009],bark,4)
    if(i%2)branch([slump,off(slump,theta-.49,long*.18,long*.166)],[R*.53,.004],bark,3)
    continue
   }
   branch([base,elbow,shoulder,tip],[R,R*.65,R*.36,.014],bark,hero?6:4)
   const shade=.65+t*.57
   for(let k=0;k<(hero?3:2);k++){
    let origin=k===0?tip:k===1?elbow:shoulder,dir=theta+(k===0?0:k===1?1:-1)*rand(.76,1.35)
    let span=long*rand(.39,.64),fork=off(origin,dir,span*.55,(needle?.36:.68)*span)
    if(k>0)branch([origin,off(origin,dir,.32*span,0),fork],[R*.45,R*.3,.008],bark,4)
    const size=rand(.56,.99)*h*(needle?.185:.234)*(1.1-.3*t)
    crown(k?fork:origin,dir,size,needle,leaf,shade,hero?8:6)
   }
   if(hero&&i%2===0){
    const s=off(shoulder,theta+.71,long*.26,-long*.18)
    branch([elbow,shoulder,s],[R*.47,.032,.006],bark,4)
   }
  }
  if(!dead){crown(p[steps-1],a,.225*h,needle,leaf,1.18,9);crown(p[steps],a+1,.14*h,needle,leaf,1.29,6)}
 }
 // Hand-place the skyline portals and let a seeded pass scatter talus in-between.
 function sector(a){
  a=Math.atan2(sin(a),cos(a))
  if(a>-.484&&a<.424)return 0
  if((a>.93&&a<1.34)||(a>2.66&&a<2.93)||(a<-1.94&&a>-2.44))return 1
  return 2
 }
 for(let arc=0;arc<5;arc++) {
  rock=batch('碎岩',stone);limb=batch('老干',wood);pine=batch('松针',needles);oak=batch('霜叶',foliageMat)
  const first=(arc-.5)*tau/5
  for(let j=0;j<10;j++) {
   const angle=first+(j+.26)*tau/50
   const s=sector(angle)
   if(s>1){
    let radius=rand(34,42),w=rand(3.1,5.3),base=at(angle,radius,-.6),h=rand(7,15)+4*sin(angle*7+.81)
    outcrop(base,angle,w,h,rand(4.5,6.5),2)
    for(let k=0;k<3;k++){
     const q=off(base,angle+PI+rand(-1.32,1.32),rand(2,7),0)
     outcrop(q,angle+rand(-.32,.32),rand(1.2,3.9),h*rand(.37,1.22),rand(2.,5.),2)
    }
    if(j%2===0)tree(at(angle,radius,h*.65),angle+.95,rand(5,8),true)
   }
   if(s){
    const h=rand(1.5,5.6)
    for(let k=0;k<4;k++){
     const a=angle+rand(-.08,.07),r=rand(25,30)
     outcrop(at(a,r,-.34),a+rand(-.3,.3),rand(1.35,3.8),h*rand(.45,1.1),rand(1.8,3.2),1)
    }
    if(rand()<.71)tree(at(angle,rand(25.5,29),0),angle+PI+rand(-1.4,1.4),rand(5.3,13),rand()<.78,false,rand()<.13)
    if(s===2)tree(at(angle+rand(-.09,.09),rand(31,36),0),angle+PI,rand(10,19),true)
   }
   // Irregular exposed bank, interspersed with debris and bracken growing through the cracks.
   for(let k=0;k<6;k++) {
    const a=angle+rand(-.062,.062),r=rand(21.6,26.2),size=rand(.48,1.81)*(s?1:.52)
    outcrop(at(a,r,-.12),a+rand(-.41,.41),size*rand(.7,1.8),size*rand(.49,1.27),size,1)
    if(rand()<.58)crown(at(a,r-.68,.25*size),a+PI,rand(.78,1.83)*(s?1:.65),false,tint(pick([...greens,0x7d5225,0x95542d])),1,7)
    for(let m=0;m<3;m++){
     const t=a+rand(-.041,.041),u=rand(19.4,22.4),w=rand(.12,.65)
     outcrop(at(t,u,-.044),t+rand(-.72,.72),w*1.49,w*rand(.36,1.11),w,0)
    }
   }
  }
  const heroes=[
   [-.65,23,10.6,true,-2.52],[.58,23.1,8.4,false,2.06],
   [1.45,24,11.8,true,3.36],[1.86,23,9.5,false,3.81],
   [2.4,22.8,11,true,4.3],[-2.77,23.5,10.4,true,-1.14],
   [-2.22,24,9.2,false,1.3],[-1.69,23,10,true,-3.93],[-1.07,24,9,false,-2.43]
  ]
  for(const [a,r,h,need,bearing] of heroes){
   if(Math.floor((a/tau+1)*5+.5)%5!==arc)continue
   const p=at(a,r,0)
   tree(p,bearing,h,need,true)
   for(let j=0;j<4;j++)outcrop(off(p,rand(0,tau),rand(.44,2),0),a+rand(-.24,.24),rand(.69,1.7),rand(.62,1.98),rand(1.1,2),1)
  }
  // Young growth collected in the sheltered seams above the high-water line.
  const sequence=seed
  for(let j=0;j<39;j++){
   const a=first+rand()*(tau/5),r=rand(19.75,22.2),s=sector(a)
   const height=rand(.54,1.64)*(s?1:.8),col=tint(pick([0x677040,0x686639,0x687348,0x624726,0x4e5230,0x725b30]),rand(.89,1.4))
   const center=at(a,r,-.034)
   for(let k=0;k<9;k++){
    const u=k*2.4,span=height*rand(.71,1.58)
    spray(off(center,u,rand(-.15,.16),.04),u,span,span*.73,rand(-.08,1.42),col,false,rand(-.53,.53))
   }
   if(j%2===0 && s){
    const base=at(a,r+2.34,.34)
    const leaf=tint(pick(ochre),.98)
    for(let k=0;k<4;k++){
     const u=k*1.48+a,tip=off(base,u,rand(.64,1.43),rand(.74,2.25))
     const mid=off(base,u+.16,.37,.84)
     branch([base,mid,tip],[.043,.025,.008],tint(0x513f2b),4)
     crown(tip,u,rand(.67,1.47),false,leaf,1.25,5)
    }
   }
  }
  if(arc===0){
   // Pines behind the river, glimpsed through the deep gap in the crags.
   for(const [a,r,h,t] of [[-.398,37,5,1],[-.314,37,4.6,0],[-.212,40,3,1],[-.193,42,5.73,1],[-.121,37,5.1,1],[-.144,42,3.4,1],[-.056,44,6.62,1],[-.018,44,5.74,1],[.053,43,2.7,1],[.32,37,7,1],[.267,34,5,1],[.276,37,6,0],[.241,35,4.7,1],[.216,34,2.77,1]]){
    const p=at(a,r,.26)
    outcrop(p,a,rand(1.46,3.15),rand(.67,1.61),2.48,1)
    tree(p,a-2.54,h,!!t)
    crown(off(p,a+PI,1.43,1.21),a+PI,rand(1,2.9),false,tint(pick(greens)),1.48,7)
   }
   for(const [a,r,h,t] of [[-.459,24,5.1,0],[-.517,24,6.5,1],[.382,26,4.5,0],[.36,25,5.5,1],[.441,25,6.9,1]]){
    tree(at(a,r,0),a+1.34,h,!!t)
   }
  }
  for(let j=0;j<17;j++){
   const a=first+rand()*tau/5
   if(!sector(a))continue
   let base=at(a,rand(20.5,23.5),0)
   const size=rand(.54,1.46)
   for(let k=0;k<3;k++){
    let dir=a+PI+rand(-1.13,1.13)
    const through=off(base,dir,size*rand(.18,.72),size*rand(.47,.77))
    const end=off(through,dir+rand(-.72,.72),size*.44,size*.49)
    branch([base,through,end],[.026,.016,.004],tint(0x64462c),3)
    spray(through,dir,size*.65,size*.91,rand(.3,1.15),tint(pick(ochre),1.21),false,.36)
   }
  }
  if(arc===0){
   // Midground spurs and pines overlap the taller right-hand escarpment.
   seed=428501
   for(const [a,r,h,w] of [[.175,43,3.5,1.49],[.189,43.2,6.4,1.76],[.224,42.2,8.1,2.1],[.269,40.8,9.4,2.06],[.31,40,8.7,2.2],[.355,38.1,7.2,2.1],[.413,42,13.3,2.92]]){
    outcrop(at(a,r,-.4),a+.04,w,h,w*.96,2)
    outcrop(at(a-.024,r-2.2,-.46),a-.21,w*.72,h*.59,w*.85,1)
    tree(at(a,r,h*.91),a-1.31,rand(3.1,5.8),true)
   }
   // A shelf reaches the narrow right-hand spill. Two sets of receding
   // buttresses flank the channel, with wind-swept ledge pines.
   seed=69832
   for(const [a,r,h,w,d,grow=true] of [[.142,46.57,9.9,1.3,2.17,false],[.194,46.35,11.9,2.31,2.71],
    [.228,45.12,14.37,1.91,2.54],[-.023,46.8,11.82,2.74,2.71],
    [-.062,45.81,8.45,1.53,2.91],[-.113,46.2,6.3,2.06,2.4]]){
    outcrop(at(a,r,-.46),a+.04,w,h,d,2)
    outcrop(at(a-.018,r-1.2,-.55),a-.17,w*.8,h*.63,d*.95,1)
    if(grow)tree(at(a,r-1.42,h*.88),a-1.15,rand(3.42,5.17),true)
   }
  }
  seed=sequence
  rock.bake();limb.bake();pine.bake();oak.bake()
 }
 // Fern clumps occupy breaks in the talus. Two bends follow the curved
 // blade profile, while the low roots are buried beneath the waterline.
 for(let half=0;half<2;half++){
  const bank=batch('蕨丛',ferns)
  for(let i=0;i<72;i++){
   const a=PI*(half+rand()),r=rand(19.74,22.21)
   const density=.49+.26*sin(a*13.6)+.25*cos(a*24.7)
   const h=rand(.44,1.16)*(.63+density)*(sector(a)?1:.65)
   const c=tint(pick([0x627145,0x54653e,0x7a793b,0x616d45,0x4d603c]),rand(.81,1.15))
   for(let j=0;j<6;j++){
    const theta=j*2.4+a,w=rand(.72,1.63)*h,H=h*rand(.71,1.23)
    const p=at(a+rand(-.016,.016),r+rand(-.33,.38),-.07)
    const side=V(cos(theta),0,sin(theta)).multiplyScalar(.5*w)
    const first=rand()<.5?0:1
    for(let k=0;k<3;k++){
     const t=k*.5
     const q=off(p,theta,t*t*.39*H,t*H)
     q.x+=t*.148*H
     const i=bank.vert(q.clone().sub(side),c,.23+.95*t,first,t)
     bank.vert(q.add(side),c,.26+.91*t,1-first,t)
     if(k)bank.belt(i-2,1)
    }
   }
  }
  bank.bake()
 }
 return (time,camera)=>{
  breeze.value=time
  if(!camera?.isCamera)return
  camera.updateMatrixWorld()
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  for(const b of bounds)b.mesh.visible=true
  for(const plane of frustum.planes){
   const {x,y,z}=plane.normal
   let theta=Math.atan2(z,x)
   const j=(floor(theta/step)+axes)%axes,k=(j+1)%axes
   const p=(x*nz[k]-z*nx[k])/s,q=(z*nx[j]-x*nz[j])/s
   for(const b of bounds)if(b.mesh.visible&&p*b.edge[j]+q*b.edge[k]+y*(y>0?b.high:b.low)+plane.constant<-.17)b.mesh.visible=false
  }
 }
}
