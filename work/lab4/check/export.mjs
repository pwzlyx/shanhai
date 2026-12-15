// Encode the replay's complete unretouched frames for the portable viewer.
import {fileURLToPath} from 'node:url'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const cwd=fileURLToPath(new URL('..',import.meta.url))
const input=resolve(cwd,'../desk-test/r2-study/frames',process.argv[2]||'six')
const canvas=createCanvas(1280,720),ctx=canvas.getContext('2d')
for(const group of ['','clay']){
 const from=join(input,group),out=join(cwd,'frames',group)
 mkdirSync(out,{recursive:true})
 const stats=JSON.parse(readFileSync(join(from,'stats.json')))
 assert.equal(stats.frames.length,12)
 const seen=new Set()
 for(const item of stats.frames){
  const image=readFileSync(join(from,item.png))
  assert.equal(createHash('sha256').update(image).digest('hex'),item.sha256)
  assert.equal(item.shot.clay,!!group)
  assert(!seen.has(item.sha256));seen.add(item.sha256)
  const bitmap=await loadImage(image)
  assert(bitmap.width===1280&&bitmap.height===720)
  ctx.drawImage(bitmap,0,0)
  const jpeg=canvas.toBuffer('image/jpeg',94)
  const name=item.png.replace(/\.png$/,'.jpg')
  writeFileSync(join(out,name),jpeg)
  item.jpeg=name;item.jpegHash=createHash('sha256').update(jpeg).digest('hex')
 }
 writeFileSync(join(out,'stats.json'),JSON.stringify(stats,null,2)+'\n')
}
console.log('Exported 24 checked full-frame captures')
// A compact contact sheet. Same pixel scale on both sides of every row.
const sheet=createCanvas(1536,1296),print=sheet.getContext('2d')
for(const [row,name] of ['face','full','paw'].entries()){
 for(const [column,letter] of ['A','B'].entries()){
  const img=await loadImage(join(input,name+'-'+letter+'.png'))
  print.drawImage(img,column*768,row*432,768,432)
 }
}
writeFileSync(join(cwd,'frames','compare.jpg'),sheet.toBuffer('image/jpeg',94))
