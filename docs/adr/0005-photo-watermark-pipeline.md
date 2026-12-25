# ADR-0005: Pipeline Watermark Foto Otomatis Client-Side Single-Pass

- **Status**: Diterima
- **Tanggal**: 2026-12-20

## Konteks

Tim sales membutuhkan fitur pengaturan watermark di menu Pengaturan agar setiap foto yang baru diunggah (foto sampul, galeri perumahan, siteplan, foto unit, dan denah) otomatis memiliki logo watermark yang sulit dihapus oleh pihak luar, namun kejernihan gambar (terutama teks kavling pada siteplan dan ukuran ruangan pada denah) tetap setara file asli.

## Keputusan

1. **Client-Side Single-Pass Pixel Baking**:
   - CSS overlay ditolak karena mudah dihapus dari Inspect Element.
   - Cloudinary URL overlay (`l_logo/...`) ditolak karena mudah dihapus dengan memotong segmen transformasi pada URL.
   - Server-side `sharp` di API route Next.js ditolak karena batas payload serverless Vercel (4,5 MB) akan menggagalkan unggahan foto kamera dan denah beresolusi tinggi.
   - Seluruh komposit watermark dilakukan langsung di browser pada resolusi piksel asli sebelum diunggah ke Cloudinary, sehingga tidak pernah ada file bersih di URL publik.

2. **Proxy Logo Same-Origin (`/api/settings/watermark/logo`)**:
   - Logo watermark aktif milik akun yang sedang login diambil lewat proxy same-origin terautentikasi dengan header `Cache-Control: private, no-store, must-revalidate` dan `Vary: Cookie` agar `<canvas>` tidak terkena *CORS tainted canvas* di Safari iOS, Chrome Android PWA, maupun desktop saat mengekspor hasil komposit serta tidak nyangkut di cache saat ganti akun.

3. **Strategi Kualitas Setara Asli (Zero Double Compression)**:
   - Saat watermark aktif, file asli didekode langsung pada resolusi penuh 100% (`createImageBitmap` dengan `imageOrientation: "from-image"`) dan di-encode hanya satu kali.
   - Untuk file PNG asli, `siteplan`, dan `floor_plan`, pipeline mengutamakan ekspor PNG Lossless (`image/png`) selama `<= 9,5 MB` (fallback otomatis ke WebP Q0.98/Q0.95 lalu JPEG Q0.96).
   - Untuk foto kamera, pipeline mengekspor WebP Q0.97 / JPEG Q0.96 satu kali pada resolusi penuh.
   - Pada tampilan detail & lightbox, siteplan dan denah menggunakan `getOriginalCrispUrl()` (`q_auto:best,f_auto` tanpa downscale `w_2048`).

4. **Komposit Optik Anti-Hapus**:
   - Setiap logo digambar dengan 3 sub-lapisan saat `antiTamperBlend` aktif: bayangan kontras tepi mikro, modulasi luminansi non-linear (`soft-light`), dan logo utama (`source-over`).
   - Mode **Tiling** memakai pola bata terseling (staggered brick) dengan micro-jitter posisi/rotasi deterministik (`+-2°`) agar tidak membentuk pola periodik kaku.
   - Mode **Single** mendukung 9 posisi presisi (default **Tengah** / `center`) dan opsi **Pengaman Latar Mikro** (~4% opacity) di seluruh bidang gambar.

5. **Penyimpanan Terisolasi Per Akun Tanpa Migrasi Tabel Baru** *(diperbarui 2026-12-25)*:
   - Konfigurasi disimpan terisolasi per akun pada tabel `app_settings` dengan `key = "watermark_config:<userId>"` tervalidasi Zod (tanpa fallback ke key global lama).
   - File logo watermark disimpan pada sub-folder Cloudinary privat `data-properti/watermark/<hash-userId>/` dan divalidasi di `/api/upload-sign`, `/api/settings/watermark`, `/api/settings/watermark/logo`, serta `/api/uploads/discard`.
   - Saat Super Admin menghapus akun secara permanen (`DELETE /api/admin/users/[id]`), baris `watermark_config:<userId>` dan file logo watermark pribadi akun tersebut di Cloudinary ikut dihapus otomatis tanpa menyentuh foto perumahan maupun unit tim.

6. **Watermark Susulan & Tracking Anti Double Watermark** *(ditambahkan 2026-12-26)*:
   - Kolom `is_watermarked` pada `photos` dan `project_unit_assets`, serta `siteplan_watermarked` pada `projects` (migrasi `0004_photo_watermark_tracking.sql`) menandai foto yang sudah diberi watermark agar tidak mudah tercentang ganda.
   - Endpoint `GET/POST /api/projects/[id]/watermark-assets` menyediakan proxy baca same-origin bebas CORS dan transaksi penggantian atomik lintas `photos`, `projects.siteplan*`, `project_unit_assets`, serta sinkronisasi URL pada `project_brochures.config`.
   - File lama di Cloudinary dihapus hanya setelah tidak lagi direferensikan di baris lain, dengan konfirmasi tegas kepada sales karena penggantian berdampak ke seluruh tim & link publik.

## Konsekuensi

- Unggahan foto profil (`profile`), logo watermark (`watermark_logo`), dan aset logo brosur (`brochure`) dikecualikan dari watermark.
- Pengaturan default untuk akun baru maupun tombol Reset menggunakan posisi `center` (Tengah); konfigurasi akun lama yang sudah tersimpan tidak dipaksa berubah.
- Watermark Susulan dapat dijalankan oleh seluruh akun sales aktif dengan konfirmasi eksplisit dan tercatat di `activity_log`.
- Mesin gambar `drawWatermarkOnContext` dipakai bersama oleh upload pipeline dan studio pratinjau agar hasil pratinjau 100% konsisten dengan file yang tersimpan.
