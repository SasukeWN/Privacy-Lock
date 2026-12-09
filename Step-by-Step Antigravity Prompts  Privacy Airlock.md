# Step-by-Step Build Prompts: Privacy Airlock (Privacy Lock)

File ini berisi rangkaian *prompt* berurutan dari **Sesi 0 sampai Sesi 5** yang diselaraskan penuh dengan `PRD_Privacy_Airlock.md`.

### Aturan Main Hemat Kuota Antigravity
1. **Selalu buka chat/sesi baru** setiap kali pindah sesi (misal selesai Sesi 1 $\rightarrow$ buka chat baru untuk Sesi 2) agar *context window* tetap bersih dan tidak memakan kuota berlebih.
2. Pastikan file `PRD_Privacy_Airlock.md` sudah ada di root folder proyek sebelum mulai.
3. Gunakan **Planning Mode (`/plan`)** hanya pada Sesi 1, Sesi 3 (bagian engine), dan Sesi 4 (bagian PDF Worker). Untuk UI (Sesi 2 & Sesi 5), gunakan **Fast Mode**.
4. Selalu verifikasi dengan `npm run test` atau `npm run build` di akhir setiap sesi sebelum lanjut ke sesi berikutnya.

---

## Sesi 0: Inisialisasi Proyek & Aturan Arsitektur
**Mode Disarankan:** Fast Mode (atau jalankan `npm create vite@latest` manual di terminal lalu pakai prompt ini).

```text
Kita akan membangun web app bernama "Privacy Airlock" (Privacy Lock) berdasarkan dokumen `PRD_Privacy_Airlock.md` di root proyek.

Tugas Sesi 0 ini HANYA menyiapkan fondasi proyek dan aturan arsitektur:
1. Inisialisasi proyek Vite + React + TypeScript (`strict: true`) dengan Tailwind CSS v4, Zustand, dan Vitest (`vitest`, `@vitest/ui`).
2. Buat kerangka folder kosong/placeholder sesuai Bagian 4.2 PRD (`src/engines/pii`, `src/engines/image`, `src/engines/pdf`, `src/workers`, `src/stores`, `src/components/layout`, `src/components/firewall`, `src/components/watermark`, `src/components/pdf`, `src/components/shared`, `src/demos`, `src/types`, `tests/engines`).
3. Buat file `.agents/rules/architecture.md` yang berisi aturan ketat proyek:
   - 100% client-side, ZERO network upload untuk data pengguna.
   - `src/engines/` HARUS Pure TypeScript (dilarang keras import React, DOM, atau `window`).
   - Dilarang menggunakan `localStorage`, `sessionStorage`, atau `IndexedDB` untuk menyimpan teks input, TokenVault, atau file pengguna (Zustand wajib RAM-only tanpa middleware persist).
   - Setiap `URL.createObjectURL` wajib dipasangkan dengan `URL.revokeObjectURL`.
   - Redaksi PDF wajib menggunakan True Destructive Redaction (flatten ke canvas), dilarang hanya menimpa kotak hitam di `pdf-lib`.
   - Modul B & C wajib di-lazy-load agar initial bundle tetap ringan.
4. Buat file kontrak tipe data `src/types/airlock.ts` persis sesuai Bagian 5.1 pada `PRD_Privacy_Airlock.md`.

Jangan bangun UI atau logika fitur dulu di sesi ini. Setelah selesai, jalankan `npx tsc --noEmit` untuk memastikan konfigurasi TypeScript bersih.
```

---

## Sesi 1: Pure Engine Module A (AI Prompt Firewall) + Unit Test
**Mode Disarankan:** Planning Mode (`/plan`) — fokus pada akurasi algoritma.

```text
Baca `.agents/rules/architecture.md` dan Bagian 3.1 serta Bagian 5 dari `PRD_Privacy_Airlock.md`.

Tugas Sesi 1: Bangun seluruh Pure TypeScript Engine untuk Module A (AI Prompt Firewall) dan unit test-nya.
Batas file yang boleh disentuh: HANYA `src/types/airlock.ts`, `src/engines/pii/*`, dan `tests/engines/*`. Jangan sentuh file React/UI.

Implementasikan modul berikut di `src/engines/pii/`:
1. `validators.ts`:
   - `isValidLuhn(cardNumber: string): boolean` untuk kartu kredit/debit.
   - `isValidIndonesianNIK(nik: string): boolean` (validasi 16 digit: kode provinsi resmi 11-96, DD 1-31 atau 41-71 untuk perempuan, MM 1-12, 4 digit akhir bukan 0000).
   - `calculateShannonEntropy(str: string): number` sesuai rumus Shannon Entropy.
2. `patterns.ts`:
   - Detektor regex untuk Developer Secrets (OpenAI/Anthropic `sk-`, AWS `AKIA`, GitHub `ghp_`/`github_pat_`, Google `AIza`, Slack `xox`, Stripe, DB URLs `postgres://`/`mysql://`/`mongodb+srv://`/`redis://`, JWT, Private Key blocks, `.env` assignments).
   - Detektor PII Indonesia & Umum (NIK + validator, NPWP 15/16 digit, Phone ID `+62`/`08`, Email, IPv4/IPv6, Credit Card + Luhn, Bank Account kontekstual).
   - High-Entropy Detector ($H >= 4.2$ pada string 20-128 karakter di dekat kata kunci sensitif).
3. `presets.ts`:
   - Preset `DEV_MODE`, `LEGAL_MODE`, dan `PARANOID_MODE`.
4. `overlapResolver.ts`:
   - Resolusi rentang tumpang tindih dengan prioritas: `MANUAL` > prioritas kategori (`PRIVATE_KEY > DB_URL > JWT > API_KEY > NIK_ID > ...`) > panjang span terpanjang > `startIndex` terkecil.
5. `masker.ts`:
   - Fungsi `maskText(input, options)` yang menghasilkan teks tersamar, daftar `DetectionMatch[]`, dan `TokenVault` konsisten (nilai identik selalu mendapat token yang sama, misal `[EMAIL_1]`).
   - Mendukung `customWords`, `allowlist`, `manualSelections`, dan `disabledMatchIds` (unmask).
   - Substitusi teks wajib dilakukan dari belakang ke depan (right-to-left).
6. `rehydrator.ts`:
   - Fungsi `rehydrateText(aiResponse, vault, { smartMatch: true })` yang mengembalikan token ke nilai asli.
   - Wajib mendukung *Fuzzy Token Recovery* (menangani escape markdown `\[API\_KEY\_1\]`, huruf kecil `api_key_1`, atau tanpa kurung siku) dan mengembalikan laporan audit (jumlah token pulih & token tidak dikenal).

Buat unit test komprehensif di `tests/engines/pii.test.ts` yang menguji semua validator, overlap resolution, konsistensi token, dan fuzzy rehydration. Jalankan `npx vitest run` dan pastikan 100% lulus.
```

---

## Sesi 2: UI Module A, Zustand Store, Trust Header & Panic Wipe
**Mode Disarankan:** Fast Mode.

```text
Baca `.agents/rules/architecture.md` dan Bagian 3.1, 3.4, serta Bagian 6 dari `PRD_Privacy_Airlock.md`.

Tugas Sesi 2: Bangun antarmuka lengkap untuk Module A (AI Prompt Firewall), kerangka layout utama, Trust Bar, dan fitur Panic Wipe.
Batas file: `src/stores/useFirewallStore.ts`, `src/demos/firewallDemo.ts`, `src/components/layout/*`, `src/components/firewall/*`, `src/components/shared/*`, `src/App.tsx`, dan `src/index.css`.

Spesifikasi implementasi:
1. **Desain Visual:** Clean Light-Mode Editorial Utility (`#FAFAFA` / `#FFFFFF`, border `1px solid #E5E7EB`, font sans-serif bersih + monospace untuk editor/token, warna semantik Emerald/Amber/Crimson/Slate).
2. **Layout Utama (`src/components/layout/`):**
   - `TrustHeader.tsx`: Logo Privacy Airlock, indikator dinamis `Local Only • 0 Bytes Uploaded` (klik membuka modal panduan verifikasi di DevTools Network), status online/offline real-time (`navigator.onLine`), dan tombol **Panic Wipe** (dengan shortcut `Ctrl/Cmd + Shift + Backspace`).
   - `ModuleTabs.tsx`: Navigasi 3 tab (`1. AI Prompt Firewall`, `2. KTP & Image Watermark`, `3. PDF Safe`). Tab 2 & 3 sementara menampilkan placeholder bersih "Coming in next module".
3. **Store (`src/stores/useFirewallStore.ts`):**
   - Zustand RAM-only (NO persist). Menyimpan `rawInput`, `preset`, `customWords`, `allowlist`, `manualSelections`, `disabledMatchIds`, `matches`, `sanitizedOutput`, `vault`, `aiResponseInput`, `restoredOutput`, serta aksi `wipeSession()`.
   - Hubungkan ke engine `src/engines/pii/` dengan debounce 150ms saat mengetik.
4. **Komponen Module A (`src/components/firewall/`):**
   - **Split-Pane Editor:** Kiri untuk Input Asli (dengan preset selector, tombol **Try Demo** yang mengisi kode Node.js + fake API key + DB URL + NIK dummy valid dari `src/demos/firewallDemo.ts`, dan fitur blokir teks manual + tombol/shortcut `Ctrl/Cmd + Shift + M` untuk "Mask Selection"). Kanan untuk Output Aman + tombol **Copy Sanitized** + badge jumlah entitas tersamar.
   - **Vault & Rules Bar:** Menampilkan daftar token aktif dalam sesi (klik token untuk Unmask/Toggle atau masukkan ke Allowlist) + input cepat untuk menambah Custom Word.
   - **Restore AI Response Panel:** Panel collapsible/terbuka di bawah editor untuk paste balasan AI, toggle *Smart Match*, hasil teks pulih siap copy, dan ringkasan audit pemulihan.

Jalankan `npm run build` dan `npx tsc --noEmit` untuk memastikan nol error.
```

---

## Sesi 3: Module B — KTP & Image Watermark Studio + EXIF Scrubber
**Mode Disarankan:** Planning Mode (`/plan`) untuk engine & canvas, atau Fast Mode jika langsung eksekusi.

```text
Baca `.agents/rules/architecture.md` dan Bagian 3.2 serta Bagian 8 (risiko resolusi iOS Safari) dari `PRD_Privacy_Airlock.md`.

Tugas Sesi 3: Bangun Module B (KTP & Image Watermark Studio) secara lengkap.
Install dependensi yang dibutuhkan: `exifr`.
Batas file: `src/engines/image/*`, `src/stores/useImageStore.ts`, `src/demos/ktpDemo.ts`, `src/components/watermark/*`, dan sambungkan ke Tab 2 di `src/App.tsx` (gunakan `React.lazy`).

Spesifikasi implementasi:
1. **Pure Engine (`src/engines/image/`):**
   - `watermarkMath.ts`: Kalkulasi posisi grid diagonal berulang (*Tiled Diagonal Grid*) dan *Center Stamp*, serta helper downscale proporsional otomatis jika sisi terpanjang gambar > 3840px (mencegah batas memori Canvas Safari iOS).
   - `metadataDiff.ts`: Memformat hasil bacaan `exifr` (Model Kamera, Tanggal, GPS Latitude/Longitude, Software) menjadi struktur laporan *Before/After*.
2. **Demo KTP Sintetis (`src/demos/ktpDemo.ts`):**
   - Buat generator kanvas lokal yang menghasilkan gambar kartu identitas fiktif/dummy ("REPUBLIK CONTOH — KARTU IDENTITAS DEMO") agar tombol **Try Demo** langsung berfungsi tanpa aset eksternal.
3. **Fitur UI (`src/components/watermark/`):**
   - **Upload Lokal:** Drag-and-drop, file picker, dan clipboard paste (`Ctrl/Cmd + V`) untuk JPEG/PNG/WebP. Gunakan `createImageBitmap` untuk menjaga orientasi foto HP.
   - **Panel Inspektor EXIF:** Menampilkan metadata tersembunyi yang ditemukan di foto asli, dan lencana hijau `"0 EXIF / 0 GPS tersisa"` saat ekspor (karena re-render piksel murni ke Canvas).
   - **Kontrol Watermark Anti-Crop:** Template cepat Indonesia (*VERIFIKASI LAMARAN KERJA*, *VERIFIKASI SEWA / KOS*, *VERIFIKASI PERBANKAN*), teks kustom, toggle tanggal otomatis (`DD MMM YYYY`), mode pola (*Tiled Diagonal* / *Center Stamp*), slider *Opacity*, *Font Size*, *Density*, *Angle*, dan *Color Mode* (*Auto Dual-Stroke* putih+outline hitam, Dark, Light, Crimson).
   - **Selective Brush Redaction:** Alat gambar kotak/kuas di atas kanvas (mode *Solid Black*, *Pixelate*, *Gaussian Blur*) + *Undo/Redo* (maks 20 langkah) dan *Reset*.
   - **Ekspor:** Pilihan format (`JPEG`/`WebP`/`PNG`), slider kualitas (50-100%), estimasi ukuran file real-time, dan tombol Download.
   - **Mobile-First Layout:** Di layar `< 768px`, kanvas pratinjau sticky di atas (40% viewport) dan panel kontrol bisa di-scroll di bawahnya.
4. **Memory Hygiene:** Pastikan `URL.revokeObjectURL` dipanggil saat ganti gambar/unmount, dan hubungkan ke tombol global **Panic Wipe** (reset kanvas ke `0x0`).

Jalankan `npm run build` dan `npx vitest run` untuk verifikasi.
```

---

## Sesi 4: Module C — Permanent PDF Redaction & Metadata Sanitizer
**Mode Disarankan:** Planning Mode (`/plan`) — kritis untuk keamanan redaksi & manajemen memori.

```text
Baca `.agents/rules/architecture.md` dan Bagian 3.3, 4.3, 5.2, serta Bagian 8 dari `PRD_Privacy_Airlock.md`.

Tugas Sesi 4: Bangun Module C (Permanent PDF Redaction & Metadata Sanitizer).
Install dependensi: `pdfjs-dist` dan `pdf-lib`.
Batas file: `src/engines/pdf/*`, `src/workers/pdfRedactor.worker.ts`, `src/stores/usePdfStore.ts`, `src/demos/pdfDemo.ts`, `src/components/pdf/*`, dan sambungkan ke Tab 3 di `src/App.tsx` (gunakan `React.lazy`).

Spesifikasi implementasi:
1. **Demo PDF Sintetis (`src/demos/pdfDemo.ts`):**
   - Gunakan `pdf-lib` untuk membuat dokumen PDF 2 halaman di memori secara programatis (berisi contoh invoice palsu dengan NIK dummy, email, dan metadata `Author: Demo User` / `Creator: Confidential App`) untuk tombol **Try Demo**.
2. **PDF Viewer & Pemilihan Redaksi (`src/components/pdf/`):**
   - Render halaman PDF menggunakan `pdfjs-dist` (pastikan worker `pdfjs-dist` di-bundle lokal via Vite `?url`, bukan CDN luar).
   - Navigasi halaman (prev/next/thumbnail), kontrol zoom (50%-200%), dan modal input password jika PDF terenkripsi.
   - **Manual Box Redaction:** Tarik kotak di atas halaman PDF; simpan koordinat sebagai rasio ternormalisasi `(xRatio, yRatio, widthRatio, heightRatio)` dalam `RedactionBox[]`.
   - **Search & Auto-Redact:** Ekstrak koordinat teks via `pdfjs-dist` (`src/engines/pdf/textCoordMapper.ts`), hubungkan dengan regex/PII engine dari `src/engines/pii/` atau kata kunci manual untuk menandai kotak redaksi otomatis di semua halaman.
3. **True Destructive Redaction & Metadata Stripper (`src/engines/pdf/pdfSanitizer.ts` & Worker):**
   - **WAJIB:** Halaman yang memiliki `RedactionBox` dirender secara sekuensial (satu per satu untuk mencegah OOM) ke canvas beresolusi tinggi (default 200 DPI, opsi 150-300 DPI), gambar kotak redaksi solid hitam langsung ke piksel canvas, ubah ke gambar datar (*flattened*), lalu masukkan ke dokumen PDF baru via `pdf-lib`.
   - Sediakan toggle opsional `"Flatten Seluruh Dokumen"`.
   - Hapus seluruh Info Dictionary (`Title`, `Author`, `Subject`, `Keywords`, `Creator`, `Producer`, `CreationDate`, `ModDate`) dan hapus stream metadata **XMP** dari katalog PDF.
   - Tampilkan progress bar selama ekspor + tombol *Cancel*, lalu tampilkan **Modal Laporan Audit Sanitasi PDF** (metadata yang dihapus, halaman di-flatten, jumlah area redaksi, perbandingan ukuran file) sebelum/saat unduh.
4. **Memory Hygiene:** Selalu gunakan `bytes.slice()` sebelum mengirim `ArrayBuffer` ke `pdfjs-dist`, reset dimensi kanvas ke `0x0` setelah tiap halaman selesai di-flatten, dan hubungkan ke **Panic Wipe**.

Jalankan `npm run build` dan `npx tsc --noEmit` untuk verifikasi.
```

---

## Sesi 5: PWA Offline, Strict CSP (`public/_headers`), Optimasi & Audit Final
**Mode Disarankan:** Fast Mode.

```text
Baca `.agents/rules/architecture.md` dan Bagian 4.3, Bagian 7, serta Bagian 9.2 dari `PRD_Privacy_Airlock.md`.

Tugas Sesi 5: Finalisasi keamanan, dukungan Offline PWA, optimasi bundle, dan persiapan deploy ke Cloudflare Pages.
Batas file: `vite.config.ts`, `public/_headers`, `index.html`, `src/App.tsx`, dan `src/components/layout/TrustHeader.tsx`.

Spesifikasi implementasi:
1. **PWA Offline (`vite-plugin-pwa`):**
   - Install dan konfigurasikan `vite-plugin-pwa` dengan Workbox `generateSW` agar seluruh aset statis (JS, CSS, HTML, worker, font lokal jika ada) ter-precache otomatis.
   - Tambahkan manifest PWA lengkap (nama "Privacy Airlock", short_name "PrivacyLock", display "standalone", theme_color `#0F172A`).
   - Hubungkan event registrasi Service Worker ke indikator `Offline Ready` di `TrustHeader.tsx`.
2. **Strict Security Headers (`public/_headers`):**
   - Buat file `public/_headers` untuk Cloudflare Pages sesuai Bagian 4.3 PRD (CSP `default-src 'self'`, `connect-src 'self'`, `worker-src 'self' blob:`, `img-src 'self' blob: data:`, `object-src 'none'`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, `Permissions-Policy` ketat).
3. **Verifikasi Code-Splitting & Error Boundary:**
   - Pastikan Module B (`WatermarkStudio`) dan Module C (`PdfSanitizer`) dibungkus `React.lazy` + `Suspense` dengan fallback loading yang rapi serta `ErrorBoundary` per modul.
4. **Audit Final:**
   - Jalankan `npx vitest run` (pastikan semua test lulus).
   - Jalankan `npm run build` dan laporkan ukuran chunk awal (initial JS gzipped) serta pastikan tidak ada warning kritis.
```