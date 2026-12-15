"""Package the existing JPEGs byte-for-byte, with no capture or transcoding."""
from pathlib import Path
import json
from audit import REGIONS

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'outputs'
source = (OUT / 'Shanhai-X-study.html').read_text(encoding='utf8')
rows = json.JSONDecoder().raw_decode(source.split('const shots=',1)[1])[0]
shots = {row[-1]: row[2:5] for row in rows}
if len(shots) != 12 or not all(len(v) == 3 for v in shots.values()):
    raise ValueError("Unexpected study image set")
page = (HERE / 'camera.tpl').read_text(encoding='utf8')
page = page.replace('/*REGIONS*/', json.dumps(REGIONS)).replace('/*SHOTS*/', json.dumps(shots))
(OUT / 'Shanhai-Camera-Lab.html').write_text(page, encoding='utf8')
print('12 views, 36 original JPEGs. Run node work/lab3/camera/test.cjs to verify.')
