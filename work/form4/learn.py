"""Fit an even, signed implicit torso field to registered art and section statistics.
Needs NumPy, no pretrained weights or image generation. Run after trace.mjs.
A positive score is exterior. The score is not a metric distance.
"""
from pathlib import Path
import json,numpy as np
root=Path(__file__).resolve().parent
art=json.loads((root/'traces.json').read_text())
data=json.loads((root/'prior/summary.json').read_text())
def station(name,key):
    b,s=[data[k][name][key][1] for k in ['big','small']]
    return .80*b+.20*s
def smooth(x,s,values):
    # Preserve long slope and peak, suppress hair tips that cross the paper mask.
    g=np.exp(-.5*((values[:,0]-x)/s)**2)
    return g@values[:,1]/g.sum()
upper=np.array([[x,top] for x,top,*_ in art['spine']])
lower=np.array([[x,b] for x,a,b,*_ in art['spine'] if 490<=x<=606 and 282<b<342])
frontal=np.array([[y,max(xs)-min(xs)] for y,*xs in art['front'] if xs and 560<=y<826])
span=np.percentile(frontal[:,1],92)/164-.07
# Register at the scapular apex. In other regions the back is observed
# but much of the underside is occluded by the far arm or by the thigh.
peak=upper[np.argmin([smooth(x,14,upper) for x,_ in upper]),0]
def contour(z):
    px=peak+(1.12-z)*149
    top=(476-smooth(px,12,upper))/150-.081
    low=(476-smooth(px,12,lower))/150+.119
    lo=np.interp(z,[-2.24,-1.68,-.91,-.51,.32,.72,1.25,1.9,2.22],
                      [1.52,1.41,1.438,1.354,1.131,1.096,1.119,1.216,1.331])
    visible=np.interp(px,[448,502,590,638],[0,1,1,0])
    low=lo*(1-visible)+low*visible
    if z>1.36: top-=.073*(z-1.36)
    def at(key):
        return np.interp(z,[-.975,-.19,.62],[station(k,key) for k in ['waist','belly','chest']])
    # The larger projected width includes bony landmarks on the girdles.
    w=at('aspect')*(top-low)
    shoulder=np.exp(-((z-1.24)/.565)**2)
    pelvis=np.exp(-((z+1.63)/.585)**2)
    w=w*(1-shoulder-pelvis)+span*shoulder+.939*span*pelvis
    w+=.09*np.exp(-((z-2.1)/.36)**2)
    return [low,top,w/2,at('peak'),at('lower'),at('upper'),shoulder]
def samples(z):
    b,t,r,mid,low,hi,shoulder=contour(z)
    h=np.linspace(-.085,1.085,40)
    y=b+(t-b)*h
    # Fit a signed squared half-width. At the two skin boundaries
    # the radial term goes to zero, outside them it changes sign.
    frac=np.interp(h,[.25,mid,.75],[low**2/.75,1/(4*mid*(1-mid)),hi**2/.75])
    broad=4*h*(1-h)*frac
    front=np.array([smooth(970-164*q,11,frontal) for q in y])/164-.077
    wt=shoulder*np.clip(4*h*(1-h),0,1)**2*.39
    radial=(1-wt)*broad*r*r+wt*(front*.5)**2
    return np.stack([np.full_like(y,z),y-1.85,radial],1)
rows=np.stack([samples(x) for x in np.linspace(-2.18,2.18,113)])
held=np.arange(113)%6==3
train=rows[~held].reshape(-1,3)
test=rows[held].reshape(-1,3)
# F(x,y,z) = x² - MLP(z,y). Hidden sine features, trained frequency,
# phase and output weights. Optimise with Adam then refit the last layer.
rng=np.random.default_rng(3509)
n=96
W=rng.normal(0,1,(3,n))*np.array([[4.8],[5.4],[1.]])
W[2]=rng.uniform(-np.pi,np.pi,n)
def features(R):
    return np.column_stack([R[:,:2],np.ones(len(R))])
X=features(train)
y=train[:,2]
def project():
    H=np.sin(X@W)
    return np.linalg.solve(H.T@H+.0007*np.eye(n),H.T@y)
A=project()
M=np.zeros((4,n))
V=M.copy()
for i in range(1,381):
    batch=rng.integers(0,len(X),288)
    x=X[batch]
    phase=x@W
    h=np.sin(phase)
    e=(h@A-y[batch])/len(x)
    g=np.vstack((x.T@(np.cos(phase)*(e[:,None]*A)),e@h))
    M=.9*M+.1*g
    V=.995*V+.005*g*g
    delta=(M/(1-.9**i))/(np.sqrt(V/(1-.995**i))+1.e-8)
    lr=.0027*(1-i/400)
    W-=lr*delta[:3]
    A-=.065*lr*delta[3]
    if i%95==0:A=project()
def report(R):
    y=R[:,2]
    pred=np.sin(features(R)@W)@A
    ok=y>.01
    residual=np.abs(np.sqrt(np.maximum(0,pred[ok]))-np.sqrt(y[ok]))*1000
    return dict(n=len(R),valid=len(residual),maeMM=round(float(np.mean(residual)),3),
                p95MM=round(float(np.percentile(residual,95)),3))
stats=dict(hidden=n,train=report(train),interleaved=report(test),scapulaPx=int(peak),
           spanM=round(float(span),6))
print(stats)
out=dict(meta=stats,units=np.round(np.vstack((W,A)).T,9).tolist())
(root/'network.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
