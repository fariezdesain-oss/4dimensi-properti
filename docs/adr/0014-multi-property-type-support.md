# ADR 0014: Dukungan Multi-Kategori Properti (Perumahan, Kavling & Kontrakan)

## Status
Accepted (2026-12-28)

## Konteks
Aplikasi sebelumnya hanya memodelkan properti sebagai **Perumahan** (rumah) dengan jenis `Subsidi / Komersil / Campuran` dan unit hunian berstatus `Terjual`. Pengguna kini juga perlu mengelola **Kavling** (tanah) dan **Kontrakan** (sewa per pintu/kamar) dalam satu katalog terpadu, sekaligus menyesuaikan istilah UI dari `Perumahan` menjadi `Properti`.

## Keputusan
1. **Kolom aditif pada skema existing (100% *backwards-compatible*):**
   - Menambahkan enum `property_type` (`'perumahan' | 'kavling' | 'kontrakan'`) dan kolom `projects.property_type NOT NULL DEFAULT 'perumahan'` beserta index `projects_property_type_idx`.
   - Menambahkan enum `rent_period` (`'monthly' | 'yearly'`) dan kolom nullable `unit_listings.rent_period` untuk unit Kontrakan.
   - Kolom `projects.housing_type` dan `unit_listings.building_status` tetap `NOT NULL` agar tidak merusak migrasi dan query lama; untuk non-perumahan (`kavling`, `kontrakan`), `housing_type` diisi default aman (`"komersil"`) dan disembunyikan dari UI serta dikecualikan dari filter `Subsidi`/`Komersil`.
2. **Aturan bisnis per kategori:**
   - **Perumahan:** Jenis `Subsidi / Komersil / Campuran`, spesifikasi unit `LT`, `LB`, `KT`, `KM` wajib, kondisi bangunan aktif, transaksi jual (`Terjual` / `Habis Terjual`).
   - **Kavling:** Tanpa `Subsidi / Komersil`, hanya `LT` wajib (`LB`, `KT`, `KM` disembunyikan dan disimpan `null`), kondisi bangunan disembunyikan dengan badge **`Tanah Kavling`**, transaksi jual (`Terjual` / `Habis Terjual`).
   - **Kontrakan:** Tanpa `Subsidi / Komersil`, `KT` & `KM` wajib (`LB` & `LT` opsional), periode sewa `/bulan` atau `/tahun` (default `/bulan`), transaksi sewa (`Tersewa` / `Habis Tersewa` / `Aktif Disewakan`).
3. **Deep Module `src/lib/property-type.ts`:**
   - Seluruh aturan validasi, normalisasi, sanitasi field, label kondisi, label status, dan format harga sewa dipusatkan di `src/lib/property-type.ts`.
4. **URL Route & MCP Tool tetap dipertahankan:**
   - Hanya label UI yang berubah menjadi **Properti**. URL route lama (`/perumahan/**`, `/katalog/[id]/perumahan/**`, `/api/projects/**`) serta nama tool MCP (`cari_perumahan`, `detail_perumahan`) dipertahankan agar link publik klien, PWA bookmark, dan integrasi AI tidak putus.
   - Parameter filter opsional `kategori` (`perumahan` | `kavling` | `kontrakan`) ditambahkan ke MCP tool.

## Konsekuensi
- **Positif:** Data lama tetap aman tanpa backfill rumit, link publik tidak rusak, logika kategori terpusat di satu modul.
- **Perlu dijaga:** Setiap query atau filter `housingType` wajib juga membatasi `propertyType === "perumahan"` agar Kavling dan Kontrakan yang membawa default `"komersil"` tidak bocor ke filter Komersil.
