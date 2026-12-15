"""HTTP integration tests on a random loopback port, always with a private review directory.

Run from the project root using python3 -B -m unittest workbench.test_server
"""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from http.client import HTTPConnection
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from threading import Thread, Barrier
import unittest
from urllib.parse import urlsplit

if __package__:
    from .server import Desk, identity
else:
    from server import Desk, identity

ROOT = Path(__file__).resolve().parents[1]
V9_STUDY = {
    "lock": "交锋", "beast": "狰", "front": "正面", "back": "背面", "side": "侧跑",
    "hold": "持剑", "attack": "出招", "bank": "断岸", "title": "山门",
}


@contextmanager
def running(root, data):
    with Desk(0, root, data) as desk:
        thread = Thread(target=desk.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
        thread.start()
        try:
            yield desk
        finally:
            desk.shutdown()
            thread.join(timeout=3)


class ServerTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name).resolve()
        self.data = base / "专用测试评价"
        self.root = base / "测试项目"
        self.out = self.root / "outputs"
        self.submissions = self.root / "workbench/submissions"
        self.design = self.root / "design"
        for folder in (self.out, self.submissions, self.design):
            folder.mkdir(parents=True)
        self.cover = self.design / "封面 图.png"
        self.cover.write_bytes(b"fixture image")
        self.build("VIII", 8)
        self.build("IX", 9)

    def build(self, label, number, date="2026-12-15", submit=True):
        file = self.out / ("Shanhai-" + label + ".html")
        file.write_text("<body>V%d</body>" % number, encoding="utf-8")
        if submit:
            item = dict(id="v%d-hunter" % number, role="character", slot="hunter",
                        title="测试", version="V%d" % number, summary="测试模型", ask="看清楚了吗？",
                        cover="design/" + self.cover.name,
                        links=[dict(label="试玩", path="outputs/" + file.name)])
            (self.submissions / (date + "-v%d.json" % number)).write_text(
                json.dumps([item], ensure_ascii=False), encoding="utf-8")
        return file

    def request(self, desk, url, method="GET", headers=None, body=None, expected=200):
        conn = HTTPConnection("127.0.0.1", desk.server_port, timeout=10)
        try:
            # Browsers do not transmit the fragment to an HTTP server.
            conn.request(method, url.partition("#")[0], headers=headers or {}, body=body)
            response = conn.getresponse()
            data = response.read()
            self.assertEqual(response.status, expected, (url, response.status, data[:120]))
            if method == "HEAD":
                self.assertEqual(data, b"")
            else:
                self.assertEqual(int(response.getheader("Content-Length")), len(data))
            return data, response.headers
        finally:
            conn.close()

    def state(self, desk):
        data, headers = self.request(desk, "/api/state")
        self.assertEqual(headers["Cache-Control"], "no-store")
        return json.loads(data)

    def post(self, desk, url, fields, expected=200, headers=None, token=None):
        h = {"Origin": desk.url, "X-Desk-Token": token if token is not None else self.state(desk)["token"],
             "Content-Type": "application/json; charset=utf-8"}
        h.update(headers or {})
        body = fields if isinstance(fields, bytes) else json.dumps(fields, ensure_ascii=False).encode("utf-8")
        return json.loads(self.request(desk, url, "POST", h, body, expected)[0])

    @staticmethod
    def review(**kwargs):
        return dict(dict(itemId="v9-hunter", version="V9", revision=0, rating=4, verdict="revise",
                         priority="P1", text="改进肩线，近看与远看都要自然。", carry=True), **kwargs)

    def test_real_catalog_and_play_links(self):
        # Read only project submissions and published artifacts. All feedback is in self.data.
        with running(ROOT, self.data) as desk:
            self.assertEqual(desk.server_address[0], "127.0.0.1")
            health = json.loads(self.request(desk, "/health")[0])
            self.assertEqual(health, {"app": "shanhai-desk", "project": identity(ROOT)})
            state = self.state(desk)
            self.assertEqual((state["revision"], state["reviews"]), (0, []))
            self.assertTrue(state["token"])
            versions = [b["number"] for b in state["builds"]]
            self.assertEqual(versions, sorted(set(versions), reverse=True))
            self.assertTrue({8, 9}.issubset(versions))
            self.assertTrue(set(state["roles"]).issubset({i["role"] for i in state["items"]}))
            for b in state["builds"]:
                data, headers = self.request(desk, b["play"], "HEAD")
                self.assertEqual(headers.get_content_type(), "text/html")
                self.assertGreater(int(headers["Content-Length"]), 0)
            v9 = next(b for b in state["builds"] if b["number"] == 9)
            for attr, mime in [("source", "application/zip"), ("report", "text/html"),
                               ("manual", "text/html"), ("video", "video/mp4")]:
                _, headers = self.request(desk, v9[attr], "HEAD")
                self.assertEqual(headers.get_content_type(), mime)
            page, _ = self.request(desk, v9["play"])
            self.assertTrue(page == (ROOT / "outputs/Shanhai-IX.html").read_bytes())

    def test_real_study_scene_indices_and_design_anchors(self):
        with running(ROOT, self.data) as desk:
            state = self.state(desk)
            links = [link["url"] for item in state["items"] for link in item["links"]]
            study = next(b["compare"] for b in state["builds"] if b["number"] == 9)
            found = {urlsplit(u).fragment for u in links if u.startswith(study + "#")}
            self.assertEqual(found, set(V9_STUDY))
            page = self.request(desk, study)[0].decode("utf-8")
            raw = (ROOT / "outputs/Shanhai-IX-study.html").read_text(encoding="utf-8")
            self.assertNotIn("location.hash", raw)
            self.assertIn("location.hash", page[-1500:])
            self.assertIn("hashchange", page[-1500:])
            self.assertIn(".click()", page[-1500:])
            scenes = re.search(r"scenes\s*=\s*\[([^\]]+)\]", page[-1500:])
            self.assertIsNotNone(scenes)
            names = re.findall(r"['\"]([a-z]+)['\"]", scenes.group(1))
            shots = json.JSONDecoder().raw_decode(page.split("const shots=", 1)[1])[0]
            self.assertEqual([V9_STUDY[name] for name in names], [s[0] for s in shots])
            designs = [u for u in links if "/Shanhai-Design-I.html#" in u]
            self.assertTrue(designs)
            book = self.request(desk, designs[0])[0].decode("utf-8")
            anchors = set(re.findall(r' id="([^"]+)"', book))
            self.assertTrue({urlsplit(u).fragment for u in designs}.issubset(anchors))

    def test_real_video_seek(self):
        with running(ROOT, self.data) as desk:
            video = next(b["video"] for b in self.state(desk)["builds"] if b["number"] == 9)
            file = ROOT / "outputs/Shanhai-IX-preview.mp4"
            size = file.stat().st_size
            with file.open("rb") as stream:
                for value, start, end in [("0-1", 0, 1), ("53-217", 53, 217),
                                          ("-38", size-38, size-1), (str(size-1) + "-", size-1, size-1),
                                          (f"{size-4}-{size+30}", size-4, size-1)]:
                    data, hdr = self.request(desk, video, headers={"Range": "bytes=" + value}, expected=206)
                    stream.seek(start)
                    self.assertEqual(data, stream.read(end-start+1))
                    self.assertEqual(hdr["Accept-Ranges"], "bytes")
                    self.assertEqual(hdr["Content-Range"], f"bytes {start}-{end}/{size}")
                    self.assertEqual(hdr.get_content_type(), "video/mp4")
            for value in ("-0", "8-2", f"{size}-"):
                data, hdr = self.request(desk, video, headers={"Range": "bytes=" + value}, expected=416)
                self.assertEqual(hdr["Content-Range"], f"bytes */{size}")
                self.assertEqual(data, b"")

    def test_discover_new_versions_and_preserve_pin(self):
        with running(self.root, self.data) as desk:
            state = self.state(desk)
            self.assertEqual([b["version"] for b in state["builds"]], ["V9", "V8"])
            self.assertIsNone(state["pin"]["version"])
            self.post(desk, "/api/stable", {"revision": 0, "version": "V123"}, 400)
            result = self.post(desk, "/api/stable", {"revision": 0, "version": "V8"})
            self.assertEqual(result["pin"]["revision"], 1)
            self.post(desk, "/api/stable", {"revision": 0, "version": "V9"}, 409)
            self.build("X", 10, date="2026-12-16")
            self.build("V11", 11, submit=False)
            for other in ("Shanhai-IV-compare.html", "Shanhai-IX-study.html", "Shanhai-IIII.html"):
                (self.out / other).write_text("ignore")
            state = self.state(desk)
            self.assertEqual([b["number"] for b in state["builds"]], [11, 10, 9, 8])
            self.assertEqual([i["version"] for i in state["items"] if i["latest"]], ["V10"])
            self.assertEqual(state["project"]["version"], "V11")
            self.assertTrue(state["alerts"])
            self.assertEqual(self.request(desk, state["items"][0]["cover"])[0], self.cover.read_bytes())
            self.post(desk, "/api/save", self.review(itemId="project"), 409)
            self.assertEqual(state["pin"]["version"], "V8")
            self.assertEqual(state["revision"], 0)
        with running(self.root, self.data) as desk:
            self.assertEqual(self.state(desk)["pin"]["version"], "V8")
            (self.out / "Shanhai-VIII.html").unlink()
            self.assertTrue(any("稳定版" in x for x in self.state(desk)["alerts"]))
            self.assertIsNone(self.post(desk, "/api/stable", {"revision": 1, "version": None})["pin"]["version"])

    def test_newer_version_on_same_day_is_latest(self):
        with running(self.root, self.data) as desk:
            self.build("X", 10)
            state = self.state(desk)
            self.assertEqual([i["version"] for i in state["items"] if i["latest"]], ["V10"])

    def test_new_review_edit_restart_done_and_reopen(self):
        with running(self.root, self.data) as desk:
            old_token = self.state(desk)["token"]
            saved = self.post(desk, "/api/save", self.review())
            first = saved["reviews"][0]
            self.assertEqual((saved["revision"], first["status"], first["role"]), (1, "open", "character"))
            self.post(desk, "/api/save", self.review(id=first["id"], revision=1, itemId="project"), 400)
            updated = self.post(desk, "/api/save", self.review(id=first["id"], revision=1, text="背部摆动再自然一点"))
            self.assertEqual(len(updated["reviews"]), 1)
            self.assertEqual(updated["reviews"][0]["id"], first["id"])
            self.post(desk, "/api/save", self.review(itemId="project", revision=2, carry=False,
                                                    text="全局保留为笔记", verdict="approve"))
            self.build("X", 10, date="2026-12-16")
        with running(self.root, self.data) as desk:
            self.assertNotEqual(self.state(desk)["token"], old_token)
            self.post(desk, "/api/save", self.review(revision=3), 403, token=old_token)
            self.assertEqual(self.state(desk)["revision"], 3)
            brief, headers = self.request(desk, "/api/next")
            self.assertIn("attachment", headers["Content-Disposition"])
            self.assertEqual(brief, (self.data / "NEXT.md").read_bytes())
            self.assertIn("背部摆动再自然一点", brief.decode())
            self.assertNotIn("全局保留为笔记", brief.decode())
            self.assertIn("V9", brief.decode())
            for revision, status in [(3, "done"), (4, "open")]:
                result = self.post(desk, "/api/status", dict(id=first["id"], status=status, revision=revision))
                self.assertEqual(result["reviews"][0]["status"], status)
                self.assertEqual(first["id"].encode() in self.request(desk, "/api/next")[0], status == "open")
            self.assertEqual(self.state(desk)["revision"], 5)

    def test_synchronized_clients(self):
        with running(self.root, self.data) as desk:
            token = self.state(desk)["token"]
            barrier = Barrier(4)
            def submit(n):
                body = json.dumps(self.review(text="修改 %s" % n)).encode()
                header = {"Origin": desk.url, "X-Desk-Token": token, "Content-Type": "application/json"}
                barrier.wait(timeout=5)
                conn = HTTPConnection("127.0.0.1", desk.server_port, timeout=10)
                try:
                    conn.request("POST", "/api/save", body, header)
                    response = conn.getresponse()
                    response.read()
                    return response.status
                finally:
                    conn.close()
            with ThreadPoolExecutor(max_workers=4) as pool:
                self.assertCountEqual(list(pool.map(submit, range(4))), [200, 409, 409, 409])
            state = self.state(desk)
            self.assertEqual((state["revision"], len(state["reviews"])), (1, 1))

    def test_requests_rejected_without_mutating_state(self):
        with running(self.root, self.data) as desk:
            state = self.state(desk)
            for h in ({"Host": "invalid.test"}, {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "cors"}):
                self.request(desk, "/api/state", headers=h, expected=403)
            for h in ({"Origin": "https://invalid.test"}, {"Origin": "null"}, {"X-Desk-Token": ""},
                      {"Host": "localhost:1"}, {"Sec-Fetch-Site": "cross-site"}):
                self.post(desk, "/api/save", self.review(), 403, headers=h)
            self.post(desk, "/api/save", self.review(), 400, headers={"Content-Type": "text/plain"})
            for bad in ([], None, b"{", b"", b" " * 65537, self.review(rating=6), self.review(text=" ")):
                self.post(desk, "/api/save", bad, 400)
            self.post(desk, "/api/save", self.review(itemId="removed"), 409)
            self.post(desk, "/api/status", {"revision": 0, "status": "done", "id": "missing"}, 400)
            self.post(desk, "/api/unknown", {}, 400)
            self.assertEqual(self.state(desk), state)

    def test_unpublished_paths_and_invalid_submissions(self):
        bad_targets = ["../outside.md", "outputs/../design/封面 图.png", "workbench/data/reviews.json",
                       "workbench/data/NEXT.md", "https://invalid.test/other.md", "outputs/absent.md"]
        base = json.loads((self.submissions / "2026-12-15-v9.json").read_bytes())[0]
        bad = [dict(base, id="b%d" % i, links=[dict(label="not available", path=path)])
               for i, path in enumerate(bad_targets)]
        (self.submissions / "2026-12-16-invalid.json").write_text(json.dumps(bad), encoding="utf-8")
        with running(self.root, self.data) as desk:
            state = self.state(desk)
            self.assertGreaterEqual(len(state["alerts"]), len(bad))
            self.assertEqual(len(state["items"]), 2)
            media = state["items"][0]["cover"]
            for path in ("/data/reviews.json", "/workbench/data/NEXT.md", "/api/absent", "/media/absent/file",
                         media + "/more", media.rsplit("/", 1)[0] + "/different.png"):
                self.request(desk, path, expected=404)

    def test_rejected_cover_does_not_disable_valid_submissions(self):
        try:
            (self.design / "Fauna.png").symlink_to(self.cover)
        except OSError:
            self.skipTest("Symbolic links unavailable")
        with running(self.root, self.data) as desk:
            state = self.state(desk)
            self.assertEqual(len(state["items"]), 2)
            self.assertTrue(state["alerts"])

    def test_corruption_is_not_reset(self):
        with running(self.root, self.data) as desk:
            key = self.state(desk)["token"]
            path = self.data / "reviews.json"
            path.write_bytes(b"{")
            self.request(desk, "/api/state", expected=503)
            self.post(desk, "/api/save", self.review(), expected=503, token=key)
            self.assertEqual(path.read_bytes(), b"{")


if __name__ == "__main__":
    unittest.main()
