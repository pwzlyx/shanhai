import * as T from 'three'

// Curved limestone walls stand behind the ravine. Close the horizon on every
// azimuth, with distinct saddles and eroded vertical gullies on each ridge.
export function hills(ridge){
 const group=new T.Group()
 group.name='山岚'
 for(let k=0;k<3;k++){
  const distance=[34,55,93][k],count=1024,layers=48
  const geom=new T.PlaneGeometry(1,1,count,layers),p=geom.attributes.position,colors=[]
  const smooth=T.MathUtils.smoothstep
  for(let i=0;i<p.count;i++){
   const a=(i%(count+1))/count*Math.PI*2,t=1-Math.floor(i/(count+1))/layers
   const x=Math.sin(a),z=-Math.cos(a),u=x*8+k*18,v=z*8-12*k
   const gap=1-smooth(1+z,0,.095)
   const peak=Math.max(.01,.66+.31*ridge(u,v)+.073*ridge(4*u,4*v))
   const y=distance*(.04+(.79-.45*gap)*peak)*(1-.87*gap*(k===0?1:.23))*(1-(1-t)**2.1)-2.9
   const f=4*u+t*.77,g=4*v-t*.83
   const taper=.20*(t-.52)+.032*ridge(f,g)+.094*ridge(u,v)+.021*ridge(x*41,10*t+z*41)
   const r=distance*(1+taper-.053*Math.exp(-t*8))
   p.setXYZ(i,x*r,y,z*r)
   const brush=smooth(ridge(u*6+t*3,v*6+t*2)-t*1.4,-.7,.1)
   const shade=.45+.51*t+.22*ridge(12*u+t*.7,12*v+t*.5)
   const rock=new T.Color(0x958978).lerp(new T.Color(0x374b2a),brush).multiplyScalar(shade)
   colors.push(rock.r,rock.g,rock.b)
  }
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));geom.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,fog:false})
  mat.onBeforeCompile=s=>{
   s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
     float h=smoothstep(0.,27.,cameraPosition.y-(vec4(vViewPosition,0.)*viewMatrix).y);
     float haze=1.-exp(-length(vViewPosition)*.023*(1.-h*.39));
     outgoingLight=mix(outgoingLight,vec3(.63,.774,.863),haze);
     #include <opaque_fragment>`)
  }
  const m=new T.Mesh(geom,mat);m.name='章莪峰 '+(k+1);group.add(m)
 }
 return group
}
