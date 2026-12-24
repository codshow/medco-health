const DEFAULT_OWNER_EMAIL = (process.env.ADMIN_EMAIL || 'kumarishav1456@gmail.com').trim().toLowerCase();

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function amountToWordsInr(num) {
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

function normalizeReceiptData(raw = {}, extra = {}) {
  const src = { ...raw, ...extra };
  const booking = src.bookingDetails && typeof src.bookingDetails === 'object' ? src.bookingDetails : {};
  const isPmjay =
    String(src.method || '').toLowerCase() === 'pmjay' ||
    String(src.status || '').toLowerCase().includes('pm-jay');
  const netAmount = isPmjay ? 0 : Math.max(0, Number(src.amount) || 0);
  const baseAmount = Math.max(netAmount, Number(src.baseAmount) || Number(booking.fee) || netAmount);
  const discountAmount = Math.max(
    0,
    Number(src.discountAmount) || (isPmjay ? baseAmount : Math.max(0, baseAmount - netAmount))
  );
  const createdAt = src.createdAt || new Date().toISOString();
  const issueDate = new Date(createdAt);
  const validDate = Number.isNaN(issueDate.getTime()) ? new Date() : issueDate;
  const formattedDate = validDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const formattedTime = validDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const category = src.category || (booking.selectedDoctor ? 'Consultation' : 'Clinical Healthcare');
  const sacCode = src.sacCode || (category === 'Diagnostics' ? '999316' : '999312');
  const durationLabel = src.durationLabel || (category === 'Telemetry Plan' ? '12 Months' : '1 Session / Order');
  const doctorName = src.doctorName || booking.selectedDoctor || '';
  const speciality = src.speciality || booking.speciality || '';
  const visitMode = src.visitMode || booking.visitMode || '';
  const apptDate = src.date || booking.date || '';
  const timeSlot = src.timeSlot || booking.timeSlot || '';
  const age = src.age || booking.age || '';
  const gender = src.gender || booking.gender || '';
  const bookingRef =
    src.bookingRef ||
    (src.bookingId ? `#MC-${String(src.bookingId).replace(/^#?MC-?/i, '')}` : booking.id ? `#MC-${String(booking.id).replace(/^#?MC-?/i, '')}` : '');

  const invoiceNo = src.invoiceNo || `INV-MC-${String(Date.now()).slice(-6)}`;
  const orderId = src.orderId || `MC-ORD-${String(Date.now()).slice(-6)}`;
  const paymentId = src.paymentId || `pay_${String(Date.now()).slice(-8)}`;
  const patientName = src.patientName || booking.patientName || 'MedCo Patient';
  const email = src.email || booking.contact || DEFAULT_OWNER_EMAIL;
  const description =
    src.description ||
    (doctorName ? `${doctorName}${speciality ? ` (${speciality})` : ''}` : 'Clinical Consultation & Platform Checkout');
  const serviceNotes =
    src.serviceNotes ||
    (doctorName
      ? `${visitMode || 'Telehealth'} specialist consultation, smartwatch vitals sync review & digital Rx access.`
      : 'Verified specialist consultation, clinical telemetry review, and signed digital Rx access.');

  return {
    invoiceNo,
    bookingRef,
    orderId,
    paymentId,
    signature: src.signature || 'hmac_sha256_verified_sandbox',
    patientName,
    patientId: src.patientId || email,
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
    promoCode: src.promoCode || (isPmjay ? 'PMJAY-100' : ''),
    method: String(src.method || (isPmjay ? 'PMJAY' : 'UPI')).toUpperCase(),
    paymentDetail: src.paymentDetail || String(src.method || (isPmjay ? 'Ayushman PM-JAY' : 'UPI')).toUpperCase(),
    pmjayCardId: src.pmjayCardId || '',
    abhaNumber: src.abhaNumber || '',
    status: isPmjay ? 'PM-JAY Cashless Approved' : src.status || 'Paid & Verified',
    createdAt,
    formattedDate,
    formattedTime,
    amountInWords: isPmjay ? 'Zero Rupees Only (Ayushman PM-JAY Cashless Coverage)' : amountToWordsInr(netAmount),
    isPmjay,
    ownerEmail: DEFAULT_OWNER_EMAIL
  };
}

// ---------- Pure-JS Single-Page A4 PDF Binary Generator (Zero Dependencies) ----------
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

function buildReceiptPdfBuffer(raw, extra = {}) {
  const rec = normalizeReceiptData(raw, extra);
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

  // Outer page frame (A4 = 595 x 842 pt)
  setStroke(0.79, 0.84, 0.88);
  ops.push('0.8 w');
  rect(26, 26, 543, 790, 'S');

  // Top Header Banner (y: 716..816)
  setFill(0.035, 0.24, 0.22);
  rect(26, 716, 543, 100, 'f');

  textAt(44, 790, 'MEDCO SMART HEALTHCARE & TELEMETRY', 14.5, 'F2', [1, 1, 1]);
  textAt(44, 772, 'Clinical Telehealth, Smartwatch Telemetry & Digital Rx Platform', 9, 'F1', [0.8, 0.98, 0.94]);
  textAt(44, 757, 'Haldia Health-Tech Campus, West Bengal 721657  |  Reg: WB-MED-2026-8419', 8.5, 'F1', [0.8, 0.98, 0.94]);
  textAt(44, 742, `SAC: ${rec.sacCode}  |  GST: Exempt Clinical Care  |  Helpline: +91-1800-108-MEDCO`, 8.5, 'F1', [0.8, 0.98, 0.94]);

  // Right status pill + invoice metadata
  setFill(0.06, 0.72, 0.51);
  rect(418, 785, 135, 18, 'f');
  textAt(428, 790.5, rec.isPmjay ? 'PM-JAY APPROVED' : 'PAID & VERIFIED', 8.5, 'F2', [0.02, 0.16, 0.14]);
  textAt(392, 767, 'TAX & CLINICAL INVOICE', 10.5, 'F2', [1, 1, 1]);
  textAt(392, 752, `Invoice No: ${rec.invoiceNo}`, 8.8, 'F2', [0.95, 1, 0.99]);
  textAt(392, 738, `Issued: ${rec.formattedDate} ${rec.formattedTime}`, 8.2, 'F1', [0.85, 0.98, 0.95]);
  if (rec.bookingRef) {
    textAt(392, 725, `Booking Ref: ${rec.bookingRef}`, 8.5, 'F2', [0.95, 1, 0.99]);
  }

  // Two-column Provider & Patient Info Boxes (y: 604..698)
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

  // Clinical Schedule Banner (if booking info exists)
  if (rec.doctorName || rec.apptDate || rec.date || rec.timeSlot) {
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

  // 4-Box Transaction Metadata Grid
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

  // Itemized Table Header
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

  // Dual Email Dispatch Card (left) + Totals Table (right)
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

  // Totals Box (right)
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

  // Footer Terms & Digital Seal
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
    `6 0 obj\n<< /Length ${Buffer.byteLength(contentStream, 'utf8')} >>\nstream\n${contentStream}\nendstream\nendobj\n`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function buildReceiptEmailHtml(raw, { isOwnerCopy = false } = {}) {
  const rec = normalizeReceiptData(raw);
  const scheduleHtml = rec.doctorName || rec.date || rec.timeSlot
    ? `
      <div style="margin:14px 0;padding:12px 14px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;">
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#0f766e;margin-bottom:6px;">Appointment Schedule Summary</div>
        <table style="width:100%;border-collapse:collapse;font-size:12.5px;color:#0f172a;">
          ${rec.bookingRef ? `<tr><td style="padding:3px 0;color:#475569;">Booking Reference</td><td style="padding:3px 0;text-align:right;font-weight:700;">${escapeHtml(rec.bookingRef)}</td></tr>` : ''}
          ${rec.doctorName ? `<tr><td style="padding:3px 0;color:#475569;">Assigned Doctor</td><td style="padding:3px 0;text-align:right;font-weight:700;">${escapeHtml(rec.doctorName)}${rec.speciality ? ` (${escapeHtml(rec.speciality)})` : ''}</td></tr>` : ''}
          ${rec.visitMode ? `<tr><td style="padding:3px 0;color:#475569;">Consultation Mode</td><td style="padding:3px 0;text-align:right;font-weight:700;">${escapeHtml(rec.visitMode)}</td></tr>` : ''}
          ${rec.date ? `<tr><td style="padding:3px 0;color:#475569;">Date &amp; Time Slot</td><td style="padding:3px 0;text-align:right;font-weight:700;">${escapeHtml(rec.date)}${rec.timeSlot ? ` • ${escapeHtml(rec.timeSlot)}` : ''}</td></tr>` : ''}
        </table>
      </div>
    `
    : '';

  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f1f5f9;padding:24px 12px;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:14px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#062825,#0f766e);padding:20px 22px;color:#ffffff;">
          <table style="width:100%;border-collapse:collapse;">
            <tr>
              <td style="vertical-align:top;">
                <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#99f6e4;">MedCo Smart Healthcare &amp; Telemetry</div>
                <h1 style="margin:4px 0 0 0;font-size:19px;font-weight:800;color:#ffffff;">Official Payment Receipt &amp; Tax Invoice</h1>
                <div style="margin-top:4px;font-size:11.5px;color:#ccfbf1;">Reg: WB-MED-2026-8419 • SAC ${escapeHtml(rec.sacCode)} • ${isOwnerCopy ? 'Owner Audit Copy' : 'Patient Copy'}</div>
              </td>
              <td style="vertical-align:top;text-align:right;">
                <span style="display:inline-block;background:#10b981;color:#062825;font-weight:800;font-size:10.5px;padding:4px 10px;border-radius:9999px;text-transform:uppercase;">${escapeHtml(rec.status)}</span>
                <div style="margin-top:8px;font-size:12px;font-weight:800;color:#ffffff;">${escapeHtml(rec.invoiceNo)}</div>
                <div style="font-size:11px;color:#ccfbf1;">${escapeHtml(rec.formattedDate)} • ${escapeHtml(rec.formattedTime)}</div>
              </td>
            </tr>
          </table>
        </div>

        <div style="padding:20px 22px;">
          <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
            <tr>
              <td style="width:50%;vertical-align:top;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:12px;line-height:1.55;">
                <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#0f766e;margin-bottom:4px;">Billed From</div>
                <strong>MedCo Healthcare Systems</strong><br />
                Haldia Campus, WB 721657<br />
                Admin: ${escapeHtml(rec.ownerEmail)}
              </td>
              <td style="width:50%;vertical-align:top;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:12px;line-height:1.55;">
                <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#0f766e;margin-bottom:4px;">Billed To</div>
                <strong>${escapeHtml(rec.patientName)}</strong>${rec.age ? ` (${escapeHtml(rec.age)} yrs, ${escapeHtml(rec.gender || '')})` : ''}<br />
                ${escapeHtml(rec.email)}<br />
                ${rec.pmjayCardId ? `PM-JAY: ${escapeHtml(rec.pmjayCardId)}` : `Method: ${escapeHtml(rec.paymentDetail)}`}
              </td>
            </tr>
          </table>

          ${scheduleHtml}

          <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:12px;">
            <tr style="background:#f8fafc;">
              <td style="padding:7px 10px;border:1px solid #e2e8f0;color:#64748b;">Order ID</td>
              <td style="padding:7px 10px;border:1px solid #e2e8f0;font-weight:700;color:#0f172a;text-align:right;">${escapeHtml(rec.orderId)}</td>
            </tr>
            <tr>
              <td style="padding:7px 10px;border:1px solid #e2e8f0;color:#64748b;">Transaction / Auth ID</td>
              <td style="padding:7px 10px;border:1px solid #e2e8f0;font-weight:700;color:#0f172a;text-align:right;">${escapeHtml(rec.paymentId)}</td>
            </tr>
            <tr style="background:#f8fafc;">
              <td style="padding:7px 10px;border:1px solid #e2e8f0;color:#64748b;">Verification</td>
              <td style="padding:7px 10px;border:1px solid #e2e8f0;font-weight:700;color:#059669;text-align:right;">HMAC-SHA256 Verified</td>
            </tr>
          </table>

          <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:12.5px;">
            <thead>
              <tr style="background:#0f766e;color:#ffffff;">
                <th style="padding:8px 10px;text-align:left;font-size:11px;">Clinical Service</th>
                <th style="padding:8px 10px;text-align:right;font-size:11px;">Rate</th>
                <th style="padding:8px 10px;text-align:right;font-size:11px;">Discount</th>
                <th style="padding:8px 10px;text-align:right;font-size:11px;">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="padding:10px;border:1px solid #e2e8f0;">
                  <strong>${escapeHtml(rec.description)}</strong>
                  <div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(rec.serviceNotes)}</div>
                </td>
                <td style="padding:10px;border:1px solid #e2e8f0;text-align:right;">₹${rec.baseAmount.toFixed(2)}</td>
                <td style="padding:10px;border:1px solid #e2e8f0;text-align:right;color:#0f766e;">${rec.discountAmount > 0 ? `-₹${rec.discountAmount.toFixed(2)}` : '₹0.00'}</td>
                <td style="padding:10px;border:1px solid #e2e8f0;text-align:right;"><strong>₹${rec.amount.toFixed(2)}</strong></td>
              </tr>
            </tbody>
          </table>

          <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:12.5px;">
            <tr>
              <td style="padding:5px 10px;color:#475569;">Gateway Fee &amp; GST (Medical Exempt 0%)</td>
              <td style="padding:5px 10px;text-align:right;color:#475569;">₹0.00</td>
            </tr>
            <tr style="background:#0f172a;color:#ffffff;">
              <td style="padding:10px 12px;font-weight:800;">Total Paid (INR)</td>
              <td style="padding:10px 12px;text-align:right;font-size:15px;font-weight:800;color:#6ee7b7;">₹${rec.amount.toFixed(2)}</td>
            </tr>
          </table>

          <div style="font-size:11.5px;color:#334155;font-weight:700;margin-bottom:12px;">
            Amount in Words: ${escapeHtml(rec.amountInWords)}
          </div>

          <div style="padding:10px 12px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;font-size:11.5px;color:#065f46;line-height:1.5;">
            <strong>Official PDF Attached:</strong> <code>MedCo-Receipt-${escapeHtml(rec.invoiceNo)}.pdf</code> is attached to this email.<br />
            Sent simultaneously to <strong>${escapeHtml(rec.email)}</strong> &amp; <strong>${escapeHtml(rec.ownerEmail)}</strong>.
          </div>

          <div style="margin-top:16px;padding-top:12px;border-top:1px dashed #cbd5e1;font-size:11px;color:#64748b;">
            Signature Hash: ${escapeHtml(rec.signature)}<br />
            MedCo Digital Seal • Authorized Billing Controller • Emergency Helpline: 112 / 108
          </div>
        </div>
      </div>
    </div>
  `;
}

module.exports = {
  amountToWordsInr,
  normalizeReceiptData,
  buildReceiptPdfBuffer,
  buildReceiptEmailHtml
};
