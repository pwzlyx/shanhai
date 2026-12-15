// Read-only SHA-256 check for the engine comparison. No npm packages needed.
//   node work/engine1/check/assets.mjs
//   node work/engine1/check/assets.mjs --root work/releases/shanhai
// A later study can explicitly save its own snapshot, without changing E1.
//   node work/engine1/check/assets.mjs --snapshot > engine2.json
//   node work/engine1/check/assets.mjs --baseline engine2.json
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'

const E1={
  "outputs/Shanhai-X.html": "862650ee734f8b5e8c1f5ec956b8f619de3c73a5eaff26d16d78d3af0c8db6a0",
  "work/lab5/character/head.mjs": "db12be93e7c655e7dca2fbcc4efd9abc135b40f34f45b2c8f17dfa112f0a775d",
  "work/lab5/character/nap.mjs": "38353e4a5d61256651db6a6247860ea320c5268bba8ad111ec6ea850bcf7fdf8",
  "work/lab5/detail/material.mjs": "13f509f681e71927b7a71277157f6a2fd2ee37e66594189959fcecc1db7d401a",
  "work/lab5/eyes/eye.mjs": "2c797ffca32dc4dca0b55d56ec0944e1fd43a20e29835c8b914c0042ff830833",
  "work/lab5/lens.mjs": "1ae95951fcb8d4df38b465d3968ee24741f60f801ade716704ac12aa74345637",
  "work/lab5/plume.mjs": "661276e643add3943168cb5526679d30dfc0427a2ef04f27f288e66ba9ad746d",
  "work/lab5/stage.mjs": "b3ec9bba5bd0843396169e0b42b934db08336cc3a52b194344cc3c2ae1d893a0",
  "work/lab5/surface/coat.mjs": "b0964f7dada7df801206f0c6d64830bd09dcb8968682acb2837ce67cfd665d7e",
  "work/lab5/torso/body.mjs": "0f88aa3f9378e3ac595a931d291ad34bfafde0f37c51742080f3e824a1a292b3",
  "work/lab5/valley/pack.mjs": "d65b8edc8d5644a4e64f896f6d0fc040d1eb7caed18c52c274ec13a01634824e",
  "work/lab5/valley/shore.mjs": "d6cbf1c2b3b8213fd877232e32b759fe9367945847d4bf781cf83c627868e66f",
  "work/lab5/valley/tile.mjs": "2e1aedb4d2809d56a33b598ed69cfa2d02dbbac3b70fee44df8255ae64479a1d",
  "work/v10/Shanhai-X-src/action-set.js": "c2d472d50eaf2dae7a8d743422e7d9e56a6ee989fc9332b4e145e11350f2f9a5",
  "work/v10/Shanhai-X-src/app.js": "a7c6f9118a4447e7fb411c53de407109ce81107133d2c6cc7905768fb5177aeb",
  "work/v10/Shanhai-X-src/arm-swing.js": "d77820dc51d526c4af9cd6c61d38365e580109c1ad3442cf93f28ca8c2fdcdc2",
  "work/v10/Shanhai-X-src/beast.js": "caf532a38a56cc4d880852c7e210e766edff7a63686f5fe7703bea15143b57c6",
  "work/v10/Shanhai-X-src/biped.js": "02e8d986e6554d477eb067f3bb9c16d9bb5b4baa844b61fc74765124c9038bba",
  "work/v10/Shanhai-X-src/body-actions.js": "67cbcc2cb0274ff750b9b595e9e2429ee475a2951093dc981e17a6aecef6e403",
  "work/v10/Shanhai-X-src/camera.js": "66ce5bb9c61d03dfcd0f60b612946de28860f37f42565089d04e5c710198cbbd",
  "work/v10/Shanhai-X-src/cloth.js": "94ba59b63b1846ad2d1ae2eea07d4cccc05b18a57f7e8e195ee53f02830547bf",
  "work/v10/Shanhai-X-src/daylight.js": "eee1d5b5aee0a5759670d64c4661ad6ba344bdb855fab9f90c58bc4c7a94ddc6",
  "work/v10/Shanhai-X-src/duanyue-model.js": "d8ddd4febf2d2bfdd9374e95474d86f4dda621e6f633beeead17d0d5f106d33f",
  "work/v10/Shanhai-X-src/duel.js": "51cf565167ff832521f75e29564d1986ac13b10d7e206e308a033946c2663383",
  "work/v10/Shanhai-X-src/example-moveset.js": "a9b20a5d5af05a5e7fecfc8261b1cfa663db38dac4d1cbbb3a28003a17a12f1a",
  "work/v10/Shanhai-X-src/finish.js": "266c87c689f5bde624ae274baf146074b014f44a59650b3309410fb9a1faed10",
  "work/v10/Shanhai-X-src/forge.js": "5735c4e62f5681e7554eb9e62f74b264878d989464b39db41c00861edae2a685",
  "work/v10/Shanhai-X-src/frame-meter.js": "c18dfef38860cfec8618d18a913ad20a6da863a6c5b35eec764cba840775e207",
  "work/v10/Shanhai-X-src/fx.js": "b5e0c6ecdeb8ead30574e4f3816f3743ef591bd6deae5459ca4c2d0e1b686619",
  "work/v10/Shanhai-X-src/gait.js": "63531b27cbfecd82c732bb40c5c2f2e5158badcd78a1aa9bdf9090c8a7ec2171",
  "work/v10/Shanhai-X-src/greatsword.js": "72867ceca2c8cd026fd28d71305cd019d6bd5f8c4533ec0078c2f1284c02c1bc",
  "work/v10/Shanhai-X-src/ground.js": "5636d7f91fe56c2bd6e97638bb1d5d15bc271ceac6a59ae6839bbba978788da8",
  "work/v10/Shanhai-X-src/hero.js": "16fbea2396df1dd91991d4ac16774a091b65e61eba56296ad6081b0d5d2eb7fb",
  "work/v10/Shanhai-X-src/horizon.js": "86e767268a0ab9ef0bcd5f111e383253c572f15f2a0ef0679442b4c4c130c2c2",
  "work/v10/Shanhai-X-src/humanoid.js": "862bbbe8174bef5bcad50fc383e514ae7c73d7b9bb0863b39bd27185a12f75d8",
  "work/v10/Shanhai-X-src/loadout.js": "98053be63e1d8c42e30501865d493bca2f5fa974461f4586848f6227fa0f4041",
  "work/v10/Shanhai-X-src/motion-core.js": "c43a200b4a30849da6f3f00265714c1798cb8dbd142c324b27c49c1a7baad4a5",
  "work/v10/Shanhai-X-src/movement.js": "0c41865bda6478e80568cbe0eb159a2784eb47dbbfe904d35456ff651ed5eeba",
  "work/v10/Shanhai-X-src/portrait.js": "b3c86299ebab20014d228fd977e978d7783503640cca9dde61af41e56c8343ba",
  "work/v10/Shanhai-X-src/pose-clock.js": "929afb9fea3a2b0e7aac996ad74a515ac6b3ebd66639373b30ddc504c3457efc",
  "work/v10/Shanhai-X-src/practice.js": "f1aa1821f20c388dc0161f218db39a6267d4dcecbf90d0e3ed4c80a678de4562",
  "work/v10/Shanhai-X-src/quadruped.js": "c714b82a851bfb5bfe0249238c67a52716b6d606831aec8eaa291c4ca5f0f568",
  "work/v10/Shanhai-X-src/sessions.js": "5d8f4e133ffa95d69612fa2c0f0d75f7517b5a0d09822d29ba9b2e915b398dcd",
  "work/v10/Shanhai-X-src/skeleton-view.js": "afb62c40c8e6c461b68f53346331704c470967653788dee8795e6fc3105266db",
  "work/v10/Shanhai-X-src/sound.js": "9171bbb560652fb061c2691fee4d125baf613b05bea58f2d43a1437cd11b8ad4",
  "work/v10/Shanhai-X-src/training-body.js": "ab7abdfcd3e6f7e3e55a902e743758afbdb35cc6cee35c981055ab0a6be96d2f",
  "work/v10/Shanhai-X-src/weapon.js": "61205b6c127ecf250ca3858120dc5abc6f2a022513c1fd41cd21e8b89da6f336",
  "work/v10/Shanhai-X-src/woods.js": "3e1e7e431cc0bc6913dcd85be5d5dc1f3d55358ed323655f41104bece31538e9",
  "work/v10/Shanhai-X-src/zheng-actions.js": "6d09619ec40b8b8d8b7cca06eb3cb4c4588212bb0687f3b4f84dcb3f96aacc12",
  "work/v10/Shanhai-X-src/zheng-surfaces.js": "d3832a3efcc84f22ec39d4fb20f19ece5e0cc19c0e242b0440a305a5e9300b0b"
}
const runtime='work/v10/Shanhai-X-src',art='work/lab5',demo='outputs/Shanhai-X.html'
const exceptions=new Set(['view.js','world.js'])

function snapshot(root){
 const files=[demo]
 for(const name of readdirSync(join(root,runtime))){
  if(name.endsWith('.js')&&!exceptions.has(name))files.push(runtime+'/'+name)
 }
 // Include the stage, lens, texture baker and embedded tile. Skip reference
 // screenshots, verification tools, the gallery UI and its HTML packager.
 function collect(dir){
  for(const e of readdirSync(join(root,dir),{withFileTypes:true})){
   const name=e.name,key=dir+'/'+name
   if(name.startsWith('.')||['frames','check','node_modules','__pycache__'].includes(name))continue
   if(e.isDirectory()){collect(key);continue}
   if(['check.mjs','app.mjs','build.mjs'].includes(name))continue
   if(/\.(?:m?js|glsl|wgsl|glb|gltf|bin|ktx2|hdr|exr|webp|png|jpe?g)$/i.test(name))files.push(key)
  }
 }
 collect(art)
 return Object.fromEntries(files.sort().map(key=>[
  key,createHash('sha256').update(readFileSync(join(root,key))).digest('hex')
 ]))
}

function verify(actual,expected){
 if(!expected?.[demo]||Object.values(expected).some(hash=>!/^[a-f0-9]{64}$/.test(hash))){
  throw Error('基线格式无效，请使用 --snapshot 导出的 JSON')
 }
 const keys=Object.keys(actual),errors=[]
 for(const key of new Set([...Object.keys(expected),...keys])){
  if(!Object.hasOwn(actual,key))errors.push('缺失 '+key)
  else if(!Object.hasOwn(expected,key))errors.push('新增 '+key)
  else if(actual[key]!==expected[key])errors.push('内容变更 '+key+'（'+expected[key].slice(0,12)+' → '+actual[key].slice(0,12)+'）')
 }
 if(errors.length)throw Error('\n'+errors.map(e=>'- '+e).join('\n'))
 const count=dir=>keys.filter(k=>k.startsWith(dir+'/')).length
 const id=createHash('sha256').update(JSON.stringify(actual)).digest('hex')
 console.log(`资产自检通过　V10 运行时 ${count(runtime)} 项，第五轮美术 ${count(art)} 项，稳定试玩页 1 项，共 ${keys.length} 项。`)
 console.log('清单 SHA-256　'+id)
}

try{
 const {values}=parseArgs({options:{root:{type:'string'},snapshot:{type:'boolean'},baseline:{type:'string'}}})
 if(values.snapshot&&values.baseline)throw Error('--snapshot 和 --baseline 需分别使用')
 const actual=snapshot(values.root??fileURLToPath(new URL('../../../',import.meta.url)))
 if(values.snapshot)console.log(JSON.stringify(actual,null,2))
 else verify(actual,values.baseline?JSON.parse(readFileSync(values.baseline,'utf8')):E1)
}catch(error){
 console.error('资产自检失败　'+error.message)
 process.exitCode=1
}
