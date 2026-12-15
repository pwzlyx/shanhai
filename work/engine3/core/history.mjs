// The footprint is a five-sample cross. Geometric rejection and depth-aware
// interpolation still run for every history tap before this filter.
export const filter=`
 vec3 past=opponent(old.rgb/old.a);
 vec3 center=opponent(now),lo=center,hi=center;
 vec3 sum=center,sq=center*center;
 for(int i=0;i<4;i++){
  ivec2 d=i<2?ivec2(i==0?1:-1,0):ivec2(0,i==2?1:-1);
  ivec2 q=clamp(id+d,ivec2(0),ivec2(sizePx)-1);
  vec3 c=opponent(texelFetch(currentRGB,q,0).rgb);
  lo=min(lo,c);hi=max(hi,c);sum+=c;sq+=c*c;
 }
 vec3 mean=sum*.2;
 vec3 sigma=sqrt(max(sq*.2-mean*mean,vec3(0.)));
 vec3 extent=sigma*(dynamicScene?1.52:1.83)+.0001;
 vec3 a=max(lo,mean-extent),b=min(hi,mean+extent);
 vec3 mid=.5*(a+b);
 vec3 outside=abs(past-mid)/max(.5*(b-a),vec3(.0001));
 float rate=max(1.,max(outside.x,max(outside.y,outside.z)));
 vec3 clipped=mid+(past-mid)/rate;
 float motion=smoothstep(.5,32.,length(travel));
 float mismatch=length(past-center)/(.021+.18*max(center.x,mean.x)+1.7*length(sigma));
 float reactive=stationary&&!dynamicScene?0.:smoothstep(.33,1.7,mismatch);
 // Stationary background gets a longer history even while the actor moves.
 // Be conservative when depth taps disagree or luminance changes rapidly.
 float limit=tracked?.69:mix(.74,.34,motion);
 float weight=min(blend,dynamicScene?limit:.875)*old.a;
 weight*=(1.-reactive*(dynamicScene?.96:.60))*(1.-motion*(tracked?.41:.23));
 gl_FragColor.rgb=mix(now,max(vec3(0.),radiance(clipped)),weight);
`
