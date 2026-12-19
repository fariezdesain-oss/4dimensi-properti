# 4Dimensi Properti - Katalog Perumahan (PWA + MCP Server)

Aplikasi web **Progressive Web App (PWA)** berbahasa Indonesia untuk tim sales properti guna mencatat, memperbarui, membagikan brosur, dan menyajikan data perumahan, tipe unit, harga, stok, metode pembayaran, dan foto secara bersama. Dilengkapi **MCP Server read-only** terpisah per akun sales agar masing-masing agent AI / bot WhatsApp sales membaca katalog terbaru secara aman.

---

## Ringkasan Teknologi

- **Framework:** Next.js 16 (App Router) + TypeScript + Tailwind CSS v4
- **Database:** Neon PostgreSQL + Drizzle ORM (`@neondatabase/serverless` & `drizzle-kit`)
- **Autentikasi Pengguna:** Better Auth (Email + Password, sesi di PostgreSQL)
- **Media Foto:** Kompresi di browser (`browser-image-compression`, maks 1200 px) + signed upload ke Cloudinary (`w_600` & `w_1200`, `q_auto,f_auto`)
- **PWA & Baca Offline:** Web App Manifest (`public/manifest.json`) + Serwist (`@serwist/turbopack` + `serwist`) untuk cache baca katalog/detail offline; seluruh aksi ubah data dan rute autentikasi/MCP bersifat `NetworkOnly`
- **MCP Server:** `@modelcontextprotocol/sdk` (Streamable HTTP stateless di `/api/mcp/[slug]`, autentikasi Bearer API key per sales berbasis hash SHA-256)
- **Ekspor & Notifikasi Fase 3:** Pusat notifikasi dalam aplikasi (`notification_reads` per sales), pengaturan ambang stok menipis, brosur siap cetak PDF/bagikan, Web Push (VAPID opsional), dan ekspor satu arah ke Google Sheets API v4

---

## 1. Menyiapkan Environment Variable

Salin file `.env.example` menjadi `.env.local` untuk pengembangan lokal (jangan pernah commit `.env` atau `.env.local` ke Git):

```bash
cp .env.example .env.local
```

Daftar variabel yang diperlukan:

| Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | Ya | Connection string Neon PostgreSQL (`postgresql://...?sslmode=require`) |
| `BETTER_AUTH_SECRET` | Ya | Kunci rahasia acak minimal 32 karakter untuk menandatangani sesi Better Auth |
| `BETTER_AUTH_URL` | Ya | URL dasar aplikasi (`http://localhost:3000` saat lokal, atau `https://domain-anda.vercel.app` di produksi) |
| `CLOUDINARY_CLOUD_NAME` | Ya | Cloud name dari dashboard Cloudinary (paket gratis) |
| `CLOUDINARY_API_KEY` | Ya | API Key Cloudinary untuk signed upload |
| `CLOUDINARY_API_SECRET` | Ya | API Secret Cloudinary (hanya berjalan di server) |
| `VAPID_PUBLIC_KEY` | Opsional (Fase 3) | Public key VAPID untuk Web Push notifikasi browser |
| `VAPID_PRIVATE_KEY` | Opsional (Fase 3) | Private key VAPID untuk Web Push |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Opsional (Fase 3) | Isi JSON utuh dari service account Google Cloud (akses Google Sheets API) |
| `GOOGLE_SHEET_ID` | Opsional (Fase 3) | ID spreadsheet target (bagikan akses Editor Sheet ke email service account) |

> **Catatan Keamanan MCP:** Aplikasi ini **tidak memakai `MCP_API_KEY` global**. Setiap sales membuat URL MCP (`/api/mcp/[slug]`) dan API key pribadinya dari menu **Pengaturan -> Jalur MCP Saya**. Kunci asli hanya ditampilkan satu kali saat dibuat dan disimpan sebagai hash SHA-256 di tabel `mcp_connections`.

---

## 2. Menyiapkan Database Neon & Migrasi Drizzle

1. Buat project gratis di [Neon](https://neon.tech) dan salin `DATABASE_URL` ke `.env.local`.
2. Instal dependensi proyek:
   ```bash
   npm install
   ```
3. Terapkan migrasi skema database (tabel Better Auth + tabel domain properti) ke Neon PostgreSQL:
   ```bash
   npx drizzle-kit migrate
   ```
   *(Atau gunakan `npx drizzle-kit push` jika menyinkronkan skema langsung ke database pengembangan kosong.)*
4. Jalankan server pengembangan lokal:
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`, lalu daftar akun sales pertama lewat halaman `/daftar`.

*(Bila suatu saat mengubah konfigurasi Better Auth, regenerasi skema adapter memakai `npx auth@latest generate`.)*

---

## 3. Deploy ke Vercel & Portabilitas Hosting Lain

### Deploy ke Vercel (Rekomendasi Utama)

1. Push repositori kode ini ke GitHub/GitLab/Bitbucket (pastikan `.env.local` tidak ikut ter-commit).
2. Buat project baru di dashboard [Vercel](https://vercel.com) dan hubungkan repositori tersebut.
3. Masukkan seluruh environment variable dari `.env.example` pada menu **Project Settings -> Environment Variables** di Vercel.
   - Pastikan `BETTER_AUTH_URL` diisi URL produksi Vercel Anda (misalnya `https://data-properti-tim.vercel.app`).
4. Pastikan migrasi Drizzle (`npx drizzle-kit migrate`) sudah dijalankan ke database produksi `DATABASE_URL`.
5. Klik **Deploy**.

### Portabilitas ke Hosting Non-Vercel

Kode ini tidak terkunci pada fitur eksklusif Vercel: koneksi database memakai driver standar `@neondatabase/serverless` / PostgreSQL lewat Drizzle ORM dan seluruh endpoint adalah Next.js App Router Route Handler standar. Untuk memindahkan ke VPS, Railway, Render, atau Docker/Node server:

1. Siapkan environment variable yang sama pada platform tujuan.
2. Jalankan build & start standar Node.js:
   ```bash
   npm run build
   npm run start
   ```

---

## 4. Memasang Custom Connector MCP di Muse atau Agent AI Lain

Setiap sales memiliki jalur MCP pribadi sehingga rotasi atau pencabutan key satu sales tidak mengganggu sales lain, dan setiap endpoint membaca katalog tim yang sama (hanya-baca / read-only).

### Langkah Aktivasi per Sales

1. Masuk ke aplikasi menggunakan akun sales di `/masuk`.
2. Buka menu **Pengaturan -> Kelola URL & API Key MCP** (`/pengaturan/mcp`).
3. Tekan **Buat Jalur MCP Sekarang**.
4. Salin **URL Jalur MCP** (contoh: `https://domain-anda.vercel.app/api/mcp/budi-9f4a2c`) dan **API Key** yang hanya tampil satu kali.
5. Di Muse atau klien MCP lain yang mendukung Streamable HTTP:
   - **Transport:** `Streamable HTTP`
   - **URL Endpoint:** `https://domain-anda.vercel.app/api/mcp/<slug-sales>`
   - **Authentication / Header:** `Authorization: Bearer <API_KEY_PRIBADI>`

### Enam Tool Read-Only yang Tersedia

1. `cari_perumahan`: mencari perumahan berdasarkan kata kunci, daerah, jenis (`subsidi`/`komersil`), status bangunan, metode pembayaran, atau batas harga.
2. `detail_perumahan`: melihat detail lengkap satu perumahan (tanpa nomor kontak pribadi developer/catatan internal).
3. `daftar_unit`: daftar kelompok unit, blok, tipe, status bangunan, harga, dan stok.
4. `cek_stok`: ringkasan stok tersedia & total per perumahan/unit.
5. `info_pembayaran`: skema KPR, Cash, dan Tempo beserta DP, tenor, dan estimasi cicilan.
6. `foto_perumahan`: mengambil 1 hingga 5 URL foto terkompres Cloudinary (`w_600` thumbnail / `w_1200` full).

### Pengujian dengan MCP Inspector

Jalankan MCP Inspector secara lokal untuk memverifikasi isolasi antar sales:

```bash
npx @modelcontextprotocol/inspector
```

Skenario uji yang disarankan:
- Hubungkan ke jalur Sales A dengan key Sales A -> semua 6 tool berhasil membaca data.
- Hubungkan ke jalur Sales B dengan key Sales B -> berhasil membaca katalog bersama.
- Kirim key salah atau tanpa header `Authorization` -> ditolak HTTP `401`.
- Kirim key Sales A ke URL slug Sales B (key tertukar) -> ditolak HTTP `401`.
- Tekan **Cabut Jalur** pada Sales A lalu uji ulang URL Sales A -> ditolak HTTP `401`, sedangkan jalur Sales B tetap berjalan normal.

---

## 5. Instalasi PWA di Ponsel & Perilaku Offline

- **Chrome (Android):** Buka URL aplikasi -> ketuk menu tiga titik di pojok kanan atas -> pilih **Tambahkan ke Layar Utama / Install App**.
- **Safari (iOS):** Buka URL aplikasi -> ketuk tombol **Bagikan (Share)** -> pilih **Add to Home Screen**.
- Saat offline, katalog dan detail perumahan/unit yang sebelumnya pernah dibuka tetap dapat dibaca, disertai banner penanda offline. Seluruh tombol perubahan data (`Simpan`, `Terjual 1 Unit`, unggah foto, kelola MCP) ditahan sementara dengan pesan butuh koneksi agar input tidak hilang.

---

## 6. Perintah Verifikasi Pengembang

```bash
npx next typegen
npm run typecheck
npm test
npm run lint
npm run build
```
