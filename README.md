# Sistem Informasi Perpustakaan SMAN 10 Bogor

**Penerapan Modul AAA pada Sistem Informasi Perpustakaan Sekolah**

Aplikasi web untuk mengelola perpustakaan SMAN 10 Bogor: katalog buku, peminjaman dan pengembalian, absensi pengunjung, keanggotaan siswa, sampai laporan yang bisa diunduh dalam bentuk PDF atau Excel. Fokus tugas ini adalah penerapan modul AAA (Authentication, Authorization, Accounting) di dalam sistem tersebut.

Dikerjakan oleh **Kelompok 8, kelas K1** untuk mata kuliah **Keamanan Informasi**. Aplikasi dasarnya berasal dari proyek RPL 2026 (repo `Kel2-Project-RPL-2026`).

## Penerapan AAA

| Komponen | Penerapan di sistem | File utama |
|---|---|---|
| Authentication | Login admin dan siswa dengan password yang di-hash bcrypt. Siswa hanya bisa masuk kalau akunnya sudah diverifikasi admin (`status_keanggotaan = aktif`). Mode publik dilindungi password tersendiri. Cookie HttpOnly berisi token acak. Server memeriksa hash SHA-256 token dan masa berlaku 8 jam. Login akun, login publik, dan pendaftaran masing-masing dibatasi tiga percobaan dengan jeda 30 detik setelah percobaan ketiga. | `modules/access/lib/database-auth.ts`, `modules/access/lib/session.ts`, `app/actions/auth.ts` |
| Authorization | Pembatasan akses berdasarkan peran (admin, siswa, publik) di setiap halaman lewat `requireRole`. Pengelolaan akun admin hanya untuk superadmin (`id_admin = 0`). Siswa dan publik hanya melihat katalog dalam mode baca, dan data peminjam disamarkan untuk mereka. | `modules/access/lib/guards.ts`, `modules/access/lib/admin-profile.ts` |
| Accounting | Setiap transaksi peminjaman mencatat siswa, admin yang memproses, waktu pinjam, jatuh tempo, dan waktu kembali. Absensi mencatat kunjungan siswa dan pengunjung umum. Semua bisa direkap lewat menu Laporan (PDF/Excel). | `supabase/sql/create_tables.sql`, `modules/library/lib/reports.ts`, `app/actions/attendance.ts` |

## Teknologi

- Next.js 16 (App Router + Server Actions), React 19, TypeScript
- Tailwind CSS 4
- Supabase (PostgreSQL + Storage untuk cover buku)
- bcryptjs untuk hash password

## Siapa yang bisa pakai apa

| Peran | Bisa apa saja |
|---|---|
| Admin (petugas) | Kelola buku dan eksemplar, genre, anggota, proses peminjaman dan pengembalian, lihat absensi, unduh laporan, kelola akun admin |
| Siswa | Lihat katalog, cek peminjaman aktif dan riwayat, absen kunjungan, ubah profil |
| Publik | Lihat katalog dan isi absensi pengunjung umum (mode ini dipakai di komputer kiosk perpustakaan) |

Siswa yang baru daftar lewat halaman signup statusnya `menunggu_verifikasi`. Mereka belum bisa login sampai admin menyetujui di menu Anggota.

## Yang perlu disiapkan

- Node.js 20.9 atau lebih baru (disarankan versi LTS terbaru)
- npm (ikut terpasang bersama Node.js)
- Git
- Akun [Supabase](https://supabase.com) (paket gratis cukup)

## Instalasi

### 1. Clone repo

```bash
git clone https://github.com/candraalief/Kel2-Project-RPL-2026.git
cd Kel2-Project-RPL-2026/perpustakaan
```

Semua perintah berikutnya dijalankan dari folder `perpustakaan`.

### 2. Install dependency

```bash
npm install
```

### 3. Siapkan database di Supabase

1. Buat project baru di Supabase.
2. Buka **SQL Editor**, lalu jalankan file SQL ini **sesuai urutan**:
   1. `supabase/sql/create_tables.sql` (semua tabel, enum, trigger, grant, dan bucket `foto_buku`)
   2. `supabase/sql/checkout_peminjaman.sql` (fungsi checkout peminjaman)
3. File `supabase/sql/add_nis_to_siswa.sql` hanya perlu dijalankan kalau tabel `siswa` kamu dibuat dari versi lama dan belum punya kolom `nis`. Database baru dari `create_tables.sql` tidak perlu.
4. Isi akun demo, lihat bagian [Akun demo](#akun-demo) di bawah.

Opsional: `supabase/sql/inject_demo_presentasi.sql` mengisi data contoh (buku, genre, transaksi, absensi) supaya tampilan tidak kosong saat presentasi. Script ini aman dijalankan berulang, dan hanya menyentuh data dengan ID 9100 sampai 9199.

### 4. Buat file `.env.local`

Di dalam folder `perpustakaan`, buat file bernama `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_xxx
SUPABASE_SECRET_KEY=sb_secret_xxx
```

Nilainya ada di Supabase: **Project Settings > API Keys** (URL ada di **Project Settings > Data API**).

`SUPABASE_SECRET_KEY` itu kunci server dengan akses penuh. Jangan di-commit, jangan dibagikan di grup, dan jangan diberi awalan `NEXT_PUBLIC_`. Kalau kamu pakai key lama, nama variabel `SUPABASE_SERVICE_ROLE_KEY` juga dibaca oleh aplikasi.

## Menjalankan aplikasi

Mode development:

```bash
npm run dev
```

Buka http://localhost:3000.

Mode production (build dulu, baru start):

```bash
npm run build
npm run start
```

Cek lint:

```bash
npm run lint
```

## Akun demo

| Peran | Username | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Siswa | `siswadummy` | `siswa123` |
| Publik | (tidak pakai username) | `publik` |

Cara masuk:

- **Admin dan siswa**: login lewat form di halaman utama (`/`). Satu form dipakai untuk keduanya, sistem yang menentukan perannya dari akun.
- **Publik**: klik tombol **Masuk sebagai publik** di bawah form login, lalu isi password saja.

Akun-akun ini tidak otomatis ada setelah menjalankan `create_tables.sql`. Kalau database kamu masih kosong, jalankan SQL berikut di Supabase SQL Editor. Hash password dibuat langsung oleh PostgreSQL (`pgcrypto`) dan kompatibel dengan bcryptjs yang dipakai aplikasi.

```sql
-- Admin. id_admin = 0 artinya superadmin (bisa kelola akun admin lain).
insert into public.admin (id_admin, nama, username, email, password)
values (0, 'Admin Perpustakaan', 'admin', 'admin@example.com',
        crypt('admin123', gen_salt('bf', 10)))
on conflict (id_admin) do update set password = excluded.password;

-- Siswa dummy, langsung aktif.
insert into public.siswa
  (nama, nis, nisn, username, email, password, kelas, tahun_masuk,
   nomor_whatsapp, status_keanggotaan)
values
  ('Siswa Dummy', '1001', '0012345678', 'siswadummy', 'siswadummy@example.com',
   crypt('siswa123', gen_salt('bf', 10)), 'XI IPA 1', 2024,
   '081234567890', 'aktif')
on conflict (nisn) do update
  set password = excluded.password, status_keanggotaan = 'aktif';

-- Password mode publik.
insert into public.public_session_settings (id, password_hash)
values (1, crypt('publik', gen_salt('bf', 10)))
on conflict (id) do update set password_hash = excluded.password_hash;
```

Catatan:

- Username disimpan huruf kecil. Saat login, input username diubah ke huruf kecil dulu sebelum dicocokkan.
- Admin juga bisa login pakai email atau nama. Siswa bisa pakai NIS, NISN, nama, username, atau email.
- Password mode publik bisa diganti dari halaman Profil admin. Kalau tabel `public_session_settings` kosong, aplikasi memakai password bawaan `public`.
- Akun dari `inject_demo_presentasi.sql` (`demo_admin`, `demo_siswa`, dan lainnya, semuanya berpassword `demo12345`) terpisah dari tabel di atas. Pakai salah satu saja supaya tidak bingung.
- **Ganti semua password ini kalau aplikasi dipasang di server sungguhan.**

## Alur pakai singkat

**Meminjam buku**
1. Admin login, buka **Buku**, lalu tambahkan buku ke keranjang.
2. Buka keranjang, pilih siswa, isi batas waktu pengembalian (tanggal, jam, menit), lalu checkout.
3. Siswa bisa melihat pinjamannya di menu **Peminjaman**.

**Mengembalikan buku**
1. Admin buka **Pengembalian** dan pilih transaksinya.
2. Isi kondisi tiap buku: baik, rusak, atau hilang. Status eksemplar ikut berubah.
3. Keterlambatan dihitung dari batas waktu sampai jam dan menit.

**Absensi**
- Siswa absen dari akunnya sendiri, maksimal sekali per hari.
- Pengunjung umum absen lewat mode publik dan mengisi instansi asal.
- Admin melihat rekapnya di menu **Absensi**.

**Laporan**
- Menu **Laporan** punya tiga jenis: peminjaman, koleksi buku, dan absensi.
- Pilih periode (bulanan, tahunan, atau semua) lalu unduh sebagai PDF atau Excel.

## Mode kiosk (opsional)

Untuk komputer Windows di perpustakaan, ada launcher Chrome layar penuh di folder `kiosk/`. Cara pakainya ada di [`kiosk/README.md`](kiosk/README.md). Keluar dari mode kiosk dengan `Alt + F4`.

## Struktur folder

```text
perpustakaan/
├── app/
│   ├── actions/        server action: auth, catalog, transactions, attendance
│   ├── admin/          halaman admin
│   ├── siswa/          halaman siswa
│   ├── public/         halaman mode publik
│   ├── login/ signup/ lupa-password/
│   └── page.tsx        halaman login utama
├── modules/
│   ├── access/         login, session, guard role, anggota, profil admin
│   ├── library/        katalog, peminjaman, absensi, laporan (PDF/Excel)
│   └── shared/         komponen umum
├── store/              state keranjang peminjaman
├── lib/                client Supabase
├── supabase/sql/       skema dan data demo
├── kiosk/              launcher kiosk Windows
└── public/             logo dan gambar
```

Dokumentasi fitur yang lebih detail ada di [`perpustakaan/README.md`](perpustakaan/README.md) dan [`perpustakaan/README_ADMIN_KATALOG.md`](perpustakaan/README_ADMIN_KATALOG.md).

## Kalau ada masalah

**`Missing Supabase server credentials`**
File `.env.local` belum ada, salah folder, atau nama variabelnya salah. Letakkan di folder `perpustakaan` (sejajar dengan `package.json`), lalu restart `npm run dev`. Next.js hanya membaca `.env.local` saat start.

**`permission denied for table ...`**
Grant untuk `service_role` belum jalan. Jalankan ulang bagian `grant` di bagian bawah `create_tables.sql`.

**Login admin atau siswa selalu gagal**
Cek akunnya benar-benar ada di tabel (`select username, nama from public.admin;`). Untuk siswa, pastikan `status_keanggotaan = 'aktif'`.

**Login publik bilang password tidak sesuai**
Coba `publik`, lalu `public` (password bawaan kalau tabel `public_session_settings` kosong).

**Cover buku tidak muncul**
Pastikan bucket `foto_buku` ada (dibuat otomatis oleh `create_tables.sql`). Bucket boleh private, aplikasi membuat signed URL sendiri. Format yang diterima: JPG, PNG, WebP, maksimal 10 MB.

**Error aneh setelah ganti branch atau update dependency**
Hapus folder `.next`, lalu jalankan `npm run dev` lagi. Kalau belum beres, hapus `node_modules` dan `npm install` ulang.

## Catatan untuk developer

- Next.js yang dipakai versi baru dan ada perubahan dibanding versi lama. Baca dokumentasi di `node_modules/next/dist/docs/` sebelum mengubah routing atau konvensi file.
- Session disimpan di cookie `perpustakaan_session`. Isinya saat ini hanya di-encode base64 dan belum ditandatangani, jadi secara teori cookie bisa dipalsukan. Ini keterbatasan yang diketahui, dan perbaikannya (session bertanda tangan HMAC/JWT atau library auth) menjadi bahan pengembangan lanjutan.
- Audit mencatat autentikasi, perubahan akun dan password, katalog dan eksemplar, transaksi, serta absensi. Lihat [panduan migrasi dan pemeriksaan log](db/README.md).
- Beberapa loader data masih punya fallback ke nama tabel lama (`genres`, `book_copies`, dan sebagainya). Database baru dari `create_tables.sql` tidak butuh itu, tapi kodenya belum dibersihkan.

## Tim

Kelompok 8, K1, Keamanan Informasi.

| Nama | NIM |
|---|---|
| Candra Agung Alief Prasetyo | M0403241006 |
| Muhammad Wafi Robbani | M0403241013 |
| Lazarus Prima Promuditha | M0403241005 |
| Naufal Indra Rizky | M0403241171 |