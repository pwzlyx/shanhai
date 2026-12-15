import * as T from 'three'

// Static, camera-independent probe. CPU cubical depth raster first, GGX-filtered
// lat/long atlas second. No cube camera, float target or frame-time updates.
const N=40,W=96,H=48,BANDS=6,COUNT=64,TAU=Math.PI*2
const {min,max,abs,sqrt,cos,sin}=Math
const cache=new WeakMap()
const axis=(x,y,z)=>abs(x)>abs(y)?(abs(x)>abs(z)?0:2):(abs(y)>abs(z)?1:2)
const channel=(a,k)=>k===0?a.r:k===1?a.g:a.b
const wrap=(p)=>min(N-1,max(0,Math.floor((p+1)*N*.5)))
function sampleIndex(x,y,z){
 const k=axis(x,y,z),w=k===0?x:k===1?y:z,u=k===0?y:k===1?z:x,v=k===0?z:k===1?x:y
 return (k*2+(w<0))*N*N+wrap(u/abs(w))+N*wrap(v/abs(w))
}
function collect(scene,sun,skip,stats){
 scene.updateMatrixWorld(true)
 const draws=[],origin=new T.Vector3(),target=new T.Vector3(),world=new T.Vector3()
 let direct=null,hemi=null,ambient=new T.Color(0,0,0),best=-Infinity
 scene.traverseVisible(o=>{
  if(o.isDirectionalLight){
   o.target.getWorldPosition(target)
   const score=o.getWorldPosition(world).sub(target).normalize().dot(sun)*o.intensity
   if(score>best){best=score;direct=o;origin.copy(target)}
  }
  if(o.isHemisphereLight&&(!hemi||o.intensity>hemi.intensity))hemi=o
  if(o.isAmbientLight)ambient.add(o.color.clone().multiplyScalar(o.intensity))
  if(!o.isMesh||o.isSkinnedMesh||!o.geometry.attributes.position)return
  const g=o.geometry,materials=Array.isArray(o.material)?o.material:[o.material]
  const runs=Array.isArray(o.material)?g.groups:[{start:0,count:Infinity,materialIndex:0}]
  const water=!!o.userData.water||!!o.isWater
  for(const group of runs){
   const m=materials[group.materialIndex]
   if(water&&m)skip.add(m)
   if(!m?.visible||m.transparent||!m.depthWrite)continue
   const begin=max(g.drawRange.start,group.start)
   const end=min(g.drawRange.start+g.drawRange.count,group.start+group.count,g.index?.count??g.attributes.position.count)
   if(end-begin>=3)draws.push({o,g,m,water,begin,end})
  }
 })
 // Probe at human viewing height above the key light target, in metre units.
 if(!direct)scene.getWorldPosition(origin)
 origin.y+=1.55
 const sunColor=(direct?.color||new T.Color(0xffead3)).clone().multiplyScalar((direct?.intensity??2.5)/Math.PI)
 const sky=(hemi?.color||new T.Color(0xdeebff)).clone().multiplyScalar((hemi?.intensity??1.5)/Math.PI).add(ambient.multiplyScalar(1/Math.PI))
 const ground=(hemi?.groundColor||new T.Color(0x99866e)).clone().multiplyScalar((hemi?.intensity??1.5)/Math.PI).add(ambient)
 const air=scene.fog?.color||scene.background?.isColor&&scene.background||sky
 stats.origin=origin.toArray();stats.meshes=draws.length
 return {draws,origin,sunColor,sky,ground,air,fog:scene.fog}
}
function raster(space,sun,stats){
 const {draws,origin,sunColor,sky,ground,air,fog}=space
 const size=6*N*N,depth=new Float32Array(size).fill(Infinity),rgb=new Float32Array(size*3)
 const probe=new T.Vector3(),e1=new T.Vector3(),e2=new T.Vector3(),normal=new T.Vector3(),matrix=new T.Matrix4(),tmp=new T.Matrix4()
 const colour=new T.Color(),instance=new T.Color()
 const terrain=new T.Color(.14,.11,.078),generic=new T.Color(.135,.152,.14)
 const face=new Float64Array(3)
 for(const {o,g,m,begin,end,water} of draws){
  const pos=g.attributes.position,col=m.vertexColors?g.attributes.color:null
  const p=new Float32Array(pos.count*3),side=new Uint8Array(pos.count)
  for(let inst=0;inst<(o.isInstancedMesh?o.count:1);inst++){
   matrix.copy(o.matrixWorld)
   if(o.isInstancedMesh){o.getMatrixAt(inst,tmp);matrix.multiply(tmp)}
   colour.copy(water?terrain:m.color||generic)
   if(o.instanceColor){o.getColorAt(inst,instance);colour.multiply(instance)}
   for(let i=0;i<pos.count;i++){
    const v=probe.fromBufferAttribute(pos,i).applyMatrix4(matrix).sub(origin)
    v.toArray(p,i*3)
    const k=axis(v.x,v.y,v.z)
    side[i]=2*k+(p[i*3+k]<0)
   }
   for(let t=begin;t+2<end;t+=3){
    const ia=g.index?g.index.getX(t):t,ib=g.index?g.index.getX(t+1):t+1,ic=g.index?g.index.getX(t+2):t+2
    const a=ia*3,b=ib*3,c=ic*3
    const single=side[ia]===side[ib]&&side[ib]===side[ic]
    const lo=single?side[ia]:0,hi=single?lo+1:6
    let shaded=false
    stats.triangles++
    for(let f=lo;f<hi;f++){
     const k=f>>1,u=(k+1)%3,v=(k+2)%3,s=f%2?-1:1
     const az=p[a+k]*s,bz=p[b+k]*s,cz=p[c+k]*s
     if(max(az,bz,cz)<=.00001)continue
     const ax=p[a+u],ay=p[a+v],bx=p[b+u],by=p[b+v],cx=p[c+u],cy=p[c+v]
     if(!single&&(min(ax-az,bx-bz,cx-cz)>0||max(ax+az,bx+bz,cx+cz)<0||
        min(ay-az,by-bz,cy-cz)>0||max(ay+az,by+bz,cy+cz)<0))continue
     let x0=0,y0=0,x1=N-1,y1=N-1
     if(min(az,bz,cz)>.00001){
      const x=ax/az,y=bx/bz,z=cx/cz,l=ay/az,h=by/bz,r=cy/cz
      x0=max(0,Math.ceil((1+min(x,y,z))*.5*N-.5));x1=min(N-1,Math.floor((1+max(x,y,z))*.5*N-.5))
      if(x1<x0)continue
      y0=max(0,Math.ceil((1+min(l,h,r))*.5*N-.5));y1=min(N-1,Math.floor((1+max(l,h,r))*.5*N-.5))
      if(y1<y0)continue
     }
     // Homogeneous edge equations also handle large floor triangles
     // straddling a face's eye plane without a near-plane divide.
     const au=by*cz-bz*cy,av=bz*cx-bx*cz,aw=bx*cy-by*cx
     const bu=cy*az-cz*ay,bv=cz*ax-cx*az,bw=cx*ay-cy*ax
     const cu=ay*bz-az*by,cv=az*bx-ax*bz,cw=ax*by-ay*bx
     const det=ax*au+ay*av+az*aw
     for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const x=(2*i+1)/N-1,y=(2*j+1)/N-1
      const wa=x*au+y*av+aw,wb=x*bu+y*bv+bw,wc=x*cu+y*cv+cw
      if(min(wa,wb,wc)<0&&max(wa,wb,wc)>0)continue
      const d=det/(wa+wb+wc),id=f*N*N+j*N+i
      if(!(d>.015&&d<depth[id]))continue
      // Binary cutouts contribute partial coverage; no canvas reads.
      if(m.alphaTest>0&&((Math.imul(id,1103515245)+Math.imul(t,1597334677))>>>0)/4294967296<.54)continue
      if(!shaded){
       probe.fromArray(p,a)
       e1.fromArray(p,b).sub(probe);e2.fromArray(p,c).sub(probe)
       normal.crossVectors(e1,e2).normalize()
       if(normal.dot(probe)>0)normal.negate()
       const facing=.5+.5*normal.y,key=max(0,normal.dot(sun))
       for(let q=0;q<3;q++){
        const albedo=channel(colour,q)*(col?(col.getComponent(ia,q)+col.getComponent(ib,q)+col.getComponent(ic,q))/3:1)
        face[q]=albedo*(channel(sky,q)*facing+channel(ground,q)*(1-facing)+channel(sunColor,q)*key)
                    +(m.emissive?channel(m.emissive,q)*m.emissiveIntensity:0)
       }
       shaded=true
      }
      const dist=d*sqrt(1+x*x+y*y)
      const haze=fog?.isFogExp2?1-Math.exp(-((fog.density*dist)**2)):fog?.isFog?min(1,max(0,(dist-fog.near)/(fog.far-fog.near))):0
      for(let q=0;q<3;q++)rgb[id*3+q]=face[q]*(1-haze)+channel(air,q)*haze
      depth[id]=d
     }
    }
   }
  }
 }
 for(let id=0;id<size;id++){
  if(depth[id]!==Infinity){stats.covered++;continue}
  const f=Math.floor(id/(N*N)),k=f>>1
  probe.setComponent(k,f%2?-1:1).setComponent((k+1)%3,(2*(id%N)+1)/N-1).setComponent((k+2)%3,(2*(Math.floor(id/N)%N)+1)/N-1).normalize()
  // Broad atmosphere only. The directional light already supplies the solar disc.
  const halo=Math.pow(max(0,probe.dot(sun)),54)*.8
  const up=min(1,abs(probe.y)*1.9)
  for(let q=0;q<3;q++)rgb[id*3+q]=channel(air,q)*(1-up)+channel(probe.y>=0?sky:ground,q)*up+halo*channel(sunColor,q)
 }
 stats.coverage=stats.covered/size
 return rgb
}
function prefilter(rgb,stats){
 const data=new Uint8Array(4*W*H*BANDS)
 for(let b=0;b<BANDS;b++){
  const alpha2=(b/(BANDS-1))**4,samples=[]
  // V=N. Sample GGX half vectors, reflect, reject the lower hemisphere.
  for(let i=0;i<(b?COUNT:1);i++){
   const u=(i+.5)/COUNT,cz=2*(1-u)/(1+(alpha2-1)*u)-1
   if(cz<=0)continue
   const r=sqrt(max(0,1-cz*cz)),phi=i*2.399963229728653
   samples.push([r*cos(phi),r*sin(phi),cz])
  }
  for(let j=0;j<H;j++){
   const t=((j+.5)/H-.5)*Math.PI,ct=cos(t),st=sin(t)
   for(let i=0;i<W;i++){
    const phi=((i+.5)/W-.5)*TAU,s=sin(phi),c=cos(phi)
    let r=0,g=0,blue=0,w=0
    for(let l=0;l<samples.length;l++){
     const sample=samples[l],x=sample[0],y=sample[1],z=sample[2],d=z*ct-y*st
     const p=3*sampleIndex(s*d+c*x,st*z+ct*y,c*d-s*x)
     r+=rgb[p]*z;g+=rgb[p+1]*z;blue+=rgb[p+2]*z;w+=z
    }
    const n=4*((b*H+j)*W+i)
    data[n]=encode(r/w);data[n+1]=encode(g/w);data[n+2]=encode(blue/w);data[n+3]=255
   }
  }
 }
 stats.bytes=data.byteLength
 const atlas=new T.DataTexture(data,W,H*BANDS,T.RGBAFormat)
 atlas.wrapS=T.RepeatWrapping;atlas.magFilter=atlas.minFilter=T.LinearFilter
 atlas.name='Static geometry • GGX radiance';atlas.needsUpdate=true
 return atlas
}
function encode(v){return Math.round(255*sqrt(min(1,max(0,v*.25))))}
const uniforms=`
uniform sampler2D shxSpecAtlas;
uniform bool shxSpecEnabled;
vec3 shxSpecRadiance(vec3 r,float rough){
 float u=(dot(r.xz,r.xz)<1.e-10?0.:atan(r.x,r.z))*.1591549431+.5;
 float v=clamp(.5+asin(clamp(r.y,-1.,1.))*.318309886,.5/${H}.,1.-.5/${H}.);
 float layer=rough*${BANDS-1}.;
 float a=min(floor(layer),${BANDS-2}.);
 vec2 uv=vec2(u,(v+a)/${BANDS}.);
 vec3 lo=texture2D(shxSpecAtlas,uv).rgb;
 vec3 hi=texture2D(shxSpecAtlas,uv+vec2(0.,1./${BANDS}.)).rgb;
 return mix(lo*lo,hi*hi,layer-a)*4.;
}
`
const addition=`
#ifndef USE_ENVMAP
 if(shxSpecEnabled){
  float shxSpecRough=material.roughness;
  vec3 shxSpecDir=reflect(-geometryViewDir,geometryNormal);
  shxSpecDir=normalize(mix(shxSpecDir,geometryNormal,shxSpecRough*shxSpecRough));
  shxSpecDir=(vec4(shxSpecDir,0.)*viewMatrix).xyz;
  vec3 shxSpecEnergy=EnvironmentBRDF(geometryNormal,geometryViewDir,material.specularColor,material.specularF90,shxSpecRough);
  reflectedLight.indirectSpecular+=shxSpecRadiance(shxSpecDir,shxSpecRough)*max(shxSpecEnergy,vec3(0.));
 }
#endif
`
export function makeSpecular(scene,sunDirection){
 if(cache.has(scene))return cache.get(scene)
 const start=performance.now(),sun=sunDirection.clone().normalize()
 const stats={resolution:[W,H],levels:BANDS,samples:COUNT,triangles:0,covered:0,materials:0,enabled:true}
 const skip=new WeakSet(),installed=new WeakSet(),space=collect(scene,sun,skip,stats)
 const atlas={value:prefilter(raster(space,sun,stats),stats)},enabled={value:true}
 function install(m){
  if(Array.isArray(m)){m.forEach(install);return}
  if(!m?.isMeshStandardMaterial||installed.has(m)||skip.has(m)||m.envMap||scene.environment||m.userData.water)return
  installed.add(m);stats.materials++
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|shx-specular-1'
  m.onBeforeCompile=function(s,r){
   prior.call(this,s,r)
   // Previous hooks may own their reflection sampler even without envMap.
   if(s.uniforms.metalSky||s.uniforms.reflector||s.uniforms.mirrorVP)return
   const hook='#include <lights_fragment_end>'
   if(!s.fragmentShader.includes(hook))return
   Object.assign(s.uniforms,{shxSpecAtlas:atlas,shxSpecEnabled:enabled})
   // Keep the exact previous daylight approximation when toggled off.
   s.fragmentShader=uniforms+s.fragmentShader.replace(hook,hook+addition)
      .replace(/outgoingLight\s*\+=\s*rainEnv\s*\*[^;]+;/,'if(!shxSpecEnabled){ $& }')
  }
  m.needsUpdate=true
 }
 stats.ms=performance.now()-start
 const api={install,setEnabled(on){enabled.value=stats.enabled=!!on},stats}
 cache.set(scene,api)
 return api
}

// Share the CPU bake with the multi-volume renderer.
export {collect,raster,prefilter,W,H,BANDS}
