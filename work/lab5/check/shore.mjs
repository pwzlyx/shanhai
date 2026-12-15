// Single-variable shore check. Compare lossless renders, with the same
// actor, image processing, animation time, camera and renderer settings.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'

const dir=new URL('../../desk-test/r5/frames/shore/',import.meta.url)
const bytes=file=>readFileSync(new URL(file,dir))
const report=prefix=>JSON.parse(bytes(prefix+'stats.json'))
const old=report('plain/'),current=report('')
for(const key of ['stage','device','hdr','msaa','programs'])assert.equal(old[key],current[key],key)
assert(current.hdr&&current.msaa===4,'Use the reference HDR and MSAA settings')
const water=[860,473,386,228]
const controls={paw:[692,135,72,102],full:[468,295,103,106]}

async function image(frame,prefix){
 const data=bytes(prefix+frame.png)
 assert.equal(createHash('sha256').update(data).digest('hex'),frame.sha256,frame.png)
 const view=await loadImage(data)
 assert(view.width===1280&&view.height===720)
 const c=createCanvas(view.width,view.height).getContext('2d')
 c.drawImage(view,0,0)
 return box=>c.getImageData(...box).data
}

function sample(data){
 const [,,width,height]=water
 const y=new Float64Array(width*height)
 let sum=0,residual=0
 for(let i=0;i<y.length;i++){
  y[i]=.2126*data[4*i]+.7152*data[4*i+1]+.0722*data[4*i+2]
  sum+=y[i]
 }
 // Fixed radius to capture local differences without counting the
 // absolute brightness of the whole water sample as local contrast.
 const r=4
 for(let j=r;j<height-r;j++)for(let i=r;i<width-r;i++){
  const k=j*width+i
  residual+=Math.abs(y[k]-.25*(y[k-r]+y[k+r]+y[k-width*r]+y[k+width*r]))
 }
 y.sort()
 return {mean:sum/y.length,p95:y[Math.floor(.95*y.length)],p99:y[Math.floor(.99*y.length)],
  local:residual/((width-2*r)*(height-2*r))}
}

for(const view of ['full','paw']){
 const lookup=report=>report.frames.find(frame=>frame.png===view+'-B.png')
 const a=lookup(old),b=lookup(current)
 assert(a&&b,'Need both paw-B.png and full-B.png in each capture')
 assert.deepEqual(b.shot,{version:'B',view,width:1280,height:720,yaw:0,pitch:0,time:1.3,
  zoom:1,clay:false,lightAngle:0,fast:false,plainShore:false},'Reference camera changed')
 assert.deepEqual(a.shot,{...b.shot,plainShore:true},'Only the surface may change')
 for(const key of ['calls','triangles','specimenFaces'])assert.equal(a[key],b[key],key)
 const before=await image(a,'plain/'),after=await image(b,'')
 assert.notEqual(a.sha256,b.sha256,'Surface switch has no visible effect')
 assert(Buffer.from(before(controls[view])).equals(Buffer.from(after(controls[view]))),view+' actor control changed')
 console.log(view,'actor control unchanged',controls[view],b.calls,'draws',b.triangles,'tris',a.sha256.slice(0,12),'→',b.sha256.slice(0,12))
 if(view==='paw'){
  const from=sample(before(water)),to=sample(after(water))
  console.log('water',water,{from,to})
  assert(to.p95<from.p95,'Shallow-water highlights were not reduced')
 }
}
