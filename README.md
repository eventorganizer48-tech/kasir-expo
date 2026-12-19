# Sidogiri Expo POS

## Menjalankan
1. Isi `config.js` dengan Supabase Project URL dan anon/publishable key.
2. Jalankan migration `sidogiri_expo_pos_migration_001.sql` di Supabase SQL Editor.
3. Atur Email Auth di Supabase. Jika konfirmasi email diaktifkan, kasir harus mengonfirmasi email sebelum masuk.
4. Buka `index.html` melalui browser.

## Login dan pendaftaran
- Login menggunakan email dan password.
- Pendaftaran dari halaman login membuat akun dengan peran `cashier` melalui trigger `handle_new_user()` dari migration.
- Form pendaftaran tidak menyediakan pilihan admin.
- Akun admin pertama harus dipromosikan melalui bootstrap SQL yang ada di migration.

## Catatan
Login dan pembuatan akun memakai Supabase Auth. Modul produk, stok, transaksi, dan laporan pada prototype ini masih memakai data lokal di browser dan belum tersinkron ke database. Jangan gunakan untuk transaksi operasional nyata sebelum modul POS juga dihubungkan ke tabel/RPC Supabase dengan RLS.
Jangan pernah menaruh Supabase `service_role` key di frontend.
