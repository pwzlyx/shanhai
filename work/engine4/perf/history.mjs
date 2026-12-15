// Evaluate before any potentially non-uniform return. Tagging the
// checkerboard inside the derivative vector lets a coarse implementation
// identify the row/column it used, without assuming a vendor quad layout.
export const neighbors=`
 vec4 tagged=vec4(now,float((id.x^id.y)&1));
 vec4 quadDx=dFdx(tagged),quadDy=dFdy(tagged);
`
export const filter=`
 vec3 past=opponent(old.rgb/old.a);
 vec3 center=opponent(now),lo=center,hi=center;
 vec3 sum=center,sq=center*center;
 // Two neighbours come from the fragment quad, two from the texture.
 // The sign tag tells us when a coarse derivative used a different
 // row/column. In that case, fall back to the exact missing tap.
 ivec2 hiPx=ivec2(sizePx)-1;
 ivec2 stepPair=ivec2(1)-2*(id&ivec2(1));
 vec3 nearX,nearY;
 if(quadDx.w==float(stepPair.y)&&id.x+stepPair.x<=hiPx.x)
  nearX=now+quadDx.rgb*float(stepPair.x);
 else nearX=texelFetch(currentRGB,min(hiPx,id+ivec2(stepPair.x,0)),0).rgb;
 if(quadDy.w==float(stepPair.x)&&id.y+stepPair.y<=hiPx.y)
  nearY=now+quadDy.rgb*float(stepPair.y);
 else nearY=texelFetch(currentRGB,min(hiPx,id+ivec2(0,stepPair.y)),0).rgb;
 #ifndef HISTORY_HALF
  // Restore exact 8-bit texels after the derivative subtraction/addition.
  nearX=floor(nearX*255.+.5)*(1./255.);
  nearY=floor(nearY*255.+.5)*(1./255.);
 #endif
 vec3 farX=texelFetch(currentRGB,clamp(id-ivec2(stepPair.x,0),ivec2(0),hiPx),0).rgb;
 vec3 farY=texelFetch(currentRGB,clamp(id-ivec2(0,stepPair.y),ivec2(0),hiPx),0).rgb;
 // Retain E3's +x,-x,+y,-y accumulation order. Changing the order can
 // cause cancellation in the second moment of low-contrast regions.
 vec3 x0=opponent(stepPair.x>0?nearX:farX),x1=opponent(stepPair.x>0?farX:nearX);
 vec3 y0=opponent(stepPair.y>0?nearY:farY),y1=opponent(stepPair.y>0?farY:nearY);
 lo=min(lo,min(min(x0,x1),min(y0,y1)));
 hi=max(hi,max(max(x0,x1),max(y0,y1)));
 sum+=x0;sum+=x1;sum+=y0;sum+=y1;
 sq+=x0*x0;sq+=x1*x1;sq+=y0*y0;sq+=y1*y1;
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
