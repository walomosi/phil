#!/usr/bin/env python3
"""PhiL compiler: .phil text -> chart.json that Re:PhiEdit opens directly.

Field names and easing numbers follow the Phira chart-format docs for RPE.
Do not "fix" them from memory; RPE silently misloads unknown keys.
"""

from __future__ import annotations

import argparse
import json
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

NOTE_RE = re.compile(r"^([QWER])([-0-9.,]+)(?:\+([0-9.]+))?('?)(\?)?$")
TIME_RE = re.compile(r"^\[(\d+):([0-9.]+)\]$")
REL_TIME_RE = re.compile(r"^\+([0-9.]+)$")
HEAD_RE = re.compile(r"^\[(\d+):([0-9.]+)\]\s*(.*)$")
MACRO_DEF_HEAD = re.compile(r"^she:\(\s*(\w+)\s*((?:\w+\s*)*)\)\s*\{$")
MACRO_CALL = re.compile(r"^she:\(\s*(\w+)\s+([^)]*?)\s*\)$")
EVENT_RE = re.compile(r"^@(\w+)\.(mv|mx|my|rot|al|sp)$")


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
        key, positions, hold, back, fake = match.groups()
        note_type = NOTE_TYPES[key]
        above = 2 if back else 1
        is_fake = 1 if fake else 0
        duration = float(hold) if (hold and note_type == 2) else 0.0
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
                "size": 1.0,
                "alpha": 255,
                "visibleTime": 999999.0,
                "yOffset": 0.0,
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
            self._push_event(line, "mx", start_beat, duration, stage_x(x), line["cursor"]["mx"], EASING[easing_name])
            self._push_event(line, "my", start_beat, duration, stage_y(y), line["cursor"]["my"], EASING[easing_name])
            return

        if len(values) != 1:
            raise PhiLError(f"{head} 只要一个值")
        target = float(values[0])
        if channel == "mx":
            target = stage_x(target)
        elif channel == "my":
            target = stage_y(target)
        self._push_event(line, channel, start_beat, duration, target, line["cursor"][channel], EASING[easing_name])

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
            layers = {key: self._finish_chain(events) for key, events in line["events"].items()}
            layers = {f"{self._channel_field(key)}": value for key, value in layers.items() if value}
            judge_lines.append({
                "Group": 0,
                "Name": name,
                "Texture": "line.png",
                "anchor": [0.5, 0.5],
                "eventLayers": [layers] if layers else [],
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
    parser = argparse.ArgumentParser(prog="phil", description="PhiL -> RPE chart.json")
    sub = parser.add_subparsers(dest="command", required=True)
    build = sub.add_parser("build", help="compile a .phil file")
    build.add_argument("source")
    build.add_argument("-o", "--output")
    build.add_argument("--check", action="store_true", help="compile but write nothing")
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

    target = Path(args.output) if args.output else path.with_suffix(".json")
    target.write_text(json.dumps(chart, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"-> {target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
