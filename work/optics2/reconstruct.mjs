// Only camera calibration and first-hit images are inputs. Distances are
// in metres. As in Form II, negative grid samples denote the interior.
import {BufferAttribute} from 'three'
import {shell} from '../form1/volume.mjs'

const {abs,min,max,sqrt,floor}=Math
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]

// Two-pass chamfer transform. Pixels on opposite sides of the silhouette
// have their zero crossing half way between their sample centres.
function distance(depth,n,pitch){
 const d=new Float32Array(depth.length)
 for(let k=0;k<d.length;k++)d[k]=depth[k]===-Infinity?0:1
 const far=2*n
 for(let k=0;k<d.length;k++)d[k]=d[k]?far:-far
 for(const step of [1,-1]){
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const k=step===1?j*n+i:d.length-1-j*n-i
   const s=d[k]>0?1:-1
   let a=s*d[k]
   if(i)a=min(a,max(0,s*d[k-step])+1)
   if(j){
    const prev=k-step*n
    a=min(a,max(0,s*d[prev])+1)
    if(i)a=min(a,max(0,s*d[prev-step])+Math.SQRT2)
    if(i<n-1)a=min(a,max(0,s*d[prev+step])+Math.SQRT2)
   }
   d[k]=s*a
  }
 }
 for(let i=0;i<d.length;i++)d[i]=(.5*Math.sign(d[i])-d[i])*pitch
 return d
}

function calibrate({size:n,span,right,up,eye,depth},useDepth){
 if(!Number.isInteger(n)||n<2||!Number.isFinite(span)||span<=0||
    !(depth instanceof Float32Array)||depth.length!==n*n)throw RangeError('invalid depth image')
 const axes=[right,up,eye]
 for(const a of axes)if(a?.length!==3||!a.every(Number.isFinite)||abs(dot(a,a)-1)>1e-4)
  throw RangeError('camera axes must be finite unit vectors')
 if(max(abs(dot(right,up)),abs(dot(right,eye)),abs(dot(up,eye)))>1e-4)
  throw RangeError('camera axes must be orthogonal')
 let hits=0
 for(const d of depth){
  if(d===-Infinity)continue
  if(!Number.isFinite(d))throw RangeError('depth must be finite or -Infinity')
  hits++
 }
 if(!hits)throw Error('empty training image')
 const pitch=span/n,mask=distance(depth,n,pitch)
 const coverage=useDepth?new Float32Array(depth.length):null
 // For a local graph Z(u,v), scale the axial first-hit residual by the
 // incidence cosine to obtain a distance to its supporting tangent plane.
 // A jump indicates two different surfaces or a silhouette. Do not blur
 // either across the other or treat a background pixel as a surface.
 if(useDepth)for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){
  const k=y*n+x,a=depth[k],b=depth[k+1],c=depth[k+n],d=depth[k+n+1]
  const lo=min(a,b,c,d),hi=max(a,b,c,d)
  if(lo===-Infinity||hi-lo>6*pitch)continue
  const dx=(b-a+d-c)*.5/pitch,dy=(c-a+d-b)*.5/pitch
  coverage[k]=1/sqrt(1+dx*dx+dy*dy)
 }
 return {n,mid:(n-1)*.5,pitch,mask,depth,coverage,
  rx:right[0]/pitch,ry:right[1]/pitch,rz:right[2]/pitch,
  ux:-up[0]/pitch,uy:-up[1]/pitch,uz:-up[2]/pitch,
  ex:eye[0],ey:eye[1],ez:eye[2]}
}

function hull(views,step,useDepth){
 const band=2*step
 return (x,y,z)=>{
  let d=-Infinity
  for(let i=0;i<views.length;i++){
   const r=views[i],n=r.n
   const u=x*r.rx+y*r.ry+z*r.rz+r.mid,v=x*r.ux+y*r.uy+z*r.uz+r.mid
   // No observation beyond the image. Do not extrapolate the border.
   if(u<0||v<0||u>n-1||v>n-1)continue
   const a=min(n-2,floor(u)),b=min(n-2,floor(v)),tx=u-a,ty=v-b,k=b*n+a
   const m=r.mask
   const s=(m[k]*(1-tx)+m[k+1]*tx)*(1-ty)+(m[k+n]*(1-tx)+m[k+n+1]*tx)*ty
   if(s>=band)return band
   d=max(d,s)
   if(!useDepth)continue
   const weight=r.coverage[k],p=r.depth
   const observation=weight?
    (p[k]*(1-tx)+p[k+1]*tx)*(1-ty)+(p[k+n]*(1-tx)+p[k+n+1]*tx)*ty:
    max(p[k],p[k+1],p[k+n],p[k+n+1])
   if(observation===-Infinity)continue
   const residual=x*r.ex+y*r.ey+z*r.ez-observation
   // A first return marks space IN FRONT of it as empty. A point behind
   // an occluder cannot vote away a surface seen from another direction.
   d=max(d,residual*(weight||.30))
   if(d>=band)return band
  }
  return d===-Infinity?band:max(d,-band)
 }
}

// A dual cell may contain several disconnected sheets, for instance
// behind an ear. Surface nets allocate one vertex per cell. Split each
// disjoint fan before smoothing, so smoothing never pulls the two sheets
// together. Keep the triangle order and their winding.
const next=i=>i%3===2?i-2:i+1
function separate(mesh){
 const p=mesh.attributes.position,src=mesh.index.array
 const first=new Int32Array(p.count).fill(-1),link=new Int32Array(src.length)
 const visited=new Uint8Array(src.length),ids=new Uint32Array(src.length)
 const copies=[]
 for(let i=0;i<src.length;i++){
  const j=src[i]
  link[i]=first[j];first[j]=i
 }
 for(let j=0;j<p.count;j++){
  const initial=first[j]
  for(let start=initial;start>=0;start=link[start]){
   if(visited[start])continue
   const index=start===initial?j:p.count+copies.length/3
   if(start!==initial)copies.push(p.getX(j),p.getY(j),p.getZ(j))
   let k=start
   do{
    ids[k]=index
    visited[k]=1
    const neighbour=src[next(next(k))]
    let t=initial
    while(t>=0&&src[next(t)]!==neighbour)t=link[t]
    if(t<0||visited[t]&&t!==start)throw Error('unpaired surface edge')
    k=t
   }while(k!==start)
  }
 }
 if(copies.length){
  const positions=new Float32Array(p.array.length+copies.length)
  positions.set(p.array);positions.set(copies,p.array.length)
  mesh.setAttribute('position',new BufferAttribute(positions,3))
  mesh.deleteAttribute('normal')
  mesh.setIndex(new BufferAttribute(positions.length/3>65535?ids:new Uint16Array(ids),1))
 }
 return copies.length/3
}

// Identical paired smoothing for both modes damps grid anisotropy without
// systematically moving every vertex inward as a simple average would.
function relax(g){
 const p=g.attributes.position.array,ids=g.index.array
 const q=new Float32Array(p.length),degree=new Uint16Array(p.length/3)
 for(const i of ids)degree[i]++
 for(const t of [.54,-.42,.54,-.42]){
  q.fill(0)
  for(let i=0;i<ids.length;i++){
   const a=ids[i]*3,b=ids[i%3===2?i-2:i+1]*3
   q[a]+=p[b];q[a+1]+=p[b+1];q[a+2]+=p[b+2]
  }
  for(let i=0;i<p.length;i++)p[i]+=t*(q[i]/degree[(i/3)|0]-p[i])
 }
 g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
}

export function reconstruct(maps,{step=.0025,mode='depth'}={}){
 if(mode!=='depth'&&mode!=='mask')throw RangeError('expected mask or depth')
 if(!Array.isArray(maps)||maps.length<2)throw RangeError('multiple camera observations required')
 if(!Number.isFinite(step)||step<=0||step>.05)throw RangeError('invalid grid pitch')
 const radius=Math.ceil(.23/step)
 if((2*radius+1)**3>55e6)throw RangeError('excessive sample volume')
 const useDepth=mode==='depth'
 const views=maps.map(m=>calibrate(m,useDepth))
 const b=radius*step
 const mesh=shell([-b,-b,-b],[b,b,b],step,hull(views,step,useDepth),()=>[0,0,1,1,1])
 if(!mesh.index?.count)throw Error('training images have no common volume')
 // The reconstruction has no texture coordinates or inferred albedo.
 mesh.deleteAttribute('uv');mesh.deleteAttribute('color')
 const separatedFans=separate(mesh)
 relax(mesh)
 mesh.userData.reconstruction={mode,step,views:views.length,separatedFans}
 return mesh
}
