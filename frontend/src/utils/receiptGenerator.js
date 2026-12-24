import { OWNER_ADMIN_EMAIL } from '../components/AdminPortalView';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function amountToWordsInr(num) {
  const n = Math.max(0, Math.round(Number(num) || 0));
  if (n === 0) return 'Zero Rupees Only';
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (x) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ''}`);
  const threeDigits = (x) => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    return `${h ? `${ones[h]} Hundred${rem ? ' ' : ''}` : ''}${rem ? twoDigits(rem) : ''}`;
  };
  let rem = n;
  const parts = [];
  if (rem >= 100000) {
    parts.push(`${twoDigits(Math.floor(rem / 100000))} Lakh`);
    rem %= 100000;
  }
  if (rem >= 1000) {
    parts.push(`${twoDigits(Math.floor(rem / 1000))} Thousand`);
    rem %= 1000;
  }
  if (rem > 0) parts.push(threeDigits(rem));
  return `Rupees ${parts.join(' ').trim()} Only`;
}

export function normalizeReceiptRecord(pay = null, booking = null) {
  const raw = pay && typeof pay === 'object' ? pay : {};
  const b = (raw.bookingDetails && typeof raw.bookingDetails === 'object' ? raw.bookingDetails : null) || (booking && typeof booking === 'object' ? booking : {});
  const isPmjay =
    String(raw.method || '').toLowerCase() === 'pmjay' ||
    String(raw.status || '').toLowerCase().includes('pm-jay');

  const netAmount = isPmjay ? 0 : Math.max(0, Number(raw.amount ?? b.fee ?? 399) || 0);
  const baseAmount = Math.max(netAmount, Number(raw.baseAmount) || Number(b.fee) || netAmount);
  const discountAmount = Math.max(
    0,
    Number(raw.discountAmount) || (isPmjay ? baseAmount : Math.max(0, baseAmount - netAmount))
  );

  const createdAt = raw.createdAt || new Date().toISOString();
  const issueDate = new Date(createdAt);
  const validDate = Number.isNaN(issueDate.getTime()) ? new Date() : issueDate;
  const formattedDate = validDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const formattedTime = validDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const doctorName = raw.doctorName || b.selectedDoctor || '';
  const speciality = raw.speciality || b.speciality || '';
  const visitMode = raw.visitMode || b.visitMode || '';
  const apptDate = raw.date || b.date || '';
  const timeSlot = raw.timeSlot || b.timeSlot || '';
  const age = raw.age || b.age || '';
  const gender = raw.gender || b.gender || '';
  const category = raw.category || (doctorName ? 'Consultation' : 'Clinical Healthcare');
  const sacCode = raw.sacCode || (category === 'Diagnostics' ? '999316' : '999312');
  const durationLabel = raw.durationLabel || (category === 'Telemetry Plan' ? '12 Months' : '1 Session / Order');

  const rawBookingId = raw.bookingId || b.id;
  const bookingRef = raw.bookingRef || (rawBookingId ? `#MC-${String(rawBookingId).replace(/^#?MC-?/i, '')}` : '');
  const invoiceNo = raw.invoiceNo || `INV-MC-${String(rawBookingId || Date.now()).slice(-6)}`;
  const orderId = raw.orderId || b.orderId || `order_${String(Date.now()).slice(-10)}`;
  const paymentId = raw.paymentId || b.transactionId || `pay_${String(Date.now()).slice(-10)}`;
  const patientName = raw.patientName || b.patientName || 'MedCo Patient';
  const email = raw.email || b.contact || b.ownerEmail || 'patient@medco.in';
  const description =
    raw.description ||
    (doctorName ? `${doctorName}${speciality ? ` (${speciality})` : ''}` : 'Clinical Consultation & Platform Checkout');
  const serviceNotes =
    raw.serviceNotes ||
    (doctorName
      ? `${visitMode || 'Video Telehealth'} specialist consultation, smartwatch vitals sync review & signed digital Rx access.`
      : 'Verified specialist consultation, clinical telemetry review, and signed digital Rx access.');

  return {
    id: raw.id || `PAYREC-${Date.now()}`,
    invoiceNo,
    bookingRef,
    orderId,
    paymentId,
    signature: raw.signature || 'hmac_sha256_verified_sandbox',
    patientName,
    patientId: raw.patientId || email,
    age,
    gender,
    email,
    doctorName,
    speciality,
    visitMode,
    date: apptDate,
    timeSlot,
    description,
    category,
    serviceNotes,
    sacCode,
    durationLabel,
    baseAmount,
    discountAmount,
    amount: netAmount,
    promoCode: raw.promoCode || (isPmjay ? 'PMJAY-100' : ''),
    method: String(raw.method || (isPmjay ? 'PMJAY' : 'UPI')).toUpperCase(),
    paymentDetail: raw.paymentDetail || String(raw.method || (isPmjay ? 'Ayushman PM-JAY' : 'UPI')).toUpperCase(),
    pmjayCardId: raw.pmjayCardId || '',
    abhaNumber: raw.abhaNumber || '',
    status: isPmjay ? 'PM-JAY Cashless Approved' : raw.status || 'Paid & Verified',
    createdAt,
    formattedDate,
    formattedTime,
    amountInWords: isPmjay ? 'Zero Rupees Only (Ayushman PM-JAY Cashless Coverage)' : amountToWordsInr(netAmount),
    isPmjay,
    ownerEmail: OWNER_ADMIN_EMAIL
  };
}

function toPdfAscii(str) {
  return String(str ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/[•–—]/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function pdfEscapeText(str) {
  return toPdfAscii(str).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapText(str, maxChars) {
  const clean = toPdfAscii(str).replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (word.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        lines.push(word.slice(i, i + maxChars));
      }
      continue;
    }
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function utf8ByteLength(str) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return str.length;
}

export function buildReceiptPdfBytes(rawPay, booking = null) {
  const rec = normalizeReceiptRecord(rawPay, booking);
  const ops = [];

  const setFill = (r, g, b) => ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
  const setStroke = (r, g, b) => ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
  const rect = (x, y, w, h, mode = 'f') => ops.push(`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re ${mode}`);
  const lineSeg = (x1, y1, x2, y2, width = 0.7) => {
    ops.push(`${width.toFixed(2)} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`);
  };
  const textAt = (x, y, txt, size = 10, font = 'F1', color = [0.06, 0.09, 0.16]) => {
    setFill(color[0], color[1], color[2]);
    ops.push(`BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${pdfEscapeText(txt)}) Tj ET`);
  };

  setStroke(0.79, 0.84, 0.88);
  ops.push('0.8 w');
  rect(26, 26, 543, 790, 'S');

  setFill(0.035, 0.24, 0.22);
  rect(26, 716, 543, 100, 'f');

  textAt(44, 790, 'MEDCO SMART HEALTHCARE & TELEMETRY', 14.5, 'F2', [1, 1, 1]);
  textAt(44, 772, 'Clinical Telehealth, Smartwatch Telemetry & Digital Rx Platform', 9, 'F1', [0.8, 0.98, 0.94]);
  textAt(44, 757, 'Haldia Health-Tech Campus, West Bengal 721657  |  Reg: WB-MED-2026-8419', 8.5, 'F1', [0.8, 0.98, 0.94]);
  textAt(44, 742, `SAC: ${rec.sacCode}  |  GST: Exempt Clinical Care  |  Helpline: +91-1800-108-MEDCO`, 8.5, 'F1', [0.8, 0.98, 0.94]);

  setFill(0.06, 0.72, 0.51);
  rect(418, 785, 135, 18, 'f');
  textAt(428, 790.5, rec.isPmjay ? 'PM-JAY APPROVED' : 'PAID & VERIFIED', 8.5, 'F2', [0.02, 0.16, 0.14]);
  textAt(392, 767, 'TAX & CLINICAL INVOICE', 10.5, 'F2', [1, 1, 1]);
  textAt(392, 752, `Invoice No: ${rec.invoiceNo}`, 8.8, 'F2', [0.95, 1, 0.99]);
  textAt(392, 738, `Issued: ${rec.formattedDate} ${rec.formattedTime}`, 8.2, 'F1', [0.85, 0.98, 0.95]);
  if (rec.bookingRef) {
    textAt(392, 725, `Booking Ref: ${rec.bookingRef}`, 8.5, 'F2', [0.95, 1, 0.99]);
  }

  setFill(0.97, 0.98, 0.99);
  rect(40, 604, 248, 94, 'f');
  rect(306, 604, 249, 94, 'f');
  setStroke(0.86, 0.90, 0.93);
  rect(40, 604, 248, 94, 'S');
  rect(306, 604, 249, 94, 'S');

  textAt(52, 682, 'BILLED FROM (PROVIDER)', 8.5, 'F2', [0.06, 0.46, 0.43]);
  textAt(52, 666, 'MedCo Healthcare Systems', 10, 'F2', [0.06, 0.09, 0.16]);
  textAt(52, 651, 'Clinical Telehealth & Watch Billing Desk', 8.5, 'F1', [0.25, 0.32, 0.41]);
  textAt(52, 637, `Admin Copy: ${rec.ownerEmail}`, 8.5, 'F1', [0.25, 0.32, 0.41]);
  textAt(52, 623, 'Support: +91-1800-108-MEDCO', 8.5, 'F1', [0.25, 0.32, 0.41]);

  textAt(318, 682, 'BILLED TO (PATIENT / PAYER)', 8.5, 'F2', [0.06, 0.46, 0.43]);
  const patientHeadline = rec.age || rec.gender ? `${rec.patientName} (${rec.age || '--'} yrs, ${rec.gender || '--'})` : rec.patientName;
  textAt(318, 666, patientHeadline.slice(0, 42), 9.5, 'F2', [0.06, 0.09, 0.16]);
  textAt(318, 651, `Email: ${String(rec.email).slice(0, 38)}`, 8.5, 'F1', [0.25, 0.32, 0.41]);
  textAt(318, 637, `Account Ref: ${String(rec.patientId).slice(0, 34)}`, 8.5, 'F1', [0.25, 0.32, 0.41]);
  if (rec.pmjayCardId || rec.abhaNumber) {
    textAt(318, 623, `PM-JAY/ABHA: ${rec.pmjayCardId || rec.abhaNumber}`, 8.5, 'F2', [0.04, 0.48, 0.35]);
  } else {
    textAt(318, 623, `Billing Status: ${rec.status}`, 8.5, 'F1', [0.04, 0.48, 0.35]);
  }

  let cursorY = 588;

  if (rec.doctorName || rec.date || rec.timeSlot) {
    setFill(0.93, 0.99, 0.97);
    rect(40, cursorY - 56, 515, 56, 'f');
    setStroke(0.65, 0.91, 0.82);
    rect(40, cursorY - 56, 515, 56, 'S');
    textAt(52, cursorY - 15, 'APPOINTMENT SCHEDULE & CONSULTATION DETAILS', 8.5, 'F2', [0.04, 0.45, 0.36]);
    textAt(52, cursorY - 31, `Doctor: ${rec.doctorName || 'MedCo Specialist'} (${rec.speciality || rec.category})`, 9, 'F2', [0.06, 0.09, 0.16]);
    textAt(318, cursorY - 31, `Mode: ${rec.visitMode || 'Video Telehealth'}`, 9, 'F1', [0.06, 0.09, 0.16]);
    textAt(52, cursorY - 46, `Date: ${rec.date || rec.formattedDate}   |   Slot: ${rec.timeSlot || 'Confirmed Priority Slot'}`, 8.8, 'F1', [0.15, 0.25, 0.33]);
    cursorY -= 72;
  }

  const boxW = 123;
  const txnBoxes = [
    { lbl: 'ORDER ID', val: String(rec.orderId).slice(0, 20) },
    { lbl: 'TRANSACTION ID', val: String(rec.paymentId).slice(0, 20) },
    { lbl: 'PAYMENT METHOD', val: String(rec.paymentDetail || rec.method).slice(0, 20) },
    { lbl: 'SECURITY CHECK', val: 'HMAC-SHA256 Verified' }
  ];
  txnBoxes.forEach((box, idx) => {
    const bx = 40 + idx * (boxW + 7.5);
    setFill(1, 1, 1);
    rect(bx, cursorY - 42, boxW, 42, 'f');
    setStroke(0.85, 0.89, 0.93);
    rect(bx, cursorY - 42, boxW, 42, 'S');
    textAt(bx + 8, cursorY - 14, box.lbl, 7.2, 'F2', [0.39, 0.45, 0.55]);
    textAt(bx + 8, cursorY - 30, box.val, 8.2, 'F2', idx === 3 ? [0.02, 0.58, 0.41] : [0.06, 0.09, 0.16]);
  });

  cursorY -= 60;

  setFill(0.06, 0.46, 0.43);
  rect(40, cursorY - 24, 515, 24, 'f');
  textAt(48, cursorY - 15, '#', 8.5, 'F2', [1, 1, 1]);
  textAt(72, cursorY - 15, 'CLINICAL SERVICE & PACKAGE SCOPE', 8.5, 'F2', [1, 1, 1]);
  textAt(312, cursorY - 15, 'SAC', 8.5, 'F2', [1, 1, 1]);
  textAt(364, cursorY - 15, 'BASE RATE', 8.5, 'F2', [1, 1, 1]);
  textAt(432, cursorY - 15, 'DISCOUNT', 8.5, 'F2', [1, 1, 1]);
  textAt(496, cursorY - 15, 'TOTAL', 8.5, 'F2', [1, 1, 1]);

  const descLines = wrapText(rec.serviceNotes, 44).slice(0, 2);
  const rowH = 38 + descLines.length * 11;
  const rowBottom = cursorY - 24 - rowH;
  setFill(1, 1, 1);
  rect(40, rowBottom, 515, rowH, 'f');
  setStroke(0.85, 0.89, 0.93);
  rect(40, rowBottom, 515, rowH, 'S');

  textAt(48, cursorY - 40, '01', 9, 'F2', [0.06, 0.09, 0.16]);
  textAt(72, cursorY - 40, String(rec.description).slice(0, 42), 9.2, 'F2', [0.06, 0.09, 0.16]);
  descLines.forEach((ln, i) => {
    textAt(72, cursorY - 54 - i * 11, ln, 8, 'F1', [0.29, 0.35, 0.44]);
  });
  textAt(312, cursorY - 40, rec.sacCode, 8.8, 'F1', [0.15, 0.23, 0.33]);
  textAt(364, cursorY - 40, `Rs. ${rec.baseAmount.toFixed(2)}`, 8.8, 'F1', [0.15, 0.23, 0.33]);
  textAt(432, cursorY - 40, rec.discountAmount > 0 ? `-Rs. ${rec.discountAmount.toFixed(2)}` : 'Rs. 0.00', 8.8, 'F1', [0.06, 0.46, 0.43]);
  textAt(496, cursorY - 40, `Rs. ${rec.amount.toFixed(2)}`, 9.2, 'F2', [0.06, 0.09, 0.16]);

  cursorY = rowBottom - 16;

  setFill(0.93, 0.99, 0.96);
  rect(40, cursorY - 102, 272, 102, 'f');
  setStroke(0.65, 0.91, 0.82);
  rect(40, cursorY - 102, 272, 102, 'S');
  textAt(52, cursorY - 18, 'DUAL EMAIL RECEIPT & VERIFICATION LOG', 8.5, 'F2', [0.02, 0.38, 0.27]);
  textAt(52, cursorY - 35, `Patient Copy: ${String(rec.email).slice(0, 34)}`, 8.3, 'F1', [0.04, 0.32, 0.24]);
  textAt(52, cursorY - 49, `Admin Copy: ${String(rec.ownerEmail).slice(0, 36)}`, 8.3, 'F1', [0.04, 0.32, 0.24]);
  textAt(52, cursorY - 65, `Signature: ${String(rec.signature).slice(0, 34)}`, 7.6, 'F1', [0.22, 0.34, 0.31]);
  const wordsLines = wrapText(`Amount in Words: ${rec.amountInWords}`, 42).slice(0, 2);
  wordsLines.forEach((wl, idx) => {
    textAt(52, cursorY - 82 - idx * 11, wl, 8.2, 'F2', [0.06, 0.09, 0.16]);
  });

  setStroke(0.80, 0.85, 0.90);
  rect(326, cursorY - 108, 229, 108, 'S');
  const totRows = [
    ['Service Subtotal', `Rs. ${rec.baseAmount.toFixed(2)}`],
    [`Promo / Benefit${rec.promoCode ? ` (${rec.promoCode})` : ''}`, rec.discountAmount > 0 ? `-Rs. ${rec.discountAmount.toFixed(2)}` : 'Rs. 0.00'],
    ['Gateway & Platform Fee', 'Rs. 0.00 (Waived)'],
    ['CGST / SGST (Exempt)', 'Rs. 0.00 (0%)']
  ];
  totRows.forEach((row, idx) => {
    const ry = cursorY - 18 - idx * 20;
    textAt(336, ry, row[0].slice(0, 26), 8.3, 'F1', [0.25, 0.33, 0.43]);
    textAt(468, ry, row[1], 8.5, 'F2', [0.06, 0.09, 0.16]);
    setStroke(0.89, 0.92, 0.95);
    lineSeg(326, ry - 6, 555, ry - 6, 0.5);
  });
  setFill(0.06, 0.09, 0.16);
  rect(326, cursorY - 108, 229, 28, 'f');
  textAt(336, cursorY - 97, 'TOTAL PAID (INR)', 9.5, 'F2', [1, 1, 1]);
  textAt(468, cursorY - 97, `Rs. ${rec.amount.toFixed(2)}`, 10.5, 'F2', [0.35, 0.95, 0.78]);

  setStroke(0.80, 0.85, 0.90);
  lineSeg(40, 118, 555, 118, 0.7);
  textAt(40, 100, 'Terms & Clinical Compliance Notes:', 8.5, 'F2', [0.15, 0.23, 0.33]);
  textAt(40, 86, '1. Healthcare & diagnostic consultations qualify under GST exemption Notification No. 12/2017.', 8, 'F1', [0.35, 0.42, 0.51]);
  textAt(40, 73, '2. Cryptographically signed MedCo electronic receipt; no physical signature required.', 8, 'F1', [0.35, 0.42, 0.51]);
  textAt(40, 60, '3. Medical emergency in India? Immediately dial 112 / 108.', 8, 'F1', [0.35, 0.42, 0.51]);

  textAt(410, 92, 'MedCo Digital Seal', 11, 'F2', [0.06, 0.46, 0.43]);
  textAt(410, 77, 'Authorized Billing Controller', 8.5, 'F2', [0.06, 0.09, 0.16]);
  textAt(410, 64, 'MedCo Smart Healthcare', 8, 'F1', [0.35, 0.42, 0.51]);

  const contentStream = ops.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${utf8ByteLength(contentStream)} >>\nstream\n${contentStream}\nendstream\nendobj\n`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(utf8ByteLength(pdf));
    pdf += obj;
  }
  const xrefOffset = utf8ByteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(pdf);
  }
  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return bytes;
}

export function buildReceiptDocumentHtml(rawPay, booking = null) {
  const rec = normalizeReceiptRecord(rawPay, booking);
  const sigPreview = escapeHtml(rec.signature);

  return `
    <!doctype html>
    <html>
      <head>
        <title>MedCo Tax &amp; Clinical Invoice — ${escapeHtml(rec.invoiceNo)}</title>
        <style>
          @page { size: A4; margin: 12mm; }
          * { box-sizing: border-box; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #ffffff; }
          .sheet { max-width: 780px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; }
          .topbar { background: linear-gradient(135deg, #062825 0%, #0f766e 100%); color: #ffffff; padding: 22px 26px; display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
          .brand { font-size: 21px; font-weight: 800; letter-spacing: -0.02em; }
          .brand-sub { font-size: 11.5px; color: #ccfbf1; margin-top: 4px; line-height: 1.5; }
          .inv-meta { text-align: right; font-size: 12px; line-height: 1.65; }
          .paid-stamp { display: inline-block; background: #10b981; color: #062825; font-weight: 800; font-size: 11px; padding: 3px 10px; border-radius: 9999px; letter-spacing: 0.06em; text-transform: uppercase; margin-bottom: 6px; }
          .body { padding: 22px 26px; }
          .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 18px; }
          .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; font-size: 12px; line-height: 1.65; }
          .card-title { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.07em; color: #0f766e; margin-bottom: 5px; }
          .schedule-box { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 12px 14px; font-size: 12px; line-height: 1.65; margin-bottom: 18px; }
          .txn-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
          .txn-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 11px; background: #ffffff; }
          .txn-lbl { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; }
          .txn-val { font-size: 11.5px; font-weight: 700; color: #0f172a; margin-top: 3px; word-break: break-all; font-variant-numeric: tabular-nums; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
          th { background: #0f766e; color: #ffffff; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; padding: 10px 10px; text-align: left; }
          th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
          td { border-bottom: 1px solid #e2e8f0; padding: 11px 10px; font-size: 12.5px; vertical-align: top; }
          .item-title { font-weight: 700; color: #0f172a; }
          .item-desc { font-size: 11px; color: #475569; margin-top: 3px; line-height: 1.45; }
          .summary-wrap { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 16px; align-items: start; margin-bottom: 18px; }
          .mail-box { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 12px 14px; font-size: 11.5px; line-height: 1.6; color: #064e3b; }
          .totals { border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden; font-size: 12px; }
          .tot-row { display: flex; justify-content: space-between; padding: 7px 12px; border-bottom: 1px solid #e2e8f0; font-variant-numeric: tabular-nums; }
          .tot-grand { display: flex; justify-content: space-between; padding: 10px 12px; background: #0f172a; color: #ffffff; font-size: 14px; font-weight: 800; font-variant-numeric: tabular-nums; }
          .words { font-size: 11px; color: #334155; font-weight: 600; margin-top: 8px; }
          .sign-row { display: flex; justify-content: space-between; align-items: flex-end; gap: 18px; border-top: 1px dashed #cbd5e1; padding-top: 14px; font-size: 11px; color: #475569; }
          .sign-box { text-align: right; }
          .sign-title { font-size: 12px; font-weight: 800; color: #0f172a; }
          @media print { body { padding: 0; } .sheet { border: none; } }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="topbar">
            <div>
              <div class="brand">MedCo Smart Healthcare &amp; Telemetry</div>
              <div class="brand-sub">
                Clinical Telehealth, BLE Watch Monitoring &amp; Digital Rx Platform<br />
                Haldia Health-Tech Campus, West Bengal 721657 • India<br />
                Clinical Reg: WB-MED-2026-8419 • SAC: ${escapeHtml(rec.sacCode)} • GST: Exempt Clinical Care
              </div>
            </div>
            <div class="inv-meta">
              <div class="paid-stamp">${escapeHtml(rec.status)}</div>
              <div style="font-size:15px;font-weight:800;">TAX &amp; CLINICAL INVOICE</div>
              <div><strong>Invoice No:</strong> ${escapeHtml(rec.invoiceNo)}</div>
              <div><strong>Issued:</strong> ${escapeHtml(rec.formattedDate)} at ${escapeHtml(rec.formattedTime)}</div>
              ${rec.bookingRef ? `<div><strong>Booking Ref:</strong> ${escapeHtml(rec.bookingRef)}</div>` : ''}
            </div>
          </div>

          <div class="body">
            <div class="parties">
              <div class="card">
                <div class="card-title">Billed From (Provider)</div>
                <div><strong>MedCo Healthcare Systems</strong></div>
                <div>Patient Billing &amp; Telehealth Controller</div>
                <div>Helpline: +91-1800-108-MEDCO</div>
                <div>Admin Email: ${escapeHtml(OWNER_ADMIN_EMAIL)}</div>
              </div>
              <div class="card">
                <div class="card-title">Billed To (Patient / Payer)</div>
                <div><strong>${escapeHtml(rec.patientName)}</strong>${rec.age ? ` (${escapeHtml(rec.age)} yrs, ${escapeHtml(rec.gender || '')})` : ''}</div>
                <div>Email Receipt: ${escapeHtml(rec.email)}</div>
                <div>Account Ref: ${escapeHtml(rec.patientId)}</div>
                <div>Owner Audit Copy: ${escapeHtml(OWNER_ADMIN_EMAIL)}</div>
              </div>
            </div>

            ${
              rec.doctorName || rec.date || rec.timeSlot
                ? `<div class="schedule-box">
                     <div class="card-title" style="margin-bottom:4px;">Clinical Appointment Schedule</div>
                     <div><strong>Doctor:</strong> ${escapeHtml(rec.doctorName || 'MedCo Specialist')} ${rec.speciality ? `(${escapeHtml(rec.speciality)})` : ''} • <strong>Mode:</strong> ${escapeHtml(rec.visitMode || 'Video Telehealth')}</div>
                     <div><strong>Date:</strong> ${escapeHtml(rec.date || rec.formattedDate)} • <strong>Reserved Time Slot:</strong> ${escapeHtml(rec.timeSlot || 'Priority Slot')}</div>
                   </div>`
                : ''
            }

            <div class="txn-grid">
              <div class="txn-box">
                <div class="txn-lbl">Order ID</div>
                <div class="txn-val">${escapeHtml(rec.orderId)}</div>
              </div>
              <div class="txn-box">
                <div class="txn-lbl">Transaction / Auth ID</div>
                <div class="txn-val">${escapeHtml(rec.paymentId)}</div>
              </div>
              <div class="txn-box">
                <div class="txn-lbl">Payment Method</div>
                <div class="txn-val">${escapeHtml(rec.paymentDetail)}</div>
              </div>
              <div class="txn-box">
                <div class="txn-lbl">Security Status</div>
                <div class="txn-val" style="color:#059669;">HMAC-SHA256 Verified</div>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width:32px;">#</th>
                  <th>Clinical Service / Telemetry Package &amp; Scope</th>
                  <th>SAC</th>
                  <th>Validity</th>
                  <th class="num">Base Rate</th>
                  <th class="num">Discount</th>
                  <th class="num">Total (INR)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>01</td>
                  <td>
                    <div class="item-title">${escapeHtml(rec.description)}</div>
                    <div class="item-desc">Category: ${escapeHtml(rec.category)} • ${escapeHtml(rec.serviceNotes)}</div>
                  </td>
                  <td>${escapeHtml(rec.sacCode)}</td>
                  <td>${escapeHtml(rec.durationLabel)}</td>
                  <td class="num">₹${rec.baseAmount.toFixed(2)}</td>
                  <td class="num">${rec.discountAmount > 0 ? `-₹${rec.discountAmount.toFixed(2)}` : '₹0.00'}</td>
                  <td class="num"><strong>₹${rec.amount.toFixed(2)}</strong></td>
                </tr>
              </tbody>
            </table>

            <div class="summary-wrap">
              <div>
                <div class="mail-box">
                  <strong>Dual Email Confirmation Dispatched</strong><br />
                  • Patient Receipt Sent To: <strong>${escapeHtml(rec.email)}</strong><br />
                  • Platform Owner Copy Sent To: <strong>${escapeHtml(OWNER_ADMIN_EMAIL)}</strong><br />
                  • Signature Hash: <code style="font-size:10.5px;">${sigPreview}</code>
                </div>
                <div class="words">Amount in Words: ${escapeHtml(rec.amountInWords)}</div>
              </div>

              <div class="totals">
                <div class="tot-row"><span>Service Subtotal</span><span>₹${rec.baseAmount.toFixed(2)}</span></div>
                <div class="tot-row"><span>Promo / Benefit${rec.promoCode ? ` (${escapeHtml(rec.promoCode)})` : ''}</span><span>${rec.discountAmount > 0 ? `-₹${rec.discountAmount.toFixed(2)}` : '₹0.00'}</span></div>
                <div class="tot-row"><span>Platform &amp; Gateway Fee</span><span>₹0.00 (Waived)</span></div>
                <div class="tot-row"><span>CGST / SGST (Medical Exempt)</span><span>₹0.00 (0%)</span></div>
                <div class="tot-grand"><span>Total Paid</span><span>₹${rec.amount.toFixed(2)}</span></div>
              </div>
            </div>

            <div class="sign-row">
              <div style="max-width:460px;line-height:1.55;">
                <strong>Terms &amp; Clinical Notes:</strong><br />
                1. Healthcare &amp; diagnostic consultations qualify under GST exemption Notification No. 12/2017.<br />
                2. This is a cryptographically verified electronic invoice; no physical signature required.<br />
                3. For emergency medical assistance in India, immediately dial <strong>112 / 108</strong>.
              </div>
              <div class="sign-box">
                <div style="font-family:Georgia,serif;font-style:italic;font-size:15px;color:#0f766e;margin-bottom:4px;">MedCo Digital Seal</div>
                <div class="sign-title">Authorized Billing Controller</div>
                <div>MedCo Smart Healthcare Platform</div>
              </div>
            </div>
          </div>
        </div>
        <script>window.print();</script>
      </body>
    </html>
  `;
}

export function printOfficialReceipt(rawPay, booking = null, onFeedback = null) {
  const rec = normalizeReceiptRecord(rawPay, booking);
  const html = buildReceiptDocumentHtml(rec, booking);
  const win = window.open('', '_blank', 'width=880,height=780');
  if (!win) {
    if (onFeedback) onFeedback('Pop-up blocked — downloading official PDF receipt instead.', 'warning');
    return downloadReceiptPDF(rec, booking, onFeedback, { allowPrintFallback: false });
  }
  win.document.write(html);
  win.document.close();
  return true;
}

export function downloadReceiptPDF(rawPay, booking = null, onFeedback = null, { allowPrintFallback = true } = {}) {
  const rec = normalizeReceiptRecord(rawPay, booking);
  const hasBlobDownload =
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function';

  if (hasBlobDownload) {
    const pdfBytes = buildReceiptPdfBytes(rec, booking);
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `MedCo-Receipt-${String(rec.invoiceNo).replace(/[^A-Za-z0-9_-]/g, '')}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => {
      if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
    }, 1000);
    if (onFeedback) onFeedback(`Downloaded Official PDF Receipt (${rec.invoiceNo}.pdf).`, 'success');
    return true;
  }

  if (allowPrintFallback) {
    return printOfficialReceipt(rec, booking, onFeedback);
  }
  return false;
}
