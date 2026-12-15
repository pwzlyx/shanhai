import * as T from 'three'
import {morning} from '../v10/Shanhai-X-src/daylight.js'

// Keep radiance linear until the final pass. At rest each output pixel sits at
// the centre of a 2×2 block of linear radiance samples. No history buffer that can trail the character.
export function makeFinish(renderer){
 const post=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const depth=new T.DepthTexture(1,1,T.UnsignedIntType)
 const hdr=!!renderer.extensions?.has('EXT_color_buffer_float')
 const rt=new T.WebGLRenderTarget(1,1,{depthTexture:depth,minFilter:T.LinearFilter,magFilter:T.LinearFilter,type:hdr?T.HalfFloatType:T.UnsignedByteType})
 const uniforms={source:{value:rt.texture},Z:{value:depth},pixel:{value:new T.Vector2()},sunUV:{value:new T.Vector3()},
  focal:{value:9},plane:{value:new T.Vector2()},cinema:{value:1},high:{value:1},hit:{value:0},
  heightRay:{value:new T.Vector3()},eyeY:{value:0}}
 const vs=`varying vec2 tc;void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}`
 const mat=new T.ShaderMaterial({uniforms,vertexShader:vs,depthTest:false,depthWrite:false,fragmentShader:`
    varying vec2 tc;
    uniform sampler2D source,Z;
    uniform vec2 pixel,plane;
    uniform float cinema,high,focal,hit,eyeY;
    uniform vec3 sunUV,heightRay;
    float zAt(vec2 p){float z=texture2D(Z,p).r;return plane.x*plane.y/(plane.y-z*(plane.y-plane.x));}
    float noise(vec2 f){return fract(52.982*fract(dot(f,vec2(.06711,.005838))));}
    float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    float signal(vec3 c){float y=lum(c);return sqrt(y/(1.+y));}
    // Follow diagonal edges in perceptual brightness. Reduce isolated
    // glints on fur and wet rock without smearing the entire image.
    vec3 resolve(vec3 c){
      vec2 d=pixel*.68;
      vec3 l=texture2D(source,tc-vec2(d.x,0.)).rgb;
      vec3 r=texture2D(source,tc+vec2(d.x,0.)).rgb;
      vec3 a=texture2D(source,tc-vec2(0.,d.y)).rgb;
      vec3 b=texture2D(source,tc+vec2(0.,d.y)).rgb;
      float m=signal(c),x=signal(l),y=signal(r),u=signal(a),v=signal(b);
      float top=max(max(x,y),max(u,v)),bot=min(min(x,y),min(u,v));
      float range=max(m,top)-min(m,bot);
      vec3 avg=(l+r+a+b)*.25;
      if(range<.032)return max(vec3(0.),c+.12*(c-avg));
      float jag=smoothstep(.035,.19,range);
      float dotPeak=smoothstep(.05,.21,max(m-top,bot-m));
      vec2 tangent=vec2(u-v,y-x);
      tangent/=max(.012,max(abs(tangent.x),abs(tangent.y)));
      vec2 off=.73*tangent*pixel;
      vec3 along=.5*(texture2D(source,tc+off).rgb+texture2D(source,tc-off).rgb);
      vec3 aa=mix(c,along,.57*jag);
      return mix(aa,avg,.10*jag+.55*dotPeak);
    }
    vec3 printCurve(vec3 rgb){
      // Open shadows, compress bright rock and sunlit water gradually.
      // Preserve hue through the mids, then roll speculars toward white.
      rgb=max(rgb,vec3(0.));
      float l=lum(rgb);
      vec3 c=(rgb*(2.15*rgb+.126))/(rgb*(2.12*rgb+.75)+.186);
      float y=lum(c);
      vec3 tint=mix(vec3(.95,1.006,1.068),vec3(1.035,1.004,.955),smoothstep(.055,.60,y));
      c=mix(vec3(y),c,.9-.15*smoothstep(.62,1.4,l))*tint;
      c=mix(c,c*c*(3.-2.*c),.17);
      return max(c+vec3(.0019,.0029,.0044)*(1.-y),vec3(0.));
    }
    void main(){
      float z=zAt(tc),n=noise(gl_FragCoord.xy);
      vec3 base=texture2D(source,tc).rgb;
      // An aligned bilinear colour read resolves four texels here. Spatial
      // edge filtering a second time would erase fine hairs and whiskers.
      vec3 col=high>.5?base:resolve(base);
      vec2 px=pixel/max(.85,pixel.y*1080.);
      // Preserve the nose and eyelids in one focal slab. Only scatter the
      // background and reject nearer taps to avoid bleeding whiskers into sky.
      float blur=smoothstep(.155,.765,(z-focal)/max(2.6,focal));
      if(high>.5 && blur>.002){
        vec3 acc=base;
        float taps=1.;
        vec2 rot=vec2(cos(n*6.283185),sin(n*6.283185));
        mat2 spin=mat2(-.737369,.67549,-.67549,-.737369);
        float radius=mix(11.,6.5,smoothstep(3.,10.,focal))*blur;
        for(int j=0;j<32;j++){
          rot=spin*rot;
          vec2 uv=tc+rot*px*radius*sqrt((float(j)+.5)/32.);
          float w=smoothstep(.05,.23,(zAt(uv)-focal)/max(2.6,focal));
          acc+=texture2D(source,uv).rgb*w;
          taps+=w;
        }
        col=mix(col,acc/taps,clamp(blur*2.4,0.,1.));
      }
      if(high>.5){
        float occ=0.;vec3 veil=vec3(0.);
        float a=n*6.283;vec2 r=vec2(cos(a),sin(a));mat2 turn=mat2(-.737,.675,-.675,-.737);
        for(int i=0;i<6;i++){
          r=turn*r;float k=float(i)+1.;
          vec2 off=r*px*(1.+k*2.85)*clamp(8./z,.35,1.62);
          float e=z-zAt(tc+off),f=z-zAt(tc-off);
          vec2 dif=vec2(e,f);
          vec2 contact=smoothstep(vec2(.016),vec2(.15),dif)*(1.-smoothstep(vec2(.24),vec2(1.1),dif));
          occ+=(contact.x+contact.y)*smoothstep(.018,.23,e+f);
          vec3 glow=texture2D(source,tc+r*px*k*4.7).rgb;
          veil+=min(vec3(1.9),glow*smoothstep(.50,1.38,lum(glow)));
        }
        col*=max(.56,1.-occ*.066*(1.-smoothstep(14.,38.,z)));
        col+=veil*.004;
      }
      // Recover a world-space height from eye-space depth. Mist is held
      // near the water, so it separates the woodland without washing out feet.
      vec2 screen=tc*2.-1.;
      float h=eyeY+z*dot(heightRay,vec3(screen,1.));
      vec2 dir=sunUV.xy-tc;
      float halo=exp(-dot(dir,dir)*4.6)*sunUV.z;
      float air=(.016+.11*exp(-max(0.,h-.5)*.35))*smoothstep(7.,28.,z)*(1.-smoothstep(64.,118.,z));
      col=mix(col,mix(vec3(.27,.38,.44),vec3(.81,.63,.40),halo),air);
      if(halo>.008 && high>.5){
       float shafts=0.;
       for(int j=0;j<12;j++){
        float f=(float(j)+n)*.057;
        vec2 sampleUV=tc+dir*f;
        float sampleZ=zAt(sampleUV);
        shafts+=smoothstep(28.,89.,sampleZ)*(1.-f*.88);
       }
       col+=vec3(.011,.0073,.0036)*shafts*halo;
      }
      float distanceMask=smoothstep(.45,1.5,(z-focal)/max(2.6,focal));
      col=mix(col,mix(vec3(lum(col)),col,.78)*vec3(.51,.63,.70),distanceMask);
      col=printCurve(col*(1.15+hit*.07));
      col*=1.-.127*dot(screen,screen);
      col+=vec3((n-.5)*.0014);
      gl_FragColor=vec4(max(col,vec3(0.)),1.);
      #include <colorspace_fragment>
    }`})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);quad.frustumCulled=false;post.add(quad)
 const p=new T.Vector3(),v=new T.Vector3(),size=new T.Vector2()
 function resize(high){
  renderer.getDrawingBufferSize(size)
  const scale=high&&Math.max(size.x,size.y)*2<=renderer.capabilities.maxTextureSize?2:1
  rt.setSize(size.x*scale,size.y*scale)
  uniforms.pixel.value.set(1/size.x,1/size.y);uniforms.high.value=+high
 }
 function render(scene,camera,time,focal,opening,hit){
  renderer.setRenderTarget(rt);renderer.render(scene,camera)
  p.copy(camera.position).addScaledVector(morning,90).project(camera)
  const facing=camera.getWorldDirection(v).dot(morning)
  if(facing>.1)uniforms.sunUV.value.set(p.x*.5+.5,p.y*.5+.5,facing**6)
  else uniforms.sunUV.value.set(0,0,0)
  const q=camera.matrixWorld.elements,proj=camera.projectionMatrix.elements
  uniforms.heightRay.value.set(q[1]/proj[0],q[5]/proj[5],-q[9]);uniforms.eyeY.value=camera.position.y
  uniforms.focal.value=focal;uniforms.cinema.value=opening
  uniforms.hit.value=hit;uniforms.plane.value.set(camera.near,camera.far)
  renderer.setRenderTarget(null);renderer.render(post,lens)
 }
 return {resize,render}
}
