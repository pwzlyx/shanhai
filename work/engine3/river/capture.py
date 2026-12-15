#!/usr/bin/env python3
"""Record and encode the six-second river route without UI, retiming or interpolation."""
from pathlib import Path
import hashlib, json, os, subprocess, sys, tempfile, time
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
work=here.parents[1]
scratch=work/'desk-test/e3-river'
out=work.parent/'outputs/Shanhai-Render-III-River.mp4'
scratch.mkdir(parents=True,exist_ok=True)
out.parent.mkdir(exist_ok=True)
if not __debug__: raise RuntimeError('Run with assertions enabled')
start=time.monotonic()
samples=(1,15,69,118,160,180)
def log(*args):
    print(round(time.monotonic()-start,2),'s',*args,flush=True)

def probe_movie(movie):
    probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_streams','-of','json',str(movie)]))
    assert len(probe['streams'])==1
    stream=probe['streams'][0]
    assert stream['nb_read_frames']=='180' and stream['avg_frame_rate']=='30/1' and float(stream['duration'])==6
    assert (stream['width'],stream['height'],stream['codec_name'],stream['pix_fmt'])==(1280,720,'h264','yuv420p')
    assert stream['color_space']=='bt709' and stream['color_range']=='tv'
    return stream

def verify(movie):
    # Decode selected frames by frame number, not approximate keyframe seek.
    # Compare with lossless readbacks before compression, both upright and
    # reflected vertically. A flipped encode must fail this check.
    w,h=1280,720
    raw=['-an','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgb24','pipe:1']
    select='+'.join(f'eq(n,{i-1})' for i in samples)
    decoded=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(movie),
        '-vf',f"select='{select}'",*raw])
    stride=w*h*3
    assert len(decoded)==stride*len(samples)
    result=[]
    for j,i in enumerate(samples):
        frame=decoded[j*stride:(j+1)*stride]
        source=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(scratch/f'gl-{i}.png'),*raw])
        assert len(source)==stride
        bias=[(sum(frame[k::3])-sum(source[k::3]))/(w*h) for k in range(3)]
        upright=flipped=count=0
        for y in range(0,h,7):
            for x in range(0,w*3,21):
                p=y*w*3+x
                q=(h-1-y)*w*3+x
                for k in range(3):
                    upright+=abs(frame[p+k]-source[p+k])
                    flipped+=abs(frame[p+k]-source[q+k])
                    count+=1
        assert max(map(abs,bias))<5 and upright<.5*flipped and upright/count<10,(i,bias,upright/count,flipped/count)
        result.append(dict(i=i,meanRGBShift=bias,mae=upright/count,flippedMAE=flipped/count))
    (scratch/'video-check.json').write_text(json.dumps(result,indent=2))
    log('Verified',len(result),'decoded frames, max absolute channel bias',
        round(max(abs(v) for f in result for v in f['meanRGBShift']),3),'max RGB MAE',
        round(max(f['mae'] for f in result),3))

def record():
    sys.path.insert(0,str(work/'lab4/check'))
    import angle
    Path('gldata.json').write_text(json.dumps([[],angle.defs]))
    Path('shaders.json').write_text('[]')
    env=dict(os.environ,HDR='1')
    env.pop('COLLECT',None)
    cmd=['node',str(here/'capture.mjs')]
    log('Collecting E3 shaders')
    subprocess.run(cmd,check=True,env=dict(env,COLLECT='1'))
    angle.compile_programs()
    log('Capturing fixed 30 Hz command stream')
    subprocess.run(cmd,check=True,env=env)
    info=json.loads(Path('movie.json').read_bytes())
    assert len(info['frames'])==181
    log('Begin 180-frame ANGLE replay',angle.device,info['config'])
    # GL stores row zero at the bottom. The only spatial operation is
    # vflip, followed by the H.264 limited-range BT.709 pixel conversion.
    movie=Path('river.mp4')
    cmd=['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba',
         '-video_size','1280x720','-framerate','30','-i','pipe:0','-an',
         '-vf','vflip,scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
         '-c:v','libx264','-preset','fast','-threads','3','-crf','15',
         '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
         '-movflags','+faststart',str(movie)]
    hashes=set()
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as enc:
        try:
            for i,raw in enumerate(angle.replay()):
                if i==0: continue
                assert len(raw)==1280*720*4
                digest=hashlib.sha256(raw).hexdigest()
                assert digest not in hashes,'Repeated raster frame '+str(i)
                hashes.add(digest)
                info['frames'][i]['sha256']=digest
                enc.stdin.write(raw)
                if i in samples:
                    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba',
                        '-video_size','1280x720','-i','pipe:0','-vf','vflip','-frames:v','1',str(scratch/f'gl-{i}.png')],input=raw,check=True)
                if i in (1,2,5) or i%10==0:log('Rendered',i,'/180')
        finally:
            enc.stdin.close()
    if enc.returncode: raise RuntimeError('H.264 encode failed')
    assert len(hashes)==180
    stream=probe_movie(movie)
    verify(movie)
    info.update(stream=stream,device=angle.device,programs=len(angle.programs))
    (scratch/'movie.json').write_text(json.dumps(info,indent=2))
    movie.replace(out)
    log(out,out.stat().st_size,'bytes')

if __name__=='__main__':
    if sys.argv[1:]==['--verify']:
        probe_movie(out)
        verify(out)
    elif not sys.argv[1:]:
        with tempfile.TemporaryDirectory(prefix='angle-',dir=scratch) as folder:
            os.chdir(folder)
            try: record()
            finally: os.chdir(here)
    else:
        raise SystemExit('Usage: capture.py [--verify]')
