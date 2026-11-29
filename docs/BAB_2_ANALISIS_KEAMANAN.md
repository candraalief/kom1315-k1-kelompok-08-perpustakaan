# BAB II ANALISIS KEAMANAN

## 2.1 Aset yang Dilindungi
Dalam Sistem Informasi Perpustakaan (SIPUS), aset sistem informasi diklasifikasikan ke dalam beberapa kategori penting berdasarkan nilai dan tingkat sensitivitasnya:

1. **Kredensial dan Data Identitas Pengguna (*User Credentials & PII*)**
   - Kata sandi akun (Admin dan Siswa) yang tersimpan di basis data.
   - Data Pribadi Siswa (*Personally Identifiable Information* / PII) seperti Nomor Induk Siswa (NIS), NISN, nama lengkap, kelas, alamat email, serta nomor WhatsApp/telepon yang digunakan untuk verifikasi.
2. **Token dan Data Sesi Autentikasi (*Session Integrity*)**
   - Cookie sesi (`perpustakaan_session`) yang menyimpan status login, identitas pengguna, dan *role* (Admin, Siswa, Publik). Integritas token ini merupakan aset kritis untuk mencegah pembajakan hak akses.
3. **Integritas Inventaris dan Sirkulasi Perpustakaan (*Library Assets & Transaction Records*)**
   - Katalog buku, metadata koleksi, dan ketersediaan nomor eksemplar fisik.
   - Catatan transaksi peminjaman aktif, batas jatuh tempo pengembalian, status denda, serta catatan buku rusak atau hilang.
4. **Catatan Jejak Audit (*Audit Trail & Accountability Logs*)**
   - Catatan historis peristiwa sistem pada tabel `audit_logs` dan data absensi pengunjung perpustakaan, yang berfungsi sebagai alat pembuktian nir-penolakan (*non-repudiation*).

---

## 2.2 Threat Modelling (Pemodelan Ancaman)
Pemodelan ancaman pada Sistem Informasi Perpustakaan (SIPUS) dianalisis secara terstruktur menggunakan metodologi STRIDE (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, dan Elevation of Privilege) untuk mengidentifikasi seluruh potensi vektor serangan terhadap arsitektur sistem:

1. **Spoofing (Penyamaran Identitas)**  
   Ancaman penyamaran identitas terjadi ketika penyerang berupaya mengklaim identitas pengguna sah lain tanpa hak otorisasi. Pada sistem ini, penyerang dapat mencoba melakukan tebakan kredensial atau serangan kamus (*dictionary attack*) terhadap akun Admin atau akun Siswa yang memiliki nomor identifikasi (NIS/NISN) yang mudah ditebak. Jika penyerang berhasil login menyamar sebagai pengguna sah, penyerang dapat mengakses informasi pribadi pengguna tersebut atau menyalahgunakan hak peminjaman buku perpustakaan atas nama korban.

2. **Tampering (Manipulasi Data dan Token Sesi)**  
   Ancaman manipulasi data berfokus pada pengubahan data yang sedang transit atau data yang tersimpan pada sisi klien secara tidak sah. Vektor serangan paling kritis pada sistem web ini adalah manipulasi terhadap cookie sesi autentikasi (*session tampering*). Tanpa adanya mekanisme tanda tangan kriptografi yang mengikat, penyerang yang memiliki akun siswa dapat mengubah muatan payload cookie pada peramban mereka secara mandiri, misalnya mengubah peran pengguna dari status siswa menjadi peran admin, sehingga sistem dapat terkecoh saat membaca kembali status peran tersebut.

3. **Repudiation (Penyangkalan Tindakan)**  
   Ancaman penyangkalan muncul saat pengguna atau staf administratif melakukan aksi tertentu di dalam sistem namun di kemudian hari menyangkal telah melakukannya karena ketiadaan bukti audit yang mengikat. Sebagai contoh, seorang petugas perpustakaan dapat secara tidak sengaja atau sengaja menghapus arsip buku penting, atau seorang siswa menolak klaim keterlambatan pengembalian buku. Tanpa sistem pencatatan log aktivitas yang mencatat identitas pelaku dan stempel waktu secara akurat, sistem kehilangan kemampuan akuntabilitas dan prinsip nir-penolakan (*non-repudiation*).

4. **Information Disclosure (Kebocoran Informasi Sensitif)**  
   Ancaman pengungkapan informasi terjadi apabila data rahasia atau data sensitif sistem dapat dilihat oleh pihak yang tidak berwenang. Pada konteks perpustakaan sekolah, ancaman ini mencakup kebocoran data pribadi siswa seperti nomor kontak WhatsApp dan riwayat peminjaman buku kepada publik atau siswa lain. Selain itu, jika informasi transaksi peminjaman pada modul katalog tidak disanitasi dengan benar, pengguna umum dapat melihat nama peminjam beserta jadwal transaksi siswa lain yang seharusnya bersifat privat.

5. **Denial of Service (Penyangkalan Layanan)**  
   Ancaman penyangkalan layanan bertujuan untuk membuat sistem perpustakaan menjadi tidak responsif atau tidak dapat diakses sama sekali oleh pengguna yang berhak. Vektor serangan ini dapat berupa pengiriman beban permintaan login secara masif dan berulang-ulang (*brute-force request flooding*) untuk menguras sumber daya komputasi peladen, atau pemanggilan fungsi pencarian katalog yang kompleks tanpa adanya pembatasan dan optimasi indeks basis data, sehingga menyebabkan utilisasi CPU dan memori peladen melonjak drastis.

6. **Elevation of Privilege (Eskalasi Hak Istimewa)**  
   Ancaman eskalasi hak istimewa terjadi ketika seorang pengguna yang hanya memiliki hak akses terbatas berhasil memperoleh wewenang dan hak istimewa yang lebih tinggi di luar izin yang seharusnya. Pada sistem perpustakaan, skenario ini dapat terjadi apabila seorang siswa mampu mengeksekusi langsung fungsi mutasi data di sisi peladen (*server actions*) yang seharusnya khusus untuk admin, seperti menyetujui pendaftaran akunnya sendiri tanpa verifikasi pustakawan, mereset kata sandi akun lain, atau mengubah status koleksi buku perpustakaan.

---

## 2.3 Kebutuhan Keamanan
Berdasarkan hasil analisis aset kritis dan pemodelan ancaman yang telah diidentifikasi, dirumuskan spesifikasi kebutuhan keamanan sistem yang komprehensif dengan mengintegrasikan pilar CIA Triad (*Confidentiality, Integrity, Availability*) dan arsitektur AAA (*Authentication, Authorization, Accounting*):

Kebutuhan kerahasiaan (*Confidentiality*) menuntut agar seluruh informasi sensitif, khususnya kata sandi pengguna, tidak pernah tersimpan maupun ditransmisikan dalam bentuk teks polos (*plaintext*). Sistem mewajibkan penerapan fungsi *one-way cryptographic hashing* yang kuat disertai penambahan *salt* unik sebelum disimpan ke dalam basis data. Selain itu, token sesi yang dikirimkan ke peramban pengguna wajib diproteksi menggunakan atribut keamanan cookie modern seperti `HttpOnly`, `SameSite`, dan kanal transmisi aman untuk mencegah pencurian sesi melalui skrip jahat (*Cross-Site Scripting*). Kerahasiaan data juga mencakup privasi informasi pribadi siswa, di mana riwayat peminjaman dan identitas peminjam pada modul katalog buku harus disanitasi sehingga hanya petugas perpustakaan yang memiliki wewenang untuk melihat detail peminjam secara lengkap.

Kebutuhan integritas (*Integrity*) berfokus pada jaminan bahwa data dan status otorisasi tidak dapat dimanipulasi atau diubah secara sepihak oleh pihak yang tidak sah. Dalam hal ini, sistem membutuhkan mekanisme tanda tangan digital (*cryptographic digital signature*) berbasis HMAC pada cookie sesi, sehingga peladen dapat secara instan mendeteksi dan menolak setiap upaya manipulasi muatan token (*payload tampering*). Dari sisi integritas data sirkulasi, seluruh proses peminjaman dan pengembalian buku harus dieksekusi dalam mekanisme transaksi basis data yang atomik (*ACID transactions*) untuk mencegah anomali data stok eksemplar buku akibat kondisi persaingan akses (*race condition*).

Kebutuhan ketersediaan (*Availability*) memastikan bahwa layanan sistem informasi perpustakaan dapat terus beroperasi secara andal dan dapat diakses oleh pengguna yang sah kapan pun dibutuhkan. Kebutuhan ini mencakup penyediaan infrastruktur basis data berbasis *cloud serverless* berkinerja tinggi, penerapan penanganan galat yang aman (*graceful error handling*) agar kegagalan kueri tidak menghentikan seluruh aplikasi, serta optimalisasi algoritma kriptografi yang efisien agar proses verifikasi keamanan tidak membebani memori maupun waktu komputasi peladen.

Kebutuhan autentikasi (*Authentication*) mensyaratkan adanya proses verifikasi identitas yang ketat dan fleksibel bagi seluruh entitas pengguna. Sistem harus mampu mengenali multi-pengenal login (seperti NIS, NISN, nama pengguna, atau email) yang dipadukan dengan pencocokan kata sandi yang valid. Selain itu, sistem memerlukan mekanisme kontrol status keanggotaan, di mana akun siswa yang baru mendaftar mandiri harus ditempatkan dalam status menunggu verifikasi dan secara otomatis dicegah untuk masuk ke dalam sistem hingga memperoleh persetujuan resmi dari staf perpustakaan.

Kebutuhan autorisasi (*Authorization*) menuntut penegakan kontrol akses berbasis peran (*Role-Based Access Control* / RBAC) yang tegas untuk membatasi hak akses antara Admin, Siswa, dan Pengunjung Publik. Proteksi autorisasi tidak boleh hanya bergantung pada pembatasan antarmuka pengguna, melainkan wajib ditegakkan secara terpusat di lapisan terdepan melalui *edge middleware* dan diverifikasi kembali pada setiap fungsi logika di sisi peladen (*server actions*) guna mencegah akses langsung ke fungsi-fungsi administratif.

Kebutuhan akuntabilitas atau akunting (*Accountability*) mewajibkan sistem untuk merekam jejak audit (*audit trail*) secara otomatis terhadap setiap tindakan penting yang terjadi. Log audit ini harus mendokumentasikan stempel waktu yang presisi, identitas dan peran pengguna pengeksekusi, jenis tindakan yang dilakukan, entitas data yang menjadi target, serta metadata perubahan. Rekaman ini sangat krusial untuk memenuhi prinsip nir-penolakan (*non-repudiation*), sehingga segala bentuk perubahan data buku, status anggota, maupun transaksi peminjaman dapat dipertanggungjawabkan dan ditelusuri riwayatnya dengan jelas.

---

## 2.4 Risiko dan Kerentanan Awal
Sebelum dilakukan perancangan dan implementasi arsitektur keamanan AAA, evaluasi menyeluruh terhadap kode sumber awal repositori menunjukkan adanya sejumlah celah keamanan dan kerentanan kritis yang berisiko tinggi terhadap operasional sistem:

Kerentanan paling berbahaya yang ditemukan berada pada mekanisme pengelolaan sesi pengguna (*Session Tampering and Privilege Escalation*). Pada implementasi awalnya, token sesi pengguna hanya disandikan (*encoded*) menggunakan format Base64URL biasa tanpa dibubuhi tanda tangan kriptografis maupun kunci rahasia (*secret key*). Hal ini menimbulkan risiko eskalasi hak akses yang sangat masif, di mana pengguna yang masuk sebagai siswa biasa dapat dengan mudah membuka alat pengembang peramban (*browser developer tools*), mendekode nilai cookie sesi, mengubah atribut peran dari status siswa menjadi admin, lalu mengodekannya kembali. Akibat ketiadaan validasi tanda tangan, peladen akan mempercayai data sesi yang telah dimanipulasi tersebut dan memberikan hak akses penuh sebagai pengelola perpustakaan kepada siswa tersebut.

Kerentanan berikutnya adalah ketiadaan lapisan pengamanan rute global terpusat (*Missing Global Edge Security*). Pada kode awal, perlindungan rute halaman hanya diterapkan secara parsial di dalam masing-masing komponen tampilan menggunakan fungsi penjaga lokal. Kondisi ini menimbulkan risiko kelalaian arsitektur yang tinggi (*Broken Object Level Authorization*), di mana apabila pengembang menambahkan halaman rute baru di masa mendatang dan lupa menyematkan fungsi pengecekan hak akses di halaman tersebut, rute administratif tersebut akan terbuka bebas dan dapat diakses langsung oleh publik tanpa proses otentikasi.

Selain itu, sistem awal memiliki kelemahan mendasar pada aspek akuntabilitas karena tidak tersedianya modul jejak audit administratif (*Lack of Accounting / Audit Trail*). Sistem hanya berfokus pada pencatatan transaksi peminjaman buku fisik dan formulir kehadiran buku tamu, tanpa menyediakan tabel riwayat yang merekam aksi-aksi administratif staf. Kondisi ini membuka celah penyangkalan (*loss of non-repudiation*), di mana apabila terjadi insiden penghapusan katalog buku secara tidak sah, perubahan data profil siswa, persetujuan anggota yang mencurigakan, atau pengaturan ulang kata sandi akun, pihak sekolah tidak memiliki sarana untuk mengidentifikasi akun admin mana yang mengeksekusi tindakan tersebut beserta rincian waktunya.

Kerentanan terakhir berkaitan dengan potensi serangan saluran samping berbasis waktu (*Side-Channel Timing Attacks*). Pada implementasi awal atau pendekatan komparasi token konvensional, pencocokan string umumnya dilakukan menggunakan operator kesamaan standar yang memiliki sifat keluar lebih awal (*early exit*) saat menemukan karakter pertama yang tidak cocok. Perbedaan waktu eksekusi dalam fraksi nanodetik ini secara teoritis dapat dimanfaatkan oleh penyerang tingkat lanjut untuk menganalisis durasi respon peladen dan merekonstruksi karakter tanda tangan token yang valid, sehingga sistem membutuhkan mekanisme pembandingan berbasis waktu konstan (*constant-time comparison*) yang kebal terhadap analisis variasi waktu.
