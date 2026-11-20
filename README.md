# PhiL

写 Phigros 谱面用的文本语言，编译成 RPE 能直接打开的 `chart.json`。

RPE 里拖判定线、对齐拍点很费时间；PhiL 就是一行一拍敲进去，判定线运动用事件行写死，编译完拿 RPE 打开再微调。

```
@meta bpm 174 level 15 name "demo"
@line L0 z 0
@use L0

[0:0]
Q0.5 / E0.9
[0:1]
R0.2+2

@L0.mv [0:0] 0.5,0.5 lin 0
@L0.mv [0:1] 0.5,0.1 io 2
```

四个键位就是 RPE 的四类 note：`Q` 蓝（Tap）、`W` 黄（Drag）、`E` 红（Flick）、`R` 长条（Hold）。位置写在字母后面，0~1 归一化。

完整语法见 [SPEC.md](SPEC.md)。

## 用法

```
python phil.py build examples/demo.phil          # 生成 examples/demo.json
python phil.py build x.phil -o out/chart.json    # 指定输出
python phil.py build x.phil --check              # 只编译不落盘
```

只依赖 Python 3 标准库，没有第三方包。编译器不联网，不读环境变量。

`build.cmd` 一次跑完语法检查、单元测试和示例编译。

## 输出什么

根结构按 RPE 的 `judgeLineList` 那一套写：`META`、`BPMList`、`judgeLineList`、`timeTags`。`META.RPEVersion` 固定 160，字段名和缓动编号取自 Phira 文档对 RPE 1.4.x 的描述。

判定线的每条事件通道都会被补成首尾相接的完整时间线：前面补一条 `-1000000` 起的锚点，后面补到 `100000`，中间的空档用前一条的末值填。RPE 取值是逐事件找第一个命中区间，不补的话空档会回落成 0，判定线直接闪回左上角。

## 能做什么，不能做什么

能：多判定线（含父子）、每线独立的四个事件通道、背面 note、假音符、`she:(...)` 函数复用一段编排、`[小节:拍]` 与 `+n` 两种时间写法。

不能：

- 只出 RPE 的 json，不出 PEC。PEC 需要额外修正，另外 RPE 自己也能导。
- 函数参数不能带空格。要传 `"一首歌"` 这种得先改分词，目前没做。
- `visibleTime`、`yOffset`、音符染色、`attachUI`、贝塞尔缓动这些没暴露到语法里，编译出来是默认值。要精细调就在 RPE 里改，PhiL 只负责把骨架搭好。
- 判定线贴图固定 `line.png`，谱面根目录得有这张图，否则 RPE 里线是空白的。

## 还没验证的部分

生成的 json 过了结构断言和 11 个单元测试（字段齐、时间链连续、坐标换算、宏展开、错误路径），但没有在真 RPE 里打开过——这台机器上没装。第一次用之前建议先拿一段 8 拍的小谱试一下，确认判定线位置和 note 高度符合预期。

如果判定线全透明，检查是不是漏了 `al` 通道的锚点行。如果 note 全堆在中间，检查 `@use` 是不是漏了。

## 文件

```
phil.py        编译器，单文件
test_phil.py   单元测试
SPEC.md        语法规范
build.cmd      检查 + 测试 + 编译示例
examples/      demo.phil 和它编出来的 json
```
