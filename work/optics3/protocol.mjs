// Freeze before the held-out run. Units are metres in the common capture box.
export const pitch=.0025, resolution=256, span=.48
export const cameraAngles=[
 [0,0],[45,0],[90,0],[135,0],[180,0],[-135,0],[-90,0],[-45,0],
 [0,52],[90,52],[180,52],[-90,52],[0,-52],[90,-52],[180,-52],[-90,-52]
]
// Development checks use seen angles on one object. No fitting on the test set.
export const development=[[0,0],[90,0],[0,52]]
export const held=[[31,12],[-59,-17],[116,24],[-157,-28],[11,38]]
export const subjects=['head','human','zheng','rock']
export const standardSeed=28311
export const conditions={
 mask:{views:0,stride:0,method:'hull'},
 dense:{views:16,stride:1,method:'sample'},
 eight:{views:8,stride:1,method:'sample'},
 four:{views:4,stride:1,method:'sample'},
 coarse:{views:16,stride:8,method:'sample'},
 sparse:{views:16,stride:16,method:'sample'},
 noise:{views:16,stride:16,method:'sample',noise:true},
 guided:{views:16,stride:16,method:'integrate',noImages:true,noise:true},
 lights:{views:0,stride:0,method:'integrate'},
 fusion:{views:16,stride:16,method:'integrate',noise:true},
 clean:{views:16,stride:16,method:'integrate'},
 cast:{views:16,stride:16,method:'integrate',noise:true,cast:true},
 compact:{views:4,stride:16,method:'integrate',noise:true,lit:4},
 few:{views:4,stride:16,method:'integrate',noise:true}
}
export function hasDepth(view,count){
 if(count===4)return view<8&&view%2===0
 return view<count
}
