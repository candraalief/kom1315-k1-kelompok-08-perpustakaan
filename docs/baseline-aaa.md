# Kondisi awal AAA — Sistem Informasi Perpustakaan SMAN 10 Bogor

**Tanggal pencatatan:** 29 November 2026 (WIB). **Versi sebelum perubahan:** `candraalief/Kel2-Project-RPL-2026`, commit `3af21c7c7d1adaf96d47b19d1936b97ad16d9169`. Pemeriksaan menggunakan salinan kerja yang bersih sebelum dokumen ini ditambahkan. Seluruh jalur kode di bawah relatif terhadap `perpustakaan/`. Versi sesudah perubahan dan hasil uji ulang masih menunggu implementasi.

Aplikasi memakai Next.js, Server Actions, PostgreSQL melalui Supabase, dan tiga peran aplikasi (admin, siswa, publik). Registrasi siswa sudah menggunakan bcrypt dengan salt dan faktor biaya 10. Login memverifikasi hash dan memeriksa status aktif siswa. Karena itu, titik awal proyek adalah memperkuat kontrol yang sudah ada. Aset yang dinilai meliputi identitas dan sesi pengguna, data pribadi siswa, kewenangan pengelolaan akun, serta integritas absensi dan inventaris.

## Bukti perilaku awal

Pada pengujian lokal dengan basis data demo saat setup, login admin dan siswa berhasil membuka dasbor masing-masing. Katalog admin memuat buku demo *Dasar-Dasar Pemrograman Web*. Permintaan anonim ke katalog publik menghasilkan HTTP 307. Pada pengukuran produksi lokal tanggal pencatatan, halaman login menghasilkan HTTP 200 dan permintaan anonim ke `/admin` menghasilkan HTTP 307 menuju `/login/admin`. Penolakan rute ini menunjukkan adanya pemeriksaan akses pada alur tersebut. Pengujian lintas peran, konfigurasi Supabase produksi, TLS Vercel, dan log penyedia layanan belum dinilai.

## Matriks sebelum dan sesudah

Dua puluh butir berikut mengikuti urutan daftar usulan tim. Kolom tengah mencatat hasil pembacaan kode. Kolom terakhir adalah kriteria untuk uji ulang, bukan hasil implementasi. Gunakan akun dan data dummy untuk pembuktian.

| ID | Kondisi sebelum dan bukti kode | Bukti yang dibandingkan sesudah |
|---|---|---|
| A1 Integritas sesi | `modules/access/lib/session.ts` menyimpan identitas dan peran sebagai JSON berformat Base64URL. Pembaca memeriksa sebagian bentuk data tanpa memverifikasi integritasnya. Cookie memakai HttpOnly, SameSite=Lax, dan Secure pada mode produksi. | Identitas yang diterima server dapat diautentikasi. Sesi yang integritasnya gagal ditolak. |
| A2 Pencabutan sesi | Pada file yang sama, logout menghapus cookie dari browser. Max-Age delapan jam berada di cookie. Pembaca sesi tidak memeriksa waktu kedaluwarsa atau status pencabutan di server. | Server menolak sesi yang sudah dicabut atau kedaluwarsa. |
| A3 Status akun | `modules/access/lib/database-auth.ts` memeriksa siswa aktif saat login. `modules/access/lib/guards.ts` membaca peran dari sesi tanpa mengecek ulang status akun. Dampak pada tiap fitur bergantung pada pemeriksaan lanjutan. | Sesi siswa yang dinonaktifkan kehilangan akses sesuai kebijakan. |
| A4 Batas login | Pada `loginFromHome` di `app/actions/auth.ts` tidak ditemukan pembatas percobaan gagal pada lapisan aplikasi. Konfigurasi pembatas di infrastruktur belum diperiksa. | Batas yang disepakati dan pemulihan akses tercatat dalam uji terkontrol. |
| A5 Pemilihan akun | Pencarian nama di `database-auth.ts` menggunakan pencocokan pola dan memilih satu hasil. Nama ambigu atau input berpola dapat memengaruhi pemilihan akun. Verifikasi password tetap dilakukan. Registrasi baru juga mengecek duplikasi nama. | Identifier unik memilih akun yang tepat. Input ambigu menghasilkan respons konsisten. |
| A6 Kebijakan password | `modules/access/lib/student-registration.ts` memeriksa panjang minimal delapan dan konfirmasi. Pemeriksaan password umum tidak ditemukan. Reset siswa juga memeriksa panjang minimal. | Contoh dummy yang masuk daftar password umum ditolak. Kebijakan konsisten pada pendaftaran dan penggantian. |
| B1 Halaman publik | Klaim bahwa fallback pengguna otomatis membuka halaman perlu dikoreksi. `app/public/layout.tsx` memanggil `requirePublicSession()` untuk turunan rute. Saat setup, browser anonim diarahkan dari katalog ke halaman masuk. Aksi server dinilai terpisah. | Catat status, tujuan pengalihan, serta data yang diterima klien pada halaman publik dan absensi untuk setiap peran. |
| B2 Superadmin | `isSuperAdmin` di `app/actions/auth.ts` mensyaratkan peran admin dan ID 0. Seed demo menyediakan akun khusus. Hak kelola admin bergantung pada ID tetap dan keandalan identitas sesi. | Matriks izin membedakan admin biasa dan pengelola akun admin dengan bukti keputusan akses. |
| B3 Profil siswa | `updateOwnSiswaProfile` membatasi operasi dengan ID dari sesi. Jaminan kepemilikan bergantung pada integritas sesi di A1. Perubahan profil lintas akun belum diuji. | Pembaruan profil dummy hanya memengaruhi akun pemilik yang terautentikasi. |
| B4 Absensi kios | `submitPublicAttendance` di `app/actions/attendance.ts` menerima pilihan siswa dan mengecek record siswa. Pada aksi tersebut tidak ditemukan bukti bahwa pengisi adalah siswa yang dipilih. | Absensi yang diatribusikan kepada siswa memiliki bukti identitas atau otorisasi petugas. |
| B5 Data pribadi di kios | `getStudentNameSuggestions` di `modules/library/lib/data.ts` mengambil hingga 250 record berisi ID, nama, NIS, NISN, dan kelas. `app/public/absensi/page.tsx` meneruskannya ke formulir klien. Ini menunjukkan paparan ke klien kios. Cakupan akses anonim terhadap data respons belum diukur. | Catat nama kolom dan jumlah record yang diterima klien dummy. Identitas yang tidak diperlukan tidak ikut terkirim. |
| B6 Kebijakan baris database | `supabase/sql/create_tables.sql` secara eksplisit mengaktifkan RLS untuk `public_session_settings` dan memberi hak akses tabel kepada `service_role`. Akses efektif peran anonim bergantung pada grant, kebijakan, dan konfigurasi database yang terpasang. | Simpan hasil inspeksi grant, status RLS dan kebijakan per tabel pada database uji, lalu cocokkan dengan matriks akses. |
| B7 Cakupan pemeriksaan rute | Pemeriksaan admin/siswa tersebar di halaman melalui `requireRole`. Layout publik memiliki guard bersama. Tidak ditemukan middleware/proxy global. Hal itu sendiri tidak membuktikan rute tertentu terbuka. | Tiap rute privat dan aksi sensitif memiliki hasil uji untuk anonim, peran yang berhak, dan peran lain. |
| C1 Riwayat autentikasi | Pada alur login/logout dan skema aplikasi tidak ditemukan riwayat peristiwa autentikasi yang menghubungkan waktu, hasil, dan aktor bila diketahui. | Login berhasil, gagal, dan logout menghasilkan catatan yang dapat dikorelasikan tanpa menyimpan rahasia. |
| C2 Tindakan admin | Aksi persetujuan, penolakan, penonaktifan, dan penghapusan di `app/actions/auth.ts` mengubah data. Riwayat khusus aktor, sasaran, waktu, dan hasil tidak ditemukan pada alur tersebut. | Satu tindakan admin terhadap akun dummy dapat ditelusuri dari awal sampai hasilnya. |
| C3 Perubahan password | Pada alur penggantian, reset, dan pengosongan di `app/actions/auth.ts` tidak ditemukan log peristiwa atau notifikasi ke pemilik akun. | Perubahan dapat ditelusuri dan pemilik menerima pemberitahuan sesuai desain. |
| C4 Inventaris | Skema transaksi menyimpan ID admin peminjaman. Pada `app/actions/transactions.ts` dan `app/actions/catalog.ts` tidak ditemukan riwayat khusus yang mengatribusikan setiap perubahan kondisi eksemplar ke pelakunya. | Perubahan kondisi satu eksemplar dummy mencatat kondisi awal/akhir, pelaku, waktu, dan alasan. |
| D1 Pemulihan akun | `clearSiswaPassword` dapat mengosongkan hash. Untuk siswa aktif, `resetSiswaPassword` memeriksa password lama hanya jika hash masih ada. Pada cabang hash kosong tidak ditemukan verifikasi independen atas pemilik. | Reset memerlukan bukti kepemilikan yang terbatas masa berlaku dan hanya dapat dipakai sekali. |
| D2 Pesan tentang akun | Reset membedakan akun tidak ditemukan dan belum aktif. Registrasi membedakan kolom yang sudah dipakai. Pesan tersebut mengungkap informasi tentang keberadaan atau status akun. | Bandingkan respons publik untuk kondisi akun dummy yang berbeda dan informasi diagnostik yang tersedia bagi petugas. |
| D3 Penyalahgunaan registrasi | Registrasi memeriksa kelengkapan, kesamaan password dan duplikasi. Pada alur server tidak ditemukan pembatas frekuensi, verifikasi bot, atau pemeriksaan format kuat untuk kontak. Dampak volumetrik belum diuji. | Format kontak dan kontrol penyalahgunaan diuji dengan kasus terbatas. Registrasi sah tetap menghasilkan status menunggu verifikasi. |

## Pengukuran kinerja awal

**Tabel 1.** Rata-rata lima kelompok pengukuran pada server lokal mode produksi. Data per kelompok ada di [baseline-aaa-kinerja.csv](baseline-aaa-kinerja.csv).

| Permintaan tanpa sesi | HTTP | Waktu hingga byte pertama (ms) | Waktu respons total (ms) | Ukuran body (byte) | CPU Next.js (% satu inti) | RSS Next.js (MiB) |
|---|---:|---:|---:|---:|---:|---:|
| Halaman login, GET / | 200 | 5,19 | 5,57 | 15.346 | 62,75 | 128,04 |
| Guard admin, GET /admin | 307 | 5,09 | 5,35 | 6.674 | 51,08 | 162,48 |

**Metode uji ulang.** Gunakan Linux x86-64, Node.js 24.22.3, Next.js 16.2.4, kuota 4 CPU dan batas memori 32 GiB. Jalankan build produksi dengan `npm run start -- --hostname 127.0.0.1 --port 3427`. Ukur rute dalam urutan tabel. Untuk setiap rute lakukan lima permintaan pemanasan, lalu lima kelompok berisi masing-masing 20 permintaan berurutan. Gunakan proses curl baru per permintaan melalui loopback, tanpa cookie, tanpa mengikuti pengalihan, dengan `Accept-Encoding: identity`. Catat `time_starttransfer`, `time_total`, dan `size_download`. Per kelompok, bagi selisih waktu CPU pengguna dan sistem proses Next.js dari `/proc/PID/stat` dengan durasi riil kelompok, lalu kalikan 100. Ambil VmRSS dari `/proc/PID/status` di akhir kelompok. Rata-ratakan lima kelompok untuk setiap rute.

TTFB di sini adalah waktu sampai byte pertama pada loopback. Angka ini belum mengukur latensi internet, pengiriman formulir login, biaya query Supabase, atau biaya penulisan audit. Ukuran body mencakup respons HTTP untuk satu permintaan dan mengecualikan header serta aset halaman. RSS adalah ukuran proses bersama pada urutan uji tersebut. Setelah implementasi, ulangi metode yang sama, catat SHA versi baru, nilai sesudah, selisih, dan perubahan perilaku. Untuk membandingkan beban autentikasi atau penulisan audit, ambil pengukuran tambahan pada kedua versi dengan data dummy dan skenario transaksi yang identik.

## Pemakaian untuk laporan PBL

Matriks dapat dirujuk pada Bab 2 untuk risiko awal dan Bab 5 untuk pembuktian perubahan. Pada Lampiran B, catat ID skenario, versi, peran dummy, hasil yang diharapkan, hasil aktual, serta bukti yang telah disamarkan. Untuk data at rest, TLS, dan pengelolaan kunci, bukti konfigurasi terpasang masih perlu dikumpulkan tersendiri. Jangan masukkan nilai cookie, token, password, maupun identitas siswa asli.

**Sumber:** checkout pada commit di atas, catatan pengujian setup lokal, pengukuran HTTP lokal, daftar usulan tim dalam *Pasted text.txt*, dan *2026 - Ketentuan Presentasi Akhir PBL.pdf*, khususnya Bab 2 dan Bab 5 pada ketentuan laporan.
