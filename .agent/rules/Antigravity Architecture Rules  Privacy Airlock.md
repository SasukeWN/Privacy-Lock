# Project Architecture & Guardrails: Privacy Airlock (Privacy Lock)

Aturan ini wajib dipatuhi secara otomatis di seluruh sesi pengembangan proyek `Privacy Airlock`. Jangan pernah melanggar batasan di bawah ini.

## 1. Zero-Upload & Local-First Invariant
- Aplikasi ini 100% berjalan di sisi klien (browser). DILARANG membuat kode `fetch`, `XMLHttpRequest`, `WebSocket`, atau `navigator.sendBeacon` yang mengirim teks, gambar, maupun dokumen PDF pengguna ke server eksternal mana pun.
- DILARANG memuat aset runtime (font eksternal, script CDN, worker CDN) dari internet agar aplikasi tetap berjalan mulus saat mode offline. Semua worker (`pdfjs-dist`, `tesseract.js`) wajib di-bundle lokal via Vite.

## 2. Ephemeral Memory Only (Dilarang Menyimpan Data Sensitif)
- DILARANG menggunakan `localStorage`, `sessionStorage`, `IndexedDB`, atau `Cookies` untuk menyimpan input pengguna, output tersamar, `TokenVault`, gambar, maupun dokumen PDF.
- Seluruh state Zustand wajib hidup di RAM saja (tanpa middleware `persist`) dan wajib memiliki aksi pembersihan yang terhubung ke tombol global **Panic Wipe**.

## 3. Pemisahan Ketat Logika vs UI (`src/engines/` vs `src/components/`)
- Seluruh file di dalam `src/engines/**` HARUS berupa **Pure TypeScript** yang independen dari framework.
- DILARANG mengimpor `react`, `react-dom`, `zustand`, atau mengakses objek browser seperti `window` dan `document` di dalam `src/engines/**`.
- Semua logika inti di `src/engines/**` wajib dapat diuji langsung lewat `vitest` di lingkungan Node.

## 4. Aturan Keamanan Redaksi PDF & Sanitasi Gambar
- **True Destructive PDF Redaction:** DILARANG mengekspor PDF redaksi hanya dengan menggambar kotak hitam di atas teks menggunakan `pdf-lib` (karena lapisan teks di bawahnya tetap bisa disalin). Halaman yang memiliki area redaksi WAJIB dirender ke HTML5 Canvas beresolusi tinggi (default 200 DPI) bersama kotak redaksinya, dikonversi menjadi piksel gambar datar (*flattened*), lalu disusun ulang ke PDF baru.
- **Sequential Page Processing:** Pemrosesan PDF multi-halaman wajib dilakukan berurutan per halaman (render -> embed -> reset dimensi canvas ke `0x0`) untuk mencegah *tab crash* akibat kehabisan RAM.
- **Metadata Stripping:** Saat ekspor gambar, wajib dirender ulang ke kanvas baru untuk menghapus 100% EXIF/GPS. Saat ekspor PDF, wajib mengosongkan Info Dictionary (`Title`, `Author`, `Subject`, `Keywords`, `Creator`, `Producer`) dan menghapus stream metadata XMP.

## 5. Hygienic Memory & Bundle Performance
- Setiap pemanggilan `URL.createObjectURL()` wajib dipasangkan dengan `URL.revokeObjectURL()` saat file diganti, dibersihkan, atau komponen unmount.
- Selalu gunakan `bytes.slice()` sebelum meneruskan `ArrayBuffer` ke `pdfjs-dist` atau Web Worker untuk mencegah error *detached ArrayBuffer*.
- Modul B (Watermark Studio) dan Modul C (PDF Sanitizer) wajib dimuat menggunakan `React.lazy` dan dibungkus `ErrorBoundary` agar ukuran bundle awal tetap ringan.

## 6. Standar Desain UI
- Gunakan tema **Clean Light-Mode Editorial Utility** (`#FAFAFA` / `#FFFFFF`, border tipis `1px solid #E5E7EB`, tipografi sans-serif bersih + monospace untuk kode/token).
- Jangan mengubah atau menghapus indikator status `Local Only • 0 Bytes Uploaded` dan tombol **Panic Wipe** di header utama.