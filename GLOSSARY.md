# Glosarium Domain — Program Database Perumahan

Dokumen ini menyelaraskan istilah bahasa Indonesia di antarmuka pengguna dengan nama tabel/kolom bahasa Inggris di basis data dan kode aplikasi.

| Istilah UI (Bahasa Indonesia) | Istilah Kode / DB | Definisi & Aturan Domain |
|---|---|---|
| **Sales** | `user` | Anggota tim sales pemasaran perumahan. Semua sales melihat dan mengelola sumber data yang sama; identitas sales dicatat sebagai pelaku input, ubah, dan terjual. |
| **Developer** | `developers` | Pengembang properti yang membangun satu atau lebih perumahan. |
| **Perumahan** | `projects` | Satu proyek perumahan di suatu daerah dengan jenis `subsidi` atau `komersil`, status `active` atau `sold_out`, dan tautan Google Maps opsional. |
| **Jenis Perumahan** | `housing_type` | Kategori perumahan: `subsidi` (Subsidi) atau `komersil` (Komersil). |
| **Unit** | `unit_listings` | Kelompok tipe unit yang dijual pada sebuah perumahan (misalnya tipe `36/72`), memiliki `units_total` dan `units_available` (`0 <= units_available <= units_total`). |
| **Blok** | `block_name` | Penanda blok unit yang bersifat opsional (misalnya `Blok A`). |
| **Jenis Bangunan** | `building_status` | Kondisi unit: `siap_huni` (Siap Huni), `indent` (Indent), atau `siap_bangun` (Siap Bangun). |
| **Metode Pembayaran** | `payment_options` | Skema pembayaran (`kpr`, `cash`, `tempo`) beserta DP, tenor, dan estimasi cicilan opsional; berlaku untuk seluruh perumahan atau unit tertentu. |
| **Foto Sampul** | `is_cover` / `cover_photo_id` | Satu foto utama yang mewakili perumahan atau unit pada kartu daftar dan brosur. |
| **Terjual 1 Unit** | `unit_sale_events` (`sold`) | Aksi atomik mengurangi `units_available` sebesar 1, mencatat pelaku & waktu, mengirim notifikasi, dan menandai perumahan `sold_out` bila seluruh stok habis. |
| **Batalkan Terjual** | `unit_sale_events` (`undo_sold`) | Aksi koreksi untuk mengembalikan 1 stok tersedia dan mengaktifkan kembali perumahan bila sebelumnya `sold_out`. |
| **Riwayat** | `activity_log` / `unit_sale_events` | Catatan kronologis siapa yang menginput/mengubah data maupun mengonfirmasi unit terjual. |
| **Jalur MCP Saya** | `mcp_connections` | Endpoint MCP read-only pribadi per sales (`/api/mcp/[slug]`) dengan Bearer API key yang disimpan sebagai hash SHA-256. |
| **Notifikasi** | `notifications` / `notification_reads` | Pemberitahuan dalam aplikasi untuk unit terjual dan stok menipis berdasarkan ambang batas (`low_stock_threshold`). |
| **Brosur** | `/perumahan/[id]/brosur` | Ringkasan publik siap cetak/bagikan untuk pelanggan, tanpa catatan internal maupun kontak pribadi pemilik. |

