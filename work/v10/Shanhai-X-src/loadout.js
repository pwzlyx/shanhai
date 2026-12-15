// Composition happens once per actor. Appearance and motion share a mount,
// never a mutable table of bones, curves or material instances.
import {makeHero} from './hero.js'
import {buildDuanyue} from './duanyue-model.js'
import {greatsword} from './greatsword.js'
import {dressMetal} from './forge.js'

export const hunter=Object.freeze({
 character:makeHero,profile:Object.freeze({scale:1}),
 weapon:greatsword,buildWeapon:buildDuanyue,decorate:dressMetal
})

export function composeSurfaces(...passes){
 if(!passes.every(pass=>typeof pass==='function'))throw new TypeError('Invalid surface pass')
 return (actor,item)=>{for(const pass of passes)pass(actor,item)}
}

export function deriveLoadout(parent,changes){
 const next={...parent,...changes}
 next.profile=Object.freeze({...parent.profile,...changes.profile})
 // The original finish expects Duanyue's four authored material regions.
 // A different mesh starts with its own materials unless explicitly dressed.
 if(next.buildWeapon!==parent.buildWeapon&&!('decorate' in changes))next.decorate=null
 if(typeof next.character!=='function'||typeof next.buildWeapon!=='function'||
    typeof next.weapon?.sample!=='function'||!next.weapon.rules||
    (next.decorate!=null&&typeof next.decorate!=='function'))throw new TypeError('Invalid hunter loadout')
 return Object.freeze(next)
}

export function makeHunter(spec=hunter){
 const hero=spec.character(spec)
 if(spec.decorate){
  const mount=hero.rig.sockets.weapon,meshes=[]
  mount.traverse(node=>{if(node.isMesh)meshes.push(node)})
  spec.decorate(hero,{mount,meshes:Object.freeze(meshes)})
 }
 return hero
}
