// One continuous skin over the metacarpals and all four digits.
// Build once in unloaded pose; metacarpal spread is applied in local space.
import * as T from 'three'
const {abs,min,max,sqrt,sign}=Math
const clamp=x=>min(1,max(0,x)),ease=x=>clamp(x)**2*(3-2*clamp(x))
function field(x,y,z){
 let s=10
 function ball(a,b,c,w,h,d,k){
  const t=(sqrt(((x-a)/w)**2+((y-b)/h)**2+((z-c)/d)**2)-1)*min(w,h,d)
  s=min(s,t)-k*.25*clamp(1-abs(t-s)/k)**2
 }
 ball(0,.209,.021,.35,.185,.305,.08)
 ball(0,.306,-.023,.232,.194,.229,.075)
 ball(0,.414,-.082,.15,.125,.171,.063)
 ball(0,.17,-.064,.24,.142,.223,.042)
 x=abs(x)
 for(let i of [.5,1.5]){
  const m=i<1,f=m?.474:.341,r=i*(.211+.035*f),w=m?.127:.121
  ball(i*.127,.303,.053,.094,.118,.193,.073)
  ball(i*.178,.258,.181,.104,.13,.179,.046)
  ball(r,.215,f-.057,w,.176,m?.173:.161,.018)
  ball(r,.178,f+.034,w*.96,.14,.119,.017)
  ball(r,.266,f-.052,w*.92,m?.15:.138,.135,.019)
 }
 return s
}
// Surface nets with one vertex per crossing cell and indexed quads.
export function makePalm(parent,material){
 const step=.029,nx=43,ny=23,nz=43,layer=nx*ny,dims=[1,nx,layer]
 const vals=new Float32Array(nx*ny*nz),ids=new Int32Array(vals.length).fill(-1)
 const p=[],tri=[],edges=[]
 for(let k=0;k<8;k++)for(let a=0;a<3;a++)if(!(k&(1<<a)))edges.push([k,k|(1<<a),a])
 const off=[0,1,nx,nx+1,layer,layer+1,layer+nx,layer+nx+1]
 for(let z=0,i=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++,i++)
  vals[i]=field((x-21)*step,y*step,(z-14)*step)
 for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
  const i=x+y*nx+z*layer
  let a=0,b=0,c=0,n=0
  for(const [j,k,h] of edges){
   const v=vals[i+off[j]],w=vals[i+off[k]]
   if((v<0)===(w<0))continue
   const t=v/(v-w)
   a+=(j&1)+(h===0?t:0);b+=((j>>1)&1)+(h===1?t:0);c+=(j>>2)+(h===2?t:0);n++
  }
  if(!n)continue
  ids[i]=p.length/3
  p.push((x+a/n-21)*step,(y+b/n)*step,(z+c/n-14)*step)
  for(let axis=0;axis<3;axis++){
   if((vals[i]<0)===(vals[i+dims[axis]]<0))continue
   const u=dims[(axis+1)%3],v=dims[(axis+2)%3]
   const A=ids[i],B=ids[i-u],C=ids[i-u-v],D=ids[i-v]
   if(min(A,B,C,D)<0)throw Error('Palm surface intersects grid boundary')
   if(vals[i]<0)tri.push(A,B,C,A,C,D)
   else tri.push(A,D,C,A,C,B)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(tri)
 const m=new T.Mesh(g,material);m.name='掌背与趾根';parent.add(m)
 const pos=g.attributes.position
 const displacements=[]
 for(let i=0;i<p.length;i+=3){
  const x=p[i],y=p[i+1],z=p[i+2],f=ease((z+.125)*2.6)
  const t=1-ease((y-.232)*3.45)
  const digit=sign(x)*(.5+ease((abs(x)-.187)*7.7))
  displacements.push(.091*t*x+f*(.025+.052*z)*digit,-(.136*t+.024)*y,.029*f*z)
 }
 m.load=pressure=>{
  for(let i=0;i<p.length;i++)pos.array[i]=p[i]+pressure*displacements[i]
  pos.needsUpdate=true;g.computeVertexNormals()
 }
 return m
}
