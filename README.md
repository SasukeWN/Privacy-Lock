# Privacy Airlock (Privacy Lock)

**Local-First, Zero-Upload Privacy Quarantine Web Application** — amankan teks sensitif, foto identitas (KTP/SIM), dan dokumen PDF langsung di dalam browser sebelum dikirim ke AI (ChatGPT, Claude, Gemini) atau layanan daring lainnya.

> **Prinsip Inti — Verifiable Zero-Upload:** 100% pemrosesan berjalan di sisi klien (*browser + Web Workers + HTML5 Canvas*). Tidak ada backend, tidak ada unggahan file ke server (`0 bytes sent`), dan tidak ada data sensitif yang disimpan ke `localStorage`, `sessionStorage`, maupun `IndexedDB`.

---

## Fitur Utama

### 1. AI Prompt Firewall (`Module A`)
Menyamarkan rahasia teknis dan data pribadi sebelum *prompting* ke LLM, lalu memulihkannya kembali secara otomatis:
- **Deteksi Multi-Lapis Deterministik:**
  - *Developer Secrets:* OpenAI/Anthropic (`sk-...`), AWS (`AKIA`/`ASIA`), GitHub (`ghp_`, `github_pat_`), Google (`AIza`), Slack (`xox...`), Stripe, URL database (`postgres://`, `mysql://`, `mongodb+srv://`, `redis://`), JWT, blok Private Key, assignment `.env`/JSON/YAML, dan *Shannon Entropy* ($H \ge 4.2$).
  - *PII Indonesia & Umum:* NIK 16 digit (validasi kode provinsi Kemendagri & tanggal lahir `+40` perempuan), NPWP (15/16 digit), nomor telepon `+62`/`08`, email, IPv4/IPv6, kartu kredit (validasi **Luhn**), dan nomor rekening kontekstual / IBAN.
- **Tokenisasi Konsisten & Resolusi Tumpang Tindih:** Entitas yang sama selalu mendapat token identik (mis. `[API_KEY_1]`, `[NIK_1]`, `[EMAIL_1]`) agar AI tetap memahami konteks.
- **Kontrol Penuh (*Human-in-the-Loop*):** Preset (`Paranoid`, `Dev / Code`, `Legal`), sensor manual blok teks (`Ctrl/Cmd + Shift + M`), daftar **Kata Kustom**, **Allowlist**, dan toggle **Unmask** per token.
- **Restore AI Response (*Fuzzy Token Recovery*):** Tempel balasan AI untuk mengembalikan token ke nilai asli—mendukung toleransi mutasi LLM seperti escape Markdown (`\[API\_KEY\_1\]`), perubahan huruf kapital, maupun tanpa kurung siku, lengkap dengan laporan audit.

### 2. KTP & Image Watermark Studio (`Module B`)
Menambahkan *watermark* anti-*crop* dan menghapus metadata tersembunyi pada foto dokumen identitas:
- **Watermark Anti-Crop:** Template cepat keperluan Indonesia (*VERIFIKASI LAMARAN KERJA*, *SEWA / KOS*, *PERBANKAN*), tanggal otomatis (`DD MMM YYYY`), pola *Tiled Diagonal Grid* maupun *Center Stamp*, kontrol *opacity*, ukuran font, kepadatan, sudut rotasi, dan mode warna (*Auto Dual-Stroke*, *Dark*, *Light*, *Crimson*).
- **Sensor Selektif:** Alat kotak & kuas (*Gaussian Blur*, *Pixelate*, *Solid Black*) dengan riwayat *Undo/Redo* (maks 20 langkah).
- **Inspektor & Pembersih EXIF/GPS:** Membaca tag kamera/GPS asli via `exifr`, lalu merender ulang piksel murni ke Canvas sehingga hasil ekspor terverifikasi **0 EXIF / 0 GPS tersisa**.
- **Perlindungan Resolusi Safari iOS:** Auto-*downscale* proporsional untuk foto beresolusi sangat besar (`> 3840px` / `> 16.7 MP`), orientasi otomatis via `createImageBitmap`, serta pilihan format `JPEG`, `WebP`, dan `PNG` dengan estimasi ukuran file *real-time*.

### 3. PDF Safe Redactor (`Module C`)
Penghapusan permanen (*True Destructive Redaction*) dan sanitasi metadata dokumen PDF:
- **True Destructive Redaction:** Halaman yang memiliki kotak sensor tidak sekadar ditimpa kotak hitam di `pdf-lib`, melainkan dirender ke kanvas beresolusi tinggi (150–300 DPI) bersama kotak redaksinya, di-*flatten* menjadi gambar datar, lalu disusun kembali secara sekuensial lewat Web Worker (`pdfRedactor.worker.ts`)—lapisan teks di balik kotak sensor musnah permanen dan tidak bisa disalin ulang.
- **Manual, Search & Auto-Redact PII:** Tarik kotak redaksi manual, cari kata kunci di seluruh halaman, atau gunakan **Auto-Redact PII** berbasis koordinat teks `pdfjs-dist`. Mendukung PDF terenkripsi kata sandi secara lokal.
- **Sanitasi Metadata & Laporan Audit:** Mengosongkan Info Dictionary (`Title`, `Author`, `Subject`, `Keywords`, `Creator`, `Producer`, `CreationDate`, `ModDate`) dan menghapus stream metadata **XMP**, disertai Laporan Audit Sanitasi sebelum diunduh.

### 4. Trust Bar, PWA Offline & Panic Wipe
- **Trust Header:** Indikator `Local Only • 0 Bytes Uploaded` (beserta panduan verifikasi DevTools), status koneksi `Online` / `Offline Ready` / `Offline Mode Active`.
- **Panic Wipe (`Ctrl/Cmd + Shift + Backspace`):** Menghapus seluruh input, `TokenVault`, gambar, buffer kanvas (`0x0`), dan PDF dari RAM seketika.
- **Offline PWA:** Dibundel lokal tanpa CDN eksternal menggunakan `vite-plugin-pwa` (Workbox `generateSW`), siap dijalankan penuh tanpa koneksi internet.

---

## Tech Stack & Struktur Proyek

- **Core:** React 19, TypeScript (`strict: true`), Vite, Tailwind CSS v4, Zustand (RAM-only tanpa `persist`)
- **Engines & Workers:** `exifr`, `pdfjs-dist` (worker dibundel lokal), `pdf-lib`, Web Workers
- **PWA & Security:** `vite-plugin-pwa`, strict CSP headers (`public/_headers`)
- **Testing:** Vitest

```text
├── public/
│   ├── _headers              # Strict CSP & Security Headers untuk Cloudflare Pages
│   └── favicon.svg           # Ikon resmi Privacy Airlock
├── src/
│   ├── engines/              # Pure TypeScript engines (tanpa React/DOM/window)
│   │   ├── pii/              # Validators (Luhn, NIK, Entropy), patterns, overlap, masker, rehydrator
│   │   ├── image/            # Kalkulasi grid watermark, Safari downscale, formatter EXIF
│   │   └── pdf/              # Pemetaan koordinat teks PDF & pipeline True Destructive Redaction
│   ├── workers/              # Web Worker sekuensial untuk sanitasi PDF
│   ├── stores/               # Zustand RAM-only stores (tanpa persist)
│   ├── demos/                # Generator data dummy lokal (teks, KTP sintetis, PDF 2 halaman)
│   ├── components/           # UI React (layout, firewall, watermark, pdf, shared)
│   └── types/                # Kontrak tipe data TypeScript terpusat
└── tests/engines/            # Unit test Vitest untuk seluruh pure engine
```

---

## Menjalankan Secara Lokal

### Prasyarat
- Node.js `>= 20`

### Instalasi & Development
```bash
npm install
npm run dev
```

### Pengujian & Build Produksi
```bash
# Jalankan seluruh unit test engine
npm run test

# Verifikasi TypeScript strict
npx tsc -b --noEmit

# Build produksi (termasuk PWA Service Worker & worker lokal)
npm run build

# Pratinjau build produksi secara lokal
npm run preview
```

---

## Deployment (Cloudflare Pages)
1. Hubungkan repositori ini ke **Cloudflare Pages**.
2. Gunakan pengaturan build:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. File `public/_headers` otomatis tersalin ke `dist/_headers` untuk menerapkan kebijakan *Content Security Policy* (`connect-src 'self'`) dan header keamanan ketat di production.
