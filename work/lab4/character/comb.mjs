// Extra filaments share the V10 groom shader and the original head draw call.
import * as T from 'three'
export function comb(mesh,skull,ears,cheeks=false){
 let state=0x2e2cc6b7
 const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
 const V=(...v)=>new T.Vector3(...v)
 const geom=mesh.geometry,src=skull.geometry.attributes.position
 const more={color:[],position:[],normal:[],hairWidth:[],coatRegion:[],hairLayer:[],uv:[]}
 const indices=[],color=new T.Color(),sample=i=>V().fromBufferAttribute(src,i)
 const start=cheeks?0:geom.attributes.position.count
 function strand(root,delta,normal,width,pigment,bow=.014){
  const across=V().crossVectors(delta,normal).normalize()
  const u=random(),v=random(),gain=.68+random()*.585,i=start+more.position.length/3
  color.setHex(pigment)
  for(const [t,w] of [[0,1],[0,-1],[.51,.59],[.51,-.59],[1,0]]){
   const pos=root.clone().addScaledVector(delta,t).addScaledVector(normal,bow*4*t*(1-t)).addScaledVector(across,width*w)
   const n=normal.clone().addScaledVector(across,.146*w).normalize()
   more.position.push(pos.x,pos.y,pos.z);more.normal.push(n.x,n.y,n.z)
   const k=gain*(.72+.376*t)
   more.color.push(color.r*k,color.g*k,color.b*k)
   more.coatRegion.push(1);more.hairWidth.push(Math.round(w*127));more.hairLayer.push(t)
   more.uv.push(u+width*w,v+delta.length()*t*.566)
  }
  indices.push(i,i+2,i+1,i+2,i+3,i+1,i+2,i+4,i+3)
 }
 if(cheeks){
  // Project curved, overlapping locks out of the zygomatic arch, then
  // sweep towards the nape. Vary pitch and length within each cluster.
  for(const d of [-1,1])for(let j=0;j<450;j++){
   const u=random(),row=10+Math.floor(u*32),k=28+Math.floor(random()*19)
   const idx=row*145+72+d*k
   const p=sample(idx),n=V(d*.916,-.31+.38*u,.417).normalize()
   p.addScaledVector(n,-.013)
   const down=.257-.222*u
   const tone=u<.32?(j%3?0xdcb98a:0x9f7248):u<.55?(j%4?0xc18c58:0x5c3224):(j%4?0x964726:0x522315)
   const h=.641+.56*random()
   for(let k=0;k<3;k++){
    const l=h*(.739+.384*random()),q=p.clone()
    q.y+=.016*(k-1)
    const dir=V(d*(.104+.094*random()),-down-.078*random(),-.248-.226*random()).multiplyScalar(l)
    strand(q,dir,n,k===0?.027:.008+.014*random(),tone,.009+.029*random())
   }
  }
 }else{
 for(const [j,base] of ears.entries()){
  const d=j?1:-1
  // Inside each ear the hair curls towards the bowl. Leave the canal dark.
  for(let i=0;i<270;i++){
   const r=random()*28,a=Math.floor(r),t=r-a,angle=r*Math.PI/14
   const row=random()<.65?3:2
   const k=base+row*29+a
   const p=sample(k).lerp(sample(k+1),t)
   const l=.36+.72*random()
   const vec=V(d*(-.09*Math.cos(angle)-.033*Math.sin(angle)),.055-.105*Math.sin(angle),.038+.053*Math.sin(angle)).multiplyScalar(l)
   const n=V(.279*d,.186,1).normalize()
   strand(p,vec,n,.002+.003*random(),i%4?0xad865f:0x74442c,.024)
  }
  // Curving pale eyebrow and short cheek nap. Roots use the actual sculpt.
  for(let i=0;i<380;i++){
   const k=14+Math.floor(random()*22),row=38+Math.floor(random()*12)
   const p=sample(row*145+72+d*k)
   const line=.145+.257*(Math.abs(p.x)-.319),h=p.y-line
   if(h<.066||h>.143)continue
   const n=V(.52*d,.28,.76).normalize()
   const dir=V(d*(.039+.071*random()),.012+.042*random(),-.014-.078*random())
   strand(p,dir,n,.002+.004*random(),i%5?0xc4905b:0x93472a,.008)
  }
  for(let i=0;i<440;i++){
   const row=15+Math.floor(random()*24),k=24+Math.floor(random()*20)
   const p=sample(row*145+72+d*k)
   const n=V(d*.823,-.24,.535).normalize(),down=Math.max(0,.25-p.y)
   const dir=V(d*(.052+.112*random()),-.012-down*.214+.047*random(),-.089-.193*random())
   const tone=p.y<-.087?0xe2c59e:(i%4?0xa15731:0x552a1f)
   strand(p,dir,n,.005+.012*random(),tone,.008)
  }
 }
 // Short mane over the forehead, following the horn socket rather than the horn tip.
 for(let i=0;i<370;i++){
  const angle=random()*Math.PI*2,u=Math.cos(angle),v=Math.sin(angle)
  const p=V(.179*u,.549+.043*random(),.258+.163*v)
  const n=V(.55*u,.78,.51*v).normalize()
  const delta=V(.074*u,.066+.094*random(),-.059+.055*v)
  strand(p,delta,n,.004+.009*random(),i%5?0x954529:0x422419,.011)
 }
 }
 for(const [key,values] of Object.entries(more)){
  const attr=geom.attributes[key]
  const array=new attr.array.constructor((cheeks?0:attr.array.length)+values.length)
  if(!cheeks)array.set(attr.array);array.set(values,cheeks?0:attr.array.length)
  geom.setAttribute(key,new T.BufferAttribute(array,attr.itemSize,attr.normalized))
 }
 geom.setIndex(cheeks?indices:[...geom.index.array,...indices])
 geom.computeBoundingSphere();geom.computeBoundingBox()
}
