import {makeBeast} from '../../v10/Shanhai-X-src/beast.js'
import {sculptZheng} from '../../lab4/character/sculpt.mjs'
import {refineFur} from '../../lab4/surface/fur.mjs'
import {refineHead} from '../../lab5/character/head.mjs'
import {refineTorso} from '../../lab5/torso/body.mjs'
import {refineCoat} from '../../lab5/surface/coat.mjs'
import {refineEyes} from '../../lab5/eyes/eye.mjs'
import {refineDetail} from '../../lab5/detail/material.mjs'
import {tails} from '../../visual1/zheng/tails.mjs'

import {zhengProfile} from './zheng.mjs'

export function restModel(){
 const model=sculptZheng(makeBeast())
 refineHead(model)
 refineTorso(model)
 refineFur(model)
 refineCoat(model)
 refineEyes(model)
 refineDetail(model)
 model.reset()
 model.update({x:0,z:0,a:0,time:1.3,dt:0,state:'idle',speed:0})
 tails(model.root)
 model.root.updateMatrixWorld(true)
 return model
}
export function beastProfile(){return zhengProfile(restModel().root)}
