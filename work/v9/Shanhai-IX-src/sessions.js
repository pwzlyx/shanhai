import {Duel} from './duel.js'
import {jumpPhase} from './movement.js'

// The player uses the production state machine, arena bounds and input buffers.
// Only the opponent is absent. Keep its anchor outside arena and contact reach.
export class SoloPractice extends Duel {
 constructor(emit,rules){
  super(emit,false,rules)
  Object.assign(this.b,{x:0,z:-60})
  this.keys.lock=false
 }
 ai(){}
 separate(){}
}

export function posture(p){
 if(p.state==='jump'){
  const phase=jumpPhase(p.t,p.jumpProfile)
  return phase.anticipation<1?'起跳':phase.flight<1?'腾空':'落地'
 }
 if(p.state==='run')return p.walking?'步行':p.sprinting?'疾跑':p.sheathed?'跑动':'持剑移步'
 if(p.state==='guard')return '格挡'
 if(p.state==='brace')return '铁肩'
 if(p.state==='roll')return '翻滚'
 if(p.state==='charge'||p.state==='slash')return ['起势','承势','断岳'][p.chain]
 return p.sheathed?'收刀':'持剑'
}
