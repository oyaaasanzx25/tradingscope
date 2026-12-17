// ===== Indikator: tambah / hapus / atur periode =====
const IND_DEFS = {
  ma: { label: "MA", params: [["Periode", 20]], overlay: true },
  ema: { label: "EMA", params: [["Periode", 20]], overlay: true },
  bb: { label: "Bollinger Bands", params: [["Periode", 20], ["StdDev", 2]], overlay: true },
  vwap: { label: "VWAP (sesi UTC)", params: [], overlay: true },
  rsi: { label: "RSI", params: [["Periode", 14]] },
  macd: { label: "MACD", params: [["Cepat", 12], ["Lambat", 26], ["Sinyal", 9]] },
  stoch: { label: "Stochastic", params: [["%K", 14], ["Smooth K", 3], ["%D", 3]] },
  atr: { label: "ATR", params: [["Periode", 14]] },
};
const IND_COLORS = ["#ffb54a", "#9b90ff", "#63caff", "#55e5c2", "#ff8fb3", "#c3e88d", "#f78c6c", "#82aaff"];
let indSeq = 0;
let indicators = [
  { id: ++indSeq, type: "ma", params: [20], visible: true, color: IND_COLORS[0] },
  { id: ++indSeq, type: "ma", params: [50], visible: true, color: IND_COLORS[1] },
  { id: ++indSeq, type: "ema", params: [20], visible: false, color: IND_COLORS[2] },
];
try {
  const saved = JSON.parse(localStorage["lensachart.ind"]);
  if (Array.isArray(saved) && saved.length)
    indicators = saved.filter((x) => IND_DEFS[x.type]).map((x) => ({
      id: ++indSeq, type: x.type,
      params: IND_DEFS[x.type].params.map((p, i) => +x.params?.[i] || p[1]),
      visible: x.visible !== false, color: x.color || IND_COLORS[0],
    }));
} catch {}
function indSave() {
  try {
    localStorage["lensachart.ind"] = JSON.stringify(
      indicators.map(({ type, params, visible, color }) => ({ type, params, visible, color })));
  } catch {}
}
function indName(x) {
  const d = IND_DEFS[x.type];
  return x.params.length ? `${d.label} ${x.params.join(",")}` : d.label;
}
function indData(x) {
  const p = x.params;
  switch (x.type) {
    case "ma": return [{ data: calc(rows, p[0], false) }];
    case "ema": return [{ data: calc(rows, p[0], true) }];
    case "vwap": return [{ data: vwap(rows) }];
    case "bb": {
      const b = bollinger(rows, p[0], p[1]);
      return [
        { data: b.upper, width: 1, style: 2 },
        { data: b.middle, width: 1 },
        { data: b.lower, width: 1, style: 2 },
      ];
    }
    case "rsi": return [{ data: rsi(rows, p[0]), guides: [30, 70] }];
    case "atr": return [{ data: atr(rows, p[0]) }];
    case "stoch": {
      const s = stochastic(rows, p[0], p[1], p[2]);
      return [{ data: s.k, guides: [20, 80] }, { data: s.d, color: "#fc5d76" }];
    }
    case "macd": {
      const m = macd(rows, p[0], p[1], p[2]);
      return [
        { data: m.hist, hist: true },
        { data: m.line },
        { data: m.signal, color: "#fc5d76" },
      ];
    }
  }
  return [];
}
function indRebuild() {
  for (const x of indicators) {
    for (const s of x.series || []) try { chart.removeSeries(s); } catch {}
    x.series = [];
    x.values = new Map();
  }
  let pane = 0;
  for (const x of indicators) {
    if (!x.visible) continue;
    const idx = IND_DEFS[x.type].overlay ? 0 : ++pane;
    x.parts = indData(x);
    x.series = x.parts.map((part) => {
      const s = part.hist
        ? chart.addSeries(L.HistogramSeries, { ...quiet }, idx)
        : chart.addSeries(L.LineSeries, {
            ...quiet,
            color: part.color || x.color,
            lineWidth: part.width || 2,
            lineStyle: part.style || 0,
            crosshairMarkerVisible: false,
            priceFormat: IND_DEFS[x.type].overlay
              ? { type: "price", precision: digits(symbol), minMove: 10 ** -digits(symbol) }
              : { type: "price", precision: 2, minMove: 0.01 },
          }, idx);
      for (const g of part.guides || [])
        s.createPriceLine({ price: g, color: "#46536a", lineWidth: 1,
          lineStyle: 2, axisLabelVisible: false, title: String(g) });
      return s;
    });
    if (idx > 0) chart.panes()[idx]?.setHeight(96);
  }
  indDraw(false);
}
function indDraw(update) {
  for (const x of indicators) {
    if (!x.visible || !x.series?.length) continue;
    const parts = indData(x);
    parts.forEach((part, i) => {
      const s = x.series[i];
      if (!s) return;
      if (update && part.data.length) s.update(part.data.at(-1));
      else s.setData(part.data);
      if (i === 0 || x.type === "bb") {
        const src = x.type === "bb" ? parts[1].data : part.data;
        if (update && src.length) x.values.set(src.at(-1).time, src.at(-1).value);
        else x.values = new Map(src.map((d) => [d.time, d.value]));
      }
    });
  }
}
function indLegend(b) {
  return indicators
    .filter((x) => x.visible)
    .map((x) => {
      const v = x.values?.get(b.time);
      const text = v == null ? "—"
        : IND_DEFS[x.type].overlay ? fmt(v) : v.toFixed(2);
      return `<span style="color:${x.color}">${indName(x)} &nbsp;${text}</span>`;
    })
    .join("") +
    (volume.options().visible ? `<b>Vol ${compact(b.volume)}</b>` : "");
}
function indPanel() {
  const rowsHtml = indicators.map((x) => `
    <div class="indrow" data-id="${x.id}">
      <label class="indname"><input type="checkbox" data-act="vis" ${x.visible ? "checked" : ""}>${indName(x)}</label>
      ${IND_DEFS[x.type].params.map(([label], i) =>
        `<label class="indparam">${label}<input type="number" min="1" max="500" step="${x.type === "bb" && i === 1 ? "0.5" : "1"}" value="${x.params[i]}" data-param="${i}"></label>`).join("")}
      <input type="color" value="${x.color}" data-act="color" title="Warna">
      <button data-act="del" title="Hapus indikator" aria-label="Hapus ${indName(x)}">×</button>
    </div>`).join("");
  modal("Indikator", `
    <div class="indrow">
      <label class="indname"><input type="checkbox" id="volVis" ${volume.options().visible ? "checked" : ""}>Volume</label>
    </div>
    ${rowsHtml || "<p>Belum ada indikator.</p>"}
    <h3>Tambah indikator</h3>
    <div class="indadd">${Object.entries(IND_DEFS).map(([t, d]) =>
      `<button data-add="${t}">+ ${d.label}</button>`).join("")}</div>`);
  $("#volVis").onchange = (e) => { volume.applyOptions({ visible: e.target.checked }); legend(); };
  $("#body").querySelectorAll(".indrow[data-id]").forEach((row) => {
    const x = indicators.find((i) => i.id === +row.dataset.id);
    row.querySelector('[data-act="vis"]').onchange = (e) => {
      x.visible = e.target.checked; indSave(); indRebuild(); legend();
    };
    row.querySelector('[data-act="color"]').oninput = (e) => {
      x.color = e.target.value; indSave(); indRebuild(); legend();
    };
    row.querySelector('[data-act="del"]').onclick = () => {
      for (const s of x.series || []) try { chart.removeSeries(s); } catch {}
      indicators = indicators.filter((i) => i !== x);
      indSave(); indRebuild(); indPanel(); legend();
    };
    row.querySelectorAll("[data-param]").forEach((input) => {
      input.onchange = () => {
        const v = Math.max(1, Math.min(500, +input.value || 1));
        x.params[+input.dataset.param] = x.type === "bb" && +input.dataset.param === 1 ? v : Math.round(v);
        indSave(); indRebuild(); indPanel(); legend();
      };
    });
  });
  $("#body").querySelectorAll("[data-add]").forEach((b) => {
    b.onclick = () => {
      const t = b.dataset.add;
      indicators.push({
        id: ++indSeq, type: t,
        params: IND_DEFS[t].params.map((p) => p[1]),
        visible: true,
        color: IND_COLORS[indicators.length % IND_COLORS.length],
      });
      indSave(); indRebuild(); indPanel(); legend();
    };
  });
}
$("#ind").onclick = indPanel;
indRebuild();
