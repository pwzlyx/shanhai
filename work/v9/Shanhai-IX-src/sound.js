// All material is generated locally. Sound cues are timed on the Web Audio clock.
export function makeSound() {
  let ctx, master, fx, score, air, hall, muted=false, mode='intro', beatAt=0, step=0, timer;
  const cues=new Map(), last=Object.create(null);
  const {sin,cos,PI,exp,min,max,abs,pow,tanh}=Math, tau=PI*2, rate=32000;
  const random=Math.random,rand=(a,b)=>a+(b-a)*random();
  const curve=(p,v,t,tau=.03)=>p.setTargetAtTime(v,t,tau);
  function bus(to,vol=1){
    const node=ctx.createGain();
    node.gain.value=vol;
    node.connect(to);
    return node;
  }
  function pan(to,x){
    if(!x||!ctx.createStereoPanner)return to;
    const p=ctx.createStereoPanner(); p.pan.value=x;p.connect(to);return p;
  }
  // Short reusable, peak-normalised sample layers. All variations play from this bank.
  function bake(name,seconds,render){
    const len=Math.ceil(seconds*rate), buf=ctx.createBuffer(1,len,rate);
    const a=buf.getChannelData(0); let peak=.001;
    for(let i=0;i<len;i++){
      const sample=render(i/rate,i/len)*min(1,i/18,(len-i)/400);
      a[i]=sample;peak=max(peak,abs(sample));
    }
    for(let i=0;i<len;i++)a[i]/=peak;
    cues.set(name,buf);
  }
  // Damped resonant cavities model the throat, wood, hide, struck stone and iron.
  function body(f,bw){
    const r=exp(-PI*bw/rate),b=2*r*cos(tau*f/rate),c=r*r,h=(1-r);
    let y1=0,y2=0,prev=0,prev2=0;
    return x=>{
      const y=b*y1-c*y2+h*(x-prev2);
      y2=y1;y1=y;prev2=prev;prev=x;return y;
    };
  }
  function beast(name,d,short){
    const chest=body(122,69), low=body(301,107),snout=body(677,185),
          fang=body(1314,364),air=body(3020,1420),throat=body(182,54);
    let phase=0,shake=0,dry=0,turb=0;
    bake(name,d,(t,u)=>{
      const noise=rand(-1,1);
      shake=.986*shake+.014*noise;turb=.998*turb+.002*noise;
      // Two separate pulses of turbulent exhalation, with a worn rasp on the way down.
      const open=short?sin(PI*u**1.25):min(1,exp(-abs(t-.268)*3.3)+.86*exp(-abs(t-.782)*3.63));
      const snarl=sin(t*121+4*sin(t*18)+shake*8);
      const hz=(short?33:39)+open*(short?21:79)+shake*128+sin(t*27)*6+sin(phase*.2)*3;
      phase+=tau*max(22,hz)/rate;
      const glottis=tanh((sin(phase)+.34*sin(phase*1.993)+.25*sin(phase*.5))*2.3);
      dry=.84*dry+.16*noise;
      const rasp=glottis*(.73+snarl*.38+11*turb)+.26*sin(phase*.508)+dry*2.69+noise*.29;
      const raw=.84*chest(rasp)+.75*throat(rasp)+1.04*low(rasp)+
        (.37+open*.92)*snout(rasp)+.79*fang(rasp)+.33*air((.5+.35*glottis)*noise);
      const env=short?min(t/.095,(d-t)/.15,1)*(.17+open*.83):min(1,t/.164,(d-t)/.61)*(.19+.85*open);
      return env*(.93*tanh(1.16*raw)+.156*sin(phase*.511))*(.91+.19*snarl);
    });
  }
  function instruments(){
    // Two slightly detuned bowed strings with unsteady bow friction and a wooden body.
    const wood=body(282,41), bridge=body(1214,301);
    let phase=0,slip=0;
    bake('bow',4.1,(t,u)=>{
      const noise=rand(-1,1);slip=slip*.994+noise*.006;
      const glide=1-.041*exp(-t*15)+.0035*sin(t*31.7)*min(1,t*3);
      phase+=tau*146.832*glide*(1+slip*.018)/rate;
      const vib=phase+slip*.129;
      const saw=sin(vib)+sin(vib*2)*.46+sin(3*vib)*.34+sin(4*vib)*.18+
        .115*sin(5*vib)+.083*sin(6*vib)+.069*sin(8*vib);
      const secondary=sin(phase*.994)+.22*sin(2*phase*.994);
      const x=.47*saw+.3*secondary+.33*wood(saw)+.5*bridge(noise*.28+saw*.26);
      return x*min(1,t/.49,(4.1-t)/1.36)*(.79+.08*sin(5*t)+.06*sin(11*t)+.16*slip);
    });
    bake('qin',2.6,(t)=>{
      const x=tau*146.832*(t+.00042*(1-exp(-t*31)));
      return min(1,t*380)*(.95*sin(x)*exp(-2.07*t)+.47*sin(2.001*x)*exp(-2.82*t)
        -.25*sin(4.008*x)*exp(-4*t)-.17*sin(5.013*x)*exp(-5.3*t)
        +.11*sin(7.03*x)*exp(-7.87*t)+rand(-.32,.32)*exp(-113*t));
    });
    const shell=body(146,44),rim=body(381,64);
    bake('drum',1.18,t=>{
      const phase=tau*(57*t+1.1*(1-exp(-t*46))+.3*(1-exp(-t*5)));
      const leather=rand(-1,1)*exp(-t*35);
      return (.97*sin(phase)+.48*sin(phase*1.549)+.21*sin(phase*2.973)*exp(-t*6))*exp(-t*5.48)
        +.3*leather+shell(leather)*2+rim(leather);
    });
  }
  function materials(){
    const grain=body(2870,2300),mud=body(481,350),sole=body(118,88);
    let grit=0;
    bake('step',.343,t=>{
      if(random()<.004)grit=rand(.22,1);
      grit*=.984;
      const x=rand(-1,1),hit=x*(exp(-t*31)+.63*exp(-abs(t-.058)*51));
      return .72*grain(hit)*(.18+grit)+mud(hit)*1.16+sole(hit)*3.6
        +sin(tau*(94*t+.48*(1-exp(-40*t))))*.49*exp(-33*t);
    });
    const surface=body(1940,1340),bottom=body(317,230)
    bake('waterstep',.39,t=>{
      const splash=rand(-1,1)*(exp(-38*t)+.48*exp(-12*t)*(.6+.4*cos(41*t)));
      const trail=max(0,t-.04);
      return .95*surface(splash)+1.19*bottom(splash)
        +.082*sin(tau*(355*trail+978*trail*trail))*exp(-21*trail)
        +.042*sin(tau*(912*trail+711*trail*trail))*exp(-17*trail)
    });
    const bright=body(3460,870),hollow=body(507,170),soft=body(1030,850);
    bake('scraping',.503,(t,u)=>{
      const x=rand(-1,1)*(.6+.3*sin(t*153+sin(t*339))+.21*sin(t*401));
      return (bright(x)+.77*soft(x)+.8*hollow(x))*sin(PI*u**.6)*(1-.5*u);
    });
    const edge=body(1193,34),clack=body(512,67),bone=body(330,187);
    bake('crack',.67,t=>{
      const x=rand(-1,1),y=x*(exp(-113*t)+.47*exp(-154*abs(t-.027))+.26*exp(-92*abs(t-.049)));
      return y*.66+clack(y)*3.4+edge(y)*2+bone(x)*exp(-t*16)*3.4+
        .71*sin(tau*(104*t+1.2*(1-exp(-t*65))))*exp(-t*23);
    });
    const strike=body(2658,683);
    bake('iron',1.03,t=>{
      const x=tau*t;
      return strike(rand(-1,1))*exp(-t*62)*1.73+
        .42*sin(422*x)*exp(-14*t)+.37*sin(955*x)*exp(-7*t)+
        .23*sin(1612*x)*exp(-16*t)+.18*sin(2491*x)*exp(-8*t)+
        .158*sin(2497*x)*exp(-8.7*t)+.17*sin(4370*x)*exp(-26*t);
    });
    let lo=0,hi=0,sub=0;
    bake('air',.61,(t,u)=>{
      const x=rand(-1,1),speed=sin(PI*u**1.71);
      lo+=.044*(x-lo);sub+=.008*(lo-sub);
      hi+=(.065+speed*.21)*(x-hi);
      return ((hi-lo)*.56+lo*.81+sub*2.65+.084*sin(tau*(232*t-133*t*t)))*speed**2.4;
    });
    beast('growl',.795,true);beast('roar',1.843,false);instruments();
  }
  function sample(out,name,t,g,ratio=1,side=0){
    const src=ctx.createBufferSource();
    src.buffer=cues.get(name);
    src.playbackRate.value=ratio;
    src.connect(bus(pan(out,side),g));src.start(t);
  }
  function rush(to,t,f,end,d,v,a=.007,q=.76){
    const src=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=bus(to,0);
    src.buffer=cues.get('wind');
    b.type='bandpass';b.Q.value=q;
    b.frequency.setValueAtTime(f,t);b.frequency.exponentialRampToValueAtTime(end,t+d*.9);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);
    g.gain.exponentialRampToValueAtTime(.00001,t+d);
    src.connect(b);b.connect(g);src.start(t,rand(0,1),d+.003);
  }
  function start(){
    if(ctx){if(ctx.state!=='running')ctx.resume().catch(()=>{});return}
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return;
    try{ctx=new AC({latencyHint:'interactive'})}catch{return}
    master=bus(ctx.destination,0);
    const comp=ctx.createDynamicsCompressor();
    comp.threshold.value=-13;comp.knee.value=9;comp.ratio.value=8;
    comp.attack.value=.002;comp.release.value=.184;comp.connect(master);
    // Late reflections from stone, with an early stereo echo from opposite shores.
    hall=ctx.createConvolver();
    const room=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*1.48),ctx.sampleRate);
    for(let c=0;c<2;c++){
      const chan=room.getChannelData(c);let v=0;
      for(let i=0;i<chan.length;i++){
        const t=i/ctx.sampleRate;v=.69*v+.31*rand(-1,1);
        chan[i]=t<.034?0:v*exp(-3.91*t);
      }
      chan[Math.round((.065+c*.039)*ctx.sampleRate)]=1;
    }
    hall.buffer=room;hall.connect(bus(comp,.41));
    fx=bus(comp,.91);fx.connect(bus(hall,.45));air=bus(comp,0);
    bake('wind',4.531,()=>rand(-1,1));materials();
    // Independent noise offsets, cutoffs and rates for wind, foliage and waterfall.
    for(const [freq,q,volume,rateLfo,depth,side] of [[405,.86,.053,.103,219,-.66],[167,.67,.084,.061,71,.42],[2510,.37,.019,.033,195,.29],[6130,.82,.006,.17,1410,-.5]]){
      const src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),lfo=ctx.createOscillator();
      src.buffer=cues.get('wind');src.loop=true;src.playbackRate.value=rand(.8,1.22);
      f.type='bandpass';f.Q.value=q;f.frequency.value=freq;
      lfo.frequency.value=rateLfo;lfo.connect(bus(f.frequency,depth));lfo.start();
      src.connect(f);f.connect(bus(pan(air,side),volume));src.start(0,rand(0,2));
    }
    ctx.resume().catch(()=>{});change();
  }
  const pitch=n=>2**(n/12);
  function beat(t,j){
    const hot=mode==='rage',fight=hot||mode==='fight',i=j%16;
    const bass=[0,0,5,3,0,-2,-5,0][(j>>4)%8];
    if(!i)sample(score,'bow',t,.129,pitch(bass-12),-.32);
    if(i===6)sample(score,'bow',t,.069,pitch([7,5,3,0,7,10,5,0][(j>>4)%8]),.36);
    if(!fight){
      if(i===0||i===9||i===11)sample(score,'qin',t,i===0?.186:.125,pitch(i===0?bass:[3,7,12,10][(j>>3)%4]+(i===11?5:0)),i===11?.38:-.49);
      return;
    }
    const strikes=hot?[1,0,.42,.34,.6,0,.75,0,.93,0,.46,.6,0,.48,.64,.33]:[1,0,0,.39,.59,0,0,0,.8,0,.36,0,.5,0,0,.33];
    if(strikes[i])sample(score,'drum',t+rand(0,.007),.297*strikes[i],(i%4?1.33:.94)*rand(.98,1.02),i%4?-.31:.18);
    if(i===0||i===3||i===6||i===10||i===13||(hot&&i%2))
      sample(score,'qin',t,.122,pitch([0,7,5,7,0,10,12,7][(i+Math.floor(j/16)*3)%8]),-.31);
    if(j%32===0)rush(score,t,4200,660,.89,.042,.043);
  }
  function tick(){
    if(!ctx||ctx.state!=='running'||mode==='quiet'||mode==='pause'||muted)return;
    const now=ctx.currentTime,d=mode==='rage'?.185:mode==='fight'?.243:.355;
    if(beatAt<now-.02)beatAt=now+.025;
    while(beatAt<now+.22){beat(beatAt,step++);beatAt+=d}
  }
  function change(){
    if(!ctx)return;
    const t=ctx.currentTime;
    curve(master.gain,muted||mode==='pause'?0:.76,t,.016);
    curve(air.gain,mode==='intro'?1:.81,t,.44);
    clearInterval(timer);
    if(score){
      const prev=score;curve(prev.gain,0,t,.059);
      setTimeout(()=>prev.disconnect(),600);
    }
    score=bus(fx,0);score.connect(bus(hall,.69));curve(score.gain,.67,t,.27);
    if(!muted&&mode!=='pause'&&mode!=='quiet'){
      step=0;beatAt=t+.042;tick();timer=setInterval(tick,68);
    }
  }
  function music(m){if(mode!==m){mode=m;change()}}
  function mute(m){if(muted!==!!m){muted=!!m;change()}}
  function play(name,amount=1){
    if(!ctx||muted||mode==='pause'||!Number.isFinite(amount))return;
    const t=ctx.currentTime+.004,v=min(1.5,max(.05,amount));
    const limit=({step:.14,splash:.142,charge:.78,roar:.93,telegraph:.49,stage:.19,scrape:.21})[name]||.043;
    if(t-last[name]<limit)return;
    last[name]=t;
    const out=bus(fx,v);
    const S=(n,g,p=1,delay=0,x=0)=>sample(out,n,t+delay,g,p,x);
    const grit=(k=1,d=.04)=>{
      for(let i=0;i<3;i++)S('step',rand(.06,.136)*k,rand(1.22,2.11),d+.082*i+rand(0,.047),rand(-.57,.57));
    };
    const weight=k=>{S('drum',.52*k,.82,.008);S('crack',.54*k,rand(.71,.9));rush(out,t,357,86,.51,.46*k)};
    switch(name){
      case 'ui':S('step',.21,1.87);S('qin',.14,.76,.023);break;
      case 'swing':case 'heavy':{
        const h=name==='heavy';
        S('scraping',.13,h?1.48:1.78);
        S('air',h?.74:.54,h?.86:.96,h?.087:.036,-.24);
        S('air',h?.31:.26,h?1.12:1.19,h?.174:.101,.29);
        if(h)rush(out,t,524,109,.62,.39,.34);
        break;
      }
      case 'hit':case 'crit':{
        const k=name==='crit'?1:.75;weight(k);
        S('iron',.19*k,rand(.72,.88),.012);
        S('crack',.35*k,1.42,.017,-.21);
        if(name==='crit'){S('growl',.26,1.18,.075,.18);S('drum',.19,1.16,.063);grit(.68)}
        break;
      }
      case 'miss':S('step',.28,.74);S('scraping',.16,.8,.028);grit(.69);break;
      case 'charge':rush(out,t,104,468,.9,.18,.39,1.6);S('scraping',.09,.79);break;
      case 'stage':S('iron',.097,.57);S('drum',.182,1.15);break;
      case 'dodge':S('air',.26,1.63);S('scraping',.15,.91,.035);S('step',.22,.92,.197);break;
      case 'perfect':S('iron',.16,.8);rush(out,t,2700,152,.65,.23,.022);break;
      case 'hurt':weight(.73);S('iron',.16,.61,.054);grit();break;
      case 'heal':S('step',.09,1.5);rush(out,t,1470,209,.4,.092,.07);S('qin',.074,1.33,.09);break;
      case 'waterstep':S('step',.14,rand(.81,.99));S('waterstep',.24,rand(.88,1.16),.006,rand(-.29,.29));break;
      case 'step':S('step',.24,rand(.91,1.15),0,rand(-.22,.22));break;
      case 'splash':S('step',.42,rand(.57,.76));S('drum',.27,.71);grit(.76);break;
      case 'stun':weight(.96);S('growl',.34,.75,.019);grit(1.42);break;
      case 'roar':S('roar',.76,rand(.91,1.01));S('drum',.26,.72,.194);break;
      case 'telegraph':S('growl',.58,rand(.83,1.12));S('crack',.133,.46,.028);break;
      case 'slam':weight(1.07);S('step',.31,.58,.047);grit(1.2);break;
      case 'block':weight(.67);S('iron',.4,.84);S('scraping',.26,.79,.049);break;
      case 'guardbreak':weight(.95);S('iron',.36,.61);grit(1.26);break;
      case 'parry':weight(.74);S('iron',.56,1.08);S('iron',.24,.64,.023);break;
      case 'sheathe':S('scraping',.25,.96);S('iron',.2,.62,.29);S('step',.18,1.14,.305);break;
      case 'horn':S('crack',.62,1.38);S('crack',.43,1.84,.039);S('iron',.23,.52,.066);grit(1.15);break;
      case 'brace':S('drum',.32,1.24);S('step',.36,.86);S('air',.22,1.99);break;
      case 'scrape':S('scraping',.21,rand(.82,1.18));S('iron',.08,.64);break;
      case 'win':case 'lose':{
        const win=name==='win';
        S('drum',.44,.81);S('bow',.16,.5);S('bow',.105,win?1.5:1.2,.55,.36);
        (win?[0,7,12,19]:[7,3,0,-12]).forEach((n,i)=>S('qin',.22,pitch(n),.18+.32*i,i%2?.28:-.28));
      }
    }
  }
  return {start,play,mute,music};
}
