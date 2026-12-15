import * as T from 'three'
// Whiskers grow from actual lip vertices, each on an unbroken curved path.
// Sweep tapering tubes in the local tangent frame, including four fine brow vibrissae.
export function whiskers(mesh,face){
 const src=face.geometry.attributes.position
 const pos=[],col=[],uv=[],tri=[]
 const axis=new T.Vector3(),n=new T.Vector3(),b=new T.Vector3()
 const C=new T.Color()
 for(const d of [-1,1]){
  for(let i=0;i<25;i++){
   const brow=i>=21,j=i%7,k=Math.floor(i/7),bias=.5+.5*Math.sin(j*7.465+k*4.281+d)
   const row=brow?47+i%2:25-k*3+Math.floor(j*.315),column=brow?15+(i-21)*3:11+j*2+(k%2)
   const p=new T.Vector3().fromBufferAttribute(src,row*145+72+d*column)
   const len=brow?.162+.119*bias:.465+.228*bias+.033*(6-j)
   const h=brow?.136+.042*bias:.135-.158*k-.022*j-.06*bias
   const dip=brow?.013:.257+.063*bias
   const back=brow?-.06-.019*j:-.061-.064*j+.072*bias
   const root=pos.length/3,ns=5,samples=17
   const dir=new T.Vector3(0,0,1)
   for(let r=0;r<=samples;r++){
    const t=r/samples,s=Math.sqrt(t),fw=.078*Math.sin(Math.PI*t)
    const x=p.x+d*len*t
    const y=p.y+h*t+dip*t*(1-t)
    const z=p.z-.005+fw+back*t*t
    const radius=(brow?.0014:.0027)*(1-.937*t)*(r===1?1.09:1)
    axis.set(d*len,h+dip*(1-2*t),.078*Math.PI*Math.cos(Math.PI*t)+2*back*t).normalize()
    n.crossVectors(axis,dir).normalize();b.crossVectors(axis,n).normalize()
    C.setHex(brow?0x9d7654:0x39261f).lerp(new T.Color(0xf7e4ba),Math.min(1,s*1.5))
    for(let c=0;c<ns;c++){
     const u=radius*Math.cos(Math.PI*2*c/ns),v=radius*Math.sin(Math.PI*2*c/ns)
     pos.push(x+n.x*u+b.x*v,y+n.y*u+b.y*v,z+n.z*u+b.z*v)
     col.push(C.r,C.g,C.b);uv.push(.1*c/ns,t)
     if(r){
      const a=root+(r-1)*ns+c,l=root+(r-1)*ns+(c+1)%ns
      tri.push(a,l,a+ns,l,l+ns,a+ns)
     }
    }
   }
  }
 }
 const geom=new T.BufferGeometry()
 geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geom.setAttribute('color',new T.Float32BufferAttribute(col,3))
 geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(tri)
 geom.computeVertexNormals();geom.computeBoundingSphere()
 mesh.geometry=geom
}
