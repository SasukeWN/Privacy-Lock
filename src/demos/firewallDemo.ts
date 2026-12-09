export const FIREWALL_DEMO_TEXT = `// Konfigurasi Layanan & Draf Kontrak Klien (DATA SINTETIS / DUMMY)
import { createClient } from './db';

const OPENAI_PRIMARY = "sk-proj-DemoKey9876543210AbCdEf1234567890";
const OPENAI_FALLBACK = "sk-proj-DemoKey9876543210AbCdEf1234567890";
const DATABASE_URL = "postgres://airlock_admin:Sup3rS3cr3t2026@db.prod.internal:5432/payments";
const INTERNAL_NODE_IP = "10.24.8.15";

// Data Penanggung Jawab Proyek
// PIC: Dandy Pratama | Email: dandy.dev@contoh-klien.co.id
// NIK: 3603120508050001 | NPWP: 01.234.567.8-012.000
// WhatsApp PIC: +62 812-3456-7890 | Rekening BCA: 1234567890
// Backup Kontak: dandy.dev@contoh-klien.co.id | NIK Saksi: 3174054809950002

export const db = createClient(DATABASE_URL, {
  apiKey: OPENAI_PRIMARY,
  backupKey: OPENAI_FALLBACK,
  allowHost: INTERNAL_NODE_IP,
});
`;

export const FIREWALL_DEMO_AI_RESPONSE = `Berikut saran perbaikan konfigurasi Anda agar lebih tangguh:

1. Pisahkan retry client untuk [API_KEY_1] dan pastikan koneksi \\[DB\\_URL\\_1\\] memakai connection pooling:
   const pool = createPool("[DB_URL_1]", { max: 10 });
   const ai = new OpenAI({ apiKey: "[API_KEY_1]" });

2. Verifikasi data nik_1 (dan saksi [NIK_2]) sebelum mengirim ringkasan ke [EMAIL_1].
3. Catatan: Token tambahan [CUSTOM_99] tidak ditemukan di kamus sesi Anda.`;
