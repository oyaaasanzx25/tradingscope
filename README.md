# TradingScope

Buka dist/index.html langsung di browser modern atau jalankan `python3 -m http.server 8080 --directory dist` lalu akses http://localhost:8080. Koneksi internet ke data-api.binance.vision (HTTPS) dan data-stream.binance.vision (WSS) diperlukan. Tidak ada API key, akun, atau server aplikasi.

## Publikasi
Unggah **isi dist saja** ke hosting statis HTTPS. Aktifkan Brotli/gzip. Jangan hapus Lisensi: berisi NOTICE dan tautan atribusi Lightweight Charts serta lisensi font. Metadata judul, deskripsi dan Open Graph ada di page.html. Tambahkan og:url, canonical, dan og:image absolut setelah domain dan gambar berbagi ditentukan. Periksa hak distribusi data dan ketersediaan Binance di wilayah target sebelum peluncuran. Uji ulang melalui domain akhir.

## Pengembangan
Node.js 22+ dan npm: `npm ci`, `npm run build`, `npm test`. Untuk pengujian dengan data asli: `npx playwright install chromium`, `node qa.mjs`, `node extra.mjs`. QA menyimpan screenshot di folder kerja. Build menyematkan font Manrope, ikon aset CC0, library, CSS dan JS ke satu HTML. Edit page.html, style.css, core.js (kalkulasi), feed.js (koneksi), ui.js (grafik dan kontrol), lalu build ulang. Jangan menyunting hasil dist langsung.

Sumbu waktu WIB; batas candle mengikuti Binance Spot (UTC). Persentase 24 jam dihitung dari harga pembukaan rolling 24 jam, bukan dari candle yang disorot. Tanda Live mengacu pada stream kline. Watchlist tetap berlangganan saat disembunyikan. Simbol dan interval terakhir disimpan di browser bila diizinkan.