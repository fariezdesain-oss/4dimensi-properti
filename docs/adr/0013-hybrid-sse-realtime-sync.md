# ADR-0013: Sinkronisasi Data dan Notifikasi Realtime Berbasis SSE Hibrida

- **Status:** Diterima
- **Tanggal:** 2026-12-24

## Konteks

Aplikasi sebelumnya mengandalkan polling interval independen di tiap halaman (Dashboard 45 detik, Detail Perumahan 20 detik, Unit & Riwayat 15 detik, Notifikasi 8 detik). Dampaknya:

1. Perubahan CRUD perumahan, CRUD unit, status **Terjual**, **Dibooking**, dan pembatalan status baru muncul di layar sales lain setelah jeda 8 sampai 45 detik bila Web Push tidak aktif.
2. Mutasi dari browser belum memanggil `emitRealtimeDataUpdate()`, sehingga tab lain pada perangkat yang sama tidak ikut tersinkron seketika.
3. Sinyal pembaruan pada `useRealtimeSync` bisa hilang bila tiba saat fetch sebelumnya masih berjalan (`inFlightRef = true`).
4. Judul toast pada `NotificationRealtimeBridge` belum mencakup seluruh tipe notifikasi CRUD dan pembatalan status.
5. Pelaku aksi masih berisiko menerima notifikasi push atau toast atas aksinya sendiri.

## Keputusan

1. **SSE Hibrida (In-Memory Bus + Smart DB Cursor + Web Push) tanpa layanan eksternal:**
   - `src/lib/realtime-bus.ts` menyediakan pub/sub in-memory berbasis singleton `globalThis` (`__dpRealtimeBus`) agar event dari `logActivity` dan `scheduleWebPushNotifications` langsung terkirim (< 200 ms) pada instance yang sama.
   - `GET /api/realtime/stream` menjalankan Server-Sent Events terautentikasi (`requireApiSession`), memeriksa cursor ringan (`activity_log` dan `notifications` terfilter `target_user_id`) setiap 2 detik untuk sinkronisasi lintas instance Vercel/Neon, mengirim heartbeat 15 detik, dan menutup koneksi dengan rapi di 50 detik agar `EventSource` melakukan auto-reconnect mulus.
   - Saat tab browser tersembunyi atau offline, koneksi SSE ditutup otomatis dan tersambung ulang ketika tab kembali aktif.
   - Fallback polling tetap dipertahankan di `NotificationRealtimeBridge` (12 detik saat SSE tersambung, 8 detik saat terputus).

2. **Supresi Toast & Web Push untuk Pelaku Aksi Sendiri (Opsi 2A):**
   - `sendWebPushToAllSubscribers` mendukung opsi `{ excludeUserId }` dan `dispatchWebPushNotifications` mengecualikan `actorId` untuk notifikasi tim.
   - `NotificationRealtimeBridge` menerima `currentUserId` dari layout terlindungi (`src/app/(app)/layout.tsx`), tetap memicu `emitRealtimeDataUpdate()` untuk semua event baru, namun hanya memutar suara dan menampilkan toast untuk item yang bukan berasal dari `currentUserId`.
   - Riwayat notifikasi tetap tersimpan normal di tabel `notifications` dan tetap tampil di halaman `/notifikasi`.

3. **Sinkronisasi Versi Ringan untuk Halaman Publik (Opsi 3A):**
   - `GET /api/public/sync-version` mengembalikan cursor versi terbaru (`createdAt:id`) dengan rate limit publik dan header `Cache-Control: no-store`.
   - Hook `usePublicVersionSync` pada `/katalog/[id]` dan `PublicProjectDetailView` memeriksa versi tiap 5 detik hanya saat tab terlihat dan memuat ulang data penuh hanya ketika versi benar-benar berubah.

4. **Antrean Aman `useRealtimeSync` dan Siaran Lintas-Tab:**
   - `useRealtimeSync` menyimpan sinyal yang datang saat `inFlightRef = true` dalam `queuedRef` / `queuedForceRef` agar perubahan beruntun tidak pernah terbuang.
   - Semua handler mutasi CRUD perumahan, unit, status terjual/booking, dan developer memanggil `emitRealtimeDataUpdate()`.

## Konsekuensi

- Tidak membutuhkan akun pihak ketiga, API key baru, maupun migrasi skema database.
- Isolasi notifikasi privat (`target_user_id`, misalnya `maps_request`) tetap dijaga di bus listener, cursor query, dan pengiriman Web Push.
- Penambahan beban database per tab aktif hanya query indeks `LIMIT 1` pada `activity_log` dan `notifications` selama tab terlihat.
