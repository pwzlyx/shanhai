"""Build the offline iteration report from the game capture and source notes."""
import base64
import json
import runpy
import subprocess
from pathlib import Path

here = Path(__file__).resolve().parent
base = here.parents[2]
prev = base / 'work/engine2/research'
note = runpy.run_path(str(prev / 'reader.py'))['note']
output = base / 'outputs'
clip = output / 'Shanhai-Render-III-River.mp4'
destination = output / 'Shanhai-Research-IV.html'


def capture(index):
    data = subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i', str(clip), '-vf',
                                    'select=eq(n\\,' + str(index - 1) + ')', '-frames:v', '1',
                                    '-q:v', '2', '-c:v', 'mjpeg', '-f', 'image2pipe', 'pipe:1'])
    assert data.startswith(b'\xff\xd8')
    return 'data:image/jpeg;base64,' + base64.b64encode(data).decode()


def render():
    page = (here / 'reader.html').read_text()
    styles = (prev / 'reader.html').read_text().split('<style>')[1].split('</style>')[0]
    page = page.replace('{{BASE}}', styles).replace('{{NOTES}}', note(here / 'motion.md'))
    frames = {str(i): capture(i) for i in (1, 15, 69, 118, 160, 180)}
    page = page.replace('{{FRAMES}}', json.dumps(frames))
    assert '{{' not in page and '/Users/' not in page
    for anchor in ('technology', 'quality', 'sources'):
        assert page.count('id="'+anchor+'"') == 1
    destination.write_text(page)
    print(destination.name, destination.stat().st_size, 'bytes')


if __name__ == '__main__':
    render()
