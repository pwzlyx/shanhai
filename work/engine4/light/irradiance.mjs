// Static diffuse transport. Rasterize surface area in world cells, then
// sweep optical depth and reflected colours along discrete sky/ground rays.
// No WebGL context, readbacks, scene coordinates or asset names are needed.
import * as T from 'three'

const supported=m=>!!(m?.isMeshLambertMaterial||m?.isMeshStandardMaterial)
const N=112,TILES=6,H=TILES*TILES,S=N*N,L=S*H
function gather(scene){
 const items=[],bounds=new T.Box3(),b=new T.Box3(),instance=new T.Matrix4()
 scene.updateMatrixWorld(true)
 scene.traverseVisible(o=>{
  if(!o.isMesh||o.isSkinnedMesh)return
  const g=o.geometry,p=g?.attributes.position
  if(!p)return
  const groups=Array.isArray(o.material)?g.groups:[{start:0,count:Infinity}]
  for(const group of groups){
   const m=Array.isArray(o.material)?o.material[group.materialIndex]:o.material
   // Skyboxes and transparent effects are not diffuse surface emitters.
   if(!supported(m)||!m.visible||!m.depthWrite||m.transparent||m.side===T.BackSide)continue
   const start=Math.max(group.start,g.drawRange.start)
   const end=Math.min(group.start+group.count,g.drawRange.start+g.drawRange.count,g.index?.count??p.count)
   if(end-start<3)continue
   const boundsLocal=g.boundingBox??new T.Box3().setFromBufferAttribute(p)
   for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
    const matrix=o.matrixWorld.clone()
    if(o.isInstancedMesh){o.getMatrixAt(i,instance);matrix.multiply(instance)}
    bounds.union(b.copy(boundsLocal).applyMatrix4(matrix))
    const color=m.color.clone()
    if(o.instanceColor)color.multiply(new T.Color().fromBufferAttribute(o.instanceColor,i))
    items.push({p,index:g.index,c:m.vertexColors&&g.attributes.color,color,matrix,start,end,
      opacity:m.opacity*(m.alphaTest>0?.38:1)})
   }
  }
 })
 const span=bounds.getSize(new T.Vector3())
 const step=Math.max(span.x/(N-4),span.z/(N-4),span.y/(H-4),.001)
 const base=bounds.getCenter(new T.Vector3()).addScaledVector(new T.Vector3(N,H,N),-.5*step)
 return {items,step,base}
}

function volume({items,step,base},stats){
 const cells=new Float32Array(L*4)
 const a=new T.Vector3(),b=a.clone(),c=a.clone(),cross=a.clone()
 const point=(v,p,i,m)=>v.fromBufferAttribute(p,i).applyMatrix4(m).sub(base).multiplyScalar(1/step)
 for(const item of items){
  const {p,index,matrix,start,end,opacity,color,c:rgb}=item
  for(let j=start;j+2<end;j+=3){
   const ia=index?index.getX(j):j,ib=index?index.getX(j+1):j+1,ic=index?index.getX(j+2):j+2
   point(a,p,ia,matrix);point(b,p,ib,matrix);point(c,p,ic,matrix)
   const edge=b.distanceToSquared(c)
   b.sub(a);c.sub(a)
   const area=.5*cross.crossVectors(b,c).length()
   if(!(area>0))continue
   stats.triangles++
   // Deliberately keep even sub-cell triangles. Tiny foliage contributes
   // by area, so splitting a face doesn't create opaque solid vegetation.
   const n=Math.max(1,Math.ceil(Math.sqrt(Math.max(edge,b.lengthSq(),c.lengthSq()))*1.16))
   const w=opacity*area*2/(n*(n+1))
   const r=color.r*(rgb?(rgb.getX(ia)+rgb.getX(ib)+rgb.getX(ic))/3:1)*w
   const g=color.g*(rgb?(rgb.getY(ia)+rgb.getY(ib)+rgb.getY(ic))/3:1)*w
   const z=color.b*(rgb?(rgb.getZ(ia)+rgb.getZ(ib)+rgb.getZ(ic))/3:1)*w
   for(let u=0;u<n;u++)for(let v=0;v<n-u;v++){
    const s=(u+1/3)/n,t=(v+1/3)/n
    const x=Math.floor(a.x+s*b.x+t*c.x),y=Math.floor(a.y+s*b.y+t*c.y),k=Math.floor(a.z+s*b.z+t*c.z)
    const id=(y*S+k*N+x)*4
    cells[id]+=r;cells[id+1]+=g;cells[id+2]+=z;cells[id+3]+=w
   }
  }
 }
 for(let i=0;i<cells.length;i+=4){
  const area=cells[i+3]
  if(!area)continue
  // Diffuse reflectance only. Procedural shaders may expose a unit white
  // multiplier instead of physical albedo. Limit the outgoing energy.
  const f=1/Math.max(area,(.2126*cells[i]+.7152*cells[i+1]+.0722*cells[i+2])/.45)
  cells[i]*=f;cells[i+1]*=f;cells[i+2]*=f
  cells[i+3]=1-Math.exp(-1.6*area)
  stats.filled++
 }
 return cells
}

// One plane of incoming radiance per sweep. Sky opacity is propagated
// from above. A return pass illuminates the ground from that sky field
// before integrating its reflected colour back into higher probes.
function transport(cells,stats){
 const sum=new Float32Array(4*L),directions=new Float32Array(4*L)
 const plane=new Float32Array(4*S),next=new Float32Array(4*S)
 function sweep(sign,dx,dz,weight){
  let src=plane,dst=next
  src.fill(0)
  const tilt=1/Math.hypot(dx,1,dz)
  const decay=Math.exp(-.045/tilt)
  const wx=weight*dx*tilt,wz=weight*dz*tilt
  for(let level=0;level<H;level++){
   const y=sign>0?H-1-level:level
   const ox=Math.round((level+1)*dx)-Math.round(level*dx)
   const oz=Math.round((level+1)*dz)-Math.round(level*dz)
   for(let z=0;z<N;z++)for(let x=0;x<N;x++){
    const i=(z*N+x)*4,p=y*S*4+i
    const valid=x+ox>=0&&x+ox<N&&z+oz>=0&&z+oz<N
    const j=i+4*(oz*N+ox)
    const r=valid?src[j]*decay:0,g=valid?src[j+1]*decay:0,b=valid?src[j+2]*decay:0
    const hit=valid?src[j+3]:0
    if(sign>0){
     directions[p]-=hit*wx;directions[p+1]-=hit*wz
     directions[p+2]+=hit*weight*tilt
     sum[p+3]+=hit*weight
    }else directions[p+3]+=hit*weight
    const incoming=weight*(sign>0?.42:1)
    sum[p]+=r*incoming;sum[p+1]+=g*incoming;sum[p+2]+=b*incoming
    const opacity=cells[p+3],trans=1-opacity
    const light=opacity*(sign>0?1-.8*hit:1-.8*sum[p+3])
    dst[i]=r*trans+light*cells[p]
    dst[i+1]=g*trans+light*cells[p+1]
    dst[i+2]=b*trans+light*cells[p+2]
    dst[i+3]=hit*trans+opacity
   }
   const swap=src;src=dst;dst=swap
  }
  stats.rays++
 }
 for(const [sign,count] of [[1,16],[-1,9]]){
  for(let i=0;i<count;i++){
   // Fibonacci hemisphere with a finite outer slope for the cell grid.
   const e=.22+.78*(i+.5)/count,angle=i*2.39996323,rad=Math.sqrt(1-e*e)/e
   sweep(sign,Math.cos(angle)*rad,Math.sin(angle)*rad,1/count)
  }
 }
 // A compact 6×6 atlas keeps both banks inside the WebGL2 minimum
 // texture dimension. Only X and Z are filtered by the sampler.
 const bytes=new Uint8Array(8*L)
 const byte=n=>Math.round(255*Math.min(1,Math.max(0,n)))
 let blocked=0
 for(let k=0;k<L;k++){
  const i=k*4,y=k/S|0,z=(k%S)/N|0,x=k%N
  const out=4*((x+y%TILES*N)+(z+(y/TILES|0)*N)*N*TILES)
  const j=out+4*L
  bytes[out]=byte(sum[i]);bytes[out+1]=byte(sum[i+1]);bytes[out+2]=byte(sum[i+2])
  bytes[out+3]=byte(1-sum[i+3])
  bytes[j]=byte(.5+directions[i]);bytes[j+1]=byte(.5+directions[i+1])
  bytes[j+2]=byte(directions[i+2]);bytes[j+3]=byte(directions[i+3])
  blocked+=sum[i+3]
 }
 stats.meanSky=1-blocked/L
 return bytes
}

const shader=`
uniform sampler2D giProbeAtlas;
uniform vec4 giProbeBase;
uniform float giProbeMix;
vec2 giTileUV(vec2 p,float layer,float bank){
 vec2 tile=vec2(mod(layer,${TILES}.),floor(layer/${TILES}.));
 return (p+.5+tile*${N}.)/vec2(${N*TILES}.,${2*N*TILES}.)+vec2(0.,bank);
}
vec4 giLayer(vec3 q,float bank){
 float iy=floor(q.y);
 return mix(texture2D(giProbeAtlas,giTileUV(q.xz,iy,bank)),
            texture2D(giProbeAtlas,giTileUV(q.xz,iy+1.,bank)),fract(q.y));
}
vec3 giDiffuse(vec3 worldP,vec3 worldN){
 vec3 indexP=(worldP-giProbeBase.xyz)*giProbeBase.w-.5+worldN*.45;
 vec3 last=vec3(${N-1}.,${H-1}.,${N-1}.);
 vec3 edge=min(indexP,last-indexP);
 float fade=giProbeMix*smoothstep(0.,1.8,min(edge.x,min(edge.y,edge.z)));
 vec3 q=clamp(indexP,vec3(.001),last-.001);
 vec4 sky=giLayer(q,0.),bent=giLayer(q,.5);
 float facing=dot(worldN.xz,bent.rg-vec2(128./255.));
 float access=clamp(sky.a+1.42*facing+worldN.y*((1.-sky.a)-1.64*bent.b),0.,1.);
 float up=max(worldN.y,0.),down=max(-worldN.y,0.);
 float visible=mix(access,1.,down*.24);
 float ground=bent.a*(.24+.60*down)*(1.-up);
 vec3 indirect=vec3((.22+.78*visible)*(1.-ground));
 indirect+=sky.rgb*(.52+1.25*down-.38*up);
 return mix(vec3(1.),min(indirect,vec3(1.36)),fade);
}
`
export function makeIrradiance(scene){

 const t=performance.now(),space=gather(scene)
 const stats={meshes:space.items.length,triangles:0,filled:0,rays:0,resolution:[N,H,N],cellSize:space.step}
 const cells=volume(space,stats),bytes=transport(cells,stats)
 const texture=new T.DataTexture(bytes,N*TILES,2*N*TILES,T.RGBAFormat)
 texture.name='Irradiance • world visibility and diffuse bounce'
 texture.minFilter=texture.magFilter=T.LinearFilter
 texture.needsUpdate=true
 const enabled={value:1},origin={value:new T.Vector4(...space.base.toArray(),1/space.step)}
 const installed=new WeakSet()
 function install(material){
  if(Array.isArray(material)){material.forEach(install);return}
  if(!supported(material)||installed.has(material))return
  const old=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'|geometry-irradiance-1'
  material.onBeforeCompile=function(s,r){
   old.call(this,s,r)
   const hook='#include <lights_fragment_end>'
   if(!s.fragmentShader.includes(hook))return
   Object.assign(s.uniforms,{giProbeAtlas:{value:texture},giProbeMix:enabled,giProbeBase:origin})
   s.fragmentShader=shader+s.fragmentShader.replace(hook,hook+`
     vec3 giWorldP=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
     vec3 giWorldN=normalize((vec4(normal,0.)*viewMatrix).xyz);
     reflectedLight.indirectDiffuse*=giDiffuse(giWorldP,giWorldN);`)
  }
  material.needsUpdate=true
  installed.add(material)
 }
 stats.ms=performance.now()-t;stats.bytes=bytes.byteLength
 function refresh(){
  const start=performance.now(),space=gather(scene)
  Object.assign(stats,{meshes:space.items.length,triangles:0,filled:0,rays:0,cellSize:space.step})
  texture.image.data=transport(volume(space,stats),stats)
  texture.needsUpdate=true
  origin.value.set(...space.base.toArray(),1/space.step)
  stats.ms=performance.now()-start
 }
 const api={install,refresh,setEnabled(on){enabled.value=+!!on},stats,dispose(){texture.dispose()}}
 return api
}
