// Only this demo adapter knows existing material names. Map identity survives
// geometry streaming and the host can register additional assets explicitly.
const gate = new Map([
 ['山门 · 湿石',{kind:'rock',tileMeters:1.49,wetness:.68,normalStrength:.86,detail:1.24}],
 ['山门 · 柱梁',{kind:'wood',projection:'uv',tileMeters:1.88,wetness:.16,normalStrength:.64,detail:1.18}],
 ['山门 · 陶瓦',{kind:'rock',tileMeters:.74,wetness:.33,normalStrength:.36,detail:.52}],
 ['山门 · 湿土',{kind:'earth',tileMeters:.97,wetness:.67}],
 ['山门 · 生苔',{kind:'earth',tileMeters:.37,wetness:.19,normalStrength:.38,detail:.5}],
 ['山门 · 旧铁',{kind:'oxide',tileMeters:.36,wetness:.33}],
 ['山门 · 青铜',{kind:'oxide',tileMeters:.51,wetness:.19}]
])
const valley = new Map([
 ['洄水滩',{kind:'earth',projection:'xz',tileMeters:1.17,wetness:.44,normalStrength:.65,protectGloss:true}],
 ['西涧 · 水蚀断岸',{kind:'rock',tileMeters:2.64,wetness:.26,normalStrength:.65}],
 ['碎石与朽木',{kind:'rock',tileMeters:.92,wetness:.28,normalStrength:.47,detail:.74}],
 ['碎岩',{kind:'rock',tileMeters:2.18,wetness:.27,normalStrength:.72}],
 ['老干',{kind:'wood',projection:'uv',tileMeters:1.38,wetness:.16,normalStrength:.62,uvMeters:1,swapUV:true,detail:.67}]
])
export function identify(scene,options={}){
 const surfaces=new Map()
 scene.traverse(node=>{
  if(!node.isMesh)return
  for(const mat of Array.isArray(node.material)?node.material:[node.material]){
   if(!mat?.isMeshStandardMaterial)continue
   const record=mat.userData.shSurface==='rock'
    ? {...(options.sky?gate.get('山门 · 湿石'):valley.get('碎岩')),normalStrength:1.02,detail:1.22}
    : gate.get(mat.name)??valley.get(node.name)
   if(record)surfaces.set(mat,{...record,mapSpace:mat.map?.colorSpace==='srgb'?'srgb':'linear'})
  }
 })
 return surfaces
}
