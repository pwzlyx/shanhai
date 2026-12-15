// Read-only, offline verification. Run from the repository root:
// node work/lab3/environment/verify.mjs
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import {measure} from './shore.mjs'

const html=file=>readFileSync(new URL('../../../outputs/'+file,import.meta.url),'utf8')
const original=JSON.parse(html('Shanhai-X-study.html').match(/const shots=(\[.*\])\r?\n/)[1])
const lab=html('Shanhai-Shore-Lab.html')
const data=JSON.parse(lab.match(/<script id="measurements" type="application\/json">([^<]+)<\/script>/)[1])
const baseline=measure()
assert.equal(data.degrees,12)
assert.equal(data.width,1280)
assert.equal(data.height,720)
assert.deepEqual(data.views.map(v=>v.id),['lock','side','bank','stone'])
assert.equal((lab.match(/data:image\/jpeg;base64,/g)??[]).length,4)
assert.doesNotMatch(lab,/(?:https?:\/\/|file:\/\/|<script\b[^>]*\bsrc\s*=|\bfetch\s*\()/i)
new Script(lab.match(/<script>([\s\S]+?)<\/script>/)[1])

// Rebuild each mask byte by byte and require the same set of occupied pixels.
function verifyRuns(encoded,mask,label){
  const buf=Buffer.from(encoded,'base64')
  assert.equal(buf.length%8,0)
  let end=0,area=0
  const decoded=new Uint8Array(mask.length)
  for(let i=0;i<buf.length;i+=8){
    const start=buf.readUInt32LE(i),length=buf.readUInt32LE(i+4)
    assert.ok(start>=end&&length>0&&start+length<=mask.length,label+' invalid run')
    end=start+length
    decoded.fill(1,start,end)
    area+=length
  }
  assert.deepEqual(decoded,mask,label+' pixel mismatch')
  return area
}
const west={stone:401257,bank:294848,side:58036,lock:48849}
for(const shot of data.views){
  const {id}=shot
  const source=original.find(entry=>entry[5]===id)
  assert.ok(shot.frame===source[3],id+' is not the published V10 frame')
  const ref=baseline.shots[id]
  assert.deepEqual(shot.origin,ref.origin)
  assert.equal(shot.heading,ref.heading)
  for(const key of ['A','B']){
    const area=verifyRuns(shot[key],ref[key],id+'/'+key)
    assert.equal(area,shot['area'+key])
  }
  assert.equal(shot.areaB,west[id])
}
for(const key of ['mapSize','span','center'])assert.equal(data.map[key],baseline.map[key])
for(const key of ['A','B'])verifyRuns(data.map[key],baseline.map[key],'plan/'+key)
console.log('SHORE_LAB_OK 4 V10 JPEGs, 8 pixel masks, 2 plan masks, no external requests')
