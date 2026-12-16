// Intersect indexed edges with an anatomical plane. Follow the loop that
// contains the spine, rejecting separate sleeves, hands and limbs.
export function slice(g,axis,level,cx=0,cy=0){
 const f=g.index.array,a=g.attributes.position,p=a.array,n=a.count,other=3-axis
 const graph=new Map(),points=new Map()
 for(let i=0;i<f.length;i+=3){
  let prev=f[i+2],first=null
  for(let k=0;k<3;k++){
   const next=f[i+k],x=p[3*prev+axis],y=p[3*next+axis]
   if((x<level)!==(y<level)){
    const key=Math.min(prev,next)*n+Math.max(prev,next)
    if(!points.has(key)){
     const u=(level-x)/(y-x)
     const at=j=>(1-u)*p[3*prev+j]+u*p[3*next+j]
     points.set(key,[at(0),at(other)])
     graph.set(key,[])
    }
    if(first!==null){graph.get(first).push(key);graph.get(key).push(first)}
    first=key
   }
   prev=next
  }
 }
 const seen=new Set(),loops=[]
 for(const key of graph.keys()){
  if(seen.has(key))continue
  let cur=key,prev=null,inside=false,width=0,depth=0,girth=0
  let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity
  const path=[]
  do{
   const edge=graph.get(cur)
   if(edge.length!==2||seen.has(cur))throw Error('Open or branching plane section')
   const next=edge[0]===prev?edge[1]:edge[0]
   const [x,y]=points.get(cur),[X,Y]=points.get(next)
   if((y>cy)!==(Y>cy)&&x+(X-x)*(cy-y)/(Y-y)>cx)inside=!inside
   left=Math.min(left,x);right=Math.max(right,x);low=Math.min(low,y);high=Math.max(high,y)
   girth+=Math.hypot(x-X,y-Y)
   path.push([x,y]);seen.add(cur);prev=cur;cur=next
  }while(cur!==key)
  width=right-left;depth=high-low
  loops.push({inside,girth,width,depth,left,right,low,high,path})
 }
 const loop=loops.filter(s=>s.inside).sort((a,b)=>a.girth-b.girth)[0]
 if(!loop)throw Error('No section around centre at '+level)
 return {...loop,loops:loops.length}
}

// A taut tape bridges local hollows. Andrew's monotone chain in the plane.
export function tape(loop){
 const sorted=loop.path.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 function half(points){
  const out=[]
  for(const c of points){
   while(out.length>=2){
    const a=out[out.length-2],b=out[out.length-1]
    if((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0]))break
    out.pop()
   }
   out.push(c)
  }
  out.pop()
  return out
 }
 const path=half(sorted).concat(half(sorted.reverse()))
 const girth=path.reduce((s,[x,y],i)=>{
  const [u,v]=path[(i+1)%path.length]
  return s+Math.hypot(x-u,y-v)
 },0)
 return {...loop,girth,path}
}
