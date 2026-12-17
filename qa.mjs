import { chromium } from "playwright";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
assert(fs.existsSync("dist/index.html"), "TradingScope build missing");
const browser = await chromium.launch();
const p = await browser.newPage();
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e);
});
p.on("requestfailed", (r) => console.log(r.url(), r.failure()));
await p.addInitScript(() => {
  window.sockets = [];
  window.WebSocket = class extends WebSocket {
    constructor(url) {
      super(url);
      sockets.push(this);
    }
  };
});
await p.goto(pathToFileURL("dist/index.html").href);
const wait = () => p.waitForSelector("#status.live", { timeout: 20000 });
await wait();
for (const width of [1280, 980, 768, 390]) {
  await p.setViewportSize({ width, height: 844 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${width}.png`, fullPage: true });
  console.log(width, await p.locator("#plot").boundingBox());
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
}
const snapshot = () =>
  p.evaluate(() => [
    rows.length,
    rows.at(-1).time,
    rows.at(-1).volume,
    document.querySelector("#ohlc").innerText,
  ]);
const a = await snapshot();
await p.waitForTimeout(5200);
const b = await snapshot();
console.log(a, b);
assert.notDeepEqual(a, b);
await p.click('[data-t="5m"]');
await wait();
await p.click("#watch");
await p.click('[data-coin="ETH"]');
await wait();
await p.waitForTimeout(2600);
const active = await p.evaluate(() =>
  sockets.filter((s) => s.readyState !== 3).map((s) => s.url),
);
console.log(active);
assert.equal(active.length, 2);
assert(active.some((x) => x.includes("ethusdt@kline_5m")));
await p.click("#ind");
await p.click("text=EMA 20");
assert(await p.isChecked("#i2"));
await p.keyboard.press("Escape");
await p.mouse.move(150, 400);
await p.waitForTimeout(300);
console.log(await snapshot());
assert.deepEqual(errors, []);
await browser.close();
