import { chromium } from "playwright";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
assert(fs.existsSync("dist/index.html"), "build missing");
const browser = await chromium.launch({
  executablePath: "/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
  args: ["--no-sandbox"],
});
const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
p.on("pageerror", (e) => { errors.push(e.message); console.error("PAGEERROR", e.message); });

// Stub Binance REST supaya QA offline & deterministik
const now = Math.floor(Date.now() / 3600000) * 3600;
const klines = Array.from({ length: 500 }, (_, i) => {
  const t = (now - (499 - i) * 3600) * 1000;
  const c = 90000 + i * 20 + Math.sin(i / 6) * 800;
  return [t, String(c - 100), String(c + 300), String(c - 300), String(c), "12.5", t + 3599999, "1000000", 10, "6", "500000", "0"];
});
await p.route("**data-api.binance.vision**", async (route) => {
  const url = route.request().url();
  if (url.includes("klines")) return route.fulfill({ json: klines });
  if (url.includes("ticker")) {
    const syms = ["BTC","ETH","SOL","BNB","XRP","ADA","DOGE","AVAX","LINK","DOT"];
    return route.fulfill({ json: syms.map((s, i) => ({
      symbol: s + "USDT", lastPrice: String(100 + i), openPrice: "99",
      highPrice: "110", lowPrice: "95", quoteVolume: "1234567", closeTime: Date.now(),
    })) });
  }
  return route.fulfill({ status: 404, json: {} });
});
await p.addInitScript(() => {
  window.__sockets = [];
  const RealWS = window.WebSocket;
  window.WebSocket = class {
    constructor(url) { this.url = url; this.readyState = 1; window.__sockets.push(this);
      setTimeout(() => this.onmessage?.({ data: JSON.stringify(
        url.includes("miniTicker")
          ? { data: { s: "BTCUSDT", c: "100000", o: "99000", h: "101000", l: "98000", q: "999999", E: Date.now() } }
          : { k: { s: "BTCUSDT", i: "1h", t: Math.floor(Date.now()/3600000)*3600000, o: "99900", h: "100200", l: "99800", c: "100050", v: "3.2" } }) }), 300);
    }
    close() { this.readyState = 3; }
  };
});
await p.goto(pathToFileURL("dist/index.html").href);
await p.waitForTimeout(2500);
assert.equal(await p.title().then(t => t.includes("LensaChart")), true);
assert.equal(await p.locator("#exchange option").count(), 6);
assert((await p.locator("#rail button").count()) >= 13, "rail tools");
assert.equal(await p.locator("#status").innerText(), "Live");

// Gambar trendline dengan seret di canvas
await p.click('#rail button[data-tool="trend"]');
const box = await p.locator("#draw").boundingBox();
await p.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.65);
await p.mouse.down();
await p.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.3, { steps: 12 });
await p.mouse.up();
await p.waitForTimeout(400);
const saved = await p.evaluate(() => localStorage.getItem("lensachart.draw.BTC.1h"));
assert(saved && JSON.parse(saved).length >= 1, "drawing saved: " + saved);
// Undo lalu redo
await p.keyboard.press("Control+z");
await p.waitForTimeout(200);
assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem("lensachart.draw.BTC.1h"))).length, 0);
await p.keyboard.press("Control+Shift+z");
await p.waitForTimeout(200);
assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem("lensachart.draw.BTC.1h"))).length, 1);
await p.click('#rail button[data-tool="cursor"]');

// Indikator: tambah RSI + MACD
await p.click("#ind");
await p.click('button[data-add="rsi"]');
await p.click('button[data-add="macd"]');
await p.click('button[data-add="bb"]');
await p.keyboard.press("Escape");
await p.waitForTimeout(600);

// Login modal jujur
await p.click("#login");
assert((await p.locator("#body").innerText()).includes("segera hadir"));
await p.click('[data-auth="daftar"]');
assert((await p.locator("#body").innerText()).includes("Daftar dengan Google"));
await p.keyboard.press("Escape");

// Panel trading
await p.click("#menuTrade");
assert.equal(await p.locator("#tradePane").isVisible(), true);
await p.fill("#ordAmt", "0.5");
await p.waitForTimeout(200);
assert((await p.locator("#ordTotal").innerText()).includes("USDT"));
await p.click("#ordGo");
assert((await p.locator("#body").innerText()).includes("tidak terkirim"));
await p.keyboard.press("Escape");
await p.click("#tabWatch");

// Timeframe + simbol
await p.click('[data-t="15m"]');
await p.waitForTimeout(1200);
await p.click('[data-coin="ETH"]');
await p.waitForTimeout(1200);

// Responsive 4 lebar, tanpa overflow horizontal
for (const width of [1280, 980, 768, 390]) {
  await p.setViewportSize({ width, height: 844 });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `qa-${width}.png` });
  const ok = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  if (!ok) console.log("culprits", await p.evaluate(() => {
    const out = [];
    document.querySelectorAll("*").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.right > innerWidth + 1 || r.left < -1)
        out.push(`${el.tagName}#${el.id}.${el.className} ${Math.round(r.left)}..${Math.round(r.right)}`);
    });
    return { sw: document.documentElement.scrollWidth, out: out.slice(0, 20) };
  }));
  console.log(width, "overflow-ok", ok);
  assert(ok, "overflow at " + width);
}
console.log("errors", errors);
assert.deepEqual(errors, []);
await browser.close();
console.log("QA OK");
