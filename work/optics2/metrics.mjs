// All four panels must already share a camera, raster coordinates, display
// transform and orientation. Inputs are unassociated (straight) 8-bit sRGB RGBA.
// Rows hold geometry, columns hold renderer:  A B   scan, Three / CPU path
//                                            C D   reconstruction, Three / CPU path
export const protocol=Object.freeze({
  display:"直通道 sRGB 码值在 #808080 上按 alpha 合成。Y′ = 0.2126 R′ + 0.7152 G′ + 0.0722 B′，不量化至整数。",
  mae:"四图任一 alpha > 0 的并集内逐像素绝对差的均值。各对分母均为 unionPixels，码值范围 0–255。",
  inside:"四图 alpha 均为 255 的共同区域，以半径 2 像素的方窗腐蚀。图外无效，分母为 insidePixels。",
  rim:"并集扣除共同内区后的绝对差均值，含部分覆盖、轮廓错位和内边带。",
  bias:"XY 按 Y 减 X 取有符号均值。insideBias 仅取共同内区。",
  silhouette:"每对以 alpha ≥ 128 二值化。iou 为交并比 0–1，xorPixels 为覆盖不一致像素数。alphaMAE 在四图并集上按 0–255 计算。",
  interaction:"先逐像素算 (D−C)−(B−A)，再按相同区域统计。绝对差可达 510。各对 MAE 不构成可相加的成因比例。",
  empty:"分母为零的量返回 null。"
})
const background=128
const unit=10000*255
const labels=['AB','CD','AC','BD','BC']

// All comparisons cancel the constant background. Keep Y′ minus background
// in integer units until reduction. Hidden RGB at alpha=0 contributes zero.
function luma(p,i){
  return (2126*p[i]+7152*p[i+1]+722*p[i+2]-10000*background)*p[i+3]
}
function interior(mask,i,x,y,width,height){
  if(x<2||x+2>=width||y<2||y+2>=height)return false
  for(let k=i-2*width;k<=i+2*width;k+=width)
    if(!(mask[k-2]&&mask[k-1]&&mask[k]&&mask[k+1]&&mask[k+2]))return false
  return true
}
function accumulator(){
  return {abs:0,signed:0,innerAbs:0,innerSigned:0,intersection:0,union:0,alpha:0}
}
function record(s,diff,inside){
  const abs=Math.abs(diff)
  s.abs+=abs
  s.signed+=diff
  if(inside){s.innerAbs+=abs;s.innerSigned+=diff}
}
function pair(s,diff,inside,x,y){
  record(s,diff,inside)
  if(x>=128||y>=128)s.union++
  if(x>=128&&y>=128)s.intersection++
  s.alpha+=Math.abs(x-y)
}
const mean=(total,n,factor=1)=>n?total/(n*factor):null
function summarise(s,n,inner){
  return {
    mae:mean(s.abs,n,unit),bias:mean(s.signed,n,unit),
    inside:mean(s.innerAbs,inner,unit),insideBias:mean(s.innerSigned,inner,unit),
    rim:mean(s.abs-s.innerAbs,n-inner,unit)
  }
}

/** Compare one matched 2×2 experiment. No exposure fit, resampling or alignment. */
export function measure(panels,width,height){
  const pixels=width*height
  if(!Number.isSafeInteger(width)||width<1||!Number.isSafeInteger(height)||height<1||!Number.isSafeInteger(pixels*4))
    throw new RangeError('Expected positive integer raster dimensions')
  for(const id of 'ABCD'){
    const p=panels?.[id]
    if(!(p instanceof Uint8Array||p instanceof Uint8ClampedArray))throw new TypeError(id+' must be RGBA8')
    if(p.length!==4*pixels)throw new RangeError(id+' RGBA length does not match width × height')
  }
  const {A,B,C,D}=panels,opaque=new Uint8Array(pixels)
  for(let i=0,j=3;i<pixels;i++,j+=4)
    opaque[i]=A[j]===255&&B[j]===255&&C[j]===255&&D[j]===255
  const sums=Object.fromEntries(labels.map(id=>[id,accumulator()]))
  const interaction=accumulator()
  let unionPixels=0,insidePixels=0
  for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
    const j=4*i,aa=A[j+3],ab=B[j+3],ac=C[j+3],ad=D[j+3]
    if(!(aa||ab||ac||ad))continue
    unionPixels++
    const inside=interior(opaque,i,x,y,width,height)
    if(inside)insidePixels++
    const a=luma(A,j),b=luma(B,j),c=luma(C,j),d=luma(D,j)
    pair(sums.AB,b-a,inside,aa,ab)
    pair(sums.CD,d-c,inside,ac,ad)
    pair(sums.AC,c-a,inside,aa,ac)
    pair(sums.BD,d-b,inside,ab,ad)
    pair(sums.BC,c-b,inside,ab,ac)
    record(interaction,(d-c)-(b-a),inside)
  }
  const result={}
  for(const id of labels){
    const s=sums[id]
    result[id]={
      ...summarise(s,unionPixels,insidePixels),
      iou:mean(s.intersection,s.union),xorPixels:s.union-s.intersection,
      alphaMAE:mean(s.alpha,unionPixels)
    }
  }
  return {...result,interaction:summarise(interaction,unionPixels,insidePixels),unionPixels,insidePixels}
}
