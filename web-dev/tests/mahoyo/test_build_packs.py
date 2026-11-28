"""Regression test for the pack writer using synthetic bytes."""
import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

tool = Path(__file__).resolve().parents[2] / "tools" / "build_packs.py"
spec = importlib.util.spec_from_file_location("build_packs", tool)
packs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(packs)


class BuildPacksTest(unittest.TestCase):
    def test_detect_and_replace_same_size_corruption(self):
        with TemporaryDirectory() as folder:
            assets = Path(folder)
            for part in ("scripts", "voice", "se", "sys"):
                (assets / part).mkdir()
            scripts = assets / "scripts"
            (scripts / "index.json").write_text('{"names":["scene"]}', encoding="utf-8")
            (scripts / "0.json").write_text(
                '{"ops":[["MSG","Olá"],["VPLY","line2"],["SEPL","0","1","click"],["VPLY","line1"]]}',
                encoding="utf-8",
            )
            for path, content in {
                "voice/line1.ogg": b"one", "voice/line2.ogg": b"two",
                "se/CLICK.ogg": b"tap", "sys/0.ogg": b"ui",
            }.items():
                (assets / path).write_bytes(content)

            out = assets / "pack"
            self.assertFalse(packs.check(assets)[0])
            self.assertFalse(out.exists())
            made = packs.build(assets)
            index = json.loads((out / made["index"]).read_bytes())
            voice_name, records = index["packs"][0]
            voice = out / voice_name
            self.assertEqual(records, ["voice/line2", 3, "voice/line1", 3])
            self.assertEqual(voice.read_bytes(), b"twoone")
            self.assertTrue(packs.check(assets)[0])
            self.assertEqual(packs.intact(assets), (True, 3, 4, []))

            voice.write_bytes(b"broken")
            self.assertEqual(packs.check(assets)[2], [voice_name])
            self.assertEqual(packs.intact(assets), (False, 3, 4, [voice_name]))
            self.assertEqual(packs.build(assets), made)
            self.assertEqual(voice.read_bytes(), b"twoone")
            self.assertTrue(packs.check(assets)[0])


if __name__ == "__main__":
    unittest.main()
