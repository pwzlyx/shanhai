import {musculature} from './anatomy.mjs'
import {coat} from './coat.mjs'
import {optics,sculpt} from '../../form1/zheng/face.mjs'
import * as THREE from 'three'
import {restModel} from '../profiles/beast.mjs'

export async function zheng(io) {
 const model=restModel()
 const g=new THREE.Group()
 g.name='章莪 · 狰'
 g.add(model.root)
 g.updateMatrixWorld(true)
 musculature(model.root)
 sculpt(model.root)
 optics(model.root)
 coat(model.root)
 return g
}
