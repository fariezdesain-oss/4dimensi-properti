# Glosarium Domain - Program Database Perumahan

Dokumen ini menyelaraskan istilah bahasa Indonesia di antarmuka pengguna dengan nama tabel/kolom bahasa Inggris di basis data dan kode aplikasi.

| Istilah UI (Bahasa Indonesia) | Istilah Kode / DB | Definisi & Aturan Domain |
|---|---|---|
| **Sales** | `user` | Anggota tim sales pemasaran perumahan. Semua sales melihat dan mengelola sumber data yang sama; identitas sales dicatat sebagai pelaku input, ubah, dan terjual. |
| **Developer** | `developers` | Pengembang properti yang membangun satu atau lebih perumahan. |
| **Perumahan** | `projects` | Satu proyek perumahan di suatu daerah dengan jenis `subsidi` atau `komersil`, status `active` atau `sold_out`, tautan Google Maps opsional, dan foto sampul opsional. Perumahan yang baru dibuat tanpa unit (`units_total = 0`) tetap berstatus `active` dan ditampilkan dengan badge "Belum ada unit". |
| **Jenis Perumahan** | `housing_type` | Kategori perumahan: `subsidi` (Subsidi) atau `komersil` (Komersil). |
| **Unit / Unit Perum** | `unit_listings` | Kelompok tipe unit yang dijual pada sebuah perumahan (misalnya `Blok A` tipe `36/72`), memiliki `units_total` dan `units_available` (`0 <= units_available <= units_total`) serta dapat dikelola secara mandiri (tambah, ubah, hapus, terjual). |
| **Blok** | `block_name` | Penanda blok unit yang bersifat opsional (misalnya `Blok A`). |
| **Jenis Bangunan** | `building_status` | Kondisi unit: `siap_huni` (Siap Huni), `indent` (Indent), atau `siap_bangun` (Siap Bangun). |
| **Keterangan Metode Pembayaran** | `payment_options` | Informasi deskriptif metode pembayaran yang diterima pada suatu perumahan (`kpr`, `cash`, `tempo`) beserta catatan singkat opsional. Bersifat informasional untuk katalog, brosur, dan agent AI (bukan modul transaksi pembayaran). |
| **Foto Sampul** | `is_cover` / `cover_photo_id` | Satu foto utama yang mewakili perumahan atau unit pada kartu daftar dan brosur. |
| **Terjual 1 Unit** | `unit_sale_events` (`sold`) | Aksi atomik mengurangi `units_available` sebesar 1, mencatat pelaku & waktu, mengirim notifikasi, dan menandai perumahan `sold_out` bila seluruh stok unit (`units_total > 0`) habis. |
| **Batalkan Terjual** | `unit_sale_events` (`undo_sold`) | Aksi koreksi untuk mengembalikan 1 stok tersedia dan mengaktifkan kembali perumahan bila sebelumnya `sold_out`. |
| **Riwayat** | `activity_log` / `unit_sale_events` | Catatan kronologis siapa yang menginput/mengubah data maupun mengonfirmasi unit terjual. |
| **Jalur MCP Saya** | `mcp_connections` | Endpoint MCP read-only pribadi per sales (`/api/mcp/[slug]`) dengan Bearer API key yang disimpan sebagai hash SHA-256. |
| **Notifikasi** | `notifications` / `notification_reads` | Pemberitahuan dalam aplikasi untuk unit terjual dan stok menipis berdasarkan ambang batas (`low_stock_threshold`). |
| **Brosur** | `/brosur/[brochureId]` & `/perumahan/[id]/brosur` | Ringkasan publik siap cetak/bagikan/ekspor PNG untuk pelanggan berdasarkan konfigurasi milik masing-masing akun sales, dengan fallback kompatibilitas tautan lama `/brosur/[projectId]`. |
| **Tampilan Publik Detail** | `/publik/[shareId]` & `public_project_shares` | Halaman katalog detail perumahan read-only untuk klien (galeri foto, siteplan kawasan zoomable, spesifikasi, Maps, metode pembayaran, daftar unit skalabel, dan kontak WhatsApp sales pembagi) yang terisolasi per pasangan `(project_id, owner_id)` dengan 6 pilihan tata letak (`layout_id`). |
| **Siteplan Kawasan** | `projects.siteplan_url` & `projects.siteplan_public_id` | Peta tata letak blok & kavling perumahan yang bersifat opsional (diunggah pada menu tambah/ubah perumahan) dan ditampilkan proporsional di ke-6 gaya tampilan publik dengan fitur zoom. |
| **Tema Tampilan Publik** | `layout_id` (`public_project_shares`) | 6 gaya tampilan publik siap pakai (`portal_modern`, `editorial_luxury`, `compact_split`, `architectural_bento`, `zillow_premier`, `warm_tropical`) yang dipilih dan disimpan secara mandiri per akun user (`/api/projects/my-layouts` dan `/api/projects/[id]/public-share` dengan header `private, no-store` dan `Vary: Cookie`) agar berlaku baik di `/perumahan/[id]` maupun `/publik/[shareId]` tanpa bentrok antar akun. |
| **Studio Brosur** | `BrochureStudio` (`/perumahan/[id]/brosur`) | Editor penyusunan brosur perumahan bertahap milik akun yang sedang login: memilih template & tema warna, mengisi slot foto pendukung/denah/logo, mengatur deskripsi, poin keunggulan, unit, serta visibilitas seksi. |
| **Konfigurasi Brosur** | `project_brochures` (`project_id`, `owner_id`) | Pengaturan aktif 1 brosur per perumahan per akun sales (template, tema, aset gambar, visibilitas, deskripsi kustom, dan kontak WhatsApp opsional). Akun berbeda dapat berkreasi mandiri pada perumahan yang sama dan tersinkron ke tautan publik unik `/brosur/[brochureId]`. |
| **Template Brosur** | `template_id` | 10 tata letak A4 siap pakai (`teal_glass`, `navy_chevron`, `botanical_coral`, `diagonal_navy_gold`, `capsule_navy_gold`, `emerald_minimal`, `navy_curve_amber`, `mustard_slate`, `cyan_pentagon`, `lime_isometric`) beserta warna asli dan manifest slot aset/konten masing-masing. |
