const $ = (s) => document.querySelector(s),
  L = LightweightCharts,
  coins = Object.keys(icons),
  names = [
    "Bitcoin",
    "Ethereum",
    "Solana",
    "BNB",
    "XRP",
    "Cardano",
    "Dogecoin",
    "Avalanche",
    "Chainlink",
    "Polkadot",
  ],
  frames = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"];
let symbol = "BTC",
  interval = "1h",
  rows = [],
  session,
  watchSession,
  mode = 0,
  hover,
  quotes = {},
  loadingOlder = false,
  hasOlder = true;
try {
  const s = JSON.parse(localStorage.scope);
  if (coins.includes(s.symbol)) symbol = s.symbol;
  if (frames.includes(s.interval)) interval = s.interval;
} catch {}
const digits = (s) =>
    ({ XRP: 4, DOGE: 5, ADA: 4, DOT: 3, LINK: 3, AVAX: 3 })[s] || 2,
  fmt = (v, s = symbol) =>
    v == null
      ? "—"
      : v.toLocaleString("en-US", {
          minimumFractionDigits: digits(s),
          maximumFractionDigits: digits(s),
        }),
  compact = (n) =>
    n.toLocaleString("en-US", {
      notation: "compact",
      maximumFractionDigits: 2,
    }),
  sign = (v) => (v >= 0 ? "up" : "down"),
  pct = (v) => (v > 0 ? "+" : "") + v.toFixed(2) + "%",
  image = (s) => `<img src="${icons[s]}" alt="">`,
  wib = (t) =>
    new Date(t * 1000)
      .toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
      .replace(".", ":");
const clock = () => {
  $("time").textContent =
    new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta" }) +
    " WIB";
};
clock();
setInterval(clock, 1000);
const up = "#21cca2",
  down = "#fc5d76",
  grid = { color: "#1a222d" },
  chart = L.createChart($("#plot"), {
    autoSize: true,
    layout: {
      attributionLogo: false,
      background: { color: "#0c1016" },
      textColor: "#96a5b9",
      fontSize: 11,
    },
    grid: { vertLines: grid, horzLines: grid },
    rightPriceScale: {
      borderColor: "#242d39",
      scaleMargins: { top: 0.08, bottom: 0.25 },
    },
    timeScale: {
      borderColor: "#242d39",
      rightOffset: 6,
      barSpacing: 9,
      timeVisible: true,
      secondsVisible: false,
      tickMarkFormatter: (t, k) => {
        const d = new Date((t + 25200) * 1000);
        return k >= 3
          ? d.toISOString().slice(11, 16)
          : d.toLocaleDateString("id-ID", {
              timeZone: "UTC",
              month: "short",
              ...(k === 0 ? { year: "numeric" } : { day: "numeric" }),
            });
      },
    },
    localization: { locale: "en-US", timeFormatter: wib },
    crosshair: { mode: L.CrosshairMode.Normal },
  });
const plots = [
  chart.addSeries(L.CandlestickSeries, {
    upColor: up,
    downColor: down,
    wickUpColor: up,
    wickDownColor: down,
    borderVisible: false,
  }),
  chart.addSeries(L.LineSeries, { color: up, lineWidth: 2, visible: false }),
  chart.addSeries(L.AreaSeries, {
    lineColor: up,
    lineWidth: 2,
    topColor: "#21cca244",
    bottomColor: "#21cca200",
    visible: false,
  }),
];
const quiet = { lastValueVisible: false, priceLineVisible: false },
  volume = chart.addSeries(L.HistogramSeries, {
    ...quiet,
    priceFormat: { type: "volume" },
    priceScaleId: "vol",
  });
volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
const lines = ["#ffb54a", "#9b90ff", "#63caff"].map((color, i) => ({
  color,
  name: ["MA 20", "MA 50", "EMA 20"][i],
  series: chart.addSeries(L.LineSeries, {
    ...quiet,
    color,
    lineWidth: 2,
    visible: i !== 2,
    crosshairMarkerVisible: false,
  }),
  values: [],
}));
function legend() {
  const b = hover || rows.at(-1);
  if (!b) return;
  $("#stamp").textContent = wib(b.time);
  $("#ohlc").innerHTML = ["open", "high", "low", "close"]
    .map(
      (x) =>
        `<span>${x[0].toUpperCase()} <b class="${sign(b.close - b.open)}">${fmt(b[x])}</b></span>`,
    )
    .join("");
  $("#ma").innerHTML =
    lines
      .filter((l) => l.series.options().visible)
      .map(
        (l) =>
          `<span style="color:${l.color}">${l.name} &nbsp;${fmt(l.values.get(b.time))}</span>`,
      )
      .join("") +
    (volume.options().visible ? `<b>Vol ${compact(b.volume)}</b>` : "");
}
chart.subscribeCrosshairMove((e) => {
  hover = e.time && rows.find((b) => b.time === e.time);
  legend();
});
function draw(update = false) {
  const part = update ? rows.slice(-1) : rows;
  function paint(s, items) {
    if (update) {
      if (items.length) s.update(items.at(-1));
    } else s.setData(items);
  }
  paint(plots[0], part);
  for (const p of plots.slice(1))
    paint(
      p,
      part.map((b) => ({ time: b.time, value: b.close })),
    );
  paint(
    volume,
    part.map((b) => ({
      time: b.time,
      value: b.volume,
      color: (b.close >= b.open ? up : down) + "77",
    })),
  );
  lines.forEach((l, i) => {
    const a = calc(rows, i === 1 ? 50 : 20, i === 2);
    paint(l.series, a);
    if (!update) l.values = new Map(a.map((p) => [p.time, p.value]));
    else if (a.length) l.values.set(a.at(-1).time, a.at(-1).value);
  });
  $("#price").textContent = fmt(rows.at(-1)?.close);
  legend();
}
function status(text) {
  $("#status").textContent = text;
  $("#status").classList.toggle("live", text === "Live");
}
function reset() {
  chart.priceScale("right").applyOptions({ autoScale: true });
  chart.timeScale().applyOptions({ barSpacing: innerWidth < 600 ? 7 : 9 });
  chart.timeScale().scrollToPosition(6, false);
}
$("#reset").onclick = reset;
async function load() {
  session?.abort();
  session = new AbortController();
  const { signal } = session;
  try {
    localStorage.scope = JSON.stringify({ symbol, interval });
  } catch {}
  rows = [];
  hover = null;
  loadingOlder = false;
  hasOlder = true;
  draw();
  status("Memuat");
  $("#message").textContent = `Memuat ${symbol}/USDT…`;
  $("#pair").innerHTML =
    image(symbol) +
    `<span>${symbol}/USDT<small>${names[coins.indexOf(symbol)]} · Binance Spot</small></span>`;
  document
    .querySelectorAll("[data-t]")
    .forEach((b) => b.classList.toggle("active", b.dataset.t === interval));
  document
    .querySelectorAll("[data-coin]")
    .forEach((b) => b.classList.toggle("active", b.dataset.coin === symbol));
  stats();
  const precision = digits(symbol);
  for (const p of [...plots, ...lines.map((l) => l.series)])
    p.applyOptions({
      priceFormat: { type: "price", precision, minMove: 10 ** -precision },
    });
  try {
    const data = await historyFor(symbol, interval, signal);
    if (signal.aborted) return;
    if (!data.length) throw Error("empty");
    rows = data;
  } catch {
    if (signal.aborted) return;
    status("Terputus");
    $("#message").innerHTML =
      "Riwayat Binance tidak tersedia.<button>Coba lagi</button>";
    $("#message button").onclick = load;
    return;
  }
  draw();
  reset();
  $("#message").textContent = "";
  status("Menghubungkan");
  let lost = false;
  stream(
    `ws/${symbol.toLowerCase()}usdt@kline_${interval}`,
    signal,
    ({ k }) => {
      if (!k || k.s !== symbol + "USDT" || k.i !== interval) return;
      if (lost && k.t / 1000 > rows.at(-1).time) {
        load();
        return;
      }
      lost = false;
      const b = {
        time: k.t / 1000,
        open: +k.o,
        high: +k.h,
        low: +k.l,
        close: +k.c,
        volume: +k.v,
      };
      if (merge(rows, b)) {
        if (hover?.time === b.time) hover = b;
        draw(true);
        status("Live");
      }
    },
    () => {
      lost = true;
      status("Menyambung ulang");
    },
  );
}
chart.timeScale().subscribeVisibleLogicalRangeChange(async (range) => {
  if (!range || range.from > 15 || !rows.length || loadingOlder || !hasOlder)
    return;
  const { signal } = session;
  loadingOlder = true;
  const end = rows[0].time * 1000 - 1;
  try {
    const earlier = await historyFor(symbol, interval, signal, end);
    if (signal.aborted) return;
    hasOlder = earlier.length === 500;
    if (earlier.length) {
      const r = chart.timeScale().getVisibleLogicalRange();
      rows = earlier.concat(rows);
      draw();
      if (r)
        chart
          .timeScale()
          .setVisibleLogicalRange({
            from: r.from + earlier.length,
            to: r.to + earlier.length,
          });
    }
  } catch {
    if (!signal.aborted) $("#stamp").textContent = "Riwayat gagal dimuat";
  } finally {
    if (!signal.aborted) loadingOlder = false;
  }
});
function stats() {
  const q = quotes[symbol];
  $("#delta").textContent = q ? pct(q.p) + " · 24j" : "—";
  $("#delta").className = q ? sign(q.p) : "";
  $("#hi").textContent = fmt(q?.high);
  $("#lo").textContent = fmt(q?.low);
  $("#vol").textContent = q ? compact(q.volume) : "—";
}
function quote(s, c, o, h, l, v, t) {
  if (!coins.includes(s) || quotes[s]?.time > t) return;
  const p = (c / o - 1) * 100;
  quotes[s] = { p, high: +h, low: +l, volume: +v, time: t };
  const el = $(`[data-coin="${s}"]`);
  el.querySelector("b").textContent = fmt(+c, s);
  const e = el.querySelector("em");
  e.className = sign(p);
  e.textContent = pct(p);
  if (s === symbol) stats();
  const all = Object.values(quotes),
    n = all.filter((x) => x.p >= 0).length;
  $(".track div").style.width = (100 * n) / all.length + "%";
  $("#breadth").innerHTML =
    `<span class="up">${n} naik / tetap</span><span class="down">${all.length - n} turun</span>`;
}
function startWatch() {
  watchSession?.abort();
  watchSession = new AbortController();
  const { signal } = watchSession;
  $("#ticker").textContent = "Memuat";
  rest(
    "ticker/24hr?symbols=" +
      encodeURIComponent(JSON.stringify(coins.map((s) => s + "USDT"))) +
      "&type=MINI",
    signal,
  )
    .then((a) => {
      if (!signal.aborted)
        for (const q of a)
          quote(
            q.symbol.slice(0, -4),
            q.lastPrice,
            q.openPrice,
            q.highPrice,
            q.lowPrice,
            q.quoteVolume,
            q.closeTime,
          );
    })
    .catch(() => {
      if (!signal.aborted) $("#ticker").textContent = "Menunggu stream";
    });
  stream(
    "stream?streams=" +
      coins.map((s) => s.toLowerCase() + "usdt@miniTicker").join("/"),
    signal,
    ({ data: q }) => {
      quote(q.s.slice(0, -4), q.c, q.o, q.h, q.l, q.q, q.E);
      $("#ticker").textContent = "Binance Spot";
    },
    () => ($("#ticker").textContent = "Data tertunda"),
  );
}
const dialog = $("dialog");
function modal(title, html) {
  $("dialog h2").textContent = title;
  $("#body").innerHTML = html;
  dialog.showModal();
}
function choose(s) {
  dialog.close();
  document.body.classList.remove("drawer");
  if (symbol !== s) {
    symbol = s;
    load();
  }
}
$("#times").innerHTML = frames
  .map(
    (t) =>
      `<button data-t="${t}">${t.replace("d", "D").replace("w", "W")}</button>`,
  )
  .join("");
$("#times").onclick = (e) => {
  const t = e.target.dataset.t;
  if (t && interval !== t) {
    interval = t;
    load();
  }
};
$("#list").innerHTML = coins
  .map(
    (s) =>
      `<button class="row" data-coin="${s}"><span>${image(s)}${s}</span><b>—</b><em>—</em></button>`,
  )
  .join("");
$("#list").onclick = (e) => choose(e.target.closest("button").dataset.coin);
$("#watch").onclick = () =>
  document.body.classList.toggle(innerWidth <= 980 ? "drawer" : "hide");
$("#close").onclick = () => document.body.classList.remove("drawer");
document.addEventListener("click", (e) => {
  if (!e.target.closest("aside,#watch,dialog"))
    document.body.classList.remove("drawer");
  if (e.target === dialog) dialog.close();
});
$("#pair").onclick = $("#find").onclick = () => {
  modal(
    "Cari simbol",
    '<input type="search" aria-label="Cari simbol atau nama" placeholder="Cari simbol atau nama aset" autofocus><div id="matches"></div>',
  );
  const input = $("input");
  input.oninput = () => {
    $("#matches").innerHTML =
      coins
        .map((s, i) =>
          (s + "USDT " + names[i])
            .toLowerCase()
            .includes(input.value.toLowerCase().replace("/", "").trim())
            ? `<button data-s="${s}">${image(s)}${s}/USDT · ${names[i]}</button>`
            : "",
        )
        .join("") || "<p>Aset tidak ditemukan.</p>";
  };
  input.oninput();
  $("#matches").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) choose(b.dataset.s);
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      $("#matches button")?.click();
    }
  };
};
$("#ind").onclick = () => {
  const items = [...lines, { name: "Volume", series: volume }];
  modal(
    "Indikator",
    items
      .map(
        ({ name, series }, i) =>
          `<label><input id="i${i}" type="checkbox" ${series.options().visible ? "checked" : ""}>${name}</label>`,
      )
      .join(""),
  );
  items.forEach(
    ({ series }, i) =>
      ($("#i" + i).onchange = (e) => {
        series.applyOptions({ visible: e.target.checked });
        legend();
      }),
  );
};
$("#kind").onclick = () => {
  modal(
    "Jenis grafik",
    ["Candlestick", "Garis", "Area"]
      .map(
        (n, i) =>
          `<button class="${mode === i ? "selected" : ""}">${n}</button>`,
      )
      .join(""),
  );
  document.querySelectorAll("#body button").forEach(
    (b, i) =>
      (b.onclick = () => {
        mode = i;
        plots.forEach((p, j) => p.applyOptions({ visible: i === j }));
        dialog.close();
      }),
  );
};
$("#legal").onclick = () =>
  modal("Lisensi perangkat lunak", $("#license").innerHTML);
$("#full").onclick = () => document.body.classList.toggle("focus");
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !dialog.open)
    document.body.classList.remove("focus", "drawer");
});
addEventListener("pagehide", () => {
  session.abort();
  watchSession.abort();
});
addEventListener("pageshow", (e) => {
  if (e.persisted) {
    load();
    startWatch();
  }
});
load();
startWatch();
