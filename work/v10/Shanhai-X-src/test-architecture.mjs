import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Group, Scene} from 'three'
import {assembleWorld,makeLandscape,valley} from './world.js'
import {SoloPractice,posture} from './sessions.js'
import {Duel} from './duel.js'
import {Presentation} from './pose-clock.js'

const modules=JSON.parse(readFileSync(new URL('./quality/modules.json',import.meta.url)))
const own=new Map(),graph=new Map()
for(const [id,part] of Object.entries(modules)){
 for(const dep of part.uses)assert(modules[dep]&&dep!==id,'Unknown module '+dep)
 for(const stem of part.files){
  const file=stem+'.js'
  assert(!own.has(file),'Two owners for '+file)
  own.set(file,id)
 }
}
const js=readdirSync(new URL('.',import.meta.url)).filter(f=>f.endsWith('.js'))
assert.deepEqual(js.sort(),[...own.keys()].sort(),'Runtime modules must have exactly one owner')
const accepts=(file,other)=>own.get(file)===own.get(other)||modules[own.get(file)].uses.includes(own.get(other))
assert(!accepts('gait.js','greatsword.js')&&!accepts('duel.js','view.js'))
// Enforce the project's static ES-module format. The runtime is a single offline bundle.
for(const [file,id] of own){
 const text=readFileSync(new URL(file,import.meta.url),'utf8')
 assert(!/\b(?:import|require)\s*\(/.test(text),'Dynamic module not declared in '+file)
 const imports=[...text.matchAll(/^\s*(?:import\s*(?:[^'";]*?\sfrom\s*)?|export\s*(?:\*|\{[^}]*\})\s*from\s*)['"]([^'"]+)['"]/gm)]
 const deps=[]
 for(const [,specifier] of imports){
  if(specifier==='three'){
   assert(!['M0','M1','A0','A1','Q1','G1','G2'].includes(id),'Simulation must remain independently loadable')
   continue
  }
  const f=specifier.slice(2)
  assert(specifier.startsWith('./')&&own.has(f)&&accepts(file,f),file+' cannot depend on '+specifier)
  deps.push(f)
 }
 graph.set(file,deps)
}
function acyclic(g){
 const done=new Set(),stack=new Set()
 function visit(node){
  if(done.has(node))return
  assert(!stack.has(node),'Dependency cycle '+[...stack,node].join(' -> '))
  stack.add(node);g.get(node).forEach(visit);stack.delete(node);done.add(node)
 }
 g.forEach((_,k)=>visit(k))
}
acyclic(graph)
acyclic(new Map(Object.entries(modules).map(([k,v])=>[k,v.uses])))

const called=[],scene=new Scene()
const parts={sky:()=>()=>called.push('sky'),forest:()=>()=>called.push('forest'),
 terrain:()=>({update:(t,c,p,b)=>called.push([t,c,p,b])})}
const dummyCreature=()=>({root:new Group(),update(){},reset(){}})
const empty=assembleWorld(scene,{...valley,creature:dummyCreature,landscape:parts})
assert(scene.children.includes(empty.hero.root)&&scene.children.includes(empty.beast.root))
assert.equal(empty.landscape.water,undefined)
empty.landscape.update(3,4,5,6)
assert.deepEqual(called,['sky','forest',[3,4,5,6]])
assert.throws(()=>makeLandscape(scene,{...parts,terrain:()=>({update(){},water:{}})}))
assert.throws(()=>assembleWorld(scene,{...valley,creature:()=>({}),landscape:parts}))

// User-controlled training must not be a canned replay. Compare against an
// isolated standard duel with identical inputs and clock, including a miss.
const log=[],d=new SoloPractice(name=>log.push(name)),v=new Duel(),clock=new Presentation()
v.ai=()=>{}
Object.assign(v.b,{x:d.b.x,z:d.b.z})
const states=new Set()
for(let i=0;i<600;i++){
 for(const g of [d,v]){
  g.keys.y=i<180?1:0;g.keys.walk=i<65;g.keys.sprint=i>=105&&i<125
  if(i===125)g.press('jump')
  if(i===246){g.press('attack');g.release()}
  if(i===420)g.press('roll')
  if(g===d)clock.beforeStep(d)
  g.tick(1/120)
 }
 assert.deepEqual(d.p,v.p)
 states.add(posture(clock.read(d,.55).p))
}
for(const s of ['步行','跑动','疾跑','起跳','腾空','落地','起势','翻滚'])assert(states.has(s),s)
assert.deepEqual(log.filter(n=>['jump','land','swing','miss','roll'].includes(n)),['jump','land','swing','miss','roll'])
assert.equal(d.stats.hits,0)
assert(!d.result&&d.p.hp===100)
console.log(own.size+' files, '+Object.keys(modules).length+' modules. Ownership, import boundaries, scene substitution and 600 input replay ticks passed.')
