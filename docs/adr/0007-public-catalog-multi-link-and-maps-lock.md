# ADR 0007: Manajemen Multi-Link Katalog Publik & Kunci Google Maps Terikat Katalog

- **Status:** Diterima
- **Tanggal:** 2026-12-21
- **Terkait:** [ADR 0006](0006-public-catalog-share.md), [GLOSSARY.md](../../GLOSSARY.md)

## Konteks

Pada implementasi awal (ADR 0006), tabel `public_catalog_shares` membatasi setiap akun sales hanya memiliki 1 baris link katalog publik (`uniqueIndex` pada `owner_id`). Akibatnya, saat sales mengubah gaya katalog atau memilih perumahan berbeda untuk klien baru, link katalog yang sebelumnya sudah dikirim ke klien lama ikut berubah.

Selain itu, sales membutuhkan aturan bisnis khusus: ketika klien membuka detail perumahan dari tautan katalog publik, tombol Google Maps tidak boleh langsung membuka tautan Maps asli, melainkan selalu menampilkan pop-up Info Lokasi untuk menghubungi sales (walaupun pada tampilan detail publik mandiri `/publik/[shareId]`, tautan Maps dibuka).

## Keputusan

1. **Multi-Link Independen per Akun Sales**
   - Mengganti `uniqueIndex("public_catalog_shares_owner_idx")` menjadi indeks non-unik agar satu `owner_id` dapat menyimpan banyak baris katalog independen.
   - Menambahkan kolom opsional `label` untuk catatan klien internal yang hanya tampil di daftar manajemen link milik akun pemilik.
   - Menyediakan endpoint `GET /api/catalog/public-share` (daftar link), `POST /api/catalog/public-share` (buat UUID baru tanpa mengubah link lama), serta `PATCH` dan `DELETE /api/catalog/public-share/[id]` (dengan validasi kepemilikan `owner_id`).

2. **Kunci Google Maps Tingkat Server melalui Rute Terikat Katalog**
   - Memperkenalkan rute detail terikat katalog `/katalog/[id]/perumahan/[projectId]` beserta endpoint `GET /api/public/catalog/[id]/project/[projectId]` dan `POST /api/public/catalog/[id]/project/[projectId]/maps-request`.
   - Helper `resolvePublicMapsState` mendukung opsi `forceHideMaps: true` yang selalu mengembalikan `{ mapsUrl: null, mapsHidden: true }` ketika perumahan memiliki `mapsUrl`, mengabaikan pengaturan `project.hideMaps` dan `share.hideMaps`.
   - Fungsi `getPublicCatalogProjectDetail` memverifikasi katalog masih aktif dan `projectId` benar-benar terdaftar di `selected_project_ids`, lalu selalu menerapkan `forceHideMaps: true`.
   - Sebagai lapisan tambahan (defense-in-depth), `GET /api/public/project/[id]` dan `POST /api/public/project/[id]/maps-request` juga menerima query `?fromCatalog=[uuid]` yang memaksa `forceHideMaps: true`.

## Konsekuensi

- **Positif:**
  - Link lama untuk klien terdahulu tetap utuh saat sales membuat link baru dengan gaya dan daftar perumahan berbeda.
  - Sales dapat menghapus link yang sudah tidak diperlukan sewaktu-waktu; halaman katalog dan seluruh detail terikat katalog tersebut otomatis menjadi `404` tanpa memengaruhi link mandiri `/publik/[shareId]`.
  - Kunci Google Maps tidak dapat diakali dari sisi klien dengan memodifikasi URL karena URL asli tidak pernah dikirim oleh server.
- **Risiko / Mitigasi:**
  - Tautan brosur yang dibuka dari detail katalog membawa `?fromCatalog=[catalogId]` agar tombol kembali mengarah ke katalog yang tepat.
