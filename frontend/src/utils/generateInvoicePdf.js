import jsPDF from 'jspdf';

const ACCENT = [0, 230, 195];
const TEXT = [237, 238, 240];
const TEXT_DIM = [140, 145, 155];
const BG_DARK = [15, 17, 20];
const BORDER = [40, 44, 50];
const WHITE = [255, 255, 255];

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });
}

function formatCurrency(amount, currency = 'usd') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency, minimumFractionDigits: 0,
  }).format(typeof amount === 'number' && amount < 10000 ? amount : amount / 100);
}

export function generateInvoicePdf(invoice, user = {}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const margin = 48;
  const contentW = W - margin * 2;

  // --- Background ---
  doc.setFillColor(...BG_DARK);
  doc.rect(0, 0, W, H, 'F');

  // --- Top accent line ---
  doc.setFillColor(...ACCENT);
  doc.rect(0, 0, W, 3, 'F');

  // --- Logo / Brand ---
  doc.setFillColor(...ACCENT);
  doc.roundedRect(margin, 36, 32, 32, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...BG_DARK);
  doc.text('D', margin + 16, 57, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...TEXT);
  doc.text('DUB//STUDIO', margin + 42, 57);

  // --- INVOICE label (right side) ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(...ACCENT);
  doc.text('INVOICE', W - margin, 52, { align: 'right' });

  // --- Divider ---
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.5);
  doc.line(margin, 80, W - margin, 80);

  // --- Invoice meta (left) ---
  let y = 104;
  const metaLabel = (label, value, yPos) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...TEXT_DIM);
    doc.text(label, margin, yPos);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...TEXT);
    doc.text(value || '—', margin, yPos + 16);
  };

  metaLabel('INVOICE NUMBER', invoice.invoiceNumber || invoice.id?.slice(-8)?.toUpperCase() || '—', y);
  metaLabel('ISSUE DATE', formatDate(invoice.issuedAt || invoice.created), y + 44);
  metaLabel('STATUS', (invoice.status || 'paid').toUpperCase(), y + 88);

  // --- Invoice meta (right) ---
  const rightX = W - margin;
  const metaLabelR = (label, value, yPos) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...TEXT_DIM);
    doc.text(label, rightX, yPos, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...TEXT);
    doc.text(value || '—', rightX, yPos + 16, { align: 'right' });
  };

  metaLabelR('DUE DATE', formatDate(invoice.issuedAt || invoice.created), y);
  metaLabelR('PAYMENT METHOD', invoice.paymentMethodLabel || 'Card •••• 4242', y + 44);

  // --- From / To section ---
  y = 200;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...TEXT_DIM);
  doc.text('FROM', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...TEXT);
  doc.text('DubStudio Inc.', margin, y + 16);
  doc.setFontSize(9);
  doc.setTextColor(...TEXT_DIM);
  doc.text('AI Dubbing Platform', margin, y + 30);
  doc.text('support@dubstudio.io', margin, y + 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...TEXT_DIM);
  doc.text('BILL TO', rightX, y, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...TEXT);
  const userName = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || '—';
  doc.text(userName, rightX, y + 16, { align: 'right' });
  doc.setFontSize(9);
  doc.setTextColor(...TEXT_DIM);
  doc.text(user.email || '—', rightX, y + 30, { align: 'right' });

  // --- Line items table ---
  y = 280;

  // Table header background
  doc.setFillColor(20, 22, 26);
  doc.roundedRect(margin, y, contentW, 28, 4, 4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...TEXT_DIM);
  doc.text('DESCRIPTION', margin + 12, y + 18);
  doc.text('QTY', margin + contentW * 0.55, y + 18);
  doc.text('AMOUNT', W - margin - 12, y + 18, { align: 'right' });

  y += 44;

  // Table rows
  const items = invoice.items || [{
    description: `${invoice.plan || invoice.planName || 'Subscription'} Plan — Monthly`,
    quantity: 1,
    amount: invoice.total || invoice.amount || 0,
  }];

  items.forEach((item, i) => {
    if (i % 2 === 1) {
      doc.setFillColor(18, 20, 24);
      doc.rect(margin, y - 12, contentW, 32, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...TEXT);
    doc.text(item.description || 'Subscription', margin + 12, y + 4);

    doc.setTextColor(...TEXT_DIM);
    doc.text(String(item.quantity || 1), margin + contentW * 0.55, y + 4);

    doc.setTextColor(...TEXT);
    doc.setFont('helvetica', 'bold');
    doc.text(formatCurrency(item.amount, invoice.currency), W - margin - 12, y + 4, { align: 'right' });

    y += 32;
  });

  // --- Divider above totals ---
  y += 8;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.5);
  doc.line(margin + contentW * 0.55, y, W - margin, y);
  y += 24;

  // --- Subtotal / Tax / Total ---
  const subtotal = invoice.subtotal || invoice.total || invoice.amount || 0;
  const tax = invoice.tax || 0;
  const total = invoice.total || invoice.amount || subtotal;

  const drawTotalsRow = (label, value, yPos, isBold = false) => {
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(isBold ? 12 : 10);
    if (isBold) { doc.setTextColor(...ACCENT); } else { doc.setTextColor(...TEXT); }
    doc.text(label, W - margin - 180, yPos);
    doc.text(formatCurrency(value, invoice.currency), W - margin - 12, yPos, { align: 'right' });
  };

  drawTotalsRow('Subtotal', subtotal, y);
  y += 20;
  drawTotalsRow('Tax', tax, y);
  y += 24;

  // Total with background
  doc.setFillColor(0, 230, 195);
  doc.roundedRect(margin + contentW * 0.55, y - 12, contentW * 0.45, 32, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...BG_DARK);
  doc.text('TOTAL', W - margin - 180, y + 6);
  doc.text(formatCurrency(total, invoice.currency), W - margin - 12, y + 6, { align: 'right' });

  // --- Footer ---
  y = H - 60;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.5);
  doc.line(margin, y, W - margin, y);

  y += 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...TEXT_DIM);
  doc.text('Thank you for your business.', margin, y);
  doc.text('DUB//STUDIO — AI-Powered Video Dubbing', W - margin, y, { align: 'right' });

  y += 14;
  doc.text('This invoice was generated automatically.', margin, y);
  doc.text('support@dubstudio.io', W - margin, y, { align: 'right' });

  // --- Download ---
  const invoiceId = invoice.invoiceNumber || invoice.id?.slice(-8)?.toUpperCase() || 'INV';
  doc.save(`DubStudio-Invoice-${invoiceId}.pdf`);
}
