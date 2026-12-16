// Pixel chart of the actual orthographic coverage sets. Each coloured pixel
// maps to one differing sample. No dilation, edge marker or sharpening.
import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'

const sheet=createCanvas(2048,786),ctx=sheet.getContext('2d')
const ink='#20373c',paper='#f7f6f0',accent='#da4825'
ctx.fillStyle=paper
ctx.fillRect(0,0,sheet.width,sheet.height)
function label(text,x,y,sz,color=ink,weight=500){
 ctx.fillStyle=color;ctx.font=weight+' '+sz+'px "PingFang SC","Heiti SC",sans-serif'
 ctx.fillText(text,x,y)
}
label('什么改变了轮廓？',44,58,38,ink,600)
label('行山者与狰的躯干及四肢　 /　同一侧视投影　 /　色块按像素原样记录',44,101,24)
ctx.fillStyle=ink;ctx.fillRect(1458,44,25,25)
label('前后都覆盖',1497,66,24)
ctx.fillStyle=accent;ctx.fillRect(1704,44,25,25)
label('覆盖发生变化',1745,66,24)
for(let j=0;j<2;j++){
 const x=j*1024
 ctx.fillStyle='#d7ddda';ctx.fillRect(x+44,132,936,2)
 label(j?'B　只将躯干截面半径放大 10%':'A　只将采样间距缩小 28%',x+44,185,30,ink,600)
 label(j?'沿用原采样间距，骨点保持原位':'沿用原始体型，三角面数接近翻倍',x+44,223,23,'#526466')
}
ctx.fillStyle='#d7ddda';ctx.fillRect(1023,146,2,565)
export function plot(id,a,b,c){
 const human=id==='human'
 for(const [j,target] of [b,c].entries()){
  const centre=j*1024+(human?177:650)
  let diff=0
  for(let i=0;i<a.depth.length;i++){
   const base=a.depth[i]!==-Infinity,other=target.depth[i]!==-Infinity
   if(!base&&!other)continue
   const x=centre+i%1024-512,y=180+Math.floor(i/1024)
   ctx.fillStyle=base===other?ink:accent
   ctx.fillRect(x,y,1,1)
   if(base!==other)diff++
  }
  ctx.textAlign='center'
  label((human?'行山者':'狰')+'　'+diff.toLocaleString('en-US')+' 像素',centre,757,25,accent,600)
  ctx.textAlign='left'
 }
}
export function savePlot(){writeFileSync(new URL('silhouettes.png',import.meta.url),sheet.toBuffer('image/png'))}
