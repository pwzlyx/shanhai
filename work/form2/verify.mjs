import {readFileSync as read,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const here=k=>new URL(k,import.meta.url)
const html=read(here('../../outputs/Shanhai-Form-II.html'),'utf8')
const sheet=read(here('../../outputs/Shanhai-Form-II-Compare.html'),'utf8')
const marker='<script id="data" type="application/json">'
assert(html.includes(marker))
function unpack(source){
 const i=source.indexOf(marker)
 assert(i>0)
 const j=source.indexOf('</script>',i+marker.length)
 const page=source.slice(0,i)+source.slice(j)
 return {page,data:JSON.parse(source.slice(i+marker.length,j))}
}
const {page:scene,data:files}=unpack(html),{page:gallery,data:pairs}=unpack(sheet)
for(const page of [scene,gallery]){
 assert(!/localhost:|127\.0\.0\.1:|\/Users\/|\/save\/|\/desk-test\/|<script[^>]*\bsrc=|<img[^>]*\bsrc="https?:/.test(page))
}
const frames='hand drape front ankle paws hunter cloth body back zheng eye tails'.split(' ')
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

const keys=['hunter','zheng','forest','resources/river','resources/scans'].flatMap(dir=>
 readdirSync(here('../visual1/'+dir)).filter(f=>/\.(jpg|hdr|png|glb)$/.test(f)).map(f=>dir+'/'+f))
assert.deepEqual(Object.keys(files).sort(),keys.concat(frames.map(s=>'frames/'+s+'.jpg')).sort())
for(const file of keys)assert(read(here('../visual1/'+file)).equals(Buffer.from(files[file],'base64')),file)
const all=new Set()
assert.equal(Object.keys(pairs).length,48)
for(const code of ['ag','bg','ac','bc'])for(const name of frames){
 const data=pairs[code+'/'+name]
 const jpeg=Buffer.from(data,'base64')
 const path='frames/'+(code==='bg'?'':code+'/')+name+'.jpg'
 assert.deepEqual(dimension(jpeg),[1920,1080],path)
 assert(read(here(path)).equals(jpeg),path)
 if(code==='bg')assert.equal(files[path]===data,true,path)
 all.add(createHash('sha256').update(jpeg).digest('hex'))
}
assert.equal(all.size,48)
const app=read(here('app.mjs'),'utf8'),reference=read(here('../form1/app.mjs'),'utf8')
for(const name of ['hunter','cloth','body','back','zheng','eye','tails','front','drape','hand']){
 const line=s=>s.split('\n').find(q=>q.startsWith(' '+name+':[['))?.trim().replace(/,$/,'')
 assert(line(reference)&&line(reference)===line(app),'机位、曝光或焦点漂移 '+name)
}
for(const entry of ['framing','ground','light','forest/index','contact']){
 assert(app.includes("from '../visual1/"+entry+".mjs'"),entry)
}
console.log('两份离线页、十二个机位的四十八张原图及十个沿用机位的参数核对通过。')
