# KedaiFlow — Aplikasi Manajemen Kedai

Aplikasi web responsif untuk database bahan/menu, kalkulator HPP, pencatatan penjualan & pengeluaran, serta laporan harian/mingguan/bulanan. Frontend berjalan di Netlify; penyimpanan online menggunakan Google Sheets melalui Google Apps Script.

## Fitur
- Dashboard omzet, laba kotor, biaya, laba bersih, dan grafik 7 hari.
- Database bahan baku (harga kemasan, isi, satuan) dan menu jual.
- Kalkulator HPP per porsi, target margin kotor, rekomendasi harga jual, simpan resep/menu.
- Pencatatan penjualan (dengan HPP total) dan pengeluaran operasional.
- Laporan harian, mingguan (Senin–Minggu), bulanan, ekspor CSV.
- Layout desktop dan mobile. Jika API belum tersambung, aplikasi tetap dapat dicoba dengan penyimpanan lokal browser.

## A. Siapkan Google Sheets
1. Buat Google Spreadsheet baru. Salin ID dari URL: `https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit`.
2. Buka **Extensions → Apps Script**, hapus kode contoh, tempel isi `google-apps-script.gs`.
3. Di Apps Script buka **Project Settings → Script Properties → Add script property**:
   - `SPREADSHEET_ID` = ID spreadsheet
   - `API_SECRET` = token acak panjang (minimal 32 karakter).
4. Jalankan fungsi `setup` satu kali dari editor Apps Script dan berikan izin.
5. Klik **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Deploy, salin URL Web App yang berakhiran `/exec`.

## B. Deploy ke Netlify
1. Upload folder project ini ke repository GitHub, lalu di Netlify pilih **Add new site → Import an existing project** dan hubungkan repository.
2. Di **Site configuration → Environment variables**, tambahkan:
   - `APPS_SCRIPT_URL` = URL Web App `/exec`
   - `API_SECRET` = token yang sama dengan Script Properties.
3. Trigger **Deploy site** / redeploy setelah environment variable ditambahkan.
4. Buka URL Netlify dari desktop atau handphone.

> Jangan memasukkan token API ke `app.js` atau file frontend. Simpan hanya di Script Properties dan environment variable Netlify.

## Catatan perhitungan
- Harga bahan per satuan = harga beli kemasan ÷ isi kemasan.
- HPP per porsi = jumlah biaya bahan + biaya tambahan.
- Rekomendasi harga jual = HPP ÷ (1 − target margin kotor), dibulatkan ke atas ke kelipatan Rp500.
- Laba kotor transaksi = penjualan − HPP yang dicatat pada transaksi.
- Laba bersih estimasi = omzet − HPP − pengeluaran operasional.
- Agar laporan akurat, isi kolom **HPP total transaksi** saat mencatat penjualan. Pengeluaran operasional dicatat terpisah.
- Versi awal ini belum menangani stok/inventori otomatis, multi-user/role, pajak, diskon, atau sinkronisasi konflik offline.

## Penggunaan awal
1. Masukkan bahan baku pada menu **Database → Bahan baku**.
2. Masukkan daftar menu jual.
3. Buka **Kalkulator HPP**, susun bahan per porsi, hitung, lalu simpan menu.
4. Catat pemasukan dan HPP total di **Penjualan**. Catat biaya lain sebagai pengeluaran.
5. Buka **Laporan** dan pilih periode untuk melihat rekap atau ekspor CSV.


## Konfigurasi keamanan login (wajib)
Di Netlify > Site configuration > Environment variables, tambahkan:
- `APP_PASSWORD`: kata sandi login aplikasi yang kuat dan unik.
- `SESSION_SECRET`: rahasia acak minimal 32 karakter.
- `APPS_SCRIPT_URL`: URL Web App Google Apps Script yang berakhiran `/exec`.
- `API_SECRET`: token yang sama dengan `API_SECRET` di Script Properties Apps Script.
Deploy ulang setelah variabel disimpan. Jangan pernah memasukkan API_SECRET ke file frontend.
Sesi login berlaku 12 jam. Gunakan HTTPS (Netlify sudah menyediakan HTTPS).
