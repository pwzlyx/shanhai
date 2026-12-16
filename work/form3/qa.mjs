// Independent checks on indexed Three.js triangle meshes, in object space.
// No assumptions about total vertex count, rig, materials, UV seams or pose.
import {Vector3} from 'three'

const vec=()=>new Vector3()
function unpack(g,attributes){
  const {position:p,normal:n,uv}=g?.attributes??{},index=g?.index
  if(!g?.isBufferGeometry||p?.itemSize!==3||!p.count||index?.itemSize!==1||!index.count||index.count%3)
    throw new TypeError('Expected indexed triangle BufferGeometry')
  if(attributes&&(n?.itemSize!==3||uv?.itemSize!==2||n.count!==p.count||uv.count!==p.count))
    throw new TypeError('Expected one normal and UV per vertex')
  const f=index.array
  if(!f.every(i=>Number.isInteger(i)&&i>=0&&i<p.count))throw new RangeError('Invalid triangle index')
  return {p,n,uv,f}
}

// Degeneracy is relative to local squared length, not scene scale.
// Volume is signed and physically meaningful only for a closed oriented shell.
function inspect(g){
  const {p,n,uv,f}=unpack(g,true)
  const a=vec(),u=vec(),v=vec(),face=vec(),norm=vec(),tmp=vec()
  const crosses=new Float64Array(f.length)
  let nonFinite=0,badPosition=false,zeroNormals=0,reversedNormals=0,degenerateFaces=0,volume=0
  for(let i=0;i<p.count;i++){
    for(const attr of [p,n,uv]){
      if(!Number.isFinite(attr.getX(i)))nonFinite++
      if(!Number.isFinite(attr.getY(i)))nonFinite++
      if(attr!==uv&&!Number.isFinite(attr.getZ(i)))nonFinite++
    }
    if(!Number.isFinite(a.fromBufferAttribute(p,i).lengthSq()))badPosition=true
    if(norm.fromBufferAttribute(n,i).lengthSq()===0)zeroNormals++
  }
  for(let i=0;i<f.length;i+=3){
    a.fromBufferAttribute(p,f[i])
    u.fromBufferAttribute(p,f[i+1]).sub(a)
    v.fromBufferAttribute(p,f[i+2]).sub(a)
    face.crossVectors(u,v)
    if(!Number.isFinite(face.lengthSq()))continue
    if(face.length()<=1e-12*Math.max(u.lengthSq(),v.lengthSq(),u.distanceToSquared(v))){
      degenerateFaces++
      continue
    }
    face.toArray(crosses,i)
    volume+=a.dot(face)/6
    norm.fromBufferAttribute(n,f[i]).add(tmp.fromBufferAttribute(n,f[i+1])).add(tmp.fromBufferAttribute(n,f[i+2]))
    if(face.dot(norm)<0)reversedNormals++
  }
  if(badPosition||!Number.isFinite(volume))volume=null
  return {p,uv,f,crosses,summary:{vertices:p.count,triangles:f.length/3,volume,nonFinite,zeroNormals,degenerateFaces,reversedNormals}}
}

function distribution(values){
  if(!values.length)return null
  values.sort()
  const q=t=>{
    const k=t*(values.length-1),i=Math.floor(k),d=k-i
    return d?values[i]*(1-d)+values[i+1]*d:values[i]
  }
  return {count:values.length,min:q(0),p01:q(.01),p05:q(.05),p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)}
}

/** Compare matching vertex numbers. Ratios are posed/rest and include
 * collapsed target faces as zeros. A zero-area source supplies no ratio.
 * flippedFaces counts >90° turns relative to rest, including a large rigid
 * rotation. reversedNormals instead checks normals against the current face.
 * Neither check alone can detect collisions; call intersections separately. */
export function audit(base,posed){
  const a=inspect(base),b=inspect(posed)
  const sameIndex=a.p.count===b.p.count&&a.f.length===b.f.length&&a.f.every((v,i)=>v===b.f[i])
  let sameUV=a.uv.count===b.uv.count
  for(let i=0;sameUV&&i<a.uv.count;i++)
    sameUV=a.uv.getX(i)===b.uv.getX(i)&&a.uv.getY(i)===b.uv.getY(i)
  const v0=a.summary.volume,v1=b.summary.volume
  const volumeChangePct=v0!==null&&v0!==0&&v1!==null?(v1/v0-1)*100:null
  let flippedFaces=null,areaRatio=null
  if(sameIndex&&v0!==null&&v1!==null){
    const x=vec(),y=vec(),ratios=new Float64Array(a.f.length/3)
    let n=0
    flippedFaces=0
    for(let i=0;i<a.f.length;i+=3){
      x.fromArray(a.crosses,i);y.fromArray(b.crosses,i)
      const area=x.length()
      if(!area)continue
      if(x.dot(y)<0)flippedFaces++
      ratios[n++]=y.length()/area
    }
    areaRatio=distribution(ratios.subarray(0,n))
  }
  return {sameIndex,sameUV,base:a.summary,posed:b.summary,volumeChangePct,flippedFaces,areaRatio}
}

// Strict overlap in a common plane. Each of the six edges supplies a
// candidate separating axis. This rejects shared seams and point contacts.
function overlap2D(a,b,n,eps,edge,axis){
  for(const t of [a,b])for(let j=0;j<3;j++){
    edge.subVectors(t[(j+1)%3],t[j])
    axis.crossVectors(n,edge).normalize()
    const x=a[0].dot(axis),y=a[1].dot(axis),z=a[2].dot(axis)
    const p=b[0].dot(axis),q=b[1].dot(axis),r=b[2].dot(axis)
    if(Math.min(Math.max(x,y,z),Math.max(p,q,r))-Math.max(Math.min(x,y,z),Math.min(p,q,r))<=eps)return false
  }
  return true
}

// Triangle straddling the other plane. Interpolate the interval where its
// interior crosses the line of plane intersection.
function interval(tri,d,axis,out){
  let j=0
  for(let i=0;i<3;i++){
    const k=(i+1)%3
    if((d[i]>0)===(d[k]>0))continue
    const t=d[i]/(d[i]-d[k])
    out[j++]=(1-t)*tri[i].dot(axis)+t*tri[k].dot(axis)
  }
  if(out[0]>out[1]){const swap=out[0];out[0]=out[1];out[1]=swap}
}

function classify(t,origin,normal,d,eps){
  let positive=false,negative=false
  for(let i=0;i<3;i++){
    const p=t[i]
    d[i]=(p.x-origin.x)*normal.x+(p.y-origin.y)*normal.y+(p.z-origin.z)*normal.z
    if(d[i]>eps)positive=true
    if(d[i]<-eps)negative=true
  }
  if(positive&&negative)return 1
  return positive||negative?-1:0
}

/** Count each unordered pair once. Exclude faces with any shared index,
 * zero-area faces, tangencies and coincident edges. Positive-area coplanar
 * overlaps count separately within pairs. Face numbers are zero-based.
 * This is a floating-point diagnostic, not a proof of exact disjointness. */
export function intersections(mesh){
  const {p,f}=unpack(mesh,false),count=f.length/3
  const boxes=new Float64Array(6*count),normals=new Float64Array(3*count)
  const order=new Uint32Array(count),affected=new Uint8Array(count)
  const a=[vec(),vec(),vec()],b=[vec(),vec(),vec()],na=vec(),nb=vec(),axis=vec(),edge=vec()
  const da=[0,0,0],db=[0,0,0],ia=[0,0],ib=[0,0]
  const examples=[]
  let used=0,pairs=0,coplanar=0,faces=0
  function load(t,i){
    for(let j=0;j<3;j++)t[j].fromBufferAttribute(p,f[3*i+j])
  }
  for(let i=0;i<count;i++){
    load(a,i)
    na.crossVectors(edge.subVectors(a[1],a[0]),axis.subVectors(a[2],a[0]))
    if(!Number.isFinite(na.lengthSq()))throw new RangeError('Nonfinite triangle')
    if(na.length()<=1e-12*Math.max(edge.lengthSq(),axis.lengthSq(),edge.distanceToSquared(axis)))continue
    na.normalize().toArray(normals,i*3)
    for(let k=0;k<3;k++){
      const x=a[0].getComponent(k),y=a[1].getComponent(k),z=a[2].getComponent(k)
      boxes[i*6+k]=Math.min(x,y,z);boxes[i*6+k+3]=Math.max(x,y,z)
    }
    order[used++]=i
  }
  // Axis-aligned hierarchy over face boxes. Splitting only permutes order,
  // never the source index or position buffers.
  function build(start,end,depth=0){
    const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
    for(let i=start;i<end;i++){
      const j=order[i]*6
      for(let k=0;k<3;k++){
        box[k]=Math.min(box[k],boxes[j+k])
        box[k+3]=Math.max(box[k+3],boxes[j+k+3])
      }
    }
    const node={start,end,box}
    if(end-start<=8)return node
    let dim=0
    for(let j=1;j<3;j++)if(box[j+3]-box[j]>box[dim+3]-box[dim])dim=j
    const pivot=box[dim]+box[dim+3]
    let mid=start
    for(let i=start;i<end;i++){
      const h=6*order[i]+dim
      if(boxes[h]+boxes[h+3]<pivot){
        const x=order[i];order[i]=order[mid];order[mid++]=x
      }
    }
    if(mid===start||mid===end||depth>=48)mid=Math.floor((start+end)/2)
    node.left=build(start,mid,depth+1);node.right=build(mid,end,depth+1)
    return node
  }
  const root=build(0,used)
  const eps=128*Number.EPSILON*Math.max(...root.box.map(Math.abs))
  function disjoint(x,i,y,j){
    for(let k=0;k<3;k++)if(x[i+k+3]<y[j+k]||y[j+k+3]<x[i+k])return true
    return false
  }
  function testPair(i,j){
    if(disjoint(boxes,i*6,boxes,j*6))return
    for(let k=0;k<3;k++){
      const id=f[i*3+k]
      if(id===f[j*3]||id===f[j*3+1]||id===f[j*3+2])return
    }
    load(a,i);load(b,j)
    na.fromArray(normals,3*i);nb.fromArray(normals,3*j)
    const sideA=classify(a,b[0],nb,da,eps)
    if(sideA<0)return
    const sideB=classify(b,a[0],na,db,eps)
    if(sideA!==sideB)return
    if(sideA===0){
      if(!overlap2D(a,b,na,eps,edge,axis))return
      coplanar++
    }else{
      axis.crossVectors(na,nb).normalize()
      interval(a,da,axis,ia);interval(b,db,axis,ib)
      if(Math.min(ia[1],ib[1])-Math.max(ia[0],ib[0])<=eps)return
    }
    pairs++
    if(!affected[i]){affected[i]=1;faces++}
    if(!affected[j]){affected[j]=1;faces++}
    if(examples.length<8)examples.push([Math.min(i,j),Math.max(i,j)])
  }
  function walk(x,y){
    if(x===y&&x.left){
      walk(x.left,x.left);walk(x.right,x.right);walk(x.left,x.right)
    }else if(!disjoint(x.box,0,y.box,0)){
      if(x.left&&(!y.left||x.end-x.start>=y.end-y.start)){
        walk(x.left,y);walk(x.right,y)
      }else if(y.left){
        walk(x,y.left);walk(x,y.right)
      }else for(let i=x.start;i<x.end;i++)
        for(let j=x===y?i+1:y.start;j<y.end;j++)testPair(order[i],order[j])
    }
  }
  if(used)walk(root,root)
  return {pairs,faces,coplanar,examples}
}
