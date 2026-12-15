// node work/engine3/check/contact.mjs [--angle]
// The ANGLE option replays actual r180 draws in the existing offline harness.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import * as T from 'three'
import {makeSunCache} from '../../engine1/sun.mjs'
import {makeContact} from '../core/contact.mjs'

const dir=new T.Vector3(1,1,0).normalize()
function units(){
 const scene=new T.Scene(),group=new T.Group(),m=new T.MeshStandardMaterial(),g=new T.BoxGeometry()
 const node=new T.Mesh(g,m),previous=m.onBeforeCompile
 group.add(node);scene.add(group)
 let target='screen',fail=false,view,proxy
 const renderer={
  autoClear:true,shadowMap:{autoUpdate:true,needsUpdate:true},
  getRenderTarget:()=>target,getActiveCubeFace:()=>2,getActiveMipmapLevel:()=>1,
  setRenderTarget(x,face,level){
   target=x
   if(x==='screen'){assert.equal(face,2);assert.equal(level,1)}
  },
  clear(){},
  render(cache,camera){
   assert.notEqual(cache,scene);assert.equal(this.shadowMap.autoUpdate,false)
   assert(target.depthTexture.isDepthTexture)
   if(fail)throw Error('injected failure')
   view=camera.matrixWorld.clone();proxy=cache.children[0]
  }
 }
 const c=makeContact(renderer,scene,dir)
 c.install([m,m])
 const s={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader}
 m.onBeforeCompile(s,renderer)
 assert.equal(s.fragmentShader.match(/float shContactVisibility/g).length,1)
 const a=c.track(group),b=c.track(node)
 assert(c.render());assert.equal(c.stats.casters,1);assert.equal(c.stats.tracked,2)
 assert.equal(proxy.geometry,g);assert.notEqual(proxy,node);assert(proxy.material.isMeshDepthMaterial)
 assert.equal(node.material,m);assert.equal(node.parent,group);assert.equal(node.castShadow,false)
 assert.equal(s.uniforms.shContactOn.value,true)
 const first=view
 group.position.z=c.stats.texel*.24;c.render()
 assert(view.equals(first),'sub-texel drift')
 group.position.z=c.stats.texel*.79;c.render()
 assert(Math.abs(view.elements[14]-first.elements[14]-c.stats.texel)<1e-6)
 fail=true
 assert.throws(()=>c.render(),/injected/)
 assert.equal(target,'screen');assert(renderer.autoClear&&renderer.shadowMap.needsUpdate&&renderer.shadowMap.autoUpdate)
 assert.equal(s.uniforms.shContactOn.value,false);fail=false
 a();a();assert.equal(c.stats.tracked,1);assert(c.render())
 group.visible=false;assert(!c.render())
 group.visible=true;scene.remove(group);assert(!c.render())
 scene.add(group);m.transparent=true;assert(!c.render())
 m.transparent=false;assert(c.render());assert(!c.render(false))
 b();assert(!c.render())
 const onDispose=()=>assert.fail('borrowed resource disposed')
 g.addEventListener('dispose',onDispose);m.addEventListener('dispose',onDispose)
 c.dispose();c.dispose();assert.equal(m.onBeforeCompile,previous)
 console.log('Contact units passed: projected texel snapping, overlap, visibility, restoration, disposal')
}

async function record(){
 const {gl,save}=(await import('../../lab4/check/qa-log.cjs')).default
 for(const t of ['VertexArray','Program','Texture','Buffer','Framebuffer','Renderbuffer'])gl['delete'+t]=()=>{}
 const canvas={width:1280,height:720,getContext:()=>gl,addEventListener(){},style:{}}
 gl.canvas=canvas
 const renderer=new T.WebGLRenderer({canvas,antialias:true})
 const scene=new T.Scene(),sun=new T.DirectionalLight(0xffffff,3),fill=new T.DirectionalLight(0xffffff,.25)
 sun.position.copy(dir).multiplyScalar(7);sun.castShadow=true
 sun.shadow.mapSize.set(64,64);Object.assign(sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3})
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.intensity=.55
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 const floor=new T.Mesh(new T.PlaneGeometry(10,10),new T.MeshStandardMaterial())
 floor.rotation.x=-Math.PI/2;floor.receiveShadow=true
 scene.add(sun,fill,new T.AmbientLight(0xffffff,.24),floor)
 const camera=new T.OrthographicCamera(-2,2,1.125,-1.125,.05,20)
 camera.position.y=6;camera.up.set(0,0,-1);camera.lookAt(0,0,0)
 const staticScene=new T.Scene(),solid=new T.MeshLambertMaterial()
 const block=new T.Mesh(new T.BoxGeometry(.52,.24,.48),solid)
 block.position.set(-.75,.75,.65);staticScene.add(block)
 const cache=makeSunCache(staticScene,dir,{soft:true,span:3,resolution:512})
 const c=makeContact(renderer,scene,dir)
 for(const m of [solid,floor.material]){cache.install(m);c.install(m)}
 let frame=0
 function sample(active=true,hide=null){
  cache.prepare(renderer,true,false)
  c.render(active)
  if(hide)hide.visible=false
  renderer.render(scene,camera);save(frame++===0)
  if(hide)hide.visible=true
 }
 for(const kind of ['rigid','skin','morph','cloth','combined']){
  const g=block.geometry.clone(),pos=g.attributes.position
  const skin=kind==='skin'||kind==='combined',morph=kind==='morph'||kind==='combined'
  if(skin){
   g.setAttribute('skinIndex',new T.Uint16BufferAttribute(new Uint16Array(4*pos.count),4))
   g.setAttribute('skinWeight',new T.Float32BufferAttribute(Array(pos.count).fill([1,0,0,0]).flat(),4))
  }
  if(morph){
   const a=new T.Float32BufferAttribute(new Float32Array(3*pos.count),3)
   for(let i=0;i<pos.count;i++)a.setX(i,1.5)
   g.morphTargetsRelative=true;g.morphAttributes.position=[a]
  }
  if(kind==='cloth')pos.setUsage(T.DynamicDrawUsage)
  const obj=skin?new T.SkinnedMesh(g,solid):new T.Mesh(g,solid),bone=new T.Bone()
  obj.position.y=.75
  if(skin){obj.add(bone);obj.bind(new T.Skeleton([bone]))}
  scene.add(obj)
  const release=c.track(obj)
  if(kind==='rigid'){
   sample(false);obj.castShadow=true;sample(false);sample();obj.castShadow=false
  }
  sample()
  if(kind==='rigid')obj.position.x=1.5
  if(skin)bone.position.x=kind==='combined'?.75:1.5
  if(morph)obj.morphTargetInfluences[0]=kind==='combined'?.5:1
  if(kind==='cloth'){
   for(let i=0;i<pos.count;i++)pos.setX(i,pos.getX(i)+1.5)
   pos.needsUpdate=true
  }
  sample()
  assert.equal(c.stats.skinned,+skin);assert.equal(c.stats.morph,+morph);assert.equal(c.stats.dynamic,+(kind==='cloth'))
  release();scene.remove(obj)
 }
 sample()
 const {createCanvas}=await import('@napi-rs/canvas')
 globalThis.document={createElement:()=>createCanvas(32,32)}
 globalThis.window={devicePixelRatio:1}
 const {makeHero}=await import('../../v10/Shanhai-X-src/hero.js')
 const {SoloPractice}=await import('../../v10/Shanhai-X-src/sessions.js')
 const h=makeHero(),d=new SoloPractice(()=>{},h.weapon.rules)
 scene.add(h.root);const release=c.track(h.root)
 d.keys.y=1;d.keys.yaw=0
 for(let j=0;j<9;j++){
  for(let i=0;i<4;i++)d.tick(1/120)
  h.update({...d.p,time:j/30,dt:1/30,lookYaw:0})
  if(j===0||j===8){
   sample(true,h.root);assert.equal(c.stats.skinned,1);assert.equal(c.stats.morph,1)
  }
 }
 if(!process.env.COLLECT)console.log('V10 depth',JSON.stringify(c.stats))
 release();scene.remove(h.root)
 // A grazing receiver should not shadow itself. A separate almost touching
 // cutout should still leave its silhouette, including the punched hole.
 const plate=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),solid)
 plate.position.y=.62;plate.rotation.z=.48
 scene.add(plate);const untrack=c.track(plate)
 sample(false);sample()
 const alpha=new T.DataTexture(new Uint8Array([0,0,0,255,255,255,255,255]),2,1)
 alpha.needsUpdate=true
 plate.material=new T.MeshBasicMaterial({alphaMap:alpha,alphaTest:.5})
 plate.rotation.z=0;plate.position.y=.005
 sample(true,plate)
 untrack();c.dispose();cache.dispose()
}

const run=String.raw`
import sys,json,os,tempfile,subprocess
from pathlib import Path
if not __debug__: raise SystemExit('Run without -O')
src=Path(sys.argv[2]);work=src.parents[2]
sys.path.insert(0,str(work/'lab4/check'))
import angle
dest=work/'desk-test'/'e3-contact'
dest.mkdir(exist_ok=True,parents=True)
with tempfile.TemporaryDirectory(dir=dest) as scratch:
    os.chdir(scratch)
    cmd=[sys.argv[1],str(src),'--record']
    Path('gldata.json').write_text(json.dumps([[],angle.defs]))
    Path('shaders.json').write_text('[]')
    env=dict(os.environ)
    env.pop('COLLECT',None)
    subprocess.run(cmd,env=dict(env,COLLECT='1'),check=True)
    angle.compile_programs()
    subprocess.run(cmd,env=env,check=True)
    data=list(angle.replay())
    def val(i,x,y=360):return data[i][(1280*y+x)*4]
    assert len(data)==19
    values=[(val(i,400),val(i,880),val(i,160,152)) for i in range(14)]
    print('GPU samples (left,right,static)',values)
    light=val(0,400)
    for i,(l,r,s) in enumerate(values):
        assert s<light-50 and abs(s-values[0][2])<=2,(i,s)
        if i==0 or i==13: assert abs(l-r)<=2 and abs(l-light)<=2
        elif i>=3:
            shadow,clear=(l,r) if i%2 else (r,l)
            assert abs(shadow-s)<=3 and abs(clear-light)<=2,(i,l,r)
    # Partial native coverage and partial local coverage at the same edge.
    edge=[x for x in range(240,560) if values[3][0]+4<val(3,x)<light-4 and val(1,x)<light-5]
    assert edge,'missing filtered shadow edge'
    error=max(abs(val(2,x)-min(val(1,x),val(3,x))) for x in range(240,560))
    assert error<=2,error
    print('PCF overlap points',len(edge),'maximum error vs min(native,local)',error)
    foot=[sum(a+35<b for a,b in zip(buf[::4],data[13][::4])) for buf in data[14:16]]
    moved=sum(abs(a-b)>35 for a,b in zip(data[14][::4],data[15][::4]))
    print('V10 shadow pixels',foot,'changed',moved)
    assert min(foot)>1000 and moved>500
    acne=max(abs(val(16,x,y)-val(17,x,y)) for y in range(250,470) for x in range(520,760))
    print('Receiver error',acne,'cutout at 5mm',val(18,560),val(18,720))
    assert acne<=2 and abs(val(18,560)-light)<=2 and abs(val(18,720)-values[0][2])<=3
    print('Contact ANGLE depth replay passed')
`
if(process.argv.includes('--record'))await record()
else{
 units()
 if(process.argv.includes('--angle')){
  const p=spawnSync('python3',['-B','-c',run,process.execPath,fileURLToPath(import.meta.url)],{stdio:'inherit'})
  if(p.error)throw p.error
  process.exitCode=p.status??1
 }
}
