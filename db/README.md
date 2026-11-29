# Skema dan data dummy

Untuk Supabase baru, jalankan file berikut secara berurutan melalui **SQL Editor**. Gunakan proyek uji khusus untuk seed demo.

1. [create_tables.sql](../perpustakaan/supabase/sql/create_tables.sql) membuat skema utama, termasuk penyimpanan sampul bila skema Storage tersedia.
2. [checkout_peminjaman.sql](../perpustakaan/supabase/sql/checkout_peminjaman.sql) memasang fungsi transaksi peminjaman.
3. [20261129000000_app_sessions.sql](../perpustakaan/supabase/migrations/20261129000000_app_sessions.sql) membuat tabel sesi dan fungsi rotasi. Terapkan sekali pada database tujuan.
4. [20261129000001_auth_attempt_limits.sql](../perpustakaan/supabase/migrations/20261129000001_auth_attempt_limits.sql) memasang batas percobaan login dan pendaftaran. Terapkan sebelum menjalankan versi baru.
5. [20261129000002_audit_logs.sql](../perpustakaan/supabase/migrations/20261129000002_audit_logs.sql) membuat log Accounting.
6. [20261129000003_expand_audit_logs.sql](../perpustakaan/supabase/migrations/20261129000003_expand_audit_logs.sql) menambah cakupan log dan mempertahankan entri lama.
7. [20261129000004_student_password_reset.sql](../perpustakaan/supabase/migrations/20261129000004_student_password_reset.sql) memasang pemulihan password melalui email.
8. [inject_demo_presentasi.sql](../perpustakaan/supabase/sql/inject_demo_presentasi.sql) mengisi akun, buku, dan transaksi dummy untuk pengujian serta demo.

## Akun demo

Gunakan nama akun berikut dengan password dummy yang tercantum di komentar bagian atas file seed.

| Username | Peran atau status |
| --- | --- |
| `superadmin` | Pengelola akun admin pada database demo baru |
| `demo_admin` | Admin perpustakaan |
| `demo_siswa` | Siswa aktif |
| `demo_pending` | Siswa menunggu verifikasi |

Mode publik dibuka lewat tombol akses publik. Lihat [konfigurasi akses publik](../perpustakaan/modules/access/lib/public-session-settings.ts) untuk perilaku password awal pada database demo.

## Melihat audit log

Lewat SQL Editor Supabase, jalankan:

```sql
select created_at, event, channel, actor_role, actor_id,
       target_type, target_id, target_student_id, metrics
from public.audit_logs
order by created_at desc, id desc
limit 30;
```

Audit mencakup autentikasi, registrasi dan kelola akun, perubahan password, katalog dan
eksemplar, peminjaman dan pengembalian, serta absensi. Untuk demo, gunakan data dummy dan
tunjukkan misalnya login, perubahan buku, dan pencatatan absensi. Kolom target menunjukkan
objek yang diproses. Jika tersedia, kolom metrics menyimpan jumlah eksemplar, termasuk rusak
dan hilang pada pengembalian.

Aktor hanya diisi bila identitasnya terverifikasi. Absensi lewat kios mencatat kanal publik
dan ID siswa yang dipilih jika ada. Log mengecualikan password, cookie, email, IP, dan catatan
bebas. Percobaan yang dihentikan rate limiter tidak menuju verifikasi kredensial.
Jika penulisan log gagal, server melaporkan kegagalan dan tetap menyelesaikan alur utama.
Audit mencakup tindakan yang melalui aplikasi. Perubahan langsung lewat SQL Editor tidak
memicu pencatatan ini.

## Reset password melalui email

1. Terapkan migrasi reset password sebelum menerbitkan versi aplikasi ini.
2. Pada environment server Vercel, isi `EmailSMTP_USER` dengan alamat Gmail pengirim
   dan `EmailSMTP_KEY` dengan App Password Gmail. Untuk domain khusus, atur
   `APP_URL` ke origin HTTPS aplikasi. Jika kosong, server memakai domain produksi Vercel.
3. Di **Admin → Anggota**, pilih akun aktif, buka **Reset password**, lalu konfirmasi
   kepemilikan alamat email setelah memeriksa identitas siswa. Klik **Kirim tautan**.
4. Setelah alamat dikonfirmasi, siswa juga dapat meminta reset melalui **Lupa password**.
   Perubahan alamat menghapus konfirmasi dan perlu diperiksa ulang oleh admin.

Tautan berlaku 15 menit dan hanya bisa dipakai sekali. Reset berhasil mengubah hash
password, mencabut sesi lama, dan mencatat peristiwa audit.

## Enkripsi nomor kontak

Aplikasi menyimpan nomor WhatsApp siswa dan nomor telepon admin dengan AES-256-GCM. Server memakai
nonce acak per penulisan dan memverifikasi tag autentikasi ketika membaca.
Kunci induk server diturunkan melalui HKDF-SHA256 memakai nama lengkap kolom.
Kolom tambahan dapat memakai helper yang sama dengan nama kolom berbeda
untuk menghasilkan kunci turunan tersendiri.
Admin dan siswa tetap melihat nomor sesuai hak akses aplikasi. Pencarian angka pada daftar anggota juga memeriksa nomor telepon di server.

1. Buat kunci 32 byte dengan `openssl rand -hex 32`. Simpan nilainya sebagai
   `DATA_ENCRYPTION_KEY` pada environment server Vercel. Simpan salinan
   kunci di penyimpanan rahasia yang aman untuk pemulihan data.
2. Terapkan [migrasi WhatsApp](../perpustakaan/supabase/migrations/20261130000000_encrypt_legacy_whatsapp.sql)
   jika belum terpasang, dan [migrasi telepon admin](../perpustakaan/supabase/migrations/20261130000001_encrypt_legacy_admin_telephone.sql)
   melalui SQL Editor. Lalu deploy versi aplikasi ini.
3. Di aplikasi yang sudah ter-deploy, masuk sebagai superadmin dan buka **Admin → Profil → Konversi nomor lama**.
   Centang konfirmasi, lalu klik **Konversi nomor lama**. Server menggunakan kunci dan
   kredensial yang sudah terpasang di Vercel. Biarkan halaman terbuka sampai proses selesai.

   Untuk pengembangan lokal, ada juga perintah berikut dari `perpustakaan/`.
   Environment lokal harus berisi URL Supabase tujuan, kredensial server, dan kunci yang sama
   dengan deployment.

   ```bash
   node --env-file=.env.local scripts/encrypt-legacy-contact-data.mjs
   ```

   Jalankan kembali bila skrip melaporkan perubahan bersamaan. Skrip
   mencocokkan nilai lama sebelum menyimpan sehingga pembaruan terbaru dapat
   dipertahankan. Untuk database demo yang di-seed langsung lewat SQL,
   jalankan backfill juga setelah seed.

Periksa jumlah nomor yang masih perlu dikonversi dengan SQL berikut.

```sql
select count(*) as nomor_belum_terenkripsi
from public.siswa
where nomor_whatsapp is not null
  and nomor_whatsapp not like 'wa:v1:%';
```

Untuk demo, lihat ciphertext berawalan `wa:v1:` untuk satu akun dummy di
Supabase, lalu buka profil akun yang sama melalui aplikasi. Versi aplikasi
yang lebih lama akan menampilkan ciphertext setelah backfill.

Telepon admin yang terenkripsi berawalan `enc:v1:`. Kolom telepon admin bisa bernama `nomor_telephone` atau `nomor_telepon`, bergantung pada skema yang terpasang.
