// ===== Alat gambar analisa manual (canvas overlay di atas Lightweight Charts) =====
// Dimuat setelah ui.js + ind.js. Mengandalkan global: $, chart, plots[0],
// rows, symbol, interval, fmt(). Semua state dibungkus IIFE agar tidak
// bertabrakan dengan nama global lain (mis. fungsi draw() milik ui.js).
// Objek disimpan dalam koordinat DATA {time, price} sehingga tetap nempel
// saat zoom/pan/ganti timeframe/live. API global: window.drawRefresh(),
// window.drawReload(), window.drawSetTool(nama).
(() => {
  const canvas = $("#draw");
  const rail = $("#rail");
  if (!canvas || !rail || typeof chart === "undefined") return;
  const ctx = canvas.getContext("2d");
  const wrap = canvas.parentElement;
  const hintEl = $("#drawhint");

  const COLORS = ["#55e5c2", "#63caff", "#ffb54a", "#fc5d76",
    "#9b90ff", "#ffffff", "#c3e88d", "#f78c6c"];
  const WIDTHS = [1, 2, 3, 4];
  const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
  const FIB_EXT = [0, 0.618, 1, 1.618, 2.618];
  const TYPES = new Set(["trend", "ray", "hline", "vline", "rect", "fib",
    "fibext", "channel", "text", "brush"]);
  const NEED = { trend: 2, ray: 2, rect: 2, fib: 2, fibext: 3, channel: 3 };
  const FONT = "11px Manrope, system-ui, sans-serif";

  const svg = (body) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const TOOLS = [
    ["cursor", "Kursor — geser & zoom grafik",
      svg('<path d="M6 3l13 8-6.5 1.5L9 19z" fill="currentColor" stroke="none"/>'),
      "Kursor: seret untuk geser grafik, roda mouse untuk zoom. Pilih alat gambar di kiri."],
    ["select", "Pilih / geser gambar",
      svg('<path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>'),
      "Pilih: klik gambar untuk memilih, seret untuk memindah, seret titik sudut untuk mengubah. Klik dua kali teks untuk mengedit."],
    ["trend", "Garis tren",
      svg('<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.8" fill="currentColor"/><circle cx="20" cy="5" r="1.8" fill="currentColor"/>'),
      "Garis tren: klik/seret dari titik awal ke titik akhir."],
    ["ray", "Sinar (ray) — memanjang ke kanan",
      svg('<path d="M4 19L19 6"/><path d="M14 5h5v5"/><circle cx="4" cy="19" r="1.8" fill="currentColor"/>'),
      "Sinar: klik/seret dua titik, garis memanjang melewati titik kedua sampai tepi."],
    ["hline", "Garis horizontal",
      svg('<path d="M3 12h18"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>'),
      "Garis horizontal: klik pada level harga yang diinginkan."],
    ["vline", "Garis vertikal",
      svg('<path d="M12 3v18"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>'),
      "Garis vertikal: klik pada waktu yang diinginkan."],
    ["rect", "Kotak / area",
      svg('<rect x="4" y="6" width="16" height="12"/>'),
      "Kotak: klik/seret dari satu sudut ke sudut berlawanan."],
    ["fib", "Fibonacci retracement",
      svg('<path d="M4 5h16M4 9.5h16M4 13h16M4 16.5h16M4 20h16"/><path d="M5 20L19 5" stroke-dasharray="3 3"/>'),
      "Fibonacci retracement: klik/seret dari awal ayunan ke akhir ayunan (level 0 di titik akhir)."],
    ["fibext", "Fibonacci extension (3 titik)",
      svg('<path d="M4 20h13M4 15h16M4 10h16M4 5h16"/><path d="M6 20l6-9 4 4 4-10" stroke-dasharray="3 3"/>'),
      "Fibonacci extension: titik 1–2 impuls, lalu klik titik 3 sebagai jangkar."],
    ["channel", "Kanal paralel (3 titik)",
      svg('<path d="M4 16L16 4M8 20L20 8"/><path d="M6 18L18 6" stroke-dasharray="3 3"/>'),
      "Kanal paralel: titik 1–2 garis utama, lalu klik titik 3 untuk garis sejajar."],
    ["text", "Teks / label",
      svg('<path d="M5 5h14M12 5v14M9 19h6"/>'),
      "Teks: klik posisi label, lalu ketik isinya."],
    ["brush", "Kuas bebas",
      svg('<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="M14.5 6.5l3 3"/>'),
      "Kuas: tahan dan seret untuk menggambar bebas."],
    ["eraser", "Penghapus — klik gambar untuk menghapus",
      svg('<path d="M5 15l8.5-8.5a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L13 19H8z"/><path d="M5 15l4 4M11 21h9"/>'),
      "Penghapus: klik (atau seret melewati) gambar yang mau dihapus."],
  ];
  const HINT = Object.fromEntries(TOOLS.map(([k, , , h]) => [k, h]));

  // ---------- state ----------
  let tool = "cursor";
  let objects = [];
  let selectedId = null;
  let draft = null; // {type, pts:[titik tetap], cur, dragging, brush?}
  let drag = null; // {mode:'move'|'anchor'|'erase', ...}
  let hover = null; // {x, y, data}
  let color = COLORS[0];
  let width = 2;
  let magnet = false;
  let cssW = 0, cssH = 0, dpr = 1;
  let seq = 0;
  let currentKey = null;
  let history = [[]];
  let hIdx = 0;
  let rafPending = false;
  let lastSig = "";

  try {
    const s = JSON.parse(localStorage["lensachart.drawStyle"]);
    if (COLORS.includes(s.color) || /^#[0-9a-f]{6}$/i.test(s.color || ""))
      color = s.color;
    if (WIDTHS.includes(s.width)) width = s.width;
    magnet = !!s.magnet;
  } catch {}
  const saveStyle = () => {
    try {
      localStorage["lensachart.drawStyle"] =
        JSON.stringify({ color, width, magnet });
    } catch {}
  };

  const clone = (v) => JSON.parse(JSON.stringify(v));
  const selected = () => objects.find((o) => o.id === selectedId) || null;
  const keyFor = () => `lensachart.draw.${symbol}.${interval}`;

  // ---------- konversi koordinat ----------
  const ts = () => chart.timeScale();
  function barSec() {
    if (rows.length > 1) {
      const d = rows.at(-1).time - rows.at(-2).time;
      if (d > 0) return d;
    }
    return { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14400,
      "1d": 86400, "1w": 604800 }[interval] || 3600;
  }
  // Indeks logis Lightweight Charts = indeks bar. Interpolasi/ekstrapolasi
  // lewat rows supaya titik di masa depan / di antara candle tetap valid
  // (coordinateToTime mengembalikan null di area masa depan).
  function timeToLogical(t) {
    if (!rows.length || t == null) return null;
    const bar = barSec();
    if (t <= rows[0].time) return (t - rows[0].time) / bar;
    const last = rows.at(-1);
    if (t >= last.time) return rows.length - 1 + (t - last.time) / bar;
    let lo = 0, hi = rows.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (rows[mid].time <= t) lo = mid; else hi = mid;
    }
    const span = rows[hi].time - rows[lo].time;
    return lo + (span > 0 ? (t - rows[lo].time) / span : 0);
  }
  function logicalToTime(l) {
    if (!rows.length || l == null || !Number.isFinite(l)) return null;
    const bar = barSec();
    if (l <= 0) return rows[0].time + l * bar;
    const last = rows.at(-1);
    if (l >= rows.length - 1) return last.time + (l - (rows.length - 1)) * bar;
    const i = Math.floor(l), f = l - i;
    return rows[i].time + f * (rows[i + 1].time - rows[i].time);
  }
  function xOf(t) {
    const l = timeToLogical(t);
    if (l != null) {
      try {
        const x = ts().logicalToCoordinate(l);
        if (x != null && Number.isFinite(x)) return x;
      } catch {}
    }
    try {
      const x = ts().timeToCoordinate(t);
      return x != null && Number.isFinite(x) ? x : null;
    } catch { return null; }
  }
  function timeOf(x) {
    try {
      const t = logicalToTime(ts().coordinateToLogical(x));
      if (t != null) return t;
    } catch {}
    try {
      const t = ts().coordinateToTime(x);
      return typeof t === "number" ? t : null;
    } catch { return null; }
  }
  function yOf(price) {
    if (price == null) return null;
    try {
      const y = plots[0].priceToCoordinate(price);
      return y != null && Number.isFinite(y) ? y : null;
    } catch { return null; }
  }
  function priceOf(y) {
    try {
      const p = plots[0].coordinateToPrice(y);
      if (p != null && Number.isFinite(p)) return p;
    } catch {}
    // Ekstrapolasi linear dari dua harga acuan bila di luar skala.
    const ref = rows.at(-1)?.close;
    if (!ref) return null;
    const y1 = yOf(ref), y2 = yOf(ref * 1.01);
    if (y1 == null || y2 == null || y1 === y2) return null;
    return ref + ((y - y1) * ref * 0.01) / (y2 - y1);
  }
  const paneW = () => {
    try { return ts().width() || cssW; } catch { return cssW; }
  };
  const paneH = () => {
    try { return cssH - (ts().height() || 0); } catch { return cssH; }
  };
  const toPx = (p) => {
    const x = xOf(p.time), y = yOf(p.price);
    return x == null || y == null ? null : { x, y };
  };

  function nearestCandle(t) {
    if (!rows.length || t == null) return null;
    let lo = 0, hi = rows.length - 1;
    if (t <= rows[0].time) return rows[0];
    if (t >= rows[hi].time) return rows[hi];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (rows[mid].time <= t) lo = mid; else hi = mid;
    }
    return t - rows[lo].time <= rows[hi].time - t ? rows[lo] : rows[hi];
  }
  // Magnet: x menempel ke candle terdekat, y ke OHLC terdekat (dalam piksel).
  function snap(pt, y, mode = "both") {
    if (!magnet || !pt || mode === "none") return pt;
    const c = nearestCandle(pt.time);
    if (!c) return pt;
    const out = { ...pt };
    if (mode === "both" || mode === "time") out.time = c.time;
    if (mode === "both" || mode === "price") {
      let best = null, bestD = Infinity;
      for (const v of [c.open, c.high, c.low, c.close]) {
        const cy = yOf(v);
        if (cy == null) continue;
        const d = Math.abs(cy - y);
        if (d < bestD) { bestD = d; best = v; }
      }
      if (best != null) out.price = best;
    }
    return out;
  }

  // ---------- geometri objek (piksel) ----------
  function rayEnd(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, W = paneW(), H = paneH();
    if (Math.abs(dx) < 0.01)
      return { x: a.x, y: dy >= 0 ? H : 0 };
    const edgeX = dx > 0 ? W : 0;
    return { x: edgeX, y: a.y + (dy * (edgeX - a.x)) / dx };
  }
  function channelOffset(o) {
    // Selisih harga garis sejajar terhadap garis utama pada waktu titik 3.
    const [p1, p2, p3] = o.pts;
    if (!p3) return 0;
    if (p2.time === p1.time) return p3.price - p1.price;
    const onLine = p1.price +
      ((p2.price - p1.price) * (p3.time - p1.time)) / (p2.time - p1.time);
    return p3.price - onLine;
  }
  function fibLevels(o) {
    const [p1, p2, p3] = o.pts;
    if (o.type === "fib")
      // Level 0 di titik akhir ayunan, 1 di titik awal (konvensi retracement).
      return FIB.map((lv) => ({ lv, price: p2.price + (p1.price - p2.price) * lv }));
    if (!p3) return [];
    return FIB_EXT.map((lv) => ({ lv, price: p3.price + (p2.price - p1.price) * lv }));
  }
  // Daftar segmen garis objek dalam piksel; dipakai render + hit-test.
  function segments(o) {
    const P = o.pts.map(toPx);
    if (o.type === "hline") {
      const y = yOf(o.pts[0].price);
      return y == null ? [] : [[0, y, paneW(), y]];
    }
    if (o.type === "vline") {
      const x = xOf(o.pts[0].time);
      return x == null ? [] : [[x, 0, x, paneH()]];
    }
    if (P.some((p) => !p)) return [];
    const seg = (a, b) => [a.x, a.y, b.x, b.y];
    switch (o.type) {
      case "trend": return [seg(P[0], P[1])];
      case "ray": return [seg(P[0], rayEnd(P[0], P[1]))];
      case "rect": {
        const [a, b] = P;
        return [[a.x, a.y, b.x, a.y], [b.x, a.y, b.x, b.y],
          [b.x, b.y, a.x, b.y], [a.x, b.y, a.x, a.y]];
      }
      case "brush": {
        const out = [];
        for (let i = 1; i < P.length; i++) out.push(seg(P[i - 1], P[i]));
        if (!out.length && P[0]) out.push([P[0].x, P[0].y, P[0].x, P[0].y]);
        return out;
      }
      case "channel": {
        const out = [seg(P[0], P[1])];
        if (o.pts[2]) {
          const d = channelOffset(o);
          const q = (p, f) => toPx({ time: p.time, price: p.price + d * f });
          const a = q(o.pts[0], 1), b = q(o.pts[1], 1);
          const am = q(o.pts[0], 0.5), bm = q(o.pts[1], 0.5);
          if (a && b) out.push(seg(a, b));
          if (am && bm) out.push(seg(am, bm));
        }
        return out;
      }
      case "fib": {
        const x1 = Math.min(P[0].x, P[1].x), x2 = Math.max(P[0].x, P[1].x);
        const out = fibLevels(o).map(({ price }) => {
          const y = yOf(price);
          return y == null ? null : [x1, y, x2, y];
        }).filter(Boolean);
        out.push(seg(P[0], P[1]));
        return out;
      }
      case "fibext": {
        const out = [seg(P[0], P[1])];
        if (o.pts[2]) {
          out.push(seg(P[1], P[2]));
          for (const { price } of fibLevels(o)) {
            const y = yOf(price);
            if (y != null) out.push([P[2].x, y, paneW(), y]);
          }
        }
        return out;
      }
      default: return [];
    }
  }
  function textBox(o) {
    const p = toPx(o.pts[0]);
    if (!p) return null;
    ctx.font = "600 13px Manrope, system-ui, sans-serif";
    const lines = String(o.text || "").split("\n");
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width), 8);
    return { x: p.x - 4, y: p.y - 15, w: w + 8, h: lines.length * 16 + 6, lines, p };
  }

  // ---------- render ----------
  function label(text, x, y, col, align = "left") {
    ctx.font = FONT;
    const w = ctx.measureText(text).width + 8;
    const bx = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    ctx.fillStyle = "rgba(12,16,22,.88)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, y - 8, w, 16, 4);
    else ctx.rect(bx, y - 8, w, 16);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + 4, y + 0.5);
  }
  const timeLabel = (t) =>
    new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta",
      day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
      hourCycle: "h23" }).format(new Date(t * 1000)).replace(".", ":");

  function drawObj(o, isDraft) {
    const P = o.pts.map(toPx);
    ctx.save();
    ctx.strokeStyle = o.color;
    ctx.fillStyle = o.color;
    ctx.lineWidth = o.width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (isDraft && o.type !== "brush") ctx.setLineDash([6, 4]);

    if (o.type === "rect" && P[0] && P[1]) {
      ctx.globalAlpha = 0.15;
      ctx.fillRect(Math.min(P[0].x, P[1].x), Math.min(P[0].y, P[1].y),
        Math.abs(P[1].x - P[0].x), Math.abs(P[1].y - P[0].y));
      ctx.globalAlpha = 1;
    }
    if (o.type === "channel" && o.pts[2] && P[0] && P[1]) {
      const d = channelOffset(o);
      const a = toPx({ time: o.pts[0].time, price: o.pts[0].price + d });
      const b = toPx({ time: o.pts[1].time, price: o.pts[1].price + d });
      if (a && b) {
        ctx.globalAlpha = 0.08;
        ctx.beginPath();
        ctx.moveTo(P[0].x, P[0].y); ctx.lineTo(P[1].x, P[1].y);
        ctx.lineTo(b.x, b.y); ctx.lineTo(a.x, a.y);
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    const segs = segments(o);
    segs.forEach(([x1, y1, x2, y2], i) => {
      ctx.save();
      // Garis bantu putus-putus: diagonal fib, jangkar extension, tengah kanal.
      if ((o.type === "fib" && i === segs.length - 1) ||
          (o.type === "fibext" && i < 2) ||
          (o.type === "channel" && i === 2))
        ctx.setLineDash([5, 4]);
      if (o.type === "fib" || o.type === "fibext") ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    });

    // Label harga/waktu/level.
    ctx.setLineDash([]);
    if (o.type === "hline") {
      const y = yOf(o.pts[0].price);
      if (y != null) label(fmt(o.pts[0].price), paneW() - 4, y, o.color, "right");
    } else if (o.type === "vline") {
      const x = xOf(o.pts[0].time);
      if (x != null) label(timeLabel(o.pts[0].time), x, paneH() - 12, o.color, "center");
    } else if (o.type === "fib" && P[0] && P[1]) {
      const x2 = Math.max(P[0].x, P[1].x);
      for (const { lv, price } of fibLevels(o)) {
        const y = yOf(price);
        if (y != null) label(`${lv} · ${fmt(price)}`, x2 + 4, y, o.color);
      }
    } else if (o.type === "fibext" && o.pts[2] && P[2]) {
      for (const { lv, price } of fibLevels(o)) {
        const y = yOf(price);
        if (y != null) label(`${lv} · ${fmt(price)}`, P[2].x + 4, y, o.color);
      }
    } else if (o.type === "text") {
      const box = textBox(o);
      if (box) {
        ctx.fillStyle = "rgba(12,16,22,.88)";
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(box.x, box.y, box.w, box.h, 4);
        else ctx.rect(box.x, box.y, box.w, box.h);
        ctx.fill();
        ctx.strokeStyle = o.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = o.color;
        ctx.font = "600 13px Manrope, system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        box.lines.forEach((l, i) =>
          ctx.fillText(l, box.p.x, box.p.y + i * 16));
      }
    }
    // Titik jangkar kecil untuk alat dua/tiga titik.
    if (["trend", "ray", "fib", "fibext", "channel"].includes(o.type)) {
      ctx.fillStyle = o.color;
      for (const p of P) {
        if (!p) continue;
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  function handle(x, y) {
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#0c1016";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  function drawHandles(o) {
    ctx.save();
    if (o.type === "hline") {
      const y = yOf(o.pts[0].price);
      if (y != null) { handle(28, y); handle(paneW() - 28, y); }
    } else if (o.type === "vline") {
      const x = xOf(o.pts[0].time);
      if (x != null) { handle(x, 28); handle(x, paneH() - 28); }
    } else if (o.type === "brush" || o.type === "text") {
      const P = o.pts.map(toPx).filter(Boolean);
      if (P.length) {
        const xs = P.map((p) => p.x), ys = P.map((p) => p.y);
        ctx.strokeStyle = "rgba(255,255,255,.75)";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(Math.min(...xs) - 6, Math.min(...ys) - 18,
          Math.max(...xs) - Math.min(...xs) + 12,
          Math.max(...ys) - Math.min(...ys) + 24);
      }
    } else {
      for (const p of o.pts.map(toPx)) if (p) handle(p.x, p.y);
    }
    ctx.restore();
  }

  function render() {
    if (!cssW || !cssH) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, paneW(), paneH());
    ctx.clip();
    for (const o of objects) drawObj(o, false);
    const sel = selected();
    if (sel) drawHandles(sel);
    if (draft) {
      const preview = draft.type === "brush"
        ? { ...draft }
        : { ...draft, pts: [...draft.pts, draft.cur].filter(Boolean) };
      if (preview.pts.length >= 2) drawObj(preview, true);
    } else if (hover && (tool === "hline" || tool === "vline")) {
      drawObj({ type: tool, pts: [snap(hover.data, hover.y,
        tool === "hline" ? "price" : "time")], color, width }, true);
    }
    ctx.restore();
  }
  function schedule() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => { rafPending = false; render(); });
  }
  function resize() {
    const r = wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    cssW = r.width; cssH = r.height;
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    render();
  }

  // ---------- hit-test ----------
  function segDist(px, py, [x1, y1, x2, y2]) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function hit(o, x, y) {
    const tol = Math.max(6, o.width + 3);
    if (o.type === "text") {
      const b = textBox(o);
      return !!b && x >= b.x - 2 && x <= b.x + b.w + 2 &&
        y >= b.y - 2 && y <= b.y + b.h + 2;
    }
    if (o.type === "rect") {
      const P = o.pts.map(toPx);
      if (!P[0] || !P[1]) return false;
      const inside = x >= Math.min(P[0].x, P[1].x) && x <= Math.max(P[0].x, P[1].x) &&
        y >= Math.min(P[0].y, P[1].y) && y <= Math.max(P[0].y, P[1].y);
      if (inside) return true;
    }
    return segments(o).some((s) => segDist(x, y, s) <= tol);
  }
  const hitTop = (x, y) => {
    for (let i = objects.length - 1; i >= 0; i--)
      if (hit(objects[i], x, y)) return objects[i];
    return null;
  };
  function anchorAt(o, x, y) {
    if (!o || o.type === "brush" || o.type === "text") return -1;
    if (o.type === "hline") {
      const yy = yOf(o.pts[0].price);
      return yy != null && Math.abs(y - yy) <= 8 ? 0 : -1;
    }
    if (o.type === "vline") {
      const xx = xOf(o.pts[0].time);
      return xx != null && Math.abs(x - xx) <= 8 ? 0 : -1;
    }
    const P = o.pts.map(toPx);
    for (let i = 0; i < P.length; i++)
      if (P[i] && Math.hypot(x - P[i].x, y - P[i].y) <= 9) return i;
    return -1;
  }

  // ---------- simpan / muat / riwayat ----------
  function save() {
    if (!currentKey) return;
    try { localStorage[currentKey] = JSON.stringify(objects); } catch {}
  }
  function sanitize(list) {
    if (!Array.isArray(list)) return [];
    return list.filter((o) => o && TYPES.has(o.type) && Array.isArray(o.pts) &&
      o.pts.length && o.pts.every((p) => p && Number.isFinite(p.time) &&
        Number.isFinite(p.price)))
      .map((o) => ({
        id: String(o.id || `d${Date.now()}-${++seq}`),
        type: o.type,
        pts: o.pts.map((p) => ({ time: p.time, price: p.price })),
        color: /^#[0-9a-f]{6}$/i.test(o.color || "") ? o.color : COLORS[0],
        width: WIDTHS.includes(o.width) ? o.width : 2,
        ...(o.type === "text" ? { text: String(o.text || "").slice(0, 200) } : {}),
      }));
  }
  function loadKey(key) {
    currentKey = key;
    let list = [];
    try { list = JSON.parse(localStorage[key] || "[]"); } catch {}
    objects = sanitize(list);
    selectedId = null;
    draft = null;
    drag = null;
    history = [clone(objects)];
    hIdx = 0;
    syncButtons();
    render();
  }
  function commit() {
    history = history.slice(0, hIdx + 1);
    history.push(clone(objects));
    if (history.length > 100) history.shift();
    hIdx = history.length - 1;
    save();
    syncButtons();
    render();
  }
  function applyHistory() {
    objects = clone(history[hIdx]);
    selectedId = null;
    draft = null;
    save();
    syncButtons();
    render();
  }
  const undo = () => { if (hIdx > 0) { hIdx--; applyHistory(); } };
  const redo = () => { if (hIdx < history.length - 1) { hIdx++; applyHistory(); } };

  // ---------- UI: rail, swatches, widths, tombol ----------
  function setHint() {
    if (!hintEl) return;
    if (draft && NEED[draft.type] === 3)
      hintEl.textContent = draft.pts.length < 2
        ? HINT[draft.type]
        : "Klik titik ketiga untuk menyelesaikan. Esc untuk batal.";
    else if (draft)
      hintEl.textContent = "Klik titik akhir untuk menyelesaikan. Esc untuk batal.";
    else hintEl.textContent = HINT[tool] || HINT.cursor;
  }
  function setTool(name) {
    if (!HINT[name]) return;
    tool = name;
    draft = null;
    drag = null;
    // Kursor: canvas tembus, grafik menerima semua event. Alat lain:
    // canvas aktif (termasuk Pilih untuk select/move).
    canvas.style.pointerEvents = name === "cursor" ? "none" : "auto";
    canvas.style.touchAction = name === "cursor" ? "" : "none";
    canvas.style.cursor = name === "select" ? "default"
      : name === "eraser" ? "pointer" : "crosshair";
    rail.querySelectorAll("[data-tool]").forEach((b) =>
      b.classList.toggle("active", b.dataset.tool === name));
    setHint();
    render();
  }
  rail.innerHTML = TOOLS.map(([k, title, icon]) =>
    `<button type="button" data-tool="${k}" title="${title}" aria-label="${title}">${icon}</button>`
  ).join("");
  rail.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tool]");
    if (b) setTool(b.dataset.tool);
  });

  const swatches = $("#swatches");
  if (swatches) {
    swatches.innerHTML = COLORS.map((c) =>
      `<button type="button" class="swatch" data-color="${c}" title="Warna ${c}" aria-label="Warna ${c}" style="background:${c}"></button>`
    ).join("");
    swatches.addEventListener("click", (e) => {
      const b = e.target.closest("[data-color]");
      if (b) applyColor(b.dataset.color, true);
    });
  }
  const widthsEl = $("#widths");
  if (widthsEl) {
    widthsEl.innerHTML = WIDTHS.map((w) =>
      `<button type="button" data-width="${w}" title="Ketebalan ${w}px" aria-label="Ketebalan ${w}px">${w}</button>`
    ).join("");
    widthsEl.addEventListener("click", (e) => {
      const b = e.target.closest("[data-width]");
      if (b) applyWidth(+b.dataset.width);
    });
  }
  const colorInput = $("#drawColor");
  function syncStyleUI() {
    if (swatches) swatches.querySelectorAll("[data-color]").forEach((b) =>
      b.classList.toggle("active", b.dataset.color === color));
    if (widthsEl) widthsEl.querySelectorAll("[data-width]").forEach((b) =>
      b.classList.toggle("active", +b.dataset.width === width));
    if (colorInput && /^#[0-9a-f]{6}$/i.test(color)) colorInput.value = color;
    const m = $("#magnet");
    if (m) {
      m.classList.toggle("active", magnet);
      m.setAttribute("aria-pressed", String(magnet));
    }
  }
  function applyColor(c, commitIt) {
    color = c;
    saveStyle();
    syncStyleUI();
    const sel = selected();
    if (sel && sel.color !== c) {
      sel.color = c;
      if (commitIt) commit(); else render();
    }
  }
  function applyWidth(w) {
    width = w;
    saveStyle();
    syncStyleUI();
    const sel = selected();
    if (sel && sel.width !== w) { sel.width = w; commit(); }
  }
  if (colorInput) {
    // 'input' = pratinjau langsung, 'change' = satu entri riwayat.
    colorInput.addEventListener("input", () => applyColor(colorInput.value, false));
    colorInput.addEventListener("change", () => {
      const sel = selected();
      if (sel && history[hIdx].find((o) => o.id === sel.id)?.color !== sel.color)
        commit();
    });
  }
  const magnetBtn = $("#magnet");
  if (magnetBtn) magnetBtn.addEventListener("click", () => {
    magnet = !magnet;
    saveStyle();
    syncStyleUI();
  });

  function syncButtons() {
    const set = (id, dis) => { const el = $(id); if (el) el.disabled = dis; };
    set("#undo", hIdx <= 0);
    set("#redo", hIdx >= history.length - 1);
    set("#delDraw", !selected());
    set("#clearDraw", !objects.length);
  }
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener("click", fn); };
  on("#undo", undo);
  on("#redo", redo);
  on("#delDraw", () => {
    if (!selected()) return;
    objects = objects.filter((o) => o.id !== selectedId);
    selectedId = null;
    commit();
  });
  on("#clearDraw", () => {
    if (!objects.length) return;
    if (!confirm(`Hapus semua ${objects.length} gambar di ${symbol} ${interval}?`))
      return;
    objects = [];
    selectedId = null;
    commit();
  });

  function selectObject(o) {
    selectedId = o ? o.id : null;
    if (o) { // gaya UI mengikuti objek terpilih
      color = o.color;
      width = o.width;
      syncStyleUI();
    }
    syncButtons();
    render();
  }
  function addObject(type, pts, extra = {}) {
    objects.push({ id: `d${Date.now()}-${++seq}`, type, pts, color, width, ...extra });
    commit();
  }

  // ---------- interaksi pointer ----------
  canvas.style.position = "absolute";
  canvas.style.inset = "0";
  canvas.style.zIndex = "3";

  function eventPoint(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const time = timeOf(x), price = priceOf(y);
    if (time == null || price == null) return null;
    return { x, y, data: { time, price } };
  }
  const snapMode = (type) =>
    type === "brush" ? "none" : type === "hline" ? "price"
      : type === "vline" ? "time" : "both";

  canvas.addEventListener("contextmenu", (e) => {
    if (tool !== "cursor") e.preventDefault();
  });
  // Canvas menutupi grafik saat alat aktif; zoom roda mouse diteruskan
  // manual ke skala waktu agar tetap bisa zoom sambil menggambar.
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const range = ts().getVisibleLogicalRange();
    const pt = eventPoint(e);
    if (!range || !pt) return;
    const anchor = ts().coordinateToLogical(pt.x);
    if (anchor == null) return;
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    const f = Math.exp(Math.max(-0.5, Math.min(0.5, delta * 0.0012)));
    let from = anchor - (anchor - range.from) * f;
    let to = anchor + (range.to - anchor) * f;
    if (to - from < 5) { const c = (from + to) / 2; from = c - 2.5; to = c + 2.5; }
    ts().setVisibleLogicalRange({ from, to });
    schedule();
  }, { passive: false });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button === 2) { draft = null; setHint(); render(); return; }
    if (e.button !== 0 || tool === "cursor") return;
    const pt = eventPoint(e);
    if (!pt) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);

    if (tool === "select") {
      const sel = selected();
      const ai = anchorAt(sel, pt.x, pt.y);
      if (sel && ai >= 0) {
        drag = { mode: "anchor", id: sel.id, idx: ai, moved: false };
        return;
      }
      const o = hitTop(pt.x, pt.y);
      selectObject(o);
      if (o) drag = { mode: "move", id: o.id, start: pt.data,
        orig: clone(o.pts), moved: false, sx: pt.x, sy: pt.y };
      return;
    }
    if (tool === "eraser") {
      drag = { mode: "erase", erased: false };
      eraseAt(pt);
      return;
    }
    if (tool === "brush") {
      draft = { type: "brush", pts: [pt.data], cur: pt.data, dragging: true };
      return;
    }
    if (tool === "hline" || tool === "vline") {
      addObject(tool, [snap(pt.data, pt.y, snapMode(tool))]);
      return;
    }
    if (tool === "text") {
      const text = prompt("Teks label:", "");
      if (text && text.trim())
        addObject("text", [snap(pt.data, pt.y)], { text: text.trim().slice(0, 200) });
      return;
    }
    // Alat 2/3 titik: dukung seret maupun klik-klik(-klik).
    const p = snap(pt.data, pt.y);
    if (draft && draft.type === tool && !draft.dragging) {
      draft.pts.push(p);
      draft.cur = p;
      if (draft.pts.length >= NEED[tool]) finishDraft();
      else { setHint(); render(); }
    } else {
      draft = { type: tool, pts: [p], cur: p, dragging: true,
        sx: pt.x, sy: pt.y };
      setHint();
      render();
    }
  });

  function eraseAt(pt) {
    const o = hitTop(pt.x, pt.y);
    if (!o) return;
    objects = objects.filter((x) => x.id !== o.id);
    if (selectedId === o.id) selectedId = null;
    if (drag) drag.erased = true;
    syncButtons();
    render();
  }
  function finishDraft() {
    const d = draft;
    draft = null;
    setHint();
    if (!d) return;
    if (d.type === "brush") {
      if (d.pts.length >= 2) addObject("brush", d.pts);
      else render();
      return;
    }
    const P = d.pts.map(toPx);
    const tiny = P[0] && P[1] &&
      Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y) < 3;
    if (tiny) { render(); return; }
    addObject(d.type, d.pts);
  }

  canvas.addEventListener("pointermove", (e) => {
    const pt = eventPoint(e);
    if (!pt) return;
    hover = pt;
    if (drag?.mode === "move") {
      const o = objects.find((x) => x.id === drag.id);
      if (o) {
        const dt = pt.data.time - drag.start.time;
        const dp = pt.data.price - drag.start.price;
        o.pts = drag.orig.map((p) => ({
          time: o.type === "hline" ? p.time : p.time + dt,
          price: o.type === "vline" ? p.price : p.price + dp,
        }));
        if (Math.hypot(pt.x - drag.sx, pt.y - drag.sy) > 2) drag.moved = true;
        render();
      }
      return;
    }
    if (drag?.mode === "anchor") {
      const o = objects.find((x) => x.id === drag.id);
      if (o) {
        o.pts[drag.idx] = snap(pt.data, pt.y, snapMode(o.type));
        drag.moved = true;
        render();
      }
      return;
    }
    if (drag?.mode === "erase") { eraseAt(pt); return; }
    if (draft) {
      if (draft.type === "brush") {
        const last = toPx(draft.pts.at(-1));
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2.5) {
          if (draft.pts.length < 2000) draft.pts.push(pt.data);
        }
        draft.cur = pt.data;
      } else {
        draft.cur = snap(pt.data, pt.y);
      }
      render();
      return;
    }
    if (tool === "select")
      canvas.style.cursor = hitTop(pt.x, pt.y) ? "move" : "default";
    else if (tool === "hline" || tool === "vline") render();
  });

  function pointerEnd(e) {
    if (drag) {
      const d = drag;
      drag = null;
      if ((d.mode === "move" || d.mode === "anchor") && d.moved) commit();
      else if (d.mode === "erase" && d.erased) commit();
      else render();
      return;
    }
    if (!draft || !draft.dragging) return;
    const pt = eventPoint(e);
    if (draft.type === "brush") { finishDraft(); return; }
    const moved = pt && Math.hypot(pt.x - draft.sx, pt.y - draft.sy) >= 4;
    draft.dragging = false;
    if (!moved) { setHint(); render(); return; } // klik: tunggu klik berikutnya
    draft.pts.push(snap(pt.data, pt.y));
    draft.cur = draft.pts.at(-1);
    if (draft.pts.length >= NEED[draft.type]) finishDraft();
    else { setHint(); render(); }
  }
  canvas.addEventListener("pointerup", pointerEnd);
  canvas.addEventListener("pointercancel", () => {
    if (draft?.type === "brush") draft = null;
    pointerEnd({ clientX: -1e9, clientY: -1e9 });
    if (draft) { draft.dragging = false; }
    render();
  });
  canvas.addEventListener("pointerleave", () => {
    hover = null;
    if (!draft && !drag) render();
  });
  canvas.addEventListener("dblclick", (e) => {
    if (tool !== "select") return;
    const pt = eventPoint(e);
    const o = pt && hitTop(pt.x, pt.y);
    if (o?.type === "text") {
      const text = prompt("Ubah teks label:", o.text || "");
      if (text != null && text.trim() && text.trim() !== o.text) {
        o.text = text.trim().slice(0, 200);
        commit();
      }
    }
  });

  document.addEventListener("keydown", (e) => {
    const t = e.target;
    if (t && (t.isContentEditable ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ""))) return;
    if (document.querySelector("dialog[open]")) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    } else if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redo();
    } else if (e.key === "Delete" && selected()) {
      objects = objects.filter((o) => o.id !== selectedId);
      selectedId = null;
      commit();
    } else if (e.key === "Escape") {
      if (draft) { draft = null; setHint(); render(); }
      else if (tool !== "cursor") { selectObject(null); setTool("cursor"); }
      else if (selected()) selectObject(null);
    }
  });

  // ---------- pemicu render ulang ----------
  try { ts().subscribeVisibleLogicalRangeChange(schedule); } catch {}
  try { chart.subscribeCrosshairMove(schedule); } catch {}
  if (typeof ResizeObserver !== "undefined")
    new ResizeObserver(resize).observe(wrap);
  addEventListener("resize", resize);

  // Cadangan: cek ganti symbol/interval + perubahan rows (live) tiap 500ms.
  setInterval(() => {
    const key = keyFor();
    if (key !== currentKey) { loadKey(key); return; }
    const sig = `${rows.length}|${rows.at(-1)?.time}|${rows.at(-1)?.close}`;
    const r = wrap.getBoundingClientRect();
    if (Math.abs(r.width - cssW) > 0.5 || Math.abs(r.height - cssH) > 0.5) {
      resize();
      lastSig = sig;
    } else if (sig !== lastSig) {
      lastSig = sig;
      schedule();
    }
  }, 500);

  // ---------- API global + init ----------
  window.drawRefresh = schedule;
  window.drawReload = () => {
    const key = keyFor();
    if (key === currentKey) { schedule(); return; }
    loadKey(key);
  };
  window.drawSetTool = setTool;

  syncStyleUI();
  loadKey(keyFor());
  setTool("cursor");
  resize();
})();
