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
