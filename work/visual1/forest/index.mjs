// Forest at the headwaters. Local coordinates are metres, +Y is up.
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rushes} from './rushes.mjs'
import {trees} from './trees.mjs'

const {PI,sin,cos,min}=Math
const TAU=2*PI

// Reuse the shadowed directional irradiance of StandardMaterial. The back of
// a thin leaf receives some transmitted light, but a deep shadow stays dark.
function thinLeaf(s){
 const chunk=THREE.ShaderChunk.lights_fragment_begin
 const dir=chunk.indexOf('getDirectionalLightInfo( directionalLight, directLight )')
 const i=chunk.indexOf('RE_Direct( directLight,',dir)
 if(dir<0||i<0)return
 s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_begin>',chunk.slice(0,i)+`
  {
    float backlit=max(0.,-dot(geometryNormal,directLight.direction));
    float forward=pow(max(0.,dot(geometryViewDir,-directLight.direction)),4.);
    vec3 through=sqrt(max(vec3(0.),material.diffuseColor))*vec3(.79,.94,.41);
    reflectedLight.directDiffuse+=directLight.color*through*(.054+.12*forward)*(.12+.88*backlit);
  }
 `+chunk.slice(i))
}
async function material(io,id,foliage){
 const read=k=>io.texture('forest/'+id+'-'+k+'.jpg',k==='d')
 const [map,normalMap,alphaMap]=await Promise.all([read('d'),read('n'),foliage?read('a'):null])
 for(const t of [map,normalMap,alphaMap]){
  if(!t)continue
  t.flipY=!foliage
  if(!foliage)t.wrapS=t.wrapT=THREE.RepeatWrapping
  t.anisotropy=4;t.needsUpdate=true
 }
 const m=new THREE.MeshStandardMaterial({name:id,map,normalMap,alphaMap,roughness:foliage?.79:.96,
  vertexColors:!foliage||id==='leaf',alphaTest:id==='sedge'?.21:foliage?.38:0,side:foliage?THREE.DoubleSide:THREE.FrontSide})
 m.normalScale.setScalar(foliage?.52:1.2)
 if(foliage)m.onBeforeCompile=thinLeaf
 return m
}

async function growth(io,id){
 const [asset,m]=await Promise.all([
  io.bytes('forest/'+id+'.glb').then(bytes=>new GLTFLoader().parseAsync(bytes,'')),material(io,id,true)])
 return asset.scene.children.map(o=>({g:o.geometry,m,plants:[]}))
}
function understory({height,bank,r,group},[fern,moss,sorrel,sedge,nettle]){
 const up=new THREE.Vector3(0,1,0),M=new THREE.Object3D()
 function plant(list,x,z,s,variant=-1){
  const fringe=list===sedge&&z>=-4&&x<2.81&&x>0
  if(fringe&&Math.hypot(x,z)<1.18)return
  if(bank(x,z)<(list===sedge?-.06:.05)||height(x,z)<(list===sedge?-.19:-.16)||z>=-4&&x>-1.64&&x<2.81&&!fringe)return
  if(fringe){s=min(s,.82);variant=0}
  const dy=.07
  const n=new THREE.Vector3(height(x-dy,z)-height(x+dy,z),2*dy,height(x,z-dy)-height(x,z+dy)).normalize()
  n.lerp(up,list===fern?.56:.17).normalize()
  M.position.set(x,height(x,z)-(list===fern?.015:.011),z)
  M.quaternion.setFromUnitVectors(up,n);M.rotateY(r(0,TAU))
  M.scale.set(s*r(.84,1.18),s*r(.88,1.31),s*r(.86,1.18))
  M.updateMatrix()
  const tint=new THREE.Color().setRGB(r(.69,1.12),r(.69,1.13),r(.60,1.05)).multiplyScalar(r(.74,1.26))
  if(list===fern)tint.multiply(new THREE.Color(1.79,1.97,1.38))
  if(list===nettle)tint.multiply(new THREE.Color(1.44,1.59,1.09))
  const item=list[variant<0?Math.floor(r(0,list.length)):variant]
  item.plants.push([M.matrix.clone(),tint])
 }
 // Overlapping colonies at the toe of the forest, with small deciduous
 // plants spilling away from the denser moss. Leave open runs of exposed rock.
 function bed(x,z,size,count,az){
  const dx=cos(az),dz=sin(az)
  for(let i=0;i<count;i++){
   const a=i===0?0:r(-1.62,1.62)*size,b=i===0?0:r(-.69,.69)*size
   const X=x+a*dx-b*dz,Z=z+a*dz+b*dx
   plant(fern,X,Z,size*r(.72,1.43)*(1-.25*Math.abs(a/size)),i?-1:Math.floor(r(0,2)))
   if(Z<-11)continue
   for(let j=0;j<r(2,5);j++)plant(sorrel,X+r(-.52,.52),Z+r(-.38,.4),r(1.5,3.85))
   for(let j=0;j<19;j++)plant(moss,X+r(-.31,.32),Z+r(-.35,.34),r(1.35,3.48))
  }
 }
 for(const row of [
  [-1.95,1.43,1.06,4,.72],[-2.2,.15,.82,5,-.45],[-2.57,-1.23,1.26,7,1.18],
  [-2.12,-2.33,.78,4,-.08],[-3.67,-3.5,1.16,6,.34],[-1.84,-4.79,1.07,6,-.56],
  [-.59,-6.47,.75,4,1.37],[-3.85,-7.15,1.33,7,-.32],[-5.98,-6.8,1.15,5,1.45],
  [5.87,-.16,1.27,5,-1.14],[5.56,-2.17,1.15,9,1.23],[4.76,-3.62,.85,5,-.85],
  [7.07,-4.46,1.23,5,-.01],[5.12,-6.51,1.29,9,1.02],[7.34,-7.91,.85,7,.27],
  [4.91,-9.08,.97,6,1.03],[-.93,-9.57,1.16,7,-1.29],[-6.47,-10.95,1.19,7,.56]
 ])bed(...row)
 for(let i=0;i<26;i++){
  const z=r(-25,-9),x=r()<.48?r(-12,-.8):r(4.6,13)
  bed(x,z,r(.86,1.72),Math.floor(r(3,7)),r(-PI,PI))
 }
 // Keep the second pass independent of the canopy seed. Larger fern
 // crowns overhang the exposed roots, with lower nettles at their feet.
 let seed=0x5a70d19
 r=(a=0,b=1)=>a+((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*(b-a)
 for(const [x,z,s] of [
  [-2.16,.74,1.41],[-2.56,-.57,1.5],[-2.68,-2.13,1.83],[-1.91,-2.69,.93],
  [-2.97,-3.66,1.62],[-1.19,-4.47,1.3],[-.71,-5.38,.89],
  [6.22,-.81,1.81],[5.16,-2.09,1.37],[4.97,-4.26,1.68],
  [4.31,-5.03,1.21],[6.73,-7.3,1.68],[4.71,-8.89,1.29]
 ]){
  plant(fern,x,z,s,1)
  for(let i=0;i<3;i++)plant(fern,x+r(-.58,.58),z+r(-.51,.51),s*r(.47,.79))
  for(let i=0;i<3;i++)plant(nettle,x+r(-.58,.58),z+r(-.59,.64),s*r(1.04,1.84))
 }
 for(const [x,z,s] of [
  [-1.73,-.33,.87],[-1.97,-.42,1.32],[-1.75,-1.24,.94],[-2.86,-1.94,1.46],
  [-2.17,-2.12,1.18],[-1.88,-3.65,.84],[-.94,-4.69,.91],[5.27,-2.23,1.46]
 ])plant(fern,x,z,s,0)
 const tuft=(x,z,size,n,lean,wide)=>{
  for(let j=0;j<n;j++){
   const u=j?r(-1,1):0,v=r(-.18,.18)
   const dx=(cos(lean)*u*wide-sin(lean)*v),dz=(sin(lean)*u*wide+cos(lean)*v)
   plant(sedge,x+dx,z+dz,size*r(.69,1.16)*(1-.26*Math.abs(u)))
  }
 }
 for(const row of [
  [-1.78,1.13,1.52,9,.64,.6],[-1.79,.36,.86,7,1.42,.51],[-2.32,-.61,1.11,6,-.54,.47],
  [-1.79,-1.82,1.01,9,.61,.65],[-3.21,-3.46,1.42,11,.68,.94],[-1.94,-4.37,1.05,7,-.24,.58],
  [-.14,-4.48,1.03,10,1.27,.58],[.12,-6.31,.92,9,1.92,.71],[-.31,-8.61,1.51,14,1.47,1.1],
  [5.8,-.84,1.8,13,.67,.89],[5.07,-2.71,.92,7,1.26,.53],[4.55,-4.43,1.21,11,.48,.8],
  [4.12,-6.16,1.39,11,-.61,.98],[4.05,-9.36,1.43,8,1.67,.63]
 ])tuft(...row)
 // Low growth at the waterline, kept away from the standing figure.
 for(const z of [2.24,1.87,.86,-1.44,-2.98,-3.58]){
  let x=-.1
  while(x<3&&bank(x,z)>.18)x+=.03
  tuft(x,z,.89,9,1.62,.39)
 }
 for(const {g,m,plants} of [...fern,...moss,...sorrel,...sedge,...nettle]){
  if(!plants.length)continue
  const mesh=new THREE.InstancedMesh(g,m,plants.length)
  mesh.name='山涧 · '+m.name
  plants.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)})
  mesh.receiveShadow=mesh.castShadow=true
  group.add(mesh)
 }
}
export async function forest(io,{height,bank}){
 let state=0xd311ac
 const r=(a=0,b=1)=>a+((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)*(b-a)
 const group=new THREE.Group()
 group.name='湘西 · 水边林'
 const [mature,cedar,leaf,...herbs]=await Promise.all([
  material(io,'mature',false),material(io,'cedar',false),material(io,'leaf',true),
  ...['fern','moss','sorrel','sedge','nettle'].map(n=>growth(io,n))
 ])
 const env={height,bank,r,group}
 understory(env,herbs)
 trees(env,{mature,cedar,leaf})
 rushes(env,leaf)
 return group
}
