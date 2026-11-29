# Pengujian

Jalankan aplikasi lokal mengikuti [panduan setup](../README.md#menjalankan-dari-nol), lalu jalankan dari root repo.

```sh
bash tests/smoke.sh
```

Skrip memakai curl untuk memeriksa bahwa halaman login mengembalikan HTTP 200 dan akses anonim ke `/admin/anggota` dialihkan ke login admin. Untuk port lain, berikan base URL pengembangan sebagai argumen pertama.

Pengujian dengan akun dummy dilakukan melalui browser pada proyek uji.

1. Masuk dengan `demo_admin` dan buka `/admin/anggota`. Daftar anggota harus terbuka.
2. Masuk dengan `demo_siswa` di sesi browser terpisah dan buka rute yang sama. Server harus mengalihkan siswa ke halaman siswa.
3. Logout, lalu buka ulang rute yang memerlukan sesi. Server harus meminta akses melalui halaman login.

[Data pengukuran sebelum perubahan AAA](../docs/baseline-aaa-kinerja.csv) dan [metode pengukuran](../docs/baseline-aaa.md#pengukuran-kinerja-awal) tersedia di `docs/`. Catat SHA commit, skenario, hasil aktual, dan bukti yang telah disamarkan saat melakukan uji ulang.
