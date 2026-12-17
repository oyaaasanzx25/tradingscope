function merge(rows, bar) {
  const prev = rows.at(-1);
  if (!prev || bar.time > prev.time) rows.push(bar);
  else if (prev.time === bar.time) rows[rows.length - 1] = bar;
  else return false;
  return true;
}
function calc(rows, n, ema) {
  const line = [];
  let sum = 0,
    value;
  rows.forEach(({ time, close }, i) => {
    sum += close - (i >= n ? rows[i - n].close : 0);
    if (i < n - 1) return;
    value = ema && i >= n ? value + ((close - value) * 2) / (n + 1) : sum / n;
    line.push({ time, value });
  });
  return line;
}
// --- Indikator teknikal (murni, bisa diuji di test.mjs) ---
function emaSeries(values, n) {
  const out = new Array(values.length).fill(null);
  if (values.length < n) return out;
  let v = values.slice(0, n).reduce((a, b) => a + b, 0) / n;
  out[n - 1] = v;
  const k = 2 / (n + 1);
  for (let i = n; i < values.length; i++) {
    v = values[i] * k + v * (1 - k);
    out[i] = v;
  }
  return out;
}
function bollinger(rows, n = 20, mult = 2) {
  const upper = [], middle = [], lower = [];
  let sum = 0, sum2 = 0;
  rows.forEach((b, i) => {
    sum += b.close; sum2 += b.close * b.close;
    if (i >= n) { sum -= rows[i - n].close; sum2 -= rows[i - n].close ** 2; }
    if (i < n - 1) return;
    const mean = sum / n;
    const sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
    middle.push({ time: b.time, value: mean });
    upper.push({ time: b.time, value: mean + mult * sd });
    lower.push({ time: b.time, value: mean - mult * sd });
  });
  return { upper, middle, lower };
}
function rsi(rows, n = 14) {
  const out = [];
  if (rows.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = rows[i].close - rows[i - 1].close;
    if (d > 0) gain += d; else loss -= d;
  }
  gain /= n; loss /= n;
  const push = (i) => out.push({
    time: rows[i].time,
    value: loss === 0 ? 100 : 100 - 100 / (1 + gain / loss),
  });
  push(n);
  for (let i = n + 1; i < rows.length; i++) {
    const d = rows[i].close - rows[i - 1].close;
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
    push(i);
  }
  return out;
}
function macd(rows, fast = 12, slow = 26, sig = 9) {
  const closes = rows.map((b) => b.close);
  const ef = emaSeries(closes, fast), es = emaSeries(closes, slow);
  const line = [], hist = [], signal = [];
  const macdVals = closes.map((_, i) =>
    ef[i] != null && es[i] != null ? ef[i] - es[i] : null);
  const start = macdVals.findIndex((v) => v != null);
  if (start < 0) return { line, signal, hist };
  const sigVals = emaSeries(macdVals.slice(start), sig);
  rows.forEach((b, i) => {
    if (macdVals[i] == null) return;
    line.push({ time: b.time, value: macdVals[i] });
    const s = sigVals[i - start];
    if (s != null) {
      signal.push({ time: b.time, value: s });
      hist.push({ time: b.time, value: macdVals[i] - s,
        color: macdVals[i] - s >= 0 ? "#21cca288" : "#fc5d7688" });
    }
  });
  return { line, signal, hist };
}
function stochastic(rows, n = 14, smoothK = 3, smoothD = 3) {
  const rawK = [];
  rows.forEach((b, i) => {
    if (i < n - 1) { rawK.push(null); return; }
    let hi = -Infinity, lo = Infinity;
    for (let j = i - n + 1; j <= i; j++) {
      hi = Math.max(hi, rows[j].high); lo = Math.min(lo, rows[j].low);
    }
    rawK.push(hi === lo ? 50 : ((b.close - lo) / (hi - lo)) * 100);
  });
  const sma = (vals, p) => vals.map((_, i) => {
    if (i < p - 1) return null;
    const w = vals.slice(i - p + 1, i + 1);
    return w.some((v) => v == null) ? null : w.reduce((a, b) => a + b, 0) / p;
  });
  const kVals = sma(rawK, smoothK), dVals = sma(kVals, smoothD);
  const k = [], d = [];
  rows.forEach((b, i) => {
    if (kVals[i] != null) k.push({ time: b.time, value: kVals[i] });
    if (dVals[i] != null) d.push({ time: b.time, value: dVals[i] });
  });
  return { k, d };
}
function vwap(rows) {
  // VWAP sesi UTC: reset tiap hari UTC (batas candle Binance = UTC).
  const out = [];
  let pv = 0, vol = 0, day = null;
  for (const b of rows) {
    const d = Math.floor(b.time / 86400);
    if (d !== day) { day = d; pv = 0; vol = 0; }
    const tp = (b.high + b.low + b.close) / 3;
    pv += tp * b.volume; vol += b.volume;
    if (vol > 0) out.push({ time: b.time, value: pv / vol });
  }
  return out;
}
function atr(rows, n = 14) {
  const out = [];
  if (rows.length <= n) return out;
  let v = 0;
  const tr = (i) => Math.max(
    rows[i].high - rows[i].low,
    Math.abs(rows[i].high - rows[i - 1].close),
    Math.abs(rows[i].low - rows[i - 1].close));
  for (let i = 1; i <= n; i++) v += tr(i);
  v /= n;
  out.push({ time: rows[n].time, value: v });
  for (let i = n + 1; i < rows.length; i++) {
    v = (v * (n - 1) + tr(i)) / n;
    out.push({ time: rows[i].time, value: v });
  }
  return out;
}
