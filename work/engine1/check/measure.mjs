// node work/engine1/check/measure.mjs [stable]
// Compare the decoded, display-referred frames. Never read gallery JPEGs.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual} from 'node:util'

const W=1280,H=720,N=W*H
const base=fileURLToPath(new URL('../../desk-test/e1/frames/',import.meta.url))
const fraction=n=>n===0?'0':(100*n/N).toFixed(4)

async function readFrame(directory,{png,sha256}){
 if(typeof png!=='string'||!/^[^/\\]+\.png$/i.test(png))throw Error('PNG 文件名无效')
 const bytes=readFileSync(join(directory,png))
 if(createHash('sha256').update(bytes).digest('hex')!==sha256)throw Error(png+' 与清单的 SHA-256 不符')
 if(!bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))throw Error(png+' 并非 PNG')
 const image=await loadImage(bytes)
 if(image.width!==W||image.height!==H)throw Error(png+' 实际尺寸不符')
 const ctx=createCanvas(W,H).getContext('2d')
 ctx.drawImage(image,0,0)
 const pixels=ctx.getImageData(0,0,W,H).data
 const luma=new Float32Array(N),hist=new Uint32Array(256)
 let black=0,white=0,flat=true
 for(let i=0;i<N;i++){
  const k=i*4,r=pixels[k],g=pixels[k+1],b=pixels[k+2]
  if(pixels[k+3]!==255)throw Error(png+' 含透明像素，无法按最终画面比较')
  if(r!==pixels[0]||g!==pixels[1]||b!==pixels[2])flat=false
  if(r+g+b===0)black++
  if(r+g+b===765)white++
  luma[i]=.2126*r+.7152*g+.0722*b
  hist[Math.round(luma[i])]++
 }
 if(flat)throw Error(png+' 为空帧或纯色帧')
 function percentile(p){
  let count=0
  for(let y=0;y<hist.length;y++)if((count+=hist[y])>=N*p)return y
 }
 // Same radius and four-neighbour residual as lab5/check/shore.mjs,
 // applied to the whole image, excluding its four-pixel border.
 const r=4
 let residual=0
 for(let y=r;y<H-r;y++)for(let x=r;x<W-r;x++){
  const i=y*W+x
  residual+=Math.abs(luma[i]-.25*(luma[i-r]+luma[i+r]+luma[i-W*r]+luma[i+W*r]))
 }
 return {pixels,levels:[.05,.5,.95].map(percentile).join('/'),
  black:fraction(black),white:fraction(white),local:(residual/((W-2*r)*(H-2*r))).toFixed(2)}
}

async function compare(directory,{A,B}){
 if(!A||!B)throw Error('缺少 '+(A?'B':'A')+' 帧')
 if(A.capture||B.capture){
  if(!isDeepStrictEqual(A.capture,B.capture))throw Error('实际渲染矩阵或角色状态不同')
 }
 const keys=new Set([...Object.keys(A.shot),...Object.keys(B.shot)])
 const changed=[...keys].filter(k=>k!=='version'&&!isDeepStrictEqual(A.shot[k],B.shot[k]))
 if(changed.length)throw Error('拍摄参数不一致（'+changed.join('、')+'）')
 const s=A.shot
 if(s.width!==W||s.height!==H)throw Error('清单尺寸应为 1280×720')
 if(![s.yaw,s.pitch,s.zoom,s.time].every(Number.isFinite)||s.zoom<=0)throw Error('机位或时间参数缺失或无效')
 const a=await readFrame(directory,A),b=await readFrame(directory,B)
 let diff=0
 for(let i=0;i<a.pixels.length;i++)diff+=Math.abs(a.pixels[i]-b.pixels[i])
 if(!diff)throw Error('A、B 解码后的像素完全相同')
 const cells=['levels','black','white','local'].map(k=>a[k]+' → '+b[k])
 const mean=diff/(3*N)
 return [...cells,mean<.005?'&lt;0.005':mean.toFixed(2)].join(' | ')
}

export async function measure(directory){
 const {frames}=JSON.parse(readFileSync(join(directory,'stats.json'),'utf8'))
 if(!Array.isArray(frames)||!frames.length)throw Error('清单中没有渲染帧')
 const groups=new Map(),errors=[],rows=[]
 for(const [i,frame] of frames.entries()){
  const {view,version}=frame?.shot??{}
  if(typeof view!=='string'||!view.trim()||!['A','B'].includes(version)){
   errors.push('清单第 '+(i+1)+' 帧的机位名或版本无效')
   continue
  }
  if(!groups.has(view))groups.set(view,{})
  const pair=groups.get(view)
  if(pair[version])errors.push(view+' 重复收录 '+version+' 帧')
  else pair[version]=frame
 }
 for(const [view,pair] of groups){
  try{rows.push('| '+view+' | '+await compare(directory,pair)+' |')}
  catch(error){errors.push(view+' · '+error.message)}
 }
 return {rows,errors}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 let rows=[],errors=[]
 try{({rows,errors}=await measure(resolve(base,process.argv[2]??'stable')))}
 catch(error){errors.push(error.message)}
 if(errors.length){
  console.log('**自检失败**\n\n'+errors.map(e=>'- '+e).join('\n')+'\n')
  process.exitCode=1
 }else console.log('**自检通过**　'+rows.length+' 组同参数 A → B，均非空且像素有变化。\n')
 if(rows.length)console.log([
  '| 机位 | 亮度 P05/50/95 | 黑截断 % | 白截断 % | 局部对比 | RGB 平均绝对差 |',
  '| --- | ---: | ---: | ---: | ---: | ---: |',...rows,'',
  '箭头表示 A → B。亮度采用 0–255 的 Y′，截断统计纯黑、纯白像素。局部对比取每点与四向 4 像素邻点均值的亮度绝对差，再求平均。',
  '指标用于定位差异。画面优劣仍需对照原帧判断。'
 ].join('\n'))
}
