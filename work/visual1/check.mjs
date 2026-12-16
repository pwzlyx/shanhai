import {readFileSync as read,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const here=k=>new URL(k,import.meta.url)
const html=read(here('../../outputs/Shanhai-Visions-I.html'),'utf8')
const sheet=read(here('../../outputs/Shanhai-Visions-I-Compare.html'),'utf8')
const marker='<script id="data" type="application/json">'
assert(html.includes(marker))
const start=html.indexOf(marker)+marker.length,end=html.indexOf('</script>',start)
const files=JSON.parse(html.slice(start,end))
for(const page of [html.slice(0,start)+html.slice(end),sheet]){
 assert(!/localhost:|127\.0\.0\.1:|\/Users\/|\/save\/|\/desk-test\/|<script[^>]*\bsrc=|<img[^>]*\bsrc="https?:/.test(page))
}
const frames='forest creek wood hunter cloth body back zheng eye tails'.split(' ')
const digest=new Set()
function dimension(j){
 assert.equal(j.readUInt16BE(),0xffd8)
 for(let offset=2;offset<j.length-10;){
  assert.equal(j[offset],255)
  const marker=j[offset+1],size=j.readUInt16BE(offset+2)
  if([192,193,194].includes(marker))return [j.readUInt16BE(offset+7),j.readUInt16BE(offset+5)]
  assert(size>=2)
  offset+=2+size
 }
 throw Error('JPEG missing frame')
}
for(const id of frames){
 const buf=Buffer.from(files['frames/'+id+'.jpg'],'base64')
 assert.deepEqual(dimension(buf),[1920,1080],id)
 digest.add(createHash('sha256').update(buf).digest('hex'))
}
assert.equal(digest.size,frames.length)
const keys=['hunter','zheng','forest','resources/river','resources/scans','frames'].flatMap(dir=>
 readdirSync(here(dir)).filter(f=>/\.(jpg|hdr|png|glb)$/.test(f)).map(f=>dir+'/'+f))
assert.deepEqual(Object.keys(files).sort(),keys.sort())
for(const file of keys)assert(read(here(file)).equals(Buffer.from(files[file],'base64')),file)
const sources=['../engine5/frames/path-B','frames/back','../engine5/frames/grove-B','frames/forest','../engine5/frames/portrait-B','frames/hunter','../lab5/frames/face-B','frames/zheng']
const images=[...sheet.matchAll(/src="data:image\/jpeg;base64,([^"]+)"/g)]
assert.equal(sources.length,images.length)
sources.forEach((s,i)=>assert(read(here(s+'.jpg')).equals(Buffer.from(images[i][1],'base64')),s))
console.log('静帧尺寸和去重通过，离线资源及四组对照与源文件一致。',{frames:frames.length,resources:keys.length})
