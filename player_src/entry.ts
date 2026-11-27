// Copyright 2026 walomosi
// Licensed under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

// 把奇谱（kipphi / kipphi-player，MIT）包一层，做成 Phil 谱面的自动演示页。
// 这里只处理浏览器里需要的胶水：静音音轨、占位资源包、自动播放和进度控制。

import { Player, AudioProcessor, Images, Respack } from "kipphi-player";
import { Chart } from "kipphi";

const SKIN_DIR = "./player_assets";
const CANVAS_W = 1350;
const CANVAS_H = 900;

function writeAscii(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
}

// 8kHz 8bit 单声道静音 WAV。没有音乐文件时也得让播放器有个能走时间的音轨。
function silentWav(seconds: number, rate = 8000): Blob {
  const samples = Math.max(1, Math.floor(seconds * rate));
  const buffer = new ArrayBuffer(44 + samples);
  const view = new DataView(buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, samples, true);
  new Uint8Array(buffer, 44).fill(128);
  return new Blob([buffer], { type: "audio/wav" });
}

// 占位资源包里的打击特效带 K 字水印，正式演示换成一圈白光。
function buildHitFx(): OffscreenCanvas {
  const size = 256;
  const cols = 5;
  const canvas = new OffscreenCanvas(size * cols, size * cols);
  const context = canvas.getContext("2d");
  for (let frame = 0; frame < cols * cols; frame++) {
    const x = (frame % cols) * size;
    const y = Math.floor(frame / cols) * size;
    const progress = frame / (cols * cols - 1);
    const radius = 18 + progress * 92;
    const alpha = Math.max(0, 1 - progress);
    context.save();
    context.translate(x + size / 2, y + size / 2);
    context.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    context.lineWidth = 16 * (1 - progress) + 3;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = `rgba(180, 230, 255, ${alpha * 0.6})`;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(0, 0, radius * 0.7, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }
  return canvas;
}

function placeholderBackground(): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas 2d 不可用");
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "#121620");
  gradient.addColorStop(0.55, "#0d1017");
  gradient.addColorStop(1, "#05070a");
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("背景生成失败"));
    }, "image/png");
  });
}

async function loadSkin(): Promise<Respack> {
  const respack = await Respack.loadFromPhira(async (name: string) => {
    const response = await fetch(`${SKIN_DIR}/${name}`);
    if (!response.ok) throw new Error(`资源缺失 ${name}`);
    return await response.blob();
  });
  return respack;
}

export type MountOptions = {
  canvas: HTMLCanvasElement;
  chartUrl: string;
  onReady?: (info: { duration: number; notes: number; lines: number }) => void;
};

// kipphi 要求同一通道的事件时间严格递增，Phil 补链时会插零长度锚点，
// 这些锚点和后一条同拍起步的事件会让它每帧刷警告，先在这里压掉。
function beatsOf(stamp: number[] | number): number {
  if (Array.isArray(stamp)) return stamp[0] + (stamp[2] ? stamp[1] / stamp[2] : 0);
  return Number(stamp) || 0;
}

function compactChain(chain: unknown[]): unknown[] {
  const rows = chain as { startTime: number[]; endTime: number[] }[];
  const out: typeof rows = [];
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const next = rows[index + 1];
    const empty = beatsOf(row.startTime) === beatsOf(row.endTime);
    if (empty && next && beatsOf(next.startTime) <= beatsOf(row.startTime)) continue;
    if (out.length) {
      const previous = out[out.length - 1];
      if (beatsOf(row.startTime) < beatsOf(previous.endTime)) {
        row.startTime = previous.endTime.slice();
        if (beatsOf(row.endTime) <= beatsOf(row.startTime)) continue;
      }
    }
    out.push(row);
  }
  return out;
}

function sanitizeChart(chartData: {
  judgeLineList: {
    eventLayers?: Record<string, unknown>[];
    extended?: Record<string, unknown>;
    notes?: { startTime: number[]; endTime: number[] }[];
  }[];
}) {
  const endBeat = chartData.judgeLineList.reduce((top, line) => {
    let local = top;
    for (const note of line.notes || []) {
      local = Math.max(local, beatsOf(note.endTime));
    }
    for (const layer of line.eventLayers || []) {
      for (const chain of Object.values(layer)) {
        if (Array.isArray(chain)) {
          for (const row of chain as { endTime: number[] }[]) local = Math.max(local, beatsOf(row.endTime));
        }
      }
    }
    return local;
  }, 0);
  for (const line of chartData.judgeLineList) {
    for (const layer of line.eventLayers || []) {
      for (const [key, chain] of Object.entries(layer)) {
        if (Array.isArray(chain)) layer[key] = compactChain(chain);
      }
    }
    for (const [key, chain] of Object.entries(line.extended || {})) {
      if (Array.isArray(chain)) (line.extended as Record<string, unknown>)[key] = compactChain(chain);
    }
    fillDefaults(line, endBeat);
  }
  return chartData;
}

function constantEvent(value: number, endBeat: number) {
  return {
    startTime: [-1000000, 0, 1],
    endTime: [Math.ceil(endBeat) + 4, 0, 1],
    start: value,
    end: value,
    easingType: 1,
  };
}

// Phil 没写 sp/al 通道时给的是空数组，kipphi 会当成 0，速度 0 就意味着
// 所有 note 贴在线上不动、alpha 0 就是整条线看不见。补成常值。
function fillDefaults(line: { eventLayers?: Record<string, unknown>[] }, endBeat: number) {
  const layer = line.eventLayers?.[0];
  if (!layer) return;
  const defaults: Record<string, number> = {
    moveXEvents: 0,
    moveYEvents: 0,
    rotateEvents: 0,
    alphaEvents: 255,
    speedEvents: 1,
  };
  for (const [key, value] of Object.entries(defaults)) {
    const chain = layer[key];
    if (!Array.isArray(chain) || chain.length === 0) layer[key] = [constantEvent(value, endBeat)];
  }
}

export async function mount({ canvas, chartUrl, onReady }: MountOptions) {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;

  await Images.loadAndOptimize({
    anchor: `${SKIN_DIR}/Anchor.png`,
    below: `${SKIN_DIR}/Below.png`,
  });

  const respack = await loadSkin();
  (respack as unknown as { HIT_FX: OffscreenCanvas; spawnHitDrawer: () => void }).HIT_FX = buildHitFx();
  (respack as unknown as { spawnHitDrawer: () => void }).spawnHitDrawer();
  const chartData = await (await fetch(chartUrl)).json();
  if (!chartData.judgeLineList) throw new Error("这不是 RPE 格式的谱面 json");

  // kipphi 按 judgeLineGroups[Group] 找组，Phil 输出的是空数组，这里补名字。
  const groups = Array.isArray(chartData.judgeLineGroup) ? chartData.judgeLineGroup.slice() : [];
  const maxGroup = chartData.judgeLineList.reduce(
    (top: number, line: { Group?: number }) => Math.max(top, Number(line.Group) || 0),
    0
  );
  chartData.judgeLineGroup = Array.from(
    { length: maxGroup + 1 },
    (_, index) => groups[index] || `Group ${index}`
  );

  const duration = Number(chartData.chartTime) || 60;
  sanitizeChart(chartData);
  const chart = Chart.fromRPEJSON(chartData, duration);

  const audioContext = new AudioContext();
  const processor = new AudioProcessor();
  await processor.init({
    tap: silentWav(0.03),
    drag: silentWav(0.03),
    flick: silentWav(0.03),
  });
  processor.volume = 0;

  const track = new Audio(URL.createObjectURL(silentWav(duration + 3)));
  track.preload = "auto";
  // 谱面没有音乐文件，音轨本身就是静音；静音后浏览器允许不点就自动播。
  track.muted = true;
  const background = await createImageBitmap(await placeholderBackground());

  const player = new Player(canvas, processor, track, background, respack);
  // 默认会把 0 号线刷成绿色（编辑器里当前线的标记），演示里按普通线画。
  (player as unknown as { greenLine: number }).greenLine = -1;
  // 自带 HUD 顶上挂了一条帧率曲线和一行调试文本，整套关掉，连击/分数交给页面。
  Object.assign(player as unknown as Record<string, boolean>, {
    showsInfo: false,
    showsRenderingBaseline: false,
    showsLineID: false,
    showsLineCurve: false,
  });
  // 帧率/拍数文本是写死的，不跟开关走，只能在 fillText 这一层过滤。
  const rawFillText = player.context.fillText.bind(player.context);
  player.context.fillText = ((text: string, x: number, y: number, maxWidth?: number) => {
    if (/avg \d|^[0-9.]+s [0-9.]+b$/.test(String(text))) return;
    rawFillText(text, x, y, maxWidth);
  }) as typeof player.context.fillText;
  player.receive(chart, async () => undefined as unknown as ImageBitmap);
  player.render();

  const noteCount = chartData.judgeLineList.reduce(
    (total: number, line: { notes?: unknown[] }) => total + (line.notes?.length || 0),
    0
  );

  onReady?.({
    duration,
    notes: noteCount,
    lines: chartData.judgeLineList.length,
  });

  async function play() {
    if (audioContext.state === "suspended") await audioContext.resume();
    await track.play();
    player.play();
  }

  function pause() {
    player.pause();
  }

  function seekBeat(beat: number) {
    player.renderingBeats = Math.max(0, Math.min(beat, chart.getEffectiveBeats()));
    player.render();
  }

  function seekSeconds(seconds: number) {
    seekBeat(chart.timeCalculator.secondsToBeats(Math.max(0, seconds)));
  }

  function restart() {
    track.currentTime = 0;
    player.pause();
    seekBeat(0);
  }

  function setRate(rate: number) {
    track.defaultPlaybackRate = rate;
    track.playbackRate = rate;
  }

  function getState() {
    return {
      time: Math.max(0, player.time),
      duration,
      playing: !track.paused,
    };
  }

  // 关掉自带 HUD 后官方连击计数也停了，页面自己按谱面拍点推一个。只算 head，
  // maxCombo 本身就是按 head 数的，Hold 尾段进不进连击不影响分母。
  const noteTimes: number[] = [];
  for (const line of chartData.judgeLineList) {
    for (const note of line.notes ?? []) {
      const [bar, numerator, denominator] = note.startTime as [number, number, number];
      noteTimes.push(chart.timeCalculator.toSeconds(bar + numerator / denominator));
    }
  }
  noteTimes.sort((left, right) => left - right);

  return { play, pause, seekBeat, seekSeconds, restart, setRate, getState, player, chart, noteTimes, chartData };
}

declare global {
  interface Window {
    PhiLPlayer: { mount: typeof mount; canvasWidth: number; canvasHeight: number };
  }
}

window.PhiLPlayer = { mount, canvasWidth: CANVAS_W, canvasHeight: CANVAS_H };
