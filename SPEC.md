# PhiL — 给 RPE 用的谱面文本语言

写 Phigros 谱面时，RPE 只认 json。json 手写不动，所以这里有 PhiL：一行一拍，敲进编辑器就能出谱，`phil build` 出来的是 RPE 能直接打开的文件。

和 simai 的关系仅有手感：`[小节:拍]` 定拍、`/` 分隔同拍、一个字母一种键。别的都是为 Phigros 重做的，因为 RPE 的谱面一半是判定线表演。

## 最小可跑示例

```
@meta bpm 174 level 15 name "demo"

@line L0 z 0
@use L0

[0:0]
Q0.5 / E0.9
R0.2+2

@L0.mv [0:0] 0.5,0.5 lin 0
@L0.mv [0:1] 0.5,0.1 io 2
```

`phil build demo.phil` 得到 `demo.json`。

## 键位

| 记号 | note | RPE type | 颜色 |
|---|---|---|---|
| `Q` | Tap | 1 | 蓝 |
| `W` | Drag | 4 | 黄 |
| `E` | Flick | 3 | 红 |
| `R` | Hold | 2 | 长条 |

位置紧随其后，取 `0`~`1`，是屏幕宽度的归一化坐标，`0.5` 是正中。编译时换算成 RPE 的 `positionX = (x - 0.5) * 1350`。

```
Q0.5          一个 tap 在正中
Q0.2,0.8      同一拍两个 tap
R0.5+2        长条，从正中开始，持续 2 拍
Q0.5'         背面下落（RPE above = 2）
Q0.5?         假音符（isFake = 1）
E0.3'?        背面 + 假
```

`Q` 后面的 `+n` 只对 `R` 有意义，别的类型写了会被忽略。

一行可以串多个，用 ` / ` 隔开。同一行共享该行的时间头。

## 时间

```
[0:0]     第 0 小节第 0 拍
[3:2.5]   第 3 小节第 2.5 拍
[7:0]     第 7 小节开头
```

小节长度默认 4 拍，`@meta meter 3` 改成 3 拍一小节。

事件行的时间还可以写 `+n`，表示从该通道上一个事件结束处开始，往后 n 拍。

## 头部与判定线

```
@meta bpm 174 offset 320 level 15
@meta name "Song" charter "me" composer "someone" song "base.mp3"
@meta meter 4

@line L0 z 0
@line L1 z 20 father L0
@use L1
```

`@meta offset` 单位毫秒，正数表示谱面比音乐快，和 RPE 的 META.offset 一致。

`z` 对应 `zOrder`，`father` 是父线名字，编译成索引。`@use` 之后出现的 note 都挂在这条线上，直到下一条 `@use`。

## 判定线事件

```
@线名.通道 起点 值 缓动 时长
```

```
@L0.mv  [0:0] 0.5,0.5 lin 0     先钉住初始状态，时长 0
@L0.mv  [0:1] 0.5,0.10 io 2     用 2 拍移到上方
@L0.rot [0:1] 90 io 2
@L0.al  [0:0] 255 lin 0
@L0.al  [0:2] 0 ob 0.5
```

四个通道：

| 通道 | 对应 | 取值范围 |
|---|---|---|
| `mv` | moveX + moveY 同发 | x, y 均 0~1 |
| `mx` | 只动 X | 0~1 |
| `my` | 只动 Y | 0~1 |
| `rot` | 旋转 | 度，顺时针 |
| `al` | 透明度 | 0~255 |
| `sp` | 音符流速 | 倍率 |

`mv` 的 y 归一化后按 `(y - 0.5) * 900` 换算，0 在屏幕底、1 在顶部。

每个通道的第一条建议是 `lin 0` 的锚点，否则 RPE 在锚点之前取默认值 0，判定线会从左上角飞进来。

## 缓动

代号对应 RPE `easingType`：

```
lin 1    o 2     i 3     oq 4    iq 5
ios 6    ioq 7   oc 8    ic 9    oqt 10
iqt 11   ioc 12  ioqt 13 oq5 14  iq5 15
oe 16    ie 17   ocir 18 icir 19 ob 20
ib 21    iocir 22 iob 23  oel 24  iel 25
obn 26   ibn 27  iobn 28 ioel 29
```

`o` 开头是减速，`i` 是加速，`io` 是两头缓。这是 RPE 自己的命名，不是 CSS 那套。

## 函数

`she:(...)`。定义带花括号，调用不带。

```
she:(blink l) {
  @$l.al [0:2] 0 io 0.25
  @$l.al +0.25 255 lin 0.25
  @$l.al +0.25 0 io 0.25
}

she:(blink L1)
```

`$名字` 在定义体内做文本替换，参数按位置传入，空格分隔。替换发生在编译前，所以函数里能写任何合法语句，包括嵌套调用别的函数。

参数里有空格就得引号，目前没实现引号，别传带空格的串。

递归深度上限 8 层，超了直接报错，防止自己调自己把栈压穿。

几个能直接用的：

```
she:(flash l t) {          # 判定线闪一下
  @$l.al $t 0 io 0.1
  @$l.al +0.1 255 lin 0.1
}

she:(sweep l d) {          # 从左边扫到右边
  @$l.mx [+0] 0 lin 0
  @$l.mx +0 $d io 1
}
```

## 输出

`phil build x.phil` 默认写 `x.json`，`-o` 指定路径，`--check` 只校验不落盘。

产物结构是 RPE 的 `judgeLineList` 那份，`META.RPEVersion` 写 160。RPE 打开后如果判定线全是透明的，先看是不是漏了 `al` 锚点。

## 边界

- 一个 `.phil` 只能定义一遍 `@line` 名字，重名报错。
- note 的 x 超出 0~1 不报错，会落到屏幕外，RPE 里看不见但物量算。这是故意的，叠判定线时常需要。
- 事件不自动补齐中间空档。两条事件之间留空，RPE 会在空档取前一条的结束值，看起来是硬的，通常就是你想要的。
- Hold 的 `+n` 是拍数，不是秒。BPM 变了之后这个长度不变，这是 RPE 的原始语义。
- 不支持 PEC。PEC 是老格式，RPE 导出它要额外修正，不做。
