// The color buffer is bottom-up. Export original PNGs, then use only the
// decoded PNGs in the sheet so deferred canvas draws cannot share a source.
import {createCanvas,ImageData,loadImage} from '@napi-rs/canvas'
import fs from 'node:fs'
const [columns,...files]=process.argv.slice(2)
const w=480,h=270,row=1280*4
const sheet=createCanvas(columns*w,Math.ceil(files.length/columns)*h),ctx=sheet.getContext('2d')
const cells=[]
for(const [i,name] of files.entries()){
  if(fs.existsSync(name+'.rgba')){
    const raw=fs.readFileSync(name+'.rgba')
    if(raw.length!==row*720) throw Error('Wrong frame size '+name)
    const data=new Uint8ClampedArray(row*720)
    for(let j=0;j<720;j++)data.set(raw.subarray(j*row,(j+1)*row),(719-j)*row)
    const frame=createCanvas(1280,720)
    frame.getContext('2d').putImageData(new ImageData(data,1280,720),0,0)
    fs.writeFileSync(name,frame.toBuffer('image/png'))
  }
  const image=await loadImage(fs.readFileSync(name))
  if(image.width!==1280||image.height!==720) throw Error('Wrong PNG size '+name)
  const cell=createCanvas(w,h).getContext('2d')
  cell.drawImage(image,0,0,w,h)
  const pixels=cell.getImageData(0,0,w,h)
  const x=i%columns*w, y=Math.floor(i/columns)*h
  ctx.putImageData(pixels,x,y)
  cells.push({x,y,name,pixels})
}
const png=sheet.toBuffer('image/png')
const decoded=createCanvas(sheet.width,sheet.height).getContext('2d')
decoded.drawImage(await loadImage(png),0,0)
for(const {x,y,name,pixels} of cells){
  const data=decoded.getImageData(x,y,w,h).data
  if(!Buffer.from(data).equals(Buffer.from(pixels.data)))throw Error('Sheet mismatch '+name)
}
fs.writeFileSync('sheet.png',png)
