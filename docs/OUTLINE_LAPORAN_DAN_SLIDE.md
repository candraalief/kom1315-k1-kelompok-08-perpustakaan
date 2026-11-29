# RANCANGAN LENGKAP LAPORAN DAN SLIDE PRESENTASI PROJEK RPL
**Mata Kuliah**: Rekayasa Perangkat Lunak / Keamanan Sistem Informasi  
**Topik Utama**: Implementasi Arsitektur Keamanan AAA (Authentication, Authorization, Accounting) & Kriptografi  
**Studi Kasus**: Sistem Informasi Manajemen Perpustakaan Sekolah Terintegrasi (SMAN 10 Bogor)

---

## 1. IDENTITAS & INFORMASI PROYEK

- **Judul Proyek**:  
  *"Penerapan Arsitektur Keamanan AAA (Authentication, Authorization, Accounting) Berbasis HMAC-SHA256, RBAC Middleware, dan Audit Logging pada Sistem Informasi Perpustakaan Digital"*
- **Nama Sistem**: **SIPUS SMAN 10 Bogor (Sistem Informasi Perpustakaan Terintegrasi)**
- **Kelompok**: Kelompok 2 - Rekayasa Perangkat Lunak 2026
- **Tautan Repositori GitHub**: [https://github.com/candraalief/Kel2-Project-RPL-2026](https://github.com/candraalief/Kel2-Project-RPL-2026)
- **Teknologi Utama**: Next.js 16 (App Router), React 19, TypeScript, Supabase PostgreSQL, Node.js Crypto, Bcryptjs, Tailwind CSS.

---

## 2. PEMETAAN 13 SLIDE PRESENTASI & DETAIL KONTEN

| No. Slide | Judul Slide | Poin-Poin Utama / Konten yang Harus Ditampilkan |
| :--- | :--- | :--- |
| **Slide 1** | **Judul Proyek & Identitas Tim** | - Judul lengkap sistem.<br>- Nama & NIM seluruh anggota Kelompok 2.<br>- Nama Dosen Pengampu & Asisten Praktikum.<br>- Link Repositori GitHub (`candraalief/Kel2-Project-RPL-2026`).<br>- Logo Institusi (IPB University). |
| **Slide 2** | **Latar Belakang & Masalah Keamanan** | - **Latar Belakang**: Digitalisasi perpustakaan mengelola data sensitif (identitas siswa, nomor WhatsApp, riwayat sirkulasi, inventaris buku).<br>- **Masalah Keamanan Riil**: Celah pemalsuan cookie sesi (*Session Tampering*), eskalasi hak akses (*Privilege Escalation*), ketiadaan rekaman jejak digital (*Audit Trail*), dan risiko kebocoran kredensial.<br>- **Dampak Jika Tanpa AAA**: Siswa dapat menyamar sebagai Admin, mengubah data peminjaman, menghapus katalog, atau merusak data tanpa bisa dilacak pelakunya (*loss of non-repudiation*). |
| **Slide 3** | **Gambaran Umum Sistem & Aktor** | - **Aktor Sistem**: Admin/Superadmin (Pengelola penuh), Siswa (Peminjam terdaftar aktif), dan Pengunjung Umum/Publik (Mode baca & absensi).<br>- **Fitur Utama**: Multi-role portal, Approval pendaftaran siswa baru, Katalog interaktif & status eksemplar, Sirkulasi peminjaman-pengembalian atomik (PostgreSQL RPC), Absensi digital, Laporan otomatis (PDF/XLSX).<br>- **Arsitektur Sistem**: Arsitektur Fullstack Next.js App Router terhubung ke Managed PostgreSQL (Supabase) via Server Actions dan Next.js Edge Middleware. |
| **Slide 4** | **Threat Modeling (STRIDE Analysis)** | - **Aset yang Dilindungi**: Kredensial pengguna, token sesi autentikasi, integritas data katalog/eksemplar, riwayat transaksi peminjaman, serta log audit aktivitas.<br>- **Pemetaan Ancaman**: <br>  * *Spoofing*: Penyerang memalsukan identitas siswa/admin.<br>  * *Tampering*: Memodifikasi payload cookie session di browser (`role: siswa` diubah jadi `admin`).<br>  * *Repudiation*: Admin/User menolak telah menghapus atau mengubah data buku/transaksi.<br>  * *Elevation of Privilege*: Siswa mengakses rute `/admin` tanpa hak akses sah. |
| **Slide 5** | **Analisis Kebutuhan Keamanan (CIA + AAA)** | - **Confidentiality**: Password dienkripsi satu arah dengan Bcryptjs + salt; data sesi dilindungi flag `HttpOnly` & `SameSite=lax`.<br>- **Integrity**: Integritas cookie dijamin dengan HMAC-SHA256 digital signature; integritas transaksi diproteksi PostgreSQL Database Constraints & Transactions.<br>- **Availability**: Proteksi error handling graceful, arsitektur cloud serverless Supabase berkapasitas tinggi.<br>- **Authentication**: Validasi identitas berlapis (NISN/Username/Email + Hash Password matching).<br>- **Authorization**: Strict Role-Based Access Control (RBAC) di layer network & server actions.<br>- **Accountability**: Catatan riwayat pada tabel `audit_logs` untuk memenuhi prinsip akuntabilitas non-repudiation. |
| **Slide 6** | **Desain Keamanan & Kriptografi** | - **Data at Rest**: Enkripsi password menggunakan Bcrypt (Blowfish-based cipher); enkripsi penyimpanan tabel database via Supabase AES-256 Storage Engine.<br>- **Data in Transit**: Komunikasi client-server terenkripsi penuh melalui HTTPS / TLS 1.3.<br>- **Key Management**: Pengelolaan secret key (`SESSION_SECRET`, `SUPABASE_SECRET_KEY`) melalui Environment Variables (`.env.local`) yang di-exclude dari Git repository.<br>- **Diagram Keamanan**: Tampilkan diagram alur: Client Request -> Edge Middleware -> HMAC Verifier -> Server Actions / Database Controller -> Audit Logger. |
| **Slide 7** | **Implementasi: Authentication (A1)** | - **Multi-Identifier Login**: Fleksibilitas identifikasi akun siswa (NIS, NISN, Email, Username).<br>- **Password Hashing & Salting**: Penggunaan `bcryptjs` dengan cost factor 10, mencegah serangan Rainbow Table dan dictionary attack.<br>- **Verifikasi Status Keanggotaan**: Akun siswa berstatus `menunggu_verifikasi` atau `nonaktif` otomatis ditolak masuk sistem meskipun password cocok. |
| **Slide 8** | **Implementasi: Authorization (A2)** | - **Role-Based Access Control (RBAC)**: Pemisahan hak istimewa antara Admin, Siswa, dan Publik.<br>- **Edge Middleware (`middleware.ts`)**: Pencegatan rute global (`/admin/*`, `/siswa/*`, `/public/*`) di layer proxy sebelum resource atau data halaman dirender.<br>- **Server Action Guards (`guards.ts` & `requireAdminAction`)**: Validasi lapis kedua (Defense in Depth) untuk mencegah akses langsung via Remote Procedure Call (RPC) / server actions. |
| **Slide 9** | **Implementasi: Accounting & Audit Log (A3)** | - **Sistem Audit Trail (`audit_logs`)**: Tabel riwayat terindeks untuk mencatat setiap peristiwa penting.<br>- **Atribut Log yang Direkam**: Waktu kejadian (UTC/WIB), ID & Nama Aktor, Peran (Role), Tipe Aksi (`LOGIN`, `APPROVE_STUDENT`, `CREATE_BOOK`, dll), Target Entitas & Target ID, Metadata perubahan (JSONB), serta Alamat IP.<br>- **Pencatatan Riwayat Sirkulasi & Absensi**: Pelacakan buku keluar-masuk, denda keterlambatan, buku rusak/hilang, dan log kehadiran harian. |
| **Slide 10** | **Implementasi Kriptografi & Signature** | - **HMAC-SHA256 Signed Cookies**: Struktur token `<payload>.<signature>`. Penandatanganan menggunakan algoritma Keyed-Hash Message Authentication Code (HMAC) dengan fungsi hash SHA-256.<br>- **Timing-Safe Equality**: Penggunaan `crypto.timingSafeEqual` untuk mencegah serangan *Side-Channel Timing Attacks* saat pencocokan signature.<br>- **Bcrypt Hash**: Mekanisme key derivation function lambat yang tahan terhadap brute-force GPU hardware. |
| **Slide 11** | **Hasil Pengujian Sistem (Testing)** | - **Functional Testing**: Pengujian seluruh use case utama (Login, Registrasi, Peminjaman buku, Approval siswa, Absensi). Status: 100% Pass.<br>- **Security Testing**: <br>  * *Tampering Test*: Pengujian injeksi manipulasi role pada payload cookie session. Hasil: Ditandai tidak valid dan ditolak seketika (`tests/aaa-auth.test.mjs`).<br>  * *Unauthorized Route Test*: Akses siswa ke URL `/admin`. Hasil: Otomatis dialihkan ke `/siswa`.<br>- **Integration Testing**: Interaksi Server Action dengan stored procedure checkout PostgreSQL atomik. |
| **Slide 12** | **Analisis Kinerja Keamanan (Before vs After)** | - **Response Time & Latency**: Penambahan overhead verifikasi signature HMAC sangat minim (< 1.5 milidetik) berdasarkan hasil benchmark Node.js test runner.<br>- **Ukuran Data Transmisi (Payload Size)**: Penambahan signature Base64URL hanya menambah ~43 bytes pada header HTTP cookie (sangat efisien dibandingkan JWT konvensional berukuran besar).<br>- **Penggunaan CPU & Memori**: Operasi SHA-256 berjalan pada tingkat microsecond; resource footprint tetap ringan dan optimal pada server. |
| **Slide 13** | **Kesimpulan, Saran & Pembagian Tugas** | - **Pencapaian Tujuan**: Berhasil mengimplementasikan pilar lengkap AAA dan kriptografi modern pada sistem perpustakaan.<br>- **Keterbatasan Sistem**: Sistem audit log saat ini masih bergantung pada logging aplikasi, belum ada visualisasi dashboard audit khusus untuk superadmin.<br>- **Rencana Pengembangan**: Penambahan Multi-Factor Authentication (MFA / TOTP) dan notifikasi WhatsApp/Email saat login dari perangkat baru.<br>- **Matriks Kontribusi Anggota**: Rincian pembagian tugas antar anggota (Desain UI, Backend & DB, Keamanan AAA & Kriptografi, Pengujian & Laporan). |

---

## 3. STRUKTUR LENGKAP OUTLINE DOKUMEN LAPORAN (PDF)

Gunakan struktur daftar isi berikut untuk menyusun dokumen laporan akhir di folder `docs/Laporan_Kelompok_2_AAA_RPL_2026.pdf`:

```text
HALAMAN JUDUL (COVER)
LEMBAR PENGESAHAN
KATA PENGANTAR
DAFTAR ISI
DAFTAR TABEL
DAFTAR GAMBAR

BAB I: PENDAHULUAN
  1.1 Latar Belakang Masalah
  1.2 Rumusan Masalah
  1.3 Tujuan Pengembangan Sistem
  1.4 Batasan Masalah
  1.5 Manfaat Proyek

BAB II: TINJAUAN PUSTAKA & TEORI DASAR
  2.1 Konsep Rekayasa Perangkat Lunak Berorientasi Keamanan
  2.2 Arsitektur Keamanan AAA (Authentication, Authorization, Accounting)
  2.3 Konsep Kriptografi (Hash, Salt, HMAC-SHA256, Bcrypt, Digital Signature)
  2.4 Prinsip CIA Triad (Confidentiality, Integrity, Availability)
  2.5 Role-Based Access Control (RBAC)
  2.6 Teknologi Pengembangan (Next.js 16, Supabase PostgreSQL, Node.js Crypto)

BAB III: ANALISIS DAN PERANCANGAN SISTEM
  3.1 Gambaran Umum Sistem Perpustakaan SMAN 10 Bogor
  3.2 Analisis Kebutuhan Fungsional dan Non-Fungsional
  3.3 Pemodelan Ancaman (Threat Modeling & STRIDE Matrix)
  3.4 Desain Keamanan Sistem (Data at Rest, Data in Transit, Key Management)
  3.5 Perancangan Basis Data dan Skema Keamanan (ERD & Skema Tabel audit_logs)
  3.6 Perancangan Arsitektur Aliran Autentikasi dan Otorisasi (Flowchart & Sequence Diagram)

BAB IV: IMPLEMENTASI SISTEM DAN ARSITEKTUR AAA
  4.1 Lingkungan Pengembangan dan Instalasi
  4.2 Implementasi Autentikasi (Authentication)
      4.2.1 Multi-Role & Multi-Identifier Login
      4.2.2 Password Hashing dengan Salt (Bcrypt)
      4.2.3 HMAC-SHA256 Cryptographic Signed Session Cookies
  4.3 Implementasi Autorisasi (Authorization)
      4.3.1 Matriks Hak Akses Pengguna (RBAC Matrix)
      4.3.2 Next.js Global Edge Middleware RBAC Protection
      4.3.3 Server Actions Guards & Defense in Depth
  4.4 Implementasi Akunting (Accounting)
      4.4.1 Perancangan Skema Audit Trail (audit_logs)
      4.4.2 Pencatatan Log Aktivitas Administratif & Transaksional
      4.4.3 Rekapitulasi Laporan Audit (Ekspor PDF & Excel)
  4.5 Aspek Kriptografi dan Proteksi Kredensial

BAB V: HASIL PENGUJIAN DAN EVALUASI KINERJA
  5.1 Rencana dan Metodologi Pengujian
  5.2 Pengujian Fungsional (Functional Testing / Black-Box)
  5.3 Pengujian Keamanan (Security Testing: Session Tampering & Privilege Escalation)
  5.4 Pengujian Integrasi (Integration Testing)
  5.5 Analisis Kinerja Sistem (Komparasi Latensi, Ukuran Payload, dan Konsumsi Sumber Daya)

BAB VI: PENUTUP
  6.1 Kesimpulan
  6.2 Keterbatasan Sistem
  6.3 Saran dan Rencana Pengembangan Lanjutan
  6.4 Pembagian Peran dan Kontribusi Anggota Kelompok

DAFTAR PUSTAKA
LAMPIRAN
  - Lampiran 1: Kode Program Utama Kriptografi & Middleware
  - Lampiran 2: Hasil Tangkapan Layar Pengujian Keamanan
  - Lampiran 3: Log Riwayat Perubahan Proyek (perubahan.txt)
```

---

## 4. MATRIKS PERAN & KONTRIBUSI ANGGOTA (REKOMENDASI)

| Nama Anggota | Peran / Jabatan | Fokus Kontribusi Teknis |
| :--- | :--- | :--- |
| **Candra Alief** | Lead Fullstack Developer | Inisialisasi arsitektur Next.js, integrasi Supabase PostgreSQL, pengembangan katalog buku dan modul sirkulasi peminjaman. |
| **Naufal Indra Rizky** | Security & Backend Engineer | Perancangan & implementasi arsitektur AAA, mekanisme HMAC cookie signing, edge middleware RBAC, skema audit logging, pengujian keamanan, dan dokumentasi repositori. |
| *(Anggota 3)* | Database & Frontend Specialist | Desain skema basis data, implementasi UI form anggota & absensi, pengujian functional black-box. |
| *(Anggota 4)* | QA & Technical Writer | Penyusunan laporan resmi (PDF), pembuatan slide presentasi, benchmark performa, dan validasi checklist dosen. |
