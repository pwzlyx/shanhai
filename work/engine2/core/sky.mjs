// Camera-centred atmospheric background for scenes without a custom horizon.
// Sun direction comes from the same light used by the shadow and fog passes.
import * as T from 'three'
export function makeSky(direction){
 const geometry=new T.SphereGeometry(1,32,16)
 const material=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,fog:false,
  uniforms:{sun:{value:direction}},
  vertexShader:`
   varying vec3 ray;
   void main(){
    ray=position;
    vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
    gl_Position=p.xyww;
   }`,
  fragmentShader:`
   uniform vec3 sun;
   varying vec3 ray;
   float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
   }
   float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
       mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
   }
   float clouds(vec2 p){
    float n=0.,a=.51;
    for(int i=0;i<6;i++){
     n+=noise(p)*a;p=mat2(1.77,-1.1,1.1,1.77)*p+17.4;a*=.5;
    }
    return n;
   }
   void main(){
    vec3 r=normalize(ray);
    float y=max(.01,r.y),mu=max(dot(r,sun),0.);
    vec2 uv=r.xz/(.085+y)*vec2(1.2,2.1);
    float a=clouds(uv+vec2(7.3,2.)),b=clouds(uv+.05*sun.xz+vec2(7.3,2.));
    float opacity=smoothstep(.36,.67,a)*smoothstep(.0,.11,r.y);
    vec3 ivory=vec3(.88,.86,.73),zenith=vec3(.092,.198,.30);
    vec3 sky=mix(ivory,zenith,pow(y,.46))+.22*pow(mu,8.);
    vec3 lit=mix(vec3(.32,.375,.41),ivory*1.59,clamp(.56+2.9*(a-b),0.,1.));
    vec3 c=mix(sky,lit,opacity)+vec3(1.,.74,.38)*
      (.55*pow(mu,34.)+2.7*pow(mu,220.)+14.*smoothstep(.99989,.99999,mu))*(1.-.78*opacity);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`})
 const mesh=new T.Mesh(geometry,material)
 mesh.frustumCulled=false;mesh.renderOrder=9900
 return {mesh,dispose(){material.dispose();geometry.dispose()}}
}
