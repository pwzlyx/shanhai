// The first portrait pays for the cold sun cache. Use the restored 05
// as the warm submission baseline, after checking the two 05 images match.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const path=name=>new URL('../../desk-test/e5-detail-qa/'+name,import.meta.url)
const load=name=>JSON.parse(readFileSync(path(name)))
const rows=load('stats.json').frames
const W=1280,H=720,n=W*H,ctx=createCanvas(W,H).getContext('2d')
assert.equal(rows.length,9)
async function pixels(f){
  const raw=readFileSync(path(f.png))
  assert.equal(createHash('sha256').update(raw).digest('hex'),f.sha256)
  const img=await loadImage(raw)
  assert.equal(img.width,W);assert.equal(img.height,H)
  ctx.drawImage(img,0,0)
  const data=ctx.getImageData(0,0,W,H).data
  let lo=255,hi=0
  for(let i=0;i<data.length;i+=4){
    lo=Math.min(lo,data[i]);hi=Math.max(hi,data[i])
    if(data[i+3]!==255)throw Error('Unexpected alpha')
  }
  assert(hi-lo>32,'Empty image')
  return data
}
function diff(a,b){
  let changed=0,total=0,sum2=0,peak=0,minX=W,minY=H,maxX=-1,maxY=-1
  for(let i=0;i<n;i++){
    let local=0
    for(let c=0;c<3;c++){
      const d=Math.abs(a[4*i+c]-b[4*i+c])
      local+=d;sum2+=d*d;peak=Math.max(peak,d)
    }
    if(!local)continue
    changed++;total+=local
    const x=i%W,y=Math.floor(i/W)
    minX=Math.min(minX,x);minY=Math.min(minY,y)
    maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)
  }
  return {changed,peak,mean:total/(3*n),rms:Math.sqrt(sum2/(3*n)),
    changedMean:changed?total/(3*changed):0,bounds:changed?[minX,minY,maxX,maxY]:null}
}
const results=[]
for(const view of ['portrait','path','valley']){
  const [off,on,back]=['off','on','return'].map(label=>rows.find(f=>f.png===view+'-'+label+'.png'))
  for(const f of [off,on,back]){
    assert.equal(f.shot.view,view)
    assert.equal(f.shot.version,'B')
    assert(f.bones===21&&f.poseHash&&f.motion.history===4&&f.history===4&&f.shot.samples===4)
    for(const k of ['capture','poseHash','sun'])assert.deepEqual(f[k],off[k],k+' mismatch')
    assert.deepEqual(f.config,{terrain:true,botany:true,skin:true,hair:true,economy:true,detail:f===on})
    assert.equal(f.detail.enabled,f===on)
  }
  const a=await pixels(off),b=await pixels(on),c=await pixels(back)
  const restore=diff(a,c),error=diff(a,b)
  assert.equal(restore.changed,0,view+' did not restore')
  const submitted=back.triangles-on.triangles
  const mirror=back.mirrors.reduce((sum,m,i)=>sum+m.triangles-on.mirrors[i].triangles,0)
  assert.equal(on.detail.level,view==='portrait'?1:0)
  if(view==='portrait'){
    assert.equal(error.changed,0,'Close-up changed')
    assert.equal(submitted,0)
  }else assert(submitted>0&&on.detail.savedTriangles>0)
  const row={view,submitted,mirror,ratio:submitted/back.triangles,triangles:[back.triangles,on.triangles],
    calls:[back.calls,on.calls],projectedHeight:on.detail.projectedHeight,restore,error}
  results.push(row)
  console.log(JSON.stringify(row))
}
if(process.argv.includes('--verify-only'))assert.deepEqual(results,load('error.json'))
else writeFileSync(path('error.json'),JSON.stringify(results,null,2)+'\n')
