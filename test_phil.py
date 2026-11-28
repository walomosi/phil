# Copyright 2026 walomosi
# Licensed under the Apache License, Version 2.0
# http://www.apache.org/licenses/LICENSE-2.0

import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from phil import (EASING, PhiLError, beat_value, compile_source, easing_value, phira_package,
                  slice_function, strip_comments, to_pec, to_phil, validate_chart,
                  write_chart_and_map, write_preview_html)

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
    def _write(self, work_dir: str, name: str, text: str) -> Path:
        target = Path(work_dir) / name
        target.write_text(text, encoding="utf-8")
        return target

    def test_imported_function_runs(self):
        with tempfile.TemporaryDirectory() as work_dir:
            self._write(work_dir, "lib.phil", "she:(mark l) {\n  @$l.al [0:0] 255 lin 0\n}\n")
            chart_file = self._write(work_dir, "c.phil", "@import lib.phil\n@line L0 z 0\nshe:(mark L0)\n")
            chart = compile_source(chart_file.read_text(encoding="utf-8"), chart_file.parent)
            self.assertTrue(chart["judgeLineList"][0]["eventLayers"][0]["alphaEvents"])

    def test_library_rejects_notes(self):
        with tempfile.TemporaryDirectory() as work_dir:
            self._write(work_dir, "bad.phil", "[0:0]\nQ0.5\n")
            chart_file = self._write(work_dir, "c.phil", "@import bad.phil\n@line L0 z 0\n")
            with self.assertRaises(PhiLError):
                compile_source(chart_file.read_text(encoding="utf-8"), chart_file.parent)

    def test_local_definition_wins(self):
        with tempfile.TemporaryDirectory() as work_dir:
            self._write(work_dir, "lib.phil", "she:(paint l) {\n  @$l.al [0:0] 10 lin 0\n}\n")
            chart_file = self._write(
                work_dir, "c.phil",
                "@import lib.phil\nshe:(paint l) {\n  @$l.al [0:0] 200 lin 0\n}\n@line L0 z 0\nshe:(paint L0)\n")
            chart = compile_source(chart_file.read_text(encoding="utf-8"), chart_file.parent)
            alphas = chart["judgeLineList"][0]["eventLayers"][0]["alphaEvents"]
            self.assertEqual(alphas[-1]["end"], 200.0)

    def test_import_cycle_terminates(self):
        with tempfile.TemporaryDirectory() as work_dir:
            self._write(work_dir, "a.phil", "@import b.phil\nshe:(one l) {\n  @$l.al [0:0] 1 lin 0\n}\n")
            self._write(work_dir, "b.phil", "@import a.phil\nshe:(two l) {\n  @$l.al [0:0] 2 lin 0\n}\n")
            chart_file = self._write(work_dir, "c.phil", "@import a.phil\n@line L0 z 0\nshe:(two L0)\n")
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

    def test_mixed_easing_stays_on_its_own_axis(self):
        source = """
@line L0 z 0
@L0.mx [0:0] 0.5 lin 0
@L0.my [0:0] 0.5 lin 0
@L0.mx [0:1] 0.2 iq 2
@L0.my [0:1] 0.8 oq 2
"""
        chart = compile_source(to_phil(compile_source(source)))
        layer = chart["judgeLineList"][0]["eventLayers"][0]
        moved = [e for e in layer["moveXEvents"] if beat_value(e["startTime"]) == 1.0]
        moved_y = [e for e in layer["moveYEvents"] if beat_value(e["startTime"]) == 1.0]
        self.assertEqual([e["easingType"] for e in moved], [EASING["iq"]])
        self.assertEqual([e["easingType"] for e in moved_y], [EASING["oq"]])

    def test_meta_strings_with_quotes_survive(self):
        source = '''
@meta bpm 120 name "say \\"hi\\" \\\\ C:#tag" level "15"
@line L0 z=0
[0:0]
Q0.5
'''
        chart = compile_source(source)
        self.assertEqual(chart["META"]["name"], 'say "hi" \\ C:#tag')
        text = to_phil(chart)
        again = compile_source(text)
        self.assertEqual(again["META"]["name"], chart["META"]["name"])

    def test_control_char_in_meta_survives(self):
        chart = compile_source('@meta bpm 120 name "a\\x09b"\n@line L0 z=0\n[0:0]\nQ0.5\n')
        self.assertEqual(chart["META"]["name"], "a\tb")
        again = compile_source(to_phil(chart))
        self.assertEqual(again["META"]["name"], "a\tb")

    def test_hitsound_with_quotes_survives(self):
        chart = compile_source('@meta bpm 120\n@line L0 z=0\n[0:0]\nQ0.5 h"a b\\"c\\\\d.wav"\n')
        self.assertEqual(chart["judgeLineList"][0]["notes"][0]["hitsound"], 'a b"c\\d.wav')
        again = compile_source(to_phil(chart))
        self.assertEqual(again["judgeLineList"][0]["notes"][0]["hitsound"], 'a b"c\\d.wav')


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
        with tempfile.TemporaryDirectory() as work_dir:
            target = Path(work_dir) / "p.html"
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


class BpmTest(unittest.TestCase):
    SOURCE = """
@bpm 120
@bpm 240 @at [1:0]
@line L0 z=0
[0:0]
Q0.5
[8:0]
Q0.5
"""

    def test_bpm_list_has_two_points(self):
        chart = compile_source(self.SOURCE)
        self.assertEqual(len(chart["BPMList"]), 2)
        self.assertEqual(chart["BPMList"][1]["startTime"], [4, 0, 1])

    def test_chart_time_integrates_both_sections(self):
        chart = compile_source(self.SOURCE)
        # 前 4 拍 @120 = 2 秒，其余 28 拍 @240 = 7 秒
        self.assertAlmostEqual(chart["chartTime"], 9.0, places=3)


class LayerTest(unittest.TestCase):
    SOURCE = """
@meta bpm 120
@line L0 z=0
@L0.mx [0:0] 0.5 lin 0
layer 1 {
  @L0.mx [0:0] 0.6 lin 4
}
"""

    def test_second_layer_is_separate(self):
        chart = compile_source(self.SOURCE)
        layers = chart["judgeLineList"][0]["eventLayers"]
        self.assertEqual(len(layers), 2)
        self.assertEqual(len(layers[1]["moveXEvents"]), 3)

    def test_empty_layers_stay_in_place(self):
        source = """
@meta bpm 120
@line L0 z=0
layer 3 {
  @L0.al [0:0] 200 lin 0
}
"""
        layers = compile_source(source)["judgeLineList"][0]["eventLayers"]
        self.assertEqual(len(layers), 4)
        self.assertTrue(layers[3]["alphaEvents"])
        for index in range(3):
            self.assertFalse(layers[index]["alphaEvents"])

    def test_unclosed_layer_is_rejected(self):
        source = "@meta bpm 120\n@line L0 z=0\nlayer 2 {\n@L0.mx [0:0] 0.5 lin 0\n"
        with self.assertRaises(PhiLError):
            compile_source(source)


class LineAndNoteAttrTest(unittest.TestCase):
    SOURCE = """
@meta bpm 120
@line L0 z=3 group=1 cover=0 anchor=0.2,0.8 rotate=0
@use L0
[0:0]
Q0.5 s1.5 f2 y40 t255,80,80
"""

    def test_line_options_land_in_json(self):
        line = compile_source(self.SOURCE)["judgeLineList"][0]
        self.assertEqual(line["zOrder"], 3)
        self.assertEqual(line["Group"], 1)
        self.assertEqual(line["isCover"], 0)
        self.assertEqual(line["anchor"], [0.2, 0.8])
        self.assertFalse(line["rotateWithFather"])

    def test_note_extras(self):
        note = compile_source(self.SOURCE)["judgeLineList"][0]["notes"][0]
        self.assertEqual(note["size"], 1.5)
        self.assertEqual(note["speed"], 2.0)
        self.assertEqual(note["yOffset"], 40.0)
        self.assertEqual(note["tint"], [255, 80, 80])

    def test_bad_tint_is_rejected(self):
        with self.assertRaises(PhiLError):
            compile_source("@meta bpm 120\n@line L0 z=0\n[0:0]\nQ0.5 t300,20,20\n")


class PhiraPackageTest(unittest.TestCase):
    SOURCE = """
@music song.mp3
@meta bpm 120 name "pack test" charter "me" level "IN 12.0" difficulty 12
@line L0 z=0
[0:0]
Q0.5
"""

    def test_zip_contains_manifest_and_audio(self):
        with tempfile.TemporaryDirectory() as work_dir:
            root = Path(work_dir)
            (root / "song.mp3").write_bytes(b"ID3fake")
            (root / "chart.phil").write_text(self.SOURCE, encoding="utf-8")
            chart = compile_source(self.SOURCE, root)
            after = phira_package(chart, root / "chart.phil", root, chart.get("_music"))
            self.assertTrue(after.is_file())
            with zipfile.ZipFile(after) as bundle:
                names = set(bundle.namelist())
            self.assertIn("chart.json", names)
            self.assertIn("info.yml", names)
            self.assertIn("song.mp3", names)


class ValidateTest(unittest.TestCase):
    def test_father_cycle_is_caught(self):
        chart = compile_source("@meta bpm 120\n@line L0 z=0 father=L0\n")
        with self.assertRaises(PhiLError):
            validate_chart(chart)

    def test_father_points_nowhere(self):
        chart = compile_source("@meta bpm 120\n@line L0 z=0 father=9\n")
        with self.assertRaises(PhiLError):
            validate_chart(chart)


class DecompileExtrasTest(unittest.TestCase):
    def test_bpm_points_survive_roundtrip(self):
        chart = compile_source(BpmTest.SOURCE)
        text = to_phil(chart)
        self.assertIn("@bpm 240 @at [1:0]", text)
        rebuilt = compile_source(text)
        self.assertEqual(len(rebuilt["BPMList"]), 2)

    def test_layers_survive_roundtrip(self):
        chart = compile_source(LayerTest.SOURCE)
        text = to_phil(chart)
        self.assertIn("layer 1 {", text)
        rebuilt = compile_source(text)
        self.assertEqual(len(rebuilt["judgeLineList"][0]["eventLayers"]), 2)


class ExpressionTest(unittest.TestCase):
    def test_variable_and_arithmetic(self):
        chart = compile_source(
            "@meta bpm 120\n@line L0 z=0\n$x = 0.25\n[0:0]\n"
            "Q($x + 0.25)\n")
        self.assertEqual(chart["judgeLineList"][0]["notes"][0]["positionX"], 0.0)

    def test_functions_inside_parens(self):
        chart = compile_source(
            "@meta bpm 120\n@line L0 z=0\n[0:0]\nQ(0.5 + sin(pi/2)/100)\n")
        self.assertAlmostEqual(chart["judgeLineList"][0]["notes"][0]["positionX"], 13.5)

    def test_unknown_variable_is_reported(self):
        with self.assertRaises(PhiLError):
            compile_source("@meta bpm 120\n@line L0 z=0\n[0:0]\nQ$nope\n")


class RepeatTest(unittest.TestCase):
    SOURCE = """
@meta bpm 120
@line L0 z=0
@grid 1/4
rep 3 {
  Q(0.1 + $i*0.3)
}
"""

    def test_loop_repeats_and_advances(self):
        chart = compile_source(self.SOURCE)
        notes = chart["judgeLineList"][0]["notes"]
        self.assertEqual(len(notes), 3)
        self.assertAlmostEqual(beat_value(notes[2]["startTime"]), 0.5)

    def test_nested_loops_use_outer_and_inner(self):
        chart = compile_source(
            "@meta bpm 120\n@line L0 z=0\n@grid 1/4\n"
            "rep 2 {\n  rep 2 {\n    Q(0.1 + $i*0.2 + $j*0.05)\n  }\n}\n")
        self.assertEqual(len(chart["judgeLineList"][0]["notes"]), 4)
        xs = [n["positionX"] for n in chart["judgeLineList"][0]["notes"]]
        self.assertEqual(len(set(xs)), 4)

    def test_unclosed_loop_is_rejected(self):
        with self.assertRaises(PhiLError):
            compile_source("@meta bpm 120\n@line L0 z=0\nrep 3 {\nQ0.5\n")


class SequenceAndGridTest(unittest.TestCase):
    def test_sequence_spreads_positions(self):
        chart = compile_source("@meta bpm 120\n@line L0 z=0\n@grid 1/4\nQ0.1->0.9 by8\n")
        notes = chart["judgeLineList"][0]["notes"]
        self.assertEqual(len(notes), 8)
        self.assertAlmostEqual(note_x(notes[0]), 0.1)
        self.assertAlmostEqual(note_x(notes[-1]), 0.9)
        self.assertAlmostEqual(beat_value(notes[1]["startTime"]), 0.25)

    def test_seconds_header_converts_back(self):
        chart = compile_source("@meta bpm 240\n@line L0 z=0\n@sec 2.5\nQ0.5\n")
        self.assertAlmostEqual(beat_value(chart["judgeLineList"][0]["notes"][0]["startTime"]), 10.0)


class CopyLineTest(unittest.TestCase):
    SOURCE = """
@meta bpm 120
@line L0 z=0
[0:0]
Q0.2
@L0.mx [0:0] 0.2 lin 0
"""

    def test_mirror_flips_x(self):
        chart = compile_source(self.SOURCE + "@copy L0 as L1 mirror=1\n")
        self.assertEqual(len(chart["judgeLineList"]), 2)
        self.assertAlmostEqual(note_x(chart["judgeLineList"][1]["notes"][0]), 0.8)

    def test_time_shift_moves_events_and_notes(self):
        chart = compile_source(self.SOURCE + "@copy L0 as L1 dt=4\n")
        line = chart["judgeLineList"][1]
        self.assertAlmostEqual(beat_value(line["notes"][0]["startTime"]), 4.0)
        self.assertAlmostEqual(beat_value(line["eventLayers"][0]["moveXEvents"][1]["startTime"]), 4.0)


class ExtendedAndNoteFieldsTest(unittest.TestCase):
    SOURCE = """
@meta bpm 120
@line L0 z=0
[0:0]
Q0.5 T255,0,0 j1.2 h"hit.wav"
@L0.sx [0:0] 0.6 lin 0
"""

    def test_note_fields_land(self):
        note = compile_source(self.SOURCE)["judgeLineList"][0]["notes"][0]
        self.assertEqual(note["tintHitEffects"], [255, 0, 0])
        self.assertEqual(note["judgeArea"], 1.2)
        self.assertEqual(note["hitsound"], "hit.wav")

    def test_scale_goes_to_extended(self):
        line = compile_source(self.SOURCE)["judgeLineList"][0]
        self.assertAlmostEqual(line["extended"]["scaleXEvents"][1]["end"], 0.6)

    def test_new_fields_survive_decompile(self):
        text = to_phil(compile_source(self.SOURCE))
        self.assertIn('h"hit.wav"', text)
        rebuilt = compile_source(text)
        self.assertEqual(rebuilt["judgeLineList"][0]["notes"][0]["judgeArea"], 1.2)


class DefaultEaseTest(unittest.TestCase):
    def test_line_default_ease_is_used(self):
        chart = compile_source(
            "@meta bpm 120\n@line L0 z=0\n@L0.ease oq\n"
            "@L0.mx [0:0] 0.2 0\n@L0.mx +2 0.8 1\n")
        chain = chart["judgeLineList"][0]["eventLayers"][0]["moveXEvents"]
        self.assertEqual(chain[1]["easingType"], EASING["oq"])


class SourceMapTest(unittest.TestCase):
    def test_rows_carry_original_line_numbers(self):
        rows = strip_comments("# head\n\n@meta bpm 120\n\nQ0.5\n", "x.phil")
        self.assertEqual([r.line for r in rows], [3, 5])
        self.assertEqual(rows[0].file, "x.phil")

    def test_inline_comment_keeps_numbering_intact(self):
        rows = strip_comments("Q0.5  # tap\n@meta bpm 120\n")
        self.assertEqual([(r.text, r.line) for r in rows], [("Q0.5", 1), ("@meta bpm 120", 2)])

    def test_repeat_notes_point_at_the_template_line(self):
        chart = compile_source(
            "@meta bpm 120\n@line L0 z=0\n@grid 1/4\nrep 4 {\n  Q(0.1 + $i*0.1)\n}\n")
        self.assertEqual(len(chart["judgeLineList"][0]["notes"]), 4)
        self.assertEqual(set(chart["_philmap"]["notes"].values()), {5})

    def test_macro_output_points_at_the_call(self):
        chart = compile_source(
            "@line L0 z 0\nshe:(blink l t) {\n  @$l.al $t 0 io 0.01\n}\nshe:(blink L0 [1:0])\n")
        self.assertEqual(set(chart["_philmap"]["events"].values()), {5})

    def test_copied_line_points_at_the_directive(self):
        chart = compile_source("@meta bpm 120\n@line L0 z=0\n[0:0]\nQ0.2\n@copy L0 as L1\n")
        self.assertEqual(chart["_philmap"]["notes"]["1:0"], 5)

    def test_note_keys_address_real_notes(self):
        chart = compile_source(
            "@meta bpm 120\n@line L0 z=0\n[0:0]\nQ0.5 / Q0.6\n@L0.mx [0:0] 0.2 lin 0\n")
        lines = chart["judgeLineList"]
        for key in chart["_philmap"]["notes"]:
            line_index, note_index = (int(p) for p in key.split(":"))
            self.assertLess(note_index, len(lines[line_index]["notes"]))

    def test_chart_time_ignores_event_padding(self):
        chart = compile_source("@meta bpm 120\n@line L0 z=0\nQ0.5\n@L0.al [0:0] 255 lin 0\n")
        self.assertLess(chart["chartTime"], 10)

    def test_sidecar_holds_map_and_chart_stays_clean(self):
        with tempfile.TemporaryDirectory() as tmp:
            chart = compile_source("@meta bpm 120\n@line L0 z=0\nQ0.5\n")
            target = Path(tmp) / "t.json"
            sidecar = write_chart_and_map(chart, target, "t.phil")
            self.assertIsNotNone(sidecar)
            raw = target.read_text(encoding="utf-8")
            self.assertNotIn("_philmap", raw)
            self.assertNotIn("_src", raw)
            mapping = json.loads(sidecar.read_text(encoding="utf-8"))
            self.assertEqual(mapping["version"], 1)
            self.assertEqual(mapping["source"], "t.phil")
            self.assertEqual(len(mapping["notes"]), 1)


def note_x(note):
    return round(note["positionX"] / 1350 + 0.5, 4)


if __name__ == "__main__":
    unittest.main()
