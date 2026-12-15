// Orthographic, CPU depth-buffered rasterizer for a static clay study.
// Each view projects the evaluated, indexed triangles, with identical light and camera.
const {min,max,ceil,floor,sin,cos,abs,sqrt,exp}=Math
export function framing(id,pose,foot){
 if(id===2)return {theta:1.07,phi:.24,center:[0,1.98,-.67],height:6.4,width:10.1}
 if(id===1)return {theta:.667,phi:.345,center:[foot.x,foot.y+.119,foot.z+.15],height:1.57,width:1.87}
 return {theta:1.027,phi:.13,center:pose===0?[.47,1.31,1.245]:pose===1?[.54,1.16,1.18]:[.16,1.32,1.59],height:3.48,width:pose===0?2.75:3.95}
}
export function render(parts,cam,W,H,detail=true){
 const scale=min(W/cam.width,H/cam.height)*(cam.zoom||1)
 const size=W*H,data=new Uint8ClampedArray(size*4)
 const depth=new Float32Array(size).fill(-1000),shade=new Float32Array(size)
 const [ox,oy,oz]=cam.center,ct=cos(cam.theta),st=sin(cam.theta),cp=cos(cam.phi),sp=sin(cam.phi)
 for(const {pts,normals:n,idx} of parts){
  const p=new Float32Array(pts.length),light=new Float32Array(pts.length/3)
  for(let i=0;i<pts.length;i+=3){
   const x=pts[i]-ox,y=pts[i+1]-oy,z=pts[i+2]-oz
   const r=st*x+ct*z
   p[i]=W*.5+scale*(ct*x-st*z)
   p[i+1]=H*.5+scale*(sp*r-cp*y)
   p[i+2]=cp*r+sp*y
   const a=n[i]*ct-n[i+2]*st,b=n[i]*st+n[i+2]*ct,h=n[i+1]*cp-b*sp,f=b*cp+n[i+1]*sp
   const key=max(0,.18-.53*a+.68*h+.395*f),rim=max(0,.74*a+.46*h-.42*f)
   light[i/3]=64+133*key+34*rim+21*h+11*(1-abs(f))+14*max(0,-.29*a+.37*h+.874*f)**18
  }
  for(let j=0;j<idx.length;j+=3){
   const i=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3
   const x0=p[i],y0=p[i+1],x1=p[b],y1=p[b+1],x2=p[c],y2=p[c+1]
   const l=max(0,ceil(min(x0,x1,x2))),r=min(W-1,floor(max(x0,x1,x2)))
   if(r<l)continue
   const t=max(0,ceil(min(y0,y1,y2))),bt=min(H-1,floor(max(y0,y1,y2)))
   if(bt<t)continue
   const dx1=x1-x0,dx2=x2-x0,dy1=y1-y0,dy2=y2-y0
   const det=dx1*dy2-dx2*dy1
   if(abs(det)<.00001)continue
   const ax=dy2/det,ay=-dx2/det,bx=-dy1/det,by=dx1/det
   const z0=p[i+2],dz1=p[b+2]-z0,dz2=p[c+2]-z0
   const v=light[idx[j]],dv1=light[idx[j+1]]-v,dv2=light[idx[j+2]]-v
   for(let y=t;y<=bt;y++){
    let u=ax*(l-x0)+ay*(y-y0),w=bx*(l-x0)+by*(y-y0)
    for(let x=l,k=y*W+l;x<=r;x++,k++,u+=ax,w+=bx){
     if(u<-.000001||w<-.000001||u+w>1.000001)continue
     const z=z0+dz1*u+dz2*w
     if(z<=depth[k])continue
     depth[k]=z;shade[k]=v+u*dv1+w*dv2
    }
   }
  }
 }
 // Paired depth differences distinguish creases from inclined planes.
 const radii=[.014,.043,.123,.24].map(f=>max(2,Math.round(f*scale)))
 for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++,k++){
  const z=depth[k],j=4*k
  if(z===-1000){
   const dx=x/W-.5,dy=y/H-.4
   const v=43-32*(dx*dx+dy*dy)+9*y/H
   data[j]=v-5;data[j+1]=v;data[j+2]=v+2
  }else{
   let occ=0
   if(detail){
    for(const r of radii){
     if(x<r||x>=W-r||y<r||y>=H-r)continue
     const t=scale/r
     for(const o of [r,r*W,r*(W+1),r*(W-1)]){
      const a=(depth[k-o]-z)*t,b=(depth[k+o]-z)*t
      const da=max(0,a-.08),db=max(0,b-.08)
      occ+=max(0,da/(1+da*da*.39)+db/(1+db*db*.39)-min(.8,max(0,-min(a,b))))
     }
    }
   }
   const h=oy+cp*(H*.5-y)/scale+sp*z
   const ambient=(1-.035*occ)*(1-.23*exp(-max(0,h)*13))
   const v=max(14,shade[k]*ambient)
   data[j]=v*1.035+4;data[j+1]=v;data[j+2]=v*.925+2
  }
  data[j+3]=255
 }
 return data
}
