import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const here=f=>new URL(f,import.meta.url)
const read=f=>readFileSync(here(f),'utf8')
const r=JSON.parse(read('results.json')),t=JSON.parse(read('transfer.json'))
const atlas=JSON.parse(read('atlas.json'))
assert.equal(r.shape.inputs.reconstruction,t.protocol.reconstruction)
const imgs={}
function collect(dir,id){
 assert.match(id,/^[a-z-]+$/)
 imgs[id]='data:image/png;base64,'+readFileSync(here(dir+'/'+id+'.png')).toString('base64')
}
for(const id of Object.keys(r.frames))if(/^(scan|mask|depth)-\w+-(real|vis|path)$/.test(id))collect('frames',id)
for(const id of Object.keys(atlas))collect('atlas',id)
assert.equal(Object.keys(imgs).length,66)
delete r.frames;delete r.matrix
const page=read('review.html').replace('__LOGIC__',()=>read('review.js'))
 .replace('__DATA__',()=>JSON.stringify({r,t,imgs}).replace(/</g,'\\u003c'))
const out=here('../../outputs/Shanhai-Research-VIII.html')
mkdirSync(new URL('.',out),{recursive:true})
writeFileSync(out,page)
console.log('Shanhai-Research-VIII.html',Object.keys(imgs).length,'images',Buffer.byteLength(page),'bytes')
