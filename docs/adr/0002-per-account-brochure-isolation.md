# ADR 0002: Isolasi Konfigurasi Brosur Per Akun Sales

- **Status**: Diterima
- **Tanggal**: 2026-12-18

## Konteks

Pada implementasi awal, tabel `project_brochures` menggunakan batasan unik tunggal `project_id UNIQUE`. Akibatnya:

1. Seluruh akun sales berbagi satu baris brosur yang sama untuk tiap perumahan.
2. Saat Akun B menyimpan template, logo, deskripsi, atau nomor WhatsApp baru di Studio Brosur, seluruh kreasi Akun A langsung tertimpa.
3. Tautan publik `/brosur/[projectId]` tidak memiliki pemisahan kepemilikan akun, sehingga pembeli yang membuka tautan Akun A ikut terpengaruh oleh suntingan Akun B.

Sementara itu, data sumber properti (`projects`, `unit_listings`, `payment_options`, dan `photos`) tetap merupakan sumber kebenaran bersama agar stok tersedia dan harga selalu akurat untuk seluruh tim.

## Keputusan

1. **Kepemilikan Per Pasangan `(project_id, owner_id)`**:
   - Menambahkan kolom `owner_id` (`NOT NULL`, foreign key ke `"user".id ON DELETE CASCADE`) pada tabel `project_brochures`.
   - Mengganti batasan `project_brochures_project_id_unique` menjadi unique index gabungan `project_brochures_project_owner_idx(project_id, owner_id)`.
   - Tiap akun memiliki tepat 1 konfigurasi brosur aktif per perumahan yang sepenuhnya terpisah dari akun lain.

2. **Tautan Publik Unik Per Brosur (`/brosur/[brochureId]`)**:
   - Studio Brosur dan API `PUT /api/projects/[id]/brochure` menggunakan ID baris brosur (`project_brochures.id`) sebagai identitas tautan publik `/brosur/[brochureId]`.
   - `getPublicBrochureById(rawId)` mencari berdasarkan `project_brochures.id` terlebih dahulu, dan menyediakan fallback kompatibilitas mundur jika `rawId` adalah `projects.id` (merender brosur bawaan bersih tanpa kontak pribadi akun tertentu).

3. **Pewarisan Identitas Akun & Isolasi Folder Unggahan**:
   - `getUserProjectBrochure(projectId, ownerId)` otomatis menyalin nilai awal logo/brand dan nomor WhatsApp dari brosur terakhir milik akun tersebut apabila akun belum pernah menyimpan brosur pada perumahan bersangkutan.
   - `POST /api/upload-sign` mengarahkan permintaan folder `data-properti/brosur` ke subfolder deterministik `data-properti/brosur/<sha256_prefix(userId)>`.

## Konsekuensi

- Akun A dan Akun B dapat berkreasi mandiri dengan template, warna, logo, aset pendukung, teks, dan kontak WhatsApp masing-masing untuk perumahan yang sama tanpa saling bentrok.
- Pembaruan stok unit maupun harga di database langsung tercermin pada seluruh brosur publik milik tiap akun karena data inti perumahan tetap dibaca secara langsung.
