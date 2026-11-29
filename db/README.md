# Skema dan data dummy

Untuk Supabase baru, jalankan file berikut secara berurutan melalui **SQL Editor**. Gunakan proyek uji khusus untuk seed demo.

1. [create_tables.sql](../perpustakaan/supabase/sql/create_tables.sql) membuat skema utama, termasuk penyimpanan sampul bila skema Storage tersedia.
2. [checkout_peminjaman.sql](../perpustakaan/supabase/sql/checkout_peminjaman.sql) memasang fungsi transaksi peminjaman.
3. [20261129000000_app_sessions.sql](../perpustakaan/supabase/migrations/20261129000000_app_sessions.sql) membuat tabel sesi dan fungsi rotasi. Terapkan sekali pada database tujuan.
4. [inject_demo_presentasi.sql](../perpustakaan/supabase/sql/inject_demo_presentasi.sql) mengisi akun, buku, dan transaksi dummy untuk pengujian serta demo.

## Akun demo

Gunakan nama akun berikut dengan password dummy yang tercantum di komentar bagian atas file seed.

| Username | Peran atau status |
| --- | --- |
| `superadmin` | Pengelola akun admin pada database demo baru |
| `demo_admin` | Admin perpustakaan |
| `demo_siswa` | Siswa aktif |
| `demo_pending` | Siswa menunggu verifikasi |

Mode publik dibuka lewat tombol akses publik. Lihat [konfigurasi akses publik](../perpustakaan/modules/access/lib/public-session-settings.ts) untuk perilaku password awal pada database demo.
