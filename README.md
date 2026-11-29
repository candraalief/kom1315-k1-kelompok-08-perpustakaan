# Sistem Informasi Perpustakaan SMAN 10 Bogor

**Penerapan Modul AAA pada Sistem Informasi Perpustakaan Sekolah**

Aplikasi web untuk mengelola perpustakaan SMAN 10 Bogor: katalog buku, peminjaman dan pengembalian, absensi pengunjung, keanggotaan siswa, dan laporan PDF atau Excel. Fokus tugas ini adalah penerapan modul AAA (Authentication, Authorization, Accounting) pada sistem tersebut.

Dikerjakan oleh **Kelompok 8, kelas K1** untuk mata kuliah **KOM1315 Keamanan Informasi** (dosen pengampu: Dr. Shelvie Nidya Neyman, S.Kom, M.Si). Aplikasi dasarnya berasal dari proyek Rekayasa Perangkat Lunak 2026 (repo `Kel2-Project-RPL-2026`). Kontribusi untuk Keamanan Informasi adalah analisis keamanan dan penguatan AAA di atasnya.

## Tim

| Nama | NIM |
|---|---|
| Candra Agung Alief Prasetyo | M0403241006 |
| Muhammad Wafi Robbani | M0403241013 |
| Lazarus Prima Promuditha | M0403241005 |
| Naufal Indra Rizky | M0403241171 |

Kelas K1, Kelompok 8.

## Penerapan AAA

| Komponen | Penerapan di sistem | File utama |
|---|---|---|
| Authentication | Login admin dan siswa dengan password yang di-*hash* bcrypt (cost 10, salt per hash). Siswa hanya bisa masuk bila `status_keanggotaan = aktif`. Mode publik memakai password tersendiri. Sesi disimpan di server: cookie HttpOnly berisi token acak 256-bit, database hanya menyimpan hash SHA-256 token, masa berlaku 8 jam, token dirotasi saat login dan dihapus saat logout. Login akun, login publik, dan pendaftaran masing-masing dibatasi tiga percobaan, lalu jeda 30 detik. | `modules/access/lib/database-auth.ts`, `session.ts`, `auth-attempts.ts`, `app/actions/auth.ts` |
| Authorization | Pembatasan akses menurut peran (admin, siswa, publik) lewat `requireRole` di halaman dan pemeriksaan peran di server action. Pengelolaan akun admin hanya untuk superadmin (`id_admin = 0`). Identitas peminjam hanya tampak bagi admin. | `modules/access/lib/guards.ts`, `admin-profile.ts` |
| Accounting | Tabel `audit_logs` mencatat login berhasil dan gagal, logout, pengelolaan akun dan password, katalog dan eksemplar, peminjaman, pengembalian, serta absensi. Log tidak menyimpan password, cookie, surel, atau IP, dan hanya bisa ditambah oleh aplikasi. Selain itu, tiap transaksi mencatat siswa dan admin pemroses. | `modules/access/lib/audit.ts`, `supabase/migrations/`, `supabase/sql/create_tables.sql` |

## Teknologi

- Next.js 16 (App Router + Server Actions), React 19, TypeScript, Tailwind CSS 4
- Supabase (PostgreSQL + Storage untuk sampul buku)
- `bcryptjs` untuk hash password, `node:crypto` untuk token sesi

## Siapa yang bisa pakai apa

| Peran | Bisa apa saja |
|---|---|
| Superadmin | Semua hak admin, ditambah mengelola akun admin lain |
| Admin (petugas) | Kelola buku, eksemplar, genre, anggota; proses peminjaman dan pengembalian; lihat absensi; unduh laporan |
| Siswa | Lihat katalog, peminjaman aktif dan riwayat, absen kunjungan, ubah profil |
| Publik | Lihat katalog (baca saja) dan isi absensi pengunjung umum (komputer kiosk) |

Siswa yang baru mendaftar berstatus `menunggu_verifikasi` dan belum bisa masuk sampai admin menyetujuinya di menu Anggota.

## Prasyarat

- Node.js 20.9 atau lebih baru, npm, dan Git
- Akun [Supabase](https://supabase.com) (paket gratis cukup). Gunakan proyek khusus uji untuk data demo.

## Menjalankan dari nol

### 1. Clone dan pasang dependensi

```bash
git clone <url-repo>
cd <nama-repo>/perpustakaan
npm install
```

### 2. Siapkan database

Di **SQL Editor** Supabase, jalankan berurutan:

1. `perpustakaan/supabase/sql/create_tables.sql`
2. `perpustakaan/supabase/sql/checkout_peminjaman.sql`
3. `perpustakaan/supabase/migrations/20261129000000_app_sessions.sql`
4. `perpustakaan/supabase/migrations/20261129000001_auth_attempt_limits.sql`
5. `perpustakaan/supabase/migrations/20261129000002_audit_logs.sql`
6. `perpustakaan/supabase/migrations/20261129000003_expand_audit_logs.sql`
7. `perpustakaan/supabase/sql/inject_demo_presentasi.sql` (akun dan data dummy)

`add_nis_to_siswa.sql` hanya dipakai untuk database lama yang belum punya kolom `nis`. Rincian tiap langkah ada di [db/README.md](db/README.md).

### 3. Buat `.env.local`

Di folder `perpustakaan`, salin [.env.example](.env.example) menjadi `.env.local`, lalu isi nilainya dari **Project Settings > API Keys** dan **Data API** di Supabase.

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SECRET_KEY=
```

`SUPABASE_SECRET_KEY` adalah kunci server dengan akses penuh. Jangan di-commit, jangan dibagikan, dan jangan diberi awalan `NEXT_PUBLIC_`. File `.env*` sudah diabaikan oleh `.gitignore`.

### 4. Jalankan

```bash
npm run dev
```

Buka http://localhost:3000. Untuk mode production: `npm run build` lalu `npm run start`. Untuk HTTPS lokal dan pemeriksaan TLS, lihat [certs/README.md](certs/README.md).

## Akun demo

Akun berikut dibuat oleh `inject_demo_presentasi.sql` dan hanya berisi data dummy. Semuanya memakai password dummy yang sama, tertulis pada komentar di bagian atas file seed tersebut.

| Peran | Username | Keterangan |
|---|---|---|
| Superadmin | `superadmin` | Mengelola akun admin lain (`id_admin = 0`) |
| Admin | `demo_admin` | Admin biasa, tidak bisa mengelola akun admin |
| Siswa aktif | `demo_siswa` | Bisa masuk dan melihat peminjaman sendiri |
| Siswa aktif | `demo_siswa_dua` | Siswa kedua untuk skenario peminjaman |
| Siswa menunggu verifikasi | `demo_pending` | Login ditolak sampai disetujui admin |
| Publik | (tanpa username) | Tombol **Masuk sebagai publik**. Bila tabel `public_session_settings` kosong, password bawaannya `public` |

Cara masuk: admin dan siswa memakai satu form di halaman utama (`/`), sistem menentukan perannya dari akun. Mode publik lewat tombol **Masuk sebagai publik** di bawah form.

**Ganti semua password ini bila aplikasi dipasang di server sungguhan.** Admin dapat mengganti password mode publik dari halaman Profil.

## Pengujian

```bash
bash tests/smoke.sh            # halaman login HTTP 200, akses anonim /admin/anggota dialihkan
bash tests/smoke.sh http://localhost:3001   # untuk port lain
```

Pengujian dengan akun demo dilakukan lewat peramban, langkahnya ada di [tests/README.md](tests/README.md). Perbandingan keamanan sebelum dan sesudah serta data kinerja awal ada di [docs/](docs/README.md).

## Struktur repositori

```text
.
├── README.md
├── .env.example        nama variabel tanpa nilai asli
├── perpustakaan/       kode aplikasi Next.js (lihat src/README.md untuk peta kode)
│   ├── app/            halaman, layout, server action
│   ├── modules/        access (login, sesi, guard, audit) dan library (katalog, laporan)
│   └── supabase/       sql/ (skema dan seed) dan migrations/ (sesi, batas percobaan, audit)
├── src/                peta kode aplikasi
├── db/                 panduan skema, seed, dan melihat audit log
├── tests/              skrip dan panduan pengujian
├── docs/               perbandingan AAA, data kinerja, laporan PDF dan slide
└── certs/              petunjuk TLS (tanpa kunci privat)
```

## Keterbatasan yang diketahui

- Data peran pada sesi disalin saat login, sehingga perubahan peran atau status akun baru berlaku pada login berikutnya.
- Di luar Vercel, batas percobaan login memakai satu kuota bersama untuk semua pengunjung karena alamat klien tidak tersedia.
- Pencatatan audit hanya mencakup tindakan yang melalui aplikasi, bukan perubahan langsung lewat SQL Editor.
- Belum ada *middleware* global. Pemeriksaan peran dilakukan di halaman dan server action.

## Laporan

Laporan teknis PDF akan disimpan di `docs/` dan ditautkan di sini setelah final.

## Bila ada masalah

- **`Missing Supabase server credentials`**: `.env.local` belum ada, salah folder, atau nama variabel salah. Letakkan di folder `perpustakaan`, lalu restart `npm run dev`.
- **`permission denied for table ...`**: jalankan ulang bagian `grant` di akhir `create_tables.sql`.
- **Login selalu gagal**: pastikan akunnya ada di tabel dan, untuk siswa, `status_keanggotaan = 'aktif'`. Setelah tiga percobaan gagal, tunggu 30 detik.
- **Galat sesi atau batas percobaan**: pastikan migrasi 3 dan 4 sudah dijalankan.
- **Sampul buku tidak muncul**: pastikan bucket `foto_buku` ada. Format JPG, PNG, atau WebP, maksimal 10 MB.