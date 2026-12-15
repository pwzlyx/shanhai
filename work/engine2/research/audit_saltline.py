"""Read source as bytes only. No checkout, imports, evaluation or asset fetches."""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from math import floor, sqrt
from pathlib import Path
from re import search
from subprocess import run
from urllib.parse import quote

REV = "d93290bf1dd5849bd89be5294259fa940c9330cb"
RAW = "https://raw.githubusercontent.com/yiwili/3A-Games/" + REV + "/"
DIGESTS = {
    "README.md": "015e0875c882d18c3266cba579fd8af8604173db55e1867580103ab58994af27",
    "LICENSE": "98d078dd4549a7873ccc9eca4055513e44132aef9a54405b3109d24bae5663ce",
    "saltline/README.md": "7e5def7d7ecd21fc8a03accf79cea4f386a99dad12dc8c16330074b5043b1cda",
    "saltline/index.html": "1366badca0b45f3246c6390fe14a616e6f3c28e4419d3da8d687d6fbd27b07da",
    "saltline/src/game.js": "e2c5eab93a7862e8da036975ccffbb2a437bffe053b92f1162bdbcf46d5c099b",
    "saltline/src/game.pretty.js": "7fb4ebda6243d35947d1fe8872f9cbf122b7a7904a7237de7874a3ddd325af3f",
    "konbini-night-shift/project.godot": "f46340da3c1176073d7ee413829c82c15caa6455f6b543a3129774ab227ecf40",
    "konbini-night-shift/main.gd": "e2f7f6ce49e6890b573862e3c7566254ffbd69dd600fb343f86037345010443e",
    "aedfh/build.gradle": "810642e455fdb283ffe4945d8025604596481dd31792b988a042f1af90df48fd",
    "aedfh/src/main/java/com/aedfh/WorldTerrain.java": "2c3f285e84a19373947171d318f4370115eaa9716ef4cebe2c72a05d63d42eb5",
    "peace-elite/elite-battle-royale.html": "bcd7068826434718e9a1fa430f1db745d4dfa46a1781f0a8feb65c9ad8f79713",
    "gta/gta.html": "ef71eeadba2a51e4131cfb5fd04732374007aa8f207ebba253da37ef5e4a1d71",
    "ys/原神启动.html": "258c252ec0ba36a73330837fd175cc8462bc6b6a58ae1b8d691be5452a1e55ee",
}


def fetch(path):
    result = run(["curl", "-q", "-fsS", "--max-time", "40", "--retry", "1",
                  "--max-filesize", "3000000", RAW + quote(path)], capture_output=True)
    if result.returncode:
        raise SystemExit("读取失败 " + path + "，也可用 --repo 指向相同版本的本地仓库")
    return result.stdout


def dimensions(width, height, cap, scale, cap_first):
    # CSS viewport, DPR 2, high preset. Reformulated from lines 26053–26072.
    limit = sqrt(cap / (width * height * 4))
    factor = min(1, limit) * scale if cap_first else min(scale, limit)
    return "×".join(str(max(16, floor(x * 2 * factor + .5))) for x in (width, height))


def audit(files):
    for path, data in files.items():
        digest = sha256(data).hexdigest()
        if DIGESTS[path] != digest:
            raise SystemExit("内容与锁定版本不符 " + path + " " + digest)
        print(digest[:12], len(data), path)
    html = files["saltline/index.html"]
    bundle = files["saltline/src/game.js"]
    if html.count(bundle) != 1:
        raise SystemExit("单文件包与拆分版正文不一致")
    source = files["saltline/src/game.pretty.js"].decode("utf-8")
    print("game.js 起始字节（从 0 开始）", html.find(bundle), "可读版行数", len(source.splitlines()))
    caps = search(r'low: (\de\d),\s*medium: (\d+e\d),\s*high: (\d+e\d),\s*ultra: (\d+e\d)', source)
    if not caps:
        raise SystemExit("未定位画质上限")
    print("四档像素上限", [int(float(x)) for x in caps.groups()])
    cap = float(caps[3])
    for w, h in ((1920, 1080), (1280, 720)):
        for alternative in (False, True):
            print(w, h, "先封顶" if alternative else "原顺序",
                  [dimensions(w, h, cap, s / 10, alternative) for s in range(10, 5, -1)])
    print("原粗糙度 0.2、法线平均长度 1.0/0.9/0.8 的公式例值",
          [round(sqrt(.2 ** 2 + .6 * (1 - length)), 3) for length in (1, .9, .8)])


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--online", action="store_true", help="只读固定提交的公开源文本，需 curl")
    mode.add_argument("--repo", type=Path, help="固定提交的本地仓库目录")
    args = parser.parse_args()
    reader = fetch if args.online else lambda path: (args.repo / path).read_bytes()
    with ThreadPoolExecutor(max_workers=4) as pool:
        audit(dict(zip(DIGESTS, pool.map(reader, DIGESTS))))
