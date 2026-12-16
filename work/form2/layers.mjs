import {Vector3} from 'three'

// Polar cloth space. The cone's generators follow the natural fall from
// the neck towards the sides. Increasing depth moves outwards and up,
// so a lifted panel cannot retract through the surface it was resting on.
const {PI,sin,cos,hypot,atan2,floor,max,min,sqrt}=Math
const N=192,L=256,angle=N/(2*PI),scale=420
const at=(i,j)=>((i+N)%N)+min(L-1,max(0,j))*N
function polar(p){
 const a=atan2(p.x,p.z+.016),r=hypot(p.x,p.z+.016),v=p.y-1.47
 const k=.525+.617*cos(a)**2,b=1/sqrt(1+k*k)
 return [a,(r-k*v)*b,(v+k*r)*b,k,b]
}
function sample(field,u,v){
 const i=floor(u),j=floor(v),s=u-i,t=v-j
 return (field[at(i,j)]*(1-s)+field[at(i+1,j)]*s)*(1-t)
  +(field[at(i,j+1)]*(1-s)+field[at(i+1,j+1)]*s)*t
}
const outside=/^(围领|绛帛)/
const inner=/^(连肩衣身|交领|肩带|领缘|麻线|铜扣|铜钉|玉石)/
export function layCollar(root){
 let field=new Float32Array(N*L).fill(-.45)
 const v=new Vector3()
 for(const m of root.children){
  if(!inner.test(m.name))continue
  m.updateMatrix()
  const p=m.geometry.attributes.position
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(m.matrix)
   if(v.y<1.232)continue
   const [a,t,d]=polar(v),x=a*angle,y=t*scale+41
   const u=Math.round(x),q=Math.round(y)
   for(let j=q-5;j<=q+5;j++)for(let k=u-3;k<=u+3;k++){
    const cost=.000226*(j-y)**2+.00072*(k-x)**2
    const h=at(k,j)
    field[h]=max(field[h],d-cost)
   }
  }
 }
 // Spread the target radius over folds so the weave crosses narrow
 // seams without acquiring a faceted imprint of the underlying mesh.
 for(let pass=0;pass<10;pass++){
  const dest=new Float32Array(field.length)
  for(let j=0;j<L;j++)for(let i=0;i<N;i++){
   const k=at(i,j)
   const avg=(field[at(i+1,j)]+field[at(i-1,j)]+field[at(i,j-2)]+field[at(i,j+2)])*.25
   dest[k]=max(field[k]-.00024,.45*field[k]+.55*avg)
  }
  field=dest
 }
 const shell=root.children.filter(o=>outside.test(o.name))
 // Keep the facing, embroidery and turned-under edge at the distance
 // to their parent specified in the sewing pattern.
 for(const m of shell){
  const p=m.geometry.attributes.position,lining=/内衬|反折/.test(m.name)
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i)
   const [a,t,h,k,b]=polar(v)
   const d=sample(field,a*angle,t*scale+41)+(lining?.001:.009)-h
   const push=max(0,d)+max(0,.019-Math.abs(d))**2/.076
   const extra=/织缘|连珠|滚边/.test(m.name)?.0012:0
   const w=push+extra
   p.setXYZ(i,v.x+w*b*k*sin(a),v.y+w*b,v.z+w*b*k*cos(a))
  }
  m.geometry.computeVertexNormals()
 }
}
