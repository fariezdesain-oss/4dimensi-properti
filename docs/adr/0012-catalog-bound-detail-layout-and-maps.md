# ADR 0012: Gaya Detail Perumahan & Kontrol Google Maps Terpisah per Link Katalog Publik

- **Status:** Diterima
- **Tanggal:** 2026-12-24

## Konteks

Pada modal **Buat / Ubah Link Katalog Publik**, sales sebelumnya hanya dapat memilih gaya etalase katalog (`public_catalog_shares.layout_id`), sementara tampilan detail perumahan yang dibuka dari katalog mengikuti preferensi global perumahan dan status Google Maps selalu terkunci di server. Sales membutuhkan kemampuan mengatur gaya detail perumahan (Gaya A sampai F) serta kontrol buka/kunci Google Maps khusus per link katalog tanpa mencampur atau mengubah link publik detail perumahan mandiri (`/publik/[shareId]`).

## Keputusan

1. **Kolom Mandiri pada `public_catalog_shares`:**
   - Menambahkan `detail_layout_id` (`text`, nullable) agar link katalog baru menyimpan gaya detail perumahannya sendiri, sementara link katalog lama (`null`) tetap memakai fallback `user_project_layout_preferences` lalu `public_project_shares` lalu `portal_modern`.
   - Menambahkan `hide_maps` (`boolean`, `default true`, `not null`) sehingga seluruh link katalog lama otomatis tetap terkunci aman (`Pop-up Sales`).
2. **Isolasi Penuh dari Link Publik Detail Mandiri:**
   - Fungsi `getPublicProjectById` (`/publik/[shareId]`) tidak diubah.
   - `getPublicCatalogProjectDetail` membaca `detail_layout_id` dan `hide_maps` langsung dari baris `public_catalog_shares`.
3. **Kontrol Real-Time Google Maps per Link Katalog:**
   - Menambahkan endpoint publik `GET /api/public/catalog/[id]/project/[projectId]/maps-access` (rate-limited, `Cache-Control: no-store`) yang mengecek status `public_catalog_shares.hide_maps` langsung dari database setiap kali klien mengklik tombol Maps.
   - Menambahkan mode `PATCH` khusus toggle `hideMaps` pada `/api/catalog/public-share/[id]` (terisolasi `owner_id = session.user.id`) dan tombol cepat **`Buka Maps` / `Kunci Maps`** pada kartu daftar link katalog.
   - Endpoint `maps-request` pada katalog tidak mengirim notifikasi apabila `hide_maps` katalog sedang `false` (Maps terbuka langsung).

## Konsekuensi

- Satu akun sales dapat membuat beberapa link katalog dengan kombinasi gaya katalog, gaya detail, dan status Google Maps yang berbeda-beda sesuai jenis klien (promosi umum vs survei).
- Link katalog lama tetap berfungsi tanpa perubahan mendadak pada tampilan maupun akses Maps.
