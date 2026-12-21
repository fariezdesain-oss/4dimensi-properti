# ADR 0009: Notifikasi Privat Pemilik Link & Penguatan Isolasi Link Publik Per Akun

- **Status:** Diterima
- **Tanggal:** 2026-12-21

## Konteks

1. Sebelumnya, tabel `notifications` belum memiliki kolom penerima khusus (`target_user_id`), dan `dispatchWebPushNotifications` di `src/lib/notifications.ts` selalu memanggil `sendWebPushToAllSubscribers`. Akibatnya, ketika klien menekan tombol Google Maps (`maps_request`) pada link publik milik User A, notifikasi ikut masuk ke kotak notifikasi dan HP (PWA Web Push) seluruh akun sales lain.
2. Pada perangkat HP yang sama, proses logout belum melepas `PushSubscription` dari akun sebelumnya (`DELETE /api/push/subscribe`), dan sesi baru belum otomatis menyinkronkan ulang kepemilikan endpoint push perangkat yang aktif.
3. Di sisi manajemen link publik, query database dan API untuk `public_catalog_shares` serta `public_project_shares` sudah memfilter berdasarkan `owner_id = session.user.id`, tetapi matcher Service Worker (`src/app/sw.ts`) belum mencakup sub-path `/api/catalog/public-share/*` maupun `/api/profile`, dan modal manajemen link belum menampilkan indikator pemilik akun serta mereset state `shares` saat ditutup.

## Keputusan

1. **Kolom `notifications.target_user_id` (nullable, FK ke `user.id` `ON DELETE CASCADE`):**
   - `target_user_id = null` menandakan **Notifikasi Tim** (broadcast ke seluruh sales dan semua subscriber push).
   - `target_user_id = <ownerId>` menandakan **Notifikasi Privat Pemilik Link** (termasuk `maps_request` dari `/publik/[shareId]` maupun `/katalog/[catalogId]/perumahan/[projectId]`).
   - `dispatchWebPushNotifications` merutekan notifikasi bertarget ke `sendWebPushToUser(targetUserId, payload)` dan tidak memanggil `sendWebPushToAllSubscribers`.
2. **Throttle per tautan pada `maps-request` detail:**
   - Endpoint `POST /api/public/project/[id]/maps-request` memakai kunci throttle `share:<shareId>` (fallback `public:<projectId>` untuk tautan legacy tanpa `shareRow`), sehingga klik Maps pada link User A tidak menahan notifikasi klik Maps pada link User B untuk perumahan yang sama.
3. **Filter visibilitas ketat & header `private, no-store`:**
   - `GET /api/notifications` dan `POST /api/notifications/read` memakai kondisi `or(isNull(notifications.targetUserId), eq(notifications.targetUserId, session.user.id))`. Percobaan menandai baca notifikasi privat milik akun lain mengembalikan HTTP `404`.
   - `GET /api/notifications` menyertakan header `Cache-Control: private, no-store, must-revalidate` dan `Vary: Cookie`.
4. **Sinkronisasi & pelepasan `PushSubscription` perangkat (`src/lib/push-client.ts`):**
   - `syncActivePushSubscriptionToCurrentUser()` dipanggil saat `NotificationRealtimeBridge` mount untuk mengikat ulang endpoint push perangkat ke akun yang sedang login.
   - `detachCurrentDevicePushSubscription()` dipanggil best-effort sebelum `authClient.signOut()` di halaman Pengaturan dan `SignOutButton`.
5. **Penguatan isolasi Service Worker & UI modal:**
   - `src/app/sw.ts` menetapkan `NetworkOnly` untuk `pathname.startsWith("/api/catalog/public-share")` dan `pathname.startsWith("/api/profile")`.
   - `PublicCatalogShareModal` dan `PublicProjectShareModal` menampilkan label akun pemilik pada footer daftar link dan mengosongkan state `shares` saat modal ditutup.

## Konsekuensi

- Klik Maps dari klien pada link User A hanya memunculkan notifikasi in-app dan PWA Web Push pada akun User A.
- Notifikasi kolaborasi tim (stok menipis, unit terjual/dibooking, CRUD) tetap dibagikan ke seluruh akun sales.
- Setiap akun sales tetap memiliki ruang manajemen link publik katalog dan detail yang independen tanpa risiko cache lintas akun atau sisa state antar sesi.
