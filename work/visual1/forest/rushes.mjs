import * as T from 'three'

// Fine grass falls below a pixel at the waterline. A second, broad-frond
// sedge species preserves the individual curled silhouettes at the bank.
export function rushes({height,bank,group},mat){
 let seed=53217
 const range=(a,b)=>a+((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*(b-a)
 const p=[],uv=[],colors=[],idx=[]
 const {sin,cos,min,abs}=Math
 function stem(x,y,z,h,a){
  const bend=range(.15,.94),tilt=range(-.76,.61),curl=range(-1.1,1.14)
  const dx=cos(a),dz=sin(a),w=min(.025,h*range(.032,.104))
  const hue=range(.49,1.19),tone=range(1.15,2.5)
  let prev
  for(const t of [0,.31,.61,.84,1]){
   const radius=(.05+t*(.11+t*bend))*h
   const height=y+h*t*(1.48-.17*bend-t*(.45+.65*bend))
   const angle=a+tilt+t*curl
   const offset=p.length/3
   for(const sign of [-1,1]){
    p.push(x+dx*radius+w*sign*sin(angle),height+w*sign*tilt,z+dz*radius-w*sign*cos(angle))
    uv.push(sign<0?.35:.488,.366-.351*t)
    const v=tone*(.22+1.07*t)
    colors.push(v*hue,v*1.08,v*1.36)
   }
   if(t)idx.push(prev,prev+1,offset+1,prev,offset+1,offset)
   prev=offset
  }
 }
 function patch(x,z,azimuth,r,h,n){
  for(let j=0;j<n;j++){
   const dx=range(-1,1),dz=range(-.45,.45)
   const X=x+r*(cos(azimuth)*dx-sin(azimuth)*dz)
   const Z=z+r*(sin(azimuth)*dx+cos(azimuth)*dz)
   const Y=height(X,Z)
   if(bank(X,Z)<-.08||Y<-.19||Math.hypot(X,Z)<1.19)continue
   const H=h*(1-.28*abs(dx))*range(.66,1.18)
   const count=range(9,23)
   for(let i=0;i<count;i++)stem(X,Y-.024,Z,H*range(.65,1.09),i*2.4+range(-.2,.26))
  }
 }
 for(const args of [
  [1.48,1.49,1.21,.28,.16,9],[1.04,.87,-.17,.31,.17,6],
  [.49,-1.77,1.17,.32,.15,6],[.32,-3.09,1.76,.52,.17,7],
  [-.18,-4.31,1.17,.49,.29,9],[-.09,-6.08,1.18,.7,.36,7],
  [4.65,-3.54,.97,.58,.41,11],[4.27,-5.57,-.97,.77,.44,14],
  [5.49,-1.54,1.7,.51,.36,7],[4.45,-8.54,1.9,.71,.46,12],
  [-2.19,.54,-.4,.43,.42,7],[-1.91,-.81,1.17,.34,.25,9],
  [-2.41,-2.41,-.49,.45,.32,8],[-1.92,-3.3,-.38,.51,.29,7]
 ])patch(...args)
 const g=new T.BufferGeometry()
 for(const [name,items,n] of [['position',p,3],['uv',uv,2],['color',colors,3]])g.setAttribute(name,new T.Float32BufferAttribute(items,n))
 g.setIndex(idx);g.computeVertexNormals()
 const mesh=new T.Mesh(g,mat)
 mesh.name='水岸 · 宽叶草'
 mesh.castShadow=mesh.receiveShadow=true
 group.add(mesh)
}
