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
from unittest.mock import patch
from urllib.parse import urlsplit

if __package__:
    from . import catalog
    from .server import Desk, check_live, compare_live, identity
else:
    import catalog
    from server import Desk, check_live, compare_live, identity

ROOT = Path(__file__).resolve().parents[1]
V9_STUDY = {
    "lock": "交锋", "beast": "狰", "front": "正面", "back": "背面", "side": "侧跑",
    "hold": "持剑", "attack": "出招", "bank": "断岸", "title": "山门",
}
CREATURE_ROLES = {
    "creature_design": ("origin", "异兽原型"),
    "creature_art": ("art", "异兽细部美术"),
    "creature_motion": ("moves", "异兽动作设计"),
}
VOLUME_TWO_ANIMALS = ("zheng", "gudiao", "kui", "xuangui", "changyou")
VOLUME_TWO_WEAPONS = ("greatsword", "tangdao", "bow")
VOLUME_TWO = {
    **{f"{animal}-{slug}": (role, animal) for animal in VOLUME_TWO_ANIMALS
       for role, (slug, _) in CREATURE_ROLES.items()},
    **{f"{kind}-weapon": ("weapon_design", kind) for kind in VOLUME_TWO_WEAPONS},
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
            self.assertTrue({i["role"] for i in state["items"]}.issubset(state["roles"]))
            expected = set(state["roles"])
            if not any(i["id"].startswith("d2-") for i in state["items"]):
                expected -= {"creature_art", "creature_motion"}
            self.assertTrue(expected.issubset({i["role"] for i in state["items"]}))
            for role, (_, name) in CREATURE_ROLES.items():
                self.assertEqual(state["roles"][role], name)
            for b in state["builds"]:
                data, headers = self.request(desk, b["play"], "HEAD")
                self.assertEqual(headers.get_content_type(), "text/html")
                self.assertGreater(int(headers["Content-Length"]), 0)
            for b in state["builds"]:
                if b["number"] not in (9, 10): continue
                if not any(i["version"] == b["version"] for i in state["items"]): continue
                for attr, mime in [("source", "application/zip"), ("report", "text/html"),
                                   ("manual", "text/html"), ("video", "video/mp4"), ("compare", "text/html")]:
                    _, headers = self.request(desk, b[attr], "HEAD")
                    self.assertEqual(headers.get_content_type(), mime)
                page, _ = self.request(desk, b["play"])
                self.assertTrue(page == (ROOT / "outputs" / Path(b["play"]).name).read_bytes())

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
            if any(i["version"] == "V10" for i in state["items"]):
                study = next(b["compare"] for b in state["builds"] if b["number"] == 10)
                scenes = {urlsplit(u).fragment for u in links if u.startswith(study + "#")}
                self.assertTrue(scenes)
                page = self.request(desk, study)[0].decode("utf-8")
                self.assertIn("location.hash", page)
                for scene in scenes:
                    self.assertRegex(page, r'''["']''' + re.escape(scene) + r'''["']''')
            books = {}
            for url in links:
                if "/Shanhai-Design-" in url and ".html#" in url:
                    books.setdefault(urlsplit(url).path, set()).add(urlsplit(url).fragment)
            self.assertTrue(books)
            for path, chapters in books.items():
                book = self.request(desk, path)[0].decode("utf-8")
                anchors = set(re.findall(r''' id=["']([^"']+)["']''', book))
                self.assertFalse(chapters - anchors, (path, chapters - anchors))
            if any(i["id"].startswith("d2-") for i in state["items"]):
                book2 = next(path for path in books if path.endswith("/Shanhai-Design-II.html"))
                indexed = {i["id"]: i for i in state["items"]}
                for chapter, (role, slot) in VOLUME_TWO.items():
                    item = indexed["d2-" + chapter]
                    self.assertEqual((item["role"], item["group"], item["slot"]), (role, "design", slot))
                    self.assertIn(book2 + "#" + chapter, [x["url"] for x in item["links"]])
                    self.assertTrue(item.get("species" if role in CREATURE_ROLES else "weapon"))
                for key in ("v9-creatures", "v9-relics"):
                    self.assertFalse(indexed[key]["latest"])
                self.assertIn("v9-lands", indexed)

    def test_monster_design_handoffs_stay_independent_across_editions(self):
        def card(name, role, volume, **opts):
            return dict(id=name, role=role, version=volume, title=name, summary="异兽", ask="观察哪些部位？",
                        cover="design/" + self.cover.name, links=[dict(label="原稿", path="outputs/Shanhai-IX.html")],
                        **opts)

        legacy = [card("v9-creatures", "creature_design", "卷一"),
                  card("v9-relics", "weapon_design", "卷一"),
                  card("v9-lands", "world_design", "卷一")]
        (self.submissions / "2026-12-15-v9-design.json").write_text(json.dumps(legacy))
        with running(self.root, self.data) as desk:
            for rev, item in enumerate(legacy):
                old = self.post(desk, "/api/save", self.review(itemId=item["id"], version="卷一",
                                                              revision=rev, text="旧稿 " + item["id"]))
            papers = [card("d2-" + chapter, role, "卷二", slot=slot)
                      for chapter, (role, slot) in VOLUME_TWO.items()]
            (self.submissions / "2026-12-15-v10-design.json").write_text(json.dumps(papers))
            state = self.state(desk)
            current = {i["id"] for i in state["items"] if i["group"] == "design" and i["latest"]}
            self.assertEqual(current, {i["id"] for i in papers} | {"v9-lands"})
            self.assertEqual(state["reviews"], old["reviews"])
            self.assertEqual({i["slot"] for i in state["items"] if i.get("species")}, set(VOLUME_TWO_ANIMALS))
            self.assertEqual({i["slot"] for i in state["items"] if i.get("weapon")}, set(VOLUME_TWO_WEAPONS))
            for rev, item in enumerate(papers, old["revision"]):
                self.post(desk, "/api/save", self.review(itemId=item["id"], version=item["version"],
                                                          revision=rev, text=item["id"]))
            newer = {"d2-zheng-art", "d2-bow-weapon"}
            changed = [dict(i, id=i["id"].replace("d2-", "d3-"), version="卷三")
                       for i in papers if i["id"] in newer]
            (self.submissions / "2026-12-16-v11-design.json").write_text(json.dumps(changed))
            state = self.state(desk)
            latest = {i["id"] for i in state["items"] if i["group"] == "design" and i["latest"]}
            self.assertEqual(latest, (current - newer) | {i["id"] for i in changed})
            self.assertEqual({r["itemId"] for r in state["reviews"]}, current | {"v9-creatures", "v9-relics"})
            brief = self.request(desk, "/api/next")[0].decode("utf-8")
            for role, (_, name) in CREATURE_ROLES.items():
                self.assertIn(f"## P1 · {name} · {role}", brief)
            for item in legacy:
                self.assertIn("旧稿 " + item["id"], brief)
            for item in changed:
                self.assertNotIn(item["id"], brief)

    def test_v10_and_volume_three_recover_unknown_creature_roles(self):
        # Freeze just the affected spans of the two releases, independent of later submissions.
        affected = {
            "2026-12-15-v10.json": (10, 11, 13, 14, 16, 17, 19, 20, 22, 23),
            "2026-12-15-v10-study3.json": (1, 2, 3, 4, 5),
        }
        missing_ids, warnings = set(), []
        for name, numbers in affected.items():
            source = ROOT / "workbench/submissions" / name
            rows = json.loads(source.read_bytes())[:max(numbers)]
            for n in numbers:
                missing_ids.add(rows[n-1]["id"])
                warnings.append(f"{name} 第 {n} 条 · 未知岗位")
            # Only media paths are fixtures. Keep each original role, slot, id and row number.
            for row in rows:
                row.update(cover="design/" + self.cover.name,
                           links=[dict(label="测试稿", path="outputs/Shanhai-IX.html")])
            (self.submissions / name).write_text(json.dumps(rows), encoding="utf-8")

        with running(self.root, self.data) as desk:
            self.post(desk, "/api/save", self.review(itemId="d2-zheng-art", version="卷二"))
            saved = self.post(desk, "/api/save", self.review(itemId="d3-zheng-moves", version="卷三", revision=1))
            current = self.state(desk)
            self.assertEqual(current["alerts"], [])
            registry = catalog.load_roles()
            legacy = {k: v for k, v in registry.items() if k not in ("creature_art", "creature_motion")}
            role_file = self.root / "workbench/roles.json"
            with patch.object(catalog, "ROLE_FILE", role_file):
                role_file.write_text(json.dumps(legacy), encoding="utf-8")
                old = self.state(desk)
                # Updating the registry must repair this same running process.
                role_file.write_text(json.dumps(registry), encoding="utf-8")
                self.assertEqual(self.state(desk), current)
            self.assertCountEqual(old["alerts"], warnings)
            self.assertEqual({i["id"] for i in current["items"]} - {i["id"] for i in old["items"]}, missing_ids)
            self.assertEqual(old["reviews"], saved["reviews"])

        # Reopen the same private review store with today's roles and one genuine typo.
        typo = dict(rows[0], id="typo", role="creature_moiton")
        (self.submissions / "2026-12-16-typo.json").write_text(json.dumps([typo]), encoding="utf-8")
        with running(self.root, self.data) as desk:
            restored = self.state(desk)
            self.assertEqual(restored["alerts"], ["2026-12-16-typo.json 第 1 条 · 未知岗位"])
            self.assertEqual(restored["items"], current["items"])
            self.assertEqual(restored["reviews"], saved["reviews"])
            self.assertEqual(restored["revision"], 2)
            for animal in VOLUME_TWO_ANIMALS:
                latest = [i["id"] for i in restored["items"]
                          if i["latest"] and i["role"] in CREATURE_ROLES and i["slot"] == animal]
                self.assertCountEqual(latest, [f"d2-{animal}-origin", f"d2-{animal}-art", f"d3-{animal}-moves"])

    def test_research_links_include_archived_editions(self):
        anchors = {"research_tech":{"technology", "quality"}, "research_game":{"game"}, "research_motion":{"motion"}}
        pages = {}
        with running(ROOT, self.data) as desk:
            items = [i for i in self.state(desk)["items"] if i["role"] in anchors]
            self.assertCountEqual([i["role"] for i in items if i["latest"]], anchors.keys())
            for item in items:
                self.assertEqual((item["group"], item["slot"]), ("research", item["role"]))
                self.assertIn(urlsplit(item["links"][0]["url"]).fragment, anchors[item["role"]])
                for link in item["links"]:
                    parsed = urlsplit(link["url"])
                    if not parsed.fragment:
                        self.request(desk, parsed.path, "HEAD")
                        continue
                    if parsed.path not in pages:
                        html = self.request(desk, parsed.path)[0].decode()
                        pages[parsed.path] = set(re.findall(r''' id=["']([^"']+)["']''', html))
                    self.assertIn(parsed.fragment, pages[parsed.path], (item["id"], parsed.path))

    def test_research_editions_legacy_and_native(self):
        base = json.loads((self.submissions / "2026-12-15-v9.json").read_bytes())[0]
        def publish(number, version):
            rows = [dict(base, id=f"r{number}-{key}", slot="research_"+key, researchRole="research_"+key,
                         role="lead", version=version,
                         links=[dict(label=version, path=f"outputs/Shanhai-IX.html#issue{number}-{key}")])
                    for key in ("tech", "game", "motion")]
            (self.submissions / f"2026-12-15-research{number}.json").write_text(json.dumps(rows))
            return rows
        first = publish(1, "第一期")
        with running(self.root, self.data) as desk:
            # A review written by the original server keeps its history and item id.
            desk.reviews.save(self.review(itemId="r1-tech", version="第一期"), first[0])
            raw = (self.data / "reviews.json").read_bytes()
            self.assertEqual(json.loads(raw)["reviews"][0]["role"], "lead")
            state = self.state(desk)
            self.assertEqual(state["reviews"][0]["role"], "research_tech")
            self.assertEqual((self.data / "reviews.json").read_bytes(), raw)
            self.assertFalse(state["alerts"])
            for rev, item in enumerate(first[1:], 1):
                self.post(desk, "/api/save", self.review(itemId=item["id"], version="第一期", revision=rev))
            saved = self.state(desk)["reviews"]
            second = publish(2, "第二期")
            state = self.state(desk)
            self.assertEqual(state["reviews"], saved)
            self.assertFalse(state["alerts"])
            research = [i for i in state["items"] if i["group"] == "research"]
            self.assertEqual({i["id"]: i["role"] for i in research},
                             {i["id"]: i["slot"] for i in first + second})
            self.assertEqual({i["id"] for i in research if i["latest"]}, {i["id"] for i in second})
            for card in research:
                self.assertTrue(card["links"][0]["url"].endswith("#issue" + card["id"][1:]))
            desk.reviews.save(self.review(itemId="r2-tech", version="第二期", revision=3), second[0])
            brief = self.request(desk, "/api/next")[0].decode()
            for role in catalog.RESEARCH_ROLES:
                self.assertIn(f'## P1 · {state["roles"][role]} · {role}', brief)
            self.assertIn("r1-tech", brief)
            self.assertIn("r2-tech", brief)

            legacy = dict(state, roles={k:v for k,v in state["roles"].items()
                                        if k not in catalog.RESEARCH_ROLES})
            disk = catalog.Catalog(self.root)
            self.assertNotIn("兼容模式", compare_live(57320, disk, state))
            for item in research:
                item.update(role="lead", group="dev")
            self.assertIn("6 份稿件", compare_live(57320, disk, legacy))
            for bad in (dict(legacy, items=legacy["items"][1:]), dict(legacy, alerts=["未知岗位"]),
                        dict(legacy, items=legacy["items"] + [research[0]])):
                with self.assertRaises(RuntimeError):
                    compare_live(57320, disk, bad)
            for edit in (dict(slot="other"), dict(role="other"), dict(links=[]),
                         dict(latest=not research[0]["latest"])):
                with patch.dict(research[0], edit), self.assertRaises(RuntimeError):
                    compare_live(57320, disk, legacy)

            publish(10, "第十期")
            self.assertEqual({i["id"] for i in self.state(desk)["items"] if i["group"]=="research" and i["latest"]},
                             {"r10-tech","r10-game","r10-motion"})
            native = dict(base, id="r11-tech", role="research_tech", slot="research_tech")
            invalid = [dict(first[0], id=k) for k in ("another-lead","r0-tech","r01-tech","r3-other","r3-game")]
            invalid.append(dict(first[0], id="r3-tech", role="research_tehc"))
            (self.submissions / "2026-12-16-next.json").write_text(json.dumps([native]+invalid))
            result = self.state(desk)
            self.assertEqual(len(result["alerts"]), len(invalid))
            self.assertIn("未知岗位", result["alerts"][-1])
            self.assertEqual({i["id"] for i in result["items"] if i["group"]=="research" and i["latest"]},
                             {"r11-tech","r10-game","r10-motion"})
            self.assertEqual(result["reviews"][0]["role"], "research_tech")
            self.assertEqual(result["reviews"][1:], saved)

    def test_live_check_detects_stale_service_even_when_disk_is_clean(self):
        disk = catalog.Catalog(ROOT)
        role_file = self.root / "workbench/roles.json"
        registry = catalog.load_roles()
        del registry["creature_art"], registry["creature_motion"]
        role_file.write_text(json.dumps(registry), encoding="utf-8")
        with running(ROOT, self.data) as desk:
            with patch.object(catalog, "ROLE_FILE", role_file):
                with self.assertRaisesRegex(RuntimeError, "缺少岗位 creature_art, creature_motion"):
                    check_live(desk.server_port, disk)
            self.assertIn("0 条告警", check_live(desk.server_port, disk))

    def test_broken_registry_is_reported_once_and_recovers(self):
        role_file = self.root / "workbench/roles.json"
        with running(self.root, self.data) as desk:
            current = self.state(desk)
            with patch.object(catalog, "ROLE_FILE", role_file):
                for broken in ("{", "{}", '{"lead":{"group":"bad"}}'):
                    role_file.write_text(broken, encoding="utf-8")
                    raw, _ = self.request(desk, "/api/state", expected=503)
                    self.assertIn("roles.json", json.loads(raw)["error"])
            self.assertEqual(self.state(desk), current)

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
