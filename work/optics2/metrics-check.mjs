// node --test work/optics2/metrics-check.mjs
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {measure} from './metrics.mjs'

function flat(y,n=1,alpha=255){
  const p=new Uint8Array(n*4)
  for(let j=0;j<p.length;j+=4){p[j]=p[j+1]=p[j+2]=y;p[j+3]=alpha}
  return p
}
const same=p=>({A:p,B:p,C:p,D:p})
const near=(a,b)=>assert.ok(typeof a==='number'&&Math.abs(a-b)<1e-10,a+' ≠ '+b)

test('640 平方画布，两项变化线性相加，交互为零',()=>{
  const n=640*640
  const panels={A:flat(100,n),B:flat(85,n),C:flat(141,n),D:flat(126,n)}
  const copy=structuredClone(panels)
  const r=measure(panels,640,640)
  assert.deepEqual(panels,copy)
  assert.equal(r.unionPixels,n)
  assert.equal(r.insidePixels,636*636)
  assert.deepEqual(r.AB,{mae:15,bias:-15,inside:15,insideBias:-15,rim:15,iou:1,xorPixels:0,alphaMAE:0})
  assert.deepEqual(r.AB,r.CD)
  assert.equal(r.AC.mae,41)
  assert.deepEqual(r.AC,r.BD)
  assert.equal(r.BC.mae,56)
  assert.equal(r.interaction.mae,0)
  assert.equal(r.interaction.inside,0)
})

test('反例，两个绝对均差相同但变化方向相反，逐像素交互达到 510',()=>{
  const A=flat(0,2),B=flat(255,2)
  A.set(flat(255),4);B.set(flat(0),4)
  const r=measure({A,B,C:B,D:A},2,1)
  assert.equal(r.AB.mae,255)
  assert.equal(r.AB.mae,r.CD.mae)
  assert.equal(r.AB.bias,0)
  assert.equal(r.BC.mae,0)
  assert.equal(r.interaction.bias,0)
  assert.equal(r.interaction.mae,510)
  assert.equal(r.interaction.inside,null)
})

test('反例，轮廓错位且与灰底等亮时亮度误差为零',()=>{
  const A=flat(128,2),B=flat(128,2)
  A[3]=0;B[7]=0
  const r=measure({A,B,C:A,D:B},2,1)
  assert.equal(r.AB.mae,0)
  assert.equal(r.AB.iou,0)
  assert.equal(r.AB.xorPixels,2)
  assert.equal(r.AB.alphaMAE,255)
  assert.equal(r.insidePixels,0)
  assert.equal(r.interaction.mae,0)
})

test('反例，等亮异色不能由 Y′ 判断色差',()=>{
  const p=flat(128),colour=Uint8Array.of(193,111,105,255)
  assert.equal(measure({...same(p),B:colour},1,1).AB.mae,0)
  const red=Uint8Array.of(255,0,0,255)
  near(measure({...same(flat(0)),B:red},1,1).AB.mae,.2126*255)
})

test('四图共用并集分母，IoU 独立二值化，透明区隐藏颜色无影响',()=>{
  const A=flat(255,4,0),B=flat(0,4,0),C=flat(255,4,0),D=flat(0,4,0)
  A[3]=B[3]=255
  C[7]=D[11]=255
  const r=measure({A,B,C,D},4,1)
  assert.equal(r.unionPixels,3)
  assert.equal(r.AB.mae,85)
  assert.equal(r.AB.iou,1)
  assert.equal(r.CD.iou,0)
  assert.equal(r.CD.mae,85)
  // Only the first pixel contributes to AB, yet all three remain in its denominator.
  A.set([11,12,13,0],12)
  assert.deepEqual(measure({A,B,C,D},4,1),r)
})

test('直通道半透明合成，二值轮廓在 128 处切分',()=>{
  const A=flat(0,1,127),B=flat(255,1,128),C=flat(1,1,0),D=flat(250,1,0)
  const r=measure({A,B,C,D},1,1)
  near(r.AB.mae,(127*128+128*127)/255)
  near(r.AC.bias,127*128/255)
  near(r.BD.bias,-128*127/255)
  near(r.interaction.bias,-r.AB.bias)
  assert.equal(r.AB.alphaMAE,1)
  assert.equal(r.AB.iou,0)
  assert.equal(r.CD.iou,null)
  assert.equal(r.CD.mae,0)
})

test('共同内区对图外与第四图半透明孔同时腐蚀两像素',()=>{
  const A=flat(100,121),B=A.slice(),D=A.slice()
  D[4*(5*11+5)+3]=254
  B.set(flat(140),4*(5*11+5)) // Inside the excluded 5×5 square.
  B.set(flat(160),4*(2*11+2)) // An interior corner, outside the exclusion.
  B.set(flat(80),0)           // Border.
  const r=measure({A,B,C:A,D},11,11)
  assert.equal(r.unionPixels,121)
  assert.equal(r.insidePixels,7*7-5*5)
  near(r.AB.inside,60/24)
  near(r.AB.rim,60/97)
  near(r.AB.mae,120/121)
  near(r.AB.bias,80/121)
  near(r.interaction.insideBias,-60/24)
  near(r.AB.inside*r.insidePixels+r.AB.rim*(121-r.insidePixels),r.AB.mae*121)
})

test('空掩膜不虚报完美，拒绝错误维度、通道长度或数据类型',()=>{
  const blank=same(flat(99,4,0)),r=measure(blank,2,2)
  assert.equal(r.unionPixels,0)
  assert.equal(r.AB.iou,null)
  assert.equal(r.AB.mae,null)
  assert.equal(r.AB.alphaMAE,null)
  assert.equal(r.interaction.mae,null)
  assert.throws(()=>measure(blank,0,2),RangeError)
  assert.throws(()=>measure(blank,1.5,2),RangeError)
  assert.throws(()=>measure({...blank,A:new Uint8Array(17)},2,2),RangeError)
  assert.throws(()=>measure({...blank,D:undefined},2,2),TypeError)
  assert.throws(()=>measure({...blank,D:new Float32Array(16)},2,2),TypeError)
})
