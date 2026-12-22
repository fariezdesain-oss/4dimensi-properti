# Panduan Setup Pengirim Email Lupa Password (Google Apps Script, 100% Gratis)

Aplikasi **4Dimensi Properti** mengirim email reset password melalui **Google Apps Script Web App** (`MailApp.sendEmail`), bukan SMTP. Metode ini 100% gratis, tidak membutuhkan kartu kredit, tidak membutuhkan domain custom, tidak memakai App Password Gmail, dan tidak mudah diblokir IP Vercel.

Kuota gratis akun Gmail biasa: **100 penerima email per hari** (cukup untuk kebutuhan reset password tim sales dan Admin).

---

## Langkah 1: Buat Project di Google Apps Script

1. Buka [https://script.google.com](https://script.google.com) dan login menggunakan akun Gmail yang ingin dijadikan pengirim (misalnya `4dimensia@gmail.com` atau akun Gmail khusus notifikasi).
2. Klik tombol **New project** (Project baru).
3. Ganti nama project di kiri atas menjadi misalnya `4Dimensi Mailer`.

---

## Langkah 2: Tempel Kode Script

Hapus isi bawaan di file `Code.gs`, lalu tempel kode berikut:

```javascript
function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || '{}');
    var expectedSecret = PropertiesService
      .getScriptProperties()
      .getProperty('MAILER_SECRET');

    if (!expectedSecret || payload.secret !== expectedSecret) {
      return jsonResponse({ ok: false, error: 'Unauthorized' });
    }

    var to = String(payload.to || '').trim();
    var subject = String(payload.subject || '').trim();
    var textBody = String(payload.textBody || '');
    var htmlBody = String(payload.htmlBody || '');
    var fromName = String(payload.fromName || '4Dimensi Properti').trim();

    if (!to || !subject) {
      return jsonResponse({ ok: false, error: 'Recipient and subject required' });
    }

    MailApp.sendEmail({
      to: to,
      subject: subject,
      body: textBody,
      htmlBody: htmlBody || undefined,
      name: fromName,
    });

    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : 'Unknown error',
    });
  }
}
```

Klik ikon **Save** (`Ctrl+S`).

---

## Langkah 3: Simpan Kunci Rahasia (`MAILER_SECRET`)

1. Buat string acak minimal 32 karakter (jangan memakai password Gmail Anda). Contoh cepat di PowerShell Windows:
   ```powershell
   [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Minimum 0 -Maximum 256 }))
   ```
2. Di Google Apps Script, klik ikon gerigi **Project Settings** di menu kiri.
3. Gulir ke bagian **Script Properties**, lalu klik **Add script property**.
   - **Property:** `MAILER_SECRET`
   - **Value:** tempel string acak yang baru Anda buat.
4. Klik **Save script properties**.

---

## Langkah 4: Deploy sebagai Web App

1. Klik tombol biru **Deploy** di kanan atas, lalu pilih **New deployment**.
2. Klik ikon gerigi di samping *Select type*, pilih **Web app**.
3. Isi konfigurasi berikut:
   - **Description:** `4Dimensi Password Reset Mailer`
   - **Execute as:** `Me` (email Gmail Anda)
   - **Who has access:** `Anyone`
   *(Aman karena script tetap menolak semua request yang tidak membawa `MAILER_SECRET` yang cocok.)*
4. Klik **Deploy**.
5. Saat diminta izin (**Authorize access**):
   - Pilih akun Gmail Anda.
   - Jika muncul layar peringatan *"Google hasn't verified this app"*, klik **Advanced** lalu klik **Go to 4Dimensi Mailer (unsafe)** (aman karena script ini milik Anda sendiri).
   - Klik **Allow**.
6. Salin **Web app URL** yang berakhiran `/exec`.

---

## Langkah 5: Pasang di `.env.local` dan Vercel

Tambahkan 3 variabel berikut di file `.env.local` (untuk lokal) dan di **Vercel Dashboard → Project → Settings → Environment Variables** (lalu lakukan Redeploy):

```env
GOOGLE_APPS_SCRIPT_MAILER_URL="https://script.google.com/macros/s/XXXXXXXX/exec"
GOOGLE_APPS_SCRIPT_MAILER_SECRET="string-acak-yang-sama-dengan-MAILER_SECRET"
MAILER_FROM_NAME="4Dimensi Properti"
```

---

## Cara Cek Setelah Dipasang

1. Buka halaman `/masuk`, klik tautan **Lupa password?**.
2. Masukkan email akun yang terdaftar, lalu klik **Kirim Tautan Reset**.
3. Periksa Inbox (atau folder Spam/Promosi pada pengiriman pertama) untuk email berjudul **Reset Password Akun 4Dimensi Properti**.
4. Klik tombol **Buat Password Baru** di email, simpan password baru (minimal 8 karakter), lalu masuk kembali lewat `/masuk`.

> **Catatan:** Jika suatu hari Anda memperbarui kode `Code.gs`, gunakan **Deploy → Manage deployments → Edit → New version → Deploy** agar URL `/exec` tetap sama.

> **Berpindah ke Resend di masa depan:** Jika nanti sudah memiliki domain custom sendiri, Anda cukup mengganti implementasi `sendPasswordResetEmail` di `src/lib/mailer.ts` tanpa mengubah halaman UI maupun database.
