import * as T from 'three'

// Sagittal sections in metres, from the tail pedestal to the atlas.
// Each station pins the dorsal line, sternum/abdominal line and rib width.
const spine=[
 [-2.327,1.956,1.956,0],
 [-2.246,2.167,1.767,.294],
 [-2.061,2.372,1.656,.442],
 [-1.803,2.526,1.583,.501],
 [-1.468,2.638,1.509,.543],
 [-1.128,2.651,1.552,.512],
 [-.826,2.631,1.605,.475],
 [-.565,2.603,1.6,.455],
 [-.313,2.601,1.542,.49],
 [-.044,2.639,1.449,.557],
 [.215,2.719,1.345,.605],
 [.495,2.799,1.257,.628],
 [.765,2.852,1.207,.606],
 [1.009,2.863,1.212,.569],
 [1.29,2.814,1.321,.546],
 [1.571,2.723,1.497,.553],
 [1.829,2.622,1.613,.585],
 [2.042,2.478,1.749,.384],
 [2.207,2.15,2.15,0]
]

// All attachment coordinates are in the authored world frame, in metres.
// The central hip landmark is the midpoint of the two live hip sockets.
// Bones point from parent joint to child joint. Shared endpoint names
// encode the branching of the limb chains at the two ends of the spine.
function landmarks(root){
 root.updateWorldMatrix(true,true)
 const joints={},bones=[],soles={}
 function read(name){
  const node=root.getObjectByName(name)
  if(!node)throw Error('Zheng landmark missing: '+name)
  return node
 }
 const point=node=>new T.Vector3().setFromMatrixPosition(node.matrixWorld).toArray()
 joints.thorax=point(read('狰 · 胸廓'))
 for(const side of ['R','L']){
  joints['hip'+side]=point(read('hind'+side+'.upper'))
 }
 joints.pelvis=joints.hipR.map((x,i)=>(x+joints.hipL[i])*.5)
 bones.push({id:'spine',from:'pelvis',to:'thorax'})
 for(const side of ['R','L']){
  for(const [joint,node] of [
   ['shoulder','fore'+side+'.upper'],['elbow','fore'+side+'.lower'],
   ['wrist','fore'+side+'.wrist'],['forePad','fore'+side+'.paw'],
   ['knee','hind'+side+'.lower'],['hock','hind'+side+'.wrist'],
   ['hindPad','hind'+side+'.paw']
  ])joints[joint+side]=point(read(node))
  for(const limb of ['fore','hind']){
   const paw=read(limb+side+'.paw')
   let sole
   paw.traverseVisible(m=>{if(m.material?.name==='horn')sole=m})
   if(!sole)throw Error('Zheng sole missing: '+paw.name)
   soles[limb+side]=sole
   // A pad pivot is above the floor. Its distal landmark is taken from
   // the existing contact mesh, never from the regenerated fur surface.
   const bounds=new T.Box3().setFromObject(sole,true)
   joints[limb+'Toe'+side]=bounds.getCenter(new T.Vector3()).toArray()
  }
  function chain(from,links){
   for(const [name,joint] of links){
    const to=joint+side
    bones.push({id:name+side,from,to})
    from=to
   }
  }
  chain('thorax',[
   ['scapula','shoulder'],['humerus','elbow'],['forearm','wrist'],
   ['carpus','forePad'],['forepaw','foreToe']
  ])
  chain('pelvis',[
   ['pelvis','hip'],['femur','knee'],['tibia','hock'],
   ['metatarsus','hindPad'],['hindpaw','hindToe']
  ])
 }
 return {joints,bones,soles}
}

// Preserve the reference bands in their original composition order. The
// neutral points a/b have no torso offset and never overwrite the joints.
export function zhengProfile(root){
 const {joints,bones,soles}=landmarks(root)
 const muscles=[]
 function band(id,from,to,a,b,width,depth,blend,taper=0){
  muscles.push({id:id+'R',from:from+'R',to:to+'R',a,b,width,depth,blend,taper})
 }
 // Paired axial support and slinging muscles. The axial attachment is
 // shared by both sides and must survive the mirroring pass unchanged.
 function trunk(id,to,a,b,width,depth,blend,taper=0){
  muscles.push({id:id+'R',from:'spine',to:to==='spine'?to:to+'R',a,b,width,depth,blend,taper})
 }
 trunk('longissimus','spine',[.198,2.444,-1.73],[.224,2.632,1.252],.222,.172,.091)
 trunk('abdominalSheet','pelvis',[.348,1.839,.916],[.314,1.903,-1.361],.149,.308,.091,-.13)
 trunk('latissimus','humerus',[.368,2.199,-1.174],[.574,1.956,1.143],.162,.311,.103,.07)
 trunk('pectoralis','humerus',[.137,1.461,.516],[.615,1.75,1.338],.202,.258,.095,.17)
 // The crest of the scapula lies against the back of the ribs.
 // The humerus then turns rearwards into the olecranon.
 band('scapularSheet','scapula','humerus',[.39,2.771,.36],[.612,1.696,1.43],.277,.365,.274)
 band('scapularCrest','scapula','humerus',[.547,2.666,.532],[.681,1.846,1.34],.216,.223,.136)
 band('deltoid','scapula','humerus',[.493,2.494,1.379],[.647,1.48,1.103],.298,.327,.194)
 band('triceps','humerus','forearm',[.669,2.173,1.231],[.717,1.007,.533],.292,.36,.122,.163)
 band('tricepsLong','scapula','forearm',[.594,2.247,.681],[.731,.973,.564],.267,.244,.119,.219)
 band('brachialis','humerus','forearm',[.712,1.688,1.162],[.716,.953,.56],.193,.183,.112,.08)
 // The forearm is deepest at its proximal third. Two long extensor
 // tendons cross the narrower carpus and fan out toward the paw.
 band('radius','forearm','carpus',[.734,1.25,.511],[.672,.198,1.429],.169,.216,.129,.195)
 band('extensor','forearm','forearm',[.762,1.244,.647],[.708,.456,1.335],.182,.204,.103,.361)
 band('ulna','forearm','forearm',[.751,1.26,.518],[.702,.572,1.053],.144,.119,.077,.156)
 band('carpalFlexor','forearm','carpus',[.731,.883,.904],[.665,.163,1.413],.151,.14,.074)
 band('carpalExtensor','forearm','carpus',[.657,.633,1.126],[.68,.152,1.389],.171,.163,.075)

 // Pelvic wing, gluteals and the opposing planes of the quadriceps
 // and hamstrings. Keep open space between the stifle and the abdomen.
 band('gluteus','pelvis','femur',[.35,2.622,-1.174],[.508,1.495,-1.894],.326,.473,.207)
 band('gluteusDeep','pelvis','femur',[.515,2.537,-1.424],[.611,1.251,-1.448],.281,.297,.172,.18)
 band('femoralBiceps','femur','tibia',[.484,2.367,-1.49],[.649,.991,-.882],.322,.392,.14,.196)
 band('quadriceps','femur','tibia',[.507,2.236,-1.084],[.664,.941,-.893],.248,.239,.139,.22)
 band('hamstring','pelvis','tibia',[.557,2.302,-1.931],[.64,1.046,-1.127],.271,.278,.126,.189)
 // Patella to heel, then a narrower planted metatarsus.
 band('tibialis','tibia','tibia',[.677,1.31,-.839],[.621,.713,-1.802],.195,.213,.138,.29)
 band('gastrocnemius','femur','tibia',[.673,1.352,-1.024],[.652,.755,-1.851],.172,.194,.094,.25)
 band('calcanealTendon','tibia','metatarsus',[.661,1.144,-.843],[.614,.781,-1.911],.122,.141,.085,.184)
 band('plantaris','metatarsus','hindpaw',[.616,.891,-1.835],[.591,.163,-1.386],.146,.145,.098,.042)
 band('metatarsalExtensor','metatarsus','metatarsus',[.626,.798,-1.849],[.618,.305,-1.513],.132,.124,.081)


 // Digit lengths and profiles belong to the authored shape. The paw frame
 // itself is measured from the right sole, including its current yaw.
 for(const fore of [true,false]){
  const limb=fore?'fore':'hind',sole=soles[limb+'R']
  const foot=limb+'paw',ankle=fore?'carpus':'metatarsus'
  const anchor=(x,y,z)=>new T.Vector3(x,y-(fore?0:.226),z).applyMatrix4(sole.matrixWorld).toArray()
  const scale=fore?1:.9
  band(limb+'Instep',ankle,foot,anchor(0,.432,-.166),anchor(0,.033,.229),.269*scale,.22,.089)
  band(limb+'Pad',foot,foot,anchor(0,.166,-.247),anchor(0,.192,.318),.302*scale,.169,.074)
  band(limb+'Heel',foot,foot,anchor(0,.084,-.262),anchor(0,.093,.214),.251*scale,.114,.059)
  for(const j of [-1.5,-.5,.5,1.5]){
   const digit=limb+'Digit'+(j+2.5)
   const middle=Math.abs(j)<1
   const x=.17*j*scale,z=(middle?.327:.237)*scale+.011*j
   const w=(middle?.109:.097)*(fore?1:.834)
   const l=(middle?.171:.158)*scale
   const h=middle?(j<0?1.035:.971):(j<0?.876:.823)
   const shift=j<0?.062:-.023
   // Dorsal tendons emerge at slightly different heights. The claws
   // retain their original planted frames while the tips turn inward.
   band(digit+'Tendon',foot,foot,anchor(x*.61,.416*h,z-l*1.84),anchor(x,.106*h,z+l*(.909+shift)),w*.996,.129*h,.037,.072)
   band(digit+'Pad',foot,foot,anchor(x*.919,.104*h,z-l*.888),anchor(x,.117*h,z+l*(.98+shift*.46)),w,.147*h,.022,.088)
   band(digit+'Knuckle',foot,foot,anchor(x*.765,.33*h,z-l*.776),anchor(x,.098*h,z+l*.773),w*.956,.127*h,.028,-.021)
  }
 }

 const mirror=([x,y,z])=>[-x,y,z]
 const left=id=>id==='spine'?id:id.slice(0,-1)+'L'
 for(const m of muscles.slice()){
  muscles.push({...m,id:left(m.id),from:left(m.from),to:left(m.to),a:mirror(m.a),b:mirror(m.b)})
 }
 return {
  id:'zheng',axis:'z',axisJoints:['pelvis','thorax'],sections:spine.map(s=>s.slice()),joints,bones,muscles,
  bounds:[[-1.23,-.064,-2.47],[1.23,3.042,2.39]],step:.0195,
  center:[.036,.031,.372,2.193],floor:.009
 }
}
