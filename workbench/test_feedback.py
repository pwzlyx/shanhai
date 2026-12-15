"""Offline checks. Every test has its own disposable workspace."""
import json
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

if __package__:
    from . import feedback
else:
    import feedback

ITEM = {"id": "v9-zheng", "role": "character", "title": "狰的头肩", "version": "V9"}
PROJECT = {"id": "project", "role": "lead", "title": "全局方向", "version": "V9"}


def payload(revision=0, **kwargs):
    data = dict(revision=revision, itemId=ITEM["id"], rating=4, verdict="revise",
                priority="P1", text="侧身抬掌时，检查腋下的变形。", carry=True)
    return dict(data, **kwargs)


class FeedbackTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name) / "工作台"
        self.store = feedback.FeedbackStore(self.directory)
        self.file = self.directory / "reviews.json"
        self.handoff = self.directory / "NEXT.md"

    def read_next(self):
        return self.handoff.read_text(encoding="utf-8")

    def test_restart_and_history(self):
        self.assertEqual(self.store.snapshot(), {"revision": 0, "reviews": []})
        first = self.store.save(payload(), ITEM)
        review = first["reviews"][0]
        self.assertEqual(first, json.loads(self.file.read_text()))
        self.assertEqual(review["status"], "open")
        self.assertIn(review["text"], self.read_next())
        self.assertIn(review["id"], self.read_next())
        self.assertIn(ITEM["role"], self.read_next())
        self.assertIn(ITEM["version"], self.read_next())
        second = self.store.save(payload(1, id=review["id"], text="改成更轻的步态"), ITEM)
        self.assertEqual(second["reviews"][0]["createdAt"], review["createdAt"])
        self.assertEqual(second["revision"], 2)
        self.assertNotIn(review["text"], self.read_next())
        self.handoff.unlink()
        self.assertEqual(feedback.FeedbackStore(self.directory).snapshot(), second)
        self.assertIn("更轻", self.read_next())
        snapshots = sorted((self.directory / "history").glob("*.json"))
        self.assertEqual([json.loads(p.read_text()) for p in snapshots][-2:], [first, second])

    def test_multiple_items_reopen_and_sort(self):
        a = self.store.save(payload(priority="P2", text="甲"), ITEM)["reviews"][0]["id"]
        self.store.save(payload(1, priority="P0", text="乙"), ITEM)
        self.store.save(payload(2, priority="P0", itemId="project", text="丙"), PROJECT)
        self.assertLess(self.read_next().index("乙"), self.read_next().index("甲"))
        self.assertIn("丙", self.read_next())
        for revision, status in enumerate(["done", "open", "note", "open"], start=3):
            state = self.store.transition(dict(revision=revision, id=a, status=status))
            self.assertEqual(len(state["reviews"]), 3)
            self.assertEqual(state["reviews"][0]["id"], a)
            self.assertEqual(state["reviews"][0]["status"], status)
            self.assertEqual("甲" in self.read_next(), status == "open")
            self.assertIn("乙", self.read_next())

    def test_notes_and_versions(self):
        note = self.store.save(payload(text="", carry=False, verdict="approve"), ITEM)
        rid = note["reviews"][0]["id"]
        self.assertEqual(note["reviews"][0]["status"], "note")
        self.assertNotIn(rid, self.read_next())
        with self.assertRaises(ValueError):
            self.store.transition(dict(id=rid, status="open", revision=1))
        with self.assertRaises(ValueError):
            self.store.save(payload(1, id=rid, itemId="project"), PROJECT)
        state = self.store.save(payload(1, id=rid, rating=0), dict(ITEM, version="V10", role="qa"))
        self.assertEqual(state["reviews"][0]["role"], "character")
        self.assertEqual(state["reviews"][0]["version"], "V9")

    def test_reject_invalid_inputs(self):
        original = self.file.read_bytes()
        for bad in (dict(text="", rating=0, carry=False), dict(text="  ", carry=True),
                    dict(rating=6), dict(rating=-1), dict(rating=True), dict(rating=3.5),
                    dict(revision=False), dict(priority="P30"), dict(verdict="ok"),
                    dict(verdict=[]), dict(itemId="other"), dict(id="missing"),
                    dict(carry=1), dict(text=None), dict(text="错" * 3001), dict(text="\u0000")):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.store.save(payload(**bad), ITEM)
        for update in (None, {}, [], {"id": "a", "status": "done", "revision": 0}):
            with self.assertRaises(ValueError):
                self.store.transition(update)
        self.assertEqual(original, self.file.read_bytes())

    def test_concurrent_updates_and_stale_edit(self):
        second = feedback.FeedbackStore(self.directory)
        def save(store):
            try:
                store.save(payload(), ITEM)
                return "saved"
            except feedback.Conflict:
                return "retry"
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertCountEqual(pool.map(save, [self.store, second]), ["saved", "retry"])
        state = self.store.snapshot()
        self.assertEqual(state["revision"], 1)
        with self.assertRaises(feedback.Conflict):
            second.transition(dict(revision=0, id=state["reviews"][0]["id"], status="done"))
        self.assertEqual(second.snapshot(), state)

    def test_markdown_fence_and_emoji(self):
        text = "🐾\n```\n## 外部标题\n`````\n<a href='x'>链接</a>"
        state = self.store.save(payload(text=text, rating=0), ITEM)
        self.assertEqual(state["reviews"][0]["text"], text)
        md = self.read_next()
        self.assertIn("\n``````", md)
        self.assertIn(text, md)

    def test_damaged_file_never_reinitialized(self):
        before = self.store.save(payload(), ITEM)
        handoff = self.read_next()
        for corrupt in [b"{", b"{}", b'{"revision":1,"reviews":[{}]}',
                        b'{"revision":0,"reviews":[]}', None]:
            if corrupt is not None:
                self.file.write_bytes(corrupt)
            else:
                self.file.unlink()
            with self.assertRaises(feedback.StorageError):
                feedback.FeedbackStore(self.directory)
            with self.assertRaises(feedback.StorageError):
                self.store.save(payload(1), ITEM)
            self.assertEqual(self.file.read_bytes() if self.file.exists() else None, corrupt)
            self.assertEqual(self.read_next(), handoff)
        self.file.write_text(json.dumps(before, ensure_ascii=False))
        self.assertEqual(before, self.store.snapshot())

    def test_interrupted_write_preserves_prior_snapshot(self):
        before = self.store.save(payload(), ITEM)
        handoff = self.read_next()
        with patch.object(feedback.os, "replace", side_effect=OSError("full")):
            with self.assertRaises((OSError, feedback.StorageError)):
                self.store.save(payload(1, text="未写完"), ITEM)
        self.assertEqual(before, self.store.snapshot())
        self.assertEqual(handoff, self.read_next())

    def test_recover_after_commit_before_archive_or_handoff(self):
        write = feedback._write
        def main_only(path, content):
            if path != self.file:
                raise OSError("interrupted")
            write(path, content)
        with patch.object(feedback, "_write", side_effect=main_only):
            with self.assertRaises(feedback.StorageError):
                self.store.save(payload(), ITEM)
        restarted = feedback.FeedbackStore(self.directory)
        restored = restarted.snapshot()
        self.assertEqual(restored["revision"], 1)
        newest = sorted((self.directory / "history").glob("*.json"))[-1]
        self.assertEqual(json.loads(newest.read_bytes()), restored)
        self.assertIn(payload()["text"], self.read_next())
        with self.assertRaises(feedback.Conflict):
            restarted.save(payload(), ITEM)

    def test_design_roles_have_distinct_handoffs(self):
        roles = ["world_design", "weapon_design", "creature_design", "creature_art", "creature_motion"]
        for rev, role in enumerate(roles):
            item = dict(ITEM, id=role, role=role, version="卷二")
            self.store.save(payload(rev, itemId=role), item)
        md = self.read_next()
        registry = feedback.load_roles()
        self.assertEqual(len(set(registry[r]["recheck"] for r in roles)), len(roles))
        for role in roles:
            self.assertIn(f"## P1 · {registry[role]['name']} · {role}", md)
            self.assertIn(registry[role]["recheck"], md)


if __name__ == "__main__":
    unittest.main()
