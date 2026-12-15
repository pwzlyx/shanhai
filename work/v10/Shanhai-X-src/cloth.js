import {BufferAttribute, DynamicDrawUsage} from 'three'

// Update a rectangular, indexed cloth strip with the original area-weighted
// normals. Keep the GPU attributes stable and avoid allocating a spread array,
// Vector3 and scratch normal for every triangle. Vertices may be shared by the
// shadow and silhouette passes, so write the result once before either render.
export function createClothUpdater(geo,n,m,fn){
 const position=geo.getAttribute('position').setUsage(DynamicDrawUsage)
 const normal=new BufferAttribute(new Float32Array(3*position.count),3).setUsage(DynamicDrawUsage)
 geo.setAttribute('normal',normal)
 const p=position.array,a=normal.array
 const offsets=Uint32Array.from(geo.index.array,k=>k*3)
 const us=Float64Array.from({length:n+1},(_,i)=>i/n)
 const vs=Float64Array.from({length:m+1},(_,j)=>j/m)
 let lastT=NaN,lastRun,lastUp,lastSpin,lastGait
 return function updateCloth(time,run,up,spin,gait){
  if(lastT===time&&lastRun===run&&lastUp===up&&lastSpin===spin&&lastGait===gait)return
  lastT=time;lastRun=run;lastUp=up;lastSpin=spin;lastGait=gait
  let k=0
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const pt=fn(us[i],vs[j],i,j,time,run,up,spin,gait)
   p[k++]=pt[0];p[k++]=pt[1];p[k++]=pt[2]
  }
  a.fill(0)
  for(let i=0;i<offsets.length;i+=3){
   const l=offsets[i],b=offsets[i+1],r=offsets[i+2]
   const ux=p[r]-p[b],uy=p[r+1]-p[b+1],uz=p[r+2]-p[b+2]
   const vx=p[l]-p[b],vy=p[l+1]-p[b+1],vz=p[l+2]-p[b+2]
   const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
   a[l]+=x;a[l+1]+=y;a[l+2]+=z
   a[b]+=x;a[b+1]+=y;a[b+2]+=z
   a[r]+=x;a[r+1]+=y;a[r+2]+=z
  }
  for(let i=0;i<a.length;i+=3){
   const x=a[i],y=a[i+1],z=a[i+2],inv=1/(Math.sqrt(x*x+y*y+z*z)||1)
   a[i]=x*inv;a[i+1]=y*inv;a[i+2]=z*inv
  }
  position.needsUpdate=normal.needsUpdate=true
 }
}
