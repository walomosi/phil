// 粗略测播放器在密集段的帧率：数两秒内 requestAnimationFrame 次数
import { chromium } from "playwright-core";

const [url, seconds = "2"] = process.argv.slice(2);
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
await page.goto(url);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
await new Promise(r => setTimeout(r, 800));

const frames = await page.evaluate(async (span) => {
  let count = 0;
  const start = performance.now();
  await new Promise((resolve) => {
    const tick = () => {
      count += 1;
      if (performance.now() - start >= span) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  return count / (span / 1000);
}, Number(seconds) * 1000);

const state = await page.evaluate(() => window.__api.getState());
console.log(`fps: ${frames.toFixed(1)}  (${state.time.toFixed(1)}s / ${state.duration.toFixed(1)}s)`);
await browser.close();
