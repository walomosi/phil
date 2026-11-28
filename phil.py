#!/usr/bin/env python3
# Copyright 2026 walomosi
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
"""PhiL compiler: .phil text -> chart.json that Re:PhiEdit opens directly.

Field names and easing numbers follow the Phira chart-format docs for RPE.
Do not "fix" them from memory; RPE silently misloads unknown keys.
"""

from __future__ import annotations

import argparse
import base64
import copy as _copy
import functools
import http.server
import json
import math
import re
import shutil
import socketserver
import subprocess
import sys
import threading
import zipfile
from pathlib import Path
from typing import NamedTuple
from urllib.parse import quote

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

# 编号反查代号。io 和 ios 都是 6，取先出现的那个。
EASING_NAME = {}
for _name, _num in EASING.items():
    EASING_NAME.setdefault(_num, _name)

NOTE_RE = re.compile(r"^([QWER])([-0-9.,]+)(?:\+([0-9.]+))?(['?]*)(.*)$")
TIME_RE = re.compile(r"^\[([^:\]]+):([^\]]+)\]$")
REL_TIME_RE = re.compile(r"^\+([0-9.]+)$")
HEAD_RE = re.compile(r"^\[([^:\]]+):([^\]]+)\]\s*(.*)$")
MACRO_DEF_HEAD = re.compile(r"^she:\(\s*(\w+)\s*((?:\w+\s*)*)\)\s*\{$")
MACRO_CALL = re.compile(r"^she:\(\s*(\w+)\s+([^)]*?)\s*\)$")
EVENT_RE = re.compile(r"^@(\w+)\.(mv|mx|my|rot|al|sp|sx|sy)$")
NOTE_ATTR_RE = re.compile(r"^([vyasfj])(.+)$")
NOTE_TINT_RE = re.compile(r"^t(.+)$")
NOTE_HITFX_RE = re.compile(r"^T(.+)$")
NOTE_HIT_RE = re.compile(r'^h"?(.+?)"?$')
NOTE_ATTR_LIMITS = {"a": (0.0, 255.0), "s": (0.0, 4.0), "f": (0.0, 10.0), "j": (0.0, 10.0)}
IMPORT_RE = re.compile(r"^@import\s+(\S.*)$")
MUSIC_RE = re.compile(r'^@music\s+"?(.+?)"?$')
BPM_AT_RE = re.compile(r"^@at\s+\[([^:\]]+):([^\]]+)\]$")
CHANNELS = ("mx", "my", "rot", "al", "sp")
EXTENDED_CHANNELS = ("sx", "sy")
LAYER_RE = re.compile(r"^layer\s+([0-9]+)\s*\{")
REP_RE = re.compile(r"^rep\s+(\d+)\s*(?:as\s+(\w+))?\s*\{$")
ASSIGN_RE = re.compile(r"^\$(\w+)\s*=\s*(.+)$")
SEQ_RE = re.compile(r"^([QWER])([^'?\s]+?)->([^'?\s]+?)\s*by\s*(\d+)(['?]*)(.*)$")
LOOP_VARS = ("i", "j", "k", "l")


def fresh_layer() -> dict:
    return {"events": {c: [] for c in CHANNELS}, "cursor": {c: 0.0 for c in CHANNELS}}


class PhiLError(Exception):
    pass


class Row(NamedTuple):
    """One logical source line plus where it sits.

    Everything between strip_comments and the compiler thread these instead of
    bare strings, so a note that comes out of a rep block or a macro call can
    still name the line a charter actually typed. file is empty for the chart
    being compiled, and holds the library path for anything pulled in by
    @import - those rows are remapped to the call site anyway, see expand_macro.
    """

    text: str
    line: int
    file: str = ""


def beat_array(field_value: float, denom: int = BEAT_DENOM) -> list[int]:
    """RPE stores time as [whole, numerator, denominator], all in beats."""
    whole = int(field_value // 1)
    frac = field_value - whole
    num = int(round(frac * denom))
    if num >= denom:
        whole += 1
        num -= denom
    # 整除时用 [n,0,1]，RPE 和第三方解析器对分母 0/1 的处理差异最小
    return [whole, 0, 1] if num == 0 else [whole, num, denom]


def beat_value(arr: list[int]) -> float:
    return arr[0] + arr[1] / arr[2]


def stage_x(field_value: float) -> float:
    return round((field_value - 0.5) * STAGE_W, 3)


def stage_y(field_value: float) -> float:
    return round((field_value - 0.5) * STAGE_H, 3)


_EXPR_TOKEN = re.compile(
    r"\s*(\d+(?:\.\d+)?|\.\d+|\$[A-Za-z_]\w*|[A-Za-z_]\w*|[+\-*/%^(),])")
CONSTANTS = {"pi": math.pi, "e": math.e, "tau": math.tau}
FUNCTIONS = {
    "abs": abs, "sin": math.sin, "cos": math.cos, "tan": math.tan,
    "sqrt": math.sqrt, "floor": math.floor, "ceil": math.ceil,
    "round": round, "min": min, "max": max, "log": math.log,
    "atan2": math.atan2, "pow": pow,
}


def _expr_tokens(text: str) -> list[str]:
    tokens: list[str] = []
    cursor = 0
    while cursor < len(text):
        match = _EXPR_TOKEN.match(text, cursor)
        if not match:
            raise PhiLError(f"表达式里有个不认识的字符 {text[cursor]!r}：{text}")
        tokens.append(match.group(1))
        cursor = match.end()
    return tokens


class _ExprParser:
    """递归下降，四则、括号、乘方和几个函数就够了。不用 eval，免得谱面文件变成代码入口。"""

    def __init__(self, tokens: list[str], variables: dict | None = None) -> None:
        self.tokens = tokens
        self.pos = 0
        self.variables = variables or {}

    def peek(self) -> str:
        return self.tokens[self.pos] if self.pos < len(self.tokens) else ""

    def take(self, expected: str | None = None) -> str:
        token = self.peek()
        if not token:
            raise PhiLError("表达式写到一半断了")
        if expected is not None and token != expected:
            raise PhiLError(f"表达式缺 {expected!r}，这里有 {token!r}")
        self.pos += 1
        return token

    def parse(self) -> float:
        field_value = self.add()
        if self.pos != len(self.tokens):
            raise PhiLError(f"表达式后面多出来 {self.peek()!r}")
        return field_value

    def add(self) -> float:
        field_value = self.mul()
        while self.peek() in ("+", "-"):
            op = self.take()
            right = self.mul()
            field_value = field_value + right if op == "+" else field_value - right
        return field_value

    def mul(self) -> float:
        field_value = self.unary()
        while self.peek() in ("*", "/", "%"):
            op = self.take()
            right = self.unary()
            if op == "*":
                field_value *= right
            elif op == "/":
                if abs(right) < 1e-12:
                    raise PhiLError("表达式里除以 0 了")
                field_value /= right
            else:
                if abs(right) < 1e-12:
                    raise PhiLError("表达式里对 0 取余了")
                field_value %= right
        return field_value

    def unary(self) -> float:
        if self.peek() in ("+", "-"):
            op = self.take()
            return self.unary() if op == "+" else -self.unary()
        return self.power()

    def power(self) -> float:
        base = self.atom()
        if self.peek() == "^":
            self.take()
            return base ** self.unary()
        return base

    def atom(self) -> float:
        token = self.take()
        if token == "(":
            field_value = self.add()
            self.take(")")
            return field_value
        if token.startswith("$"):
            name = token[1:]
            if name not in self.variables:
                raise PhiLError(f"变量 ${name} 还没赋值")
            return float(self.variables[name])
        if token[0].isdigit() or token[0] == ".":
            return float(token)
        if token in CONSTANTS:
            return CONSTANTS[token]
        if token in FUNCTIONS:
            self.take("(")
            argument_words = [self.add()]
            while self.peek() == ",":
                self.take()
                argument_words.append(self.add())
            self.take(")")
            try:
                return float(FUNCTIONS[token](*argument_words))
            except TypeError as err:
                raise PhiLError(f"函数 {token} 的参数不对：{err}") from err
        raise PhiLError(f"表达式里不认识 {token!r}")


def evaluate(expr: object, variables: dict | None = None) -> float:
    """数值字段都走这里：先试纯数字，不行再按表达式算。$变量 从当前作用域取。"""
    text = str(expr).strip()
    if not text:
        raise PhiLError("这里缺一个数值")
    try:
        return float(text)
    except ValueError:
        pass
    try:
        return _ExprParser(_expr_tokens(text), variables).parse()
    except ZeroDivisionError as err:
        raise PhiLError(f"表达式 {text!r} 除零了") from err


def _tint_channels(token: str, label: str, variables: dict | None) -> list[int]:
    parts = [piece for piece in token.split(",") if piece]
    if len(parts) != 3:
        raise PhiLError(f"{label} 要写成 R,G,B 三个数，收到 {token!r}")
    values = [int(round(evaluate(piece, variables))) for piece in parts]
    if any(field_value < 0 or field_value > 255 for field_value in values):
        raise PhiLError(f"{label} 的每个分量要在 0~255，收到 {token!r}")
    return values


def split_top_level(text: str, sep: str) -> list[str]:
    """按 sep 切开，括号里的不算——表达式里会有 / 和 ,。"""
    pieces: list[str] = []
    depth = 0
    start = 0
    for index, ch in enumerate(text):
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        elif ch == sep and depth == 0:
            pieces.append(text[start:index])
            start = index + 1
    pieces.append(text[start:])
    return [piece.strip() for piece in pieces if piece.strip()]


def _unescape(text: str) -> str:
    out: list[str] = []
    index = 0
    while index < len(text):
        if text[index] == "\\":
            index = _read_escape(text, index, out)
        else:
            out.append(text[index])
            index += 1
    return "".join(out)


def split_outside(text: str) -> list[str]:
    """按空格切，但括号和引号里的空格不算分隔——note 里会有 y(20 + $i) 这种写法。"""
    pieces: list[str] = []
    depth = 0
    quoted = False
    start = 0
    index = 0
    while index < len(text):
        ch = text[index]
        if ch == "\\" and quoted:
            index += 2
            continue
        if ch == '"':
            quoted = not quoted
        elif quoted:
            pass
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        elif ch == " " and depth == 0:
            piece = text[start:index].strip()
            if piece:
                pieces.append(piece)
            start = index + 1
        index += 1
    tail = text[start:].strip()
    if tail:
        pieces.append(tail)
    return pieces


def parse_note_attrs(text: str, variables: dict | None = None) -> dict:
    """note 后缀：v 提前可见拍数 / y 纵向像素（正数向上）/ a 不透明度 / s 尺寸 /
    f 下落倍率 / j 判定宽度 / t 染色 / T 打击特效色 / h"音效文件"。
    """
    attrs: dict = {}
    for token in split_outside(text):
        hitfx = NOTE_HITFX_RE.match(token)
        if hitfx and token.startswith("T"):
            attrs["tint_hit"] = _tint_channels(hitfx.group(1), "T", variables)
            continue
        tint = NOTE_TINT_RE.match(token)
        if tint and token.startswith("t"):
            attrs["tint"] = _tint_channels(tint.group(1), "tint", variables)
            continue
        hit = NOTE_HIT_RE.match(token)
        if hit and token.startswith("h"):
            name = _unescape(hit.group(1).strip('"'))
            if not name:
                raise PhiLError("h 后面要跟音效文件名")
            attrs["hitsound"] = name
            continue
        match = NOTE_ATTR_RE.match(token)
        if not match:
            raise PhiLError(f"note 后缀 {token!r} 不认识，只有 v/y/a/s/f/j/t/T/h")
        key, raw = match.groups()
        field_value = evaluate(raw, variables)
        low, high = NOTE_ATTR_LIMITS.get(key, (float("-inf"), float("inf")))
        if not low <= field_value <= high:
            raise PhiLError(f"note 的 {key} 应在 {low:g}~{high:g}，给了 {field_value:g}")
        attrs[key] = field_value
    return attrs


def parse_time(token: str, bar_beats: int, variables: dict | None = None) -> float:
    match = TIME_RE.match(token)
    if not match:
        raise PhiLError(f"时间要写成 [小节:拍]，收到 {token!r}")
    bar = evaluate(match.group(1), variables)
    rest = evaluate(match.group(2), variables)
    return bar * bar_beats + rest


class PhiLCompiler:
    def __init__(self) -> None:
        self.meta = {
            "RPEVersion": 160,
            "offset": 0,
            "name": "untitled",
            "id": "phil",
            "song": "base.mp3",
            "background": "background.png",
            "illustration": "",
            "composer": "",
            "charter": "",
            "level": "",
            "difficulty": 0,
        }
        self.bpm = 120.0
        self.bpm_points: list[tuple[float, float]] = [(0.0, 120.0)]
        self.bar_beats = 4
        self.lines: dict[str, dict] = {}
        self.line_order: list[str] = []
        self.current_line = "L0"
        self.current_layer = 0
        self.current_beat = 0.0
        self.music_source: str | None = None
        self.vars: dict[str, float] = {}
        self.grid = 0.0
        self.default_ease = "lin"
        # Where the line being compiled came from. mark() sets this before each
        # row; anything the row produces inherits it, which is how a note finds
        # its way back to the .phil text in sync.html.
        self.at_line = 0
        self.at_file = ""
        self.sourcemap: dict[str, dict[str, int]] = {"notes": {}, "events": {}}

    def mark(self, row: Row) -> None:
        self.at_line = row.line
        self.at_file = row.file

    def _declare_line(self, tokens: list[str]) -> None:
        name = tokens[0]
        if name in self.lines:
            raise PhiLError(f"判定线 {name} 重复定义")
        opts = {"z": "0", "father": "-1", "group": "0", "cover": "1",
                "anchor": "0.5,0.5", "rotate": "1"}
        rest = tokens[1:]
        cursor = 0
        while cursor < len(rest):
            piece = rest[cursor]
            if "=" in piece:
                key, field_value = piece.split("=", 1)
                cursor += 1
            else:
                if cursor + 1 >= len(rest):
                    raise PhiLError(f"@line 的 {piece} 后面缺值")
                key, field_value = piece, rest[cursor + 1]
                cursor += 2
            if key in ("z", "zorder"):
                opts["z"] = field_value
            elif key == "father":
                opts["father"] = field_value
            elif key == "group":
                opts["group"] = field_value
            elif key == "cover":
                opts["cover"] = field_value
            elif key == "anchor":
                opts["anchor"] = field_value
            elif key == "rotate":
                opts["rotate"] = field_value
            else:
                raise PhiLError(f"@line 不认识属性 {key}")

        anchor_pair = [evaluate(part, self.vars) for part in opts["anchor"].split(",")]
        if len(anchor_pair) != 2:
            raise PhiLError("anchor 要写成 0.5,0.5")

        self.lines[name] = {
            "z": int(evaluate(opts["z"], self.vars)),
            "father": opts["father"],
            "group": int(evaluate(opts["group"], self.vars)),
            "cover": int(evaluate(opts["cover"], self.vars)),
            "anchor": anchor_pair,
            "rotate_with_father": bool(int(evaluate(opts["rotate"], self.vars))),
            "ease": self.default_ease,
            "notes": [],
            "layers": {0: fresh_layer()},
            "extended": {channel: [] for channel in EXTENDED_CHANNELS},
            "ext_cursor": {channel: 0.0 for channel in EXTENDED_CHANNELS},
        }
        self.line_order.append(name)
        if name != "L0" or len(self.line_order) == 1:
            self.current_line = name

    def apply_meta(self, tokens: list[str]) -> None:
        if not tokens or len(tokens) % 2:
            raise PhiLError("@meta 要成对的键和值")
        for i in range(0, len(tokens), 2):
            key, raw = tokens[i], tokens[i + 1]
            field_value = raw
            if key == "bpm":
                self.bpm = evaluate(field_value, self.vars)
                self.bpm_points = [(0.0, self.bpm)]
            elif key == "meter":
                self.bar_beats = int(evaluate(field_value, self.vars))
            elif key == "offset":
                self.meta["offset"] = int(evaluate(field_value, self.vars))
            elif key in ("name", "charter", "composer", "song", "level", "id",
                         "background", "illustration"):
                self.meta[key] = field_value
            elif key in ("difficulty", "dif"):
                self.meta["difficulty"] = int(evaluate(field_value, self.vars))
            else:
                raise PhiLError(f"@meta 不认识 {key}")

    def add_bpm(self, field_value: float, at_beat: float | None) -> None:
        at = self.current_beat if at_beat is None else at_beat
        if field_value <= 0:
            raise PhiLError("BPM 得大于 0")
        if at < 0:
            raise PhiLError("BPM 变化点不能是负拍")
        points = [p for p in self.bpm_points if abs(p[0] - at) > 1e-9]
        points.append((at, field_value))
        points.sort(key=lambda p: p[0])
        self.bpm_points = points

    def beat_seconds(self, beat: float) -> float:
        """按 BPM 分段积分。变速点之间的拍数除以各自 BPM，再加起来。"""
        seconds = 0.0
        points = self.bpm_points
        for idx, (start, bpm) in enumerate(points):
            if beat <= start:
                break
            end = points[idx + 1][0] if idx + 1 < len(points) else float("inf")
            span = min(beat, end) - start
            if span > 0:
                seconds += span * 60.0 / bpm
        return seconds

    def beat_at_seconds(self, seconds: float) -> float:
        """beat_seconds 的逆：对着视频扒谱时按秒写时间头。"""
        if seconds < 0:
            raise PhiLError("@sec 不能是负数")
        points = self.bpm_points
        for idx, (start, bpm) in enumerate(points):
            if idx + 1 >= len(points):
                return start + seconds * bpm / 60.0
            end = points[idx + 1][0]
            span = (end - start) * 60.0 / bpm
            if seconds <= span:
                return start + seconds * bpm / 60.0
            seconds -= span
        return points[-1][0]

    def copy_line(self, tokens: list[str]) -> None:
        """@copy L0 as L1 mirror=1 dx=0.05 dy=0 dt=0

        整条线连同事件、note 一起复制，可选镜像和位移，做对称布局省一半手工。
        """
        if len(tokens) < 3 or tokens[1] != "as":
            raise PhiLError("@copy 要写成 @copy 源线 as 新线 [mirror=1 dx=.. dy=.. dt=..]")
        source_name, dest_name = tokens[0], tokens[2]
        if source_name not in self.lines:
            raise PhiLError(f"@copy 找不到线 {source_name}")
        if dest_name in self.lines:
            raise PhiLError(f"@copy 的目标 {dest_name} 已经存在")

        mirror, dx, dy, dt = False, 0.0, 0.0, 0.0
        for token in tokens[3:]:
            if "=" not in token:
                raise PhiLError(f"@copy 的参数要写成 key=value，收到 {token!r}")
            key, raw = token.split("=", 1)
            field_value = evaluate(raw, self.vars)
            if key == "mirror":
                mirror = bool(int(field_value))
            elif key == "dx":
                dx = field_value
            elif key == "dy":
                dy = field_value
            elif key == "dt":
                dt = field_value
            else:
                raise PhiLError(f"@copy 不认识 {key}")

        src = self.lines[source_name]
        duplicate = _copy.deepcopy(src)
        for layer in duplicate["layers"].values():
            for key, events in layer["events"].items():
                for ev in events:
                    ev["startTime"] = beat_array(beat_value(ev["startTime"]) + dt)
                    ev["endTime"] = beat_array(beat_value(ev["endTime"]) + dt)
                    if key == "mx":
                        ev["start"] = self._shift_x(ev["start"], mirror, dx)
                        ev["end"] = self._shift_x(ev["end"], mirror, dx)
                    elif key == "my":
                        ev["start"] = self._shift_y(ev["start"], dy)
                        ev["end"] = self._shift_y(ev["end"], dy)
        for note in duplicate["notes"]:
            note["positionX"] = self._shift_x(note["positionX"], mirror, dx)
            note["yOffset"] = note["yOffset"] + dy * STAGE_H
            note["startTime"] = beat_array(beat_value(note["startTime"]) + dt)
            note["endTime"] = beat_array(beat_value(note["endTime"]) + dt)
        for channel in EXTENDED_CHANNELS:
            for ev in duplicate["extended"][channel]:
                ev["startTime"] = beat_array(beat_value(ev["startTime"]) + dt)
                ev["endTime"] = beat_array(beat_value(ev["endTime"]) + dt)

        # The copy is a single line of text. Point everything it spawns back
        # there, not at the lines that built the original.
        for layer in duplicate["layers"].values():
            for events in layer["events"].values():
                for ev in events:
                    ev["_src"] = self.at_line
        for note in duplicate["notes"]:
            note["_src"] = self.at_line
        for channel in EXTENDED_CHANNELS:
            for ev in duplicate["extended"][channel]:
                ev["_src"] = self.at_line

        self.lines[dest_name] = duplicate
        self.line_order.append(dest_name)
        self.current_line = dest_name
        self.current_layer = 0

    @staticmethod
    def _shift_x(field_value: float, mirror: bool, dx: float) -> float:
        norm = field_value / STAGE_W + 0.5
        if mirror:
            norm = 1.0 - norm
        return round(((norm + dx) - 0.5) * STAGE_W, 3)

    @staticmethod
    def _shift_y(field_value: float, dy: float) -> float:
        return round(field_value + dy * STAGE_H, 3)

    def _active_layer(self, line: dict) -> dict:
        layers = line["layers"]
        if self.current_layer not in layers:
            if self.current_layer >= 5:
                raise PhiLError("事件层最多 5 层")
            layers[self.current_layer] = fresh_layer()
        return layers[self.current_layer]

    def _ensure_line(self, name: str) -> dict:
        if name not in self.lines:
            self._declare_line([name, "z", "0"])
        return self.lines[name]

    def place_notes(self, text: str, at_beat: float) -> None:
        line = self._ensure_line(self.current_line)
        consumed = 0.0
        for chunk in split_top_level(text, "/"):
            consumed = max(consumed, self._add_note(line, chunk, at_beat))
        if self.grid:
            self.current_beat = at_beat + (consumed or self.grid)

    @staticmethod
    def _split_head(token: str) -> tuple[str, str, str]:
        """把 note 拆成 头部（键+位置+持续+标记）和后缀。括号和引号里的空格留在头部里。"""
        depth = 0
        quoted = False
        index = 0
        while index < len(token):
            ch = token[index]
            if ch == "\\" and quoted:
                index += 2
                continue
            if ch == '"':
                quoted = not quoted
            elif quoted:
                pass
            elif ch == "(":
                depth += 1
            elif ch == ")":
                depth -= 1
            elif ch == " " and depth == 0:
                return token[:index], " ", token[index + 1:]
            index += 1
        return token, "", ""

    def _scan_note(self, token: str) -> dict:
        """note 拆成 键/位置/持续/标记/后缀。位置可以写 (表达式)，逗号分隔多个。

        Q0.5           一个
        Q(0.2+$i*0.03) 括号里算表达式
        R0.5+2         停 2 拍
        Q0.1->0.9 by8  8 个等距，按 @grid 往后排
        """
        seq = SEQ_RE.match(token)
        if seq:
            key, left, right, count, flags, attr_text = seq.groups()
            start_x, end_x = evaluate(left, self.vars), evaluate(right, self.vars)
            steps = int(count)
            if steps < 2:
                raise PhiLError(f"{token} 的 by 至少 2 个")
            return {
                "key": key, "flags": flags, "hold": None,
                "positions": [start_x + (end_x - start_x) * n / (steps - 1) for n in range(steps)],
                "attrs": parse_note_attrs(attr_text, self.vars),
            }
        head, _, attr_text = self._split_head(token)

        key = head[:1]
        if key not in NOTE_TYPES:
            raise PhiLError(f"note 要以 Q/W/E/R 开头，收到 {head!r}")
        body = head[1:]
        flags = ""
        while body and body[-1] in "'?":
            flags = body[-1] + flags
            body = body[:-1]

        pieces: list[str] = []
        hold: str | None = None
        depth = 0
        cut = 0
        for index, ch in enumerate(body):
            if ch == "(":
                depth += 1
            elif ch == ")":
                depth -= 1
                if depth < 0:
                    raise PhiLError(f"{head} 的括号没配平")
            elif depth == 0 and ch == "+":
                pieces.append(body[cut:index])
                hold = body[index + 1:]
                cut = len(body)
                break
            elif depth == 0 and ch == ",":
                pieces.append(body[cut:index])
                cut = index + 1
        if cut < len(body):
            pieces.append(body[cut:])
        positions = [piece for piece in pieces if piece.strip()]
        if not positions:
            raise PhiLError(f"{head} 没写位置")
        return {
            "key": key, "flags": flags, "hold": hold,
            "positions": [evaluate(piece, self.vars) for piece in positions],
            "attrs": parse_note_attrs(attr_text, self.vars),
        }

    def _add_note(self, line: dict, token: str, at_beat: float) -> float:
        parsed = self._scan_note(token)
        note_type = NOTE_TYPES[parsed["key"]]
        above = 2 if "'" in parsed["flags"] else 1
        is_fake = 1 if "?" in parsed["flags"] else 0
        duration = evaluate(parsed["hold"], self.vars) if (parsed["hold"] and note_type == 2) else 0.0
        attrs = parsed["attrs"]
        step = self.grid if self.grid else 0.0
        for order, x in enumerate(parsed["positions"]):
            begin = at_beat + order * step
            note = {
                "type": note_type,
                "above": above,
                "startTime": beat_array(begin),
                "endTime": beat_array(begin + duration),
                "positionX": stage_x(x),
                "isFake": is_fake,
                "speed": attrs.get("f", 1.0),
                "size": attrs.get("s", 1.0),
                "alpha": int(attrs.get("a", 255)),
                "visibleTime": attrs.get("v", 999999.0),
                "yOffset": attrs.get("y", 0.0),
                "_src": self.at_line,
            }
            if "tint" in attrs:
                note["tint"] = attrs["tint"]
            if "tint_hit" in attrs:
                note["tintHitEffects"] = attrs["tint_hit"]
            if "hitsound" in attrs:
                note["hitsound"] = attrs["hitsound"]
            if abs(attrs.get("j", 1.0) - 1.0) > 1e-9:
                note["judgeArea"] = attrs["j"]
            line["notes"].append(note)
        return len(parsed["positions"]) * step if step else 0.0

    def add_event(self, head: str, tokens: list[str]) -> None:
        match = EVENT_RE.match(head)
        if not match:
            raise PhiLError(f"事件头要写成 @线.通道，收到 {head!r}")
        line_name, channel = match.groups()
        line = self._ensure_line(line_name)
        layer = self._active_layer(line)
        if len(tokens) < 2:
            raise PhiLError(f"{head} 至少要有 起点 值")

        easing_name = line.get("ease") or self.default_ease
        duration = 0.0
        if len(tokens) >= 4 and tokens[-2] in EASING:
            value_tokens, easing_name = tokens[1:-2], tokens[-2]
            duration = evaluate(tokens[-1], self.vars)
        elif len(tokens) == 3:
            value_tokens = tokens[1:2]
            duration = evaluate(tokens[2], self.vars)
        else:
            value_tokens = tokens[1:2]
        if easing_name not in EASING:
            raise PhiLError(f"缓动 {easing_name!r} 不在表里")

        start_token = tokens[0]
        if REL_TIME_RE.match(start_token):
            previous_end = line["ext_cursor"][channel] if channel in EXTENDED_CHANNELS else layer["cursor"][channel]
            start_beat = previous_end + evaluate(REL_TIME_RE.match(start_token).group(1), self.vars)
        else:
            start_beat = parse_time(start_token, self.bar_beats, self.vars)

        if channel == "mv":
            values = [piece for token in value_tokens for piece in token.split(",") if piece]
            if len(values) != 2:
                raise PhiLError(f"{head} 需要 x,y 两个值")
            x, y = (evaluate(piece, self.vars) for piece in values)
            self._push_event(layer, "mx", start_beat, duration, stage_x(x), self._last_value(layer, "mx"), EASING[easing_name])
            self._push_event(layer, "my", start_beat, duration, stage_y(y), self._last_value(layer, "my"), EASING[easing_name])
            return

        values = [piece for token in value_tokens for piece in token.split(",") if piece]
        if len(values) != 1:
            raise PhiLError(f"{head} 只要一个值")
        target = evaluate(values[0], self.vars)
        if channel == "mx":
            target = stage_x(target)
        elif channel == "my":
            target = stage_y(target)
        elif channel == "sx" or channel == "sy":
            self._push_extended(line, channel, start_beat, duration, target, EASING[easing_name])
            return
        self._push_event(layer, channel, start_beat, duration, target, self._last_value(layer, channel), EASING[easing_name])

    def _push_extended(self, line: dict, channel: str, start: float, duration: float,
                       target: float, easing: int) -> None:
        chain = line["extended"][channel]
        previous = chain[-1]["end"] if chain else 1.0
        if target <= 0:
            raise PhiLError(f"{channel} 缩放要大于 0，给了 {target:g}")
        chain.append({
            "startTime": beat_array(start),
            "endTime": beat_array(start + duration),
            "start": round(previous, 4),
            "end": round(target, 4),
            "easingType": easing,
            "_src": self.at_line,
        })
        line["ext_cursor"][channel] = start + duration

    @staticmethod
    def _last_value(layer: dict, channel: str) -> float:
        """下一段的起点值要接上一条事件的结束值。cursor 记的是时间，别混用。"""
        chain = layer["events"][channel]
        return chain[-1]["end"] if chain else 0.0

    def _push_event(self, layer: dict, channel: str, start: float, duration: float,
                    target: float, previous: float, easing: int) -> None:
        if start < 0:
            raise PhiLError("事件起点不能是负拍")
        layer["events"][channel].append({
            "startTime": beat_array(start),
            "endTime": beat_array(start + duration),
            "start": round(previous, 3),
            "end": round(target, 3),
            "easingType": easing,
            "_src": self.at_line,
        })
        layer["cursor"][channel] = start + duration

    def to_chart(self) -> dict:
        judge_lines = []
        last_beat = 0.0
        for line_index, name in enumerate(self.line_order):
            line = self.lines[name]
            event_layers = []
            # RPE 的 eventLayers 是按索引取层的，中间空层不能省，否则 layer 2 会滑到 layer 1
            top_layer = max(line["layers"]) if line["layers"] else 0
            for layer_no in range(top_layer + 1):
                stored = line["layers"].get(layer_no)
                payload = {}
                for key, field in (
                    ("mx", "moveXEvents"),
                    ("my", "moveYEvents"),
                    ("rot", "rotateEvents"),
                    ("al", "alphaEvents"),
                    ("sp", "speedEvents"),
                ):
                    chain = (stored["events"].get(key) or []) if stored else []
                    # _finish_chain sorts and pads the gaps, so an event's final
                    # index only exists here. The padding rows carry no _src.
                    finished = self._finish_chain(chain) if chain else []
                    for index, ev in enumerate(finished):
                        origin = ev.pop("_src", None)
                        if origin:
                            self.sourcemap["events"][f"{line_index}:{layer_no}:{key}:{index}"] = origin
                            # 只有写出来的事件才算长度，补到 100000 拍的首尾锚点不算
                            last_beat = max(last_beat, beat_value(ev["endTime"]))
                    payload[field] = finished
                event_layers.append(payload)
            for note_index, note in enumerate(line["notes"]):
                origin = note.pop("_src", None)
                if origin:
                    self.sourcemap["notes"][f"{line_index}:{note_index}"] = origin
                last_beat = max(last_beat, beat_value(note["endTime"]))
            for channel in EXTENDED_CHANNELS:
                for ev in line["extended"][channel]:
                    last_beat = max(last_beat, beat_value(ev["endTime"]))
            record = {
                "Group": line["group"],
                "Name": name,
                "Texture": "line.png",
                "anchor": line["anchor"],
                "eventLayers": event_layers,
                "father": self._father_index(line["father"]),
                "isCover": line["cover"],
                "isGif": False,
                "bpmfactor": 1.0,
                "notes": line["notes"],
                "numOfNotes": len(line["notes"]),
                "zOrder": line["z"],
                "rotateWithFather": line["rotate_with_father"],
            }
            extended = {}
            for key, field in (("sx", "scaleXEvents"), ("sy", "scaleYEvents")):
                chain = line["extended"][key]
                if chain:
                    finished = self._finish_chain(chain)
                    for index, ev in enumerate(finished):
                        origin = ev.pop("_src", None)
                        if origin:
                            self.sourcemap["events"][f"{line_index}:ext:{key}:{index}"] = origin
                    extended[field] = finished
            if extended:
                record["extended"] = extended
            judge_lines.append(record)
        chart = {
            "BPMList": [{"bpm": round(bpm, 4), "startTime": beat_array(at)}
                        for at, bpm in self.bpm_points],
            "META": self.meta,
            "chartTime": round(self.beat_seconds(last_beat), 3),
            "judgeLineGroup": [],
            "judgeLineList": judge_lines,
            "timeTags": [],
            "xybind": False,
        }
        # Not part of the RPE format. build writes it to a sibling .map.json and
        # everyone else pops it before serializing.
        chart["_philmap"] = self.sourcemap
        return chart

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
        try:
            return int(father)
        except ValueError:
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


def _num(field_value: float) -> str:
    """PEC 里 -0.000 会让某些解析器读出负零，统一压成正的。"""
    text = f"{field_value:.3f}"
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


def _pins_zero(events: list[dict], field_value: float) -> bool:
    """0 拍上已经有同值的瞬时事件，锚点再写一遍就是重复行。"""
    for ev in events:
        if abs(beat_value(ev["startTime"])) > 1e-9:
            continue
        if abs(ev["start"] - ev["end"]) < 1e-6 and abs(ev["end"] - field_value) < 1e-6:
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
    for line_no, line in enumerate(lines):
        layer = _layer0(line)
        rows += _pec_anchor_rows(line_no, layer)
        rows += _pec_move_rows(line_no, layer.get("moveXEvents", []), layer.get("moveYEvents", []))
        rows += _pec_rotate_rows(line_no, layer.get("rotateEvents", []))
        rows += _pec_alpha_rows(line_no, layer.get("alphaEvents", []))
        rows += _pec_speed_rows(line_no, layer.get("speedEvents", []))
    for line_no, line in enumerate(lines):
        rows += _pec_note_rows(line_no, line["notes"])
    return "\n".join(rows) + "\n"


_NOTE_KEYS = {1: "Q", 4: "W", 3: "E", 2: "R"}
DEFAULT_VISIBLE = 999999.0


def _short(field_value: float) -> str:
    text = f"{field_value:.4f}".rstrip("0").rstrip(".")
    return "0" if text in ("", "-0") else text


def _quote(text: str) -> str:
    """写回 .phil 的字符串。引号、反斜杠和控制字符都转义，免得反编译出来的文件编不回去。"""
    out = ['"']
    for ch in text:
        if ch == "\\":
            out.append("\\\\")
        elif ch == '"':
            out.append('\\"')
        elif ord(ch) < 0x20:
            out.append(f"\\x{ord(ch):02X}")
        else:
            out.append(ch)
    out.append('"')
    return "".join(out)


def _norm_x(position_x: float) -> float:
    return round(position_x / STAGE_W + 0.5, 4)


def _norm_y(rpe_y: float) -> float:
    return round(rpe_y / STAGE_H + 0.5, 4)


def _beat_str(beat: float, meter: int = 4) -> str:
    """绝对拍写回 [小节:拍]。反编译时不知道原来的 meter，按 4 折，拍值等价。"""
    bar = int(math.floor(beat / meter + 1e-9))
    rest = beat - bar * meter
    return f"[{bar}:{_short(rest)}]"


def _is_pad(ev: dict) -> bool:
    """编译器补的三类段：头锚点、尾锚点、空档保持。写回去只会变成噪音。"""
    t0, t1 = beat_value(ev["startTime"]), beat_value(ev["endTime"])
    if t0 <= HEAD_BEAT + 1 or t1 >= TAIL_BEAT - 1:
        return True
    return ev["easingType"] == 1 and abs(ev["end"] - ev["start"]) < 1e-9 and t1 - t0 > 1e-6


def _value_at(ev: dict, beat: float) -> float:
    t0, t1 = beat_value(ev["startTime"]), beat_value(ev["endTime"])
    if beat <= t0 or t1 - t0 < 1e-9:
        return ev["start"]
    if beat >= t1:
        return ev["end"]
    p = (beat - t0) / (t1 - t0)
    return ev["start"] + (ev["end"] - ev["start"]) * easing_value(ev["easingType"], p)


def _line_names(lines: list[dict]) -> list[str]:
    """json 里的 Name 什么都能写，但 @线名 只吃 \\w+，不合格就退回 L0、L1。"""
    used: set[str] = set()
    names: list[str] = []
    for line_no, line in enumerate(lines):
        raw = str(line.get("Name") or "")
        name = raw if re.fullmatch(r"\w+", raw) and raw not in used else f"L{line_no}"
        used.add(name)
        names.append(name)
    return names


def _note_token(note: dict) -> str:
    token = f"{_NOTE_KEYS[note['type']]}{_short(_norm_x(note['positionX']))}"
    if note["type"] == 2:
        span = beat_value(note["endTime"]) - beat_value(note["startTime"])
        token += f"+{_short(span)}"
    if note["above"] == 2:
        token += "'"
    if note["isFake"]:
        token += "?"
    if abs(note["visibleTime"] - DEFAULT_VISIBLE) > 1e-6:
        token += f" v{_short(note['visibleTime'])}"
    if abs(note["yOffset"]) > 1e-6:
        token += f" y{_short(note['yOffset'])}"
    if int(note["alpha"]) != 255:
        token += f" a{int(note['alpha'])}"
    if abs(note["size"] - 1.0) > 1e-6:
        token += f" s{_short(note['size'])}"
    if abs(note.get("speed", 1.0) - 1.0) > 1e-6:
        token += f" f{_short(note['speed'])}"
    tint = note.get("tint") or note.get("color")
    if tint:
        token += " t" + ",".join(str(int(channel)) for channel in tint)
    hitfx = note.get("tintHitEffects")
    if hitfx:
        token += " T" + ",".join(str(int(channel)) for channel in hitfx)
    if abs(float(note.get("judgeArea", 1.0)) - 1.0) > 1e-6:
        token += f" j{_short(note['judgeArea'])}"
    if note.get("hitsound"):
        token += f" h{_quote(str(note['hitsound']))}"
    return token


def _note_block(notes: list[dict]) -> list[str]:
    groups: dict[float, list[dict]] = {}
    for note in notes:
        groups.setdefault(round(beat_value(note["startTime"]), 6), []).append(note)
    rows: list[str] = []
    for beat in sorted(groups):
        rows.append(_beat_str(beat))
        ordered = sorted(groups[beat], key=lambda n: n["positionX"])
        rows.append(" / ".join(_note_token(n) for n in ordered))
    return rows


def _fmt_channel(channel: str, field_value: float) -> str:
    if channel == "mx":
        return _short(_norm_x(field_value))
    if channel == "my":
        return _short(_norm_y(field_value))
    return _short(field_value)


def _event_row(name: str, channel: str, ev: dict, field_value: str | None = None) -> str:
    t0, t1 = beat_value(ev["startTime"]), beat_value(ev["endTime"])
    shown = field_value if field_value is not None else _fmt_channel(channel, ev["end"])
    code = EASING_NAME.get(ev["easingType"], "lin")
    return f"@{name}.{channel} {_beat_str(t0)} {shown} {code} {_short(t1 - t0)}"


def _aligned(mx: list[dict], my: list[dict]) -> bool:
    if len(mx) != len(my):
        return False
    for a, b in zip(mx, my):
        if beat_value(a["startTime"]) != beat_value(b["startTime"]):
            return False
        if beat_value(a["endTime"]) != beat_value(b["endTime"]):
            return False
        # 两轴缓动不同时不能写成一条 mv，否则两轴都会套上 mx 的缓动
        if a.get("easingType") != b.get("easingType"):
            return False
    return True


def _layer_rows(name: str, layer: dict) -> list[str]:
    mx = [e for e in layer.get("moveXEvents", []) if not _is_pad(e)]
    my = [e for e in layer.get("moveYEvents", []) if not _is_pad(e)]
    rows: list[str] = []
    if mx and my and _aligned(mx, my):
        for a, b in zip(mx, my):
            pair = f"{_fmt_channel('mx', a['end'])},{_fmt_channel('my', b['end'])}"
            rows.append(_event_row(name, "mv", a, pair))
    else:
        rows += [_event_row(name, "mx", e) for e in mx]
        rows += [_event_row(name, "my", e) for e in my]
    for channel, field in (("rot", "rotateEvents"), ("al", "alphaEvents"), ("sp", "speedEvents")):
        rows += [_event_row(name, channel, e) for e in layer.get(field, []) if not _is_pad(e)]
    return rows


def _event_block(name: str, layers: list[dict]) -> list[str]:
    rows: list[str] = []
    for index, layer in enumerate(layers):
        body = _layer_rows(name, layer)
        if not body:
            continue
        if index == 0:
            rows += body
        else:
            rows.append(f"layer {index} {{")
            rows += ["  " + row for row in body]
            rows.append("}")
    return rows


def _meta_rows(chart: dict) -> list[str]:
    meta = chart.get("META", {})
    bpm_list = chart.get("BPMList") or [{"bpm": 120.0, "startTime": [0, 0, 1]}]
    rows = [f"@bpm {_short(bpm_list[0]['bpm'])}"]
    for point in bpm_list[1:]:
        rows.append(f"@bpm {_short(point['bpm'])} @at {_beat_str(beat_value(point['startTime']))}")

    pieces = ["@meta"]
    for key in ("offset", "level", "name", "charter", "composer", "song",
                "id", "difficulty", "background", "illustration"):
        field_value = meta.get(key)
        if field_value in (None, ""):
            continue
        if key == "difficulty":
            if int(field_value):
                pieces.append(f"difficulty {int(field_value)}")
        elif isinstance(field_value, str):
            pieces.append(f"{key} {_quote(field_value)}")
        else:
            pieces.append(f"{key} {field_value}")
    if len(pieces) > 1:
        rows.append(" ".join(pieces))
    return rows


def to_phil(chart: dict) -> str:
    """把 RPE json 拆回文本。宏、注释、原始分组都还原不了，出来的是等价骨架。"""
    meta = chart.get("META", {})
    lines = chart["judgeLineList"]
    names = _line_names(lines)

    rows = ["# 从 RPE json 反编译。宏和注释没了，编排意图也看不出，只是结构等价"]
    rows += _meta_rows(chart)
    rows.append("")

    for line_no, line in enumerate(lines):
        decl = f"@line {names[line_no]} z={line.get('zOrder', 0)}"
        father = line.get("father", -1)
        if isinstance(father, int) and 0 <= father < len(names):
            decl += f" father={names[father]}"
        if int(line.get("Group", 0)):
            decl += f" group={int(line['Group'])}"
        if int(line.get("isCover", 1)) != 1:
            decl += f" cover={int(line['isCover'])}"
        anchor = line.get("anchor") or [0.5, 0.5]
        if [round(float(v), 4) for v in anchor] != [0.5, 0.5]:
            decl += f" anchor={_short(anchor[0])},{_short(anchor[1])}"
        if line.get("rotateWithFather", True) is False:
            decl += " rotate=0"
        rows.append(decl)
    rows.append("")

    for line_no, line in enumerate(lines):
        if not line["notes"]:
            continue
        rows.append(f"@use {names[line_no]}")
        rows += _note_block(line["notes"])
        rows.append("")

    for line_no, line in enumerate(lines):
        rows += _event_block(names[line_no], line.get("eventLayers") or [])
        rows += _extended_rows(names[line_no], line)
        rows.append("")
    return "\n".join(rows).rstrip() + "\n"


def _extended_rows(name: str, line: dict) -> list[str]:
    """extended 是线级（不是层）的缩放通道，Phira 拿它缩短判定线。"""
    rows: list[str] = []
    for key, field in (("sx", "scaleXEvents"), ("sy", "scaleYEvents")):
        for ev in (line.get("extended") or {}).get(field, []) or []:
            if _is_pad(ev):
                continue
            rows.append(_event_row(name, key, ev))
    return rows


def _clip_channel(channel: str, events: list[dict], start: float, end: float) -> list[str]:
    """a~b 拍里的事件。端点落在事件中间就按原缓动插值截断，别写成硬跳。"""
    rows = [f"@$l.{channel} $t {_fmt_channel(channel, _event_value(events, start))} lin 0"]
    cursor = start
    for ev in events:
        if _is_pad(ev):
            continue
        t0, t1 = beat_value(ev["startTime"]), beat_value(ev["endTime"])
        if t1 <= start + 1e-9:
            continue
        if t0 >= end - 1e-9:
            break
        if t1 - t0 < 1e-9:
            # 瞬时事件（速度、0 拍跳变）没有区间可截，落到窗口内就整条抄
            code = EASING_NAME.get(ev["easingType"], "lin")
            rows.append(f"@$l.{channel} +{_short(t0 - cursor)} {_fmt_channel(channel, ev['end'])} {code} 0")
            cursor = t0
            continue
        lo, hi = max(t0, start), min(t1, end)
        if hi - lo < 1e-9:
            continue
        code = EASING_NAME.get(ev["easingType"], "lin")
        rows.append(f"@$l.{channel} +{_short(lo - cursor)} {_fmt_channel(channel, _value_at(ev, hi))} {code} {_short(hi - lo)}")
        cursor = hi
    return rows


def slice_function(chart: dict, line_index: int, start: float, end: float, name: str,
                   with_notes: bool = False) -> str:
    line = chart["judgeLineList"][line_index]
    layer = _layer0(line)
    body: list[str] = []
    for channel, field in (("mx", "moveXEvents"), ("my", "moveYEvents"), ("rot", "rotateEvents"),
                           ("al", "alphaEvents"), ("sp", "speedEvents")):
        events = layer.get(field, [])
        if events:
            body += _clip_channel(channel, events, start, end)
    block = [f"she:({name} l t) {{"] + [f"  {row}" for row in body] + ["}"]
    if with_notes:
        keep = [n for n in line["notes"] if start - 1e-9 <= beat_value(n["startTime"]) < end - 1e-9]
        block += ["", "# 下面这段 note 时间是按原谱拍的，搬到别的谱要自己挪",
                  f"@use {line.get('Name') or f'L{line_index}'}"]
        block += _note_block(keep)
    return "\n".join(block) + "\n"


def _read_escape(text: str, index: int, buffer: list[str]) -> int:
    """引号里的反斜杠。认 \" \\\\ 和 \\xHH，其余按字面留着，老谱面的 C:\\temp 不改写。"""
    if index + 1 >= len(text):
        buffer.append("\\")
        return index + 1
    mark = text[index + 1]
    if mark == '"':
        buffer.append('"')
        return index + 2
    if mark == "\\":
        buffer.append("\\")
        return index + 2
    if mark == "x" and index + 3 < len(text):
        digits = text[index + 2:index + 4]
        if all(ch in "0123456789abcdefABCDEF" for ch in digits):
            buffer.append(chr(int(digits, 16)))
            return index + 4
    buffer.append("\\")
    return index + 1


def split_fields(text: str) -> list[str]:
    """@meta 的值允许带空格，按引号成段。引号内认转义，引号本身不留在结果里。"""
    fields: list[str] = []
    buffer: list[str] = []
    quoted = False
    touched = False
    index = 0
    while index < len(text):
        ch = text[index]
        if quoted:
            if ch == "\\":
                index = _read_escape(text, index, buffer)
            elif ch == '"':
                quoted = False
                index += 1
            else:
                buffer.append(ch)
                index += 1
            continue
        if ch == '"':
            quoted = True
            touched = True
            index += 1
        elif ch.isspace():
            if touched:
                fields.append("".join(buffer))
                buffer = []
                touched = False
            index += 1
        else:
            buffer.append(ch)
            touched = True
            index += 1
    if quoted:
        raise PhiLError("字符串缺右引号")
    if touched:
        fields.append("".join(buffer))
    return fields


def strip_comments(source: str, file: str = "") -> list[Row]:
    rows: list[Row] = []
    for number, raw in enumerate(source.splitlines(), start=1):
        kept: list[str] = []
        quoted = False
        index = 0
        while index < len(raw):
            ch = raw[index]
            if quoted:
                kept.append(ch)
                if ch == "\\" and index + 1 < len(raw):
                    kept.append(raw[index + 1])
                    index += 2
                    continue
                if ch == '"':
                    quoted = False
                index += 1
                continue
            if ch == '"':
                quoted = True
                kept.append(ch)
            elif ch == "#":
                break
            else:
                kept.append(ch)
            index += 1
        line = "".join(kept).rstrip()
        if line.strip():
            rows.append(Row(line, number, file))
    return rows


def _resolve_import(token: str, base_dir: Path) -> Path:
    path = Path(token)
    return (path if path.is_absolute() else base_dir / path).resolve()


def _load_library(path: Path, loaded: set[Path]) -> dict[str, tuple[list[str], list[Row]]]:
    """库文件只认函数。谱面里的 note 和事件不能塞进库，不然跨谱面一引用就乱套。"""
    if path in loaded:
        return {}
    loaded.add(path)
    if not path.is_file():
        raise PhiLError(f"找不到库文件 {path}")

    rows = strip_comments(path.read_text(encoding="utf-8"), path.name)
    own: list[Row] = []
    borrowed: dict[str, tuple[list[str], list[Row]]] = {}
    for row in rows:
        match = IMPORT_RE.match(row.text.strip())
        if match:
            borrowed.update(_load_library(_resolve_import(match.group(1).strip('"'), path.parent), loaded))
        else:
            own.append(row)

    rest, macros = extract_macros(own)
    stray = [r.text.strip() for r in rest if r.text.strip()]
    if stray:
        raise PhiLError(f"{path.name} 是库，只能放函数，这里冒出一行：{stray[0]}")
    borrowed.update(macros)
    return borrowed


def pull_imports(rows: list[Row], base_dir: Path) -> tuple[list[Row], dict[str, tuple[list[str], list[Row]]]]:
    loaded: set[Path] = set()
    macros: dict[str, tuple[list[str], list[Row]]] = {}
    keep: list[Row] = []
    for row in rows:
        match = IMPORT_RE.match(row.text.strip())
        if not match:
            keep.append(row)
            continue
        for name, macro in _load_library(_resolve_import(match.group(1).strip('"'), base_dir), loaded).items():
            macros.setdefault(name, macro)
    return keep, macros


def extract_macros(rows: list[Row]) -> tuple[list[Row], dict[str, tuple[list[str], list[Row]]]]:
    macros: dict[str, tuple[list[str], list[Row]]] = {}
    rest: list[Row] = []
    idx = 0
    while idx < len(rows):
        row = rows[idx].text.strip()
        match = MACRO_DEF_HEAD.match(row)
        if not match:
            rest.append(rows[idx])
            idx += 1
            continue
        name, params_raw = match.groups()
        params = params_raw.split()
        body: list[Row] = []
        idx += 1
        while idx < len(rows) and rows[idx].text.strip() != "}":
            body.append(rows[idx])
            idx += 1
        if idx >= len(rows):
            raise PhiLError(f"函数 {name} 的花括号没闭合")
        if name in macros:
            raise PhiLError(f"函数 {name} 重复定义")
        macros[name] = (params, body)
        idx += 1
    return rest, macros


def expand_macro(row: Row, macros: dict[str, tuple[list[str], list[Row]]], depth: int = 0) -> list[Row]:
    """Expand a call in place.

    The body rows are re-stamped with the caller's position, not their own. A
    charter who highlights the line they wrote wants to see `she:(blink L1)`,
    not line 34 of lib/std.phil, which is not even open in the editor.
    """
    if depth > MAX_MACRO_DEPTH:
        raise PhiLError("函数展开超过 8 层，可能是自己调自己")
    match = MACRO_CALL.match(row.text.strip())
    if not match:
        return [row]
    name, args_raw = match.groups()
    if name not in macros:
        raise PhiLError(f"调用了没定义的函数 {name}")
    params, body = macros[name]
    argument_words = args_raw.split()
    if len(argument_words) != len(params):
        raise PhiLError(f"{name} 要 {len(params)} 个参数，给了 {len(argument_words)}")
    bound = body
    for slot_name, arg in zip(params, argument_words):
        bound = [Row(chunk.text.replace(f"${slot_name}", arg), row.line, row.file) for chunk in bound]
    expanded: list[Row] = []
    for chunk in bound:
        expanded.extend(expand_macro(chunk, macros, depth + 1))
    return expanded


def expand_repeats(rows: list[Row], depth: int = 0) -> list[Row]:
    """rep N { ... } 在编译前铺开，这一层的计数叫 $i，往外依次 $j $k $l。

    循环里可以有 layer { } 和嵌套 rep，花括号按层数配对。铺开的每一份都留着
    模板行的行号——十六个 note 都来自那一行 rep，回指到具体某一份没有意义。
    """
    if depth >= len(LOOP_VARS):
        raise PhiLError("rep 最多套 4 层")
    out: list[Row] = []
    idx = 0
    while idx < len(rows):
        row = rows[idx].text.strip()
        match = REP_RE.match(row)
        if not match:
            out.append(rows[idx])
            idx += 1
            continue
        count = int(match.group(1))
        alias = match.group(2) or LOOP_VARS[depth]
        body: list[Row] = []
        idx += 1
        nested = 0
        while idx < len(rows):
            stripped = rows[idx].text.strip()
            if stripped.endswith("{"):
                nested += 1
            elif stripped == "}":
                if nested == 0:
                    break
                nested -= 1
            elif "{" in stripped:
                raise PhiLError(f"rep 里这行花括号看不懂：{stripped}")
            body.append(rows[idx])
            idx += 1
        if idx >= len(rows):
            raise PhiLError("rep 的 { 没闭合")
        for step in range(count):
            out.extend(expand_repeats(
                [Row(line.text.replace(f"${alias}", str(step)), line.line, line.file)
                 for line in body], depth + 1))
        idx += 1
    return out


def compile_source(source: str, base_dir: Path | None = None, source_name: str = "") -> dict:
    rows = strip_comments(source, source_name)
    rows, lib_macros = pull_imports(rows, base_dir or Path("."))
    rows, own_macros = extract_macros(rows)

    shadow = sorted(set(lib_macros) & set(own_macros))
    if shadow:
        print(f"本谱面覆盖了库函数：{' '.join(shadow)}")
    macros = dict(lib_macros)
    macros.update(own_macros)

    flat: list[Row] = []
    for row in rows:
        flat.extend(expand_macro(row, macros))
    flat = expand_repeats(flat)

    compiler = PhiLCompiler()
    for raw in flat:
        compiler.mark(raw)
        row = raw.text.strip()
        assign = ASSIGN_RE.match(row)
        if assign:
            compiler.vars[assign.group(1)] = evaluate(assign.group(2), compiler.vars)
            continue
        if row == "}":
            if compiler.current_layer == 0:
                raise PhiLError("多了一个 }")
            compiler.current_layer = 0
            continue
        layer_match = LAYER_RE.match(row)
        if layer_match:
            number = int(layer_match.group(1))
            if not 0 <= number < 5:
                raise PhiLError(f"事件层编号要在 0~4，给了 {number}")
            compiler.current_layer = number
            continue
        head = HEAD_RE.match(row)
        if head:
            compiler.current_beat = parse_time(
                f"[{head.group(1)}:{head.group(2)}]", compiler.bar_beats, compiler.vars)
            tail = head.group(3).strip()
            if tail:
                compiler.place_notes(tail, compiler.current_beat)
            continue
        if row.startswith("@meta"):
            compiler.apply_meta(split_fields(row[len("@meta"):]))
            continue
        if row.startswith("@music"):
            music = MUSIC_RE.match(row)
            if not music:
                raise PhiLError("@music 后面要跟音频文件名")
            compiler.music_source = music.group(1).strip()
            compiler.meta["song"] = Path(compiler.music_source).name
            continue
        if row.startswith("@bpm"):
            parts = split_fields(row[len("@bpm"):])
            if not parts:
                raise PhiLError("@bpm 后面要跟数值")
            at_beat = None
            if len(parts) > 1:
                at_match = BPM_AT_RE.match(" ".join(parts[1:]))
                if not at_match:
                    raise PhiLError("@bpm 的变速点要写成 @at [小节:拍]")
                at_beat = parse_time(
                    f"[{at_match.group(1)}:{at_match.group(2)}]", compiler.bar_beats, compiler.vars)
            compiler.add_bpm(evaluate(parts[0], compiler.vars), at_beat)
            continue
        if row.startswith("@grid"):
            field_value = row[len("@grid"):].strip()
            compiler.grid = 0.0 if field_value in ("off", "0") else evaluate(field_value, compiler.vars)
            if compiler.grid < 0:
                raise PhiLError("@grid 不能是负数")
            continue
        if row.startswith("@sec"):
            field_value = row[len("@sec"):].strip()
            if not field_value:
                raise PhiLError("@sec 后面要跟秒数")
            if field_value.startswith("+"):
                seconds = compiler.beat_seconds(compiler.current_beat) + evaluate(field_value[1:], compiler.vars)
            else:
                seconds = evaluate(field_value, compiler.vars)
            compiler.current_beat = compiler.beat_at_seconds(seconds)
            continue
        if row.startswith("@ease"):
            name = row[len("@ease"):].strip()
            if name not in EASING:
                raise PhiLError(f"缓动 {name!r} 不在表里")
            compiler.default_ease = name
            continue
        if row.startswith("@copy"):
            compiler.copy_line(row[len("@copy"):].split())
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
        ease_line = re.match(r"^@(\w+)\.ease\s+(\S+)$", row)
        if ease_line:
            name, code = ease_line.groups()
            if code not in EASING:
                raise PhiLError(f"缓动 {code!r} 不在表里")
            compiler._ensure_line(name)["ease"] = code
            continue
        if row.startswith("@"):
            parts = row.split()
            compiler.add_event(parts[0], parts[1:])
            continue
        if row.startswith("she:"):
            raise PhiLError("函数定义会被先抽走，走到这里说明写法有问题")
        compiler.place_notes(row, compiler.current_beat)
    if compiler.current_layer:
        raise PhiLError("事件层的 { 没有配对")
    chart = compiler.to_chart()
    if compiler.music_source:
        music = Path(compiler.music_source)
        if not music.is_absolute():
            music = (base_dir or Path(".")) / music
        chart["_music"] = str(music.resolve())
    return chart


def validate_chart(chart: dict) -> None:
    """把 Phira / RPE 读谱时会崩的低级错误在这里拦住，别等导入才发现。"""
    bpm_list = chart.get("BPMList") or []
    if not bpm_list:
        raise PhiLError("BPMList 是空的，至少要有一个 BPM")
    if beat_value(bpm_list[0]["startTime"]) > 1e-9:
        raise PhiLError("第一个 BPM 必须从 0 拍开始")
    for idx, point in enumerate(bpm_list):
        if point["bpm"] <= 0:
            raise PhiLError(f"第 {idx} 个 BPM 不是正数")
        if idx and beat_value(point["startTime"]) <= beat_value(bpm_list[idx - 1]["startTime"]):
            raise PhiLError(f"第 {idx} 个 BPM 变化点没有比上一个晚")

    lines = chart["judgeLineList"]
    for order, line in enumerate(lines):
        layers = line.get("eventLayers") or []
        if not 1 <= len(layers) <= 5:
            raise PhiLError(f"{line.get('Name', order)} 有 {len(layers)} 个事件层，要在 1~5 之间")
        if not -1 <= line["father"] < len(lines):
            raise PhiLError(f"{line['Name']} 的 father 指向了不存在的线 {line['father']}")
        if line["father"] == order:
            raise PhiLError(f"{line['Name']} 的 father 指向自己")
        for layer in layers:
            for events in layer.values():
                for ev in events:
                    if beat_value(ev["endTime"]) < beat_value(ev["startTime"]) - 1e-9:
                        raise PhiLError(f"{line['Name']} 有一段事件结束得比开始还早")
        for field in ("scaleXEvents", "scaleYEvents"):
            for ev in (line.get("extended") or {}).get(field, []) or []:
                if ev["end"] <= 0:
                    raise PhiLError(f"{line['Name']} 的 {field} 缩放不能是 0 或负数")
        for note in line["notes"]:
            if note["type"] not in (1, 2, 3, 4):
                raise PhiLError(f"{line['Name']} 里有类型 {note['type']} 的 note")
            if beat_value(note["endTime"]) < beat_value(note["startTime"]) - 1e-9:
                raise PhiLError(f"{line['Name']} 里有一个 note 结束得比开始还早")
            if not 0 <= note["alpha"] <= 255:
                raise PhiLError(f"{line['Name']} 里有一个 note 的 alpha 越界")


def _slug(name: str) -> str:
    keep = [ch if ch.isalnum() or ch in "-_" else "_" for ch in name.strip()]
    cleaned = "".join(keep).strip("_")
    return cleaned or "chart"


def _yaml_quote(field_value: object) -> str:
    text = str(field_value).replace("\\", "\\\\").replace('"', '\\"')
    return f'"{text}"'


PHIRA_COVER = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk"
    "+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")


def phira_package(chart: dict, source: Path, out_root: Path, music_path: str | None = None) -> Path:
    """Phira 本地导入认的是带 info.yml 的压缩包，不是裸 json。"""
    chart.pop("_philmap", None)
    manifest = music_path or chart.pop("_music", None)
    folder = out_root / _slug(chart["META"].get("name") or source.stem)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "chart.json").write_text(
        json.dumps(chart, ensure_ascii=False, indent=2), encoding="utf-8")

    music_name = chart["META"].get("song") or "music.mp3"
    if manifest and Path(manifest).is_file():
        shutil.copy2(manifest, folder / music_name)
    else:
        print(f"没找到音频 {manifest or music_name}，打包里先缺着", file=sys.stderr)

    cover = chart["META"].get("background") or "background.png"
    cover_path = source.parent / cover
    if cover_path.is_file():
        shutil.copy2(cover_path, folder / cover)
    else:
        # 没有封面就塞一张 1x1，Phira 缺 illustration 会当导入失败
        (folder / cover).write_bytes(PHIRA_COVER)

    info = [
        f"id: {_yaml_quote(chart['META'].get('id') or 'phil')}",
        f"difficulty: {int(chart['META'].get('difficulty', 0))}",
        f"level: {_yaml_quote(chart['META'].get('level') or 'IN 1.0')}",
        f"charter: {_yaml_quote(chart['META'].get('charter') or 'phil')}",
        f"illustrator: {_yaml_quote(chart['META'].get('illustration') or chart['META'].get('composer') or '')}",
        "chart: chart.json",
        f"illustration: {cover}",
        "lineLength: 6.0",
        f"offset: {int(chart['META'].get('offset', 0)) / 1000.0:.3f}",
        "aspectRatio: 16:9",
        "tags: []",
    ]
    (folder / "info.yml").write_text("\n".join(info) + "\n", encoding="utf-8")

    archive = out_root / f"{folder.name}.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as bundle:
        for list_entry in sorted(folder.iterdir()):
            bundle.write(list_entry, list_entry.name)
    return archive


def write_preview_html(chart: dict, target: Path) -> None:
    chart.pop("_philmap", None)
    template = Path(__file__).with_name("preview.html").read_text(encoding="utf-8")
    payload = json.dumps(chart, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    marker = '<canvas id="stage"></canvas>'
    if marker not in template:
        raise PhiLError("preview.html 里找不到画布，模板被改过了？")
    injected = f'<script id="phil-chart" type="application/json">{payload}</script>\n{marker}'
    target.write_text(template.replace(marker, injected), encoding="utf-8")
    print(f"-> {target}")


def serve_preview(chart_path: Path, port: int = 8123) -> None:
    root = Path(__file__).parent
    try:
        rel = chart_path.resolve().relative_to(root)
    except ValueError:
        print(f"{chart_path} 不在 {root} 下面，服务起不到它", file=sys.stderr)
        return
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root))
    socketserver.TCPServer.allow_reuse_address = True
    print(f"预览：http://127.0.0.1:{port}/preview.html?chart={rel.as_posix()}  (Ctrl+C 停)")
    with socketserver.TCPServer(("127.0.0.1", port), handler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n服务停了")


EDITOR_PORT = 8124
PLAYER_PORT = 8125
SYNC_PORT = 8126
EDGE_PATHS = (
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
)


def write_chart_and_map(chart: dict, target: Path, source_name: str = "") -> Path | None:
    """Write chart.json, and park the line map in a sibling .map.json.

    The map stays out of the chart: RPE and Phira both dislike unknown root keys,
    and the line numbers only mean anything next to the .phil they came from.
    """
    philmap = chart.pop("_philmap", None)
    target.write_text(json.dumps(chart, ensure_ascii=False, indent=2), encoding="utf-8")
    if not philmap:
        return None
    philmap["version"] = 1
    philmap["source"] = source_name
    sidecar = target.with_suffix(".map.json")
    sidecar.write_text(json.dumps(philmap, ensure_ascii=False), encoding="utf-8")
    return sidecar


def _open_url(url: str) -> None:
    for candidate in EDGE_PATHS:
        if Path(candidate).is_file():
            subprocess.Popen([candidate, url])
            return
    print(f"没找到 Edge，自己开 {url}")


def serve_sync(chart_path: Path, port: int = SYNC_PORT, open_window: bool = True) -> None:
    root = Path(__file__).parent
    try:
        rel = chart_path.resolve().relative_to(root)
    except ValueError:
        print(f"{chart_path} 不在 {root} 下面，服务起不到它", file=sys.stderr)
        return
    url = f"http://127.0.0.1:{port}/sync.html?chart={quote(rel.as_posix())}"
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root))
    socketserver.TCPServer.allow_reuse_address = True
    print(f"对照：{url}  (Ctrl+C 停)")
    if open_window:
        _open_url(url)
    with socketserver.TCPServer(("127.0.0.1", port), handler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n服务停了")


def _run_sync(argument_words) -> int:
    source = Path(argument_words.source)
    if not source.is_file():
        print(f"找不到 {source}", file=sys.stderr)
        return 2
    try:
        chart = compile_source(source.read_text(encoding="utf-8"), source.parent, source.name)
        validate_chart(chart)
    except PhiLError as err:
        print(f"{source.name}: {err}", file=sys.stderr)
        return 1
    chart.pop("_music", None)
    target = source.with_suffix(".json")
    sidecar = write_chart_and_map(chart, target, source.name)
    notes = sum(len(line["notes"]) for line in chart["judgeLineList"])
    print(f"{source.name}: {len(chart['judgeLineList'])} 条线, {notes} 个 note"
          + (f", 映射 {sidecar.name}" if sidecar else ""))
    serve_sync(target, argument_words.port, not argument_words.no_open)
    return 0


def _load_editor_source(source: Path) -> dict:
    chart = compile_source(source.read_text(encoding="utf-8"), source.parent, source.name)
    music = chart.pop("_music", None)
    chart.pop("_philmap", None)   # the canvas editor has no code pane to feed
    return {"source": source, "chart": chart, "music": music}


def _store_editor_chart(state: dict, payload: dict) -> dict:
    """前端改完的是 json，落盘前先反编译成文本，再编译一遍自证没写坏。"""
    if not isinstance(payload, dict) or "judgeLineList" not in payload:
        raise PhiLError("收到的不是谱面")
    text = to_phil(payload)
    rebuilt = compile_source(text, state["source"].parent, state["source"].name)
    validate_chart(rebuilt)
    state["source"].write_text(text, encoding="utf-8")
    state["chart"] = rebuilt
    state["music"] = rebuilt.pop("_music", None)
    rebuilt.pop("_philmap", None)
    return rebuilt


def _launch_edge_app(url: str) -> None:
    for candidate in EDGE_PATHS:
        if Path(candidate).is_file():
            subprocess.Popen([candidate, f"--app={url}", "--window-size=1500,900"])
            return
    print(f"没找到 Edge，自己拿浏览器开 {url}")


NEW_CHART_TEMPLATE = """@meta bpm {bpm} name "{name}" level "IN 10.0" difficulty 10
@line L0 z=0
@use L0

[0:0]
"""


def _create_chart(state: dict, payload: dict) -> Path:
    """编谱器的「新建」：写一份最小可编译的谱面，再把服务状态指过去。"""
    name = str(payload.get("name") or "新谱").strip()
    safe = re.sub(r'[\\/:*?"<>|]', "_", name).strip() or "新谱"
    bpm = float(payload.get("bpm") or 120)
    if bpm <= 0:
        raise PhiLError("BPM 要大于 0")
    target = state["source"].parent / f"{safe}.phil"
    if target.exists():
        raise PhiLError(f"{target.name} 已经存在，换个名字")
    target.write_text(NEW_CHART_TEMPLATE.format(bpm=_short(bpm), name=safe), encoding="utf-8")
    state.update(_load_editor_source(target))
    return target


class EditorHandler(http.server.BaseHTTPRequestHandler):
    state: dict = {}

    def do_GET(self) -> None:
        route = self.path.split("?")[0]
        if route == "/chart.json":
            body = json.dumps(self.state["chart"], ensure_ascii=False).encode("utf-8")
            self._reply(body, "application/json; charset=utf-8")
        elif route == "/info":
            info = {"file": self.state["source"].name, "path": str(self.state["source"])}
            self._reply(json.dumps(info, ensure_ascii=False).encode("utf-8"),
                        "application/json; charset=utf-8")
        elif route in ("/", "/index.html"):
            page = Path(__file__).with_name("editor.html").read_bytes()
            self._reply(page, "text/html; charset=utf-8")
        else:
            self.send_error(404)

    def do_POST(self) -> None:
        length = int(self.headers.get("content-length") or 0)
        try:
            payload = json.loads(self.rfile.read(length) or b"{}")
            if self.path.startswith("/save"):
                chart = _store_editor_chart(self.state, payload)
                message = {
                    "ok": True,
                    "chart": chart,
                    "lines": len(chart["judgeLineList"]),
                    "notes": sum(len(list_entry["notes"]) for list_entry in chart["judgeLineList"]),
                }
            elif self.path.startswith("/export"):
                archive = phira_package(self.state["chart"], self.state["source"],
                                        self.state["source"].parent / "out",
                                        self.state.get("music"))
                message = {"ok": True, "archive": str(archive)}
            elif self.path.startswith("/new"):
                target = _create_chart(self.state, payload)
                chart = self.state["chart"]
                message = {
                    "ok": True, "chart": chart, "file": target.name,
                    "lines": len(chart["judgeLineList"]),
                    "notes": sum(len(list_entry["notes"]) for list_entry in chart["judgeLineList"]),
                }
            else:
                self.send_error(404)
                return
        except (PhiLError, ValueError, OSError) as err:
            message = {"ok": False, "error": str(err)}
        body = json.dumps(message, ensure_ascii=False).encode("utf-8")
        self._reply(body, "application/json; charset=utf-8")

    def _reply(self, body: bytes, content_type: str) -> None:
        self.send_response(200)
        self.send_header("content-type", content_type)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt: str, *argument_words) -> None:
        sys.stderr.write("editor: " + (fmt % argument_words) + "\n")


def serve_editor(source: Path, port: int = EDITOR_PORT, open_window: bool = True) -> None:
    EditorHandler.state = _load_editor_source(source)
    socketserver.TCPServer.allow_reuse_address = True
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), EditorHandler)
    url = f"http://127.0.0.1:{port}/"
    print(f"编谱器：{url}  保存会写回 {source.name}（Ctrl+C 停）")
    if open_window:
        _launch_edge_app(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n编谱器停了")
    finally:
        server.server_close()


def _run_editor(argument_words) -> int:
    source = Path(argument_words.source)
    if not source.is_file():
        print(f"找不到 {source}", file=sys.stderr)
        return 2
    try:
        serve_editor(source, argument_words.port, not argument_words.no_open)
    except OSError as err:
        print(f"端口 {argument_words.port} 起不来：{err}", file=sys.stderr)
        return 1
    return 0


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt: str, *argument_words) -> None:
        sys.stderr.write("player: " + (fmt % argument_words) + "\n")


def serve_player(chart: Path, port: int = PLAYER_PORT, open_window: bool = True) -> None:
    root = Path(__file__).resolve().parent
    url = f"http://127.0.0.1:{port}/player.html?chart={quote(chart.resolve().relative_to(root).as_posix())}"
    handler = functools.partial(_QuietHandler, directory=str(root))
    socketserver.TCPServer.allow_reuse_address = True
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"播放器：{url}（Ctrl+C 停）")
    if open_window:
        _launch_edge_app(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n播放器停了")
    finally:
        server.server_close()


def _run_player(argument_words) -> int:
    chart = Path(argument_words.chart)
    if chart.suffix.lower() == ".phil":
        if not chart.is_file():
            print(f"找不到 {chart}", file=sys.stderr)
            return 2
        try:
            data = compile_source(chart.read_text(encoding="utf-8"), chart.parent, chart.name)
            validate_chart(data)
        except PhiLError as err:
            print(f"{chart.name}: {err}", file=sys.stderr)
            return 1
        data.pop("_music", None)
        data.pop("_philmap", None)
        chart = chart.with_suffix(".json")
        chart.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"-> {chart}")
    if not chart.is_file():
        print(f"找不到 {chart}，先跑 build 再播", file=sys.stderr)
        return 2
    try:
        serve_player(chart, argument_words.port, not argument_words.no_open)
    except OSError as err:
        print(f"端口 {argument_words.port} 起不来：{err}", file=sys.stderr)
        return 1
    return 0


def _run_decompile(argument_words) -> int:
    chart_path = Path(argument_words.chart)
    if not chart_path.is_file():
        print(f"找不到 {chart_path}", file=sys.stderr)
        return 2
    chart = json.loads(chart_path.read_text(encoding="utf-8"))
    text = to_phil(chart)
    target = Path(argument_words.output) if argument_words.output else chart_path.with_suffix(".phil")
    target.write_text(text, encoding="utf-8")
    lines = len(chart["judgeLineList"])
    print(f"{chart_path.name}: {lines} 条线 -> {target}")
    return 0


def _run_slice(argument_words) -> int:
    chart_path = Path(argument_words.chart)
    if not chart_path.is_file():
        print(f"找不到 {chart_path}", file=sys.stderr)
        return 2
    chart = json.loads(chart_path.read_text(encoding="utf-8"))
    try:
        start_text, end_text = argument_words.beats.split(":")
        start, end = float(start_text), float(end_text)
    except ValueError:
        print("--beats 要写成 8:16 这种", file=sys.stderr)
        return 2
    if end <= start:
        print("--beats 的终点得比起点大", file=sys.stderr)
        return 2
    if not 0 <= argument_words.line < len(chart["judgeLineList"]):
        print(f"第 {argument_words.line} 条线不存在", file=sys.stderr)
        return 2

    text = slice_function(chart, argument_words.line, start, end, argument_words.name, argument_words.notes)
    target = Path(argument_words.output) if argument_words.output else chart_path.with_suffix(".cut.phil")
    target.write_text(text, encoding="utf-8")
    print(f"{chart_path.name}: {start}~{end} 拍 -> {target}")
    return 0


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(prog="phil", description="PhiL -> RPE chart.json / PEC")
    sub = parser.add_subparsers(dest="command", required=True)

    build = sub.add_parser("build", help="compile a .phil file to RPE json")
    build.add_argument("source")
    build.add_argument("-o", "--output")
    build.add_argument("--check", action="store_true", help="compile but write nothing")
    build.add_argument("--preview", action="store_true", help="also write a self-contained preview html")
    build.add_argument("--serve", action="store_true", help="compile then serve, browser reloads on change")
    build.add_argument("--port", type=int, default=8123, help="port for --serve")
    build.add_argument("--phira", action="store_true", help="pack a zip Phira can import")
    build.add_argument("--phira-dir", help="where the package goes, default ./out")

    pec = sub.add_parser("pec", help="compile a .phil file to PEC text")
    pec.add_argument("source")
    pec.add_argument("-o", "--output")
    pec.add_argument("--check", action="store_true", help="compile but write nothing")

    decomp = sub.add_parser("decompile", help="turn an RPE json back into .phil text")
    decomp.add_argument("chart")
    decomp.add_argument("-o", "--output")

    cut = sub.add_parser("slice", help="cut a beat range out of a json as a she: function")
    cut.add_argument("chart")
    cut.add_argument("--beats", required=True, help="start:end, e.g. 8:16")
    cut.add_argument("--name", default="cut", help="function name")
    cut.add_argument("--line", type=int, default=0, help="which judge line, default 0")
    cut.add_argument("--notes", action="store_true", help="also dump the notes in that range")
    cut.add_argument("-o", "--output")

    edit = sub.add_parser("editor", help="open the visual editor for a .phil file")
    edit.add_argument("source")
    edit.add_argument("--port", type=int, default=EDITOR_PORT)
    edit.add_argument("--no-open", action="store_true", help="start the server without popping a window")

    show = sub.add_parser("player", help="play a compiled json (or .phil) in the Phigros-style player")
    show.add_argument("chart")
    show.add_argument("--port", type=int, default=PLAYER_PORT)
    show.add_argument("--no-open", action="store_true", help="start the server without popping a window")

    pair = sub.add_parser("sync", help="build, then open code and preview side by side")
    pair.add_argument("source")
    pair.add_argument("--port", type=int, default=SYNC_PORT)
    pair.add_argument("--no-open", action="store_true", help="start the server without popping a window")

    argument_words = parser.parse_args()
    if argument_words.command == "decompile":
        return _run_decompile(argument_words)
    if argument_words.command == "slice":
        return _run_slice(argument_words)
    if argument_words.command == "editor":
        return _run_editor(argument_words)
    if argument_words.command == "player":
        return _run_player(argument_words)
    if argument_words.command == "sync":
        return _run_sync(argument_words)

    path = Path(argument_words.source)
    if not path.is_file():
        print(f"找不到 {path}", file=sys.stderr)
        return 2
    try:
        chart = compile_source(path.read_text(encoding="utf-8"), path.parent, path.name)
    except PhiLError as err:
        print(f"{path.name}: {err}", file=sys.stderr)
        return 1

    notes = sum(len(line["notes"]) for line in chart["judgeLineList"])
    print(f"{path.name}: {len(chart['judgeLineList'])} 条线, {notes} 个 note")
    try:
        validate_chart(chart)
    except PhiLError as err:
        print(f"{path.name}: {err}", file=sys.stderr)
        return 1
    if argument_words.check:
        return 0

    if argument_words.command == "pec":
        try:
            text = to_pec(chart)
        except PhiLError as err:
            print(f"{path.name}: {err}", file=sys.stderr)
            return 1
        target = Path(argument_words.output) if argument_words.output else path.with_suffix(".pec")
        target.write_text(text, encoding="utf-8")
        print(f"-> {target}")
        return 0

    music = chart.pop("_music", None)
    target = Path(argument_words.output) if argument_words.output else path.with_suffix(".json")
    sidecar = write_chart_and_map(chart, target, path.name)
    print(f"-> {target}")
    if sidecar:
        print(f"-> {sidecar}（note 和事件对回源码行，sync.html 用）")

    if getattr(argument_words, "phira", False):
        out_root = Path(argument_words.phira_dir) if argument_words.phira_dir else path.parent / "out"
        archive = phira_package(chart, path, out_root, music)
        print(f"-> {archive}（丢进 Phira 本地导入）")

    if argument_words.preview:
        write_preview_html(chart, target.with_suffix(".preview.html"))
    if argument_words.serve:
        serve_preview(target, argument_words.port)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
