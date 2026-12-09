# Project Architecture & Guardrails: Privacy Airlock (Privacy Lock)

Aturan ini wajib dipatuhi secara mutlak di seluruh sesi pengembangan proyek **Privacy Airlock**. Pelanggaran terhadap aturan di bawah ini tidak diperbolehkan.

## 1. Zero-Upload & Local-First Invariant (100% Client-Side)
- Aplikasi ini berjalan 100% di sisi klien (browser) dengan prinsip **ZERO network upload untuk data pengguna**.
- **DILARANG** membuat kode `fetch`, `XMLHttpRequest`, `WebSocket`, `navigator.sendBeacon`, atau mekanisme jaringan apa pun yang mengirim teks input, `TokenVault`, gambar, maupun dokumen PDF pengguna ke server eksternal mana pun.
- **DILARANG** memuat aset runtime (font eksternal, script CDN, worker CDN) dari internet agar aplikasi tetap berjalan penuh saat mode offline. Semua worker (`pdfjs-dist`, `tesseract.js`) wajib di-bundle lokal melalui Vite.

## 2. Pure TypeScript di `src/engines/`
- Seluruh file di dalam `src/engines/**` **HARUS berupa Pure TypeScript** yang sepenuhnya independen dari framework UI dan lingkungan browser.
- **DILARANG KERAS** mengimpor `react`, `react-dom`, `zustand`, atau mengakses objek DOM / browser seperti `window`, `document`, `navigator`, `HTMLElement`, atau `HTMLCanvasElement` di dalam `src/engines/**`.
- Semua logika inti di `src/engines/**` wajib dapat dijalankan dan diuji langsung menggunakan `vitest` di lingkungan Node.

## 3. Ephemeral Memory Only (Dilarang Menyimpan Data Sensitif)
- **DILARANG** menggunakan `localStorage`, `sessionStorage`, `IndexedDB`, atau `Cookies` untuk menyimpan teks input, output tersamar, `TokenVault`, gambar, maupun file PDF pengguna.
- Seluruh state Zustand (`src/stores/**`) wajib bersifat **RAM-only tanpa middleware `persist`** dan harus menyediakan aksi pembersihan sesi yang terhubung ke tombol global **Panic Wipe**.

## 4. Hygienic Memory Management
- Setiap pemanggilan `URL.createObjectURL()` **wajib dipasangkan** dengan `URL.revokeObjectURL()` saat file diganti, sesi dibersihkan, atau komponen unmount (`useEffect` cleanup).
- Saat gambar atau halaman PDF ditutup/dibersihkan, atur dimensi kanvas ke `canvas.width = 0; canvas.height = 0;` agar buffer GPU segera dilepas oleh garbage collector.
- Selalu gunakan `bytes.slice()` sebelum meneruskan `ArrayBuffer` ke `pdfjs-dist` atau Web Worker agar tidak terjadi error `detached ArrayBuffer`.
- Worker berat seperti `ocr.worker.ts` wajib memanggil `await worker.terminate()` di dalam blok `finally` setiap kali selesai memproses.

## 5. True Destructive PDF Redaction & Metadata Stripping
- **True Destructive PDF Redaction:** **DILARANG KERAS** mengekspor redaksi PDF hanya dengan menimpa kotak hitam menggunakan `pdf-lib` (karena lapisan teks dan objek di baliknya tetap ada dan bisa disalin/diekstrak).
- Halaman PDF yang memiliki area redaksi **WAJIB** dirender ke HTML5 Canvas beresolusi tinggi (default 200 DPI) bersama kotak redaksi solid, di-*flatten* menjadi piksel gambar datar, lalu disusun ulang ke dokumen PDF baru via `pdf-lib`.
- **Sequential Page Processing:** Pemrosesan PDF multi-halaman wajib dilakukan secara berurutan per halaman (render -> embed -> reset dimensi kanvas ke `0x0`) untuk mencegah tab kehabisan memori (OOM crash).
- **Metadata Stripping:** Saat ekspor gambar, wajib dirender ulang ke kanvas baru untuk menghapus 100% EXIF/IPTC/XMP/GPS. Saat ekspor PDF, wajib mengosongkan Info Dictionary (`Title`, `Author`, `Subject`, `Keywords`, `Creator`, `Producer`, `CreationDate`, `ModDate`) dan menghapus stream metadata XMP.

## 6. Code-Splitting & Bundle Performance
- **Modul B** (KTP & Image Watermark Studio) dan **Modul C** (Permanent PDF Redaction & Metadata Sanitizer) **wajib di-lazy-load** (`React.lazy` dan dibungkus `ErrorBoundary`) agar ukuran initial bundle tetap ringan (`< 150 KB` gzipped) dan dependensi berat (`pdfjs-dist`, `pdf-lib`, `tesseract.js`, `exifr`) tidak dimuat di awal.

## 7. Standar Desain UI
- Gunakan tema **Clean Light-Mode Editorial Utility** (`#FAFAFA` / `#FFFFFF`, border `1px solid #E5E7EB`, tipografi sans-serif bersih dan monospace untuk kode/token).
- Pertahankan indikator status `Local Only • 0 Bytes Uploaded` dan tombol **Panic Wipe** di header utama.
