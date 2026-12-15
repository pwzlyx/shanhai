// Drop-in E3 history filter. The input texel is in bounds, so each
// neighbour needs only a one-sided scalar clamp. Keep moment accumulation
// ordered exactly as in E3 while allowing the extrema to reduce in pairs.
export const filter=`
 ivec2 highPixel=ivec2(sizePx)-1;
 ivec2 rightPixel=ivec2(min(id.x+1,highPixel.x),id.y);
 ivec2 leftPixel=ivec2(max(id.x-1,0),id.y);
 ivec2 topPixel=ivec2(id.x,min(id.y+1,highPixel.y));
 ivec2 bottomPixel=ivec2(id.x,max(id.y-1,0));
 vec3 east=opponent(texelFetch(currentRGB,rightPixel,0).rgb);
 vec3 west=opponent(texelFetch(currentRGB,leftPixel,0).rgb);
 vec3 north=opponent(texelFetch(currentRGB,topPixel,0).rgb);
 vec3 south=opponent(texelFetch(currentRGB,bottomPixel,0).rgb);
 vec3 center=opponent(now),past=opponent(old.rgb/old.a);
 float motion=smoothstep(.5,32.,length(travel));
 float limit=tracked?.69:mix(.74,.34,motion);
 float weight=min(blend,dynamicScene?limit:.875)*old.a;
 float motionWeight=1.-motion*(tracked?.41:.23);
 vec3 mean=(center+east+west+north+south)*.2;
 vec3 sq=center*center+east*east+west*west+north*north+south*south;
 vec3 variance=max(sq*.2-mean*mean,vec3(0.));
 vec3 lo=min(center,min(min(east,west),min(north,south)));
 vec3 hi=max(center,max(max(east,west),max(north,south)));
 vec3 extent=sqrt(variance)*(dynamicScene?1.52:1.83)+.0001;
 vec3 a=max(lo,mean-extent),b=min(hi,mean+extent);
 vec3 mid=.5*(a+b),deltaColor=past-mid;
 vec3 outside=abs(deltaColor)/max(.5*(b-a),vec3(.0001));
 float rate=max(1.,max(outside.x,max(outside.y,outside.z)));
 vec3 clipped=mid+deltaColor/rate;
 // length(sqrt(variance)) = sqrt(sum(variance)). No additional
 // dependent multiplications of the three square roots are needed.
 float scatter=sqrt(variance.x+variance.y+variance.z);
 float mismatch=length(past-center)/(.021+.18*max(center.x,mean.x)+1.7*scatter);
 float reactive=stationary&&!dynamicScene?0.:smoothstep(.33,1.7,mismatch);
 weight*=(1.-reactive*(dynamicScene?.96:.60))*motionWeight;
 gl_FragColor.rgb=mix(now,max(vec3(0.),radiance(clipped)),weight);
`
