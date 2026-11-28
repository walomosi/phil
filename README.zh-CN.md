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
python phil.py sync examples/demo.phil          # 左边源码右边画布
```

音频用 `@music "曲目.mp3"` 引，路径相对谱面文件；`--phira` 会把它和图一起塞进包。变速写 `@bpm 240 @at [4:0]`，位置是小节:拍。事件层写 `layer 2 { ... }`，最多到 4。判定线可以直接写属性 `@line L0 z=3 group=1 cover=0 anchor=0.2,0.8 rotate=0`；note 后缀有 `f`（下落倍率）、`t255,80,80`（染色）、`T`（打击特效染色）、`j`（判定区）、`h"文件"`（打击音）。

手写几十个小节太慢，所以还有一层批量语法：`$x = 0.5` 变量、`(0.1 + $i * 0.02)` 表达式、`rep 16 { ... }` 循环、`@grid 1/16` 自动步进、`@sec 12.5` 按秒定位、`@ease io` 默认缓动、`@copy L0 as L1 mirror=1` 整线镜像、`Q0.1->0.9 by8` 一行铺一串 note。细节在 SPEC 的「表达式与变量」「批量生成」两节。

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

## 源码挨着画布

`python phil.py sync examples/demo.phil` 编译一遍，在 json 旁边写一份 `demo.map.json`，然后开一个左右分栏的页面：左边 `.phil`，右边画布。点播放，屏幕上正在动的东西是哪一行写出来的，那一行就亮。note 落下的瞬间闪一下，动画则整段跑多久就亮多久。点某一行，画布跳到那一拍。

```
python phil.py sync x.phil                        # 8126 端口，自动开 Edge
python phil.py sync x.phil --port 8130 --no-open
# http://127.0.0.1:8126/sync.html?chart=examples/demo.json&beat=8
```

映射存成旁挂文件而不是塞进 json 根：RPE 和 Phira 都对来路不明的根键不客气。每条记的是 note 或事件来自第几行（从 1 数）。循环铺出来的都指回模板那一行，宏体指回调用那一行，`@copy` 指回 copy 那一行——反正都是你真正要去改的那行。

`editors/vscode/` 是 `.phil` 的 TextMate 语法：指令、时间头、键位、属性、缓动代号、宏、注释都有作用域，另配括号匹配和 18 个片段。打包安装：

```
cd editors/vscode
npx @vscode/vsce package --no-dependencies
code --install-extension phil-0.1.0.vsix
```

## 编谱器

`python phil.py editor examples/fun.phil` 会起一个本地窗口，画布上直接拖判定线、放 note、改事件终点值，保存时后端把内存里的 json 反编译回 `.phil` 再编译一遍自证没写坏。双击 `编谱器.cmd 谱面.phil` 一样的效果。

- 拖判定线：按住线拉，改当前拍所在那一段的 mx/my 终值；线选中后右侧能切事件层 0~4
- Shift + 点空白：在指针位置放一个 note，类型由页头的 `q/w/e/r` 决定；网格吸附可选到 1/16
- 选 note：点选或空白拖框，整组拖改 x，Ctrl+C/V 复制粘贴，右侧按钮镜像，Delete 删；多选时「对齐 X」把它们拉到第一个 note 的 x，「吸附拍」按当前网格归整时间
- 单选 note 的属性面板：类型、x、y、v、a、s、f、Hold 时长、染色、假音，改完点「应用」，数字非法就不动
- Hold 尾巴：直接拖尾部端点改时长，跟网格走
- 顶栏「新建」：填名字和 BPM，在谱面同目录写一份最小模板并切过去
- 事件列表每行的终值框可以直接输数字，回车生效
- 撤销栈 60 步，顶栏「撤销 / 重做」或 Ctrl+Z / Ctrl+Shift+Z、Ctrl+Y
- 地址栏加 `?beat=300` 打开就跳到第 300 拍
- BPM 面板列变速点，点「+ 变速」插一条，保存时回写成 `@bpm ... @at`
- 播放按钮按 BPM 分段推进，底栏拖时间轴换拍，秒和拍双向显示

保存走的是反编译，注释和函数名会没；宏已经展开，改回来是具体语句。

## 播放器

`python phil.py player examples/message骨架.json` 起一个本地页面，读 RPE 的 json 直接按游戏的样子跑：note 下落、判定线移动旋转、连击和分数累加、命中光圈。传 `.phil` 会先编译再播。

```
python phil.py player examples/demo.json              # 自动开浏览器
python phil.py player x.phil --port 8125 --no-open    # 只起服务
# http://127.0.0.1:8125/player.html?chart=examples/demo.json&beat=60
```

- 打开即自动播放（音轨全程静音，绕开浏览器的自动播放限制）；`?gate=1` 换成点一下才开始
- 底栏：播放/暂停、重播、倍速（1× / 1.5× / 2× / 0.5×）、进度条、时间、全屏
- `?beat=<秒>` 直接从该秒开始，调试密集段方便
- 谱面不是 Phira 的打包格式，不需要装客户端；数据只走 `chart.json`

渲染层用的是 [kipphi-player](https://github.com/Team-Zincs/kipphi)（MIT），原生吃 RPE 的 `judgeLineList`。`player_assets/` 里是它自带的占位贴图和提示音，`click/hold/flick/drag` 那套图来自 Kipphi 官方纹理（Zes-M-Young，CC BY-NC-SA 4.0），只作本地预览，不是 Phigros 官方皮肤。打击光圈是运行时另画的，替掉了原包里带水印的那张。

改渲染逻辑要重新打包：

```
cd player_src
npm install
npm run build      # esbuild 打 entry.ts，再跑 patch.mjs 改字面量
```

`patch.mjs` 只做两处替换：判定线默认色改成中性白、连击标题 `KIPPHI` 改成 `COMBO`。`shot.mjs` / `probe.mjs` / `fps.mjs` 是开发时用 playwright-core 驱动本机 Edge 截图、验控制、测帧率的脚本，跑播放器不需要它们。

实测（本机 Edge，1500×1000）：777 note 的骨架谱密集段 47~54 fps；播放、暂停、重播、拖进度、切倍速都验过。真 Phira 客户端的表现仍未实测。

## 输出什么

根结构按 RPE 的 `judgeLineList` 那一套写：`META`、`BPMList`、`judgeLineList`、`timeTags`。`META.RPEVersion` 固定 160，字段名和缓动编号取自 Phira 文档对 RPE 1.4.x 的描述。

判定线的每条事件通道都会被补成首尾相接的完整时间线：前面补一条 `-1000000` 起的锚点，后面补到 `100000`，中间的空档用前一条的末值填。RPE 取值是逐事件找第一个命中区间，不补的话空档会回落成 0，判定线直接闪回左上角。

## 能做什么，不能做什么

能：多判定线（含父子）、每线独立的五个事件通道加独立的缩放通道、事件层 0~4、背面 note、假音符、note 的 `v/y/a/s/f/t/T/j/h` 属性、`she:(...)` 函数复用一段编排、`[小节:拍]` 与 `+n` 两种时间写法、变量与表达式、`rep` 循环、网格步进、按秒定位、默认缓动、整线复制镜像、note 序列、另出一份 PEC。

不能：

- `attachUI`、判定线贴图、打击特效、贝塞尔缓动没进语法。这几个字段名在 RPE 各版本上不完全一致，没真机验证过不敢乱写，先用默认值。
- `extended.scaleX/scaleY` 只按格式输出，Phira 认不认没实测。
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

json 过了 73 个单元测试（字段齐、时间链连续、坐标换算、note 属性、宏展开、表达式、循环、序列、整线复制、extended、PEC 输出、源码行号映射、错误路径），也用 `preview.html` 渲染核对过位置。但没在真 RPE 里打开——这台机器上装过又卸了，社区包的安装器会往 D 盘根目录撒文件、还捆一个 JDK。

`sync.html` 的联动是拿 headless Edge 截图加像素采样验的：note 触发的行、跨度事件覆盖的行、跟随滚动、点行跳转都对上了，没在真浏览器里手点过。

VS Code 扩展只做了离线 tokenize（`vscode-textmate` + `oniguruma`，6 份真实谱面全覆盖）和 vsix 结构校验，没装进真 VS Code 看颜色——装完发现某个作用域偏色，改 `syntaxes/phil.tmLanguage.json` 里对应的 `name` 就行，`README` 里有作用域对照表。

第一次用之前建议先拿一段 8 拍的小谱试一下，确认判定线位置和 note 高度符合预期。

如果判定线全透明，检查是不是漏了 `al` 通道的锚点行。如果 note 全堆在中间，检查 `@use` 是不是漏了。

## 文件

```
phil.py        编译器，单文件
test_phil.py   单元测试
SPEC.md        语法规范
CHEATSHEET.md  一页纸速查：编码流程、坐标、时间、批量生成、判定线移动模板
preview.html   谱面预览器，零依赖
sync.html      源码和画布左右对照，`phil sync` 用
editors/vscode/  `.phil` 的语法高亮、片段、语言配置
editor.html    编谱器前端，零依赖（后端在 phil.py 里）
player.html    播放器页面（Phira 风格预览，控制条在底部）
player.bundle.js  播放器打包产物，esbuild 出，离线可用
player_src/    播放器源码（entry.ts）和打包脚本，node_modules 不入库
player_assets/ 播放器占位贴图、提示音、info.yml
编谱器.cmd     双击起编谱器
build.cmd      检查 + 测试 + 编译示例
examples/      demo.phil（语法全览）、fun.phil（28 拍小谱）、message骨架.phil（20 线 777 note 压测谱）、message三线.phil（777 note，3 条主线 + 3 条短判定线，短线用 sx 缩到 note 宽度并淡入淡出）、各自的 json 和 pec
```

## 许可

代码走 Apache-2.0，全文在 [LICENSE](LICENSE)。分发时把 [NOTICE](NOTICE) 一起带上——里面有 kipphi-player 的 MIT 声明和版权行，这是它要求的。

`player_assets/` 不算在 Apache-2.0 里：那套贴图和提示音来自 Kipphi 官方纹理（Zes-M-Young），CC BY-NC-SA 4.0，非商用、要署名、改了得同样开放。要商用得自己找原作者谈。`player.bundle.js` 是把这段 MIT 代码打进去的产物，同样受 NOTICE 约束。

fork 之后改过 `phil.py`、`editor.html` 这类文件，记得在里面标一句"某某修改于某年"——Apache-2.0 第 4(b) 条管这个，不是可选项。
