import fs from "node:fs";
const read = (p) => fs.readFileSync(p, "utf8"),
  b64 = (p) => fs.readFileSync(p).toString("base64");
const lib = "node_modules/lightweight-charts/",
  font = "node_modules/@fontsource-variable/manrope/";
const icons = Object.fromEntries(
  "btc eth sol bnb xrp ada doge avax link dot"
    .split(" ")
    .map((s) => [
      s.toUpperCase(),
      "data:image/svg+xml;base64," +
        b64(`node_modules/cryptocurrency-icons/svg/color/${s}.svg`),
    ]),
);
const mark =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><g fill="none" stroke="#55e5c2" stroke-width="3.5" stroke-linecap="round"><path d="M32 18a14 14 0 1 1-13-14M18 12v12m-6-7v4m12-7v5M25 8l6-5"/></g></svg>';
const parts = {
  mark,
  icon: "data:image/svg+xml;base64," + Buffer.from(mark).toString("base64"),
  css: read("style.css").replace(
    "FONT64",
    b64(font + "files/manrope-latin-wght-normal.woff2"),
  ),
  js:
    `const icons=${JSON.stringify(icons)};\n` +
    ["core", "feed", "ui", "ind", "draw", "app"].map((s) => read(s + ".js")).join("\n"),
  lib: read(lib + "dist/lightweight-charts.standalone.production.js"),
  notice: read("NOTICE").replace(
    "https://www.tradingview.com/",
    '<a href="https://www.tradingview.com/" target="_blank" rel="noopener">https://www.tradingview.com/</a>',
  ),
  license: [lib + "LICENSE", font + "LICENSE"]
    .map(read)
    .join("\n")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;"),
};
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync(
  "dist/index.html",
  read("page.html").replace(/@@(\w+)/g, (_, k) => parts[k]),
);
