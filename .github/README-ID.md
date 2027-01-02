🌐 **Bahasa:**

[English](README.md) | Bahasa Indonesia

# Chativa - Dasbor Penyusunan, Pelatihan & Otomatisasi Pesan WhatsApp Berbasis AI

**Chativa adalah aplikasi web full-stack berbasis Next.js dan Supabase untuk menyusun pesan WhatsApp yang dipersonalisasi dengan Google Gemini, mempelajari gaya bahasa Anda dari profil gaya dan ekspor chat yang dianonimkan, mengelola kontak serta pengiriman massal CSV, dan mendukung pengiriman langsung maupun terjadwal melalui gateway pendamping Baileys.**

---

## Koneksi per pengguna (baca ini dulu)

Setiap pengguna menghubungkan layanannya sendiri di **Pengaturan → Integrasi akun**. Jika petunjuk lama di bawah berbeda, ikuti bagian ini.

1. Jalankan `supabase/admin-schema.sql` di proyek Supabase platform, lalu atur `SUPABASE_SERVICE_ROLE_KEY` dan `INTEGRATIONS_ENCRYPTION_KEY` di server.
2. Setiap pengguna menjalankan `supabase/user-schema.sql` di proyek Supabase kosong miliknya (pengganti `schema.sql` dan `step2.sql` sampai `step10.sql`).
3. Setiap pengguna menyimpan tautan dan service key Supabase, serta tautan dan kunci API Railway (`WA_GATEWAY_KEY` di gateway). Tautan harus alamat `https://` publik, sehingga gateway di `localhost` perlu tunnel.
4. Setiap pengguna membuat rahasia cron di Pengaturan, lalu memasukkan URL dan header `Authorization` yang ditampilkan ke tugas cron-job.org yang berjalan tiap menit.

Aplikasi web tidak lagi membaca `WA_GATEWAY_URL`, `WA_GATEWAY_KEY`, dan `CRON_SECRET`.

## Daftar Isi

- [Ringkasan & Fitur Utama](#ringkasan--fitur-utama)
- [Teknologi yang Digunakan](#teknologi-yang-digunakan)
- [Struktur Proyek](#struktur-proyek)
- [Persyaratan](#persyaratan)
- [Variabel Lingkungan (.env)](#variabel-lingkungan-env)
- [Pengaturan Database](#pengaturan-database)
- [Menjalankan Secara Lokal](#menjalankan-secara-lokal)
- [Deployment & Penjadwalan Otomatis](#deployment--penjadwalan-otomatis)
- [Pemecahan Masalah Autentikasi Railway & Folder Auth](#pemecahan-masalah-autentikasi-railway--folder-auth)
- [Catatan Keamanan](#catatan-keamanan)

---

## Ringkasan & Fitur Utama

- **Penyusunan Pesan AI (3 Opsi):** Menghasilkan 3 opsi pesan berformat WhatsApp per prompt melalui `POST /api/generate` menggunakan Google Gemini (default `gemini-3.5-flash-lite`), dengan pengaturan nada (`Friendly`, `Casual`, `Professional`, `Persuasive`), bahasa (`Indonesian`, `English`), panjang (`Short`, `Medium`, `Long`), dan emoji (`A few`, `None`, `Many`).
- **Profil Gaya & Distilasi Aturan Otomatis:** Buat profil gaya bernama dan hasilkan hingga 6 aturan gaya ringkas melalui `POST /api/distill` setelah profil memiliki minimal 10 pesan terkirim atau impor yang dicentang **Pakai untuk latihan**, dari maksimal 30 contoh terbaru. Jumlah **pesan disetujui** di tiap profil adalah semua pesan `sent` atau `imported` di dalamnya. **Lihat pesan** membuka Draf yang sudah disaring ke profil itu (Kontak punya tombol yang sama).
- **Pencarian Pesan Serupa Secara Semantik (`pgvector`):** Mengindeks hingga 20 pesan disetujui yang belum memiliki embedding setiap kali menyusun pesan menggunakan `models/gemini-embedding-2` (768 dimensi) dan menjalankan RPC `match_messages` di Supabase untuk mengambil 5 kecocokan terdekat (memprioritaskan riwayat penerima yang sama), dengan fallback otomatis ke pesan terbaru jika embedding gagal.
- **Impor Ekspor Chat & Anonimisasi Privasi:** Impor file ekspor chat WhatsApp `.txt` dari Android/iOS atau teks biasa berpemisah baris kosong (hingga 300 pesan terbaru), menyembunyikan nama pengirim lain (`[name]`), email (`[email]`), dan nomor telepon (`[number]`), serta mengekspor data pelatihan yang disetujui (non-impor) sebagai `chativa-training.jsonl`.
- **Kontak & Normalisasi Nomor E.164:** Simpan kontak beserta tag, catatan, dan riwayat pesan per kontak dengan `libphonenumber-js` untuk 7 kode negara bawaan (`ID +62`, `MY +60`, `SG +65`, `AU +61`, `IN +91`, `GB +44`, `US +1`).
- **Variabel & CSV di Compose:** Tambahkan satu kolom **Nomor telepon** per negara untuk mencampur kode negara dalam satu batch. Atau aktifkan **Insert Variable** untuk mengetik tabel penerima (baris pertama judul kolom, mis. `phone,name,company`, lalu satu baris per orang), dan **Upload CSV** untuk mengisi tabel dari berkas berpemisah koma atau titik koma. Maksimal 100 baris, dengan pemeriksaan nomor tidak valid/duplikat dan templat sesuai negara. Memilih profil gaya mengunci nada ke bawaan profil.
- **Drafts:** Saring menurut status (`draft`, `scheduled`, `sent`, `unscheduled`), kontak/nomor, dan profil gaya. Pilih gelembung pesan untuk menyunting, mengirim, menjadwalkan, menampilkan QR, menandai terkirim atau draf, atau menghapus. Tiap penerima dalam batch punya profil gaya dan centang latihan sendiri. Penyuntingan dikunci selama pengiriman, dan pada batch selama ada penerima yang terjadwal.
- **Beragam Mode Pengiriman & Penjadwalan:** Kirim manual via tautan `wa.me` dan kode QR otomatis (beralih ke salin clipboard jika teks hasil URL-encode melebihi 1.800 karakter), kirim langsung melalui gateway Baileys (`POST /api/whatsapp/send`, 1–4.096 karakter dengan klaim baris atomik untuk mencegah kirim ganda), atau jadwalkan pesan (`POST /api/schedule` dengan pintasan `+10m`, `+20m`, `+30m`, `+1h` atau waktu kustom) yang diproses oleh `/api/cron/send-scheduled`.
- **Jeda Anti-Spam:** Kiriman langsung dan terjadwal diberi jeda acak 60–90 detik. Pintasan waktu digeser ke slot kosong berikutnya dan memberi tahu selisihnya; waktu yang diketik sendiri di dalam jeda ditolak. Pesan terjadwal yang terlambat lebih dari 5 menit menjadi `unscheduled` dan tidak dikirim.
- **Analitik & UI Dwibahasa:** Dilengkapi dasbor Ringkasan (alur pesan per status, tingkat pengiriman, kampanye batch, rata-rata waktu menyusun di bawah 1 jam, status gateway, kontak, kesiapan profil gaya dan data latih, serta tren rasio suntingan Levenshtein 8 minggu), indikator status gateway realtime (`/api/whatsapp/status`), pilihan bahasa UI Inggris/Indonesia, tema terang/gelap, serta autentikasi Supabase khusus undangan via `proxy.js`.

---

## Teknologi yang Digunakan

| Lapisan | Teknologi |
| :--- | :--- |
| Framework & UI | Next.js `^16.5.1` (App Router), React `^19.3.1`, CSS murni (`app/globals.css`) |
| Database & Autentikasi | Supabase (`@supabase/supabase-js` `^2.120.0`, `@supabase/ssr` `^0.12.7`), PostgreSQL + `pgvector` |
| AI & Embedding | Google Gemini API (`gemini-3.5-flash-lite` untuk teks, `models/gemini-embedding-2` 768 dimensi) |
| Pengiriman & Utilitas | Gateway HTTP pendamping Baileys (`wa-gateway`), `libphonenumber-js` `^1.13.18`, `qrcode` `^1.5.4` |
| Pengujian | Vitest `^5.1.2` |
| Deployment & Penjadwalan | Vercel (aplikasi web & cron via `vercel.json`), Railway atau Cloudflare Tunnel (`wa-gateway` persisten) |

---

## Struktur Proyek

```text
chativa/
├── app/
│   ├── api/
│   │   ├── cron/send-scheduled/route.js  # Worker cron pengirim pesan terjadwal (Bearer per-user secret)
│   │   ├── distill/route.js              # Meringkas hingga 6 aturan gaya dari >= 10 pesan disetujui
│   │   ├── generate/route.js             # Menghasilkan 3 opsi draf WhatsApp via Gemini + pgvector
│   │   ├── schedule/route.js             # Membuat (POST) dan membatalkan (DELETE) jadwal pesan
│   │   ├── send/route.js                 # Route lama Meta WhatsApp Cloud API (tidak dipakai UI aktif)
│   │   └── whatsapp/
│   │       ├── send/route.js             # Endpoint kirim langsung aktif melalui gateway Baileys
│   │       └── status/route.js           # Memeriksa koneksi gateway Baileys dan status WhatsApp
│   ├── login/
│   │   ├── layout.js                     # Layout halaman login
│   │   └── page.js                       # Halaman masuk email/kata sandi Supabase (EN/ID + tema)
│   ├── Contacts.js                       # Direktori kontak, tag, catatan, dan riwayat pesan
│   ├── Direct.js                         # Tombol kirim langsung & penjadwalan (+10m/+20m/+30m/+1h)
│   ├── GatewayStatus.js                  # Indikator status gateway di header (/api/whatsapp/status)
│   ├── Guide.js                          # Panduan penggunaan 5 langkah di dalam aplikasi
│   ├── Icons.js                          # Ikon SVG inline dan bendera bahasa
│   ├── Overview.js                       # Statistik penggunaan dan tren rasio suntingan 8 minggu
│   ├── PageHeader.js                     # Pembungkus judul halaman
│   ├── PhoneInput.js                     # Pemilih kode negara + input nomor telepon
│   ├── PrefsProvider.js                  # Context client untuk bahasa UI, tema, dan sidebar
│   ├── Profiles.js                       # Pengelolaan profil gaya dan tombol distilasi aturan
│   ├── Settings.js                       # Pengaturan tema, bahasa UI, dan bawaan penyusunan pesan
│   ├── ThemeButton.js                    # Pengalih tema terang/gelap
│   ├── Training.js                       # Impor chat .txt WhatsApp, anonimizer, dan ekspor JSONL
│   ├── globals.css                       # Gaya global dan variabel tema
│   ├── layout.js                         # Layout HTML utama dan skrip boot preferensi sebelum render
│   └── page.js                           # Dasbor utama Chativa setelah login
├── lib/
│   ├── api-user.js                       # Helper sesi cookie Supabase untuk API route
│   ├── batch.js                          # Parser CSV, unduhan templat, pemeriksaan penerima, dan pengisi {{placeholder}}
│   ├── chat.js                           # Parser ekspor chat WhatsApp Android/iOS dan penyamar nama
│   ├── cooldown.js                       # Jeda kirim 60–90 detik dan pencarian slot kosong
│   ├── gateway.js                        # Klien HTTP gateway Baileys (/send dan /health)
│   ├── notice.js                         # Warna dan ikon tiap notifikasi
│   ├── gemini.js                         # Wrapper REST API Gemini dan helper sesi
│   ├── i18n.js                           # Kamus terjemahan UI Bahasa Inggris dan Bahasa Indonesia
│   ├── outbox.js                         # Simpan/perbarui pesan, klaim atomik, dan kirim via gateway
│   ├── prefs.js                          # Kunci preferensi localStorage dan skrip boot anti-kedip
│   ├── search.js                         # Batch embedding Gemini dan pencarian kemiripan pgvector
│   ├── server.js                         # Factory klien Supabase SSR sisi server
│   ├── stats.js                          # Rasio edit Levenshtein, cek jatuh tempo, dan metrik ringkasan
│   ├── supabase-admin.js                 # Klien service-role Supabase untuk worker cron (melewati RLS)
│   ├── supabase.js                       # Factory klien Supabase SSR sisi browser
│   ├── wa.js                             # Kode negara, normalisasi E.164, tautan wa.me, penyamaran PII
│   ├── whatsapp-api.js                   # Klien lama Meta Cloud API (tersimpan bersama gateway.js)
│   └── *.test.js                         # Pengujian unit Vitest untuk batch, chat, cooldown, drafts, gateway, i18n, proxy, stats, wa
├── public/
│   └── chativa.png                       # Logo merek yang ditampilkan di halaman login
├── supabase/
│   ├── schema.sql                        # Langkah 1: tabel messages dan kebijakan RLS
│   ├── step2.sql                         # Langkah 2: contacts, user_settings, trigger, metadata pesan
│   ├── step3.sql                         # Langkah 3: tabel style_profiles dan relasinya
│   ├── step4.sql                         # Langkah 4: kolom imported pada messages
│   ├── step5.sql                         # Langkah 5: ekstensi pgvector, embedding 768-dim, RPC match_messages
│   ├── step6.sql                         # Langkah 6: scheduled_at, wa_message_id, send_error, indeks jadwal
│   ├── step7.sql                         # Langkah 7: status disederhanakan jadi draft, scheduled, sent
│   ├── step8.sql                         # Langkah 8: batch_id dan batch_pos untuk draf banyak penerima
│   ├── step9.sql                         # Langkah 9: status unscheduled, dispatched_at, indeks waktu kirim
│   └── step10.sql                        # Langkah 10: template_text, variable_columns, variable_data
├── .env.example                          # Template variabel lingkungan
├── .gitignore                            # Mengabaikan node_modules, .next, dan .env* (kecuali .env.example)
├── package.json                          # Skrip dan dependensi proyek
├── proxy.js                              # Proxy route Next.js 16 untuk pengalihan autentikasi Supabase
└── vercel.json                           # Kosong: penjadwalan dijalankan cron-job.org
```

---

## Persyaratan

- **Node.js 20+** dan **npm**
- **Akun Supabase** (paket gratis dapat digunakan, mendukung `pgvector`)
- **Akun Google AI Studio** untuk mendapatkan Gemini API key
- **Layanan pendamping `wa-gateway` (Baileys) berbasis Node.js** *(Opsional — hanya diperlukan untuk kirim langsung dan terjadwal; tautan manual `wa.me` dan kode QR tetap berfungsi tanpanya)*
- **Akun GitHub, Vercel, dan Railway** *(Opsional — diperlukan untuk deployment cloud 24/7 dan penjadwalan otomatis)*

---

## Variabel Lingkungan (.env)

### Daftar Variabel

| Variabel | Wajib | Deskripsi |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | URL proyek Supabase Anda (`https://<project-ref>.supabase.co`). Aman untuk sisi browser. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Ya | Kunci publik/publishable klien Supabase untuk request browser dan SSR (dilindungi RLS). |
| `GEMINI_API_KEY` | Ya | Kunci API Google AI Studio khusus server untuk penyusunan pesan, distilasi aturan, dan embedding. |
| `GEMINI_MODEL` | Tidak | Nama model teks Gemini. Bawaan: `gemini-3.5-flash-lite` di `lib/gemini.js`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Prod | Kunci Secret / `service_role` Supabase yang dipakai `lib/supabase-admin.js` agar worker cron dapat membaca/memperbarui pesan terjadwal lintas pengguna (melewati RLS). |

> **Catatan variabel lama di kode sumber:** `lib/whatsapp-api.js` dan `app/api/send/route.js` masih mereferensikan `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, dan `WHATSAPP_API_VERSION` (bawaan `v22.0`). UI aktif (`app/Direct.js`), `/api/whatsapp/send`, `/api/schedule`, dan `/api/cron/send-scheduled` seluruhnya memakai `WA_GATEWAY_URL` dan `WA_GATEWAY_KEY`—Anda **tidak** perlu mengisi variabel Meta Cloud API kecuali jika secara eksplisit memanggil `/api/send`.

### Langkah demi Langkah: Cara Mendapatkan Setiap Variabel

1. **Kunci Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)**
   - Buka proyek Anda di **Supabase Dashboard**, lalu masuk ke **Project Settings → API** (atau **Settings → API Keys**).
   - Salin **Project URL** ke `NEXT_PUBLIC_SUPABASE_URL`.
   - Salin **Publishable key** (atau kunci publik `anon` lama) ke `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - Salin **Secret key** (`sb_secret_...`, atau kunci `service_role` lama) ke `SUPABASE_SERVICE_ROLE_KEY`. Pastikan kunci ini khusus server.

2. **Kunci Gemini API (`GEMINI_API_KEY` & `GEMINI_MODEL`)**
   - Buka **Google AI Studio** (`aistudio.google.com`), klik **Get API key**, dan buat kunci untuk proyek Anda.
   - Tempelkan ke `GEMINI_API_KEY`.
   - Biarkan `GEMINI_MODEL=gemini-3.5-flash-lite` (atau ganti dengan model Gemini lain yang kompatibel).

3. **Buat sendiri `WA_GATEWAY_KEY` dan `CRON_SECRET`**
   - Kedua kunci ini tidak berasal dari dasbor eksternal—buat dua string heksadesimal acak 32-byte berbeda secara lokal:

```bash
# macOS / Linux (jalankan dua kali: satu untuk WA_GATEWAY_KEY, satu untuk CRON_SECRET)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# atau:
openssl rand -hex 32

# Windows (PowerShell)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

   - Simpan kedua kunci tersebut di pengelola kata sandi sebelum menempelkannya ke `.env.local`, Railway, dan Vercel.

4. **Isi `WA_GATEWAY_URL`**
   - **Pengujian lokal:** `http://127.0.0.1:3001` (tanpa `/send` dan tanpa `/` di akhir).
   - **Produksi di Vercel:** domain publik Railway Anda (`https://your-gateway.up.railway.app`) atau URL HTTPS Cloudflare Tunnel.

---

## Pengaturan Database

1. Buka **Supabase Dashboard → SQL Editor**, lalu jalankan setiap skrip migrasi **satu kali secara berurutan**:
   1. `supabase/schema.sql` — membuat tabel `messages` dan mengaktifkan Row Level Security (RLS).
   2. `supabase/step2.sql` — membuat tabel `contacts` dan `user_settings`, menambahkan timestamp/pengingat pesan, serta trigger tautan kontak otomatis.
   3. `supabase/step3.sql` — membuat tabel `style_profiles` dan relasi `messages.style_profile_id`.
   4. `supabase/step4.sql` — menambahkan kolom boolean `imported` untuk impor chat.
   5. `supabase/step5.sql` — mengaktifkan ekstensi `vector` (`pgvector`), menambahkan kolom `embedding vector(768)`, reset embedding saat diedit, serta fungsi RPC `match_messages`.
   6. `supabase/step6.sql` — *(wajib untuk kirim langsung & terjadwal)* menambahkan `scheduled_at`, `wa_message_id`, `send_error`, memperluas status (`scheduled`, `failed`), dan indeks parsial jadwal.
   7. `supabase/step7.sql` — menyederhanakan status menjadi `draft`, `scheduled`, dan `sent`.
   8. `supabase/step8.sql` — menambahkan `batch_id` dan `batch_pos` agar penyimpanan banyak penerima tampil sebagai satu batch.
   9. `supabase/step9.sql` — mengizinkan status `unscheduled`, menambahkan `dispatched_at` untuk jeda kirim, dan dua indeks.
  10. `supabase/step10.sql` — *(wajib sebelum men-deploy versi ini)* menambahkan `template_text`, `variable_columns`, dan `variable_data` agar tabel variabel pada draf bisa disunting nanti.

2. **Atur autentikasi khusus undangan:**
   - Buka **Authentication → Sign In / Providers** (atau **Authentication → Settings**) dan matikan (*OFF*) opsi *"Allow new users to sign up"*.
   - Buka **Authentication → Users → Add user**, lalu tambahkan akun email/kata sandi untuk Anda dan penguji.

---

## Menjalankan Secara Lokal

1. **Pasang dependensi dan salin `.env.local`:**

```bash
# macOS / Linux
cp .env.example .env.local
npm install

# Windows (PowerShell)
Copy-Item .env.example .env.local
npm.cmd install
```

2. **Lengkapi `.env.local`** dengan nilai dari bagian [Variabel Lingkungan (.env)](#variabel-lingkungan-env). Untuk kirim langsung secara lokal, atur `WA_GATEWAY_URL=http://127.0.0.1:3001` dan samakan `WA_GATEWAY_KEY` dengan `wa-gateway/.env`.

3. **Jalankan pengujian unit:**

```bash
# macOS / Linux
npm test

# Windows (PowerShell)
npm.cmd test
```

4. **Jalankan gateway Baileys lokal (`wa-gateway`) *(opsional, untuk kirim langsung/terjadwal)*:**
   - Buka terminal terpisah di dalam folder `wa-gateway` lalu jalankan:

```bash
# macOS / Linux & Windows (PowerShell)
node --env-file=.env server.js
```

   - Pindai kode QR di terminal melalui WhatsApp (**Perangkat tertaut → Tautkan perangkat**), lalu pastikan `http://127.0.0.1:3001/health` mengembalikan `{"ok":true,"connected":true}`.

5. **Jalankan Chativa secara lokal:**

```bash
# macOS / Linux
npm run dev

# Windows (PowerShell)
npm.cmd run dev
```

   - Buka `http://localhost:3000`. Jika belum masuk, aplikasi otomatis mengarahkan ke `/login`; masuk dengan akun penguji dari Supabase.

6. **Picu pengiriman terjadwal secara lokal *(opsional)*:**
   - Karena Vercel Cron tidak berjalan di `localhost`, panggil endpoint cron secara manual atau lewat Windows Task Scheduler / cron:

```bash
# macOS / Linux
curl -X POST http://localhost:3000/api/cron/send-scheduled?uid=YOUR_USER_ID \
  -H "Authorization: Bearer YOUR_SECRET_FROM_SETTINGS"

# Windows (PowerShell)
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/cron/send-scheduled?uid=YOUR_USER_ID" `
  -Headers @{ Authorization = "Bearer YOUR_SECRET_FROM_SETTINGS" }
```

### Daftar Periksa Uji Coba Lokal (Gunakan Data Contoh)

- [ ] Membuka `/` saat belum login langsung diarahkan ke `/login`.
- [ ] **Compose** menghasilkan 3 opsi dan **Save draft** berfungsi; **Open in WhatsApp** berfungsi dari **Drafts**.
- [ ] Mengubah teks draf langsung memperbarui tautan `wa.me` dan kode QR.
- [ ] Kontak tersimpan menampilkan riwayat pesannya, dan bawaan **Settings** diterapkan di Compose.
- [ ] Profil gaya menghasilkan aturan setelah memiliki 10 pesan yang disetujui.
- [ ] Impor chat `.txt` menampilkan nama yang disamarkan (`[name]`) pada pratinjau.
- [ ] **Compose** dengan **Upload CSV** menyimpan satu draf tervalidasi per penerima.
- [ ] Saringan **Drafts** bekerja bersamaan, dan angka **Overview** sesuai dengan **Drafts**.
- [ ] Setelah menyusun pesan memakai profil, `select count(embedding) from messages;` bernilai lebih dari `0`.
- [ ] Akun penguji kedua tidak dapat melihat data akun penguji pertama (verifikasi RLS).

---

## Deployment & Penjadwalan Otomatis

Karena fungsi serverless Vercel langsung mati setelah tiap request selesai, **Baileys tidak dapat dijalankan di dalam Vercel**. Deploy Chativa di Vercel, lalu jalankan `wa-gateway` secara terpisah di **Railway** (disarankan untuk aktif 24/7) atau ekspos komputer lokal sementara menggunakan **Cloudflare Tunnel**.

### 1. Deploy `wa-gateway` ke Railway (Aktif 24/7)

1. **Siapkan `wa-gateway/server.js` untuk cloud:**
   - Baca `PORT` (`Number(process.env.PORT) || 3001`) dan `AUTH_DIR` (`process.env.AUTH_DIR || "./auth"`) dari environment variables.
   - Gunakan `AUTH_DIR` di `useMultiFileAuthState(AUTH_DIR)` dan dengarkan koneksi di `"0.0.0.0"` (bukan `"127.0.0.1"`).
   - Pastikan `wa-gateway/package.json` memiliki `"start": "node server.js"`.

2. **Push `wa-gateway` ke repositori GitHub privat tanpa rahasia (secrets):**
   - Buat file `.gitignore` di dalam folder `wa-gateway` sebelum commit pertama:

```gitignore
node_modules/
.env
auth/
```

   - Jalankan `git status` untuk memastikan `.env`, `auth/`, dan `node_modules/` tidak ikut ter-commit sebelum melakukan push.

3. **Buat layanan Railway dan pasang Volume persisten:**
   - Di Railway, klik **New Project → Deploy from GitHub Repo** lalu pilih repositori privat `wa-gateway` Anda.
   - Tambahkan **Volume** pada layanan tersebut dengan Mount Path `/data` agar sesi login WhatsApp tidak hilang saat redeploy.
   - Pada tab **Variables** layanan Railway, tambahkan:
     - `WA_GATEWAY_KEY` = kunci rahasia buatan Anda
     - `AUTH_DIR` = `/data/auth`
     - `WA_PHONE_NUMBER` = *(opsional, untuk login pairing code)* nomor WhatsApp hanya angka beserta kode negara (mis. `6281234567890`)
   - Buka **Settings → Networking → Public Networking**, lalu klik **Generate Domain** untuk memperoleh `https://your-gateway.up.railway.app`.
   - Verifikasi `https://your-gateway.up.railway.app/health` menampilkan `{"ok":true,"connected":false}` sebelum ditautkan, dan `{"ok":true,"connected":true}` setelah terhubung.

> **Alternatif pengujian cepat (Cloudflare Quick Tunnel):** Biarkan `wa-gateway` berjalan di PC lokal lalu buka tunnel dengan `cloudflared tunnel --url http://127.0.0.1:3001`. Masukkan URL `https://*.trycloudflare.com` ke `WA_GATEWAY_URL` di Vercel. Perlu diingat bahwa URL Quick Tunnel berubah setiap kali `cloudflared` di-restart dan hanya aktif saat komputer menyala.

### 2. Deploy Chativa ke Vercel (Config vs. Secret)

Impor repositori Chativa ke Vercel dan tambahkan variabel lingkungan di **Project Settings → Environment Variables** dengan tipe Vercel berikut:

| Variabel | Tipe Vercel | Catatan |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Config** | URL publik yang diakses browser. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Config** | Kunci klien publik yang dilindungi RLS. |
| `GEMINI_MODEL` | **Config** | Nama model non-sensitif (`gemini-3.5-flash-lite`). |
| `GEMINI_API_KEY` | **Secret** | Kunci API privat terkait kuota dan penagihan. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** | Akses admin penuh database yang melewati RLS. |

Setelah menyimpan atau mengubah variabel apa pun, lakukan **Deployments → `...` → Redeploy** agar deployment aktif memuat konfigurasi terbaru.

### 3. Penjadwalan Otomatis (Cron)

- `vercel.json` mengatur `0 0 * * *` (sekali sehari pukul 00:00 UTC) sesuai batas paket Vercel Hobby.
- **Pesan terjadwal butuh cron yang berjalan tiap menit.** Pesan yang lewat lebih dari 5 menit ditandai `unscheduled` dan tidak dikirim, jadi jadwal harian saja akan menggugurkan hampir semua pesan terjadwal. Tingkatkan ke Vercel Pro dan ubah `schedule` di `vercel.json` menjadi `* * * * *`, atau gunakan penjadwal eksternal (seperti `cron-job.org`; jadwal GitHub Actions paling cepat tiap 5 menit dan sering terlambat) untuk memanggil `GET` atau `POST` ke `https://your-app.vercel.app/api/cron/send-scheduled` tiap menit dengan header:

```text
Authorization: Bearer <secret from Settings>
```

---

## Pemecahan Masalah Autentikasi Railway & Folder Auth

### 1. Kode QR Berantakan / Sulit Dipindai di Log Railway

Penampil log web Railway memotong baris dan memberi jarak vertikal sehingga merusak blok ASCII dari `qrcode-terminal`. Pilih salah satu solusi berikut:

- **Opsi A — Pairing Code 8 Karakter (Tercepat):** Atur `WA_PHONE_NUMBER` di Variables Railway (hanya angka dengan kode negara, tanpa `+` atau `0` di depan), panggil `await sock.requestPairingCode(WA_PHONE_NUMBER)` saat event `qr` muncul dan `!state.creds.registered`, lalu ketik kode `XXXX-XXXX` yang muncul di ponsel Anda lewat **WhatsApp → Perangkat tertaut → Tautkan perangkat → Tautkan dengan nomor telepon saja**.
- **Opsi B — Halaman Gambar `/qr` di Browser:** Pasang paket `qrcode` di `wa-gateway`, simpan `latestQr` di memori, lalu sajikan halaman HTML terlindungi API key di `https://your-gateway.up.railway.app/qr?key=YOUR_WA_GATEWAY_KEY` yang merender `await QRCode.toDataURL(latestQr)`.

### 2. `Error: Stream Errored (restart required)` / Kode Status `515` Setelah Pairing

Setelah pairing berhasil (`pairing configured successfully`), WhatsApp memang sengaja memutus soket pairing sementara dengan kode `515` (`DisconnectReason.restartRequired`) agar server menyambung ulang memakai kredensial yang baru tersimpan. Pastikan handler `connection === "close"` otomatis menyambung ulang selama `code !== DisconnectReason.loggedOut`:

```js
if (connection === "close") {
  isReady = false;
  const code = lastDisconnect?.error?.output?.statusCode;
  const msg = lastDisconnect?.error?.message || "";
  if (code === DisconnectReason.loggedOut) {
    console.log("Logged out on phone. Delete /data/auth and restart.");
  } else if (msg.includes("QR refs attempts ended")) {
    console.log("QR expired before scan. Restart the service when ready to link.");
  } else {
    const delay = code === DisconnectReason.restartRequired ? 500 : 3000;
    setTimeout(() => startWhatsApp(), delay);
  }
}
```

### 3. `QR refs attempts ended` / Kode Status `408`

Kode QR Baileys memiliki batas waktu dan batas percobaan: QR pertama berlaku **60 detik**, lalu setiap QR pengganti berlaku **20 detik** untuk sekitar 6 percobaan (total ~2 menit 40 detik). Jika habis sebelum dipindai, Baileys memutus koneksi dengan kode `408` (`QR refs attempts ended`).

- **Solusi:** Buka **WhatsApp → Perangkat tertaut → Tautkan perangkat** di ponsel *terlebih dahulu*, lalu klik **Deployments → `...` → Restart** di Railway agar kumpulan QR baru muncul saat kamera siap memindai.
- **Penyesuaian opsional:** Tambahkan `qrTimeout: 120000` pada `makeWASocket({ auth: state, qrTimeout: 120000 })` untuk durasi pindai lebih lama, dan hindari auto-reconnect saat pesan mengandung `QR refs attempts ended` (seperti kode di atas) agar log tidak terus mengulang error `408`.

### 4. Satu Kode QR = Satu Akun WhatsApp

Setiap kode QR hanya berlaku sekali pakai dan terikat ke satu soket Baileys serta satu folder `/data/auth`. Jika ponsel kedua memindai kode QR yang sama, WhatsApp akan menolaknya dengan pesan *"Tidak dapat menautkan perangkat"* atau *"Kode QR kedaluwarsa"*. Untuk berganti akun, keluar dari perangkat lama lalu hapus `/data/auth`; untuk menjalankan dua akun sekaligus, gunakan soket dan subfolder auth terpisah (mis. `/data/auth/account1` dan `/data/auth/account2`) atau deploy layanan Railway kedua.

### 5. Restart Railway vs. Kapan Harus Menghapus `/data/auth`

- **Restart biasa & push kode baru:** **JANGAN hapus `/data/auth`.** Cukup klik **Restart** di Railway; Baileys akan memuat ulang sesi tersimpan dari Volume `/data` dan langsung terhubung kembali tanpa meminta QR baru.
- **Kapan Anda PERLU menghapus `/data/auth`:**
  1. Ingin mengganti akun WhatsApp ke nomor lain.
  2. Setelah keluar (*Log out*) perangkat tertaut dari ponsel (`DisconnectReason.loggedOut` / `401`).
  3. Jika file sesi rusak dan gagal tersambung kembali.
- Selalu keluar (*Log out*) perangkat lama dari ponsel (**WhatsApp → Perangkat tertaut → Keluar**) sebelum menghapus `/data/auth`.

### 6. Cara Menghapus `/data/auth` di Railway

Karena `auth/` diabaikan Git dan hanya tersimpan di Volume Railway, hapus dengan salah satu dari tiga cara berikut:

- **Cara 1 — Wipe Volume di Dasbor Railway (Tercepat, jika `/data` hanya berisi `auth`):** Klik kartu Volume `/data` → **Settings → Wipe Volume** → konfirmasi. Railway akan mengosongkan volume dan melakukan deploy ulang otomatis.
- **Cara 2 — Railway CLI (Hanya menghapus `/data/auth`):**
  1. Pasang dan tautkan CLI: `npm install -g @railway/cli`, `railway login`, `railway link`.
  2. Jalankan `railway volume browse /` lalu hapus direktori `auth`.
  3. **Jika muncul error `No SSH keys found.` di Windows:** Jalankan `ssh-keygen -t ed25519` (tekan Enter 3 kali untuk nilai default; pasang **OpenSSH Client** lewat Windows Optional Features jika perintah tidak dikenali), lalu jalankan ulang `railway volume browse /` dan `railway restart`.
- **Cara 3 — Start Command Sementara Tanpa SSH:**
  1. Di Railway **Settings → Deploy → Start Command**, ubah sementara menjadi `rm -rf /data/auth && node server.js` lalu deploy satu kali.
  2. Pastikan `/health` mengembalikan `{"ok":true,"connected":false}` dan QR/pairing code baru muncul di log.
  3. **Segera ubah kembali Start Command ke `node server.js` (atau kosongkan) dan redeploy SEBELUM menautkan akun WhatsApp baru.** Railway menjalankan Start Command pada *setiap* restart—membiarkan `rm -rf /data/auth` tetap terpasang akan menghapus sesi WhatsApp baru setiap kali container di-restart.

### 7. Kode Status HTTP Singkat (Chativa ↔ Gateway)

| Status HTTP | Penyebab Umum & Solusi |
| :---: | :--- |
| `401` | `WA_GATEWAY_KEY` di Vercel/`.env.local` tidak cocok dengan `WA_GATEWAY_KEY` di Railway. |
| `404` | `WA_GATEWAY_URL` diakhiri `/send` (sehingga memanggil `/send/send`). Hapus `/send` dan `/` akhir. |
| `502` | Gateway mati, kurang awalan `https://`, atau URL Railway/tunnel salah. |
| `503` | Gateway aktif tetapi WhatsApp belum tertaut (cek `/health`), atau variabel gateway belum diisi. |
| `504` | Gateway timeout (>15 detik). Periksa chat WhatsApp terlebih dahulu sebelum mengirim ulang agar tidak ganda. |

---

## Catatan Keamanan

- **Jangan pernah commit rahasia atau sesi WhatsApp:** `.env*` (kecuali `.env.example`), `node_modules/`, `.next/`, dan folder `auth/` milik `wa-gateway` tidak boleh masuk ke Git—bahkan pada repositori privat, karena riwayat commit menyimpan file yang pernah dihapus.
- **Jangan beri awalan `NEXT_PUBLIC_` pada kunci rahasia:** Hanya `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` yang boleh memakai awalan `NEXT_PUBLIC_`. Simpan `GEMINI_API_KEY`, `WA_GATEWAY_KEY`, `CRON_SECRET`, dan `SUPABASE_SERVICE_ROLE_KEY` khusus server sebagai **Secret** di Vercel.
- **Lindungi `SUPABASE_SERVICE_ROLE_KEY`:** Kunci ini melewati Row Level Security (RLS) untuk pemrosesan cron latar belakang; jangan pernah mengimpor `lib/supabase-admin.js` di komponen sisi klien.
- **Jangan tempel string QR mentah ke situs pihak ketiga:** Selalu buat gambar QR secara privat melalui route `/qr` di `wa-gateway` Anda sendiri (dilindungi `WA_GATEWAY_KEY`) atau gunakan fitur pairing code.
- **Nonaktifkan pendaftaran mandiri di Supabase:** Chativa dirancang khusus undangan; matikan pendaftaran pengguna baru di Supabase Auth dan kelola akun penguji secara manual.
- **Periksa pratinjau data pelatihan:** Impor chat secara otomatis menyamarkan email, nomor telepon, dan nama pengirim lain, tetapi tetap tinjau pratinjau di halaman **Training Data** sebelum mengimpor percakapan sensitif.