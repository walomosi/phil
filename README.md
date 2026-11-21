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

完整语法见 [SPEC.md](SPEC.md)，一页纸的规则、坐标换算和常用动作模板在 [CHEATSHEET.md](CHEATSHEET.md)。

## 用法

```
python phil.py build examples/demo.phil          # 生成 examples/demo.json
python phil.py build x.phil -o out/chart.json    # 指定输出
python phil.py build x.phil --check              # 只编译不落盘
python phil.py build x.phil --preview            # 顺带出一份双击就能看的 html
python phil.py build x.phil --serve --port 8123  # 起服务，改完自动刷新
python phil.py pec examples/demo.phil            # 另出 examples/demo.pec
python phil.py decompile chart.json -o chart.phil # json 反推成文本
python phil.py slice chart.json --beats 8:16 --name cut -o lib/cut.phil
python phil.py build x.phil --phira             # 打成 Phira 本地导入认的 zip
python phil.py editor examples/fun.phil         # 起编谱器窗口
```

音频用 `@music "曲目.mp3"` 引，路径相对谱面文件；`--phira` 会把它和图一起塞进包。变速写 `@bpm 240 @at [4:0]`，位置是小节:拍。事件层写 `layer 2 { ... }`，最多到 4。判定线可以直接写属性 `@line L0 z=3 group=1 cover=0 anchor=0.2,0.8 rotate=0`；note 后缀多了 `f`（下落倍率）和 `t255,80,80`（染色）。

函数库放在 `lib/`，谱面用 `@import ../lib/std.phil` 引。库里只能写 `she:(...)`，写 note 或判定线直接报错；本谱面同名定义会覆盖库版本。

只依赖 Python 3 标准库，没有第三方包。编译器不联网，不读环境变量。

`build.cmd` 一次跑完语法检查、单元测试和示例编译。

## 先看一眼再拿去用

`preview.html` 是个零依赖单页，读 RPE 的 json 按真实坐标画出来，能拖时间轴、能播放。开本地服务后直接挂参数载入：

```
python -m http.server 8123
# 浏览器打开 http://127.0.0.1:8123/preview.html?chart=examples/demo.json
```

双击 html 打开也行，但 `file://` 下 fetch 会被拦，只能在页面里拖 json 进去。判定线的位置、旋转、透明度、note 的落点都能对上，比装 RPE 快。

页头那排是划段用的：按住 Shift 在时间轴上拖一段，挑好判定线和函数名，点「存进函数库」就会弹保存框把 `she:(...)` 写到你指定的 `.phil`。浏览器不给文件选择器的时候退成下载，把文件拖回 `lib/` 效果一样；只想贴到现有库里就先点「复制代码」。

## 编谱器

`python phil.py editor examples/fun.phil` 会起一个本地窗口，画布上直接拖判定线、放 note、改事件终点值，保存时后端把内存里的 json 反编译回 `.phil` 再编译一遍自证没写坏。双击 `编谱器.cmd 谱面.phil` 一样的效果。

- 拖判定线：按住线拉，改当前拍所在那一段的 mx/my 终值
- Shift + 点空白：在指针位置放一个 note，类型由页头的 Q/W/E/R 决定
- 点 note：选中后拖动改 x，Delete 删掉，Ctrl+Z 撤回
- 底栏拖时间轴换拍；侧栏双击一行能跳到对应事件

只编第一层事件，多层和宏还得回文本里改。保存走的是反编译，注释和函数名会没。


## 输出什么

根结构按 RPE 的 `judgeLineList` 那一套写：`META`、`BPMList`、`judgeLineList`、`timeTags`。`META.RPEVersion` 固定 160，字段名和缓动编号取自 Phira 文档对 RPE 1.4.x 的描述。

判定线的每条事件通道都会被补成首尾相接的完整时间线：前面补一条 `-1000000` 起的锚点，后面补到 `100000`，中间的空档用前一条的末值填。RPE 取值是逐事件找第一个命中区间，不补的话空档会回落成 0，判定线直接闪回左上角。

## 能做什么，不能做什么

能：多判定线（含父子）、每线独立的四个事件通道、背面 note、假音符、note 的 `v/y/a/s` 四个属性、`she:(...)` 函数复用一段编排、`[小节:拍]` 与 `+n` 两种时间写法、另出一份 PEC。

不能：

- note 染色、`attachUI`、`tintHitEffects`、贝塞尔缓动没进语法。这几个字段名在 RPE 各版本上不完全一致，没真机验证过不敢乱写，先用默认值。
- 函数参数不能带空格。要传 `"一首歌"` 这种得先改分词，目前没做。
- 判定线贴图固定 `line.png`，谱面根目录得有这张图，否则 RPE 里线是空白的。

## PEC 那一路

`phil.py pec` 按 Phira 文档里的 PE 格式输出：第一行 offset，`bp` 起 BPM 行，事件用 `cp/cm`、`cd/cr`、`ca/cf`、`cv`，note 用 `n1`~`n4`，时间按 1/32 拍。坐标从 RPE 的 ±675/±450 换算成 PEC 的 2048×1400，角度取反（PEC 顺时针为正）。

三条硬限制，写在这免得踩：

- PEC 的移动只有一条同步缓动（`cm`），X 和 Y 通道缓动不一样时按 X 的走，Y 会有一点形状差。
- 速度事件没有缓动，每段起点当瞬时 `cv` 写，`1.0` 倍率对应 `10.000`。
- PEC 的 offset 读的时候会自己减 175 毫秒，这 175 我没往输出里补，差这么多。

超过 30 条判定线直接报错，PEC 承载不了。


## 还没验证的部分

json 过了 23 个单元测试（字段齐、时间链连续、坐标换算、note 属性、宏展开、PEC 输出、错误路径），也用 `preview.html` 渲染核对过位置。但没在真 RPE 里打开——这台机器上装过又卸了，社区包的安装器会往 D 盘根目录撒文件、还捆一个 JDK。

第一次用之前建议先拿一段 8 拍的小谱试一下，确认判定线位置和 note 高度符合预期。

如果判定线全透明，检查是不是漏了 `al` 通道的锚点行。如果 note 全堆在中间，检查 `@use` 是不是漏了。

## 文件

```
phil.py        编译器，单文件
test_phil.py   单元测试
SPEC.md        语法规范
CHEATSHEET.md  一页纸速查：编码流程、坐标、时间、判定线移动模板
preview.html   谱面预览器，零依赖
build.cmd      检查 + 测试 + 编译示例
examples/      demo.phil（语法全览）、fun.phil（28 拍小谱）、各自的 json 和 pec
```
