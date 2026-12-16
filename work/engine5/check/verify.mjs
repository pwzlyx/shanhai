// Compare decoded lossless PNGs. Gallery JPEGs are only published after validation.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const mode=process.argv[2]
assert(['reference','smoke','gallery','controls'].includes(mode))
const src=fileURLToPath(new URL('../../desk-test/e5-qa/'+mode+'/',import.meta.url))
const out=fileURLToPath(new URL('../frames/',import.meta.url))
const load=path=>JSON.parse(readFileSync(path))
const report=load(join(src,'stats.json'))
const hash=data=>createHash('sha256').update(data).digest('hex')
const gallery=[],results=[],W=1280,H=720,N=W*H
const ids=new Map(report.frames.map(f=>[f.png.replace(/\.png$/,''),f]))
const ctx=createCanvas(W,H).getContext('2d')
const queue=(name,data)=>gallery.push([name,data])
const previous=load(fileURLToPath(new URL('../../engine4/frames/stats.json',import.meta.url)))
const flags=['terrain','botany','skin','hair','economy']
const views=['gate','valley','bank','path','portrait','grove']
const probes={grove:['terrain','botany'],portrait:['skin','hair'],path:['economy']}
assert.equal(ids.size,report.frames.length)

async function read(f){
  const bytes=readFileSync(join(src,f.png))
  assert.equal(hash(bytes),f.sha256,f.png+' hash')
  const image=await loadImage(bytes)
  assert.equal(image.width,W)
  assert.equal(image.height,H)
  ctx.drawImage(image,0,0)
  const pixels=ctx.getImageData(0,0,W,H).data
  let sum=0,sq=0
  for(let i=0;i<pixels.length;i+=4){
    const y=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]
    sum+=y;sq+=y*y
    if(pixels[i+3]!==255)throw Error(f.png+' incomplete image')
  }
  const sd=Math.sqrt(Math.max(0,sq/N-(sum/N)**2))
  assert(sd>1,'Blank '+f.png)
  f.display={mean:+(sum/N).toFixed(4),sd:+sd.toFixed(4)}
  assert.equal(f.history,f.shot.samples)
  assert.equal(f.motion.history,f.shot.samples)
  if(mode==='gallery'||mode==='controls'){
    const {version,switches}=f.shot
    const config=Object.fromEntries(flags.map(k=>[k,version==='B'&&(switches[k]??true)]))
    assert.deepEqual(f.config,config,f.png+' preset')
  }
  return {image,pixels}
}
function jpeg(f){
  const data=ctx.canvas.toBuffer('image/jpeg',95)
  f.jpeg=f.png.replace('.png','.jpg')
  f.jpegHash=hash(data)
  queue(f.jpeg,data)
}
function mirror(f){
  return f.mirrors.reduce((sum,m)=>({passes:sum.passes+1,pixels:sum.pixels+m.width*m.height,
    calls:sum.calls+m.calls,triangles:sum.triangles+m.triangles}),{passes:0,pixels:0,calls:0,triangles:0})
}
function compare(a,b,frames){
  const u=ids.get(a),v=ids.get(b)
  for(const k of ['capture','poseHash','sun'])assert.deepEqual(u[k],v[k],a+' / '+b+' '+k)
  const sameShot=({version,switches,...rest})=>rest
  assert.deepEqual(sameShot(u.shot),sameShot(v.shot))
  const x=frames.get(a),y=frames.get(b)
  let delta=0,changed=0,strong=0,max=0
  for(let k=0;k<x.length;k+=4){
    const d=Math.abs(x[k]-y[k])+Math.abs(x[k+1]-y[k+1])+Math.abs(x[k+2]-y[k+2])
    delta+=d
    if(d)changed++
    if(d>=3*16)strong++
    max=Math.max(d,max)
  }
  const row={a,b,changed,strong,mad:+(delta/(3*N)).toFixed(6),maxRGB:+(max/3).toFixed(3),
    calls:[u.calls,v.calls],triangles:[u.triangles,v.triangles],mirrors:[mirror(u),mirror(v)]}
  results.push(row)
  console.log(a,b,'changed',changed,'MAD',row.mad)
  return row
}
if(mode==='reference'){
  assert.equal(ids.size,views.length)
  for(const view of views){
    const f=ids.get(view+'-04')
    assert(f&&f.shot.version==='B'&&f.shot.samples===8)
    await read(f)
    const prior=previous.frames.find(p=>p.shot.view===view&&p.shot.version==='B')
    if(prior){
      assert.deepEqual(f.capture,prior.capture,view+' original camera')
      assert.deepEqual(f.sun,prior.sun,view+' original sun')
      assert.equal(f.sha256,prior.sha256,view+' independent 04 differs from archive')
    }
    console.log(view,f.sha256.slice(0,12),prior?'matches archived E4':'new E4 camera')
  }
}else if(mode!=='controls'){
  const publish=mode==='gallery'
  const chosen=publish?views:['gate','bank']
  const independent=publish&&load(join(src,'../reference/stats.json'))
  assert.equal(ids.size,chosen.length*2)
  const canvas=createCanvas(1920,1620),print=canvas.getContext('2d')
  for(const view of chosen){
    const pair=new Map()
    for(const version of 'AB'){
      const key=view+'-'+version,f=ids.get(key)
      assert(f&&f.shot.view===view&&f.shot.version===version,key)
      const {image,pixels}=await read(f)
      pair.set(key,pixels)
      if(!publish)continue
      assert.equal(f.history,8)
      if(version==='A'){
        const baseline=independent.frames.find(p=>p.shot.view===view)
        assert.equal(f.sha256,baseline.sha256,view+' differs from separate 04 render')
        assert.deepEqual(f.capture,baseline.capture,view+' separate 04 camera')
        assert.deepEqual(f.poseHash,baseline.poseHash,view+' separate 04 pose')
        f.engine4Reference=baseline.sha256
      }
      const prior=previous.frames.find(p=>p.shot.view===view&&p.shot.version==='B')
      if(prior){
        assert.deepEqual(f.capture,prior.capture,view+' original camera')
        assert.deepEqual(f.sun,prior.sun,view+' original sun')
        if(version==='A'){
          assert.equal(f.sha256,prior.sha256,view+' differs from archived E4')
          console.log(view,'matches archived E4')
        }
      }
      jpeg(f)
      const row=['portrait','grove','path'].indexOf(view)
      if(row>=0)print.drawImage(image,version==='A'?0:960,row*540,960,540)
    }
    compare(view+'-A',view+'-B',pair)
  }
  if(publish){
    assert.equal(new Set(report.frames.filter(f=>f.shot.version==='A').map(f=>f.sha256)).size,6)
    assert.equal(new Set(report.frames.filter(f=>f.shot.version==='B').map(f=>f.sha256)).size,6)
    queue('compare.jpg',canvas.toBuffer('image/jpeg',95))
    queue('stats.json',JSON.stringify(report,null,2)+'\n')
  }
}else{
  assert.equal(ids.size,3*Object.keys(probes).length+flags.length)
  for(const [view,features] of Object.entries(probes)){
    const frames=new Map(),id=key=>view+'-'+key
    for(const [name,f] of ids)if(f.shot.view===view)frames.set(name,(await read(f)).pixels)
    const returned=compare(id('before'),id('return'),frames)
    assert.equal(returned.changed,0,'Did not return to 04 at '+view)
    for(const flag of features){
      const a=ids.get(id('full')),b=ids.get(id(flag))
      assert.deepEqual({...a.config,[flag]:false},b.config)
      const diff=compare(id('full'),id(flag),frames)
      if(flag==='economy'){
        const [fast,regular]=diff.mirrors
        const on=a.mirror,off=b.mirror
        diff.lastMirror=[on,off]
        console.log('Reflection submissions',fast,regular,'last active frame',on,off)
        assert(on.enabled&&on.active&&!off.enabled)
        assert(on.coverage>=0&&on.coverage<=1&&on.shadedPixels<=on.pixels&&on.pixels>0)
        for(const frame of [a,b]){
          assert.equal(frame.mirrors.length,frame.shot.samples)
          for(const key of ['width','height','calls','triangles'])
            assert.equal(frame.mirror[key],frame.mirrors.at(-1)[key],'mirror counter '+key)
        }
        assert(on.shadedPixels<on.pixels||fast.pixels<regular.pixels||
               fast.triangles<regular.triangles||fast.calls<regular.calls,
               'No measured reduction in reflection work')
      }else{
        assert(a[flag].enabled&&!b[flag].enabled,flag+' module did not toggle')
        assert(diff.changed>0,flag+' made no image change')
      }
    }
  }
}
if(process.argv.includes('--verify-only')){
  assert.deepEqual(load(join(src,'effects.json')),results)
  for(const [name,data] of gallery)
    assert.equal(hash(readFileSync(join(out,name))),hash(data),name+' does not match the replay')
}else{
  writeFileSync(join(src,'effects.json'),JSON.stringify(results,null,2)+'\n')
  if(gallery.length)mkdirSync(out,{recursive:true})
  for(const [name,data] of gallery)writeFileSync(join(out,name),data)
}
