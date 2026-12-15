"""Verify the source bundle and the Fox regression fixture, without network access."""
import hashlib,json,struct
from pathlib import Path
folder=Path(__file__).resolve().parent
files=(folder/'SHA256SUMS').read_text().splitlines()
assert len(files)==8
for line in files:
    digest,name=line.split('  ',1)
    assert hashlib.sha256((folder/name).read_bytes()).hexdigest()==digest,name
raw=(folder/'Fox/Fox.glb').read_bytes()
magic,version,length,n,tag=struct.unpack_from('<4sIII4s',raw)
assert (magic,version,length,tag)==(b'glTF',2,len(raw),b'JSON')
g=json.loads(raw[20:20+n])
assert len(g['skins'][0]['joints'])==24
assert {c['name'] for c in g['animations']}=={'Walk','Run','Survey'}
for clip in g['animations']:
    times=[g['accessors'][k['input']] for k in clip['samplers']]
    assert len(clip['channels'])==21
    duration=max(t['max'][0] for t in times)-min(t['min'][0] for t in times)
    print(clip['name'],len(clip['channels']),'channels,',round(duration,4),'seconds')
print('8 reference files intact, Fox GLB 2.0, 24 joints')
