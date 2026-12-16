import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,Group,Mesh} from 'three'
import {align,difference,project,proportions,reference} from './perception.mjs'

const W=2048,H=1024
function rect(x,y,w,h){
 const a=new Uint8Array(W*H)
 for(let j=y;j<y+h;j++)a.fill(1,j*W+x,j*W+x+w)
 return a
}

test('projection uses +X camera, +Z left, and independent tail membership',()=>{
 const frame=new Group(),body=new Group()
 body.name='豹躯'
 frame.add(body)
 const tri=()=>{
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([0,0,0, 1,0,1, 0,1,0],3))
  return new Mesh(g)
 }
 const skin=tri(),tail=tri(),brush=new Group(),hidden=tri()
 skin.geometry.setIndex([0,1,2])
 tail.material.name='tail'
 tail.position.z=-2;hidden.visible=false
 body.add(skin,tail,brush,hidden)
 let posed=false
 const mesh=project({frame,adjust(options,bed){
  assert.deepEqual(options,{shape:1,pose:1});assert.equal(bed,undefined);posed=true
 },surface(grey){assert.ok(posed&&grey)}})
 assert.equal(mesh.triangles,1);assert.equal(mesh.tailTriangles,1)
 for(const [view,x] of [['front',700],['side',620]]){
  assert.equal(mesh[view].main[720*W+x],1)
  assert.equal(mesh[view].main[720*W+1320-x],0)
  assert.equal(mesh[view].main[636*W+x],0)
 }
 assert.equal(mesh.side.main[720*W+940],0)
 assert.equal(mesh.side.full[720*W+940],1)
 // The same rearward offset now projects right and slightly down.
 assert.equal(mesh.rear.main[720*W+620],1)
 assert.equal(mesh.rear.main[720*W+700],0)
 assert.equal(mesh.rear.full[768*W+740],1)
})

test('registration absorbs a translation and uniform scale, not width changes',()=>{
 const box=(x,y,w,h)=>{
  const main=rect(x,y,w,h)
  return align({main,full:main}).main
 }
 const a=box(200,300,300,200),b=box(50,100,600,400),c=box(50,100,300,400)
 assert.deepEqual(difference(a,b),{iou:1,meanH:0,p95H:0})
 const diff=difference(a,c)
 assert.equal(diff.iou,.5)
 assert.ok(diff.meanH>0&&diff.p95H>0)
 assert.deepEqual(diff,difference(c,a))
})

test('linear edge distances and IoU are independent of palette',()=>{
 const a=rect(200,300,1,400),b=rect(240,300,1,400)
 const diff=difference(a,b)
 assert.equal(diff.iou,0)
 assert.ok(Math.abs(diff.meanH-.1)<1e-10);assert.equal(diff.p95H,.1)
 assert.throws(()=>difference(a,new Uint8Array(a.length)),/Empty contour/)
})

test('art masks preserve leg gaps and separate the reserved view from the fitting views',async()=>{
 const art=await reference()
 assert.equal(art.sha256,'0ab3d89b08a1e68cc7913af1703cafdf8362d55eb7d6d3881891f45bafdd423a')
 const side=align(art.side),front=align(art.front)
 assert.equal(side.transform.height,418)
 assert.equal(front.transform.height,471)
 assert.equal(proportions(side,'side').shankRuns,4)
 assert.equal(proportions(front,'front').shankRuns,2)
 assert.equal(art.side.main[466*W+400],0)
 assert.equal(art.side.main[300*W+360],1)
 assert.equal(art.side.main[100*W+1010],0)
 assert.equal(art.front.main[880*W+280],0)
 assert.equal(art.rear.main[655*W+815],1)
 assert.equal(art.rear.main[640*W+1155],0)
 assert.equal(art.rear.full[640*W+1155],1)
 for(const {full} of [art.side,art.front]){
  for(let y=490;y<H;y++)assert.equal(full.subarray(y*W+500,(y+1)*W).includes(1),false)
 }
})

test('paper threshold sensitivity does not reorder limb counts',async()=>{
 for(const cutoff of [195,215]){
  const art=await reference(cutoff)
  for(const side of [true,false]){
   const key=side?'side':'front'
   const m=align(art[key]),r=proportions(m,key)
   assert.equal(r.shankRuns,side?4:2)
   assert.ok(Math.abs(m.transform.height-(side?418:471))<=2)
  }
 }
})
