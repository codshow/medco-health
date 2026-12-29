const nodemailer = require('nodemailer');
const { buildReceiptEmailHtml, buildReceiptPdfBuffer, normalizeReceiptData } = require('./receiptService');

const OWNER_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'kumarishav1456@gmail.com').trim().toLowerCase();

function isValidEmail(val) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val || '').trim());
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildHtml({ title, preheader, bodyLines = [], highlights = [], otpCode = null }) {
  const rows = highlights
    .map(
      (h) => `
      <tr>
        <td style="padding:7px 12px;color:#475569;font-size:13px;border-bottom:1px solid #e2e8f0;">${escapeHtml(h.label)}</td>
        <td style="padding:7px 12px;color:#0f172a;font-size:13px;font-weight:700;text-align:right;border-bottom:1px solid #e2e8f0;">${escapeHtml(h.value)}</td>
      </tr>`
    )
    .join('');
  const otpHighlight = otpCode || (highlights.find((h) => /one-time|otp/i.test(String(h.label || '')))?.value);
  const otpCard = otpHighlight
    ? `<div style="margin:18px 0;padding:18px;border-radius:12px;background:#ecfdf5;border:1.5px dashed #0f766e;text-align:center;">
         <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#0f766e;margin-bottom:6px;">One-Time Verification Code</div>
         <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#020617;font-family:monospace;">${escapeHtml(otpHighlight)}</div>
         <div style="font-size:11.5px;color:#475569;margin-top:6px;">Valid for 5 minutes • Never share this code with anyone</div>
       </div>`
    : '';
  const paras = bodyLines
    .map((line) => `<p style="margin:0 0 12px 0;color:#334155;font-size:14px;line-height:1.6;">${escapeHtml(line)}</p>`)
    .join('');

  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;padding:28px 16px;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#062825,#0f766e);padding:22px 24px;color:#ffffff;">
          <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#99f6e4;">MedCo Smart Healthcare</div>
          <h1 style="margin:6px 0 0 0;font-size:20px;font-weight:800;color:#ffffff;">${escapeHtml(title)}</h1>
          ${preheader ? `<div style="margin-top:4px;font-size:12px;color:#ccfbf1;">${escapeHtml(preheader)}</div>` : ''}
        </div>
        <div style="padding:24px;">
          ${paras}
          ${otpCard}
          ${rows ? `<table style="width:100%;border-collapse:collapse;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;">${rows}</table>` : ''}
          <div style="margin-top:20px;padding-top:14px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
            Automated notification from MedCo Healthcare. For emergencies, dial 112 / 108.
          </div>
        </div>
      </div>
    </div>
  `;
}

module.exports = async function handler(req, res) {
  const origin = String(req.headers.origin || '').trim();
  const allowedOrigins = new Set([
    'https://medco-health.vercel.app',
    'https://medco-health-q2p1-woad.vercel.app',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    ...String(process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean)
  ]);
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-medco-relay-secret');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const requiredSecret = String(process.env.MAIL_RELAY_SECRET || '').trim();
  if (requiredSecret && req.headers['x-medco-relay-secret'] !== requiredSecret) {
    return res.status(403).json({ success: false, error: 'Invalid mail relay authorization.' });
  }

  const {
    userEmail,
    subject,
    eventType = 'UPDATE',
    title,
    preheader = null,
    summary,
    bodyLines = null,
    highlights = [],
    otpCode = null,
    receiptData = null,
    includeOwner = true
  } = req.body || {};
  const cleanSubject = String(subject || '').trim().slice(0, 200);
  if (!cleanSubject) {
    return res.status(400).json({ success: false, error: 'subject is required' });
  }
  if (Array.isArray(bodyLines) && bodyLines.length > 20) {
    return res.status(400).json({ success: false, error: 'Too many bodyLines.' });
  }

  const smtpUser = (process.env.SMTP_USER || process.env.SMTP_EMAIL || '').trim();
  const smtpPass = (process.env.SMTP_PASS || process.env.SMTP_APP_PASSWORD || '').trim();
  const smtpHost = (process.env.SMTP_HOST || (smtpUser.endsWith('@gmail.com') ? 'smtp.gmail.com' : 'smtp.gmail.com')).trim();
  const smtpPort = Number(process.env.SMTP_PORT) || 465;
  const smtpFrom = (process.env.SMTP_FROM || (smtpUser ? `MedCo Healthcare <${smtpUser}>` : 'MedCo Healthcare <noreply@medco.in>')).trim();

  const cleanUser = String(userEmail || '').trim().toLowerCase();
  const recipients = [];
  if (isValidEmail(cleanUser)) recipients.push({ to: cleanUser, isOwnerCopy: false });
  if (includeOwner && isValidEmail(OWNER_ADMIN_EMAIL) && cleanUser !== OWNER_ADMIN_EMAIL) {
    recipients.push({ to: OWNER_ADMIN_EMAIL, isOwnerCopy: true });
  }
  if (recipients.length === 0 && isValidEmail(OWNER_ADMIN_EMAIL)) {
    recipients.push({ to: OWNER_ADMIN_EMAIL, isOwnerCopy: true });
  }

  if (!smtpUser || !smtpPass) {
    return res.status(200).json({
      success: true,
      smtpConfigured: false,
      emailedTo: recipients.map((r) => r.to),
      message: 'SMTP_USER/SMTP_PASS not set in Vercel environment variables yet.'
    });
  }

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: { user: smtpUser, pass: smtpPass }
  });

  const resolvedBodyLines = Array.isArray(bodyLines) && bodyLines.length > 0 ? bodyLines : [summary || cleanSubject];
  const normalizedReceipt = receiptData ? normalizeReceiptData(receiptData) : null;
  const pdfAttachment = normalizedReceipt
    ? [
        {
          filename: `MedCo-Receipt-${String(normalizedReceipt.invoiceNo || 'INVOICE').replace(/[^A-Za-z0-9_-]/g, '')}.pdf`,
          content: buildReceiptPdfBuffer(normalizedReceipt),
          contentType: 'application/pdf'
        }
      ]
    : undefined;
  const sent = [];
  const errors = [];
  for (const r of recipients) {
    const mailSubject = r.isOwnerCopy ? `[MedCo Update] ${cleanSubject}` : cleanSubject;
    const mailHighlights = r.isOwnerCopy && isValidEmail(cleanUser)
      ? [{ label: 'User Email', value: cleanUser }, ...highlights]
      : highlights;
    const html = normalizedReceipt
      ? buildReceiptEmailHtml(normalizedReceipt, { isOwnerCopy: r.isOwnerCopy })
      : buildHtml({
          title: title || cleanSubject,
          preheader: r.isOwnerCopy ? `Admin Copy • ${preheader || eventType}` : (preheader || eventType),
          bodyLines: resolvedBodyLines,
          highlights: mailHighlights,
          otpCode
        });
    const text = `${title || cleanSubject}\n\n${resolvedBodyLines.join('\n')}\n\n${mailHighlights.map((h) => `${h.label}: ${h.value}`).join('\n')}`;

    try {
      const info = await transporter.sendMail({
        from: smtpFrom,
        to: r.to,
        subject: mailSubject,
        text,
        html,
        ...(pdfAttachment ? { attachments: pdfAttachment } : {})
      });
      sent.push({ to: r.to, messageId: info.messageId, status: 'sent' });
    } catch (err) {
      errors.push({ to: r.to, error: err.message });
    }
  }

  return res.status(200).json({
    success: true,
    smtpConfigured: true,
    emailedTo: sent.map((s) => s.to),
    sent,
    errors
  });
};
