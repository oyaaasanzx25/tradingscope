import { chromium } from "playwright";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch(),
  p = await browser.newPage({ viewport: { width: 1280, height: 844 } });
p.setDefaultTimeout(18000);
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e);
});
await p.addInitScript(() => {
  window.wsLog = [];
  window.WebSocket = class extends WebSocket {
    constructor(url) {
      super(url);
      wsLog.push(this);
    }
  };
});
await p.route("**/klines?*", (r) => r.abort(), { times: 1 });
await p.goto(pathToFileURL("dist/index.html").href);
await p.click("#message button");
await p.waitForSelector("#status.live");
console.log("REST retry OK");
await p.waitForFunction(() => Object.keys(quotes).length === 10);
await p.mouse.move(240, 420);
await p.waitForFunction(() => hover && hover.time !== rows.at(-1).time);
console.log("crosshair", await p.innerText("#stamp"));
await p.evaluate(() =>
  chart.timeScale().setVisibleLogicalRange({ from: 1, to: 80 }),
);
await p.waitForFunction(() => rows.length >= 1000);
console.log("older", await p.evaluate(() => rows.length));
await p.click("#reset");
await p.evaluate(() => wsLog.find((s) => s.url.includes("kline")).close());
await p.waitForFunction(
  () => wsLog.length >= 3 && document.querySelector("#status.live"),
);
console.log("reconnect OK");
await p.click("#kind");
await p.click("text=Area");
await p.click("#full");
await p.keyboard.press("Escape");
await p.click("#pair");
await p.fill("input", "sol");
await p.keyboard.press("Enter");
await p.waitForSelector("#status.live");
assert.equal(await p.evaluate(() => symbol), "SOL");
await p.click("#legal");
assert(await p.isVisible("dialog a"));
await p.keyboard.press("Escape");
assert(!/TradingView/i.test(await p.innerText("body")));
console.log("search, area, license OK");
assert.deepEqual(errors, []);
await browser.close();
