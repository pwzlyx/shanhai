import * as T from 'three'

// A field is negative inside. Values are in metres. A nonzero blend band
// rounds the contact between volumes without erasing their free edges.
export const fuse=(a,b,k)=>Math.min(a,b)-Math.max(0,k-Math.abs(a-b))**2/(4*k)
export const oval=(x,y,z,a,b,c)=>(Math.sqrt((x/a)**2+(y/b)**2+(z/c)**2)-1)*Math.min(a,b,c)
export function bone(A,B,base,tip=base){
 const [x,y,z]=A,dx=B[0]-x,dy=B[1]-y,dz=B[2]-z
 const d=1/(dx*dx+dy*dy+dz*dz)
 return (u,v,w)=>{
  u-=x;v-=y;w-=z
  const q=Math.min(1,Math.max(0,(u*dx+v*dy+w*dz)*d))
  return Math.sqrt((u-q*dx)**2+(v-q*dy)**2+(w-q*dz)**2)-base-(tip-base)*q
 }
}

// Surface nets. Store one vertex per straddling cell, then connect the
// four neighbouring cells of every crossing edge with consistent winding.
export function shell(low,high,step,field,style){
 const [nx,ny,nz]=high.map((a,i)=>Math.ceil((a-low[i])/step)+1)
 const count=nx*ny*nz,layer=nx*ny
 const strides=[1,nx,layer]
 const value=new Float32Array(count),id=new Int32Array(count).fill(-1)
 const points=[],triangles=[],uv=[],color=[]
 for(let k=0,i=0;k<nz;k++)for(let j=0;j<ny;j++)for(let h=0;h<nx;h++)
  value[i++]=field(low[0]+h*step,low[1]+j*step,low[2]+k*step)
 // A checkerboard sign pattern on a shared face connects four quads to
 // the same dual edge. Fill the nearest outside corner consistently in both
 // cells. Each pass only adds volume, so opposing faces cannot oscillate.
 for(let pass=0;pass<12;pass++){
  let count=0
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let h=0;h<nx-1;h++){
   const p=h+nx*j+k*layer
   for(let axis=0;axis<3;axis++){
    const a=p+strides[axis],b=p+strides[(axis+1)%3]
    if((value[p]<0)===(value[a]<0)||(value[p]<0)===(value[b]<0))continue
    const q=a+b-p
    if((value[p]<0)!==(value[q]<0))continue
    const corner=value[p]<0?(value[a]<value[b]?a:b):(value[p]<value[q]?p:q)
    value[corner]=-step*.1;count++
   }
  }
  if(!count)break
 }
 const index=[0,1,nx,nx+1,layer,layer+1,layer+nx,layer+nx+1]
 const distance=(a,b)=>{
  a*=3;b*=3
  return (points[a]-points[b])**2+(points[a+1]-points[b+1])**2+(points[a+2]-points[b+2])**2
 }
 const edges=[]
 for(let c=0;c<8;c++)for(let a=0;a<3;a++)if(!(c&1<<a))
  edges.push([index[c],index[c|(1<<a)],c&1,(c>>1)&1,c>>2,a])
 for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let h=0;h<nx-1;h++){
  const p=h+nx*j+k*layer
  const inside=value[p]<0
  let c=1
  while(c<8&&(value[p+index[c]]<0)===inside)c++
  if(c===8)continue
  let x=0,y=0,z=0,total=0
  for(const [a,b,u,v,w,axis] of edges){
   const f=value[p+a],g=value[p+b]
   if((f<0)===(g<0))continue
   const t=f/(f-g)
   x+=u+(axis===0?t:0);y+=v+(axis===1?t:0);z+=w+(axis===2?t:0);total++
  }
  x=low[0]+step*(h+x/total);y=low[1]+step*(j+y/total);z=low[2]+step*(k+z/total)
  const a=id[p]=points.length/3
  const sample=style(x,y,z)
  points.push(x,y,z);uv.push(sample[0],sample[1]);color.push(sample[2],sample[3],sample[4])
  for(let axis=0;axis<3;axis++){
   if((value[p+strides[axis]]<0)===inside)continue
   const v=strides[(axis+1)%3],w=strides[(axis+2)%3]
   const b=id[p-v],d=id[p-w],c=id[p-v-w]
   if(b<0||c<0||d<0)throw Error('Surface touches the edge of its sampling box')
   // Use the shorter diagonal on skewed quads near a crease.
   const ac=distance(a,c)<=distance(b,d)
   if(inside){
    if(ac)triangles.push(a,b,c,a,c,d)
    else triangles.push(b,c,d,b,d,a)
   }else{
    if(ac)triangles.push(a,d,c,a,c,b)
    else triangles.push(b,a,d,b,d,c)
   }
  }
 }
 const g=new T.BufferGeometry()
 for(const [key,data,n] of [['position',points,3],['uv',uv,2],['color',color,3]])g.setAttribute(key,new T.Float32BufferAttribute(data,n))
 g.setIndex(triangles);g.computeVertexNormals();g.computeBoundingBox();return g
}
