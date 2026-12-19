# ADR 0004: Input Unit Individual 1-per-1, Pustaka Aset Unit per Perumahan, dan Pencegahan Duplikasi Blok

- **Status**: Disetujui & Diterapkan
- **Tanggal**: 2026-12-19

## Konteks

Sales lapangan sebelumnya menginput unit per kelompok stok (`unitsTotal` / `unitsAvailable`) lewat modal dan hanya bisa melampirkan 1 foto per unit. Ketika sebuah perumahan memiliki banyak kavling dengan foto tampak dan denah yang sama, tim harus mengunggah file yang sama berulang kali dan sulit melacak unit fisik mana yang sudah terjual.

## Keputusan

1. **Input Unit Individual 1-per-1 pada Halaman Khusus**:
   - Menambahkan halaman khusus `/perumahan/[id]/unit/tambah` (dan `/unit/tambah` dengan pemilih perumahan) menggunakan `UnitBatchBuilder`.
   - Setiap unit baru disimpan dalam 1 transaksi atomik (`POST /api/projects/[id]/units/batch`) dengan `unitsTotal = 1`, `unitsAvailable = 1`, serta kolom opsional `unit_code` (otomatis naik saat duplikat, misal `A1` -> `A2`).
   - Total stok pada Katalog Perumahan, Detail Perumahan, Tampilan Publik, Brosur A4, Ekspor Google Sheets, dan jalur MCP diakumulasikan otomatis dari seluruh unit perumahan.
   - Data lama dengan `unitsTotal > 1` tetap kompatibel penuh.

2. **Pustaka Aset Unit Terisolasi per Perumahan**:
   - Menambahkan tabel `project_unit_assets` (`kind`: `unit_photo` | `floor_plan`, `project_id`) dan relasi many-to-many `unit_listing_assets`.
   - Foto unit dan denah diunggah ke folder Cloudinary per perumahan (`data-properti/projects/<projectId>/unit-assets`).
   - Aset milik Perumahan A hanya tampil dan hanya valid untuk unit pada Perumahan A; Perumahan B memiliki pustaka terpisah sendiri.
   - Setiap unit boleh memilih lebih dari 1 foto dan lebih dari 1 denah; foto pertama menjadi sampul `UnitCatalogCard`, sedangkan seluruh foto + denah tampil di `UnitMediaLightbox` dengan fitur zoom.

3. **Pencegahan Blok Duplikat**:
   - `validateBatchBlocks` dipakai baik di klien (`UnitBatchBuilder`) untuk feedback inline instan maupun di server (`POST /api/projects/[id]/units/batch`) yang mengembalikan `409 Conflict`.
   - Sistem menolak nama blok yang sudah ada di perumahan tersebut maupun pengulangan nama blok yang tidak berurutan dalam satu sesi input (perbandingan case-insensitive dan whitespace-normalized).

4. **Pengelompokan Katalog Unit per Blok**:
   - `ProjectUnitsPanel` dan `PublicUnitCatalog` mengelompokkan unit otomatis berdasarkan `block_name` dengan jarak vertikal bersih dan header pemisah blok halus di seluruh 6 gaya detail (A sampai F).

## Konsekuensi

- Pengunggahan foto & denah jauh lebih hemat waktu dan kuota Cloudinary.
- Menghapus 1 unit tidak menghapus foto/denah dari pustaka perumahan.
- Mengubah 1 unit tetap cepat lewat `UnitFormModal` yang tersambung ke pustaka aset perumahan yang sama.
