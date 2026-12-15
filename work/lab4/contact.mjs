import * as T from 'three'
// Local occlusion proxy for the glossy shore. V10's cloud shader already
// shades diffuse ground, while the sheen over the water can hide the print.
export function contactPatch(scene){
 const pins=Array.from({length:4},()=>new T.Vector3()),vec=new T.Vector3()
 const g=new T.PlaneGeometry(7,8).rotateX(-Math.PI/2)
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{pins:{value:pins}},
  vertexShader:'varying vec2 uvw; void main(){uvw=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 uvw;
  uniform vec3 pins[4];
  void main(){
   vec2 p=uvw*vec2(.83,.49);
   float pass=1.-.53*exp(-dot(p,p)*1.32);
   for(int j=0;j<4;j++){
    vec2 d=(uvw-pins[j].xy)*vec2(2.39,2.58);
    float r=dot(d,d);
    pass*=1.-pins[j].z*(.62*exp(-1.09*r)+.25*exp(-.31*r));
   }
   gl_FragColor=vec4(.006,.004,.003,1.-pass);
  }`})
 const proxy=new T.Mesh(g,material)
 proxy.position.y=.003;proxy.renderOrder=2;proxy.name='掌底间接遮蔽'
 scene.add(proxy)
 return actor=>actor.feet.forEach(({paw,height},i)=>{
  vec.set(0,0,.102);paw.localToWorld(vec)
  pins[i].set(vec.x,vec.z,Math.exp(-Math.max(0,vec.y-(height||.226))*6))
 })
}
