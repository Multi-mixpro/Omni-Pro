# Panduan Final Aktivasi Vercel + AI Gemini + Telegram — MIX-PRO

Seluruh kode backend (`api/ai-analyze.ts`, `api/telegram-webhook.ts`, `api/cron-digest.ts`), UI frontend (`AI Gemini` di **Bank Ide** & **Akun & Performa**, serta kolom **Multi-Akun**), jadwal Cron (`vercel.json`), dan migrasi database Supabase (`20261228010000_ai_automation_and_multi_account.sql`) **SUDAH SELESAI & TERVERIFIKASI**.

Kamu tinggal mengikuti **3 langkah terakhir** ini agar semuanya langsung live:

---

## Langkah 1 — Buat Bot Telegram (1 Menit)
1. Buka Telegram → cari **`@BotFather`**.
2. Ketik `/newbot` → isi nama bot (misal: `MIX-PRO Creative AI`) → isi username berakhiran `bot` (misal: `mixpro_creative_bot`).
3. Salin **HTTP API Token** (`123456789:AAF...`) dari `@BotFather`.

---

## Langkah 2 — Masukkan Environment Variables di Vercel (`mrrori.hijrah@gmail.com`)
Buka **Vercel Dashboard → Project MIX-PRO → Settings → Environment Variables** (pilih *Production & Preview*), pastikan variabel **Server-Only** (tanpa prefix `VITE_`) berikut sudah terisi:

| Variable Name | Wajib? | Isi / Sumber |
|---|:---:|---|
| `GEMINI_API_KEY` | ✅ Baru | API Key Google AI Studio yang barusan kamu buat (sudah tersimpan juga di `.env.local`) |
| `GEMINI_MODEL` | ✅ Baru | `gemini-helium` |
| `TELEGRAM_BOT_TOKEN` | ✅ Baru | Token dari `@BotFather` (Langkah 1) |
| `TELEGRAM_WEBHOOK_SECRET` | ✅ Baru | Buat password acak 24+ huruf/angka (contoh: `mixpro_tg_2026_rahasia_881920`) |
| `CRON_SECRET` | ✅ Baru | Buat password acak 24+ huruf/angka (contoh: `mixpro_cron_2026_rahasia_772910`) |
| `TELEGRAM_ALLOWED_CHAT_IDS` | ✅ Baru | Isi setelah langkah 3B (angka Chat ID kamu, pisahkan koma jika tambah grup tim) |
| `SUPABASE_URL` | Cek | `https://igqcyadhqaqxeqlmjoqo.supabase.co` *(pastikan sudah ada)* |
| `SUPABASE_ANON_KEY` | Cek | Anon key proyek Supabase *(pastikan sudah ada)* |
| `SUPABASE_SERVICE_ROLE_KEY` | Cek | Service Role Key Supabase *(wajib untuk Telegram Bot & Cron)* |

> [!CAUTION]
> **JANGAN** menambahkan prefix `VITE_` pada `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_WEBHOOK_SECRET`, atau `CRON_SECRET` agar rahasia server tidak pernah bocor ke browser!

---

## Langkah 3 — Deploy & Hubungkan Webhook Telegram (1 Menit)

### 3A. Deploy perubahan terbaru `MIX-PRO` ke Vercel
Push/commit repo `D:\MIX-PRO\MIX-PRO` ke Git (atau klik **Redeploy** di Vercel setelah mengisi Environment Variables).

### 3B. Daftarkan Webhook Bot Telegram (1 Perintah)
Isi `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_WEBHOOK_SECRET` yang sama ke `.env.local` (atau kirim lewat env PowerShell), lalu jalankan di terminal:
```powershell
cd "D:\MIX-PRO\MIX-PRO"
node scripts/register-telegram-webhook.mjs https://DOMAIN-VERCEL-KAMU.vercel.app
```

### 3C. Ambil Chat ID & Tes Live!
1. Buka bot Telegram kamu → ketik **`/chatid`** → bot akan membalas angka Chat ID kamu.
2. Masukkan angka Chat ID tersebut ke **`TELEGRAM_ALLOWED_CHAT_IDS`** di Vercel → klik **Redeploy** sekali.
3. Tes langsung dari Telegram HP:
   - Ketik **`/status`** → lihat antrean tugas & tombol **✅ ACC / 🔁 Revisi**.
   - Ketik **`/analisa`** → terima laporan analisa eksekutif **AI Gemini** langsung dari database Supabase!
   - Paste link YouTube Shorts / TikTok / IG Reels apa saja → Gemini otomatis memberi skor `0–100` (`S-TIER`/`REJECT`), opsi *Stealth Twist*, dan menyimpannya ke **Bank Ide MIX-PRO**!
   - Ketik **`/script Ninja pengangguran diremehkan`** → terima naskah 35–50 detik siap rekam!

---

## Fitur yang Langsung Aktif di Web `MIX-PRO`
- **Bank Ide → tombol `AI Gemini (Skor & Script)`:** Uji link referensi sebelum produksi & generate naskah Stealth Twist / Multi-Channel.
- **Akun & Performa → tombol `Analisa AI Gemini` + Form Multi-Akun:** Kelola `Niche/Pilar`, `Persona Suara VO`, `Kuota Posting/Hari`, `Fase Akun (Warm-up/Growth/Monetized)`, dan `Target Monetisasi` untuk seluruh jaringan akun IG, TikTok, dan YouTube.
- **Automation Otomatis (`vercel.json`):**
  - `08:00 WIB` setiap hari → Morning Briefing ke Telegram
  - `20:00 WIB` setiap hari → Pengingat publikasi & snapshot malam
  - `Senin 08:30 WIB` → Laporan Analisa Mingguan AI Gemini
