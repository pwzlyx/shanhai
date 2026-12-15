import {defineRules} from './action-set.js'

// 断岳 tuning. The same immutable rules drive Duel and the visual rig.
const cut=(id,seconds,advance)=>({
 id,seconds,advance,contact:.45,visualContact:.45,aimUntil:.176,stepStart:.084,stepEnd:.433,
 follow:.73,missFollow:.88,roll:.64,missRoll:.82,missTravel:.39,missEnd:.72
})
export const duanyueRules=defineRules({
 chargeTime:1.38,finalChargeTime:1.53,chargedAt:.27,drawBonus:.53
},{
 primary:cut('cleave',.98,.58),secondary:cut('arc',1.04,.34),
 heavy:cut('weight',1.2,.81),finish:cut('finish',1.4,1.26)
})
export const attackFor=(p,rules=duanyueRules)=>rules.attacks[p.combo===2&&p.chain===2?3:p.combo||0]
export const advanceFor=(p,rules=duanyueRules)=>attackFor(p,rules).advance+
 (p.draw?Math.min(1,Math.max(0,(p.drawSpeed||0)/6))*rules.drawBonus:0)
