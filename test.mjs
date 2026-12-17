import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const code = readFileSync("core.js", "utf8");
const { merge, calc, bollinger, rsi, macd, stochastic, vwap, atr } =
  Function(code + ";return {merge,calc,bollinger,rsi,macd,stochastic,vwap,atr}")();
const a = [1, 2, 3].map((time) => ({ time, close: time }));
merge(a, { time: 3, close: 6 });
assert.equal(a.length, 3);
assert.equal(a[2].close, 6);
merge(a, { time: 2, close: 4 });
assert.equal(a[1].close, 2);
merge(a, { time: 4, close: 8 });
assert.equal(a.length, 4);
assert.equal(calc(a, 3, false).at(-1).value, 16 / 3);
assert.equal(calc(a, 3, true).at(-1).value, 5.5);
// Seri sintetis 100 candle naik-turun
const rows = Array.from({ length: 100 }, (_, i) => {
  const c = 100 + i * 0.5 + Math.sin(i / 5) * 3;
  return { time: 1700000000 + i * 3600, open: c - 0.4, high: c + 1,
    low: c - 1, close: c, volume: 10 + i };
});
const bb = bollinger(rows, 20, 2);
assert.equal(bb.middle.length, 81);
assert(bb.upper.at(-1).value > bb.middle.at(-1).value);
assert(bb.lower.at(-1).value < bb.middle.at(-1).value);
const r = rsi(rows, 14);
assert.equal(r.length, 86);
assert(r.every((p) => p.value >= 0 && p.value <= 100));
const up = Array.from({ length: 30 }, (_, i) => ({
  time: i, open: i, high: i + 1, low: i, close: i + 1, volume: 1 }));
assert.equal(rsi(up, 14).at(-1).value, 100);
const m = macd(rows);
assert(m.line.length > 50 && m.signal.length > 40 && m.hist.length === m.signal.length);
const st = stochastic(rows, 14, 3, 3);
assert(st.k.length > 50 && st.d.length > 40);
assert(st.k.every((p) => p.value >= 0 && p.value <= 100));
const vw = vwap(rows);
assert.equal(vw.length, 100);
assert(vw.at(-1).value > 100 && vw.at(-1).value < 160);
const at = atr(rows, 14);
assert(at.length === 86 && at.at(-1).value > 0);
console.log("OK merge / SMA / EMA / BB / RSI / MACD / Stochastic / VWAP / ATR");
