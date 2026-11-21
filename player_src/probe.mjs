// 点一遍播放/暂停/重播/进度/倍速，确认不是只有第一帧好看。
import { chromium } from "playwright-core";

const url = process.argv[2];
const out = process.argv[3];
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
page.on("pageerror", (error) => console.log("[pageerror]", error.message));
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
await page.waitForTimeout(2500);

const readTime = () => page.evaluate(() => document.getElementById("time").textContent);
console.log("auto:", await readTime());

await page.click("#toggle");
await page.waitForTimeout(1000);
const paused = await readTime();
await page.waitForTimeout(800);
console.log("pause:", paused, "->", await readTime());

await page.click("#restart");
await page.waitForTimeout(600);
console.log("restart:", await readTime());

await page.locator("#seek").evaluate((element) => {
  element.value = "500";
  element.dispatchEvent(new Event("input"));
  element.dispatchEvent(new Event("change"));
});
await page.waitForTimeout(400);
console.log("seek50:", await readTime());

await page.click("#rate");
await page.waitForTimeout(1500);
console.log("rate:", await page.textContent("#rate"), await readTime());

await page.screenshot({ path: out });
await browser.close();
