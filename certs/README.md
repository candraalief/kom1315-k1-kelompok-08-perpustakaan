# Sertifikat dan TLS

Untuk demo pada Vercel, buka URL aplikasi dengan HTTPS, lalu periksa informasi koneksi dan sertifikat melalui browser. Catat nama domain, penerbit, dan masa berlaku sertifikat tanpa menyertakan kredensial.

Untuk HTTPS pengembangan lokal, buat sertifikat self-signed dengan OpenSSL di direktori sementara di luar repo. Jalankan dari root repo.

```sh
tls_dir="$(mktemp -d)"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 \
  -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost' \
  -keyout "$tls_dir/localhost.key" -out "$tls_dir/localhost.crt"
cd perpustakaan
npm run dev -- --hostname localhost --experimental-https \
  --experimental-https-key "$tls_dir/localhost.key" \
  --experimental-https-cert "$tls_dir/localhost.crt"
```

Untuk memeriksa TLS lokal dari terminal lain, gunakan OpenSSL dengan sertifikat lokal sebagai CA. Simpan private key di luar Git.

```sh
openssl s_client -connect localhost:3000 -servername localhost \
  -verify_hostname localhost -verify_return_error -CAfile /path/ke/localhost.crt </dev/null
```
