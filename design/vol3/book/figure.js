// Orthographic inspection of articulated space curves, in metres.
function drawPose(s, mode, opt, move){
 const {cos,sin,PI,hypot,abs}=Math
 const [a,b,k]=[[.085,.125,83],[.91,.285,74],[PI/2,.13,82],[0,PI/2,55],[-.71,.30,76]][mode]
 const dst=mode===2?0:1.5
 const P=([x,y,z])=>[480+k*(sin(a)*x+cos(a)*(z+dst)),210-k*(cos(b)*(y-1.64)-sin(b)*(sin(a)*(z+dst)-cos(a)*x))]
 const shift=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z]
 const blend=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t)
 const fmt=p=>P(p).map(x=>x.toFixed(2)).join(',')
 let g='<defs><radialGradient id="gl"><stop stop-color="#f9de99" stop-opacity=".86"/><stop offset="1" stop-color="#c28b5b" stop-opacity=".02"/></radialGradient></defs>'
 function line(ps,c,w=2,opacity=1){
   g+='<polyline points="'+ps.map(fmt).join(' ')+'" fill="none" stroke="'+c+'" opacity="'+opacity+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>'
 }
 function dot(p,r,c,stroke='none',w=1){
   const [x,y]=P(p)
   g+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+w+'"/>'
 }
 function band(p,q,r,h,color){
   const [x,y]=P(p),[X,Y]=P(q),th=Math.atan2(Y-y,X-x)
   const dx=sin(th)*k,dy=-cos(th)*k
   const xy=(a,b,R)=>[a+R*dx,b+R*dy].join(',')
   g+='<polygon fill="'+color+'" points="'+[xy(x,y,r),xy(X,Y,h),xy(X,Y,-h),xy(x,y,-r)].join(' ')+'"/>'
   dot(p,r*k,color);dot(q,h*k,color)
 }
 const ochre='#d19a64',lit='#ffdd9c',fine='#e9dcc4',ink='#152e2b',slate='#528076',teal='#8dd3ba',stone='#607770'
 for(let i=-14;i<14;i++){
   const z=i-s.root%1
   line([[-11,0,z],[11,0,z]],'#a1beb1',1,.105)
   line([[i,0,-13],[i,0,13]],'#a1beb1',1,.09)
 }
 line([[0,0,-12],[0,0,12]],'#a1beb1',1.3,.35)
 const {hip,chest,head,neck,nose,chin}=s
 const feet=['LH','LF','RH','RF']
 function ellipse(p,rx,rz,c,w=1.6){
   line(Array.from({length:33},(_,i)=>shift(p,rx*cos(i*PI/16),0,rz*sin(i*PI/16))),c,w,.9)
 }
 for(const f of feet){
   const v=s[f][3],p=[v[0],0,v[2]]
   if(v[1]>.0001){line([v,p],stone,1.25,.9);ellipse(p,.16,.21,stone)}
   else{dot(p,17,'url(#gl)');ellipse(p,.29,.345,teal,2.5)}
 }
 if(move==='bite'){
   const z=Math.min(3.17,Math.max(2.75,(nose[2]+chin[2])*.5))
   line([[0,.035,z-.28],[0,.04,z+.3]],'#cca680',6)
 }
 function limb(f,back,bones){
   const front=f[1]==='F',[h,l,w,p]=s[f],c=back?'#58746c':(front?'#ca8655':'#af7552')
   const pad=shift(p,0,.118,.01),toe=shift(p,0,.094,.21)
   if(!bones&&opt.mass){
     band(h,l,front?.32:.45,front?.20:.28,c)
     band(l,w,front?.213:.23,.124,c)
     band(w,pad,.12,.14,c);band(pad,toe,.135,.087,c)
   }
   if(bones&&opt.bones){
     line([h,l,w,p],back?'#93bcae':fine,back?1.5:2)
     for(const a of [h,l,w])dot(a,back?3:3.85,ink,back?'#a5c5b7':fine,1.3)
   }
   if(bones)dot(p,5.1,p[1]<.0001?teal:ink,p[1]<.0001?ink:fine,1.6)
 }
 if(opt.tails){
    const ls=s.tail.map((ps,i)=>[ps,i])
    for(const [ps,i] of ls.reverse()){
      const c=[teal,lit,'#f19056',ochre,slate][i]
      if(opt.mass){
        for(let l=1;l<ps.length;l++)band(ps[l-1],ps[l],.14-.008*l,.132-.008*l,c)
      }else line(ps,c,i===2?4:2.7)
      if(opt.bones) for(let n=1;n<10;n+=2) dot(ps[n],2.3,ink,c)
      line([ps[9],ps[10]],fine,5)
      dot(ps[10],3.8,fine)
    }
 }
 const far=mode===4?['LF','LH']:['RF','RH'],close=mode===4?['RH','RF']:['LH','LF']
 if(move==='slam'||move==='swipe') {far.splice(0,2,'LH','LF');close.splice(0,2,'RH','RF')}
 for(const f of far)limb(f,true,false)
 const rib=shift(blend(hip,chest,.65),0,.055,0),belly=shift(blend(hip,chest,.32),0,.12,0)
 const muzzle=blend(head,nose,.56),ear=shift(head,0,.305,-.15)
 if(opt.mass){
   band(hip,belly,.595,.47,'#98654a')
   band(belly,rib,.45,.643,'#ae744d');band(rib,chest,.648,.70,'#bf8050')
   band(chest,neck,.59,.41,'#cd8954')
   band(neck,head,.407,.45,'#d9995a')
   band(head,muzzle,.385,.19,'#e2a665');band(muzzle,nose,.19,.084,'#e5a867')
   band(shift(head,0,-.145,-.082),chin,.20,.055,'#b97750')
 }
 for(const f of close)limb(f,false,false)
 const horn=hornCurve(s)
 for(let i=0;i<8;i++)band(horn[i],horn[i+1],.14-i*.016,.124-i*.016,lit)
 for(const d of [-1,1]){
   dot(shift(ear,.264*d,0,-.055),.113*k,ink,ochre,2.8)
   const eye=shift(blend(head,nose,.32),.265*d,.094,0)
   if(mode===2 || mode===1 || d<0) dot(eye,4,lit,ink,2)
 }
 if(opt.bones){
   line([s.tail[2][0],hip,belly,rib,chest,neck,head,nose],fine,2.1)
   line([head,chin],lit,2.5)
   for(const p of [hip,belly,rib,chest,neck,head])dot(p,4.4,ink,lit,1.6)
 }
 for(const f of far)limb(f,true,true)
 for(const f of close)limb(f,false,true)
 dot(nose,5.4,ink,lit,1)
 dot(chin,3.2,fine)
 return g
}
