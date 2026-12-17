async function rest(path, signal) {
  const res = await fetch("https://data-api.binance.vision/api/v3/" + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    cache: "no-store",
  });
  if (!res.ok) throw Error(res.status);
  return res.json();
}
async function historyFor(symbol, interval, signal, end) {
  const data = await rest(
    `klines?symbol=${symbol}USDT&interval=${interval}&limit=500` +
      (end ? "&endTime=" + end : ""),
    signal,
  );
  return data.map(([t, o, h, l, c, v]) => ({
    time: t / 1000,
    open: +o,
    high: +h,
    low: +l,
    close: +c,
    volume: +v,
  }));
}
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
      onDrop();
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
