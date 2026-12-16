// Neutral clothed support volume in the actor's rest space. Y up, Z forward,
// R = +X. No final stance warp, head scan, exposed features, or garment detail.
// Survey dimensions are in millimetres. The returned profile uses metres.
export function humanProfile(){
 const m=(...values)=>values.map(x=>x/1000)
 const joints={},bones=[],muscles=[]
 const joint=(id,...xyz)=>{joints[id]=m(...xyz)}
 const bone=(id,from,to)=>bones.push({id,from,to})
 // Horizontal rings through the pelvic girdle, waist, rib cage and collar.
 // Each entry holds [elevation, foremost Z, rearmost Z, half breadth].
 const sections=[
  [790,-12,-12,0],[811,46,-68,72],[849,78,-102,119],
  [881,91,-114,143],[929,102,-120,150],[977,109,-124,144],
  [1030,104,-117,132],[1081,90,-108,127],[1130,83,-110,122],
  [1189,82,-118,129],[1246,91,-118,147],[1309,99,-119,166],
  [1359,95,-126,177],[1392,87,-123,174],[1420,76,-117,164],
  [1445,63,-109,153],[1471,48,-93,124],[1495,42,-79,81],
  [1512,32,-63,50],[1525,20,-49,36],[1533,-14,-14,0]
 ].map(row=>m(...row))

 joint('sacrum',0,924,-25)
 joint('lumbar',0,1120,-32)
 joint('thorax',0,1391,-37)
 joint('collar',0,1470,-26)
 joint('neckBase',0,1518,-15)
 bone('spine','sacrum','lumbar')
 bone('thoracic','lumbar','thorax')
 bone('cervical','thorax','collar')
 bone('neck','collar','neckBase')

 for(const suffix of ['R','L']){
  const right=suffix==='R',side=right?1:-1
  const pt=([x,y,z])=>m(side*x,y,z)
  const link=(id,parent,child,pos)=>{
   joints[child+suffix]=pt(pos)
   bone(id+suffix,parent,child+suffix)
  }
  const muscle=(id,from,to,a,b,width,depth,blend,taper=0)=>{
   muscles.push({id:id+suffix,from,to,a:pt(a),b:pt(b),width:width/1000,
    depth:depth/1000,blend:blend/1000,taper})
  }

  // The right arm is forward. Sleeve and wrist centre lines are sampled
  // independently so the two arms need not mirror in the sagittal plane.
  const elbow=right?69:-96,wrist=elbow+106,palm=wrist+10
  const midarm=right?-6:-33
  link('scapula','thorax','blade',[118,1405,-69])
  link('clavicle','blade'+suffix,'shoulder',[190,1424,-31])
  link('upperarm','shoulder'+suffix,'elbow',[263,1137,elbow])
  // Right-handed elbow flexion: rotate forearmR and all descendants around
  // the elbow, positive about [-1,0,0] (negative about +X). Same sign on L.
  link('forearm','elbow'+suffix,'wrist',[263,878,wrist])
  link('wrist','wrist'+suffix,'carpus',[263,838,palm])
  link('palm','carpus'+suffix,'fingertips',[224,756,palm])

  const scapula='scapula'+suffix,clavicle='clavicle'+suffix
  const upper='upperarm'+suffix,fore='forearm'+suffix
  const carpal='wrist'+suffix,hand='palm'+suffix
  // Paired broad back, shoulder cap and longitudinal arm compartments.
  // The chest runs from sternum to upper arm. The lateral sheet runs
  // from the lower ribs to the iliac crest over the abdominal wall.
  muscle('pectoralSternal','thoracic',upper,[6,1326,67],[196,1384,13],43,40,15,.2)
  muscle('pectoralClavicular','cervical',upper,[12,1407,49],[196,1390,12],28,32,15,.15)
  muscle('rectus','thoracic','spine',[34,1302,66],[38,925,79],42,30,15,.14)
  muscle('oblique','thoracic','pelvis'+suffix,[131,1269,12],[97,942,46],31,47,14,.03)
  muscle('erector','spine','cervical',[45,984,-81],[44,1445,-84],39,36,17)
  muscle('gluteus','pelvis'+suffix,'thigh'+suffix,[60,991,-78],[105,765,-54],64,73,20,.05)
  muscle('trapezius','neck',scapula,[26,1502,-35],[184,1410,-56],42,41,18)
  muscle('latissimus','spine',upper,[79,1146,-62],[175,1385,-64],47,41,19)
  muscle('deltoid',clavicle,upper,[161,1471,-32],[244,1323,midarm],55,63,19,.09)
  muscle('biceps',scapula,fore,[197,1423,-8],[268,1109,elbow+24],41,39,14,.13)
  muscle('triceps',scapula,fore,[200,1437,-55],[268,1128,elbow-27],42,40,14,.12)
  muscle('brachialis',upper,fore,[241,1312,midarm+11],[267,1070,elbow+38],42,42,11,.04)
  muscle('flexors',upper,carpal,[247,1178,elbow+2],[259,863,wrist+7],31,39,11,.22)
  muscle('extensors',upper,carpal,[279,1143,elbow-21],[274,862,wrist],30,36,10,.21)
  muscle('carpalSupport',fore,hand,[266,989,wrist-45],[262,809,palm],24,27,8,.06)
  muscle('handBlock',carpal,hand,[264,884,wrist],[257,763,palm],21,42,8,.04)
  muscle('gripBlock',hand,hand,[270,813,palm],[220,748,palm],19,38,7,.09)

  // Rest centres lie inside the staggered trouser and gaiter sections.
  // The feet keep their original stations at X = +/-148, Z = -84 or 62.
  const ankle=right?-84:62,knee=ankle+(right?23:17),hip=right?-23:6
  link('pelvis','sacrum','hip',[88,916,hip])
  link('thigh','hip'+suffix,'knee',[132,490,knee])
  link('shin','knee'+suffix,'ankle',[148,92,ankle])
  link('foot','ankle'+suffix,'ball',[148,43,ankle+110])
  link('toe','ball'+suffix,'toes',[138,38,ankle+189])

  const pelvis='pelvis'+suffix,thigh='thigh'+suffix,shin='shin'+suffix
  const foot='foot'+suffix,toe='toe'+suffix
  const midThigh=right?-13:29
  muscle('hipSupport',pelvis,thigh,[84,985,hip-24],[104,754,hip-28],61,65,21,.11)
  muscle('adductors',pelvis,thigh,[53,909,hip],[121,544,knee],52,58,15,.21)
  muscle('quadriceps',pelvis,shin,[96,934,hip+15],[136,451,knee+24],64,56,14,.11)
  muscle('hamstrings',pelvis,shin,[95,909,hip-28],[135,428,knee-26],57,50,13,.11)
  muscle('kneeSupport',thigh,shin,[117,612,midThigh],[145,365,knee-6],48,54,11,.06)
  muscle('tibialis',shin,foot,[137,482,knee+23],[149,76,ankle+18],36,31,10,.19)
  muscle('gastrocnemius',thigh,foot,[136,499,knee-19],[148,148,ankle-26],51,38,13,.17)
  muscle('soleus',shin,foot,[144,385,knee-22],[148,79,ankle-18],37,33,11,.24)
  muscle('ankleSupport',shin,foot,[148,239,ankle],[148,34,ankle],29,36,10,.04)
  muscle('heelBlock',shin,foot,[148,138,ankle],[148,1,ankle-29],34,40,9,.03)
  muscle('heelPad',foot,foot,[148,34,ankle-69],[148,34,ankle+38],33,36,6)
  muscle('archBlock',foot,toe,[148,58,ankle-55],[148,46,ankle+139],37,40,10,.06)
  muscle('soleBlock',foot,toe,[148,35,ankle+22],[141,35,ankle+196],48,36,8,-.06)
 }

 return {id:'human',axis:'y',axisJoints:['sacrum','lumbar','thorax','collar','neckBase'],sections,joints,bones,muscles,
  bounds:[[-.36,-.032,-.232],[.36,1.568,.52]],step:.008,
  center:[0,0,.1,.2],floor:0}
}
