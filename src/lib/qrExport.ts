import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type { PaymentRecord, PrintOrder, Shop } from '../types/qrprint';
import { formatInr } from './pricing';

export function getShopPublicUrl(slug: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://qrprint.in';
  return `${origin}/shop/${slug}`;
}

export async function generateQrPngDataUrl(targetUrl: string, size = 512): Promise<string> {
  return QRCode.toDataURL(targetUrl, {
    width: size,
    margin: 2,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'H',
  });
}

export async function generateQrSvgString(targetUrl: string): Promise<string> {
  return QRCode.toString(targetUrl, {
    type: 'svg',
    margin: 2,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'H',
  });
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

export async function downloadPrintableQrPosterPdf(shop: Pick<Shop, 'shopName' | 'slug' | 'city' | 'address'>, counterLabel?: string): Promise<void> {
  const targetUrl = getShopPublicUrl(shop.slug);
  const qrDataUrl = await generateQrPngDataUrl(targetUrl, 800);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Outer card accent header
  doc.setFillColor(5, 150, 105); // Emerald 600
  doc.rect(0, 0, 210, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('QRPrint', 20, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text('Scan. Upload. Print.  |  Fast & Paperless Print Counter', 20, 25);

  // Shop name & counter
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.text(shop.shopName, 105, 56, { align: 'center', maxWidth: 170 });

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  const subline = [counterLabel, shop.city].filter(Boolean).join('  •  ');
  if (subline) {
    doc.text(subline, 105, 65, { align: 'center' });
  }

  // QR Frame Box
  doc.setDrawColor(209, 250, 229);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(45, 76, 120, 120, 8, 8, 'FD');

  doc.addImage(qrDataUrl, 'PNG', 55, 86, 100, 100);

  // Call to action below QR
  doc.setTextColor(5, 150, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Scan to Send Files for Print', 105, 212, { align: 'center' });

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.text('1. Open your phone camera & scan this QR code', 105, 226, { align: 'center' });
  doc.text('2. Upload PDF, Word or Photo files & choose print options', 105, 234, { align: 'center' });
  doc.text('3. No app install or login needed — collect when ready!', 105, 242, { align: 'center' });

  // Permanent URL footer
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(25, 255, 160, 16, 4, 4, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text(targetUrl, 105, 265, { align: 'center' });

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Powered by QRPrint (qrprint.in) — Encrypted temporary document upload', 105, 285, { align: 'center' });

  doc.save(`${shop.slug}-qr-poster.pdf`);
}

export function downloadOrderReceiptPdf(order: PrintOrder): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(5, 150, 105);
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
  doc.text('Thank you for printing with QRPrint.', 20, 116);
  doc.save(`receipt-${order.orderCode}.pdf`);
}

export function downloadSubscriptionInvoicePdf(payment: PaymentRecord, shopName: string): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(15, 23, 42);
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

  doc.save(`invoice-${payment.invoiceNumber || payment.id}.pdf`);
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): void {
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
