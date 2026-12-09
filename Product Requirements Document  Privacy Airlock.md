# Product Requirements Document (PRD): Privacy Airlock (Privacy Lock)

| Atribut Dokumen | Detail |
| :--- | :--- |
| **Nama Produk** | **Privacy Airlock** (Alias Publik: **Privacy Lock**) |
| **Versi Dokumen** | `v1.0.0 — Master Engineering & Product Specification` |
| **Status** | Siap Eksekusi (Ready for Development) |
| **Kategori Produk** | *Local-First Privacy Utility Web Application* (PWA, *Zero-Upload*) |
| **Target Platform** | Web Desktop (Chrome, Edge, Firefox, Safari) & Mobile Web (Android/iOS) |
| **Arsitektur Inti** | 100% *Client-Side Processing* (Browser + Web Workers + Canvas + WASM) |
| **Target Hosting** | Cloudflare Pages (Static Asset Delivery + Strict CSP Headers) |

---

## 1. Visi Produk & Analisis Masalah

### 1.1 Pernyataan Masalah (*Problem Statement*)
Pengguna internet modern menghadapi dua celah kebocoran privasi harian yang belum memiliki solusi praktis, tepercaya, dan lintas perangkat:

1. **Kebocoran Data ke LLM (*Shadow AI Leakage*):** Developer, mahasiswa, dan pekerja kantoran rutin menyalin potongan kode, file `.env`, *error log*, kontrak kerja, hingga data klien ke ChatGPT, Claude, atau Gemini. Menghapus data sensitif secara manual memakan waktu, rawan terlewat, dan merusak konteks saat jawaban AI harus diterapkan kembali.
2. **Penyalahgunaan Dokumen Identitas & Redaksi PDF Palsu:** Masyarakat Indonesia sering diminta mengirimkan foto KTP/NPWP via WhatsApp atau formulir daring untuk verifikasi administrasi. Situs *watermark* atau editor PDF daring yang ada memaksa pengguna mengunggah dokumen sensitif ke server pihak ketiga. Selain itu, menutup teks PDF dengan kotak hitam di editor biasa tidak menghapus lapisan teks (*text layer*) di baliknya—teks rahasia masih bisa disalin (*copy-paste*) dan metadata tersembunyi (GPS, jenis perangkat, riwayat revisi) tetap menempel di file.

### 1.2 Visi & Prinsip Inti (*Core Value Proposition*)
**Privacy Airlock** adalah "ruang karantina" lokal di dalam browser sebelum teks, foto identitas, atau dokumen PDF dikirim keluar ke internet.

> **Prinsip Struktural — Verifiable Zero-Upload:** Aplikasi dirancang secara arsitektural agar *mustahil* mengirim data pengguna ke server mana pun. Bahkan jika koneksi internet diputus total setelah halaman termuat, seluruh fitur utama berjalan 100% normal dan dapat dibuktikan langsung melalui panel *Network* di DevTools (`0 bytes sent`) serta kebijakan *Content Security Policy* (CSP) ketat.

### 1.3 Persona Pengguna Target

| Persona | Kebutuhan Utama | Konteks Penggunaan | Perangkat Dominan |
| :--- | :--- | :--- | :--- |
| **Developer & Mahasiswa IT** | Menyamarkan API key, kredensial DB, IP server, JWT, dan nama variabel sensitif sebelum *prompting* ke AI, lalu mengembalikannya otomatis. | Harian saat *debugging*, *code review*, dan menyusun dokumentasi teknis. | Desktop / Laptop |
| **Pekerja Kantoran & Freelancer** | Menyamarkan nama klien/nominal kontrak sebelum diringkas AI; menghapus klausul sensitif & metadata PDF secara permanen sebelum dikirim. | Mingguan saat mengurus kontrak, slip gaji, *invoice*, dan dokumen HR. | Desktop & Mobile |
| **Pengguna Umum (Indonesia)** | Memasang *watermark* anti-*crop* bertanggal dan berkeperluan pada foto KTP/SIM serta memburamkan tanda tangan dalam <15 detik tanpa instal aplikasi. | Insidental saat melamar kerja, menyewa barang/kos, atau verifikasi layanan. | Smartphone (Mobile Web) |

---

## 2. Ruang Lingkup & Peta Rilis (*Phased Scope*)

### 2.1 Rencana Bertahap

| Fase | Modul & Fitur Utama | Target Hasil (*Definition of Done*) |
| :--- | :--- | :--- |
| **Fase 1 (MVP Core)** | **Module A:** AI Prompt Firewall (Regex + Entropy + NIK Validator + Reversible Vault + Manual Override) + **Module D:** *Try Demo*, *Zero-Upload Status Badge*, *Panic Wipe*, & PWA Offline. | Web app live di Cloudflare Pages, *unit test engine* 100% lulus, berjalan penuh tanpa internet. |
| **Fase 2 (Document Shield)** | **Module B:** KTP & Image Watermark Studio (Anti-Crop Tiled Watermark, Selective Blur/Redact Brush, EXIF/Metadata Scrubber & Inspector). | Optimal di layar HP & desktop, terbukti menghapus EXIF/GPS, hasil unduhan tajam & ringan. |
| **Fase 3 (Deep PDF Sanitizer)** | **Module C:** Permanent PDF Redaction (True Destructive Redaction via Page Flattening, Search-to-Redact, PDF Metadata/XMP Stripper) + OCR Fallback opsional (`tesseract.js` lazy-loaded). | Teks PDF terblokir tidak bisa di-*copy* maupun diekstrak dengan `pdftotext`, memori WASM bersih. |
| **Fase 4 (Smart Local AI — Opsional)** | Integrasi model NER lokal ringan via `onnxruntime-web` untuk deteksi nama orang/organisasi konteks bahasa Indonesia & Inggris di Module A (diunduh *on-demand* ke OPFS). | Opt-in toggle dengan indikator unduhan model, *fallback* mulus ke *deterministic engine*. |

### 2.2 Di Luar Ruang Lingkup (*Explicit Non-Goals*)
* **Tidak ada sistem akun, login, database cloud, atau sinkronisasi riwayat antar perangkat.**
* **Tidak ada backend API** untuk pemrosesan file atau *analytics* yang merekam isi input pengguna.
* **Tidak ada penyimpanan data sensitif di `localStorage` atau `IndexedDB`** (seluruh teks input dan *Token Vault* hanya hidup di RAM/memori sesi dan musnah seketika saat tab ditutup atau tombol *Wipe* ditekan).
* **Bukan editor PDF serbaguna** (tidak menyediakan fitur edit paragraf, tambah halaman, atau tanda tangan digital).

---

## 3. Spesifikasi Kebutuhan Fungsional (*Functional Requirements*)

### 3.1 Module A — AI Prompt Firewall (Penyamaran & Pemulihan Teks Reversibel)

#### FR-A1: Mesin Deteksi Multi-Lapis (*Hybrid Detection Engine*)
Aplikasi harus memindai teks masukan secara *real-time* (dengan *debounce* 150ms–250ms untuk teks besar) menggunakan empat lapis deteksi deterministik:

1. **Detektor Rahasia Teknis (*Developer Secrets*):**
   * Pola prefiks spesifik: OpenAI/Anthropic keys (`sk-...`), AWS Access Key (`AKIA[0-9A-Z]{16}`), GitHub tokens (`ghp_`, `github_pat_`), Google API keys (`AIza...`), Slack tokens (`xox[baprs]-`), Stripe keys (`sk_live_`, `pk_live_`).
   * String koneksi database (`postgres://`, `mysql://`, `mongodb+srv://`, `redis://`) beserta kredensial `user:pass@host`.
   * JSON Web Token (`eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+`), Private Key blocks (`-----BEGIN .* PRIVATE KEY-----`).
   * Assignment sensitif dalam `.env` / JSON / YAML (`PASSWORD=`, `SECRET=`, `TOKEN=`, `API_KEY=`).
   * **High-Entropy String Detector:** Menghitung *Shannon Entropy* ($H \ge 4.2$ pada string panjang $\ge 20$ karakter di dekat kata kunci sensitif) untuk menangkap *secret* kustom yang tidak punya prefiks standar.
2. **Detektor Identitas Indonesia & Umum (*PII*):**
   * **NIK Indonesia (16 digit):** Tidak sekadar mencocokkan 16 angka acak, melainkan memvalidasi struktur kode provinsi (2 digit), kode kabupaten/kota (2 digit), tanggal lahir (digit 7–12, termasuk aturan `+40` untuk perempuan), dan nomor urut (4 digit) agar *false positive* minimal.
   * **NPWP** (format 15 digit lama & 16 digit baru), **Nomor Telepon Indonesia** (`+62`, `62`, `08xx` dengan atau tanpa pemisah `-`/spasi), **Email**, **Alamat IPv4/IPv6**, **Nomor Kartu Kredit/Debit** (wajib lulus validasi algoritma **Luhn**), dan **Nomor Rekening** (kontekstual di dekat kata kunci seperti *rek*, *BCA*, *Mandiri*, *BRI*, *BNI*, *IBAN*).
3. **Detektor Kustom Pengguna (*Custom Rules & Allowlist*):**
   * Pengguna dapat menambahkan daftar kata/frasa manual untuk disamarkan (misal: nama proyek rahasia `"KawalWarga"`, nama klien `"PT Maju Jaya"`).
   * Pengguna dapat memasukkan kata ke *Allowlist* (pengecualian) agar tidak pernah disamarkan (misal: `localhost`, `127.0.0.1`, `example@domain.com`).
4. **Profil Preset (*Detection Presets*):**
   * *Developer / Code Mode* (aktif: Secrets, Env, DB URL, IP, Email; nonaktif: nominal uang biasa).
   * *Legal & Document Mode* (aktif: NIK, NPWP, Phone, Email, Bank Account, Custom Names).
   * *Paranoid / All-In Mode* (seluruh detektor + *high-entropy* agresif).

#### FR-A2: Mesin Tokenisasi Konsisten & Kamus Pemetaan (*Reversible Vault*)
* Setiap entitas unik yang terdeteksi diberi token deterministik dalam sesi aktif: `[API_KEY_1]`, `[NIK_1]`, `[EMAIL_1]`, `[DB_URL_1]`.
* **Konsistensi Relasional:** Jika email `dandy@example.com` muncul 5 kali di teks yang sama, kelimanya harus diganti menjadi `[EMAIL_1]` (bukan `_1` sampai `_5`), sehingga AI tetap memahami keterkaitan konteks antarbaris kode atau klausul kontrak.
* **Resolusi Tumpang Tindih (*Span Overlap Resolution*):** Jika dua aturan mendeteksi rentang karakter yang saling bertumpuk (misal: email di dalam string URL database), aturan dengan prioritas lebih tinggi dan rentang lebih panjang yang menang; sistem tidak boleh menghasilkan token rusak/bersarang.

#### FR-A3: Tinjauan Interaktif & Redaksi Manual (*Human-in-the-Loop*)
* Teks asli ditampilkan dengan *inline highlight* berkode warna sesuai kategori (Merah = Secret/Key, Oranye = Identitas/NIK, Biru = Kontak/Network, Ungu = Manual).
* Mengklik token tertentu membuka *popover* cepat dengan opsi: **Abaikan (Unmask)**, **Ubah Kategori**, atau **Tambahkan ke Allowlist**.
* Pengguna dapat memblokir teks apa pun secara manual dengan kursor lalu menekan tombol **"Mask Selection"** (atau shortcut `Ctrl/Cmd + Shift + M`) untuk langsung membuat token `[CUSTOM_1]`.

#### FR-A4: Panel Pemulihan Jawaban AI (*Smart Re-Hydration Engine*)
* Tersedia panel khusus **"Restore AI Response"** untuk menempelkan teks balasan dari ChatGPT/Claude/Gemini.
* Mesin pemulihan secara otomatis mengganti seluruh token (`[API_KEY_1]` $\rightarrow$ nilai asli) secara lokal.
* **Toleransi Mutasi LLM (*Fuzzy Token Recovery*):** AI terkadang menghilangkan tanda kurung siku, mengubah kapitalisasi, atau menambahkan spasi/escape markdown (misal: `\[API\_KEY\_1\]` atau `api_key_1`). Mesin pemulihan harus menyediakan mode *"Smart Match"* (opsional, aktif default) yang mendeteksi variasi tersebut dan menandainya dengan *highlight* hijau agar pengguna tahu bagian mana yang berhasil dipulihkan.
* Fitur **Audit Diff Pemulihan:** Menampilkan ringkasan *"6 dari 6 token berhasil dipulihkan; 0 token tidak dikenal"*.

---

### 3.2 Module B — KTP & Image Watermark Studio (Anti-Crop & EXIF Scrubber)

#### FR-B1: Unggah Lokal & Pra-Pemrosesan Aman
* Mendukung format `JPEG`, `PNG`, `WebP`, dan `HEIC/HEIF` (opsional/peringatan fallback jika browser non-Safari) melalui *drag-and-drop*, *file picker*, maupun *paste* langsung dari clipboard (`Ctrl/Cmd + V`).
* Penanganan orientasi gambar otomatis menggunakan `createImageBitmap` dengan opsi orientasi agar foto dari kamera HP tidak miring 90 derajat saat dirender ke Canvas.

#### FR-B2: Pembersihan Metadata & Inspektor EXIF (*Before/After Proof*)
* Sebelum diproses, aplikasi memindai dan menampilkan **Panel Inspeksi Metadata** yang memperlihatkan data tersembunyi di foto asli (jika ada): Model Kamera/HP, Tanggal Pengambilan, Koordinat GPS, Orientasi, dan Software Editor.
* Saat diekspor, seluruh gambar dirender ulang ke HTML5 Canvas baru menjadi piksel murni (`toBlob`), yang secara struktural memusnahkan 100% segmen EXIF, IPTC, XMP, dan *thumbnail* tersembunyi.
* Setelah ekspor, sistem menampilkan lencana verifikasi: **"Metadata Dibersihkan: 0 EXIF / 0 GPS tersisa"**.

#### FR-B3: Generator Watermark Anti-Crop
* **Template Cepat Indonesia:** Pilihan instan seperti *"VERIFIKASI LAMARAN KERJA"*, *"VERIFIKASI SEWA / KOS"*, *"VERIFIKASI PERBANKAN / FINTECH"*, atau teks kustom bebas.
* **Otomatisasi Tanggal:** Toggle untuk menempelkan tanggal hari ini otomatis (format `DD MMM YYYY`, misal `09 DES 2026`).
* **Mode Pola Anti-Crop:**
  * *Tiled Diagonal Grid* (pola teks berulang miring $-30^\circ$ hingga $-45^\circ$ menutup seluruh permukaan gambar sehingga tidak mungkin dipotong tanpa merusak area data penting).
  * *Center Stamp + Border* (stempel tebal di tengah dengan teks kecil berulang di latar).
* **Kontrol Visual Presisi:** Slider untuk **Opacity** (10%–70%), **Ukuran Font**, **Jarak Antar Baris (*Density*)**, **Sudut Rotasi**, **Warna Teks** (Hitam, Putih, Merah, atau *Auto Dual-Stroke*—teks putih dengan *outline* tipis hitam agar tetap terbaca di latar terang maupun gelap).

#### FR-B4: Alat Sensor Selektif (*Brush Redaction*)
* Pengguna dapat menggambar kotak atau sapuan kuas langsung di atas kanvas foto untuk menyensor bagian tertentu (misal: tanda tangan, foto wajah, atau kode QR/barcode) dengan 3 mode: **Solid Black**, **Pixelate (Mozaik)**, atau **Gaussian Blur**.
* Mendukung *Undo / Redo* (riwayat maksimal 20 langkah) dan *Reset All*.

#### FR-B5: Ekspor & Optimasi Ukuran
* Pilihan format output (`JPEG`, `WebP`, `PNG`) dan slider kualitas (50%–100%) disertai estimasi ukuran file hasil secara *real-time* (berguna jika formulir administrasi membatasi unggahan maksimal 1 MB atau 500 KB).

---

### 3.3 Module C — Permanent PDF Redaction & Metadata Sanitizer

#### FR-C1: Navigasi & Pratinjau PDF Berbasis Worker
* Merender dokumen PDF multi-halaman di browser menggunakan `pdfjs-dist` pada Web Worker terpisah.
* Menyediakan navigasi thumbnail halaman, kontrol *zoom* (50%–200%), dan indikator jumlah halaman.
* Deteksi PDF terenkripsi/berkata sandi: Menampilkan modal input kata sandi lokal untuk membuka dokumen tanpa error *crash*.

#### FR-C2: Mode Pemilihan Redaksi
1. **Manual Box Redaction:** Pengguna menarik kotak persegi di atas area mana pun di halaman PDF (teks, tanda tangan, gambar, tabel).
2. **Search & Auto-Redact:** Pengguna mengetik kata kunci atau menyalakan detektor PII otomatis (berbagi *engine* regex dari Module A) untuk menyorot dan menandai seluruh kemunculan NIK, email, atau nominal di semua halaman sekaligus berdasarkan koordinat teks dari `pdfjs-dist`.
3. **OCR Fallback Opsional (PDF Hasil Scan):** Jika halaman PDF tidak memiliki lapisan teks (gambar pindaian murni), aplikasi menampilkan banner informasi dan tombol opsional **"Jalankan OCR Lokal"** menggunakan `tesseract.js` (diunduh *lazy* dalam 1 Web Worker berurutan) agar fitur pencarian otomatis tetap bisa dipakai.

#### FR-C3: True Destructive Redaction (Penghapusan Permanen)
> **Aturan Keamanan Kritis:** Menambahkan kotak hitam di atas PDF menggunakan `pdf-lib` saja **DILARANG** sebagai metode final karena teks di bawahnya tetap ada di *content stream* PDF.

Untuk menjamin teks dan objek di balik kotak hitam benar-benar musnah secara permanen:
* Halaman yang memiliki area redaksi dirender ke *offscreen canvas* beresolusi tinggi (default **200 DPI**, dapat dipilih 150–300 DPI) bersama kotak redaksi solid yang digambar langsung ke piksel kanvas.
* Piksel kanvas tersebut dienkode menjadi gambar datar (*flattened image*) lalu disusun kembali menjadi halaman PDF baru via `pdf-lib`.
* Halaman yang *tidak* memiliki area redaksi dapat dipertahankan aslinya (hanya dibersihkan metadatanya) atau ikut di-*flatten* jika pengguna mengaktifkan mode **"Flatten Seluruh Dokumen"**.
* **Hasil Terjamin:** Lapisan teks, vektor tersembunyi, dan objek di area yang disensor hancur permanen—tidak bisa diblokir kursor, tidak bisa di-*copy*, dan tidak terbaca oleh `pdftotext` maupun parser PDF lainnya.

#### FR-C4: Sanitasi Metadata & Struktur Tersembunyi PDF
Saat menyimpan PDF baru, `pdf-lib` wajib menghapus/mengosongkan:
* Info Dictionary standar (`Title`, `Author`, `Subject`, `Keywords`, `Creator`, `Producer`, `CreationDate`, `ModDate`).
* Stream metadata **XMP** (*Extensible Metadata Platform*).
* Anotasi komentar tersembunyi, *form fields* aktif (di-*flatten*), dan lampiran tersembunyi (*embedded files*) jika ada.
* Menampilkan **Laporan Audit Sanitasi PDF** (daftar metadata yang dihapus, jumlah area redaksi permanen, jumlah halaman yang di-*flatten*, perbandingan ukuran file).

---

### 3.4 Module D — Trust Verification, Sandbox & Keamanan Sesi

#### FR-D1: One-Click "Try Demo" Sandbox
Setiap modul (A, B, dan C) wajib memiliki tombol **"Try Demo"** di posisi strategis saat *empty state*:
* **Demo Module A:** Mengisi editor dengan contoh file konfigurasi Node.js/TypeScript berisi *fake* OpenAI key, URL PostgreSQL palsu, NIK *dummy* valid secara struktur, dan potongan draf kontrak.
* **Demo Module B:** Memuat gambar ilustrasi kartu identitas contoh (*dummy KTP* non-nyata dengan data EXIF sintetis) agar pengunjung dapat langsung mencoba *watermark* dan inspektor EXIF.
* **Demo Module C:** Menghasilkan PDF 2 halaman sintetis secara programatis di memori via `pdf-lib` (berisi draf *invoice* palsu + metadata pembuat palsu) untuk langsung diuji redaksi permanennya.

#### FR-D2: Indikator Status Privasi & Mode Offline (*Trust Bar*)
* Header selalu menampilkan status dinamis:
  * `Local Only • 0 Bytes Uploaded` (dengan modal penjelasan cara memverifikasi di tab *Network* DevTools).
  * `Offline Ready` (aktif setelah Service Worker selesai menyimpan aset aplikasi di cache).
  * Indikator otomatis berubah menjadi `Offline Mode Active — Tetap Berfungsi Penuh` saat pengguna memutus Wi-Fi (`navigator.onLine === false`).

#### FR-D3: Panic Wipe ("Bersihkan Sesi")
* Satu tombol pintas (dan shortcut `Ctrl/Cmd + Shift + Backspace`) untuk langsung:
  1. Mengosongkan seluruh teks input/output dan memusnahkan `TokenVault` dari RAM.
  2. Mencabut semua `Blob URL` (`URL.revokeObjectURL`).
  3. Menghentikan (*terminate*) seluruh Web Worker aktif dan mereset kanvas HTML5 ke dimensi `0x0`.
  4. Menampilkan toast konfirmasi bahwa jejak sesi telah dibersihkan.

---

## 4. Arsitektur Teknis & Desain Sistem

### 4.1 Pilihan Tech Stack

| Lapisan | Teknologi | Alasan Teknis |
| :--- | :--- | :--- |
| **Build & Core** | Vite + React 19 (atau 18) + TypeScript (`strict: true`) | *Cold start* cepat, *bundle* statis murni, tipe data ketat meminimalkan bug saat dikerjakan agen AI. |
| **Styling** | Tailwind CSS v4 | *Zero-runtime CSS*, ringan, mudah membangun sistem desain editorial yang tajam dan konsisten. |
| **State Management** | Zustand (In-Memory Only, *tanpa middleware persist*) | Cepat, modular per fitur, mencegah re-render berlebihan pada editor teks & kanvas, menjamin data sensitif tidak pernah ditulis ke `localStorage`. |
| **PDF Engine** | `pdfjs-dist` (render & koordinat teks) + `pdf-lib` (rekonstruksi & metadata strip) | Standar industri *client-side* berlisensi Apache-2.0/MIT; dipisahkan ke chunk *lazy-loaded*. |
| **OCR Engine (Opsional)** | `tesseract.js` (diunduh *on-demand*) | Dijalankan ketat di 1 Web Worker berurutan dengan pembersihan `worker.terminate()` wajib. |
| **EXIF Inspector** | `exifr` (lightweight read-only parser) | Cepat membaca metadata EXIF/GPS sebelum dihapus lewat re-encoding Canvas. |
| **PWA & Offline** | `vite-plugin-pwa` (Workbox precaching) | Memastikan seluruh aset JS/CSS/WASM tersimpan lokal untuk pemakaian tanpa internet. |
| **Testing** | Vitest (`vitest run`) + Testing Library | Eksekusi *unit test* terminal milidetik tanpa membakar kuota Browser Agent di Antigravity. |

### 4.2 Struktur Direktori Proyek (Pemisahan Ketat Logika vs UI)

Struktur berikut dirancang agar *engine* inti 100% independen dari React/DOM sehingga mudah diuji di Node/Vitest dan hemat konteks saat dikembangkan dengan Antigravity:

```text
privacy-airlock/
├── .agents/
│   └── rules/
│       └── architecture.md        # Aturan ketat arsitektur & batas folder untuk Antigravity
├── public/
│   ├── _headers                   # Strict CSP & Security Headers untuk Cloudflare Pages
│   └── icons/                     # Ikon PWA
├── src/
│   ├── engines/                   # PURE TYPESCRIPT ONLY (No React, No DOM/Window!)
│   │   ├── pii/
│   │   │   ├── patterns.ts        # Regex terverifikasi (Secrets, ID, Network)
│   │   │   ├── validators.ts      # Luhn check, NIK Indonesia validator, Shannon Entropy
│   │   │   ├── overlapResolver.ts # Resolusi rentang tumpang tindih
│   │   │   ├── masker.ts          # Tokenizer deterministik & Vault manager
│   │   │   ├── rehydrator.ts      # Pemulihan token + Fuzzy LLM mutation recovery
│   │   │   └── presets.ts         # Konfigurasi preset (Dev, Legal, Paranoid)
│   │   ├── image/
│   │   │   ├── watermarkMath.ts   # Kalkulasi koordinat grid diagonal & rotasi
│   │   │   └── metadataDiff.ts    # Formatter laporan EXIF before/after
│   │   └── pdf/
│   │       ├── textCoordMapper.ts # Konversi koordinat teks pdfjs ke bounding box kanvas
│   │       └── pdfSanitizer.ts    # Pipeline flatten halaman & hapus XMP/Info dict
│   ├── workers/                   # Web Workers untuk tugas berat non-blocking
│   │   ├── piiScanner.worker.ts
│   │   ├── pdfRedactor.worker.ts
│   │   └── ocr.worker.ts
│   ├── stores/                    # Zustand ephemeral in-memory stores
│   │   ├── useFirewallStore.ts
│   │   ├── useImageStore.ts
│   │   └── usePdfStore.ts
│   ├── components/
│   │   ├── layout/                # TrustHeader, ModuleTabs, PanicWipeButton, OfflineBanner
│   │   ├── firewall/              # SplitEditor, HighlightLayer, VaultSidebar, RehydratePanel
│   │   ├── watermark/             # ImageCanvas, WatermarkControls, ExifInspector, BrushToolbar
│   │   ├── pdf/                   # PdfViewer, RedactionOverlay, SearchRedactBar, AuditModal
│   │   └── shared/                # Dropzone, DemoButton, SecurityBadge, ErrorBoundary
│   ├── demos/                     # Generator data dummy lokal (teks, KTP sintetis, PDF sintetis)
│   ├── types/                     # Definisi interface TypeScript terpusat
│   └── App.tsx                    # Lazy-loading router antar 3 modul utama
└── tests/
    └── engines/                   # Unit test ketat untuk semua modul di src/engines/
```

### 4.3 Arsitektur Keamanan & Manajemen Memori

#### Kebijakan Keamanan Browser (`public/_headers` di Cloudflare Pages)
Header keamanan diterapkan secara ketat untuk memblokir kebocoran data bahkan jika terjadi serangan XSS dari dependensi:

```http
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; worker-src 'self' blob:; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none';
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
```
*(Catatan: Jika Fase 3/4 mengaktifkan pengunduhan bobot model OCR/ONNX dari CDN resmi secara opt-in, domain CDN spesifik dapat ditambahkan secara eksplisit pada `connect-src` hanya jika tidak di-host mandiri di aset statis).*

#### Higienitas Memori (*Memory Hygiene Rules*)
1. **Pembersihan Object URL:** Setiap `URL.createObjectURL(blob)` wajib dipasangkan dengan `URL.revokeObjectURL()` pada `useEffect` cleanup atau saat file baru dimuat.
2. **Pembersihan Kanvas:** Saat gambar/halaman PDF ditutup, atur `canvas.width = 0; canvas.height = 0;` agar buffer GPU segera dilepas oleh *garbage collector*.
3. **Pemutusan Worker:** `ocr.worker.ts` wajib menjalankan `await worker.terminate()` di dalam blok `finally` setiap kali selesai memproses agar alokasi WASM (40–80 MB) tidak bocor.
4. **Salinan Buffer Aman:** Selalu gunakan `bytes.slice()` sebelum mengirim `ArrayBuffer` ke `pdfjs-dist` atau Worker agar tidak terjadi error `detached ArrayBuffer` saat diteruskan ke `pdf-lib`.

---

## 5. Struktur Data & Spesifikasi Algoritma Inti

### 5.1 Kontrak Tipe Data Utama (`src/types/airlock.ts`)

```typescript
export type EntityCategory =
  | 'API_KEY'
  | 'DB_URL'
  | 'PRIVATE_KEY'
  | 'JWT'
  | 'HIGH_ENTROPY'
  | 'NIK_ID'
  | 'NPWP_ID'
  | 'CREDIT_CARD'
  | 'PHONE_ID'
  | 'EMAIL'
  | 'IP_ADDRESS'
  | 'BANK_ACCOUNT'
  | 'CUSTOM';

export interface DetectionMatch {
  id: string;
  category: EntityCategory;
  originalValue: string;
  token: string;           // e.g., "[API_KEY_1]"
  startIndex: number;
  endIndex: number;
  confidence: number;      // 0.0 - 1.0
  source: 'REGEX' | 'ENTROPY' | 'VALIDATOR' | 'MANUAL';
  isActive: boolean;       // False jika di-unmask manual oleh user
}

export interface TokenVault {
  tokenToOriginal: Record<string, string>;
  originalToToken: Record<string, string>;
  categoryCounters: Partial<Record<EntityCategory, number>>;
}

export interface WatermarkConfig {
  text: string;
  includeDate: boolean;
  pattern: 'TILED_DIAGONAL' | 'CENTER_STAMP';
  opacity: number;         // 0.1 - 0.7
  fontSize: number;        // px relatif terhadap lebar gambar
  angleDeg: number;        // -60 s/d 60
  density: number;         // 1 (jarang) - 5 (rapat)
  colorMode: 'DUAL_STROKE' | 'DARK' | 'LIGHT' | 'CRIMSON';
}

export interface RedactionBox {
  id: string;
  pageNumber: number;      // 1-based index
  xRatio: number;          // Koordinat ternormalisasi (0.0 - 1.0) independen zoom/DPI
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
  source: 'MANUAL' | 'SEARCH' | 'AUTO_PII';
}

export interface PdfSanitizationReport {
  originalFileName: string;
  totalPages: number;
  flattenedPages: number[];
  redactionCount: number;
  strippedMetadataKeys: string[];
  xmpRemoved: boolean;
  originalSizeBytes: number;
  sanitizedSizeBytes: number;
}
```

### 5.2 Algoritma Kunci yang Wajib Diimplementasikan di `src/engines/`

1. **Algoritma Resolusi Tumpang Tindih (*Span Overlap Resolution*):**
   * Urutkan seluruh kandidat `DetectionMatch` berdasarkan: (a) `source === 'MANUAL'` prioritas tertinggi, (b) prioritas kategori (`PRIVATE_KEY > DB_URL > JWT > API_KEY > NIK_ID > ...`), (c) panjang span terpanjang (`endIndex - startIndex`), lalu (d) `startIndex` terkecil.
   * Iterasi kandidat secara berurutan; terima kandidat hanya jika rentangnya `[start, end)` tidak beririsan dengan rentang mana pun yang sudah diterima.
   * Terapkan substitusi teks dari belakang ke depan (*right-to-left index replacement*) agar pergeseran panjang karakter tidak merusak indeks match sebelumnya.

2. **Kalkulasi Shannon Entropy (Deteksi Secret Tanpa Prefiks):**
   $$H(X) = -\sum_{i=1}^{n} P(x_i) \log_2 P(x_i)$$
   * Dijalankan hanya pada token alfanumerik/base64 sepanjang 20–128 karakter yang tidak mengandung spasi dan tidak cocok dengan pola URL biasa/UUID standar (kecuali berada tepat setelah kunci seperti `secret`, `token`, `auth`, `key`). Ambang batas default: $H \ge 4.2$ untuk hex/alfanumerik atau $H \ge 4.5$ untuk string panjang.

3. **Validator Struktural NIK Indonesia (16 Digit):**
   * Ekstrak `DD = parseInt(nik.slice(6, 8))`, `MM = parseInt(nik.slice(8, 10))`, `YY = parseInt(nik.slice(10, 12))`.
   * Jika `DD > 40`, kurangi 40 (kode jenis kelamin perempuan).
   * Valid jika: `kodeProvinsi` ada dalam daftar kode provinsi resmi Kemendagri (11–96), `1 <= DD <= 31`, `1 <= MM <= 12`, dan 4 digit terakhir bukan `0000`.

4. **Normalisasi Koordinat PDF:**
   * Semua kotak redaksi disimpan sebagai rasio persentase `(xRatio, yRatio, widthRatio, heightRatio)` terhadap dimensi halaman, bukan piksel layar. Ini memastikan kotak yang digambar pengguna pada *zoom* 75% di layar HP mendarat tepat di piksel yang sama persis saat halaman dirender ulang pada 200 DPI di Web Worker.

---

## 6. Spesifikasi Desain UI/UX

### 6.1 Bahasa Desain (*Visual Aesthetic*)
* **Tema Utama:** *Clean Light-Mode Editorial Utility* — latar putih hangat (`#FAFAFA` / `#FFFFFF`), permukaan kartu dengan garis tepi tipis presisi (`1px solid #E5E7EB`), teks kontras tinggi (`#111827`), dan tipografi kombinasi *Sans-Serif* geometris untuk UI (`Inter` / `Plus Jakarta Sans`) serta *Monospace* presisi (`JetBrains Mono`) untuk kode, token, dan laporan metadata.
* **Semantik Warna Fungsional:**
  * **Emerald (`#059669`):** Status keamanan terverifikasi (*Zero-Upload*, *Offline Ready*, *Metadata Clean*, *Token Restored*).
  * **Amber/Orange (`#D97706`):** Deteksi PII sensitif & peringatan tinjau manual.
  * **Crimson (`#DC2626`):** Deteksi kredensial kritis (*API Key*, *Private Key*), area redaksi permanen, dan tombol *Panic Wipe*.
  * **Slate/Ink (`#0F172A`):** Aksi primer (Copy Sanitized, Download Safe Image, Export Redacted PDF).

### 6.2 Tata Letak & Alur Navigasi

```text
+-------------------------------------------------------------------------+
| [Lock Logo] Privacy Airlock    (●) Local Only • Offline Ready   [Wipe]  |
+-------------------------------------------------------------------------+
| [ 1. AI Prompt Firewall ]  [ 2. KTP & Image Watermark ]  [ 3. PDF Safe] |
+-------------------------------------------------------------------------+
|                                                                         |
|  (Contoh Layout Module A — Desktop Split-Pane)                          |
|  +-------------------------------+  +--------------------------------+  |
|  | INPUT ASLI (Lokal) [Try Demo] |  | OUTPUT AMAN (Siap ke AI) [Copy]|  |
|  | Preset: [Dev Mode v]          |  | 4 entitas disamarkan           |  |
|  |                               |  |                                |  |
|  | const key = "[sk-proj-99..]"  |  | const key = "[API_KEY_1]"      |  |
|  | // NIK: [3603120508050001]    |  | // NIK: [NIK_1]                |  |
|  +-------------------------------+  +--------------------------------+  |
|  | VAULT KAMUS SESI (RAM Only):  [API_KEY_1] [NIK_1] [+ Custom Rule] |  |
|  +-------------------------------------------------------------------+  |
|  | v RESTORE AI RESPONSE (Paste balasan ChatGPT di sini -> Auto-Balik)|  |
|  +-------------------------------------------------------------------+  |
+-------------------------------------------------------------------------+
```

### 6.3 Adaptasi Mobile & Aksesibilitas
* **Mobile-First untuk Module B (KTP Watermark):** Pada layar `< 768px`, pratinjau kanvas ditempatkan *sticky* di bagian atas (40% tinggi layar) dan panel kontrol (*template*, teks tujuan, *opacity*, *download*) dapat digulir di bawahnya agar pengguna HP bisa melihat perubahan *watermark* secara langsung tanpa naik-turun halaman.
* **Aksesibilitas (WCAG AA):** Kontras teks minimal 4.5:1, navigasi keyboard lengkap (`Tab`, `Esc` menutup modal, `Ctrl+Shift+M` untuk sensor teks terpilih), dan *aria-live region* untuk pengumuman hasil pemindaian atau status ekspor.

---

## 7. Kebutuhan Non-Fungsional (*NFRs*) & Anggaran Performa

| Parameter | Target Kuantitatif | Metode Verifikasi |
| :--- | :--- | :--- |
| **Zero Network Leakage** | `0 bytes` data input/dokumen terkirim ke jaringan eksternal. | Audit tab *Network* DevTools + tes pemutusan Wi-Fi. |
| **Latensi Scan Teks (Module A)** | `< 50 ms` untuk teks 50 KB (~10.000 kata); `< 200 ms` untuk 500 KB (di Worker). | Benchmark Vitest + Performance API. |
| **Latensi Render Watermark (Module B)** | `< 16 ms` (60 FPS) saat menggeser slider *opacity*/rotasi; `< 800 ms` ekspor foto 12 MP. | Chrome Performance Profiler. |
| **Ukuran Bundle Awal (*Initial JS*)** | `< 150 KB` gzipped (Module B/C & `pdfjs`/`pdf-lib`/`tesseract` wajib *code-split* via `React.lazy`). | `vite build` bundle analyzer. |
| **Kompatibilitas Browser** | Chrome 115+, Edge 115+, Firefox 115+, Safari 16.4+ (Desktop & Mobile). | Pengujian lintas browser & viewport responsif. |
| **Stabilitas Memori PDF** | Pemrosesan PDF 20 halaman (15 MB) pada perangkat RAM 8 GB tanpa *tab crash*. | Pemrosesan sekuensial per halaman + pelepasan kanvas segera. |

---

## 8. Penanganan *Edge Cases* & Matriks Risiko

| Risiko / Edge Case | Dampak | Strategi Mitigasi |
| :--- | :--- | :--- |
| **AI mengubah format token** saat membalas prompt (misal `[API_KEY_1]` ditulis `API_KEY_1` atau `\[API\_KEY\_1\]`). | Fitur *re-hydration* gagal memulihkan kode asli. | Implementasikan *Fuzzy Token Recovery* yang menangani escape karakter Markdown & perubahan huruf besar/kecil, plus daftar klik manual jika ada token tidak cocok. |
| **False Negative pada PII kontekstual** (misal nama orang yang tidak masuk pola regex). | Data sensitif tetap ikut tersalin ke AI. | Tampilkan banner pengingat halus *"Tinjau sebelum menyalin"*, sediakan blokir manual instan (`Mask Selection`), dan *Custom Word List* permanen selama sesi. |
| **Foto kamera HP beresolusi 48 MP** membebani Canvas di Safari iOS (batas dimensi kanvas Safari ~16.7 MP). | Ekspor kanvas kosong (*blank white image*) atau crash di iOS. | Deteksi dimensi gambar saat dimuat; lakukan *downscale* proporsional otomatis ke maks `3840px` (sisi terpanjang) sebelum menggambar ke Canvas, dengan notifikasi halus ke pengguna. |
| **PDF terlalu besar (>50 halaman) di-flatten sekaligus.** | Tab browser kehabisan RAM (*OOM crash*). | Terapkan *streaming/sequential page processing* (render halaman $i \rightarrow$ konversi JPEG/PNG $\rightarrow$ embed ke `pdf-lib` $\rightarrow$ hapus kanvas halaman $i$ $\rightarrow$ lanjut $i+1$) lengkap dengan progress bar & tombol *Cancel*. |
| **PDF memakai font kustom/tidak standar** sehingga ekstraksi teks `pdfjs` menghasilkan karakter acak. | *Search & Auto-Redact* tidak menemukan kata kunci. | Sediakan *Manual Box Redaction* sebagai alat utama yang selalu berfungsi, plus tombol deteksi otomatis untuk mengaktifkan *Local OCR Fallback*. |
| **Pengguna lupa menghapus data di komputer umum.** | Orang berikutnya melihat data di layar jika tab dibiarkan terbuka. | Sediakan tombol *Panic Wipe* mencolok dan opsi *Auto-Wipe* setelah 15 menit tidak ada aktivitas (*idle timeout* opsional). |

---

## 9. Strategi Pengujian & Kriteria Penerimaan (*Acceptance Criteria*)

### 9.1 Skenario Penerimaan (Format Gherkin)

**Skenario 1 — Konsistensi & Pemulihan Prompt Firewall**
* **Given** pengguna berada di Module A dalam kondisi koneksi internet terputus (*offline*)
* **When** pengguna menempelkan potongan kode yang memuat `sk-proj-AbCdEf1234567890AbCdEf123456` sebanyak 2 kali dan NIK valid `3603120508050001`
* **Then** kedua kemunculan API key terganti menjadi `[API_KEY_1]` yang identik, NIK terganti menjadi `[NIK_1]`, dan saat teks balasan AI yang mengandung `[API_KEY_1]` ditempel ke panel *Restore*, nilai aslinya pulih 100% akurat.

**Skenario 2 — Penghapusan Metadata EXIF Foto KTP**
* **Given** pengguna mengunggah file `.jpg` dari smartphone yang mengandung tag EXIF `Make`, `Model`, dan `GPSLatitude/Longitude`
* **When** pengguna memasang watermark *"VERIFIKASI KOS - 09 DES 2026"* dan menekan **Download**
* **Then** file hasil unduhan menampilkan pola watermark diagonal berulang di seluruh gambar, dan pemeriksaan ulang dengan `exifr` maupun *ExifTool* menunjukkan `0` tag EXIF dan `0` koordinat GPS.

**Skenario 3 — Verifikasi Redaksi Permanen PDF**
* **Given** pengguna mengunggah file PDF berisi teks *"NIK: 3603120508050001"* dan metadata `Author: Dandy`
* **When** pengguna menarik kotak redaksi di atas baris NIK tersebut dan mengekspor PDF baru
* **Then** membuka PDF hasil ekspor dan mencoba memblokir area kotak hitam tidak menghasilkan teks apa pun, menjalankan perintah `pdftotext output.pdf -` tidak lagi memuat string `3603120508050001`, dan field `Author` pada *Document Properties* kosong.

### 9.2 Checklist Keamanan Sebelum Rilis
- [ ] Uji buka aplikasi, muat halaman, matikan Wi-Fi sepenuhnya, jalankan semua 3 modul — nol error jaringan.
- [ ] Inspeksi `localStorage`, `sessionStorage`, dan `Cookies` setelah menggunakan semua modul — nol data pengguna tersimpan.
- [ ] Inspeksi header respons Cloudflare Pages via `curl -I` — memastikan CSP `connect-src 'self'` aktif.
- [ ] Jalankan seluruh *unit test* `src/engines/` via `npm run test` — *coverage* $\ge 90\%$ pada validator NIK, Luhn, Entropy, Overlap Resolver, dan Rehydrator.

---

## 10. Peta Eksekusi Hemat Kuota Antigravity

Untuk mencegah pemborosan kuota agen di Google Antigravity, pembangunan dibagi menjadi sesi-sesi atomik dengan batas file yang ketat:

| Sesi | Fokus Tugas | File yang Diizinkan Disentuh | Mode Antigravity Disarankan |
| :--- | :--- | :--- | :--- |
| **Sesi 0** | Setup proyek Vite + React + TS + Tailwind v4 + Vitest + tulis `.agents/rules/architecture.md`. | Konfigurasi root & `.agents/rules/` | Manual / Fast Mode |
| **Sesi 1** | Bangun seluruh *Pure Engine* Module A (`patterns`, `validators`, `overlapResolver`, `masker`, `rehydrator`) + *unit test* komprehensif. | Hanya `src/engines/pii/*` & `tests/engines/*` | `/plan` (1x sesi terfokus) |
| **Sesi 2** | Bangun UI & Store Module A + `TrustHeader` + tombol `Try Demo` + `Panic Wipe`. | `src/stores/`, `src/components/firewall/`, `src/components/layout/` | Fast Mode (model ringan) |
| **Sesi 3** | Bangun Module B (Canvas Watermark Engine, Brush Redact, EXIF Inspector & Scrubber, Demo KTP Sintetis). | `src/engines/image/*`, `src/components/watermark/*` | `/plan` untuk math canvas, Fast Mode untuk UI |
| **Sesi 4** | Bangun Module C (`pdfjs-dist` Viewer, Koordinat Redaksi, Sequential Flatten Worker via `pdf-lib`, Metadata Stripper, Demo PDF). | `src/engines/pdf/*`, `src/workers/pdfRedactor.worker.ts`, `src/components/pdf/*` | `/plan` untuk Worker PDF, Fast Mode untuk UI |
| **Sesi 5** | Setup PWA Offline (`vite-plugin-pwa`), `public/_headers` (CSP), optimasi *lazy-loading*, audit memori, & *deploy* ke Cloudflare Pages. | `vite.config.ts`, `public/_headers`, `src/App.tsx` | Fast Mode + verifikasi manual |