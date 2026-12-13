# ADR 0001: Pemisahan Input Perumahan Mandiri & CRUD Penuh Unit Perum

- **Status**: Diterima
- **Tanggal**: 2026-12-14

## Konteks

Alur sebelumnya menggunakan wizard 3-langkah paksa (`/perumahan/baru` -> `/perumahan/baru/unit` -> `/perumahan/baru/pembayaran`) untuk membuat satu data perumahan. Hal ini bertentangan dengan struktur kerja tim sales di lapangan:

1. Satu perumahan (`projects`) memiliki relasi 1-ke-banyak terhadap unit perum (`unit_listings`, misalnya Blok A, Blok B, Blok C) yang sering ditambahkan dan diperbarui secara terpisah.
2. Aplikasi ini berfungsi sebagai **penyimpanan data / katalog perumahan**, bukan sistem transaksi pembayaran rumah. Langkah pembayaran terpisah dengan field DP/tenor/cicilan tidak diperlukan sebagai alur wajib.
3. Halaman detail perumahan (`/perumahan/[id]`) sebelumnya menampilkan unit dan pembayaran hanya secara pasif tanpa kemampuan CRUD langsung, dan `computeProjectStatus` keliru menandai perumahan baru tanpa unit sebagai `sold_out`.

## Keputusan

1. **Input Perumahan Mandiri (`/perumahan/baru`)**:
   - Menyimpan data perumahan secara langsung ke `POST /api/projects` dalam satu halaman (memilih/membuat Developer, informasi lokasi, foto sampul, dan **Keterangan Metode Pembayaran** opsional berupa pilihan `KPR` / `Cash` / `Cash Tempo` + catatan singkat).
   - Setelah tersimpan, pengguna langsung diarahkan ke `/perumahan/[id]?created=1` untuk mengelola unit perumnya.
   - Rute wizard lama (`/perumahan/baru/unit` dan `/perumahan/baru/pembayaran`) dialihkan dengan `redirect("/perumahan/baru")`.

2. **Pusat CRUD Unit Perum di `/perumahan/[id]` & Akses Cepat di `/`**:
   - Komponen `UnitFormModal` dan `ProjectUnitsPanel` menangani CRUD penuh unit (`Create`, `Read`, `Update`, `Delete`, `Terjual 1 Unit`, `Batalkan Terjual`, serta foto unit + kamera langsung) secara seragam di `/perumahan/[id]` dan `/perumahan/[id]/unit`.
   - Halaman Katalog (`/`) menyediakan tombol `+ Tambah Unit` yang membuka `UnitFormModal` dengan pemilih perumahan.

3. **Keterangan Metode Pembayaran Tanpa Migrasi Skema**:
   - Keterangan `KPR / Cash / Tempo` + catatan opsional disimpan menggunakan tabel `payment_options` tingkat proyek (`unitListingId = null`) saat `POST /api/projects` dan `PATCH /api/projects/[id]`, sehingga brosur publik, ekspor Google Sheets, dan MCP tetap kompatibel tanpa migrasi tabel baru.

4. **Perbaikan Status 0 Unit**:
   - `computeProjectStatus(totalAvailable, totalUnits)` mempertahankan status `"active"` ketika `totalUnits === 0`, dan katalog menampilkan badge `"Belum ada unit"` alih-alih `"Habis Terjual"`.

## Konsekuensi

- Pengelola dapat menambah developer dan perumahan terlebih dahulu, lalu mengelola banyak unit perum kapan saja secara bertahap.
- Penghapusan perumahan (`DELETE /api/projects/[id]`) dan penghapusan/penggantian foto unit (`PATCH`/`DELETE /api/units/[id]`) ikut membersihkan aset di Cloudinary serta mereset cache read MCP.
- Endpoint `POST /api/projects/wizard` tetap dipertahankan untuk kompatibilitas API mundur, sementara state wizard sisi klien telah dihapus.
