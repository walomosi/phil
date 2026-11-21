#!/usr/bin/env python3
"""PhiL compiler: .phil text -> chart.json that Re:PhiEdit opens directly.

Field names and easing numbers follow the Phira chart-format docs for RPE.
Do not "fix" them from memory; RPE silently misloads unknown keys.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import shlex
import sys
from pathlib import Path

NOTE_TYPES = {"Q": 1, "W": 4, "E": 3, "R": 2}

# RPE easingType 1..29. Names are RPE's own, not CSS.
EASING = {
    "lin": 1, "o": 2, "i": 3, "oq": 4, "iq": 5,
    "io": 6, "ios": 6, "ioq": 7, "oc": 8, "ic": 9, "oqt": 10,
    "iqt": 11, "ioc": 12, "ioqt": 13, "oq5": 14, "iq5": 15,
    "oe": 16, "ie": 17, "ocir": 18, "icir": 19, "ob": 20,
    "ib": 21, "iocir": 22, "iob": 23, "oel": 24, "iel": 25,
    "obn": 26, "ibn": 27, "iobn": 28, "ioel": 29,
}

STAGE_W = 1350.0
STAGE_H = 900.0
BEAT_DENOM = 128
TAIL_BEAT = 100000.0
HEAD_BEAT = -1000000.0
MAX_MACRO_DEPTH = 8

NOTE_RE = re.compile(r"^([QWER])([-0-9.,]+)(?:\+([0-9.]+))?(['?]*)(.*)$")
TIME_RE = re.compile(r"^\[(\d+):([0-9.]+)\]$")
REL_TIME_RE = re.compile(r"^\+([0-9.]+)$")
HEAD_RE = re.compile(r"^\[(\d+):([0-9.]+)\]\s*(.*)$")
MACRO_DEF_HEAD = re.compile(r"^she:\(\s*(\w+)\s*((?:\w+\s*)*)\)\s*\{$")
MACRO_CALL = re.compile(r"^she:\(\s*(\w+)\s+([^)]*?)\s*\)$")
EVENT_RE = re.compile(r"^@(\w+)\.(mv|mx|my|rot|al|sp)$")
NOTE_ATTR_RE = re.compile(r"^([vyas])(-?[0-9.]+)$")
NOTE_ATTR_LIMITS = {"a": (0.0, 255.0)}


class PhiLError(Exception):
    pass


def beat_array(value: float, denom: int = BEAT_DENOM) -> list[int]:
    """RPE stores time as [whole, numerator, denominator], all in beats."""
    whole = int(value // 1)
    frac = value - whole
    num = int(round(frac * denom))
    if num >= denom:
        whole += 1
        num -= denom
    # 整除时用 [n,0,1]，RPE 和第三方解析器对分母 0/1 的处理差异最小
    return [whole, 0, 1] if num == 0 else [whole, num, denom]


def beat_value(arr: list[int]) -> float:
    return arr[0] + arr[1] / arr[2]


def stage_x(value: float) -> float:
    return round((value - 0.5) * STAGE_W, 3)


def stage_y(value: float) -> float:
    return round((value - 0.5) * STAGE_H, 3)


def parse_note_attrs(text: str) -> dict[str, float]:
    """note 后缀四件套：v 提前可见拍数 / y 纵向像素 / a 不透明度 / s 尺寸倍率。

    写在引号和问号后面，空格分隔，比如 Q0.5 v2 y40 a200 s0.8。
    """
    attrs: dict[str, float] = {}
    for token in text.split():
        match = NOTE_ATTR_RE.match(token)
        if not match:
            raise PhiLError(f"note 后缀 {token!r} 不认识，只有 v/y/a/s")
        key, raw = match.groups()
        value = float(raw)
        low, high = NOTE_ATTR_LIMITS.get(key, (float("-inf"), float("inf")))
        if not low <= value <= high:
            raise PhiLError(f"note 的 {key} 应在 {low:g}~{high:g}，给了 {value:g}")
        attrs[key] = value
    return attrs


def parse_time(token: str, bar_beats: int) -> float:
    match = TIME_RE.match(token)
    if not match:
        raise PhiLError(f"时间要写成 [小节:拍]，收到 {token!r}")
    return int(match.group(1)) * bar_beats + float(match.group(2))


class PhiLCompiler:
    def __init__(self) -> None:
        self.meta = {
            "RPEVersion": 160,
            "offset": 0,
            "name": "untitled",
            "id": "phil",
            "song": "base.mp3",
            "background": "background.png",
            "composer": "",
            "charter": "",
            "level": "",
        }
        self.bpm = 120.0
        self.bar_beats = 4
        self.lines: dict[str, dict] = {}
        self.line_order: list[str] = []
        self.current_line = "L0"
        self.current_beat = 0.0

    def _declare_line(self, tokens: list[str]) -> None:
        name = tokens[0]
        if name in self.lines:
            raise PhiLError(f"判定线 {name} 重复定义")
        z_order, father = 0, -1
        rest = tokens[1:]
        for i in range(0, len(rest) - 1, 2):
            key, value = rest[i], rest[i + 1]
            if key == "z":
                z_order = int(value)
            elif key == "father":
                father = value
            else:
                raise PhiLError(f"@line 不认识属性 {key}")
        self.lines[name] = {
            "z": z_order,
            "father": father,
            "notes": [],
            "events": {c: [] for c in ("mx", "my", "rot", "al", "sp")},
            "cursor": {c: 0.0 for c in ("mx", "my", "rot", "al", "sp")},
        }
        self.line_order.append(name)
        if name != "L0" or len(self.line_order) == 1:
            self.current_line = name

    def apply_meta(self, tokens: list[str]) -> None:
        if not tokens or len(tokens) % 2:
            raise PhiLError("@meta 要成对的键和值")
        for i in range(0, len(tokens), 2):
            key, raw = tokens[i], tokens[i + 1]
            value = raw.strip('"')
            if key == "bpm":
                self.bpm = float(value)
            elif key == "meter":
                self.bar_beats = int(value)
            elif key == "offset":
                self.meta["offset"] = int(float(value))
            elif key in ("name", "charter", "composer", "song", "level", "id"):
                self.meta[key] = value
            else:
                raise PhiLError(f"@meta 不认识 {key}")

    def _ensure_line(self, name: str) -> dict:
        if name not in self.lines:
            self._declare_line([name, "z", "0"])
        return self.lines[name]

    def place_notes(self, text: str, at_beat: float) -> None:
        line = self._ensure_line(self.current_line)
        for chunk in text.split("/"):
            chunk = chunk.strip()
            if chunk:
                self._add_note(line, chunk, at_beat)

    def _add_note(self, line: dict, token: str, at_beat: float) -> None:
        match = NOTE_RE.match(token)
        if not match:
            raise PhiLError(f"看不懂的 note {token!r}")
        key, positions, hold, flags, attr_text = match.groups()
        note_type = NOTE_TYPES[key]
        above = 2 if "'" in flags else 1
        is_fake = 1 if "?" in flags else 0
        duration = float(hold) if (hold and note_type == 2) else 0.0
        attrs = parse_note_attrs(attr_text)
        for piece in positions.split(","):
            x = float(piece)
            line["notes"].append({
                "type": note_type,
                "above": above,
                "startTime": beat_array(at_beat),
                "endTime": beat_array(at_beat + duration),
                "positionX": stage_x(x),
                "isFake": is_fake,
                "speed": 1.0,
                "size": attrs.get("s", 1.0),
                "alpha": int(attrs.get("a", 255)),
                "visibleTime": attrs.get("v", 999999.0),
                "yOffset": attrs.get("y", 0.0),
            })

    def add_event(self, head: str, tokens: list[str]) -> None:
        match = EVENT_RE.match(head)
        if not match:
            raise PhiLError(f"事件头要写成 @线.通道，收到 {head!r}")
        line_name, channel = match.groups()
        line = self._ensure_line(line_name)
        if len(tokens) < 4:
            raise PhiLError(f"{head} 缺字段，至少要 起点 值 缓动 时长")
        start_token = tokens[0]
        values = [piece for token in tokens[1:-2] for piece in token.split(",") if piece]
        easing_name = tokens[-2]
        duration = float(tokens[-1])
        if easing_name not in EASING:
            raise PhiLError(f"缓动 {easing_name!r} 不在表里")

        if REL_TIME_RE.match(start_token):
            start_beat = line["cursor"][channel] + float(REL_TIME_RE.match(start_token).group(1))
        else:
            start_beat = parse_time(start_token, self.bar_beats)

        if channel == "mv":
            if len(values) != 2:
                raise PhiLError(f"{head} 需要 x,y 两个值")
            x, y = (float(v) for v in values)
            self._push_event(line, "mx", start_beat, duration, stage_x(x), self._last_value(line, "mx"), EASING[easing_name])
            self._push_event(line, "my", start_beat, duration, stage_y(y), self._last_value(line, "my"), EASING[easing_name])
            return

        if len(values) != 1:
            raise PhiLError(f"{head} 只要一个值")
        target = float(values[0])
        if channel == "mx":
            target = stage_x(target)
        elif channel == "my":
            target = stage_y(target)
        self._push_event(line, channel, start_beat, duration, target, self._last_value(line, channel), EASING[easing_name])

    @staticmethod
    def _last_value(line: dict, channel: str) -> float:
        """下一段的起点值要接上一条事件的结束值。cursor 记的是时间，别混用。"""
        chain = line["events"][channel]
        return chain[-1]["end"] if chain else 0.0

    def _push_event(self, line: dict, channel: str, start: float, duration: float,
                    target: float, previous: float, easing: int) -> None:
        if start < 0:
            raise PhiLError("事件起点不能是负拍")
        line["events"][channel].append({
            "startTime": beat_array(start),
            "endTime": beat_array(start + duration),
            "start": round(previous, 3),
            "end": round(target, 3),
            "easingType": easing,
        })
        line["cursor"][channel] = start + duration

    def to_chart(self) -> dict:
        judge_lines = []
        for name in self.line_order:
            line = self.lines[name]
            # 五个通道键要齐，哪怕空数组。少一个键 RPE 那边读不出来。
            layer = {}
            for key, field in (
                ("mx", "moveXEvents"),
                ("my", "moveYEvents"),
                ("rot", "rotateEvents"),
                ("al", "alphaEvents"),
                ("sp", "speedEvents"),
            ):
                chain = line["events"].get(key) or []
                layer[field] = self._finish_chain(chain) if chain else []
            judge_lines.append({
                "Group": 0,
                "Name": name,
                "Texture": "line.png",
                "anchor": [0.5, 0.5],
                "eventLayers": [layer],
                "father": self._father_index(line["father"]),
                "isCover": 0,
                "notes": line["notes"],
                "numOfNotes": len(line["notes"]),
                "zOrder": line["z"],
            })
        return {
            "BPMList": [{"bpm": self.bpm, "startTime": [0, 0, 1]}],
            "META": self.meta,
            "chartTime": 0.0,
            "judgeLineGroup": [],
            "judgeLineList": judge_lines,
            "timeTags": [],
            "xybind": False,
        }

    @staticmethod
    def _channel_field(key: str) -> str:
        return {
            "mx": "moveXEvents",
            "my": "moveYEvents",
            "rot": "rotateEvents",
            "al": "alphaEvents",
            "sp": "speedEvents",
        }[key]

    def _father_index(self, father: str | int) -> int:
        if isinstance(father, int):
            return father
        return self.line_order.index(father)

    @staticmethod
    def _finish_chain(events: list[dict]) -> list[dict]:
        """RPE 逐事件取第一个命中区间；中间留空档就会回落到默认值 0。

        所以这里把每条通道补成首尾相接的完整时间线，空档用前一条的末值填。
        """
        if not events:
            return []
        events.sort(key=lambda e: beat_value(e["startTime"]))
        filled = [events[0]]
        for nxt in events[1:]:
            prev = filled[-1]
            if beat_value(prev["endTime"]) < beat_value(nxt["startTime"]) - 1e-9:
                filled.append({
                    "startTime": list(prev["endTime"]),
                    "endTime": list(nxt["startTime"]),
                    "start": prev["end"],
                    "end": prev["end"],
                    "easingType": 1,
                })
            filled.append(nxt)

        first, last = filled[0], filled[-1]
        head = {
            "startTime": beat_array(HEAD_BEAT),
            "endTime": list(first["startTime"]),
            "start": first["start"],
            "end": first["start"],
            "easingType": 1,
        }
        tail = {
            "startTime": list(last["endTime"]),
            "endTime": beat_array(TAIL_BEAT),
            "start": last["end"],
            "end": last["end"],
            "easingType": 1,
        }
        return [head] + filled + [tail]


PEC_WIDTH = 2048.0
PEC_HEIGHT = 1400.0
PEC_MID_X = 1024.0
PEC_MID_Y = 700.0
PEC_SPEED_BASE = 10.0
PEC_NOTE_TICK = 32.0
PEC_MAX_LINES = 30


def pec_x(position_x: float) -> float:
    """RPE 的 ±675 摊到 PEC 的 0~2048，中心落在 1024。"""
    return round(PEC_MID_X + position_x / (STAGE_W / 2) * PEC_MID_X, 3)


def pec_y(rpe_y: float) -> float:
    """PEC 的 y 轴朝下，RPE 的 ±450 摊到 700±700。"""
    return round(PEC_MID_Y - rpe_y / (STAGE_H / 2) * PEC_MID_Y, 3)


def _ease_out_bounce(t: float) -> float:
    n1, d1 = 7.5625, 2.75
    if t < 1 / d1:
        return n1 * t * t
    if t < 2 / d1:
        t -= 1.5 / d1
        return n1 * t * t + 0.75
    if t < 2.5 / d1:
        t -= 2.25 / d1
        return n1 * t * t + 0.9375
    t -= 2.625 / d1
    return n1 * t * t + 0.984375


def _ease_poly(kind: int, t: float) -> float:
    """1~15：Linear / Sine / Quad / Cubic / Quart / Quint 及其 In-Out 变体。"""
    if kind == 1:
        return t
    if kind == 2:
        return math.sin(t * math.pi / 2)
    if kind == 3:
        return 1 - math.cos(t * math.pi / 2)
    if kind == 4:
        return 1 - (1 - t) ** 2
    if kind == 5:
        return t ** 2
    if kind == 6:
        return (1 - math.cos(math.pi * t)) / 2
    if kind == 7:
        return 2 * t * t if t < 0.5 else 1 - 2 * (1 - t) ** 2
    if kind == 8:
        return 1 - (1 - t) ** 3
    if kind == 9:
        return t ** 3
    if kind == 10:
        return 1 - (1 - t) ** 4
    if kind == 11:
        return t ** 4
    if kind == 12:
        return 4 * t ** 3 if t < 0.5 else 1 - 4 * (1 - t) ** 3
    if kind == 13:
        return 8 * t ** 4 if t < 0.5 else 1 - 8 * (1 - t) ** 4
    if kind == 14:
        return 1 - (1 - t) ** 5
    return t ** 5


def _ease_expo_circ(kind: int, t: float) -> float:
    """16~19：Expo 与 Circ。分母取 2^(10t) 是为了跟 easings.net 对齐。"""
    if kind == 16:
        return 1 - 2 ** (-10 * t)
    if kind == 17:
        return 2 ** (10 * (t - 1))
    if kind == 18:
        return math.sqrt(1 - (t - 1) ** 2)
    return 1 - math.sqrt(1 - t * t)


def _ease_back_elastic(kind: int, t: float) -> float:
    """20~29：Back / Elastic / Bounce，含各自的三段式 In-Out。"""
    c1, c3 = 1.70158, 2.70158
    if kind in (20, 21):
        if kind == 20:
            return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2
        return c3 * t ** 3 - c1 * t ** 2
    if kind == 23:
        c2 = c1 * 1.525
        if t < 0.5:
            return (2 * t) ** 2 * ((c2 + 1) * 2 * t - c2) / 2
        return ((2 * t - 2) ** 2 * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2
    if kind == 22:
        if t < 0.5:
            return (1 - math.sqrt(1 - (2 * t) ** 2)) / 2
        return (math.sqrt(1 - (-2 * t + 2) ** 2) + 1) / 2
    if kind in (24, 25):
        wave = math.sin((t * 10 - 0.75) * (2 * math.pi / 3))
        if kind == 24:
            return -2 ** (-10 * t) * wave + 1
        return 2 ** (10 * t - 10) * wave
    if kind == 26:
        return _ease_out_bounce(t)
    if kind == 27:
        return 1 - _ease_out_bounce(1 - t)
    if kind == 28:
        if t < 0.5:
            return (1 - _ease_out_bounce(1 - 2 * t)) / 2
        return (1 + _ease_out_bounce(2 * t - 1)) / 2
    wave = math.sin((t * 20 - 10.75) * (2 * math.pi / 4.5))
    if t < 0.5:
        return -(2 ** (20 * t - 10) * wave) / 2
    return (2 ** (-20 * t + 10) * wave) / 2 + 1


def easing_value(kind: int, t: float) -> float:
    """按 RPE 的缓动编号求进度；PEC 只认编号，所以这里必须自己算。"""
    if t <= 0.0:
        return 0.0
    if t >= 1.0:
        return 1.0
    if kind <= 15:
        return _ease_poly(kind, t)
    if kind <= 19:
        return _ease_expo_circ(kind, t)
    return _ease_back_elastic(kind, t)


def _num(value: float) -> str:
    """PEC 里 -0.000 会让某些解析器读出负零，统一压成正的。"""
    text = f"{value:.3f}"
    return "0.000" if text == "-0.000" else text


def _layer0(line: dict) -> dict:
    layers = line.get("eventLayers") or []
    return layers[0] if layers else {}


def _chain_edges(events: list[dict]) -> set[float]:
    edges: set[float] = set()
    for ev in events:
        edges.add(beat_value(ev["startTime"]))
        edges.add(beat_value(ev["endTime"]))
    return edges


def _event_value(events: list[dict], beat: float) -> float:
    """PEC 把 XY 合成一条缓动，合成前得先知道两通道在分界拍上的值。

    区间取左闭右开：事件结束的那一拍已经是下一段的新值，取错会出现一帧旧状态。
    """
    if not events:
        return 0.0
    for ev in events:
        start = beat_value(ev["startTime"])
        end = beat_value(ev["endTime"])
        if start - 1e-9 <= beat < end - 1e-9:
            progress = (beat - start) / (end - start)
            return ev["start"] + (ev["end"] - ev["start"]) * easing_value(ev["easingType"], progress)
    return events[-1]["end"]


def _easing_between(x_events: list[dict], y_events: list[dict], t0: float, t1: float) -> int:
    """X 通道的段优先，因为 cm 只有一条缓动，位置误差主要看 X 的走向。"""
    for events in (x_events, y_events):
        for ev in events:
            if abs(beat_value(ev["startTime"]) - t0) < 1e-6 and abs(beat_value(ev["endTime"]) - t1) < 1e-6:
                return ev["easingType"]
    return 1


def _pec_move_rows(line_index: int, x_events: list[dict], y_events: list[dict]) -> list[str]:
    edges = sorted(_chain_edges(x_events) | _chain_edges(y_events))
    rows: list[str] = []
    for t0, t1 in zip(edges, edges[1:]):
        x0, x1 = pec_x(_event_value(x_events, t0)), pec_x(_event_value(x_events, t1))
        y0, y1 = pec_y(_event_value(y_events, t0)), pec_y(_event_value(y_events, t1))
        if abs(x1 - x0) < 1e-6 and abs(y1 - y0) < 1e-6:
            continue
        if t1 - t0 < 1e-9:
            rows.append(f"cp {line_index} {_num(t0)} {_num(x1)} {_num(y1)}")
            continue
        easing = _easing_between(x_events, y_events, t0, t1)
        rows.append(f"cm {line_index} {_num(t0)} {_num(t1)} {_num(x1)} {_num(y1)} {easing}")
    return rows


def _pec_rotate_rows(line_index: int, events: list[dict]) -> list[str]:
    rows: list[str] = []
    for ev in events:
        if abs(ev["start"] - ev["end"]) < 1e-6:
            continue
        t0, t1 = beat_value(ev["startTime"]), beat_value(ev["endTime"])
        angle = -ev["end"]  # PEC 顺时针为正，RPE 反过来
        if t1 - t0 < 1e-9:
            rows.append(f"cd {line_index} {_num(t0)} {_num(angle)}")
        else:
            rows.append(f"cr {line_index} {_num(t0)} {_num(t1)} {_num(angle)} {ev['easingType']}")
    return rows


def _pec_alpha_rows(line_index: int, events: list[dict]) -> list[str]:
    rows: list[str] = []
    for ev in events:
        if abs(ev["start"] - ev["end"]) < 1e-6:
            continue
        t0, t1 = beat_value(ev["startTime"]), beat_value(ev["endTime"])
        if t1 - t0 < 1e-9:
            rows.append(f"ca {line_index} {_num(t0)} {_num(ev['end'])}")
        else:
            rows.append(f"cf {line_index} {_num(t0)} {_num(t1)} {_num(ev['end'])}")
    return rows


def _pec_speed_rows(line_index: int, events: list[dict]) -> list[str]:
    """PEC 的速度没有缓动，只能把每段起点当瞬时事件写。"""
    rows: list[str] = []
    for ev in events:
        if abs(ev["start"] - ev["end"]) < 1e-6:
            continue
        t0 = beat_value(ev["startTime"])
        rows.append(f"cv {line_index} {_num(t0)} {_num(PEC_SPEED_BASE * ev['end'])}")
    return rows


def _pec_note_rows(line_index: int, notes: list[dict]) -> list[str]:
    rows: list[str] = []
    for note in notes:
        beat = beat_value(note["startTime"]) * PEC_NOTE_TICK
        x = pec_x(note["positionX"])
        side = 1 if note["above"] == 1 else 2
        tail = ""
        if abs(note["speed"] - 1.0) > 1e-6:
            tail += f"\n# {note['speed']:.2f}"
        if abs(note["size"] - 1.0) > 1e-6:
            tail += f"\n& {note['size']:.2f}"
        if note["type"] == 2:
            end = beat_value(note["endTime"]) * PEC_NOTE_TICK
            rows.append(f"n2 {line_index} {_num(beat)} {_num(end)} {_num(x)} {side} {note['isFake']}{tail}")
        else:
            rows.append(f"n{note['type']} {line_index} {_num(beat)} {_num(x)} {side} {note['isFake']}{tail}")
    return rows


def _pins_zero(events: list[dict], value: float) -> bool:
    """0 拍上已经有同值的瞬时事件，锚点再写一遍就是重复行。"""
    for ev in events:
        if abs(beat_value(ev["startTime"])) > 1e-9:
            continue
        if abs(ev["start"] - ev["end"]) < 1e-6 and abs(ev["end"] - value) < 1e-6:
            return True
    return False


def _pec_anchor_rows(line_index: int, layer: dict) -> list[str]:
    """PEC 没有默认值，不先钉一条 0 拍锚点，线会从原点飞进来。"""
    x_events = layer.get("moveXEvents", [])
    y_events = layer.get("moveYEvents", [])
    rot_events = layer.get("rotateEvents", [])
    alpha_events = layer.get("alphaEvents", [])
    speed_events = layer.get("speedEvents", [])
    x = pec_x(_event_value(x_events, 0.0)) if x_events else pec_x(0.0)
    y = pec_y(_event_value(y_events, 0.0)) if y_events else pec_y(0.0)
    angle = -_event_value(rot_events, 0.0) if rot_events else 0.0
    alpha = _event_value(alpha_events, 0.0) if alpha_events else 255.0
    speed = PEC_SPEED_BASE * _event_value(speed_events, 0.0) if speed_events else PEC_SPEED_BASE
    rows = [
        f"cp {line_index} 0.000 {_num(x)} {_num(y)}",
        f"cd {line_index} 0.000 {_num(angle)}",
    ]
    if not _pins_zero(alpha_events, alpha):
        rows.append(f"ca {line_index} 0.000 {_num(alpha)}")
    if not _pins_zero(speed_events, _event_value(speed_events, 0.0) if speed_events else 1.0):
        rows.append(f"cv {line_index} 0.000 {_num(speed)}")
    return rows


def to_pec(chart: dict) -> str:
    """RPE json 转 PEC 文本；字段顺序按 PE 文档，第一行是 offset。"""
    lines = chart["judgeLineList"]
    if len(lines) > PEC_MAX_LINES:
        raise PhiLError(f"PEC 最多 {PEC_MAX_LINES} 条判定线，这份有 {len(lines)} 条")
    rows = [str(int(chart["META"].get("offset", 0)))]
    rows.append(f"bp 0.000 {_num(chart['BPMList'][0]['bpm'])}")
    for index, line in enumerate(lines):
        layer = _layer0(line)
        rows += _pec_anchor_rows(index, layer)
        rows += _pec_move_rows(index, layer.get("moveXEvents", []), layer.get("moveYEvents", []))
        rows += _pec_rotate_rows(index, layer.get("rotateEvents", []))
        rows += _pec_alpha_rows(index, layer.get("alphaEvents", []))
        rows += _pec_speed_rows(index, layer.get("speedEvents", []))
    for index, line in enumerate(lines):
        rows += _pec_note_rows(index, line["notes"])
    return "\n".join(rows) + "\n"


def split_fields(text: str) -> list[str]:
    """@meta 的值允许带空格，按 shell 分词把引号内的一整段当单个字段。"""
    return shlex.split(text, posix=False)


def strip_comments(source: str) -> list[str]:
    rows = []
    for raw in source.splitlines():
        line = raw.split("#", 1)[0].rstrip()
        if line.strip():
            rows.append(line)
    return rows


def extract_macros(rows: list[str]) -> tuple[list[str], dict[str, tuple[list[str], list[str]]]]:
    macros: dict[str, tuple[list[str], list[str]]] = {}
    rest: list[str] = []
    idx = 0
    while idx < len(rows):
        row = rows[idx].strip()
        match = MACRO_DEF_HEAD.match(row)
        if not match:
            rest.append(rows[idx])
            idx += 1
            continue
        name, params_raw = match.groups()
        params = params_raw.split()
        body: list[str] = []
        idx += 1
        while idx < len(rows) and rows[idx].strip() != "}":
            body.append(rows[idx])
            idx += 1
        if idx >= len(rows):
            raise PhiLError(f"函数 {name} 的花括号没闭合")
        if name in macros:
            raise PhiLError(f"函数 {name} 重复定义")
        macros[name] = (params, body)
        idx += 1
    return rest, macros


def expand_macro(row: str, macros: dict[str, tuple[list[str], list[str]]], depth: int = 0) -> list[str]:
    if depth > MAX_MACRO_DEPTH:
        raise PhiLError("函数展开超过 8 层，可能是自己调自己")
    match = MACRO_CALL.match(row.strip())
    if not match:
        return [row]
    name, args_raw = match.groups()
    if name not in macros:
        raise PhiLError(f"调用了没定义的函数 {name}")
    params, body = macros[name]
    args = args_raw.split()
    if len(args) != len(params):
        raise PhiLError(f"{name} 要 {len(params)} 个参数，给了 {len(args)}")
    bound = body
    for param, arg in zip(params, args):
        bound = [chunk.replace(f"${param}", arg) for chunk in bound]
    expanded: list[str] = []
    for chunk in bound:
        expanded.extend(expand_macro(chunk, macros, depth + 1))
    return expanded


def compile_source(source: str) -> dict:
    rows = strip_comments(source)
    rows, macros = extract_macros(rows)
    flat: list[str] = []
    for row in rows:
        flat.extend(expand_macro(row, macros))

    compiler = PhiLCompiler()
    for raw in flat:
        row = raw.strip()
        if row == "}":
            raise PhiLError("多了一个 }")
        head = HEAD_RE.match(row)
        if head:
            compiler.current_beat = parse_time(f"[{head.group(1)}:{head.group(2)}]", compiler.bar_beats)
            tail = head.group(3).strip()
            if tail:
                compiler.place_notes(tail, compiler.current_beat)
            continue
        if row.startswith("@meta"):
            compiler.apply_meta(split_fields(row[len("@meta"):]))
            continue
        if row.startswith("@line"):
            compiler._declare_line(row[len("@line"):].split())
            continue
        if row.startswith("@use"):
            name = row[len("@use"):].split()[0]
            if name not in compiler.lines:
                raise PhiLError(f"@use 指向了未声明的线 {name}")
            compiler.current_line = name
            continue
        if row.startswith("@"):
            parts = row.split()
            compiler.add_event(parts[0], parts[1:])
            continue
        if row.startswith("she:"):
            raise PhiLError("函数定义会被先抽走，走到这里说明写法有问题")
        compiler.place_notes(row, compiler.current_beat)
    return compiler.to_chart()


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(prog="phil", description="PhiL -> RPE chart.json / PEC")
    sub = parser.add_subparsers(dest="command", required=True)
    build = sub.add_parser("build", help="compile a .phil file to RPE json")
    build.add_argument("source")
    build.add_argument("-o", "--output")
    build.add_argument("--check", action="store_true", help="compile but write nothing")
    pec = sub.add_parser("pec", help="compile a .phil file to PEC text")
    pec.add_argument("source")
    pec.add_argument("-o", "--output")
    pec.add_argument("--check", action="store_true", help="compile but write nothing")
    args = parser.parse_args()

    path = Path(args.source)
    if not path.is_file():
        print(f"找不到 {path}", file=sys.stderr)
        return 2
    try:
        chart = compile_source(path.read_text(encoding="utf-8"))
    except PhiLError as err:
        print(f"{path.name}: {err}", file=sys.stderr)
        return 1

    notes = sum(len(line["notes"]) for line in chart["judgeLineList"])
    print(f"{path.name}: {len(chart['judgeLineList'])} 条线, {notes} 个 note")
    if args.check:
        return 0

    if args.command == "pec":
        try:
            text = to_pec(chart)
        except PhiLError as err:
            print(f"{path.name}: {err}", file=sys.stderr)
            return 1
        target = Path(args.output) if args.output else path.with_suffix(".pec")
        target.write_text(text, encoding="utf-8")
        print(f"-> {target}")
        return 0

    target = Path(args.output) if args.output else path.with_suffix(".json")
    target.write_text(json.dumps(chart, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"-> {target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
