// River understory. Beds are in world coordinates so the wind field, static
// shade, reflection and CPU culling agree on the same surface.
import * as T from 'three'
import {allocate} from '../../engine4/geometry/resources.mjs'
import {nursery} from './garden.mjs'

// Group by connected bank rather than species. Each bed is one opaque draw.
// x/y/z, length (metres), phase (radians). Patch uses x/z on the floodplain.
const beds=[
 ['回湾浅滩',({fern,patch,dock,sedge})=>{
  patch(-8.24,-13.64,.52,.68,11)
  sedge(-8.81,0,-13.95,.61,.8)
  patch(-9.62,-14.01,.31,-.37,8)
  dock(-8.07,0,-13.84,.44,.1)
  fern(-10.78,0,-14.23,.89,.2)
  fern(-11.45,0,-14.53,.63,2.3)
  patch(-11.28,-14.85,.47,-.36,7)
  patch(-6.44,-16.47,.53,-.93,13)
  sedge(-5.84,0,-16.77,.55,2.21)
  patch(-5.58,-17.01,.31,.63,4)
  dock(-7.19,0,-16.29,.43,.12)
  fern(-8.13,0,-16.96,.71,2)
  patch(-8.07,-16.61,.38,.58,7)
  patch(-7.52,-17.66,.47,.92,9)
 }],
 ['断岸石隙',({fern,root,dock,sedge})=>{
  // Connected ledges of the existing eroded bank, sampled at the exposed face.
  fern(-15.412,1.154,-14.898,1.13,.43)
  dock(-15.412,1.154,-14.898,.50,2.89)
  fern(-15.617,1.743,-15.918,.82,3)
  fern(-12.634,.363,-16.116,.81,1.4)
  sedge(-12.634,.363,-16.116,.48,.92)
  fern(-12.156,2.231,-18.17,1.13,.11)
  fern(-10.488,1.422,-17.312,.89,1.7)
  dock(-10.488,1.422,-17.312,.56,2.57)
  fern(-9.635,.739,-18.178,.66,2.13)
  dock(-8.81,.615,-18.689,.58,.87)
  fern(-8.39,1.099,-20.281,1.21,2.8)
  sedge(-7.338,.628,-18.876,.61,.21)
  // Adventitious roots fork along the crack and re-enter the stone.
  root([[-10.49,1.47,-17.46],[-10.46,1.4,-17.23],[-10.42,1.34,-17.12],[-10.34,1.26,-17.057],[-10.3,1.21,-17.03],[-10.27,1.11,-17.037],[-10.21,1.02,-17.065],[-10.18,.93,-17.063],[-10.21,.86,-17.04],[-10.2,.78,-17.017],[-10.13,.69,-17.07],[-10.11,.56,-17.05],[-10.18,.45,-17.18]],.032)
  root([[-10.33,1.26,-17.07],[-10.37,1.19,-16.99],[-10.39,1.09,-16.98],[-10.44,1.01,-16.92],[-10.41,.87,-16.87]],.017)
  root([[-10.29,1.16,-17.047],[-10.17,1.08,-17.12],[-10.09,1.07,-17.17],[-9.95,1.04,-17.29],[-9.91,.97,-17.46]],.013)
  root([[-10.20,.88,-17.06],[-10.26,.8,-16.98],[-10.29,.76,-16.97],[-10.35,.69,-16.94]],.012)
  root([[-12.98,.54,-16.45],[-12.73,.48,-16.14],[-12.58,.33,-16.04],[-12.14,.17,-15.98],[-12.01,-.08,-15.78]],.053)
 }],
 ['林径两岸',({fern,patch,dock,root})=>{
  fern(-8.25,0,-8.81,.94,2.3)
  fern(-7.69,0,-9.21,.65,.31)
  patch(-8.06,-8.73,.33,.35,8)
  dock(-7.64,0,-8.94,.49,3.3)
  fern(-10.25,0,-10.1,.98,2.77)
  patch(-10.53,-10.2,.58,.88,9,true)
  root([[-8.25,-.11,-8.9],[-8.16,.04,-9.14],[-8.05,.05,-9.29],[-7.6,.01,-9.53],[-7.52,.02,-9.64],[-7.27,-.05,-9.74]],.032)
  fern(-3.81,0,-12.28,1.04,1.4)
  fern(-4.33,0,-11.87,.57,2.88)
  patch(-4.01,-12.27,.45,.5,11)
  dock(-4.41,0,-11.97,.47,.1)
  patch(-5.2,-13.58,.55,1.86,8)
 }],
 ['南坡林缘',({fern,dock,patch})=>{
  patch(-8.11,3.7,.57,.24,11)
  fern(-10.97,0,7.21,.76,.91)
  dock(-10.22,0,8.49,.48,2.7)
  patch(-8.77,9.5,.56,-.47,9,true)
  patch(-7.64,8.56,.31,-.42,5,true)
  patch(-5.4,4.43,.43,-.19,9)
  fern(-4.04,0,4.83,.85,.08)
  dock(-3.7,0,4.73,.42,1.55)
  fern(-2.9,0,9.51,.83,2.25)
  patch(-4.45,9.53,.5,-.33,6,true)
  patch(-2.9,9.86,.34,2.33,5,true)
 }],
 ['浅泽草甸',({fern,dock,patch})=>{
  patch(-1.32,5.41,.43,.8,6,true)
  fern(.82,0,10.53,.88,.64)
  patch(1.55,9.95,.55,-.3,9)
  patch(1.04,4.27,.43,.91,7)
  patch(4.98,6.96,.47,.26,7)
  dock(5.65,0,7.54,.49,1.36)
  patch(4.94,3.75,.56,1.66,11)
  patch(5.42,1.87,.34,1.82,4)
  fern(-.83,0,2.05,.76,1.03)
  patch(.03,.45,.41,-1.34,7)
  patch(3.49,-.28,.31,-1.2,4)
  fern(4.3,0,-1.46,.86,4.5)
 }],
 ['北滩草甸',({fern,dock,patch})=>{
  patch(-1.68,-3.46,.46,.69,7)
  fern(-2.94,0,-4.26,.83,3.33)
  dock(-2.4,0,-4.42,.51,.8)
  patch(2.3,-4.43,.41,-1.35,9,true)
  patch(3.36,-5.63,.33,-.98,4,true)
  fern(-2.53,0,-7.45,.83,1.33)
  patch(-3.04,-8.97,.44,.95,8)
  dock(-2.54,0,-8.49,.36,.78)
  patch(1.47,-8.13,.48,-.78,9)
  patch(2.54,-9.17,.29,-1.09,4)
  patch(1.49,-10.64,.53,.81,10)
  dock(1.99,0,-11.3,.47,1.56)
 }]
]

export function makeBotany(scene,options={}){
 const stats={enabled:false,ferns:0,sedges:0,docks:0,roots:0,pinnae:0,florets:0,
  beds:beds.length,vertices:0,triangles:0,selectedTriangles:0}
 const footprints=[]
 const water=(options.staticRoots??scene.children).find(o=>o.userData.water)?.userData.water
 const clock=water?.passTime??{value:0}
 const mat=allocate(T.MeshLambertMaterial,{side:T.DoubleSide,vertexColors:true,name:'洄水滩 · 林下草木'})
 mat.userData.thinLeaf=true
 mat.customProgramCacheKey=()=> 'e5-botany-v1'
 mat.onBeforeCompile=s=>{
  s.uniforms.e5WindClock=clock
  s.vertexShader='uniform float e5WindClock; attribute float e5Flex; attribute vec2 e5Veins; varying vec2 e5Blade;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    e5Blade=e5Veins;
    float gust = .033*sin(position.x*1.7+position.z*1.2-e5WindClock*2.6)
               + .071*sin(position.z*.42+position.x*.64-e5WindClock*1.38);
    transformed.xz += vec2(1.,.17)*gust*e5Flex;
  `)
  // Width-aware fading prevents small distant veins turning into noise.
  s.fragmentShader='varying vec2 e5Blade;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    if(e5Blade.y>=0.){
      float u=abs(e5Blade.x), v=e5Blade.y;
      float rib=1.-smoothstep(.011,.049,u);
      float side=fract((v-u*.098-u*u*.037)*10.+.5);
      float vein=1.-smoothstep(.017,.086,abs(side-.5));
      float freckle=sin(43.*v+2.*u)*sin(27.*u+9.*v);
      float fade=1.-smoothstep(.013,.061,fwidth(v));
      diffuseColor.rgb*=1.+fade*(rib*.35+vein*.18+freckle*.095);
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.28,.87,.68),smoothstep(.8,1.,u+v*.11));
    }
  `)
 }
 const units=beds.map(([name,sow],i)=>{
  const bed=nursery(i*977,stats,footprints)
  sow(bed)
  const {g,cuts}=bed.bake()
  stats.vertices+=g.attributes.position.count
  stats.triangles+=cuts[0]/3
  const mesh=allocate(T.Mesh,g,mat)
  mesh.name='洄水滩 · '+name
  mesh.visible=false;mesh.receiveShadow=true
  scene.add(mesh)
  return {mesh,g,cuts,tier:-1}
 })
 let disposed=false
 function update(on,camera,dt){
  if(disposed)return
  stats.enabled=!!on
  stats.selectedTriangles=0
  if(!water?.passTime)clock.value+=dt??0
  for(const u of units){
   u.mesh.visible=!!on
   if(!on){u.tier=-1;continue}
   // Select once on the main eye. The reflected view uses this same cut.
   const d=camera.position.distanceTo(u.g.boundingSphere.center)
   const tier=d>(u.tier===2?16:18)?2:d>(u.tier>=1?10:12)?1:0
   if(u.tier!==tier){u.g.setDrawRange(0,u.cuts[tier]);u.tier=tier}
   stats.selectedTriangles+=u.cuts[tier]/3
  }
 }
 function dispose(){
  if(disposed)return
  disposed=true;stats.enabled=false;stats.selectedTriangles=0
  for(const {mesh,g} of units){scene.remove(mesh);g.dispose()}
  mat.dispose()
 }
 function resetLOD(){for(const unit of units)unit.tier=-1}
 return {update,dispose,stats,footprints,resetLOD}
}
