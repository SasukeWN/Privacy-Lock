/**
 * Generates an unmistakably fictional, synthetic Indonesian-style ID card image
 * purely in browser memory for the "Try Demo" sandbox in Module B.
 */
export async function generateSyntheticKtpDemo(): Promise<{
  blob: Blob;
  fileName: string;
  demoExif: Record<string, unknown>;
}> {
  const width = 1200;
  const height = 760;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  try {
    // Card background gradient (sky blue editorial ID aesthetic)
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#E0F2FE');
    grad.addColorStop(0.55, '#BAE6FD');
    grad.addColorStop(1, '#E0F7FA');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle guilloche-style geometric rings
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.08)';
    ctx.lineWidth = 2;
    for (let r = 80; r <= 480; r += 45) {
      ctx.beginPath();
      ctx.arc(width * 0.65, height * 0.55, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer card border
    ctx.strokeStyle = '#0369A1';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, width - 36, height - 36);

    // Header
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('REPUBLIK CONTOH', width / 2, 82);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#0369A1';
    ctx.fillText('KARTU IDENTITAS DEMO (BUKAN DOKUMEN ASLI)', width / 2, 118);

    ctx.strokeStyle = 'rgba(3, 105, 161, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(48, 140);
    ctx.lineTo(width - 48, 140);
    ctx.stroke();

    // Left fields
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.fillText('NIK : 3603120508050001', 56, 200);

    const rows: readonly [string, string][] = [
      ['Nama', 'DANDY CONTOH'],
      ['Tempat/Tgl Lahir', 'KOTA DEMO, 05-08-2005'],
      ['Jenis Kelamin', 'LAKI-LAKI'],
      ['Alamat', 'JL. PRIVASI LOKAL NO. 00'],
      ['RT/RW', '001 / 002'],
      ['Kel/Desa', 'SANDBOX BARAT'],
      ['Kecamatan', 'AIRLOCK SELATAN'],
      ['Pekerjaan', 'SOFTWARE DEVELOPER'],
      ['Berlaku Hingga', 'SEUMUR HIDUP (SIMULASI)'],
    ];

    let y = 260;
    for (const [label, value] of rows) {
      ctx.font = '600 20px system-ui, sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText(label, 56, y);
      ctx.fillText(':', 265, y);
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillStyle = '#0F172A';
      ctx.fillText(value, 288, y);
      y += 46;
    }

    // Right side photo box (synthetic silhouette)
    const photoX = 875;
    const photoY = 175;
    const photoW = 250;
    const photoH = 310;
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(photoX, photoY, photoW, photoH);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.strokeRect(photoX, photoY, photoW, photoH);

    // Silhouette head & shoulders
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(photoX + photoW / 2, photoY + 115, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(photoX + photoW / 2, photoY + 255, 86, 75, 0, Math.PI, 0);
    ctx.fill();

    // Signature box below photo (great for testing selective blur/pixelate brush)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(photoX, 515, photoW, 130);
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(photoX, 515, photoW, 130);

    ctx.fillStyle = '#475569';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KOTA DEMO, 09-12-2026', photoX + photoW / 2, 540);

    // Drawn dummy signature strokes
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(photoX + 36, 610);
    ctx.bezierCurveTo(photoX + 70, 555, photoX + 100, 635, photoX + 135, 580);
    ctx.bezierCurveTo(photoX + 165, 545, photoX + 185, 625, photoX + 215, 585);
    ctx.stroke();

    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText('TANDA TANGAN CONTOH', photoX + photoW / 2, 634);

    // Footer disclaimer pill
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(56, 680, 770, 38);
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.font = '600 15px ui-monospace, monospace';
    ctx.fillText('SINTETIS DEMO — TIDAK TERHUBUNG KE DATABASE KEPENDUDUKAN MANA PUN', 74, 704);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error('Gagal menghasilkan gambar demo KTP.'));
          }
        },
        'image/jpeg',
        0.92,
      );
    });

    const demoExif: Record<string, unknown> = {
      Make: 'DemoPhone',
      Model: 'Airlock Cam X1 (Simulasi Demo)',
      DateTimeOriginal: '2026:12:09 10:15:30',
      latitude: -6.208763,
      longitude: 106.845599,
      Software: 'Mobile Camera HDR+ (Simulasi)',
      Orientation: 1,
    };

    return {
      blob,
      fileName: 'demo-ktp-sintetis.jpg',
      demoExif,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
