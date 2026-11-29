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
4. Setelah alamat dikonfirmasi, siswa dapat meminta reset tanpa login melalui **Lupa password** dengan email atau username terdaftar. Sistem memberi respons yang sama untuk akun yang cocok maupun yang tidak cocok.
   Perubahan alamat menghapus konfirmasi dan perlu diperiksa ulang oleh admin.

Tautan berlaku 15 menit dan hanya bisa dipakai sekali. Reset berhasil mengubah hash
password, mencabut sesi lama, dan mencatat peristiwa audit.
