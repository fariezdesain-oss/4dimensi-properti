# ADR 0010: Isolasi Total Link Publik & Pengamanan Tingkat Lanjut

- **Status:** Diterima
- **Tanggal:** 2026-12-21

## Konteks

Link publik aplikasi (`/katalog/*`, `/publik/*`, `/brosur/*`, dan `/api/public/*`) sebelumnya masih memiliki beberapa titik temu dengan aplikasi internal tim sales:
1. Fallback ke raw `projects.id` memungkinkan bypass kunci Google Maps katalog, bypass link nonaktif (`isActive: false`), dan akses ke proyek yang belum dibagikan.
2. Endpoint brosur publik belum memfilter `mapsUrl` berdasarkan `projects.hideMaps`, konteks katalog (`?fromCatalog`), maupun `showMapsQr`.
3. Service Worker, PWA manifest, dan metadata internal aktif pada semua halaman sehingga notifikasi push berpotensi membajak tab publik dan halaman error mengarahkan klien ke `/masuk` atau `/`.
4. Respons katalog/detail membocorkan `publicDetailShareId` / `shareId` lintas konteks dan belum menerapkan security headers ketat, sanitasi protokol URL eksternal, maupun rate limiting per IP.
5. Pendaftaran akun baru (`/daftar`) terbuka tanpa opsi pembatasan kode undangan untuk tim sales internal.

## Keputusan

1. **Zero-Session Public Sandbox:**
   - `src/proxy.ts` menghapus header `cookie` dan `authorization` untuk semua request `/api/public/*` sehingga endpoint publik tidak pernah menerima konteks sesi user/sales.
   - Seluruh `fetch("/api/public/...")` di sisi klien menggunakan `credentials: "omit"` dan `referrerPolicy: "no-referrer"`.
   - Security headers ketat diterapkan di `src/proxy.ts`: CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`, `Permissions-Policy: camera=(), ...`, dan `Cross-Origin-Resource-Policy: same-origin` (khusus `/api/public/*`).
2. **Isolasi PWA, Service Worker, & Navigasi:**
   - `manifest: "/manifest.json"` dan metadata internal dipindahkan dari `src/app/layout.tsx` ke `src/app/(app)/layout.tsx` dan `src/app/(auth)/layout.tsx`.
   - Layout publik khusus (`katalog/layout.tsx`, `publik/layout.tsx`, `brosur/layout.tsx`) memakai metadata publik netral dengan `robots: noindex, nofollow`.
   - `SerwistClientProvider` tidak dipasang pada path publik; `src/app/sw.ts` menyaring tab publik/auth via `filterInternalAppClients` sebelum mengirim `postMessage` atau memfokuskan tab pada `notificationclick`.
   - Saat logout, cache `catalog-read-apis` dibersihkan dari Cache Storage.
   - Link menuju `/masuk` pada halaman brosur publik dan `/` pada halaman offline dihapus.
3. **Strict Share-ID Only & Penguncian Maps Server-Side:**
   - Fallback raw `projects.id` dihapus total pada `getPublicProjectById`, `getPublicBrochureById`, `GET /api/public/project/[id]/maps-access`, dan `POST /api/public/project/[id]/maps-request`.
   - `getPublicBrochureById` menyaring `mapsUrl` di server saat `projects.hideMaps`, `forceHideMaps` (`?fromCatalog`), atau `showMapsQr: false`.
   - Field `publicDetailShareId` dihapus dari respons katalog, `shareId` disetel `null` pada detail katalog, dan override `?previewLayout=` dihapus.
   - Notifikasi `maps_request` tetap dikirim ke `ownerId` pemilik link ketika Maps terkunci; ketika Maps dibuka oleh pemilik link, `maps-access` mengembalikan URL aman untuk langsung dibuka klien.
4. **Defense-in-Depth & Proteksi `/daftar`:**
   - Sanitasi protokol URL eksternal (`http:`/`https:` saja) terpusat di `src/lib/url-safety.ts`.
   - Sliding-window rate limiter berbasis IP (`src/lib/public-rate-limit.ts`) dan pemblokiran `sec-fetch-site: cross-site` pada POST publik.
   - Hardening `src/lib/auth.ts`: fail-fast secret production (>=32 karakter) dan cookie `httpOnly`, `sameSite: "lax"`, `secure` (production).
   - Opsi `SALES_INVITE_CODE` di `src/lib/invite-code.ts` dan `/api/auth/[...all]` untuk membatasi pendaftaran `/daftar` dengan perbandingan digest `timingSafeEqual`.

## Konsekuensi

- Tautan lama yang menggunakan raw `projects.id` akan mengembalikan `404` / "Tidak Tersedia" dan wajib menggunakan link baru (`shareId` / `brochureId`).
- Pengunjung publik benar-benar terisolasi dari sesi, cache, dan Service Worker tim sales.
- Bila `SALES_INVITE_CODE` disetel di environment production, pendaftaran tim sales hanya dapat dilakukan dengan kode undangan valid.
