// Verify lossless replay and independent V10 baseline before encoding the portable gallery.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const cwd=fileURLToPath(new URL('..',import.meta.url))
const src=resolve(cwd,'../desk-test/e1/frames'),out=join(cwd,'frames')
const stats=JSON.parse(readFileSync(join(src,'stable/stats.json')))
const base=JSON.parse(readFileSync(join(src,'ref/stats.json')))
const canvas=createCanvas(1280,720),ctx=canvas.getContext('2d')
const sheet=createCanvas(1920,1620),print=sheet.getContext('2d')
const hash=b=>createHash('sha256').update(b).digest('hex')
const seen=new Set()
mkdirSync(out,{recursive:true})
assert.equal(stats.frames.length,10)
assert.equal(base.frames.length,5)
for(const f of stats.frames){
 const {version,view}=f.shot
 const ref=base.frames.find(x=>x.shot.view===view)
 assert(ref&&ref.shot.version==='A')
 assert.deepEqual(ref.capture,f.capture)
 assert.equal(f.png,view+'-'+version+'.png')
 const bytes=readFileSync(join(src,'stable',f.png))
 assert.equal(hash(bytes),f.sha256)
 assert(!seen.has(f.sha256));seen.add(f.sha256)
 if(version==='A'){
  assert.equal(hash(readFileSync(join(src,'ref',f.png))),ref.sha256)
  assert.equal(ref.sha256,f.sha256)
  f.v10Reference=ref.sha256
 }else assert.equal(f.history,8)
 const img=await loadImage(bytes)
 assert(img.width===1280&&img.height===720)
 ctx.drawImage(img,0,0)
 const jpeg=canvas.toBuffer('image/jpeg',95)
 f.jpeg=f.png.replace('.png','.jpg')
 f.jpegHash=hash(jpeg)
 writeFileSync(join(out,f.jpeg),jpeg)
 const row=['valley','bank','path'].indexOf(view)
 if(row>=0)print.drawImage(img,version==='A'?0:960,row*540,960,540)
}
writeFileSync(join(out,'stats.json'),JSON.stringify(stats,null,2)+'\n')
writeFileSync(join(out,'compare.jpg'),sheet.toBuffer('image/jpeg',95))
console.log('Five matching V10 baselines, ten unique frames, identical cameras and poses')
