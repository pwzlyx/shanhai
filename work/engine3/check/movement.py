#!/usr/bin/env python3
"""Replay eight uninterrupted 'path' frames per version in independent ANGLE sessions."""
import argparse, hashlib, json, os, statistics, subprocess, sys, tempfile
from pathlib import Path

sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
WORK=HERE.parents[1]
SHARED=WORK/'lab4/check'
DEST=WORK/'desk-test/e3/motion'
COUNT=8

def record(stage,version,mode,dest):
    sys.path.insert(0,str(SHARED))
    import angle
    print('Recording',stage.parent.name,version,mode,flush=True)
    env=dict(os.environ,HDR='1')
    env.pop('COLLECT',None)
    cmd=['node',str(HERE/'movement.mjs'),stage.as_uri(),version,str(COUNT),mode]
    dest.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.qa-',dir=dest) as tmp:
        os.chdir(tmp)
        try:
            Path('gldata.json').write_text(json.dumps([[],angle.defs]))
            Path('shaders.json').write_text('[]')
            subprocess.run(cmd,check=True,env=dict(env,COLLECT='1'))
            angle.compile_programs()
            subprocess.run(cmd,check=True,env=env)
            counters=Path('counters.json')
            report=json.loads(counters.read_bytes())
            frames=report['frames']
            files=[]
            for i,raw in enumerate(angle.replay()):
                name=f'{version}-{i:02}.png'
                Path(name+'.rgba').write_bytes(raw)
                files.append(name)
                frames[i]['file']=name
            assert len(frames)==len(files)==COUNT
            counters.write_text(json.dumps(report))
            subprocess.run(['node',str(HERE/'movement.mjs'),'--pixels'],check=True)
            subprocess.run(['node',str(SHARED/'png.mjs'),'4',*files],check=True)
            report=json.loads(counters.read_bytes())
            report.update(stage=stage.parent.name+'/'+stage.name,device=angle.device,
                          msaa=angle.samples.value,hdr=True,programs=len(angle.programs))
            for f in report['frames']:
                f['sha256']=hashlib.sha256(Path(f['file']).read_bytes()).hexdigest()
            Path('stats.json').write_text(json.dumps(report,indent=2)+'\n')
            for name in [*files,'sheet.png','stats.json']:
                Path(name).replace(dest/name)
        finally:
            os.chdir(HERE)

def inspect(report):
    frames=report['frames']
    config=report['config']
    if 'enhanced' in config:
        assert config['enhanced']==(report['version']=='B'), 'Wrong stage preset'
    assert config['taa'] and not config['auto'], 'Temporal or exposure setting changed'
    assert report['resets'][0]==dict(step=0,before=1,after=0), 'Warmup reset failed'
    assert len(frames)==COUNT
    assert len(set(f['sha256'] for f in frames))==COUNT,'Repeated frame'
    median=statistics.median(f['change']['mad'] for f in frames[1:])
    warnings=[]
    for i,f in enumerate(frames):
        assert f['pixels']['sd']>1, 'Blank frame '+f['file']
        if not i: continue
        delta=f['change']
        if delta['mad']>max(12,median*2.5) or delta['over32']>.40:
            warnings.append((f['file'],'large change'))
        if abs(f['pixels']['mean']-frames[i-1]['pixels']['mean'])>8:
            warnings.append((f['file'],'global brightness jump'))
    return dict(history=[f['history'] for f in frames],medianMAD=median,
                peakMAD=max(f['change']['mad'] for f in frames[1:]),
                medianTorsoMAD=statistics.median(f['torso']['mad'] for f in frames[1:]),
                meanSecond=round(statistics.mean(f['change']['second'] for f in frames[2:]),4),
                review=warnings)

def match(a,b,cold=False):
    for i,(x,y) in enumerate(zip(a['frames'],b['frames'])):
        for key in ('step','ticks','pose','view'):
            assert x[key]==y[key],f'{key} mismatch in frame {i}'
        if cold:
            assert (x['sha256']==y['sha256'])==(i==0),f'Unexpected response to reset in frame {i}'

def paired_sheet(dest,tracks):
    # Keep the originals intact. Each column within a block shows identical simulation time.
    names=[str(dest/v/f['file']) for offset in (0,4) for v in 'AB'
           for f in tracks[v]['frames'][offset:offset+4]]
    with tempfile.TemporaryDirectory(prefix='.pairs-',dir=dest) as tmp:
        subprocess.run(['node',str(SHARED/'png.mjs'),'4',*names],check=True,cwd=tmp)
        (Path(tmp)/'sheet.png').replace(dest/'pairs.png')

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--stage',type=Path,default=HERE.parent/'stage.mjs')
    cli.add_argument('--cold',action='store_true',help='extra paired runs with history reset before each frame')
    cli.add_argument('--worker',choices='AB',help=argparse.SUPPRESS)
    args=cli.parse_args()
    stage=args.stage.resolve()
    if not stage.is_file(): cli.error('Missing stage '+str(stage))
    if not __debug__: cli.error('Assertions required, remove -O')
    baseline=stage==(WORK/'engine2/stage.mjs').resolve()
    dest=DEST/'baseline' if baseline else DEST
    if args.worker:
        mode='cold' if args.cold else 'continuous'
        record(stage,args.worker,mode,dest/(args.worker+'-cold' if args.cold else args.worker))
        return
    tracks={}
    summary={'stage':stage.parent.name+'/'+stage.name,'view':'path','count':COUNT,'pairs':0,'tracks':{}}
    for cold in ([False,True] if args.cold else [False]):
        for v in ('B' if baseline else 'AB'):
            label=v+'-cold' if cold else v
            subprocess.run([sys.executable,'-B',str(Path(__file__).resolve()),'--stage',str(stage),
                            '--worker',v]+(['--cold'] if cold else []),check=True)
            r=tracks[label]=json.loads((dest/label/'stats.json').read_bytes())
            summary['tracks'][label]=inspect(r)
            if cold: match(tracks[v],r,True)
            print(label,summary['tracks'][label],flush=True)
    if not baseline:
        match(tracks['A'],tracks['B'])
        paired_sheet(dest,tracks)
        summary['pairs']=COUNT
        summary['differentPNGs']=[i for i,(a,b) in enumerate(zip(tracks['A']['frames'],tracks['B']['frames']))
                                  if a['sha256']!=b['sha256']]
        assert summary['differentPNGs'], 'No image response to the A/B change'
    (dest/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
    print(json.dumps(summary),dest)

if __name__=='__main__': main()
