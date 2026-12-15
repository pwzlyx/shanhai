"""离线复核卷三动作和开发组独立实验。只执行下列已约定的只读脚本。"""
import argparse
import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
import subprocess
import sys
import time


ROOT = Path(__file__).resolve().parents[2]
STUDY = 'outputs/Shanhai-X-study.html'


@dataclass(frozen=True)
class Check:
    script: str
    evidence: tuple
    inputs: tuple = ()


# 相对路径即白名单。新脚本须先确认默认调用只读，并约定能判定成功的输出。
GROUPS = {
    'design': (
        Check('design/vol3/check-poses.cjs', ('七个动作各采样 1001 次',),
              ('design/vol3/book/poses.js', 'design/vol3/book/signature.js')),
        Check('design/vol3/geometry.mjs',
              ('V9/V10 初始灰模索引和所引用顶点位置一致', '"meshes": 42', '"triangles": 162876'),
              ('work/v9/Shanhai-IX-src/beast.js', 'work/v10/Shanhai-X-src/beast.js')),
    ),
    'character': (
        Check('work/lab3/character/stride.mjs', ('ZHENG-STRIDE PASS',),
              ('work/lab3/character/model.mjs','work/v10/Shanhai-X-src/beast.js')),
        Check('work/lab3/character/check.mjs', ('ZHENG-LAB PASS',),
              ('work/lab3/character/model.mjs', 'work/lab3/character/raster.mjs',
               'work/lab3/character/palm.mjs', 'work/v10/Shanhai-X-src/beast.js')),
    ),
    'camera': (
        Check('work/lab3/camera/audit.py', ('D>=16: 738 pixels', 'D>=16: 3567 pixels'), (STUDY,)),
        Check('work/lab3/camera/test.cjs', ('CAMERA_LAB_OK 12 views', '36 original JPEGs'),
              (STUDY, 'outputs/Shanhai-Camera-Lab.html')),
    ),
    'environment': (
        Check('work/lab3/environment/shore.mjs',
              ('stone 630420/921600', 'bank 420356/921600', 'title 37152/921600',
               'lock 42238/921600', 'side 44628/921600'), ('work/v10/Shanhai-X-src/ground.js',)),
        Check('work/lab3/environment/verify.mjs', ('SHORE_LAB_OK', '8 pixel masks', '2 plan masks'),
              (STUDY, 'outputs/Shanhai-Shore-Lab.html', 'work/lab3/environment/shore.mjs',
               'work/v10/Shanhai-X-src/ground.js')),
    ),
}


def run(check):
    missing = [p for p in (check.script, *check.inputs) if not (ROOT / p).is_file()]
    if missing:
        return '尚未交付', '缺少 ' + '、'.join(missing), ''
    if (ROOT / check.script).resolve() != ROOT / check.script:
        return '失败', '脚本为重定向路径，未执行', ''
    launcher = [sys.executable, '-B'] if check.script.endswith('.py') else ['node']
    try:
        process = subprocess.run(
            [*launcher, check.script], cwd=ROOT, stdin=subprocess.DEVNULL,
            capture_output=True, encoding='utf-8', errors='replace', timeout=90,
            env=dict(os.environ, NODE_DISABLE_COMPILE_CACHE='1', PYTHONDONTWRITEBYTECODE='1'))
    except subprocess.TimeoutExpired:
        return '失败', '90 秒内未完成', ''
    except OSError as exc:
        return '失败', str(exc), ''
    absent = [value for value in check.evidence if value not in process.stdout]
    log = (process.stdout + '\n' + process.stderr).strip()
    if process.returncode:
        return '失败', f'退出码 {process.returncode}', log
    if absent:
        return '失败', '未找到预期输出 ' + '、'.join(absent), log
    return '通过', '、'.join(check.evidence), log


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('group', nargs='?', default='all', choices=['all', *GROUPS],
                        help='默认检查全部组')
    parser.add_argument('-v', '--verbose', action='store_true', help='同时显示各脚本的原始输出')
    args = parser.parse_args()
    started = time.monotonic()
    counts = {'通过': 0, '尚未交付': 0, '失败': 0}
    selected = [(g, c) for g, checks in GROUPS.items() if args.group in ('all', g) for c in checks]
    print(f'开始离线复核，共 {len(selected)} 项。', flush=True)
    # 限制并行度，按白名单顺序汇报，避免多个子进程的日志交错。
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = pool.map(run, (c for _, c in selected))
        for (group, check), (status, detail, log) in zip(selected, results):
            counts[status] += 1
            print(f'[{group}] {check.script}')
            if log and (args.verbose or status == '失败'):
                print(log)
            print(f'  {status}  {detail}', flush=True)
    elapsed = time.monotonic() - started
    print(f'汇总  通过 {counts["通过"]}  尚未交付 {counts["尚未交付"]}  '
          f'失败 {counts["失败"]}  用时 {elapsed:.2f} 秒')
    return 1 if counts['失败'] or counts['尚未交付'] else 0


if __name__ == '__main__':
    sys.exit(main())
