#!/usr/bin/env bash
set -euo pipefail

base_url="${1:-http://localhost:3000}"
base_url="${base_url%/}"
login_status="$(curl --silent --show-error --max-time 20 --output /dev/null \
  --write-out '%{http_code}' "$base_url/")"
if [[ "$login_status" != 200 ]]; then
  echo "FAIL: halaman login mengembalikan HTTP $login_status" >&2
  exit 1
fi

admin_response="$(curl --silent --show-error --max-time 20 --output /dev/null \
  --write-out '%{http_code} %{redirect_url}' "$base_url/admin/anggota")"
if [[ "$admin_response" != "307 $base_url/login/admin" ]]; then
  echo "FAIL: respons akses anonim ke halaman admin: $admin_response" >&2
  exit 1
fi

echo "PASS: halaman login HTTP 200, akses anonim ke halaman admin dialihkan"
