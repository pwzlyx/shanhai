// Equipment geometry has no authority over motion or the character skeleton.
export function buildDuanyue(sword,{lathe,band,rod,bake,tri,quad,rivet,line,rand,r,pick,tone,ease,clamp,mix,min,bronze,hilt,black,brass,leather,hide,steel,edge}){
 // Worn sword. Local Y is the full length, Z is the blade's raised ridge.
 lathe([[-.433,0,0],[-.409,.053,.046,bronze],[-.392,.069,.056,hilt],[-.361,.064,.051,bronze],[-.329,.034,.032,0x34211a],[.144,.036,.031,leather],[.156,.056,.049,bronze],[.175,.063,.06,black]],20)
 for(let i=0;i<14;i++)band(-.33+i*.034,.035,.034,.004,i%3?0x34211a:hilt,16)
 for(let s of [-1,1])for(let i=0;i<13;i++){
  const y=-.321+i*.034
  rod([-.024,y,s*.022],[.024,y+.034,s*.024],.006,0x614132,.006,5)
  rod([.023,y,s*.023],[-.023,y+.034,s*.023],.005,leather,.005,5)
 }
 bake(sword,hide)
 // The cap and the worn chevrons are raised, while the central setting is
 // dished. Consecutive rings share the same outline to avoid floating trims.
 const outline=[[0,.14],[.071,.145],[.184,.096],[.231,.121],[.25,.19],[.241,.222],[.204,.198],[.155,.194],[.106,.242],[.088,.321],[.05,.382],[0,.402]]
 // Follow the concave tips explicitly. A scaled fan would overlap on the
 // return, giving a bright flash when seen obliquely under the hat.
 const inset=[[0,.147],[.072,.152],[.184,.104],[.225,.126],[.243,.189],[.237,.211],[.206,.191],[.153,.187],[.099,.239],[.081,.319],[.045,.377],[0,.394]]
 const faces=[[0,1],[1,2],[2,3],[3,4,6],[4,5,6],[3,6,7],[3,7],[7,8],[8,9],[9,10],[10,11]]
 for(const s of [-1,1]){
  for(const side of [-1,1]){
   const c=[0,.221,side*.078]
   const pt=([x,y],d)=>[x*s,y,side*(.079-.115*x+d)]
   const outer=outline.map(t=>pt(t,-.008)),inner=inset.map(t=>pt(t,.001))
   for(let i=0;i<outline.length-1;i++){
    const u=outer[i],v=outer[i+1],a=inner[i],b=inner[i+1]
    const [l,r,k]=faces[i]
    tri(inner[l],inner[r],k===undefined?c:inner[k],pick([hilt,0x75503a,0x6c503b,0x765b41]))
    quad(u,v,b,a,pick([0x966f4b,0xba855a,bronze]))
    quad(u,v,[v[0],v[1],0],[u[0],u[1],0],0x41362b)
    rod(a,b,.0028,bronze,.0028,5)
   }
   const f=(x,y,h=0)=>[s*x,y,side*(.082-.115*x+h)]
   line([f(.129,.16),f(.195,.138),f(.216,.16),f(.203,.175),f(.192,.165)],.004,hilt)
   line([f(.014,.332),f(.048,.309),f(.061,.262),f(.091,.214),f(.095,.18),f(.069,.177)],.0036,bronze)
   for(let j=0;j<5;j++){
    const x=.061+.018*j
    rivet(f(x,.222-.41*x,.001),[0,0,side],.0042,bronze)
   }
  }
 }
 for(const d of [-1,1]){
  const rim=(r,h,i)=>[r*Math.sin(i*Math.PI/8),.221+r*Math.cos(i*Math.PI/8),d*h]
  for(let i=0;i<16;i++){
   const a=rim(.046,.078,i),b=rim(.046,.078,i+1),u=rim(.039,.091,i),v=rim(.039,.091,i+1)
   quad(a,b,v,u,bronze)
   quad(u,v,rim(.029,.089,i+1),rim(.029,.089,i),hilt)
   const dome=j=>[-d*.55*Math.sin(j*Math.PI/8),-d*.55*Math.cos(j*Math.PI/8),-.835]
   tri(rim(0,.099,0),rim(.030,.089,i),rim(.030,.089,i+1),black,[0,0,-1],dome(i),dome(i+1))
   if(i%2===0)rivet(rim(.034,.09,i),[0,0,d],.0029,brass)
  }
 }
 bake(sword,steel)
 // Hand-grown irregular edge line with multiple material zones and dark fuller.
 const breadth=y=>y<.44?.101+.055*ease((y-.22)/.22):y<1.84?.156-.019*(y-.44)/1.4:.137*clamp((2.235-y)/.395)**.88
 const thick=y=>(.049-.009*y)*min(1,(2.235-y)*7),section=[[0,1,0x767979],[.091,.91,0x646b71],[.14,.74,0x322d28],[.29,.71,0x282c2e],[.32,.82,0x77766d],[.73,.57,0x414a51],[.79,.55,0x5c6467],[.972,.057,0xabb3b4],[1,.005,0xe3e7e4]]
 const rows=84
 for(let s of [-1,1]){
  const rim=Array.from({length:rows+1},()=>rand()<.083?r(.003,.008):r(0,.0017))
  for(let d of [-1,1]){
   for(let j=0;j<rows;j++){
    const b=(l,i)=>{const y=mix(.248,2.235,l/rows),[t,h]=section[i];return [s*(breadth(y)*t-min(1,(2.235-y)*20)*t**10*rim[l]),y,d*thick(y)*h]}
    for(let i=1;i<section.length;i++){
     const k=section[i][2]
     quad(b(j,i-1),b(j,i),b(j+1,i),b(j+1,i-1),tone(k,r(.93,1.07)))
    }
   }
  }
 }
 const bladeMesh=bake(sword,edge)
 for(let d of [-1,1]){
  const g=(x,y)=>[x,y,d*thick(y)*(1.016-.81*Math.abs(x)/breadth(y))]
  for(let j=0;j<4;j++){
   // Filigree strokes in the seal on the dark central ridge.
   const Y=.444+j*.083
   const mark=(xs,c=0xbfa06e)=>line(xs.map(([x,y])=>g(.009*x,Y+.011*y)),.0015,c,3)
   mark([[-1,0],[-1,5],[1,5],[1,0],[-1,0]],0x806746)
   mark([[-1,2],[.4,2],[.4,0]])
   mark([[0,5],[0,3],[1,3]])
   if(j%2)mark([[-1,3.5],[-.5,3.5],[-.5,2]])
  }
  for(let s of [-1,1])line([g(.014*s,.345),g(.044*s,.419),g(.047*s,.553)],.0036,0xaa8252,4)
 }
 bake(sword,steel)
 return charge=>bladeMesh.material.emissive.setRGB(.009+.045*charge,.011+.021*charge,.012+.006*charge)
}
