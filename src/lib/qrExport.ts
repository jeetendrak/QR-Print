import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type { PaymentRecord, PrintOrder, Shop } from '../types/qrprint';
import { formatInr } from './pricing';
import { QRPRINT_BADGE_LOGO, QRPRINT_WORDMARK_LOGO } from '../components/BrandLogo';

const dataUrlCache = new Map<string, string>();

async function loadAssetAsDataUrl(url: string): Promise<string | null> {
  const cached = dataUrlCache.get(url);
  if (cached) return cached;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read asset'));
      reader.readAsDataURL(blob);
    });
    if (dataUrl) dataUrlCache.set(url, dataUrl);
    return dataUrl || null;
  } catch {
    return null;
  }
}

async function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function getShopPublicUrl(slug: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://qrprint.in';
  return `${origin}/shop/${slug}`;
}

/**
 * Generates a high-error-correction QR PNG data URL.
 * When branded=true, composites the circular QRPrint badge logo safely in the center
 * (kept well inside Level H's 30% error correction tolerance so it scans reliably).
 */
export async function generateQrPngDataUrl(
  targetUrl: string,
  size = 512,
  branded = false
): Promise<string> {
  const rawQr = await QRCode.toDataURL(targetUrl, {
    width: size,
    margin: 2,
    color: {
      dark: '#0B1528',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'H',
  });

  if (!branded || typeof document === 'undefined') {
    return rawQr;
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawQr;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  const qrImg = await loadHtmlImage(rawQr);
  if (!qrImg) return rawQr;
  ctx.drawImage(qrImg, 0, 0, size, size);

  const badgeDataUrl = await loadAssetAsDataUrl(QRPRINT_BADGE_LOGO);
  const badgeImg = badgeDataUrl ? await loadHtmlImage(badgeDataUrl) : null;
  if (badgeImg) {
    const badgeSize = Math.round(size * 0.22);
    const center = size / 2;
    const pad = Math.max(4, Math.round(size * 0.016));

    // White protective ring so QR modules never crowd the emblem
    ctx.save();
    ctx.beginPath();
    ctx.arc(center, center, badgeSize / 2 + pad, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = Math.max(2, Math.round(size * 0.006));
    ctx.strokeStyle = '#D1FAE5';
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(center, center, badgeSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(badgeImg, center - badgeSize / 2, center - badgeSize / 2, badgeSize, badgeSize);
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}

/**
 * Generates a print-ready shop counter standee PNG with:
 * - QRPrint horizontal wordmark header
 * - Shop name & counter label
 * - Branded QR code (circular QRPrint logo centered)
 * - Scan instructions & shop URL
 * - "Powered by QRPrint" footer
 */
export async function generateBrandedStandeePngDataUrl(
  shop: Pick<Shop, 'shopName' | 'slug' | 'city'>,
  targetUrl: string,
  counterLabel?: string
): Promise<string> {
  if (typeof document === 'undefined') {
    return generateQrPngDataUrl(targetUrl, 800, true);
  }

  const width = 1080;
  const height = 1480;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return generateQrPngDataUrl(targetUrl, 800, true);

  // Soft mint outer frame
  ctx.fillStyle = '#EAF5F1';
  ctx.fillRect(0, 0, width, height);

  // Main white poster card
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 48, 48, width - 96, height - 96, 40);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#A7F3D0';
  ctx.stroke();

  // Top emerald accent bar
  ctx.fillStyle = '#047857';
  drawRoundedRect(ctx, 48, 48, width - 96, 20, 10);
  ctx.fill();

  // Wordmark header logo
  const wordmarkUrl = await loadAssetAsDataUrl(QRPRINT_WORDMARK_LOGO);
  const wordmarkImg = wordmarkUrl ? await loadHtmlImage(wordmarkUrl) : null;
  if (wordmarkImg) {
    const logoH = 110;
    const logoW = Math.round((wordmarkImg.naturalWidth / Math.max(1, wordmarkImg.naturalHeight)) * logoH);
    ctx.drawImage(wordmarkImg, Math.round((width - logoW) / 2), 96, logoW, logoH);
  } else {
    ctx.fillStyle = '#0B1528';
    ctx.font = '800 54px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('QRPrint', width / 2, 165);
  }

  // Divider line
  ctx.fillStyle = '#D1FAE5';
  ctx.fillRect(140, 232, width - 280, 3);

  // Shop name & counter subline
  ctx.fillStyle = '#0B1528';
  ctx.font = '800 54px "Plus Jakarta Sans", "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  const shopTitle = shop.shopName.length > 26 ? `${shop.shopName.slice(0, 25)}…` : shop.shopName;
  ctx.fillText(shopTitle, width / 2, 316);

  const subline = [counterLabel, shop.city].filter(Boolean).join('  •  ');
  if (subline) {
    ctx.fillStyle = '#475569';
    ctx.font = '600 28px "DM Sans", sans-serif';
    ctx.fillText(subline, width / 2, 366);
  }

  // QR standee frame
  const qrBoxSize = 620;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 416;
  ctx.fillStyle = '#F6FBF9';
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 32);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#6EE7B7';
  ctx.stroke();

  const qrPng = await generateQrPngDataUrl(targetUrl, 760, true);
  const qrImg = await loadHtmlImage(qrPng);
  if (qrImg) {
    const innerSize = 540;
    ctx.drawImage(
      qrImg,
      qrBoxX + (qrBoxSize - innerSize) / 2,
      qrBoxY + (qrBoxSize - innerSize) / 2,
      innerSize,
      innerSize
    );
  }

  // Scan CTA
  ctx.fillStyle = '#047857';
  ctx.font = '800 42px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Scan to Send Files for Print', width / 2, 1112);

  ctx.fillStyle = '#334155';
  ctx.font = '500 26px "DM Sans", sans-serif';
  ctx.fillText('1. Open camera & scan  •  2. Upload PDF / Photo  •  3. Collect prints', width / 2, 1164);

  // URL box
  ctx.fillStyle = '#F1F5F9';
  drawRoundedRect(ctx, 110, 1210, width - 220, 74, 16);
  ctx.fill();
  ctx.fillStyle = '#0B1528';
  ctx.font = '600 24px "JetBrains Mono", monospace';
  const displayUrl = targetUrl.length > 52 ? `${targetUrl.slice(0, 51)}…` : targetUrl;
  ctx.fillText(displayUrl, width / 2, 1256);

  // Footer: Powered by QRPrint with circular emblem
  const footerY = 1358;
  const badgeUrl = await loadAssetAsDataUrl(QRPRINT_BADGE_LOGO);
  const badgeImg = badgeUrl ? await loadHtmlImage(badgeUrl) : null;
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  const footerText = 'Powered by QRPrint';
  const textW = ctx.measureText(footerText).width;
  const badgeDrawSize = 44;
  const gap = 12;
  const totalFooterW = badgeImg ? badgeDrawSize + gap + textW : textW;
  const startX = (width - totalFooterW) / 2;

  if (badgeImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(startX + badgeDrawSize / 2, footerY - 8, badgeDrawSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(badgeImg, startX, footerY - 8 - badgeDrawSize / 2, badgeDrawSize, badgeDrawSize);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0B1528';
    ctx.fillText(footerText, startX + badgeDrawSize + gap, footerY);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0B1528';
    ctx.fillText(footerText, width / 2, footerY);
  }

  return canvas.toDataURL('image/png');
}

export async function generateQrSvgString(targetUrl: string, branded = false): Promise<string> {
  const baseSvg = await QRCode.toString(targetUrl, {
    type: 'svg',
    margin: 2,
    color: {
      dark: '#0B1528',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'H',
  });

  if (!branded) return baseSvg;

  const badgeDataUrl = await loadAssetAsDataUrl(QRPRINT_BADGE_LOGO);
  if (!badgeDataUrl) return baseSvg;

  const viewBoxMatch = baseSvg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  const dim = viewBoxMatch ? Number(viewBoxMatch[1]) : 45;
  const center = dim / 2;
  const radius = dim * 0.11;
  const imgSize = radius * 2;
  const clipId = 'qrprint-badge-clip';

  const overlay = `<defs><clipPath id="${clipId}"><circle cx="${center}" cy="${center}" r="${radius}" /></clipPath></defs><circle cx="${center}" cy="${center}" r="${radius + dim * 0.016}" fill="#FFFFFF" stroke="#D1FAE5" stroke-width="${dim * 0.008}" /><image href="${badgeDataUrl}" x="${center - radius}" y="${center - radius}" width="${imgSize}" height="${imgSize}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice" /></svg>`;

  return baseSvg.replace('</svg>', overlay);
}

export function triggerDownload(dataOrBlob: string | Blob, filename: string): void {
  const link = document.createElement('a');
  if (typeof dataOrBlob === 'string') {
    link.href = dataOrBlob;
  } else {
    link.href = URL.createObjectURL(dataOrBlob);
  }
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (typeof dataOrBlob !== 'string') {
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
}

export async function downloadPrintableQrPosterPdf(
  shop: Pick<Shop, 'shopName' | 'slug' | 'city' | 'address'>,
  counterLabel?: string
): Promise<void> {
  const targetUrl = getShopPublicUrl(shop.slug);
  const [qrDataUrl, wordmarkDataUrl, badgeDataUrl] = await Promise.all([
    generateQrPngDataUrl(targetUrl, 900, true),
    loadAssetAsDataUrl(QRPRINT_WORDMARK_LOGO),
    loadAssetAsDataUrl(QRPRINT_BADGE_LOGO),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Soft mint outer poster background
  doc.setFillColor(234, 245, 241);
  doc.rect(0, 0, 210, 297, 'F');

  // Main white poster sheet with emerald border
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.8);
  doc.roundedRect(10, 10, 190, 277, 8, 8, 'FD');

  // Top emerald accent bar
  doc.setFillColor(4, 120, 87);
  doc.roundedRect(10, 10, 190, 5, 2, 2, 'F');

  // Horizontal QRPrint wordmark logo header
  if (wordmarkDataUrl) {
    doc.addImage(wordmarkDataUrl, 'PNG', 63, 20, 84, 28);
  } else {
    doc.setTextColor(11, 21, 40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(26);
    doc.text('QRPrint', 105, 36, { align: 'center' });
  }

  doc.setDrawColor(209, 250, 229);
  doc.setLineWidth(0.6);
  doc.line(30, 52, 180, 52);

  // Shop name & counter
  doc.setTextColor(11, 21, 40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.text(shop.shopName, 105, 67, { align: 'center', maxWidth: 164 });

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  const subline = [counterLabel, shop.city].filter(Boolean).join('  •  ');
  if (subline) {
    doc.text(subline, 105, 76, { align: 'center' });
  }

  // Branded QR Frame Box (contains circular QRPrint logo in center of QR)
  doc.setDrawColor(110, 231, 183);
  doc.setFillColor(246, 251, 249);
  doc.setLineWidth(0.8);
  doc.roundedRect(43, 86, 124, 124, 8, 8, 'FD');
  doc.addImage(qrDataUrl, 'PNG', 51, 94, 108, 108);

  // Call to action below QR
  doc.setTextColor(4, 120, 87);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text('Scan to Send Files for Print', 105, 224, { align: 'center' });

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text('1. Open your phone camera & scan this QR code', 105, 234, { align: 'center' });
  doc.text('2. Upload PDF, Word or Photo files & choose print options', 105, 241, { align: 'center' });
  doc.text('3. No app install or login needed — collect when ready!', 105, 248, { align: 'center' });

  // Permanent URL pill
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(24, 255, 162, 13, 3, 3, 'F');
  doc.setTextColor(11, 21, 40);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.text(targetUrl, 105, 263, { align: 'center' });

  // Footer: Powered by QRPrint with circular emblem
  if (badgeDataUrl) {
    doc.addImage(badgeDataUrl, 'PNG', 77, 272.5, 9, 9);
    doc.setTextColor(11, 21, 40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Powered by QRPrint', 89, 278.5);
  } else {
    doc.setTextColor(11, 21, 40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Powered by QRPrint', 105, 279, { align: 'center' });
  }

  doc.save(`${shop.slug}-qr-poster.pdf`);
}

export function downloadOrderReceiptPdf(order: PrintOrder): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('QRPrint Order Receipt', 20, 18);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.text(`Order Code: ${order.orderCode}`, 20, 44);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(`Shop: ${order.shopName || order.shopId}`, 20, 52);
  doc.text(`Customer: ${order.customerName}`, 20, 59);
  doc.text(`Status: ${order.status}`, 20, 66);
  doc.text(`Payment: ${order.paymentMode || 'CASH'} (${order.paymentStatus || 'UNPAID'})`, 20, 73);
  doc.text(`Files: ${order.fileCount ?? 1}  |  Total Pages: ${order.totalPages ?? 1}  |  Copies: ${order.totalCopies ?? 1}`, 20, 80);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  const amount = order.finalAmountInr ?? order.estimatedAmountInr;
  doc.text(`Total Amount: ${formatInr(amount)}`, 20, 96);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Powered by QRPrint · Thank you for printing with us.', 105, 282, { align: 'center' });
  doc.save(`receipt-${order.orderCode}.pdf`);
}

export function downloadSubscriptionInvoicePdf(payment: PaymentRecord, shopName: string): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 21, 40);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('QRPrint SaaS Tax Invoice', 20, 19);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.text(`Invoice Number: ${payment.invoiceNumber || payment.id}`, 20, 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(`Billed To: ${shopName}`, 20, 55);
  doc.text(`Payment Method: ${payment.method}`, 20, 63);
  doc.text(`Status: ${payment.status}`, 20, 71);
  if (payment.razorpayPaymentId) {
    doc.text(`Razorpay Ref: ${payment.razorpayPaymentId}`, 20, 79);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`Amount Paid: ${formatInr(payment.amountInr)} (${payment.currency})`, 20, 95);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Powered by QRPrint', 105, 282, { align: 'center' });

  doc.save(`invoice-${payment.invoiceNumber || payment.id}.pdf`);
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const escape = (val: string | number | boolean | null | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
}
