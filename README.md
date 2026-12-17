# LensaChart

Grafik kripto live multi-exchange (Binance, Bybit, OKX, KuCoin, Gate.io, MEXC — data publik tanpa API key), alat gambar analisa manual, indikator lengkap, watchlist, panel trading siap sambung, dan menu akun Firebase-ready.

Buka `dist/index.html` langsung di browser modern atau jalankan `python3 -m http.server 8080 --directory dist` lalu akses http://localhost:8080. Perlu internet ke API publik exchange yang dipilih. Binance live lewat WebSocket; exchange lain live lewat polling REST (candle 5 detik, ticker 10 detik).

## Fitur

- Alat gambar: cursor, pilih/geser, trendline, ray, garis horizontal/vertikal, rectangle, Fibonacci retracement & extension, parallel channel, teks, brush, penghapus per objek, hapus semua, undo/redo, warna, ketebalan, magnet snap ke OHLC. Gambar tersimpan di browser per simbol+timeframe.
- Indikator: MA, EMA, Bollinger Bands, VWAP, RSI, MACD, Stochastic, ATR, Volume. Tambah/hapus, atur periode & warna, panel terpisah untuk osilator. Tersimpan di browser.
- Multi-exchange: ganti exchange di menu atas; chart, watchlist, dan harga mengikuti. Timeframe menyesuaikan dukungan tiap exchange.
- Akun: UI daftar/masuk/lupa password/Google sudah siap; aktif setelah `FIREBASE_CONFIG` di `app.js` diisi dari Firebase Console. Sebelum itu tidak ada data yang dikirim.
- Trading: panel Beli/Jual market/limit + posisi/order terbuka adalah UI siap sambung. Eksekusi butuh login + backend aman untuk API key user (tanpa izin withdraw). Order tidak terkirim dari halaman statis ini.

## Publikasi

Unggah **isi dist saja** ke hosting statis HTTPS (mis. NamesLink static hosting + domain lensachart.xyz). Aktifkan Brotli/gzip bila tersedia. Jangan hapus Lisensi: berisi NOTICE atribusi Lightweight Charts dan lisensi font. Periksa hak distribusi data tiap exchange dan ketersediaannya di wilayah target sebelum peluncuran.

## Pengembangan

Node.js 22+ dan npm: `npm ci`, `npm run build`, `npm test`. QA browser: `npx playwright install chromium`, `node qa.mjs` (butuh internet ke Binance). Build menyematkan font, ikon, library, CSS, dan JS ke satu HTML. Edit `page.html`, `style.css`, `core.js` (kalkulasi indikator), `feed.js` (adapter exchange), `ui.js` (grafik/kontrol), `ind.js` (panel indikator), `draw.js` (alat gambar), `app.js` (akun/trading), lalu build ulang. Jangan menyunting hasil dist langsung.

Sumbu waktu WIB; batas candle mengikuti exchange (umumnya UTC). Persentase 24 jam dari data ticker exchange. Informasi bukan saran investasi.
