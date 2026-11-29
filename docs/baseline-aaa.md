# Perbandingan keamanan AAA — Perpustakaan SMAN 10 Bogor

Perbandingan ini menggunakan commit awal `3af21c7` dan versi dengan perbaikan AAA pada commit `07cb27f`. Bukti perilaku berasal dari pengujian lokal dengan akun dan data dummy.

| Pilar | Sebelum | Sesudah dan bukti |
| --- | --- | --- |
| **Authentication — sesi** | Cookie berisi data pengguna yang dikodekan dengan Base64URL. Server membaca identitas dan peran tanpa verifikasi integritas. | Cookie HttpOnly berisi token acak 256-bit. Server memeriksa hash SHA-256 token di Supabase, membatasi sesi hingga delapan jam, dan mencabut sesi saat logout. Pada uji lokal, admin dan siswa berhasil login, sesi dicabut saat logout, dan sesi kedaluwarsa ditolak. |
| **Authentication — batas percobaan** | Form login dan pendaftaran belum memiliki batas percobaan di server. | Login akun, login publik, dan pendaftaran punya kuota terpisah. Uji login akun dan pendaftaran menunjukkan sisa dua, lalu satu percobaan, lalu jeda 30 detik. Server menolak percobaan keempat. Login dapat dicoba kembali setelah jeda. |
| **Authorization — akses menurut peran** | Pemeriksaan peran sudah ada pada halaman admin. Pemeriksaan ini bergantung pada identitas dari cookie Base64URL. | Pemeriksaan peran kini menggunakan identitas sesi yang ditemukan di server. Pada uji `/admin/anggota`, admin dapat membuka halaman, siswa dialihkan ke `/siswa`, dan pengunjung tanpa sesi diarahkan ke login admin. |
| **Accounting — audit aplikasi** | Transaksi dan absensi sudah memiliki catatan operasional. Tabel audit aktivitas aplikasi belum tersedia. | Audit mencatat autentikasi, perubahan akun dan password, katalog dan eksemplar, peminjaman, pengembalian, serta absensi. Uji browser lokal menghasilkan log untuk login gagal dan berhasil, persetujuan siswa, penambahan buku, peminjaman, pengembalian, logout, dan absensi publik. |

Password siswa sudah di-hash dengan bcrypt pada versi awal. Audit menyimpan waktu, kejadian, serta ID dan peran ketika identitas aktor terverifikasi. Hak akses tabel diaudit di Supabase lokal. Peran aplikasi anonim dan terautentikasi tidak mendapat akses tabel. Kredensial server hanya mendapat izin menambah baris. Jika penulisan audit gagal, server mencatat kegagalannya dan alur utama tetap berjalan.

## Bukti untuk demo dan laporan

1. **Authentication.** Tunjukkan login akun dummy dan hash bcrypt di database. Lakukan tiga percobaan login gagal, lalu tunjukkan hitung mundur 30 detik.
2. **Authorization.** Buka `/admin/anggota` sebagai admin, lalu buka URL yang sama sebagai siswa untuk menunjukkan pengalihan oleh server.
3. **Accounting.** Tambah satu buku dummy, pinjamkan, lalu proses pengembaliannya. Tunjukkan tiga entri hasilnya melalui [query audit](../db/README.md#melihat-audit-log).

[Data pengukuran kinerja versi awal](baseline-aaa-kinerja.csv) mencatat dua skenario HTTP lokal. Rata-rata waktu respons halaman login adalah 5,57 ms, sedangkan pengalihan anonim dari `/admin` adalah 5,35 ms. Angka ini adalah baseline. Pengukuran versi sesudah masih perlu dilakukan dengan skenario dan lingkungan yang sama untuk menghitung dampak kinerja.
