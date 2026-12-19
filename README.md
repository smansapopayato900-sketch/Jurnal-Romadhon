# Jurnal Ramadhan

Aplikasi web Progressive Web App (PWA) untuk pelaporan kegiatan ibadah harian siswa sekolah selama bulan Ramadhan. Dirancang khusus untuk tiga peran pengguna (**Siswa**, **Wali Kelas / Perwalian**, dan **Admin Sekolah**) dengan fokus pada kehematan penyimpanan sehingga nyaman dijalankan pada paket gratis **Supabase + Vercel**.

## Fitur Utama

### 1. Siswa
- **Beranda & Jadwal Sholat Otomatis**: Jadwal 5 waktu sholat dan imsak harian dari API Aladhan sesuai koordinat sekolah (`VITE_PRAYER_*`), di-cache per hari, disertai hitung mundur waktu sholat berikutnya serta pengumuman sekolah/kelas.
- **Lapor Sholat & Sunnah**: Pencatatan sholat wajib 5 waktu, aturan **foto wajib acak** per siswa/hari dengan kompresi klien ke JPEG <= 40 KB, tanda tangan imam berbasis kanvas sentuh (SVG path <= 2 KB), sholat sunnah, serta puasa harian.
- **Tilawah & Setoran Hafalan**: Pencatatan progres khatam Al-Qur'an dan perekaman setoran hafalan (`webm/opus` mono <= 90 detik, fallback `audio/mp4` untuk Safari iOS). File audio dan foto bukti dihapus otomatis setelah diverifikasi wali.
- **Progres, Badge & Pengingat**: Grafik kehadiran sholat, kalender 30 hari Ramadhan berwarna, streak ibadah, pengingat lokal via Notification API, dan antrean sinkronisasi luring (IndexedDB) saat koneksi terputus.

### 2. Wali (Perwalian)
- **Dasbor & Antrean Verifikasi**: Ringkasan partisipasi harian siswa binaan, tabel antrean sholat/hafalan dengan filter dan verifikasi massal, serta panel pemeriksaan bukti (lazy signed URL, zoom foto, paraf SVG, pemutar suara multi-kecepatan).
- **Siswa Binaan & Detail Siswa**: Pemantauan kehadiran sholat, progres tilawah/hafalan, catatan pembinaan (`student_notes`), dan tombol pengingat (`reminders_log`).
- **Rekap & Cetak A4**: Agregasi mingguan maupun akhir Ramadhan per siswa dan per kelas, ekspor CSV (UTF-8 BOM), serta lembar cetak A4 dengan kop sekolah dan kolom tanda tangan.

### 3. Admin Sekolah
- **Manajemen Pengguna & Impor CSV**: Tambah, ubah, nonaktifkan, reset kata sandi, serta impor massal data siswa dari CSV dengan pratinjau validasi dan unduhan laporan baris error.
- **Kelas, Wali & Musim**: Pengaturan kelas, penetapan wali per kelas maupun massal, serta pengelolaan periode Ramadhan aktif.
- **Pengaturan & Pengumuman**: Kalibrasi lokasi/metode hisab sholat, target default tilawah/hafalan, aturan foto wajib (pasangan acak/waktu tetap/semua waktu) lengkap dengan pratinjau 7 hari, toggle papan peringkat, dan pengumuman sekolah/kelas.
- **Ekspor Data Mingguan (ZIP)**: Penjadwalan pengingat ekspor otomatis, pengunduhan satu paket ZIP (`fflate`) berisi CSV seluruh tabel tanpa berkas foto/audio, dan pencatatan riwayat ke `export_logs`.

---

## Prasyarat

- **Node.js** versi 20 atau lebih baru
- **npm** versi 10 atau lebih baru
- Akun **Supabase** (opsional, hanya diperlukan jika menjalankan mode `supabase`)
- Akun **Vercel** (opsional, untuk deploy produksi)

---

## Menjalankan Secara Lokal

1. **Pasang dependensi**:
   ```bash
   npm install
   ```

2. **Salin berkas konfigurasi lingkungan**:
   ```bash
   cp .env.example .env
   ```

3. **Jalankan server pengembangan** (secara default memakai `VITE_DATA_MODE=mock` dengan data lokal di browser, tanpa perlu koneksi database):
   ```bash
   npm run dev
   ```
   Aplikasi akan berjalan di `http://localhost:3000`.

4. **Pemeriksaan tipe TypeScript dan build produksi**:
   ```bash
   npm run lint
   npm run build
   ```
   Untuk meninjau hasil build produksi secara lokal:
   ```bash
   npm run preview
   ```

### Akun Demo Mode Mock (`VITE_DATA_MODE=mock`)
Pada halaman **Masuk**, tersedia tombol isi cepat untuk mencoba tiap peran:
- **Siswa**: NIS `2026001` (kata sandi `ramadhan1448`)
- **Wali Kelas**: Username `ust.ridwan` (kata sandi `ramadhan1448`)
- **Admin Sekolah**: Username `admin` (kata sandi `admin1448`)

---

## Daftar Environment Variable (`.env`)

Seluruh konfigurasi aplikasi dibaca melalui variabel Vite berikut:

| Variabel | Wajib | Default | Keterangan |
| --- | --- | --- | --- |
| `VITE_DATA_MODE` | Ya | `mock` | Mode sumber data: `mock` (data contoh lokal) atau `supabase` (database & storage nyata). |
| `VITE_SUPABASE_URL` | Jika `supabase` | - | URL Project Supabase Anda (contoh: `https://xyz.supabase.co`). |
| `VITE_SUPABASE_ANON_KEY` | Jika `supabase` | - | Public `anon` key dari Project Settings -> API di Supabase. **Jangan** menaruh `service_role` key di sini. |
| `VITE_SCHOOL_NAME` | Ya | `SMA Islam Terpadu Nusantara` | Nama sekolah untuk tampilan aplikasi dan kop cetak laporan A4. |
| `VITE_PRAYER_LAT` | Ya | `-5.147665` | Garis lintang lokasi sekolah untuk API jadwal sholat Aladhan. |
| `VITE_PRAYER_LNG` | Ya | `119.432732` | Garis bujur lokasi sekolah untuk API jadwal sholat Aladhan. |
| `VITE_PRAYER_METHOD` | Ya | `20` | Metode perhitungan waktu sholat Aladhan (`20` = Kemenag RI). |
| `VITE_TIMEZONE` | Ya | `Asia/Makassar` | Zona waktu IANA sekolah untuk perhitungan tanggal laporan (`report_date`), misalnya `Asia/Jakarta`, `Asia/Makassar`, atau `Asia/Jayapura`. |

---

## Menghubungkan ke Supabase (Mode Produksi)

1. Buat proyek baru di [Supabase](https://supabase.com).
2. Buka menu **SQL Editor** di dasbor Supabase, lalu jalankan seluruh isi berkas `SUPABASE_SCHEMA.sql` untuk membuat tabel, indeks, view statistik, bucket penyimpanan (`proof-photos` dan `voice-notes`), serta kebijakan RLS.
3. Deploy Edge Functions yang berada di folder `supabase/functions`:
   ```bash
   supabase functions deploy admin-create-user
   supabase functions deploy cleanup-proofs
   ```
4. Atur **Edge Function Secrets** di Supabase:
   - `SUPABASE_SERVICE_ROLE_KEY` (otomatis tersedia atau isi manual jika diperlukan oleh CLI)
   - `CRON_SECRET` (string acak rahasia untuk mengamankan endpoint `cleanup-proofs`)
5. Jadwalkan pemanggilan Edge Function `cleanup-proofs` setiap jam (misalnya via Supabase Cron / `pg_cron` atau GitHub Actions) agar berkas bukti foto/audio yang tertunda terhapus otomatis dan kuota gratis tetap hemat.
6. Ubah nilai `.env` Anda menjadi `VITE_DATA_MODE=supabase` beserta `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.

---

## Langkah Deploy ke Vercel

Proyek ini sudah dilengkapi `vercel.json` untuk menangani rewrite rute SPA (`/siswa/*`, `/wali/*`, `/admin/*`) dan header cache Service Worker PWA.

1. **Unggah kode ke GitHub / GitLab / Bitbucket**.
2. Masuk ke dasbor [Vercel](https://vercel.com), klik **Add New... -> Project**, lalu pilih repositori **Jurnal Ramadhan**.
3. Pastikan pengaturan build berikut terdeteksi dengan benar:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Buka bagian **Environment Variables** dan masukkan seluruh variabel dari `.env` (khususnya `VITE_DATA_MODE`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SCHOOL_NAME`, `VITE_PRAYER_LAT`, `VITE_PRAYER_LNG`, `VITE_PRAYER_METHOD`, `VITE_TIMEZONE`) untuk lingkungan *Production* (dan *Preview* bila perlu).
5. Klik **Deploy** dan tunggu proses build selesai.
6. Setelah aktif pada domain HTTPS Vercel:
   - Uji fitur **PWA** (tombol *Pasang ke layar utama* di Chrome Android / Safari iOS).
   - Uji izin **Kamera**, **Mikrofon**, dan **Notifikasi** (seluruh API browser tersebut membutuhkan konteks aman HTTPS yang disediakan Vercel secara otomatis).
   - Jika memakai Supabase Auth, tambahkan URL produksi Vercel Anda ke daftar **Site URL / Redirect URLs** pada menu **Authentication -> URL Configuration** di dasbor Supabase.
