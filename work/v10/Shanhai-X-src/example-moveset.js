// Opt-in example for the source package. Pass trainingKit to makeHunter or
// select it in view.js. The shipped demo only selects hunter from loadout.js.
// Use a shorter anticipation and a different accent for the first action.
// Contact is remapped by sample() to the same authored event at key .45.
import {hunter} from './loadout.js'
import {deriveActionSet} from './action-set.js'
import {track} from './motion-core.js'

const source=hunter.weapon
const stepSlash=track([
 [0,   -1.87,.201,.16, -.296,.12,.362, .09,-.15,0,0,0,-.047],
 [.21,  -.61,1.27,.44, -.26,.544,.33, -.07,.21,.103,-.098,-.08,-.142],
 [.33,  -.42,1.51,.31, -.16,.633,.424, .08,.18,.105,.016,-.051,-.11],
 [.45,   .02,.042,.08, -.033,.372,.663, .43,-.37,.145,.175,.054,.026],
 [.57,   .36,-.25,-.12, .089,.18,.627, .49,-.49,.156,.191,.095,.136],
 [.72,  -.35,-.14,-.03, -.12,.19,.565, .27,-.41,.125,.115,.041,.075],
 [1,   -1.87,.201,.16, -.296,.12,.362, .09,-.15,0,0,0,-.047]
])
export const trainingKit={
 ...hunter,profile:{scale:.92},
 weapon:deriveActionSet(source,{
  id:'training',grips:[0,-.178],
  actions:{primary:{id:'stepSlash',seconds:1.08,contact:.425,stepEnd:.413,track:stepSlash}}
 })
}
