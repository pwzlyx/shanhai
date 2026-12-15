// Use full decoded PNGs for measurements. JPEGs are only for the gallery.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {measure} from '../../engine1/check/measure.mjs'
const mode=process.argv[2]
assert(['smoke','gallery','controls','sun'].includes(mode))
const src=fileURLToPath(new URL('../../desk-test/e4-qa/'+mode+'/',import.meta.url))
const out=fileURLToPath(new URL('../frames/',import.meta.url))
const load=path=>JSON.parse(readFileSync(path))
const report=load(join(src,'stats.json'))
const hash=data=>createHash('sha256').update(data).digest('hex')
const gallery=[], results=[], W=1280,H=720,N=W*H
const ids=new Map(report.frames.map(f=>[f.png.replace(/\.png$/,''),f]))
const ctx=createCanvas(W,H).getContext('2d')
const queue=(name,data)=>gallery.push([name,data])
async function read(f){
  const bytes=readFileSync(join(src,f.png))
  assert.equal(hash(bytes),f.sha256,f.png+' hash')
  const image=await loadImage(bytes)
  assert.equal(image.width,W)
  assert.equal(image.height,H)
  ctx.drawImage(image,0,0)
  const pixels=ctx.getImageData(0,0,W,H).data
  let min=255,max=0
  for(let i=0;i<pixels.length;i+=4){
    const y=(54*pixels[i]+183*pixels[i+1]+19*pixels[i+2])/256
    min=Math.min(y,min);max=Math.max(y,max)
  }
  assert(max-min>5,'Blank '+f.png)
  if(!f.shot.debug)assert.equal(f.motion.history,f.shot.samples)
  return {image,pixels}
}
function jpeg(f){
  const data=ctx.canvas.toBuffer('image/jpeg',95)
  f.jpeg=f.png.replace('.png','.jpg')
  f.jpegHash=hash(data)
  queue(f.jpeg,data)
}
function compare(a,b,frames,allowSame=false){
  const u=ids.get(a),v=ids.get(b)
  assert.deepEqual(u.capture,v.capture,a+' / '+b+' camera')
  const x=frames.get(a),y=frames.get(b)
  let delta=0,changed=0,strong=0
  for(let k=0;k<x.length;k+=4){
    const d=Math.abs(x[k]-y[k])+Math.abs(x[k+1]-y[k+1])+Math.abs(x[k+2]-y[k+2])
    delta+=d
    if(d)changed++
    if(d>=3*16)strong++
  }
  const row={a,b,changed,strong,mad:+(delta/(3*N)).toFixed(6),calls:[u.calls,v.calls],
    triangles:[u.triangles,v.triangles],sunUpdates:[u.sunStats.renders,v.sunStats.renders]}
  results.push(row)
  console.log(a,b,'changed',changed,'MAD',row.mad)
  if(!allowSame)assert(changed>0,b+' made no difference')
  return row
}

if(mode==='gallery'||mode==='smoke'){
  const {rows,errors}=await measure(src)
  assert.deepEqual(errors,[])
  console.log(rows.join('\n'))
  if(mode==='smoke')process.exit(0)
  const previous=load(fileURLToPath(new URL('../../engine3/frames/stats.json',import.meta.url)))
  const sheet=createCanvas(1920,1620),print=sheet.getContext('2d')
  assert.equal(ids.size,12)
  assert.equal(new Set(report.frames.map(f=>f.sha256)).size,12)
  for(const f of report.frames){
    const {view,version}=f.shot
    assert.equal(f.png,view+'-'+version+'.png')
    assert(f.sun)
    for(const enabled of Object.values(f.config))assert.equal(enabled,version==='B',f.png+' preset')
    assert.deepEqual(f.sun,ids.get(view+'-A').sun,view+' sun mismatch')
    const prior=previous.frames.find(p=>p.shot.view===view&&p.shot.version==='B')
    assert.deepEqual(f.capture,prior.capture,view+' original camera')
    if(version==='A'){
      f.engine3Reference=prior.sha256
      assert.equal(f.sha256,prior.sha256,view+' differs from archived E3')
      console.log(view,'matches archived E3')
    }
    assert.equal(f.history,8)
    const {image}=await read(f)
    jpeg(f)
    const row=['gate','bank','path'].indexOf(view)
    if(row>=0)print.drawImage(image,version==='A'?0:960,row*540,960,540)
  }
  queue('compare.jpg',sheet.toBuffer('image/jpeg',95))
  queue('stats.json',JSON.stringify(report,null,2)+'\n')
}else{
  for(const view of ['gate','bank']){
    const frames=new Map()
    for(const [name,f] of ids){
      if(f.shot.view!==view)continue
      frames.set(name,(await read(f)).pixels)
      if(mode==='sun'&&f.turn!==0)jpeg(f)
    }
    const id=key=>view+'-'+key
    if(mode==='sun'){
      assert.notDeepEqual(ids.get(id('base')).sun.position,ids.get(id('sun')).sun.position)
      assert.deepEqual(ids.get(id('base')).config,ids.get(id('sun')).config)
      assert.equal(ids.get(id('sun')).sunStats.renders,ids.get(id('base')).sunStats.renders+1)
      compare(id('base'),id('sun'),frames)
      continue
    }
    // Use the warm control, which no longer carries one-time shadow draws.
    // Compare both controls too, so a difference caused by activation order
    // is visible even if every feature changed the image.
    const restored=compare(id('control'),id('restore'),frames,true)
    assert(restored.mad<.01,'Instability after restoration')
    for(const flag of ['physical','geometry','fastFilm','fastHistory']){
      const a=ids.get(id('restore')),b=ids.get(id(flag))
      assert.deepEqual(a.sun,b.sun)
      assert.equal(a.config[flag],true)
      assert.deepEqual({...a.config,[flag]:false},b.config)
      const optimised=flag==='fastFilm'||flag==='fastHistory'
      if(optimised){
        assert.equal(a.shaderDraws[flag],a.shot.samples,flag+' optimized pass count')
        assert.equal(b.shaderDraws[flag],0,flag+' disabled pass count')
      }
      if(flag==='geometry')assert.notEqual(a.triangles,b.triangles)
      if(flag==='physical')assert(a.materials.enabled&&!b.materials.enabled&&a.materials.materials>0)
      compare(id('restore'),id(flag),frames,optimised)
    }
    const frozen=ids.get(id('frozen')),moved=ids.get(id('moved'))
    assert.deepEqual(frozen.sun,moved.sun)
    assert.deepEqual({...moved.config,liveLight:false},frozen.config)
    assert.equal(moved.sunStats.renders,frozen.sunStats.renders+1)
    assert(!frozen.bounce.active&&moved.bounce.active)
    assert.equal(moved.bounce.injections,frozen.bounce.injections+1)
    assert.equal(compare(id('normal'),id('frozen'),frames,true).changed,0)
    compare(id('normal'),id('moved'),frames)
    compare(id('frozen'),id('moved'),frames)
    assert.equal(compare(id('normal'),id('back'),frames,true).changed,0)
  }
  writeFileSync(join(src,'effects.json'),JSON.stringify(results,null,2)+'\n')
}
for(const [name,data] of gallery)writeFileSync(join(out,name),data)
