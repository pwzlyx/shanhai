// V10 captures the function at module evaluation. The build scopes Math
// to this offline demo. No changes are made to the browser's global Math.
let state=192938
function particleRandom(){
 state=(Math.imul(state,1664525)+1013904223)>>>0
 return state/4294967296
}
if(Math!==globalThis.Math)Math.random=particleRandom
export function resetEffects(){state=953478}
export function restoreHostRandom(){
 if(Math!==globalThis.Math)Math.random=globalThis.Math.random
}
