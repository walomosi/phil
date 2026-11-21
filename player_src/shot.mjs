// 用本机 Edge 跑一遍播放页并截图，验证“真的能自动往下走”。
// 只在开发时用，不进仓库产物：node shot.mjs <url> <out.png> [seconds]
import { chromium } from "playwright-core";
import path from "node:path";

const url = process.argv[2];
const out = process.argv[3];
const seconds = Number(process.argv[4] || 3);
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const browser = await chromium.launch({
  executablePath: edge,
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
page.on("console", (message) => console.log("[page]", message.type(), message.text()));
page.on("pageerror", (error) => console.log("[pageerror]", error.message));

await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 }).catch((error) => {
  console.log("ready timeout:", error.message);
});
await page.waitForTimeout(seconds * 1000);
const state = await page.evaluate(() => document.getElementById("time")?.textContent || "");
console.log("time label:", state);
await page.screenshot({ path: out });
await browser.close();
