import tempfile
import unittest
from pathlib import Path

from phil import (PhiLError, compile_source, easing_value, slice_function, to_pec, to_phil,
                  write_preview_html)

BASE = """
@meta bpm 174 level 15 name "t"
@line L0 z 0
@line L1 z 10
@use L0
[0:0]
Q0.5 / E0.95 / W0.05
R0.2+2
[0:1]
Q0.3'?
"""


class NoteMappingTest(unittest.TestCase):
    def test_types_follow_rpe_table(self):
        chart = compile_source(BASE)
        notes = chart["judgeLineList"][0]["notes"]
        self.assertEqual([n["type"] for n in notes[:3]], [1, 3, 4])

    def test_hold_end_is_duration_in_beats(self):
        chart = compile_source(BASE)
        hold = chart["judgeLineList"][0]["notes"][3]
        self.assertEqual(hold["type"], 2)
        self.assertEqual(hold["endTime"], [2, 0, 1])

    def test_back_and_fake_flags(self):
        chart = compile_source(BASE)
        last = chart["judgeLineList"][0]["notes"][-1]
        self.assertEqual(last["above"], 2)
        self.assertEqual(last["isFake"], 1)

    def test_position_is_normalized_screen_x(self):
        chart = compile_source(BASE)
        xs = [n["positionX"] for n in chart["judgeLineList"][0]["notes"][:3]]
        self.assertEqual(xs, [0.0, 607.5, -607.5])


class EventChainTest(unittest.TestCase):
    SOURCE = """
@meta bpm 174
@line L0 z 0
[0:0]
Q0.5
@L0.mv [0:0] 0.5,0.5 lin 0
@L0.mv [0:1] 0.5,0.1 io 2
"""

    def test_chain_spans_whole_chart(self):
        chart = compile_source(self.SOURCE)
        events = chart["judgeLineList"][0]["eventLayers"][0]["moveXEvents"]
        self.assertLess(events[0]["startTime"][0], 0)
        self.assertGreater(events[-1]["endTime"][0], 10000)
        for prev, nxt in zip(events, events[1:]):
            self.assertEqual(prev["endTime"], nxt["startTime"])

    def test_relative_time_chains_from_cursor(self):
        chart = compile_source(self.SOURCE)
        rots = chart["judgeLineList"][0]["eventLayers"][0].get("rotateEvents", [])
        self.assertEqual(rots, [])

    def test_segment_starts_from_previous_value(self):
        # 第二段之后的起点要接上一段的结束值，不能回到 0
        source = """
@meta bpm 174
@line L0 z 0
@L0.my [0:0] 0.8 lin 0
@L0.my [0:1] 0.2 io 1
@L0.my [0:2] 0.6 io 1
"""
        events = compile_source(source)["judgeLineList"][0]["eventLayers"][0]["moveYEvents"]
        self.assertTrue(any(e["start"] == 270.0 and e["end"] == -270.0 for e in events))
        self.assertTrue(any(e["start"] == -270.0 and e["end"] == 90.0 for e in events))

    def test_unused_channels_still_have_keys(self):
        source = """
@line L0 z 0
@line L1 z 5
@L1.al [0:0] 200 lin 0
"""
        layer = compile_source(source)["judgeLineList"][1]["eventLayers"][0]
        for key in ("moveXEvents", "moveYEvents", "rotateEvents", "alphaEvents", "speedEvents"):
            self.assertIn(key, layer)


class MacroTest(unittest.TestCase):
    def test_expands_with_arguments(self):
        source = """
@line L0 z 0
she:(alight l t) {
  @$l.al $t 0 io 0.1
}
she:(alight L0 [1:0])
"""
        chart = compile_source(source)
        alpha = chart["judgeLineList"][0]["eventLayers"][0]["alphaEvents"]
        self.assertEqual(alpha[1]["startTime"], [4, 0, 1])

    def test_unknown_macro_is_reported(self):
        with self.assertRaises(PhiLError):
            compile_source("she:(nope L0)\n")

    def test_recursive_macro_stops(self):
        source = """
she:(loop l) {
  she:(loop $l)
}
she:(loop L0)
"""
        with self.assertRaises(PhiLError):
            compile_source(source)


class ErrorTest(unittest.TestCase):
    def test_bad_note_token(self):
        with self.assertRaises(PhiLError):
            compile_source("[0:0]\nZ0.5\n")

    def test_duplicate_line(self):
        with self.assertRaises(PhiLError):
            compile_source("@line L0 z 0\n@line L0 z 1\n")


class NoteAttrTest(unittest.TestCase):
    def test_attrs_are_applied(self):
        note = compile_source("@line L0 z 0\n[0:0]\nQ0.5 v2 y40 a200 s0.8\n")["judgeLineList"][0]["notes"][0]
        self.assertEqual(note["visibleTime"], 2)
        self.assertEqual(note["yOffset"], 40)
        self.assertEqual(note["alpha"], 200)
        self.assertAlmostEqual(note["size"], 0.8)

    def test_defaults_stay_untouched(self):
        note = compile_source("@line L0 z 0\n[0:0]\nQ0.5\n")["judgeLineList"][0]["notes"][0]
        self.assertEqual((note["visibleTime"], note["yOffset"], note["alpha"]), (999999.0, 0.0, 255))

    def test_alpha_range_is_checked(self):
        with self.assertRaises(PhiLError):
            compile_source("@line L0 z 0\n[0:0]\nQ0.5 a300\n")

    def test_unknown_suffix_is_reported(self):
        with self.assertRaises(PhiLError):
            compile_source("@line L0 z 0\n[0:0]\nQ0.5 k3\n")


class PecExportTest(unittest.TestCase):
    SOURCE = """
@meta bpm 150 offset 40
@line L0 z 0
[0:0]
Q0.5
R0.5+1
@L0.mv [0:0] 0.5,0.5 lin 0
@L0.mv [0:1] 0.2,0.8 io 2
"""

    def test_header_and_bpm(self):
        rows = to_pec(compile_source(self.SOURCE)).splitlines()
        self.assertEqual(rows[0], "40")
        self.assertEqual(rows[1], "bp 0.000 150.000")

    def test_note_time_counts_in_thirty_seconds(self):
        text = to_pec(compile_source(self.SOURCE))
        self.assertIn("n1 0 0.000 1024.000 1 0", text)
        self.assertIn("n2 0 0.000 32.000 1024.000 1 0", text)

    def test_move_becomes_cm(self):
        text = to_pec(compile_source(self.SOURCE))
        self.assertIn("cm 0 1.000 3.000 409.600 280.000 6", text)

    def test_anchor_rows_prevent_jump(self):
        text = to_pec(compile_source(self.SOURCE))
        self.assertIn("cp 0 0.000 1024.000 700.000", text)
        self.assertIn("cv 0 0.000 10.000", text)


class LibraryTest(unittest.TestCase):
    def _write(self, tmp: str, name: str, text: str) -> Path:
        target = Path(tmp) / name
        target.write_text(text, encoding="utf-8")
        return target

    def test_imported_function_runs(self):
        with tempfile.TemporaryDirectory() as tmp:
            self._write(tmp, "lib.phil", "she:(mark l) {\n  @$l.al [0:0] 255 lin 0\n}\n")
            chart_file = self._write(tmp, "c.phil", "@import lib.phil\n@line L0 z 0\nshe:(mark L0)\n")
            chart = compile_source(chart_file.read_text(encoding="utf-8"), chart_file.parent)
            self.assertTrue(chart["judgeLineList"][0]["eventLayers"][0]["alphaEvents"])

    def test_library_rejects_notes(self):
        with tempfile.TemporaryDirectory() as tmp:
            self._write(tmp, "bad.phil", "[0:0]\nQ0.5\n")
            chart_file = self._write(tmp, "c.phil", "@import bad.phil\n@line L0 z 0\n")
            with self.assertRaises(PhiLError):
                compile_source(chart_file.read_text(encoding="utf-8"), chart_file.parent)

    def test_local_definition_wins(self):
        with tempfile.TemporaryDirectory() as tmp:
            self._write(tmp, "lib.phil", "she:(paint l) {\n  @$l.al [0:0] 10 lin 0\n}\n")
            chart_file = self._write(
                tmp, "c.phil",
                "@import lib.phil\nshe:(paint l) {\n  @$l.al [0:0] 200 lin 0\n}\n@line L0 z 0\nshe:(paint L0)\n")
            chart = compile_source(chart_file.read_text(encoding="utf-8"), chart_file.parent)
            alphas = chart["judgeLineList"][0]["eventLayers"][0]["alphaEvents"]
            self.assertEqual(alphas[-1]["end"], 200.0)

    def test_import_cycle_terminates(self):
        with tempfile.TemporaryDirectory() as tmp:
            self._write(tmp, "a.phil", "@import b.phil\nshe:(one l) {\n  @$l.al [0:0] 1 lin 0\n}\n")
            self._write(tmp, "b.phil", "@import a.phil\nshe:(two l) {\n  @$l.al [0:0] 2 lin 0\n}\n")
            chart_file = self._write(tmp, "c.phil", "@import a.phil\n@line L0 z 0\nshe:(two L0)\n")
            chart = compile_source(chart_file.read_text(encoding="utf-8"), chart_file.parent)
            self.assertTrue(chart["judgeLineList"][0]["eventLayers"][0]["alphaEvents"])


class DecompileTest(unittest.TestCase):
    def test_round_trip_keeps_every_note(self):
        chart = compile_source(BASE)
        again = compile_source(to_phil(chart))
        self.assertEqual(
            sum(len(l["notes"]) for l in chart["judgeLineList"]),
            sum(len(l["notes"]) for l in again["judgeLineList"]))

    def test_flags_survive(self):
        self.assertIn("Q0.3'?", to_phil(compile_source(BASE)))

    def test_compiler_padding_is_not_written_back(self):
        text = to_phil(compile_source(BASE))
        self.assertNotIn("-1000000", text)
        self.assertNotIn("100000", text)

    def test_event_values_survive(self):
        source = """
@line L0 z 0
@L0.mv [0:0] 0.5,0.5 lin 0
@L0.mv [0:1] 0.5,0.1 io 2
"""
        again = compile_source(to_phil(compile_source(source)))
        ends = [e["end"] for e in again["judgeLineList"][0]["eventLayers"][0]["moveYEvents"]]
        self.assertIn(-360.0, ends)


class SliceTest(unittest.TestCase):
    SOURCE = """
@line L0 z 0
@L0.mv [0:0] 0.5,0.5 lin 0
@L0.mv [2:0] 0.5,0.2 io 4
@L0.sp [3:0] 2 lin 0
"""

    def test_function_body_is_parameterised(self):
        text = slice_function(compile_source(self.SOURCE), 0, 8, 16, "cut")
        self.assertIn("she:(cut l t) {", text)
        self.assertIn("@$l.my $t", text)

    def test_instant_event_is_kept(self):
        text = slice_function(compile_source(self.SOURCE), 0, 8, 16, "cut")
        self.assertIn("@$l.sp", text)

    def test_outside_window_is_cut(self):
        text = slice_function(compile_source(self.SOURCE), 0, 0, 8, "cut")
        self.assertNotIn("0.2", text)


class PreviewHtmlTest(unittest.TestCase):
    def test_chart_is_embedded(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "p.html"
            write_preview_html(compile_source(BASE), target)
            text = target.read_text(encoding="utf-8")
            self.assertIn('id="phil-chart"', text)
            self.assertIn("judgeLineList", text)


class EasingTest(unittest.TestCase):
    def test_linear_midpoint(self):
        self.assertAlmostEqual(easing_value(1, 0.5), 0.5)

    def test_every_kind_reaches_both_ends(self):
        for kind in range(1, 30):
            self.assertEqual(easing_value(kind, 0.0), 0.0)
            self.assertEqual(easing_value(kind, 1.0), 1.0)


if __name__ == "__main__":
    unittest.main()
