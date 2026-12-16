import * as T from './three.module.js'
const status=document.getElementById('s')
async function read(url){
 const res=await fetch(url)
 if(!res.ok)throw Error(url+' '+res.status)
 return res
}
async function capture(){
 const cfg=await (await read('/settings.json')).json()
 const {size,span,cameras,geometries}=cfg
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setSize(size,size)
 renderer.setClearColor(0,0)
 renderer.toneMapping=T.NoToneMapping
 renderer.outputColorSpace=T.SRGBColorSpace
 document.body.append(renderer.domElement)
 const gl=renderer.getContext(),samples=gl.getParameter(gl.SAMPLES)
 const scene=new T.Scene()
 const white=new T.DataTexture(new Uint8Array(256*128*4).fill(255),256,128,T.RGBAFormat)
 white.mapping=T.EquirectangularReflectionMapping
 white.needsUpdate=true
 scene.environment=white
 scene.environmentIntensity=cfg.sky
 const lights=cfg.lights.map(l=>{
  const sun=new T.DirectionalLight(l.color,l.power)
  sun.position.fromArray(l.direction)
  Object.assign(sun.shadow.camera,{left:-.30,right:.30,top:.30,bottom:-.30,near:.01,far:12})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.00024
  sun.shadow.bias=-.000002
  scene.add(sun,sun.target)
  return sun
 })
 const material=new T.MeshStandardMaterial({color:cfg.base,roughness:cfg.roughness,metalness:0,side:T.DoubleSide})
 // Closed calibration meshes. Use the exiting surface for shadow depths.
 material.shadowSide=T.BackSide
 const camera=new T.OrthographicCamera(-span/2,span/2,span/2,-span/2,.01,5)
 const models=[]
 for(const [name,g] of Object.entries(geometries)){
  const b=await (await read('/'+name+'.bin')).arrayBuffer()
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')
  if(sha!==g.hash)throw Error(name+' mesh hash')
  const geom=new T.BufferGeometry(),n=g.vertices
  geom.setAttribute('position',new T.BufferAttribute(new Float32Array(b,0,n*3),3))
  geom.setAttribute('normal',new T.BufferAttribute(new Float32Array(b,n*12,n*3),3))
  geom.setIndex(new T.BufferAttribute(new Uint32Array(b,n*24,g.triangles*3),1))
  const mesh=new T.Mesh(geom,material)
  mesh.castShadow=mesh.receiveShadow=true
  models.push({name,mesh})
 }
 const raw=new Uint8Array(size*size*4),pixels=raw.slice()
 let count=0
 for(const mode of ['real','vis']){
  renderer.shadowMap.enabled=mode==='vis'
  renderer.shadowMap.type=T.PCFShadowMap
  for(const l of lights)l.castShadow=mode==='vis'
  material.needsUpdate=true
  for(const {name,mesh} of models){
   scene.add(mesh)
   for(const c of cameras){
    if(name==='sphere'&&c!==cameras[0])continue
    const key=name+'-'+c.id+'-'+mode
    status.textContent='正在采集 '+key
    camera.position.fromArray(c.eye).multiplyScalar(cfg.distance)
    camera.up.fromArray(c.up)
    camera.lookAt(0,0,0)
    renderer.render(scene,camera)
    gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,raw)
    if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error(key+' WebGL')
    // WebGL readback is bottom-up. Resolve partial coverage to straight RGBA.
    for(let i=0;i<size*size;i++){
     const j=i*4,k=4*((size-1-Math.floor(i/size))*size+i%size),a=raw[j+3]
     for(let l=0;l<3;l++)pixels[k+l]=a?Math.min(255,Math.round(raw[j+l]*255/a)):0
     pixels[k+3]=a
    }
    const result=await fetch('/save/'+key,{method:'POST',body:pixels,headers:{'X-Capture':T.REVISION+'-'+samples}})
    if(!result.ok)throw Error(key+' save failed')
    count++
   }
   scene.remove(mesh)
  }
 }
 status.textContent='采集完成 · '+count+' 帧 · Three r'+T.REVISION+' · MSAA '+samples+' · '+size+' × '+size
 for(const {mesh} of models)mesh.geometry.dispose()
 material.dispose();white.dispose();renderer.dispose()
}
capture().catch(e=>{status.textContent='采集失败 '+e.message;console.error(e)})
