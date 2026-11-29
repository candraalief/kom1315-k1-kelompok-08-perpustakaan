# Sistem Informasi Perpustakaan SMAN 10 Bogor

Proyek PBL KOM1315 Keamanan Informasi · Kelas K2 · Kelompok 2

**Anggota dan NIM:** lengkapi dengan data kelompok sebelum pengumpulan.

Aplikasi Next.js untuk mengelola katalog, keanggotaan siswa, peminjaman, pengembalian, dan absensi perpustakaan. Aplikasi menggunakan Supabase untuk PostgreSQL dan penyimpanan sampul buku.

## Struktur repo

```text
.
├── README.md
├── .gitignore
├── .env.example
├── perpustakaan/     Aplikasi Next.js dan skrip SQL Supabase
├── src/              Peta lokasi kode aplikasi
├── db/               Urutan pemasangan skema dan seed
├── tests/            Skrip smoke test dan skenario uji
├── docs/             Baseline, hasil pengukuran, dan tempat laporan serta slide
└── certs/            Petunjuk verifikasi TLS dan sertifikat pengembangan
```

## Arsitektur

```mermaid
flowchart LR
    U["Admin, siswa, dan pengunjung"] -->|"HTTPS pada deployment"| N["Next.js di perpustakaan/"]
    N --> A["Server Actions dan pemeriksaan akses"]
    A -->|"API server dengan kredensial service role"| S["Supabase"]
    S --> P["PostgreSQL: akun, sesi, katalog, dan transaksi"]
    S --> B["Storage: sampul buku"]
```

## Keamanan

- **Authentication.** Aplikasi memverifikasi hash password dengan bcrypt. Cookie sesi HttpOnly berisi token acak 256-bit. Server mencocokkan hash SHA-256 token dengan sesi di PostgreSQL, memeriksa kedaluwarsa dalam delapan jam, dan mencabut sesi saat logout.
- **Authorization.** Aplikasi memeriksa peran admin, siswa, atau publik sesuai rute dan aksi. RLS pada tabel sesi membatasi akses melalui hak yang diberikan kepada service role.
- **Accounting.** Audit log untuk aktivitas autentikasi masih dalam rencana implementasi.
- **Kriptografi dan kunci.** Letakkan kunci server di `.env.local` untuk pengembangan atau pada pengaturan environment di platform deployment. HTTPS diverifikasi pada URL deployment. Enkripsi kolom data sensitif masih dalam rencana implementasi.

## Menjalankan dari nol

1. Siapkan Node.js 20.9 atau lebih baru, npm, dan proyek Supabase untuk pengembangan. Setup proyek diuji dengan Node.js 24.
2. Terapkan skema, fungsi database, dan data dummy sesuai [panduan database](db/README.md).
3. Dari root repo, salin template, lalu isi `perpustakaan/.env.local` dengan URL dan kunci proyek uji. Gunakan kunci server hanya pada environment server.

   ```sh
   cp .env.example perpustakaan/.env.local
   cd perpustakaan
   npm ci
   npm run dev
   ```

4. Buka `http://localhost:3000`, lalu gunakan [akun dummy dari seed](db/README.md#akun-demo).

Untuk deployment Vercel, gunakan `perpustakaan` sebagai Root Directory dan atur variabel environment yang sama pada proyek Vercel. Terapkan migrasi sesi pada database tujuan sebelum menjalankan versi yang memakai sesi berbasis token.

## Pengujian dan laporan

- Jalankan `npm run lint` dan `npm run build` dari `perpustakaan/`.
- Jalankan `bash tests/smoke.sh` dari root saat server pengembangan aktif. Lihat [skenario pengujian](tests/README.md) untuk pengecekan akun dan peran.
- Lihat [indeks dokumen PBL](docs/README.md) untuk baseline keamanan dan hasil pengukuran. Tambahkan laporan PDF dan slide final di `docs/`.
- Lihat [dokumentasi aplikasi](perpustakaan/README.md) untuk modul dan fitur perpustakaan.
