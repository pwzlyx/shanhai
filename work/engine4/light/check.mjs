// Fast API checks by default. Pass --angle for r180 shader linkage and
// actual shadow/irradiance measurements via the project's offline EGL rig.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import * as T from 'three'
import {makeLighting} from './index.mjs'
import {makeContact} from './contact.mjs'
import {makeContact as oldContact} from '../../engine3/core/contact.mjs'
import {makeSunCache} from '../../engine1/sun.mjs'
import {makeIrradiance} from '../../engine1/irradiance/index.mjs'
import {makeSky} from '../../engine2/core/sky.mjs'
import {makeMist} from '../../engine3/core/mist.mjs'

function make(renderer,old=false){
 const scene=new T.Scene(),stat=new T.Group(),sun=new T.DirectionalLight(0xffffff,3.3)
 const start=new T.Vector3(1,1,0),dir=start.clone().normalize(),span=6,center=[0,0,0]
 const ground=new T.MeshStandardMaterial(),red=new T.MeshLambertMaterial({color:0xff1005})
 const indirect={value:false}
 ground.onBeforeCompile=s=>{
  s.uniforms.indirectOnly=indirect
  s.fragmentShader='uniform bool indirectOnly;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    if(indirectOnly)outgoingLight=reflectedLight.indirectDiffuse;
    #include <opaque_fragment>
  `)
 }
 const floor=new T.Mesh(new T.PlaneGeometry(11,8),ground)
 floor.rotation.x=-Math.PI/2
 const wall=new T.Mesh(new T.BoxGeometry(.3,1.35,1.4),red)
 wall.position.y=.675;wall.castShadow=true
 stat.add(wall,floor)
 const box=new T.Mesh(new T.BoxGeometry(.44,.3,.4),ground)
 box.position.set(0,.85,1.3)
 scene.add(sun,stat,box);sun.position.copy(start)
 const sceneCopy=Object.create(scene);sceneCopy.children=[stat]
 const rig=old?{solar:makeSunCache(sceneCopy,dir,{soft:true,span,center}),gi:makeIrradiance(sceneCopy),
   update(){},dispose(){this.solar.dispose();this.gi.dispose()}}:
  makeLighting({renderer,scene,sceneCopy,dir,sun,span,center,options:{}})
 const {solar,gi}=rig,contact=(old?oldContact:makeContact)(renderer,scene,dir)
 for(const m of [ground,red]){gi.install(m);solar.install(m);contact.install(m)}
 const remove=contact.track(box)
 const camera=new T.OrthographicCamera(-4,4,2.25,-2.25,.03,20)
 camera.position.y=8;camera.up.set(0,0,-1);camera.lookAt(0,0,0)
 function frame(x=1,liveLight=true,only=false){
  sun.position.x=x;indirect.value=only
  rig.update(true,{liveLight,gi:true,sun:true},1/60)
  for(const o of solar.casters)o.castShadow=false
  solar.prepare(renderer,true,true)
  contact.render(true)
  renderer.render(scene,camera)
 }
 function dispose(){remove();contact.dispose();rig.dispose()}
 return {rig,solar,scene,frame,wall,start,dir,sun,dispose}
}

function unit(){
 let target=null,material=null,count=0
 const renderer={
  autoClear:true,shadowMap:{autoUpdate:true,needsUpdate:false},
  getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
  setRenderTarget:x=>{target=x},clear(){},
  render(s,c){count++;material=s.children[0]?.material}
 }
 const {rig,solar,frame,wall,dir,sun,dispose}=make(renderer)
 const sky=makeSky(dir),mist=makeMist(renderer,false,solar,dir,1)
 const m=solar.u.eSunMatrix.value,depth=solar.u.eSunDepth.value
 frame();const a=m.clone()
 assert.equal(rig.stats.solar.renders,1);assert.equal(rig.stats.bounce.injections,1)
 frame();assert.equal(rig.stats.solar.renders,1);assert.equal(rig.stats.bounce.injections,1)
 frame(-1);assert.equal(rig.stats.solar.renders,2);assert(!a.equals(m))
 assert.strictEqual(sky.mesh.material.uniforms.sun.value,dir);assert(dir.x<0)
 mist.render(null,null,new T.PerspectiveCamera(),16,16,true,0,false)
 assert.strictEqual(material.uniforms.sun.value,dir);assert.strictEqual(material.uniforms.eSunMatrix.value,m)
 renderer.setRenderTarget(null)
 frame(1,false);assert.equal(rig.stats.solar.renders,3);assert.equal(rig.stats.bounce.injections,2)
 assert(a.equals(m));assert(!rig.stats.bounce.active);assert(dir.x>0)
 wall.position.x=1.7;rig.invalidate();rig.invalidate();frame()
 assert.equal(rig.stats.terrain,1);assert.equal(rig.stats.solar.renders,4)
 assert.equal(rig.stats.bounce.injections,3)
 console.log('Static voxel refresh (two test meshes), CPU ms',rig.gi.stats.ms.toFixed(1))
 assert.strictEqual(solar.u.eSunDepth.value,depth)
 assert.equal(solar.casters.length,1);assert.strictEqual(solar.casters[0],wall)
 sun.target.position.z=1;frame();assert(dir.z<0);assert.equal(rig.stats.solar.renders,5)
 const t=performance.now()
 for(let i=0;i<600;i++)frame(i%2===0?1:-1)
 const mean=(performance.now()-t)/600
 assert.equal(target,null);assert(renderer.shadowMap.autoUpdate)
 sky.dispose();mist.dispose();dispose();dispose()
 console.log('Light API checks passed. Mock submission CPU ms/update',mean.toFixed(4),'calls',count)
}
async function record(){
 const {gl,save}=(await import('../../lab4/check/qa-log.cjs')).default
 for(const t of ['VertexArray','Program','Texture','Buffer','Framebuffer','Renderbuffer'])gl['delete'+t]=()=>{}
 const canvas={width:1280,height:720,getContext:()=>gl,addEventListener(){},style:{}}
 gl.canvas=canvas
 const renderer=new T.WebGLRenderer({canvas,antialias:true})
 const old=make(renderer,true)
 old.frame(1,false);save(true);old.dispose()
 const {rig,wall,frame,dispose}=make(renderer)
 function draw(...args){frame(...args);save()}
 draw(1,false)          // E3 control
 draw(1)                // shadow left
 draw(1)                // unchanged
 draw(-1)               // shadow right
 draw(-1,true,true)     // only indirect, left wall lit
 draw(1,true,true)      // only indirect, right wall lit
 draw(1,false,true)     // only indirect, no live injection
 draw(1,false)          // back to E3
 wall.position.x=1.6;rig.invalidate()
 draw(1)                // edited terrain, same light
 draw(1,true,true)      // edited indirect only
 wall.position.x=0;rig.invalidate()
 draw(1)                // restore original geometry
 draw(1,false)
 if(process.env.E4_BENCH){
  draw(1)
  for(let i=0;i<12;i++)draw(1)
  for(let i=0;i<12;i++)draw(1+.012*(i+1))
 }
 if(!process.env.COLLECT)console.log('Light replay',JSON.stringify(rig.stats))
 dispose()
}
const replay=String.raw`
import sys,os,json,tempfile,subprocess,statistics,time
from pathlib import Path
if not __debug__: raise SystemExit('Run without -O')
script=Path(sys.argv[2]);work=script.parents[2]
sys.path.insert(0,str(work/'lab4/check'))
import angle
folder=work/'desk-test'/'e4-light'
folder.mkdir(exist_ok=True,parents=True)
with tempfile.TemporaryDirectory(dir=folder) as d:
    os.chdir(d)
    cmd=[sys.argv[1],str(script),'--record']
    Path('gldata.json').write_text(json.dumps([[],angle.defs]))
    Path('shaders.json').write_text('[]')
    env=dict(os.environ)
    env.pop('COLLECT',None)
    if sys.argv[3]=='bench':env['E4_BENCH']='1'
    else:env.pop('E4_BENCH',None)
    subprocess.run(cmd,env=dict(env,COLLECT='1'),check=True)
    angle.compile_programs()
    subprocess.run(cmd,env=env,check=True)
    frames=[];ms=[]
    t=time.monotonic()
    for frame in angle.replay():
        if len(frames)<13:frames.append(frame)
        now=time.monotonic();ms.append(round((now-t)*1000,1));t=now
    assert len(frames)==13
    def pixel(i,x,z=0):
        j=4*((360-round(z*160))*1280+640+round(x*160))
        return tuple(frames[i][j:j+3])
    def colour(i,x):
        samples=[pixel(i,x,z/160) for z in range(-48,49)]
        return round(statistics.mean(r-g for r,g,b in samples),2)
    print('ANGLE elapsed ms (replay + readback)',ms)
    if len(ms)>13:
        assert len(ms)==38
        print('Median cached vs moving sun ms (replay + readback)',statistics.median(ms[14:26]),statistics.median(ms[26:38]))
    for i in [0,1,2,4,5,6,7,9,10]:
        print('frame',i,'wall',pixel(i,-.75),pixel(i,.75),'actor',pixel(i,-.85,1.3),pixel(i,.85,1.3),'red transfer',colour(i,-.55),colour(i,.55),colour(i,2.15))
    for index in [1,8,12]:
        assert frames[0]==frames[index],('E3 control changed',index)
    assert frames[2]==frames[3]==frames[11],'unstable or failed to restore geometry'
    for z in [0,1.3]:
        assert pixel(2,-.85,z)[0]+90<pixel(2,.85,z)[0]
        assert pixel(4,.85,z)[0]+90<pixel(4,-.85,z)[0]
    assert pixel(9,-.85)[0]>pixel(2,-.85)[0]+90
    assert pixel(9,.75)[0]<pixel(2,.75)[0]-90
    assert colour(5,-.55)>colour(5,.55)+10
    assert colour(6,.55)>colour(6,-.55)+10
    assert abs(colour(7,.55))<=1
    assert colour(10,2.15)>colour(6,2.15)+10
    assert max(pixel(2,-.85,1.3))<=2 and max(pixel(6,2.15))<=2,'ground self-bounce'
    print('ANGLE: exact baseline, motion, contact direction, terrain invalidation and indirect-only colour transport passed')
`
if(process.argv.includes('--record'))await record()
else{
 unit()
 const bench=process.argv.includes('--bench')
 if(process.argv.includes('--angle')||bench){
  const r=spawnSync('python3',['-B','-c',replay,process.execPath,fileURLToPath(import.meta.url),bench?'bench':'test'],{stdio:'inherit'})
  if(r.error)throw r.error
  process.exitCode=r.status??1
 }
}
