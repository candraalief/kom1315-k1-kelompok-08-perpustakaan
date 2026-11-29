# BAB III DESAIN KEAMANAN

## 3.1 Data at Rest (Data saat Tersimpan)
Perlindungan terhadap data yang tersimpan pada media penyimpanan statis basis data dan berkas peladen:
1. **Hashing Kata Sandi**:
   - Kata sandi akun (Admin dan Siswa) tidak pernah disimpan dalam bentuk teks polos (*plaintext*).
   - Menggunakan fungsi derivasi kunci **Bcrypt** dengan *salt* acak unik per akun dan *cost factor* 10 iterasi. Nilai hash tersimpan pada kolom `admin.password` dan `siswa.password`.
2. **Enkripsi Media Penyimpanan Database (AES-256 Storage)**:
   - Berkas data tabel basis data dienkripsi secara transparan pada lapisan infrastruktur penyimpanan (*storage engine*) Supabase PostgreSQL menggunakan standar enkripsi simetris **AES-256 (Advanced Encryption Standard)**.
3. **Penyimpanan Berkas Sampul Buku**:
   - Berkas unggahan gambar sampul buku disimpan di *Supabase Storage Bucket* (`foto_buku`) dengan mekanisme *signed display URL*, sehingga berkas biner tidak terekspos secara publik tanpa verifikasi.

---

## 3.2 Data in Transit (Data saat Transmisi)
Perlindungan terhadap data yang sedang berpindah melalui jaringan antara peramban klien dan peladen:
1. **Enkripsi Transport Layer Security (HTTPS / TLS 1.3)**:
   - Seluruh pertukaran data (kredensial login, data sesi, form transaksi, dan respon basis data) dienkripsi melalui protokol HTTPS menggunakan TLS versi 1.3, melindungi dari ancaman penyadapan (*Eavesdropping*) dan serangan perantara (*Man-in-the-Middle / MitM*).
2. **Atribut Keamanan Cookie Sesi**:
   - `HttpOnly`: Mencegah skrip jahat di sisi klien (JavaScript/XSS) membaca isi cookie sesi.
   - `SameSite=lax`: Melindungi dari serangan pemalsuan permintaan lintas situs (*Cross-Site Request Forgery / CSRF*).
   - `Secure`: Memastikan cookie hanya ditransmisikan melalui kanal terenkripsi HTTPS pada lingkungan produksi.

---

## 3.3 Key Management (Pengelolaan Kunci)
Tata kelola dan pengamanan kunci rahasia kriptografi:
1. **Pemisahan Kunci dari Repositori Kode**:
   - Seluruh kunci rahasia disimpan dalam variabel lingkungan peladen (*environment variables*) di berkas `.env.local`.
   - Berkas `.env.local` telah dimasukkan ke dalam konfigurasi `.gitignore` untuk mencegah kebocoran kunci ke repositori publik GitHub.
2. **Hierarki Kunci yang Dikelola**:
   - `SESSION_SECRET`: Kunci simetris rahasia dengan entropi tinggi yang digunakan oleh modul kriptografi peladen untuk membubuhkan dan memverifikasi tanda tangan HMAC-SHA256 pada cookie sesi.
   - `SUPABASE_SECRET_KEY / SERVICE_ROLE_KEY`: Kunci akses peladen dengan hak administratif penuh untuk mengeksekusi operasi transaksi aman dan pencatatan audit log dari sisi peladen (*server-side only*).
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Kunci publik terbatas untuk operasi pembacaan yang dibatasi oleh aturan Row Level Security (RLS).

---

## 3.4 Desain Authentication (Autentikasi)
Alur perancangan autentikasi pengguna:
1. **Multi-Identifier Lookup**:
   - Pengguna (Admin atau Siswa) memasukkan kredensial berupa salah satu dari pengenal unik: NIS, NISN, Username, Nama, atau Email, disertai kata sandi.
   - Peladen melakukan kueri pencarian akun yang cocok pada tabel yang bersesuaian (`admin` atau `siswa`).
2. **Verifikasi Hash Kata Sandi**:
   - Peladen menggunakan `bcrypt.compare(passwordInput, storedHashedPassword)` untuk memvalidasi keabsahan kata sandi.
3. **Pemeriksaan Status Keanggotaan**:
   - Untuk akun Siswa, peladen memverifikasi kolom `status_keanggotaan`. Hanya siswa dengan status `'aktif'` yang diizinkan melanjutkan pembuatan sesi. Siswa berstatus `'menunggu_verifikasi'` atau `'nonaktif'` ditolak masuk.
4. **Penerbitan Sesi Terproteksi Tanda Tangan**:
   - Setelah validasi lolos, sistem membentuk objek `SessionUser` (`id`, `role`, `name`, `identifier`).
   - Objek di-encode ke Base64URL, ditandatangani dengan HMAC-SHA256, lalu disimpan pada cookie `perpustakaan_session`.

---

## 3.5 Desain Authorization (Autorisasi)
Desain pembatasan hak akses berbasis peran (*Role-Based Access Control* / RBAC):

### 3.5.1 Matriks Hak Akses (RBAC Matrix)

| Modul / Fitur Sistem | Superadmin (ID: 0) | Admin Biasa | Siswa Aktif | Pengunjung Publik |
| :--- | :---: | :---: | :---: | :---: |
| **Akses Rute Dashboard** | `/admin` | `/admin` | `/siswa` | `/public` |
| **Kelola Akun Admin Lain** | Ya (Penuh) | Tidak | Tidak | Tidak |
| **Katalog Buku: Baca & Cari** | Ya | Ya | Ya | Ya |
| **Katalog Buku: Tambah / Edit / Hapus** | Ya | Ya | Tidak | Tidak |
| **Kelola Eksemplar & Stok** | Ya | Ya | Tidak | Tidak |
| **Approve / Reject Registrasi Siswa**| Ya | Ya | Tidak | Tidak |
| **Checkout Peminjaman Buku** | Ya | Ya | Mandiri (Sendiri) | Tidak |
| **Proses Pengembalian & Denda** | Ya | Ya | Tidak | Tidak |
| **Riwayat Peminjaman Lengkap** | Semua Pengguna | Semua Pengguna | Milik Sendiri | Tidak Ada |
| **Ekspor Laporan (PDF / XLSX)** | Ya | Ya | Tidak | Tidak |
| **Pengisian Absensi Pengunjung** | Ya | Ya | Ya (Siswa) | Ya (Umum) |

### 3.5.2 Arsitektur Pertahanan Berlapis (*Defense in Depth*)
1. **Lapis 1 - Next.js Edge Middleware (`middleware.ts`)**:
   Mencegat setiap permintaan HTTP masuk pada rute `/admin/*`, `/siswa/*`, dan `/public/*` sebelum komponen halaman dirender. Middleware membaca dan memvalidasi tanda tangan sesi. Jika tidak sah atau role tidak sesuai, pengguna langsung dialihkan (*redirect*) seketika.
2. **Lapis 2 - Server Actions & Component Guards (`guards.ts` & `requireAdminAction`)**:
   Setiap fungsi pemanggilan API atau mutasi data di sisi peladen mengevaluasi kembali integritas sesi dan peran pengguna untuk mencegah eksekusi langsung dari pihak luar (*broken direct object references*).

---

## 3.6 Desain Accounting (Akunting / Audit Trail)
Desain pencatatan jejak audit sistem:
1. **Struktur Entitas Audit (`audit_logs`)**:
   - `id_audit`: Pengenal unik baris log (BigSerial).
   - `created_at`: Stempel waktu pencatatan presisi tinggi (UTC).
   - `actor_id`, `actor_role`, `actor_name`: Identitas subjek yang mengeksekusi aksi.
   - `action`: Tipe peristiwa (`LOGIN`, `APPROVE_STUDENT`, `CREATE_BOOK`, `UPDATE_BOOK`, `DELETE_BOOK`, dll).
   - `target_entity`: Nama objek sasaran (`siswa`, `buku`, `transaksi`).
   - `target_id`: ID unik objek yang dimanipulasi.
   - `details`: Metadata detail perubahan data dalam format JSONB.
   - `ip_address`: Alamat IP klien pengeksekusi.
2. **Mekanisme Pencatatan Non-Blocking**:
   - Panggilan `logAuditEvent(...)` dijalankan secara *asynchronous* dan *graceful fail* agar pencatatan audit log tidak memperlambat respon transaksi bisnis utama kepada pengguna.

---

## 3.7 Integrasi Kriptografi
Penerapan kriptografi diintegrasikan secara terpadu ke dalam sistem:
```
+-----------------------------------------------------------------------------+
|                          ALUR INTEGRASI KRIPTOGRAFI                         |
+-----------------------------------------------------------------------------+
|                                                                             |
|  [Client Login] -> Bcrypt.compare(pass, hash)                               |
|                           | (Valid)                                         |
|                           v                                                 |
|  [Session Creation]                                                         |
|     Payload = Base64Url(JSON(sessionUser))                                  |
|     Signature = HMAC-SHA256(Payload, SESSION_SECRET)                        |
|     Cookie Value = Payload + "." + Signature                                |
|                           |                                                 |
|                           v                                                 |
|  [Incoming Request] -> Edge Middleware & Server Guards                      |
|     Split Cookie -> [Payload, Signature]                                    |
|     ExpectedSig = HMAC-SHA256(Payload, SESSION_SECRET)                      |
|     Valid = crypto.timingSafeEqual(Signature, ExpectedSig)                  |
|                           |                                                 |
|               +-----------+-----------+                                     |
|               | (Cocok)               | (Tidak Cocok / Diubah)              |
|               v                       v                                     |
|      Izinkan Akses Rute        Tolak Akses & Hapus Sesi (Redirect Login)    |
|                                                                             |
+-----------------------------------------------------------------------------+
```

---

## 3.8 Alasan Pemilihan Algoritma
1. **Bcrypt (untuk Penyimpanan Kata Sandi)**:
   - *Alasan*: Berbeda dengan algoritma SHA atau MD5 murni yang dirancang untuk komputasi cepat, Bcrypt sengaja dirancang lambat (*adaptive slow hashing*) dengan *work factor*. Karakteristik ini membuat serangan *brute-force* atau serangan berbasis GPU/FPGA menjadi tidak layak secara ekonomis dan waktu komputasi.
2. **HMAC-SHA256 (untuk Penandatanganan Sesi Cookie)**:
   - *Alasan*: Menawarkan rasio keamanan, kecepatan eksekusi, dan efisiensi ukuran payload yang sangat baik. Menghasilkan tanda tangan digital tetap berukuran 256 bit (32 byte / ~43 karakter Base64URL) tanpa menambah beban ukuran transmisi header HTTP secara berlebihan seperti JWT lengkap, namun tetap memberikan jaminan integritas matematis yang kuat.
3. **`crypto.timingSafeEqual` (untuk Pencocokan Tanda Tangan)**:
   - *Alasan*: Meniadakan perbedaan durasi pembandingan string (*constant-time comparison*), sehingga sepenuhnya menutup celah eksploitasi serangan saluran samping berbasis waktu (*Side-Channel Timing Attacks*).

---

## 3.9 Skema Basis Data dan Row Level Security (RLS)
Struktur skema relasional tabel sistem di Supabase PostgreSQL dirancang untuk mendukung integritas referensial dan keamanan data:
1. **Tabel Inti**:
   - `admin`: Menyimpan akun administratif, kredensial hash kata sandi, dan status superadmin.
   - `siswa`: Menyimpan identitas siswa, NIS, NISN, status keanggotaan (`aktif`, `menunggu_verifikasi`, `nonaktif`), dan password hash.
   - `buku` & `katalog_copy`: Menyimpan metadata koleksi buku dan nomor eksemplar fisik beserta statusnya (`tersedia`, `dipinjam`, `rusak`, `dikeluarkan`).
   - `transaksi` & `transaksi_detail`: Menyimpan relasi sirkulasi peminjaman dengan penegakan transaksi atomik via PostgreSQL RPC (`checkout_peminjaman.sql`).
   - `absensi`: Menyimpan kehadiran harian pengunjung perpustakaan.
   - `audit_logs`: Tabel khusus pencatatan jejak audit (Akunting AAA) dengan indeks pencarian teroptimasi pada kolom `action`, `actor_role`, dan `created_at`.
2. **Row Level Security (RLS)**:
   - Akses mutasi langsung dari peramban klien dibatasi secara ketat; seluruh mutasi data sensitif diwajibkan melewati Next.js Server Actions yang dieksekusi menggunakan kunci peladen (*Server Service Role*) setelah melalui verifikasi identitas dan peran pengguna secara komprehensif.
