# ADR 0006: Tampilan Publik Katalog Perumahan Per Akun (6 Gaya)

- **Status**: Diterima
- **Tanggal**: 2026-12-21

## Konteks

Sales membutuhkan satu tautan katalog publik elegan yang dapat dibagikan kepada klien tanpa login, di mana sales bebas memilih **perumahan mana saja** yang ingin ditampilkan, memilih 1 dari 6 gaya katalog berbeda agar tidak membosankan, serta memastikan setiap kartu perumahan di katalog publik langsung terhubung ke halaman **Detail Publik** (`/publik/[shareId]`) dan **Brosur Publik** (`/brosur/[brochureId]`) milik akun sales tersebut.

## Keputusan

1. **Tabel `public_catalog_shares` (Unik 1 Katalog Aktif per `owner_id`)**:
   - Menyimpan `layout_id` (6 gaya: `signature_gallery`, `obsidian_prestige`, `compact_portal`, `editorial_magazine`, `emerald_bento`, `warm_resort`), `selected_project_ids` (array UUID wajib minimal 1 item), `title`, `subtitle`, `sales_name`, dan `whatsapp_number`.
   - Endpoint pribadi `/api/catalog/public-share` dilindungi `requireApiSession` dengan header `Cache-Control: private, no-store, must-revalidate` dan `Vary: Cookie`, serta ditandai `NetworkOnly` di `src/app/sw.ts`.

2. **Pemilihan Perumahan Wajib & Auto-Ensure `public_project_shares`**:
   - Baik UI modal maupun validasi Zod backend menolak penyimpanan bila `selectedProjectIds` kosong.
   - Saat konfigurasi katalog disimpan, `ensureProjectSharesForCatalog` otomatis membuat baris `public_project_shares` milik `session.user.id` untuk setiap perumahan terpilih yang belum memiliki share detail (mewarisi gaya detail terakhir dan kontak sales tanpa menimpa pengaturan proyek yang sudah ada).

3. **Route Publik `/katalog/[id]` & Navigasi Balik**:
   - `/katalog/` ditambahkan ke pengecualian autentikasi di `src/proxy.ts` dan ditandai `NetworkOnly` di `src/app/sw.ts`.
   - `GET /api/public/catalog/[id]` memakai proyeksi kolom publik ketat (tanpa nomor HP/catatan internal developer maupun email/ID internal akun).
   - Tautan **Detail** dan **Brosur** menyertakan `?fromCatalog=[catalogId]` (divalidasi regex UUID sebelum dipakai sebagai `href`) agar halaman `/publik/[id]` dan `/brosur/[id]` otomatis menampilkan tombol **Kembali ke Katalog**.

## Konsekuensi

- Setiap akun sales memiliki tautan katalog publik sendiri yang tidak bentrok dengan akun lain.
- Klien dapat menjelajahi katalog yang sudah dikurasi, memfilter per daerah/jenis/harga, membuka detail atau brosur, lalu kembali ke katalog dengan mudah.
