// ===== LensaChart: akun (Firebase-ready) + panel trading (siap sambung) =====
// Backend belum tersambung. Isi FIREBASE_CONFIG dari Firebase Console
// (Project settings > Your apps > Web) untuk mengaktifkan login beneran;
// jangan taruh API key exchange di frontend — itu wajib lewat backend.
const FIREBASE_CONFIG = null; // contoh: {apiKey:"...",authDomain:"...",projectId:"...",appId:"..."}
const authReady = () => !!FIREBASE_CONFIG;

function authModal(tab = "login") {
  const titles = { login: "Masuk ke LensaChart", daftar: "Buat akun LensaChart", lupa: "Lupa password" };
  const fields = {
    login: `<label class="authField">Email<input type="email" id="authEmail" autocomplete="email" placeholder="nama@email.com"></label>
      <label class="authField">Password<input type="password" id="authPass" autocomplete="current-password" placeholder="••••••••"></label>
      <button class="primary" id="authGo">Masuk</button>
      <button class="googleBtn" id="authGoogle">Masuk dengan Google</button>`,
    daftar: `<label class="authField">Nama<input type="text" id="authName" autocomplete="name" placeholder="Nama kamu"></label>
      <label class="authField">Email<input type="email" id="authEmail" autocomplete="email" placeholder="nama@email.com"></label>
      <label class="authField">Password<input type="password" id="authPass" autocomplete="new-password" placeholder="Minimal 8 karakter"></label>
      <button class="primary" id="authGo">Daftar</button>
      <button class="googleBtn" id="authGoogle">Daftar dengan Google</button>`,
    lupa: `<label class="authField">Email<input type="email" id="authEmail" autocomplete="email" placeholder="nama@email.com"></label>
      <button class="primary" id="authGo">Kirim link reset password</button>`,
  };
  modal(titles[tab], `
    <div class="authTabs">
      <button data-auth="login" class="${tab === "login" ? "active" : ""}">Masuk</button>
      <button data-auth="daftar" class="${tab === "daftar" ? "active" : ""}">Daftar</button>
      <button data-auth="lupa" class="${tab === "lupa" ? "active" : ""}">Lupa password</button>
    </div>
    ${fields[tab]}
    <p class="soon" id="authNote">${authReady()
      ? "Akun dipakai untuk menyimpan watchlist, gambar analisa, dan setting indikator."
      : "Fitur akun <b>segera hadir</b> (menunggu backend Firebase disambungkan). LensaChart tetap bisa dipakai penuh tanpa login — gambar, indikator, dan watchlist tersimpan di browser ini."}</p>`);
  $("#body").querySelectorAll("[data-auth]").forEach((b) => {
    b.onclick = () => authModal(b.dataset.auth);
  });
  const note = (t) => { $("#authNote").innerHTML = t; };
  $("#authGo").onclick = () => {
    const email = $("#authEmail")?.value.trim();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
      return note("Isi email yang valid dulu ya.");
    if (tab !== "lupa" && ($("#authPass")?.value.length || 0) < 8)
      return note("Password minimal 8 karakter.");
    if (!authReady())
      return note("Backend akun belum tersambung, jadi data ini <b>tidak dikirim ke mana pun</b>. Nanti setelah Firebase aktif, tombol ini langsung berfungsi.");
    note("Menghubungkan ke Firebase…");
  };
  const g = $("#authGoogle");
  if (g) g.onclick = () => note(authReady()
    ? "Membuka login Google…"
    : "Login Google aktif setelah backend Firebase tersambung. Belum ada data yang dikirim.");
}
$("#login").onclick = () => authModal("login");

// ===== Panel trading: UI siap sambung, order TIDAK terkirim =====
let ordSide = "buy";
function tradeSync() {
  const price = rows.at(-1)?.close;
  const limit = $("#ordType").value === "limit";
  $("#priceWrap").hidden = !limit;
  if (limit && !$("#ordPrice").value && price) $("#ordPrice").value = price;
  const px = limit ? +$("#ordPrice").value : price;
  const amt = +$("#ordAmt").value;
  $("#ordTotal").textContent =
    px > 0 && amt > 0 ? fmt(px * amt) + " USDT" : "— USDT";
  $("#amtSym").textContent = symbol;
  const go = $("#ordGo");
  go.textContent = (ordSide === "buy" ? "Beli " : "Jual ") + symbol;
  go.className = "primary " + ordSide;
  $("#sideBuy").classList.toggle("active", ordSide === "buy");
  $("#sideSell").classList.toggle("active", ordSide === "sell");
}
$("#sideBuy").onclick = () => { ordSide = "buy"; tradeSync(); };
$("#sideSell").onclick = () => { ordSide = "sell"; tradeSync(); };
for (const id of ["#ordType", "#ordPrice", "#ordAmt"])
  $(id).addEventListener("input", tradeSync);
$("#ordGo").onclick = () => {
  const amt = +$("#ordAmt").value;
  if (!(amt > 0)) {
    modal("Jumlah belum diisi", `<p class="soon">Isi jumlah ${symbol} yang mau di-${ordSide === "buy" ? "beli" : "jual"} dulu.</p>
      <button class="primary" onclick="this.closest('dialog').close()">Mengerti</button>`);
    return;
  }
  const type = $("#ordType").value === "limit" ? "Limit" : "Market";
  modal("Konfirmasi order", `
    <p class="soon"><b>${ordSide === "buy" ? "BELI" : "JUAL"} ${amt} ${symbol}/USDT</b> · ${type} · ${EXCHANGES[exchange].label}<br>
    Perkiraan total: <b>${$("#ordTotal").textContent}</b></p>
    <p class="soon">Eksekusi order butuh login + backend aman untuk API key exchange milikmu, dan backend itu <b>belum tersambung</b>. Order ini <b>tidak terkirim</b> dan tidak ada dana yang bergerak.</p>
    <button class="primary" onclick="this.closest('dialog').close()">Mengerti</button>`);
};
$("#apiKey").onclick = () => modal("Hubungkan API key exchange", `
  <p class="soon">Nanti di sini kamu menghubungkan API key exchange milikmu sendiri setelah login.</p>
  <p class="soon"><b>Penting:</b> buat API key <b>tanpa izin withdraw</b> (hanya trading), batasi IP bila exchange mendukung, dan jangan pernah membagikan secret key ke siapa pun. Key akan disimpan terenkripsi di backend, tidak pernah tampil di frontend.</p>
  <p class="soon">Backend belum tersambung, jadi belum ada key yang bisa disimpan sekarang.</p>
  <button class="primary" onclick="this.closest('dialog').close()">Mengerti</button>`);

// ===== Tab panel kanan + menu atas =====
function showPane(trade) {
  $("#watchPane").hidden = trade;
  $("#tradePane").hidden = !trade;
  $("#tabWatch").classList.toggle("active", !trade);
  $("#tabTrade").classList.toggle("active", trade);
  $("#menuWatch").classList.toggle("active", !trade);
  $("#menuTrade").classList.toggle("active", trade);
  $("#menuChart").classList.remove("active");
  if (trade) tradeSync();
}
$("#tabWatch").onclick = () => showPane(false);
$("#tabTrade").onclick = () => showPane(true);
$("#menuWatch").onclick = () => {
  showPane(false);
  document.body.classList.remove("hide");
  if (innerWidth <= 980) document.body.classList.add("drawer");
};
$("#menuTrade").onclick = () => {
  showPane(true);
  document.body.classList.remove("hide");
  if (innerWidth <= 980) document.body.classList.add("drawer");
};
$("#menuChart").onclick = () => {
  document.body.classList.remove("drawer", "hide");
  $("#menuChart").classList.add("active");
  $("#menuWatch").classList.remove("active");
  $("#menuTrade").classList.remove("active");
};
setInterval(() => { if (!$("#tradePane").hidden) tradeSync(); }, 3000);
tradeSync();

// Mulai setelah semua modul (indikator/gambar) terdefinisi.
load();
startWatch();
