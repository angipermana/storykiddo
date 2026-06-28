# PRD — Personalized AI Storybook Web App
**Versi:** 1.1 — Shared Hosting Edition  
**Tanggal:** Juni 2026  
**Status:** Draft — siap untuk development  
**Hosting:** Hostinger Business Shared Hosting (Node.js enabled)

> ⚠️ Versi ini disesuaikan untuk Hostinger Shared Hosting Business Plan.
> Redis dan Puppeteer tidak tersedia — diganti dengan alternatif pure JS yang kompatibel.

---

## 1. Overview & Visi Produk

### Apa ini?
Web app yang memungkinkan orang tua membuat **buku cerita bergambar personal** di mana foto anak mereka diproses oleh AI menjadi tokoh utama di dalam ilustrasi cerita yang sudah disiapkan.

### Masalah yang dipecahkan
- Buku cerita anak yang ada di pasaran bersifat generik — tidak personal
- Orang tua ingin kenangan unik dan bermakna untuk anaknya
- Tidak ada solusi yang mudah, cepat, dan terjangkau untuk membuat buku cerita personal di Indonesia

### Target pasar
- Orang tua anak usia 2–10 tahun
- Pemberi hadiah (ultah, wisuda TK/SD, aqiqah, lebaran)
- Pasar utama: Indonesia — ekspansi ke Asia Tenggara di fase berikutnya

### Proposisi nilai
> "Upload foto anak kamu, pilih tema cerita, dan dalam hitungan menit — si kecil jadi bintang utama di buku ceritanya sendiri."

---

## 2. Tech Stack (Shared Hosting Compatible)

| Komponen | Teknologi | Catatan |
|---|---|---|
| Backend | Node.js + Express.js | Max 5 app di Business plan |
| Frontend | EJS templating + Vanilla JS | Server-side render |
| Database | Supabase (PostgreSQL) | Integrasi resmi tersedia di hPanel |
| Storage | Supabase Storage | Foto upload + PDF hasil |
| Auth | Supabase Auth (email + Google OAuth) | JWT-based |
| AI Face Engine | Replicate API (webhook mode) | Async via webhook, tidak block server |
| PDF Generator | **pdf-lib** (pure JavaScript) | ✅ Ganti Puppeteer — no binary needed |
| Background Job | **Supabase DB Queue** (polling) | ✅ Ganti Bull+Redis — no Redis needed |
| Payment | Midtrans (lokal Indonesia) | GoPay, QRIS, bank transfer |
| Email | Resend API | Lebih reliable dari SMTP di shared hosting |
| Hosting | Hostinger Business Shared Hosting | Deploy via GitHub auto-redeploy |

### Kenapa ganti dari versi VPS?

| Komponen Lama | Masalah di Shared Hosting | Solusi Baru |
|---|---|---|
| Bull + Redis | Redis tidak tersedia di shared hosting | Supabase DB Queue + polling |
| Puppeteer | Butuh binary Chrome, diblokir | pdf-lib (100% JavaScript) |
| SMTP langsung | Sering diblokir / masuk spam | Resend API (transactional email) |
| Background worker permanen | Entry Process limit ketat | Webhook dari Replicate + cron job |

### Cara kerja background job tanpa Redis
Karena tidak ada Redis, kita gunakan **Supabase tabel sebagai queue** + **Cron job ringan**:

```
1. User submit order → row masuk ke tabel `job_queue` dengan status 'pending'
2. Cron job (setiap 30 detik via setInterval di app.js) → ambil 1 job pending
3. Kirim request ke Replicate API → dapat prediction_id
4. Replicate selesai → kirim webhook ke endpoint kita
5. Webhook handler → update status, generate PDF, simpan, notif email
```

Tidak ada Redis, tidak ada background process terpisah — semua jalan di satu Express app.

---

## 3. User Persona

### Persona 1 — Ibu Sari (target utama)
- Ibu rumah tangga, 28–38 tahun
- Aktif di Instagram dan TikTok
- Sering cari hadiah unik dan personal untuk anaknya
- Tidak terlalu tech-savvy — butuh UI yang sangat simpel
- Rela bayar Rp 25.000–75.000 untuk sesuatu yang memorable

### Persona 2 — Tante/Om Pemberi Hadiah
- Kerabat yang mau kasih hadiah beda dari biasanya
- Butuh konfirmasi cepat bahwa prosesnya berhasil

---

## 4. User Journey

### Alur utama (Happy Path)

```
Landing Page
    ↓
Daftar / Login (email atau Google)
    ↓
Upload 2–3 foto anak (wajah jelas)
    ↓
Pilih tema cerita
  [GRATIS] 1 tema tersedia tanpa bayar
  [PREMIUM] tema lain → bayar dulu
    ↓
Review & konfirmasi (nama anak, tema)
    ↓
Order masuk ke DB Queue
    ↓
Cron job ambil order → kirim ke Replicate API
    ↓
Replicate selesai → webhook callback ke server
    ↓
Server generate PDF dengan pdf-lib → simpan ke Supabase Storage
    ↓
Kirim email notifikasi via Resend API
    ↓
User buka link → Preview / Download PDF
```

### State proses buku
```
PENDING_PAYMENT → PAID → QUEUED → PROCESSING → GENERATING_PDF → COMPLETED
                                                               ↘ FAILED (retry 2x)
```

---

## 5. Fitur Per Fase

### Fase 1 — MVP (target: 6 minggu)

**Auth & User Management**
- Register dengan email + verifikasi
- Login Google OAuth
- Halaman profil sederhana
- Riwayat pesanan

**Upload Foto**
- Upload 2–3 foto anak (JPG/PNG, max 5MB per foto)
- Validasi: format dan ukuran file
- Preview foto sebelum proses
- Simpan ke Supabase Storage

**Tema Cerita**
- Minimum 3 tema untuk MVP:
  - "Petualangan di Hutan Ajaib" (GRATIS — tema default)
  - "Bajak Laut Kecil yang Berani" (PREMIUM)
  - "Putri/Pangeran Kerajaan Bintang" (PREMIUM)
- Setiap tema terdiri dari 8–10 halaman ilustrasi
- Tiap halaman: ilustrasi (JPG) + teks narasi

**Proses AI (Shared Hosting Compatible)**
- Job masuk ke tabel `job_queue` di Supabase
- Cron job ringan (setInterval 30 detik) ambil job satu per satu
- Kirim foto ke Replicate API — gunakan webhook mode (tidak polling)
- Replicate callback ke `/webhooks/replicate` saat setiap halaman selesai
- Setelah semua halaman done → trigger PDF generation
- Retry otomatis max 2x jika gagal

**Generate PDF (pdf-lib — pure JS)**
- Buat dokumen PDF ukuran A4
- Tiap halaman: gambar ilustrasi background + gambar karakter hasil AI overlay
- Teks narasi di bagian bawah halaman (embedded font)
- Cover halaman pertama dengan nama anak
- Watermark diagonal "PREVIEW" untuk versi gratis
- Output: file PDF binary, upload ke Supabase Storage

**Freemium & Pembayaran**
- 1 buku gratis per akun (seumur hidup)
- Harga per buku premium: Rp 35.000
- Payment via Midtrans (GoPay, QRIS, transfer bank, kartu kredit)
- Download tersedia setelah pembayaran sukses

**Email Notifikasi (Resend API)**
- Email "Buku kamu sedang diproses" saat order masuk
- Email "Buku kamu sudah siap!" + link download saat selesai
- Email "Maaf, ada kendala" + info retry jika gagal

**Admin Panel (minimal)**
- Dashboard pesanan masuk + status
- Statistik sederhana (total pesanan, revenue)
- Tombol manual retry untuk order gagal

---

### Fase 2 — Growth (target: bulan 3–4)

- 10+ tema cerita
- Preview buku online (flip-book style)
- Nama anak masuk ke teks narasi tiap halaman
- Bagikan link preview ke WhatsApp/Instagram
- Program referral
- Subscription bulanan: Rp 79.000/bulan — 5 buku/bulan
- Pilihan gender tokoh
- Upgrade ke VPS jika volume order sudah > 50/hari

---

### Fase 3 — Video (target: bulan 5–6)

- Animasi buku jadi video slideshow MP4
- Narasi/dubbing otomatis (TTS bahasa Indonesia)
- Pilihan musik latar bebas copyright
- Export dan kirim via email
- Harga video: Rp 75.000 / bundling buku+video: Rp 90.000
- Fase ini kemungkinan butuh upgrade ke VPS karena proses video lebih berat

---

## 6. Database Schema (Supabase / PostgreSQL)

```sql
-- Users (di-manage Supabase Auth, extend dengan tabel ini)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id),
  full_name TEXT,
  phone TEXT,
  free_book_used BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tema cerita yang tersedia
CREATE TABLE themes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  cover_image_url TEXT,
  is_free BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  page_count INT DEFAULT 10,
  price_idr INT DEFAULT 35000,
  gender TEXT CHECK (gender IN ('neutral', 'male', 'female')) DEFAULT 'neutral',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pesanan buku
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id),
  theme_id UUID REFERENCES themes(id),
  child_name TEXT NOT NULL,
  child_gender TEXT CHECK (child_gender IN ('male', 'female')),
  status TEXT CHECK (status IN (
    'pending_payment', 'paid', 'queued',
    'processing', 'generating_pdf', 'completed', 'failed'
  )) DEFAULT 'pending_payment',
  is_free BOOLEAN DEFAULT FALSE,
  payment_id TEXT,
  payment_method TEXT,
  amount_idr INT DEFAULT 0,
  pdf_url TEXT,
  pdf_watermark_url TEXT,
  retry_count INT DEFAULT 0,
  error_message TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Foto yang diupload per pesanan
CREATE TABLE order_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  file_name TEXT,
  file_size INT,
  is_primary BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ✅ BARU: Queue job pengganti Redis/Bull
-- Cron job polling tabel ini setiap 30 detik
CREATE TABLE job_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT CHECK (status IN ('pending', 'picked', 'processing', 'done', 'failed')) DEFAULT 'pending',
  retry_count INT DEFAULT 0,
  picked_at TIMESTAMPTZ,     -- kapan cron ambil job ini
  next_retry_at TIMESTAMPTZ, -- untuk retry delay
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Log proses AI per halaman (dari Replicate webhook)
CREATE TABLE processing_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  page_number INT,
  status TEXT CHECK (status IN ('pending', 'processing', 'done', 'failed')),
  replicate_prediction_id TEXT,
  output_image_url TEXT,
  error_message TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pembayaran
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id),
  user_id UUID REFERENCES profiles(id),
  midtrans_order_id TEXT UNIQUE,
  midtrans_transaction_id TEXT,
  amount_idr INT NOT NULL,
  payment_type TEXT,
  status TEXT CHECK (status IN ('pending', 'success', 'failed', 'expired', 'refunded')),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 7. API Endpoints

### Auth
```
POST /auth/register
POST /auth/login
GET  /auth/google
GET  /auth/callback
POST /auth/logout
```

### Upload & Order
```
POST /api/orders                    -- Buat pesanan baru
POST /api/orders/:id/photos         -- Upload foto (multipart)
GET  /api/orders/:id                -- Status pesanan
GET  /api/orders/:id/preview        -- URL preview PDF
GET  /api/orders/:id/download       -- Download PDF final (auth + bayar)
GET  /api/orders                    -- Semua pesanan user
```

### Tema
```
GET  /api/themes                    -- List semua tema aktif
GET  /api/themes/:slug              -- Detail tema
```

### Pembayaran
```
POST /api/payments/initiate         -- Buat transaksi Midtrans
POST /api/payments/notification     -- Webhook dari Midtrans
GET  /api/payments/:id/status       -- Cek status bayar
```

### Webhooks (dari Replicate)
```
POST /webhooks/replicate            -- ✅ BARU: Callback dari Replicate saat gambar selesai
```

### Admin
```
GET  /admin/dashboard
GET  /admin/orders
GET  /admin/orders/:id
PUT  /admin/orders/:id/retry        -- Manual retry order gagal
```

---

## 8. Struktur Folder Project

```
storybook-app/
├── src/
│   ├── routes/
│   │   ├── auth.js
│   │   ├── orders.js
│   │   ├── themes.js
│   │   ├── payments.js
│   │   ├── webhooks.js             -- ✅ BARU: Replicate webhook handler
│   │   └── admin.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── orderController.js
│   │   ├── paymentController.js
│   │   ├── webhookController.js    -- ✅ BARU
│   │   └── adminController.js
│   ├── services/
│   │   ├── supabaseService.js      -- Koneksi & query Supabase
│   │   ├── replicateService.js     -- Kirim ke Replicate API (webhook mode)
│   │   ├── pdfService.js           -- ✅ Generate PDF dengan pdf-lib (bukan Puppeteer)
│   │   ├── midtransService.js      -- Payment gateway
│   │   ├── emailService.js         -- ✅ Kirim email via Resend API
│   │   └── storageService.js       -- Upload/download Supabase Storage
│   ├── jobs/
│   │   └── cronWorker.js           -- ✅ BARU: setInterval polling job_queue tiap 30 detik
│   ├── middleware/
│   │   ├── auth.js                 -- Verifikasi JWT Supabase
│   │   ├── upload.js               -- Multer config (disk storage)
│   │   └── adminOnly.js
│   ├── views/                      -- EJS templates
│   │   ├── layouts/
│   │   ├── pages/
│   │   └── partials/
│   ├── public/                     -- Static assets
│   │   ├── css/
│   │   ├── js/
│   │   └── images/
│   └── app.js                      -- Entry point Express + start cronWorker
├── themes/                         -- Template cerita per tema
│   ├── hutan-ajaib/
│   │   ├── meta.json
│   │   ├── assets/
│   │   │   ├── bg-01.jpg           -- Ilustrasi background per halaman
│   │   │   ├── bg-02.jpg
│   │   │   └── ...
│   │   └── pages.json              -- Posisi karakter per halaman
├── .env
├── .env.example
├── package.json
└── README.md
```

---

## 9. Detail Implementasi Kunci

### A. Cron Worker (pengganti Bull+Redis)

```javascript
// src/jobs/cronWorker.js
const { createClient } = require('@supabase/supabase-js')
const replicateService = require('../services/replicateService')

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

async function processNextJob() {
  // Ambil 1 job pending yang belum di-pick
  const { data: job } = await supabase
    .from('job_queue')
    .select('*, orders(*)')
    .eq('status', 'pending')
    .lte('next_retry_at', new Date().toISOString())
    .order('created_at', { ascending: true })
    .limit(1)
    .single()

  if (!job) return // tidak ada job, skip

  // Tandai sebagai 'picked' supaya cron berikutnya tidak ambil job yang sama
  await supabase.from('job_queue').update({
    status: 'picked',
    picked_at: new Date().toISOString()
  }).eq('id', job.id)

  // Kirim ke Replicate (webhook mode — tidak tunggu hasil di sini)
  await replicateService.startProcessing(job.orders)
}

// Jalankan setiap 30 detik
function startCronWorker() {
  console.log('Cron worker started — polling every 30 seconds')
  setInterval(processNextJob, 30000)
  processNextJob() // jalankan sekali saat startup
}

module.exports = { startCronWorker }
```

### B. PDF Generator dengan pdf-lib (pengganti Puppeteer)

```javascript
// src/services/pdfService.js
const { PDFDocument, rgb, StandardFonts } = require('pdf-lib')
const fetch = require('node-fetch')

async function generateBookPDF(order, pages, addWatermark = false) {
  const pdfDoc = await PDFDocument.create()
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)

  for (const page of pages) {
    // Tambah halaman A4
    const pdfPage = pdfDoc.addPage([595, 842]) // A4 dalam points

    // Embed gambar background ilustrasi
    const bgBytes = await fetch(page.backgroundUrl).then(r => r.arrayBuffer())
    const bgImage = await pdfDoc.embedJpg(bgBytes)
    pdfPage.drawImage(bgImage, { x: 0, y: 0, width: 595, height: 842 })

    // Embed gambar karakter hasil AI (face-swap)
    if (page.characterUrl) {
      const charBytes = await fetch(page.characterUrl).then(r => r.arrayBuffer())
      const charImage = await pdfDoc.embedPng(charBytes)
      const { x, y, width, height } = page.characterPosition
      pdfPage.drawImage(charImage, { x, y, width, height })
    }

    // Teks narasi di bagian bawah
    pdfPage.drawRectangle({
      x: 30, y: 30, width: 535, height: 70,
      color: rgb(1, 1, 1), opacity: 0.85
    })
    pdfPage.drawText(page.narration, {
      x: 40, y: 60, size: 14, font,
      color: rgb(0.1, 0.1, 0.1), maxWidth: 515
    })

    // Watermark untuk versi gratis
    if (addWatermark) {
      pdfPage.drawText('PREVIEW', {
        x: 150, y: 380, size: 80, font,
        color: rgb(0.8, 0.8, 0.8), opacity: 0.3,
        rotate: { type: 'degrees', angle: 45 }
      })
    }
  }

  return await pdfDoc.save() // return Uint8Array
}

module.exports = { generateBookPDF }
```

### C. Replicate Webhook Mode (tidak polling di server)

```javascript
// src/services/replicateService.js
const Replicate = require('replicate')

const replicate = new Replicate({ auth: process.env.REPLICATE_API_TOKEN })

async function startFaceSwap(photoUrl, backgroundUrl, orderId, pageNumber) {
  // Buat prediction dengan webhook — Replicate akan callback ke kita saat selesai
  const prediction = await replicate.predictions.create({
    model: process.env.REPLICATE_MODEL,
    input: {
      image: photoUrl,
      target_image: backgroundUrl,
    },
    // Replicate akan POST ke URL ini saat gambar selesai diproses
    webhook: `${process.env.APP_URL}/webhooks/replicate`,
    webhook_events_filter: ['completed']
  })

  // Simpan prediction_id untuk tracking
  return prediction.id
}

module.exports = { startFaceSwap }
```

### D. Email via Resend API (bukan SMTP)

```javascript
// src/services/emailService.js
const { Resend } = require('resend')
const resend = new Resend(process.env.RESEND_API_KEY)

async function sendBookReadyEmail(userEmail, childName, downloadUrl) {
  await resend.emails.send({
    from: 'Storybook App <hello@yourdomain.com>',
    to: userEmail,
    subject: `Buku cerita ${childName} sudah siap! 🎉`,
    html: `
      <h2>Halo!</h2>
      <p>Buku cerita <strong>${childName}</strong> sudah selesai dibuat.</p>
      <a href="${downloadUrl}" style="background:#6366f1;color:white;padding:12px 24px;border-radius:8px;text-decoration:none;">
        Download Buku Sekarang
      </a>
      <p>Link ini berlaku 24 jam.</p>
    `
  })
}

module.exports = { sendBookReadyEmail }
```

---

## 10. Alur Proses AI — Shared Hosting Version

```
1. User submit order & bayar
         ↓
2. Row masuk ke tabel job_queue (status: 'pending')
         ↓
3. Cron job (setiap 30 detik) ambil job pending
         ↓
4. Untuk setiap halaman tema (8–10 halaman):
   → Kirim foto + background ke Replicate API
   → Replicate beri prediction_id (tidak tunggu hasil)
   → Simpan prediction_id ke processing_logs
         ↓
5. Replicate selesai proses gambar
   → Replicate POST ke /webhooks/replicate
   → Server update processing_logs (status: done, image_url: ...)
         ↓
6. Cek: apakah semua halaman sudah done?
   → Jika YA → trigger generateBookPDF()
   → Jika TIDAK → tunggu webhook halaman berikutnya
         ↓
7. pdf-lib render PDF (background + karakter + teks)
         ↓
8. Upload PDF ke Supabase Storage
         ↓
9. Update orders (status: completed, pdf_url: ...)
10. Kirim email via Resend API
```

---

## 11. Freemium Logic

```javascript
async function checkFreeEligibility(userId, themeId) {
  const theme = await getTheme(themeId)
  if (theme.is_free) return { canProceed: true, isFree: true }

  const profile = await getProfile(userId)
  if (!profile.free_book_used) return { canProceed: true, isFree: true }

  return { canProceed: false, isFree: false, price: theme.price_idr }
}
```

**Aturan freemium:**
- Setiap akun dapat 1 buku gratis (sekali seumur hidup akun)
- Versi gratis: PDF dengan watermark diagonal "PREVIEW"
- Versi berbayar: PDF bersih tanpa watermark
- Harga per buku premium: Rp 35.000

---

## 12. Dependencies (package.json)

```json
{
  "dependencies": {
    "express": "^4.18.2",
    "ejs": "^3.1.9",
    "@supabase/supabase-js": "^2.39.0",
    "replicate": "^0.25.0",
    "pdf-lib": "^1.17.1",
    "midtrans-client": "^1.3.1",
    "resend": "^3.2.0",
    "multer": "^1.4.5-lts.1",
    "node-fetch": "^2.7.0",
    "dotenv": "^16.3.1",
    "express-session": "^1.17.3",
    "cookie-parser": "^1.4.6",
    "express-rate-limit": "^7.1.5",
    "helmet": "^7.1.0"
  }
}
```

**Tidak ada lagi:** `bull`, `ioredis`, `puppeteer`, `nodemailer`

---

## 13. Environment Variables

```env
# App
NODE_ENV=production
PORT=3000
APP_URL=https://yourdomain.com
SESSION_SECRET=your-super-secret-key

# Supabase
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Replicate AI
REPLICATE_API_TOKEN=your-replicate-token
REPLICATE_MODEL=fofr/face-to-many:latest

# Midtrans
MIDTRANS_SERVER_KEY=your-server-key
MIDTRANS_CLIENT_KEY=your-client-key
MIDTRANS_IS_PRODUCTION=false

# Resend (Email — ganti SMTP)
RESEND_API_KEY=re_your-resend-api-key

# Admin
ADMIN_EMAIL=admin@yourdomain.com
ADMIN_PASSWORD=your-admin-password
```

**Tidak ada lagi:** `REDIS_URL`, `SMTP_*`

---

## 14. Halaman / Pages yang Dibutuhkan

| Halaman | URL | Deskripsi |
|---|---|---|
| Landing page | `/` | Hero, cara kerja, testimoni, CTA |
| Register | `/register` | Form daftar + Google OAuth |
| Login | `/login` | Form login + Google OAuth |
| Dashboard user | `/dashboard` | Semua buku user |
| Buat buku — step 1 | `/create/upload` | Upload foto anak |
| Buat buku — step 2 | `/create/theme` | Pilih tema cerita |
| Buat buku — step 3 | `/create/review` | Konfirmasi + nama anak |
| Checkout | `/checkout/:orderId` | Ringkasan + tombol bayar |
| Status proses | `/orders/:id/status` | Polling status tiap 10 detik |
| Hasil buku | `/orders/:id` | Preview + tombol download |
| Admin dashboard | `/admin` | Statistik & manajemen |
| Admin orders | `/admin/orders` | List semua pesanan |

---

## 15. Non-Functional Requirements

**Performa**
- Halaman utama load < 2 detik
- Proses AI 1 buku: target selesai < 10 menit (lebih lambat dari VPS tapi acceptable)
- Cron worker ambil max 1 job per 30 detik (jaga Entry Process limit)

**Keamanan**
- Foto user hanya bisa diakses pemilik akun (Supabase RLS)
- URL PDF menggunakan signed URL (expired 24 jam)
- Rate limiting upload: max 5 request/menit per user
- Validasi file upload (type + ukuran)
- Verifikasi signature webhook dari Replicate

**Reliability**
- Auto-retry job gagal max 2x (delay 5 menit antar retry)
- Email notifikasi jika gagal total
- Backup database otomatis (Supabase built-in)

---

## 16. Definition of Done — Fase 1 MVP

- [ ] User bisa register & login (email + Google)
- [ ] User bisa upload 2–3 foto
- [ ] User bisa pilih dari 3 tema cerita
- [ ] Cron worker berhasil ambil job dan kirim ke Replicate
- [ ] Webhook Replicate diterima dan halaman tersimpan
- [ ] PDF berhasil di-generate dengan pdf-lib
- [ ] Freemium berjalan: 1 gratis, sisanya bayar
- [ ] Pembayaran via Midtrans berhasil end-to-end
- [ ] Email notifikasi terkirim via Resend
- [ ] Admin bisa lihat semua pesanan dan statusnya
- [ ] Deploy berhasil di Hostinger Business Shared Hosting via GitHub

---

## 17. Catatan Deploy ke Hostinger Shared Hosting

1. Push code ke GitHub repository
2. Di hPanel → Websites → Node.js App → Connect to GitHub
3. Set entry file: `src/app.js`
4. Set environment variables di hPanel (jangan taruh di `.env` yang di-push ke GitHub)
5. Connect Supabase langsung dari hPanel (ada integrasi resmi)
6. Pastikan `APP_URL` diisi dengan domain yang benar — penting untuk Replicate webhook!
7. Setelah deploy, cek log di hPanel untuk memastikan cron worker jalan

---

## 18. Prompt Awal untuk Vibe Coding

```
Saya ingin membangun web app personalized storybook menggunakan Node.js + Express + Supabase.
App ini akan di-deploy di Hostinger Business Shared Hosting (bukan VPS).

Batasan shared hosting yang harus diperhatikan:
- TIDAK bisa pakai Redis atau Bull Queue
- TIDAK bisa pakai Puppeteer (no binary Chrome)
- Background job menggunakan Supabase DB Queue + setInterval polling
- PDF generation menggunakan pdf-lib (pure JavaScript)
- Email menggunakan Resend API (bukan SMTP)

Berikut adalah PRD lengkapnya: [paste PRD ini]

Tolong mulai dengan:
1. Setup struktur folder project sesuai PRD
2. Inisialisasi package.json dengan dependencies yang sesuai (pdf-lib, resend, dll)
3. Setup koneksi Supabase
4. Buat file .env.example
5. Setup Express app dasar + start cronWorker

Gunakan CommonJS (require/module.exports), bukan ES modules.
Hosting: Hostinger Shared Hosting — tidak ada Redis, tidak ada Puppeteer.
```

---

*PRD v1.1 — Shared Hosting Edition. Update ke v2.0 saat upgrade ke VPS.*
