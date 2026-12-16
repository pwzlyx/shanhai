// The old observation module also has an offline GLB loader. Never invoke it
// in the browser. The viewer receives only the four embedded targets.
export function readFileSync(){throw Error('Offline asset loader unavailable')}
export function createHash(){throw Error('Offline asset loader unavailable')}
export default function assert(valid,reason){if(!valid)throw Error(reason||'Invalid measurement')}
