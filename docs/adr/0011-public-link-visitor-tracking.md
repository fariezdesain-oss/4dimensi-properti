# ADR 0011: Pelacakan Pengunjung Link Publik Per Akun

- **Status:** Diterima
- **Tanggal:** 2026-12-23

## Konteks

Tim sales membutuhkan visibilitas siapa saja yang mengakses link publik katalog (`/katalog/[id]`) maupun link publik detail perumahan (`/publik/[id]`), dengan syarat:
1. Data kunjungan terpisah penuh per akun sales pemilik link.
2. Satu perangkat yang mengakses link yang sama berkali-kali pada hari yang sama hanya dihitung 1 kunjungan, lalu kembali dihitung 1 pada hari berikutnya.
3. Tetap mematuhi isolasi link publik tanpa sesi login (ADR-0010).
4. Browser web (HP/PC) tidak dapat membaca MAC address perangkat karena dibatasi sistem operasi dan browser.

## Keputusan

1. **Tabel `public_link_visits` & Isolasi `owner_id`:**
   - Menambahkan enum `public_link_type` (`catalog`, `project`) dan tabel `public_link_visits` dengan kolom `owner_id` yang selalu di-resolve di server dari `public_catalog_shares.owner_id` atau `public_project_shares.owner_id`.
   - Menyimpan `link_label_snapshot` agar histori kunjungan tetap terbaca meskipun link atau perumahan diubah/dihapus (`onDelete: "set null"`).
   - Endpoint internal `GET /api/visitors` wajib melalui `requireApiSession`, selalu memfilter `WHERE owner_id = session.user.id`, dan mengirim `Cache-Control: private, no-store, must-revalidate` serta `Vary: Cookie`.
2. **Deteksi Perangkat Hibrida & Deduplikasi Harian WIB:**
   - Menggunakan tanggal kunjungan dalam zona waktu `Asia/Jakarta` (`YYYY-MM-DD`, `+07:00`).
   - Memakai dual-check harian per `(owner_id, target_key, visit_date)`:
     - Token perangkat anonim UUID di `localStorage` (`dp_pub_vid_v1`) yang di-hash SHA-256 salted (`visitor_key`).
     - Fallback / dual-check `ip_hash` (salted SHA-256) + `ua_signature` (`deviceType|osName|browserName`) untuk mencegah duplikasi saat mode Incognito pada jaringan yang sama.
   - Akses ulang di hari yang sama memperbarui `hit_count` dan `last_visited_at` tanpa menambah baris kunjungan baru.
   - Alamat IP yang ditampilkan kepada pengguna selalu disamarkan (`ip_masked`, misal `103.47.xxx.xxx`).
3. **Aturan Hitung & Zero-Session Compliance:**
   - Deduplikasi dihitung **per link per hari** (Opsi 1A).
   - Kunjungan ke halaman detail perumahan yang berasal dari link katalog (`/katalog/[id]/perumahan/[projectId]` atau `/publik/[id]?fromCatalog=...`) dicatat pada link katalog induknya agar tidak terhitung ganda (Opsi 2A).
   - Pencatatan dipicu dari browser nyata via `POST /api/public/visit` (dilengkapi filter bot/preview WhatsApp, rate limit per IP, `isCrossSitePostBlocked`, `credentials: "omit"`, `referrerPolicy: "no-referrer"`) hanya 1 kali saat halaman pertama berhasil dimuat, bukan pada polling `useRealtimeSync`.
   - Kunjungan pemilik link sendiri saat membuka URL publik tetap tercatat normal sesuai isolasi zero-session ADR-0010 (Opsi 4A).

## Konsekuensi

- Setiap akun sales dapat memantau performa link publiknya di `/pengunjung` (tombol ikon `Users` di antara toggle tema dan tombol notifikasi pada topbar) tanpa risiko kebocoran data lintas akun.
- Keterbatasan alami web tetap berlaku: satu pengguna yang berganti browser sekaligus berganti jaringan internet di hari yang sama dapat tercatat sebagai dua kunjungan berbeda.
