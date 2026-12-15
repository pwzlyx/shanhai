"""Check the E4 motion capture against the same E3 run, excluding image bytes."""
from pathlib import Path
import hashlib, json

def motion(frames):
    if len(frames)!=181:
        raise ValueError('Expected frame zero plus 180 rendered frames')
    out=[]
    for i,f in enumerate(frames):
        if f['i']!=i or abs(f['clock']-i/30)>1e-8 or len(f['camera'])!=16:
            raise ValueError(f'Timeline or camera mismatch at frame {i}')
        values=[f['clock'],f['x'],f['z'],*f['camera']]
        out.append([i,f['steps'],f['samples'],*[round(v*1e7) for v in values]])
    return hashlib.sha256(json.dumps(out,separators=(',',':')).encode()).hexdigest()

if __name__=='__main__':
    root=Path(__file__).resolve().parents[2]/'desk-test'
    actual=motion(json.loads((root/'e4-river/movie.json').read_bytes())['frames'])
    expected='5d8261af59e1f56629e6f66074eea70f9f424861053b8b7b76adea0973d549d1'
    if actual!=expected:
        raise ValueError('Trajectory deviates from render 03. Check sampling, input and camera before updating the reference.')
    print('181 states match render 03. Time, position, footfalls, camera and sample count verified.')
