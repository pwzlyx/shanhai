// This is the scene assembly point. Models, skins and backdrop factories
// run once. Actors only consume sampled state during play.
import {hunter,makeHunter} from './loadout.js'
import {makeBeast} from './beast.js'
import {makeWoods} from './woods.js'
import {makeHorizon} from './horizon.js'
import {makeGround} from './ground.js'

export const valley=Object.freeze({
 actor:hunter,creature:makeBeast,
 landscape:Object.freeze({sky:makeHorizon,forest:makeWoods,terrain:makeGround})
})

export function makeLandscape(scene,parts=valley.landscape){
 const sky=parts.sky(scene), forest=parts.forest(scene), ground=parts.terrain(scene)
 if(typeof sky!=='function'||typeof forest!=='function'||typeof ground?.update!=='function')
  throw new TypeError('Landscapes need per-frame sky, forest and terrain callbacks')
 if(ground.water&&(!ground.field||!ground.water.reflectionGain||!ground.water.mirrorVP||!ground.water.reflector))
  throw new TypeError('Water needs a surface and reflection uniforms')
 // Neither translated object names nor scene order are a public interface.
 return {field:ground.field,water:ground.water,shoreline:ground.shoreline??[],
  update(time,camera,p,b){
   sky(time,camera);forest(time,camera);ground.update(time,camera,p,b)
  }}
}

export function assembleWorld(scene,preset=valley,prepareStatic){
 const landscape=makeLandscape(scene,preset.landscape)
 // Static lighting is built before any pose-dependent objects enter the scene.
 prepareStatic?.(scene,landscape)
 const hero=makeHunter(preset.actor), beast=preset.creature()
 if(!beast?.root?.isObject3D||typeof beast.update!=='function'||typeof beast.reset!=='function')
  throw new TypeError('Creature needs root, update and reset')
 scene.add(hero.root,beast.root)
 return {hero,beast,landscape}
}
