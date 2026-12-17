// Adapter data publik multi-exchange (tanpa API key).
// Binance: REST + WebSocket. Exchange lain: REST; live = polling berkala
// (bukan WebSocket) — lihat liveKline/liveTickers.
const EXCHANGES = {
  binance: { label: "Binance Spot" },
  bybit: { label: "Bybit Spot" },
  okx: { label: "OKX Spot" },
  kucoin: { label: "KuCoin" },
  gate: { label: "Gate.io" },
  mexc: { label: "MEXC" },
};
// Boleh di-preset parent sebelum file ini dimuat (globalThis.exchange),
// atau diubah sesudahnya; default Binance.
let exchange = EXCHANGES[globalThis.exchange] ? globalThis.exchange : "binance";

const CANON_FRAMES = [
  "1m", "3m", "5m", "15m", "30m", "1h", "2h",
  "4h", "6h", "12h", "1d", "3d", "1w", "1M",
];
// Peta timeframe kanonik -> nilai interval resmi tiap exchange.
// Yang tidak ada di peta = tidak didukung exchange itu.
const EX_INTERVALS = {
  binance: {
    "1m": "1m", "3m": "3m", "5m": "5m", "15m": "15m", "30m": "30m",
    "1h": "1h", "2h": "2h", "4h": "4h", "6h": "6h", "12h": "12h",
    "1d": "1d", "3d": "3d", "1w": "1w", "1M": "1M",
  },
  bybit: {
    "1m": "1", "3m": "3", "5m": "5", "15m": "15", "30m": "30",
    "1h": "60", "2h": "120", "4h": "240", "6h": "360", "12h": "720",
    "1d": "D", "1w": "W", "1M": "M",
  },
  okx: {
    "1m": "1m", "3m": "3m", "5m": "5m", "15m": "15m", "30m": "30m",
    "1h": "1H", "2h": "2H", "4h": "4H", "6h": "6H", "12h": "12H",
    "1d": "1D", "3d": "3D", "1w": "1W", "1M": "1M",
  },
  kucoin: {
    "1m": "1min", "3m": "3min", "5m": "5min", "15m": "15min", "30m": "30min",
    "1h": "1hour", "2h": "2hour", "4h": "4hour", "6h": "6hour", "12h": "12hour",
    "1d": "1day", "1w": "1week",
  },
  // Gate tidak punya 3m/2h/6h/12h/3d; 7d dipakai untuk 1w, dan 30d
  // TIDAK diklaim sebagai 1M (bukan bulan kalender).
  gate: {
    "1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m",
    "1h": "1h", "4h": "4h", "1d": "1d", "1w": "7d",
  },
  mexc: {
    "1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m",
    "1h": "60m", "4h": "4h", "1d": "1d", "1w": "1W", "1M": "1M",
  },
};
// Detik per timeframe, hanya untuk menghitung jendela paging Gate (from/to).
const FRAME_SECONDS = {
  "1m": 60, "5m": 300, "15m": 900, "30m": 1800,
  "1h": 3600, "4h": 14400, "1d": 86400, "1w": 604800,
};

function framesFor(ex = exchange) {
  if (!EX_INTERVALS[ex]) throw Error("Exchange tidak dikenal: " + ex);
  return CANON_FRAMES.filter((f) => f in EX_INTERVALS[ex]);
}
function intervalFor(ex, interval) {
  if (!EX_INTERVALS[ex]) throw Error("Exchange tidak dikenal: " + ex);
  const mapped = EX_INTERVALS[ex][interval];
  if (!mapped)
    throw Error(`Interval ${interval} tidak didukung ${EXCHANGES[ex].label}`);
  return mapped;
}

async function fetchJson(url, signal) {
  const res = await fetch(url, {
    signal: AbortSignal.any(
      [signal, AbortSignal.timeout(12000)].filter(Boolean),
    ),
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = "";
    try {
      const body = await res.json();
      detail = body?.msg || body?.message || body?.label || "";
    } catch {}
    throw Error(detail ? `${res.status} ${detail}` : String(res.status));
  }
  return res.json();
}
// Kompatibilitas lama: REST Binance.
async function rest(path, signal) {
  return fetchJson("https://data-api.binance.vision/api/v3/" + path, signal);
}

const candle = (time, open, high, low, close, volume) => ({
  time: +time,
  open: +open,
  high: +high,
  low: +low,
  close: +close,
  volume: +volume,
});
// Urut naik, unik per time, buang baris rusak, maks 500 terakhir
// (untuk paging: 500 terdekat ke `end`).
function finishCandles(rows) {
  const byTime = new Map();
  for (const b of rows)
    if (
      b &&
      b.time > 0 &&
      [b.time, b.open, b.high, b.low, b.close, b.volume].every(Number.isFinite)
    )
      byTime.set(b.time, b);
  return [...byTime.values()].sort((a, b) => a.time - b.time).slice(-500);
}

async function historyOn(ex, symbol, interval, signal, end) {
  const base = String(symbol).toUpperCase(),
    iv = intervalFor(ex, interval),
    enc = encodeURIComponent;
  let rows;
  if (ex === "binance") {
    const data = await rest(
      `klines?symbol=${enc(base + "USDT")}&interval=${iv}&limit=500` +
        (end ? "&endTime=" + Math.floor(end) : ""),
      signal,
    );
    rows = data.map(([t, o, h, l, c, v]) =>
      candle(Math.floor(t / 1000), o, h, l, c, v),
    );
  } else if (ex === "bybit") {
    const data = await fetchJson(
      "https://api.bybit.com/v5/market/kline?category=spot" +
        `&symbol=${enc(base + "USDT")}&interval=${iv}&limit=500` +
        (end ? "&end=" + Math.floor(end) : ""),
      signal,
    );
    if (data.retCode) throw Error(data.retMsg || "Bybit " + data.retCode);
    // list urut turun: [startMs, open, high, low, close, volume, turnover]
    rows = (data.result?.list || []).map(([t, o, h, l, c, v]) =>
      candle(Math.floor(t / 1000), o, h, l, c, v),
    );
  } else if (ex === "okx") {
    // Limit resmi OKX 300. Paging lama lewat history-candles + after (ms).
    const data = await fetchJson(
      "https://www.okx.com/api/v5/market/" +
        (end ? "history-candles" : "candles") +
        `?instId=${enc(base + "-USDT")}&bar=${iv}&limit=300` +
        (end ? "&after=" + Math.floor(end) : ""),
      signal,
    );
    if (String(data.code) !== "0")
      throw Error(data.msg || "OKX " + data.code);
    // data urut turun: [tsMs, open, high, low, close, vol, ...]
    rows = (data.data || []).map(([t, o, h, l, c, v]) =>
      candle(Math.floor(t / 1000), o, h, l, c, v),
    );
  } else if (ex === "kucoin") {
    const data = await fetchJson(
      "https://api.kucoin.com/api/v1/market/candles" +
        `?type=${iv}&symbol=${enc(base + "-USDT")}` +
        (end ? "&endAt=" + Math.floor(end / 1000) : ""),
      signal,
    );
    if (String(data.code) !== "200000")
      throw Error(data.msg || "KuCoin " + data.code);
    // data urut turun, format [timeDetik, open, CLOSE, high, low, vol, turnover]
    rows = (data.data || []).map(([t, o, c, h, l, v]) =>
      candle(t, o, h, l, c, v),
    );
  } else if (ex === "gate") {
    let query = `currency_pair=${enc(base + "_USDT")}&interval=${iv}`;
    if (end) {
      // Gate: from/to (detik) tidak digabung limit; hitung jendela ~500 candle.
      const to = Math.floor(end / 1000);
      query += `&from=${to - 500 * FRAME_SECONDS[interval] + 1}&to=${to}`;
    } else query += "&limit=500";
    const data = await fetchJson(
      "https://api.gateio.ws/api/v4/spot/candlesticks?" + query,
      signal,
    );
    if (!Array.isArray(data))
      throw Error(data?.message || data?.label || "Gate.io: respons tidak dikenal");
    // format [timeDetik, quoteVol, close, high, low, open, baseVol, ...]
    rows = data.map(([t, , c, h, l, o, v]) => candle(t, o, h, l, c, v));
  } else {
    // mexc
    const data = await fetchJson(
      "https://api.mexc.com/api/v3/klines" +
        `?symbol=${enc(base + "USDT")}&interval=${iv}&limit=500` +
        (end ? "&endTime=" + Math.floor(end) : ""),
      signal,
    );
    if (!Array.isArray(data))
      throw Error(data?.msg || "MEXC: respons tidak dikenal");
    rows = data.map(([t, o, h, l, c, v]) =>
      candle(Math.floor(t / 1000), o, h, l, c, v),
    );
  }
  return finishCandles(rows);
}
// Riwayat candle exchange aktif; end = endTime ms opsional untuk paging lama.
async function historyFor(symbol, interval, signal, end) {
  return historyOn(exchange, symbol, interval, signal, end);
}

const ticker = (symbol, last, open, high, low, quoteVolume, time) => ({
  symbol,
  last: +last,
  open: +open,
  high: +high,
  low: +low,
  quoteVolume: +quoteVolume,
  time: +time,
});
// Kembalikan sesuai urutan coins yang diminta; simbol yang tidak ada
// di exchange dilewati (tidak dikarang), baris rusak dibuang.
function orderTickers(bases, found) {
  return bases
    .map((b) => found.get(b))
    .filter(
      (t) =>
        t &&
        t.open > 0 &&
        [t.last, t.open, t.high, t.low, t.quoteVolume, t.time].every(
          Number.isFinite,
        ),
    );
}

async function tickersOn(ex, coins, signal) {
  const bases = coins.map((s) => String(s).toUpperCase()),
    want = new Set(bases),
    found = new Map(),
    enc = encodeURIComponent;
  if (ex === "binance") {
    const data = await rest(
      "ticker/24hr?symbols=" +
        enc(JSON.stringify(bases.map((s) => s + "USDT"))) +
        "&type=MINI",
      signal,
    );
    for (const q of data)
      found.set(
        q.symbol.slice(0, -4),
        ticker(q.symbol.slice(0, -4), q.lastPrice, q.openPrice, q.highPrice,
          q.lowPrice, q.quoteVolume, q.closeTime),
      );
  } else if (ex === "bybit") {
    const data = await fetchJson(
      "https://api.bybit.com/v5/market/tickers?category=spot",
      signal,
    );
    if (data.retCode) throw Error(data.retMsg || "Bybit " + data.retCode);
    for (const q of data.result?.list || []) {
      if (!q.symbol.endsWith("USDT")) continue;
      const base = q.symbol.slice(0, -4);
      if (want.has(base))
        found.set(base, ticker(base, q.lastPrice, q.openPrice24h,
          q.highPrice24h, q.lowPrice24h, q.turnover24h, data.result.time));
    }
  } else if (ex === "okx") {
    const data = await fetchJson(
      "https://www.okx.com/api/v5/market/tickers?instType=SPOT",
      signal,
    );
    if (String(data.code) !== "0")
      throw Error(data.msg || "OKX " + data.code);
    for (const q of data.data || []) {
      if (!q.instId.endsWith("-USDT")) continue;
      const base = q.instId.slice(0, -5);
      if (want.has(base))
        found.set(base, ticker(base, q.last, q.open24h, q.high24h,
          q.low24h, q.volCcy24h, q.ts));
    }
  } else if (ex === "kucoin") {
    const data = await fetchJson(
      "https://api.kucoin.com/api/v1/market/allTickers",
      signal,
    );
    if (String(data.code) !== "200000")
      throw Error(data.msg || "KuCoin " + data.code);
    for (const q of data.data?.ticker || []) {
      if (!q.symbol.endsWith("-USDT")) continue;
      const base = q.symbol.slice(0, -5);
      // KuCoin tidak memberi open 24j: open = last - changePrice.
      if (want.has(base))
        found.set(base, ticker(base, q.last, +q.last - +q.changePrice,
          q.high, q.low, q.volValue, data.data.time));
    }
  } else if (ex === "gate") {
    const data = await fetchJson(
      "https://api.gateio.ws/api/v4/spot/tickers",
      signal,
    );
    if (!Array.isArray(data))
      throw Error(data?.message || data?.label || "Gate.io: respons tidak dikenal");
    const now = Date.now();
    for (const q of data) {
      if (!q.currency_pair.endsWith("_USDT")) continue;
      const base = q.currency_pair.slice(0, -5);
      // Gate tidak memberi open/waktu: open diturunkan dari change_percentage
      // (presisi mengikuti persen dari Gate), time = waktu ambil lokal.
      if (want.has(base))
        found.set(base, ticker(base, q.last,
          +q.last / (1 + +q.change_percentage / 100),
          q.high_24h, q.low_24h, q.quote_volume, now));
    }
  } else {
    // mexc: satu request per simbol, paralel. Simbol yang tidak
    // terdaftar dilewati (sama seperti exchange lain); kalau semua
    // gagal, error pertama dilempar apa adanya.
    const all = await Promise.allSettled(
      bases.map((base) =>
        fetchJson(
          "https://api.mexc.com/api/v3/ticker/24hr?symbol=" +
            enc(base + "USDT"),
          signal,
        ),
      ),
    );
    if (all.every((r) => r.status === "rejected")) throw all[0].reason;
    all.forEach((r, i) => {
      if (r.status !== "fulfilled") return;
      const q = Array.isArray(r.value) ? r.value[0] : r.value;
      if (q)
        found.set(bases[i], ticker(bases[i], q.lastPrice, q.openPrice,
          q.highPrice, q.lowPrice, q.quoteVolume, q.closeTime));
    });
  }
  return orderTickers(bases, found);
}
// Ticker 24 jam exchange aktif untuk daftar base coin (mis. ["BTC","ETH"]).
async function tickersFor(coins, signal) {
  return tickersOn(exchange, coins, signal);
}

// Kompatibilitas lama: WebSocket Binance dengan reconnect + watchdog.
function stream(path, signal, onData, onDrop) {
  let ws,
    retry,
    watchdog,
    attempt = 0;
  function connect() {
    if (signal.aborted) return;
    ws = new WebSocket("wss://data-stream.binance.vision/" + path);
    function arm() {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => ws.close(), 35000);
    }
    arm();
    ws.onmessage = (e) => {
      if (signal.aborted) return;
      arm();
      attempt = 0;
      onData(JSON.parse(e.data));
    };
    ws.onclose = () => {
      clearTimeout(watchdog);
      if (signal.aborted) return;
      onDrop?.();
      retry = setTimeout(connect, Math.min(30000, 1000 * 2 ** attempt++));
    };
  }
  signal.addEventListener(
    "abort",
    () => {
      clearTimeout(retry);
      clearTimeout(watchdog);
      ws?.close();
    },
    { once: true },
  );
  connect();
}

// Polling tanpa tumpang tindih: jadwal berikutnya dihitung setelah
// fetch selesai. Gagal (bukan abort) -> onDrop, lalu tetap mencoba lagi.
function pollLoop(signal, ms, task, onDrop) {
  let timer;
  async function tick() {
    if (signal.aborted) return;
    try {
      await task();
    } catch {
      if (!signal.aborted) onDrop?.();
    } finally {
      if (!signal.aborted) timer = setTimeout(tick, ms);
    }
  }
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  tick();
}

// Candle live: Binance via WebSocket kline; exchange lain polling
// historyFor tiap 5 detik dan mengambil candle terakhir (bukan WS).
// Exchange dikunci saat dipanggil; ganti exchange = abort + panggil lagi.
function liveKline(symbol, interval, signal, onBar, onDrop) {
  const ex = exchange,
    base = String(symbol).toUpperCase();
  intervalFor(ex, interval);
  if (ex === "binance") {
    stream(
      `ws/${base.toLowerCase()}usdt@kline_${interval}`,
      signal,
      ({ k }) => {
        if (!k || k.s !== base + "USDT" || k.i !== interval) return;
        onBar(candle(k.t / 1000, k.o, k.h, k.l, k.c, k.v));
      },
      onDrop,
    );
    return;
  }
  pollLoop(
    signal,
    5000,
    async () => {
      const rows = await historyOn(ex, base, interval, signal);
      const last = rows.at(-1);
      if (last && !signal.aborted) onBar(last);
    },
    onDrop,
  );
}

// Ticker live: Binance via WebSocket miniTicker gabungan; exchange lain
// polling tickersFor tiap 10 detik. onTick dipanggil per ticker.
function liveTickers(coins, signal, onTick, onDrop) {
  const ex = exchange,
    bases = coins.map((s) => String(s).toUpperCase());
  if (!EX_INTERVALS[ex]) throw Error("Exchange tidak dikenal: " + ex);
  if (ex === "binance") {
    const want = new Set(bases);
    stream(
      "stream?streams=" +
        bases.map((s) => s.toLowerCase() + "usdt@miniTicker").join("/"),
      signal,
      ({ data: q }) => {
        if (!q?.s?.endsWith("USDT")) return;
        const base = q.s.slice(0, -4);
        if (want.has(base))
          onTick(ticker(base, q.c, q.o, q.h, q.l, q.q, q.E));
      },
      onDrop,
    );
    return;
  }
  pollLoop(
    signal,
    10000,
    async () => {
      for (const t of await tickersOn(ex, bases, signal))
        if (!signal.aborted) onTick(t);
    },
    onDrop,
  );
}
