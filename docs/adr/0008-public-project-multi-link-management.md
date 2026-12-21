# ADR 0008: Manajemen Multi-Link Publik Detail Perumahan & Pemisahan Preferensi Gaya Internal

- **Status:** Diterima
- **Tanggal:** 2026-12-21
- **Terkait:** [ADR 0003](0003-public-project-detail-share.md), [ADR 0007](0007-public-catalog-multi-link-and-maps-lock.md), [GLOSSARY.md](../../GLOSSARY.md)

## Konteks

Sebelumnya tabel `public_project_shares` membatasi 1 baris per pasangan `(project_id, owner_id)` sekaligus menyimpan preferensi gaya tampilan internal akun di `/perumahan/[id]`. Akibatnya:
- Sales tidak dapat membuat 2 link berbeda untuk perumahan yang sama (misalnya 1 link Gaya A dengan Maps terkunci untuk promosi umum dan 1 link Gaya B dengan Maps terbuka untuk klien survei).
- Mengganti gaya tampilan internal ikut menimpa tautan yang sudah dikirim ke klien.
- Sales belum dapat menonaktifkan sementara tautan yang sebelumnya membuka Google Maps tanpa menghapusnya permanen.

## Keputusan

1. **Multi-Link Independen pada `public_project_shares`**
   - Menghapus `uniqueIndex` pada `(project_id, owner_id)` dan menggantinya dengan indeks non-unik agar 1 akun sales dapat membuat banyak link independen per perumahan.
   - Menambahkan kolom `label` (nama link catatan internal) dan `is_active` (default `true`).
   - Saat `is_active = false`, `getPublicProjectById` mengembalikan `{ status: "inactive" }` sehingga `GET /api/public/project/[id]` dan `POST /api/public/project/[id]/maps-request` mengembalikan HTTP `404` tanpa fallback ke `projects.id`.
   - Default aman saat membuat link baru: `hide_maps = true` (**Sembunyikan / Pop-up Sales**).

2. **Pemisahan `user_project_layout_preferences`**
   - Menambahkan tabel `user_project_layout_preferences` dengan `uniqueIndex(project_id, owner_id)`.
   - `PUT /api/projects/[id]/public-share` hanya memperbarui `user_project_layout_preferences` (tidak mengubah link publik mana pun).
   - `ensureProjectSharesForCatalog` menyimpan preferensi ke `user_project_layout_preferences` sehingga tidak mencemari daftar link detail publik.

3. **Endpoint Manajemen**
   - `GET /api/projects/[id]/public-share`: daftar seluruh link milik akun + defaults dari profil (`user.name`, `user.phone`).
   - `POST /api/projects/[id]/public-share`: membuat link baru dengan UUID unik.
   - `PATCH` & `DELETE /api/projects/[id]/public-share/[shareId]`: mendukung toggle `is_active`, quick-rename `label`, toggle `hide_maps`, edit lengkap, dan hapus permanen dengan validasi kepemilikan `owner_id`.

## Konsekuensi

- Setiap link `/publik/[shareId]` memiliki gaya tampilan, akses Google Maps, dan status aktif/nonaktif sendiri.
- Tautan lama tetap utuh dan otomatis aktif sebagai baris pertama di daftar manajemen.
- Detail perumahan dari katalog publik (`/katalog/[catalogId]/perumahan/[projectId]`) tetap mengunci Google Maps di level server sesuai ADR 0007.
