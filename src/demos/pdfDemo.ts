import { PDFDocument, PDFName, StandardFonts, rgb } from 'pdf-lib';

const DEMO_XMP_XML = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/">
      <dc:creator><rdf:Seq><rdf:li>Demo User</rdf:li></rdf:Seq></dc:creator>
      <xmp:CreatorTool>Confidential App (Synthetic Demo)</xmp:CreatorTool>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

/**
 * Generates a 2-page synthetic confidential invoice PDF in RAM with embedded
 * dummy PII and realistic Info Dictionary + XMP metadata for the "Try Demo" CTA.
 */
export async function generateSyntheticPdfDemo(): Promise<{
  bytes: Uint8Array;
  fileName: string;
}> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  // Set realistic metadata to demonstrate full stripping & audit report
  doc.setTitle('Invoice #INV-2026-089 — Confidential');
  doc.setAuthor('Demo User');
  doc.setSubject('Tagihan Jasa Konsultansi & Data Klien');
  doc.setKeywords(['invoice', 'confidential', 'demo']);
  doc.setCreator('Confidential App');
  doc.setProducer('Demo PDF Suite 1.0');
  doc.setCreationDate(new Date('2026-12-09T09:00:00Z'));
  doc.setModificationDate(new Date('2026-12-09T09:30:00Z'));

  // Attach synthetic XMP metadata stream
  const xmpStream = doc.context.stream(DEMO_XMP_XML, {
    Type: PDFName.of('Metadata'),
    Subtype: PDFName.of('XML'),
  });
  const xmpRef = doc.context.register(xmpStream);
  doc.catalog.set(PDFName.of('Metadata'), xmpRef);

  // Page 1: Invoice & Client PII
  const page1 = doc.addPage([595, 842]);
  page1.drawRectangle({
    x: 42,
    y: 745,
    width: 511,
    height: 55,
    color: rgb(0.06, 0.09, 0.16),
  });
  page1.drawText('PT CONTOH TEKNOLOGI NUSANTARA', {
    x: 58,
    y: 774,
    size: 16,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page1.drawText('INVOICE RAHASIA #INV-2026-089 (DOKUMEN DEMO SINTETIS)', {
    x: 58,
    y: 756,
    size: 9,
    font: fontMono,
    color: rgb(0.8, 0.86, 0.94),
  });

  const page1Lines: readonly [string, boolean][] = [
    ['Tanggal Terbit : 09 Desember 2026', false],
    ['Kepada Yth.    : Bpk. Dandy Pratama (Klien Internal)', true],
    ['NIK Penanggung : 3603120508050001', true],
    ['NPWP Klien     : 01.234.567.8-012.000', true],
    ['Email Tagihan  : finance.demo@contoh-klien.co.id', false],
    ['No. Telepon    : +62 812-3456-7890', false],
    ['', false],
    ['RINCIAN TAGIHAN LAYANAN:', true],
    ['1. Audit Infrastruktur Keamanan Lokal       Rp 15.000.000', false],
    ['2. Implementasi Karantina Data Client-Side  Rp 22.500.000', false],
    ['---------------------------------------------------------', false],
    ['TOTAL TAGIHAN                              Rp 37.500.000', true],
    ['', false],
    ['INSTRUKSI PEMBAYARAN:', true],
    ['Transfer ke Rekening BCA 1234567890 a/n PT Contoh Teknologi', false],
    ['Harap sensor NIK, Email, dan Rekening sebelum dibagikan ke luar.', false],
  ];

  let y1 = 700;
  for (const [text, isBold] of page1Lines) {
    if (text) {
      page1.drawText(text, {
        x: 52,
        y: y1,
        size: 11,
        font: isBold ? fontBold : fontRegular,
        color: rgb(0.07, 0.09, 0.15),
      });
    }
    y1 -= 24;
  }

  page1.drawText('Halaman 1 dari 2 — Data Dummy Privacy Airlock', {
    x: 52,
    y: 44,
    size: 9,
    font: fontMono,
    color: rgb(0.45, 0.48, 0.54),
  });

  // Page 2: Appendix & Secondary ID
  const page2 = doc.addPage([595, 842]);
  page2.drawText('LAMPIRAN: VERIFIKASI SAKSI & OTORISASI', {
    x: 52,
    y: 780,
    size: 15,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  const page2Lines: readonly string[] = [
    'Dokumen lampiran ini menyertakan identitas saksi untuk pengujian redaksi multi-halaman:',
    'Nama Saksi     : Siti Contoh (Divisi Legal)',
    'NIK Saksi      : 3174054809950002',
    'Email Saksi    : legal.saksi@contoh-klien.co.id',
    '',
    'Catatan Keamanan:',
    'Kotak hitam biasa tidak menghapus lapisan teks di PDF.',
    'Gunakan True Destructive Redaction pada tab ini lalu uji hasil unduhan dengan copy-paste.',
  ];

  let y2 = 735;
  for (const text of page2Lines) {
    if (text) {
      page2.drawText(text, {
        x: 52,
        y: y2,
        size: 11,
        font: fontRegular,
        color: rgb(0.1, 0.12, 0.18),
      });
    }
    y2 -= 24;
  }

  // Signature box on Page 2
  page2.drawRectangle({
    x: 52,
    y: 430,
    width: 220,
    height: 90,
    borderColor: rgb(0.4, 0.45, 0.52),
    borderWidth: 1,
    color: rgb(0.97, 0.98, 0.99),
  });
  page2.drawText('TANDA TANGAN OTORISASI (AREA SENSOR)', {
    x: 64,
    y: 500,
    size: 8.5,
    font: fontMono,
    color: rgb(0.35, 0.4, 0.48),
  });
  page2.drawLine({
    start: { x: 75, y: 455 },
    end: { x: 245, y: 482 },
    thickness: 2,
    color: rgb(0.08, 0.1, 0.16),
  });

  page2.drawText('Halaman 2 dari 2 — Data Dummy Privacy Airlock', {
    x: 52,
    y: 44,
    size: 9,
    font: fontMono,
    color: rgb(0.45, 0.48, 0.54),
  });

  const bytes = await doc.save({ useObjectStreams: true });
  return {
    bytes,
    fileName: 'demo-invoice-rahasia.pdf',
  };
}
