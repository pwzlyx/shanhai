import {test} from 'node:test'
import {ok,strictEqual} from 'node:assert/strict'
import * as T from 'three'
import {legs} from './legs.mjs'

const root=new T.Group()
const fabric=Object.fromEntries(['dark','boot','thread','glove','strap'].map(k=>
 [k,new T.MeshStandardMaterial({side:T.DoubleSide})]))
legs(root,fabric)
root.updateMatrixWorld(true)
const named=(side,name)=>root.children.find(o=>o.userData.side===side&&o.name===name)
const v=()=>new T.Vector3()

test('Each panel has finite geometry, nondegenerate triangles, its source material and usable UVs',()=>{
 const a=v(),b=v(),c=v(),n=v()
 for(const o of root.children){
  strictEqual(o.material,fabric[o.userData.fabric])
  const {index,attributes}=o.geometry,{position:p,uv}=attributes
  strictEqual(uv.count,p.count)
  for(const attr of Object.values(attributes))ok(attr.array.every(Number.isFinite),o.name)
  let area=0,uvArea=0
  for(let i=0;i<index.count;i+=3){
   const j=index.getX(i),k=index.getX(i+1),l=index.getX(i+2)
   a.fromBufferAttribute(p,j);b.fromBufferAttribute(p,k);c.fromBufferAttribute(p,l)
   n.crossVectors(b.sub(a),c.sub(a))
   ok(n.length()>1e-11,o.name)
   if(o.name==='底 · 触地')ok(n.y<0,'upward-facing tread')
   area+=n.length()
   uvArea+=Math.abs((uv.getX(k)-uv.getX(j))*(uv.getY(l)-uv.getY(j))-
     (uv.getY(k)-uv.getY(j))*(uv.getX(l)-uv.getX(j)))
  }
  const density=Math.sqrt(uvArea/area)
  ok(density>=4&&density<=6,o.name+' UV density '+density)
 }
})

// Width at an actual horizontal intersection, not near a selected vertex.
function width(mesh,y){
 const {index,attributes:{position:p}}=mesh.geometry
 let lo=Infinity,hi=-Infinity
 for(let i=0;i<index.count;i+=3)for(let e=0;e<3;e++){
  const j=index.getX(i+e),k=index.getX(i+(e+1)%3),h=p.getY(j),d=p.getY(k)
  if(h>=y||d<y)continue
  const x=T.MathUtils.lerp(p.getX(j),p.getX(k),(y-h)/(d-h))
  lo=Math.min(lo,x);hi=Math.max(hi,x)
 }
 ok(lo<hi)
 return hi-lo
}
for(const side of [-1,1]){
 const z=side===1?-.084:.062,x=.148*side
 const upper=named(side,'足履'),pants=named(side,'袴')
 test('Heel and ball touch the ground at the original station, side '+side,()=>{
  const bounds=new T.Box3().setFromObject(named(side,'底'),true)
  ok(Math.abs(bounds.min.z-z+.086)<.002&&Math.abs(bounds.max.z-z-.208)<.002)
  const ray=new T.Raycaster(v(),new T.Vector3(0,1,0))
  const floor=dz=>{
   ray.ray.origin.set(x,-.08,z+dz)
   return ray.intersectObject(named(side,'底 · 触地'))[0].point.y
  }
  ok(Math.abs(floor(-.043))<.0001&&Math.abs(floor(.104))<.0001)
  ok(floor(.03)>.003&&floor(.19)>.005)
  for(const o of root.children)ok(new T.Box3().setFromObject(o,true).min.y>=0,o.name)
 })
 test('Tread and welt share a complete seam, side '+side,()=>{
  const p=named(side,'底').geometry.attributes.position
  const q=named(side,'底 · 触地').geometry.attributes.position
  for(let i=0;i<96;i++){
   const a=v().fromBufferAttribute(p,i),b=v().fromBufferAttribute(q,q.count-96+i)
   ok(a.distanceTo(b)<1e-7,'open sole at '+a.toArray())
  }
 })
 test('The ankle, calf, tucked trouser and exposed knee have distinct profiles, side '+side,()=>{
  const ankle=width(upper,.168),calf=width(upper,.322)
  ok(ankle>.072&&ankle<.093&&calf>ankle*1.42&&calf<.144)
  ok(width(pants,.381)<width(upper,.381))
  ok(width(pants,.433)>width(pants,.487)*1.07)
 })
 test('Sampled strap centreline follows the boot without free loops, side '+side,()=>{
  const ray=new T.Raycaster(),point=v(),direction=v()
  const bands=root.children.filter(o=>o.userData.side===side&&o.name==='腿缠 · 交搭')
  strictEqual(bands.length,2)
  for(const band of bands){
   const p=band.geometry.attributes.position
   const n=(p.count-1)/2
   for(let i=-100;i<=100;i+=8){
    point.fromBufferAttribute(p,n+i)
    direction.set(x-point.x,0,z+.014-point.z).normalize()
    // Start outside. A tucked end sits just under the surface and a
    // ray starting there would instead report the other side of the boot.
    ray.set(point.clone().addScaledVector(direction,-.01),direction)
    const hit=ray.intersectObject(upper)[0],gap=hit?.distance-.01
    ok(gap>-.004&&gap<.008,'gap '+gap+' at '+point.toArray())
   }
  }
 })
}

test('The advancing thigh clears the front robe panel after the shared pose transform',async()=>{
 const {wardrobe}=await import('./robe.mjs')
 const clothed=new T.Group()
 wardrobe(clothed)
 clothed.updateMatrixWorld(true)
 const panel=clothed.getObjectByName('袍 · 前幅')
 const leg=clothed.children.find(o=>o.name==='袴'&&o.userData.side===-1)
 const ray=new T.Raycaster(),a=v(),p=panel.geometry.attributes.position
 ray.ray.direction.set(0,0,-1)
 let min=Infinity,count=0
 for(let i=0;i<p.count;i++){
  a.fromBufferAttribute(p,i).applyMatrix4(panel.matrixWorld)
  if(a.x>-.073||a.x<-.16||a.y<.55||a.y>.651)continue
  ray.ray.origin.set(a.x,a.y,.35)
  const surface=ray.intersectObject(leg)[0]
  if(!surface)continue
  min=Math.min(min,a.z-surface.point.z)
  count++
 }
 ok(count>20,'missing thigh or hem')
 ok(min>.002,'front panel intersects thigh, gap '+min)
})
