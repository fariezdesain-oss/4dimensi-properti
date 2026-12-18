# ADR 0003: Tampilan Publik Detail Perumahan Per Akun Sales

- **Status**: Diterima
- **Tanggal**: 2026-12-18

## Konteks

Sales membutuhkan cara cepat membagikan seluruh informasi detail perumahan (galeri foto resolusi penuh, deskripsi, tautan Google Maps, metode pembayaran, dan daftar seluruh tipe/unit lengkap dengan status stok serta harga) langsung kepada klien tanpa perlu login, selain flyer/poster A4 di Studio Brosur (`/brosur/[brochureId]`).

Apabila tautan detail publik dibagikan menggunakan URL internal `/perumahan/[id]`, klien akan tertahan halaman login dan berisiko melihat data internal (kontak pribadi developer, catatan developer, pelaku input, maupun tombol mutasi stok). Selain itu, tiap akun sales membutuhkan tautan dan identitas kontak WhatsApp masing-masing agar tidak bentrok dengan akun lain.

## Keputusan

1. **Tabel `public_project_shares` Berbasis `(project_id, owner_id)` & `layout_id`**:
   - Menyimpan 1 tautan detail publik unik (`id` -> `/publik/[shareId]`) per pasangan perumahan dan akun sales beserta `layout_id` (6 pilihan gaya: `portal_modern`, `editorial_luxury`, `compact_split`, `architectural_bento`, `zillow_premier`, `warm_tropical`), `sales_name`, dan `whatsapp_number` opsional.
   - Saat akun pertama kali membuka Detail Perumahan atau modal bagikan di `/perumahan/[id]`, sistem otomatis mewarisi gaya layout terakhir, nama sales, dan nomor WhatsApp dari entri bagikan atau brosur terakhir milik akun tersebut.
   - Identitas pemilik selalu diambil murni dari `session.user.id`. Endpoint pribadi `/api/projects/my-layouts` dan `/api/projects/[id]/public-share` ditandai `NetworkOnly` di `src/app/sw.ts` serta mengirim header `Cache-Control: private, no-store, must-revalidate` dan `Vary: Cookie`. Halaman internal `/perumahan/[id]` memuat preferensi gaya dari sesi aktif tanpa menempelkan parameter URL `?layout=` yang dapat bocor lintas akun saat di-bookmark atau berganti akun pada perangkat yang sama.

2. **Siteplan Kawasan & Katalog Unit Skalabel**:
   - Menambahkan `siteplan_url` dan `siteplan_public_id` (opsional) pada tabel `projects` agar dapat diunggah saat tambah/ubah perumahan serta dibersihkan dari Cloudinary saat diganti atau dihapus.
   - Semua 6 gaya publik menampilkan kartu mini **Siteplan Kawasan** + tombol lightbox zoom (`+`/`-`/`Reset`) serta katalog unit skalabel (`PublicUnitCatalog`) dengan filter cepat otomatis saat jumlah unit mencapai 5 atau lebih.

3. **Route & API Publik Terpisah dengan Allowlist Ketat**:
   - Menambahkan rute `/publik/[id]` ke pengecualian autentikasi di `src/proxy.ts`.
   - `GET /api/public/project/[id]` menggunakan proyeksi kolom ketat di `src/lib/public-project.ts` (menghilangkan nomor HP/catatan internal developer dan nama/ID pelaku mutasi) dengan header `Cache-Control: no-store, must-revalidate`.
   - Apabila akun pembagi sudah menyimpan brosur A4 untuk perumahan terkait, halaman `/publik/[shareId]` juga menampilkan tombol pintasan menuju `/brosur/[brochureId]` milik akun tersebut.

## Konsekuensi

- Setiap akun sales dapat memilih 1 dari 6 gaya tampilan publik secara mandiri tanpa bentrok dengan akun lain, lengkap dengan kontak WhatsApp pribadi, siteplan zoomable, dan daftar unit yang tetap rapi untuk banyak tipe/blok.
- Perubahan stok, harga, siteplan, dan foto perumahan langsung tercermin di halaman `/publik/[shareId]` secara real-time.
