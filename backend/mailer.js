const nodemailer = require('nodemailer');

const OWNER_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'kumarishav1456@gmail.com').trim().toLowerCase();

let cachedTransporter = null;

function isValidEmail(val) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val || '').trim());
}

function getSmtpConfig() {
  const user = (process.env.SMTP_USER || process.env.SMTP_EMAIL || '').trim();
  const pass = (process.env.SMTP_PASS || process.env.SMTP_APP_PASSWORD || '').trim();
  const host = (process.env.SMTP_HOST || (user.endsWith('@gmail.com') ? 'smtp.gmail.com' : '')).trim();
  const port = Number(process.env.SMTP_PORT) || 465;
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;
  const from = (process.env.SMTP_FROM || (user ? `MedCo Healthcare <${user}>` : 'MedCo Healthcare <noreply@medco.in>')).trim();
  const configured = Boolean(host && user && pass);
  return { configured, host, port, secure, user, pass, from };
}

function getTransporter() {
  const cfg = getSmtpConfig();
  if (!cfg.configured) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass }
    });
  }
  return cachedTransporter;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildEmailHtml({ title, preheader, bodyLines = [], highlights = [], otpCode = null, footerNote }) {
  const highlightRows = highlights
    .map(
      (h) => `
      <tr>
        <td style="padding:6px 12px;color:#475569;font-size:13px;border-bottom:1px solid #e2e8f0;">${escapeHtml(h.label)}</td>
        <td style="padding:6px 12px;color:#0f172a;font-size:13px;font-weight:700;text-align:right;border-bottom:1px solid #e2e8f0;">${escapeHtml(h.value)}</td>
      </tr>`
    )
    .join('');

  const otpHighlight = otpCode || (highlights.find((h) => /one-time|otp/i.test(String(h.label || '')))?.value);
  const otpCardHtml = otpHighlight
    ? `<div style="margin:18px 0;padding:18px;border-radius:12px;background:#ecfdf5;border:1.5px dashed #0f766e;text-align:center;">
         <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#0f766e;margin-bottom:6px;">One-Time Verification Code</div>
         <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#020617;font-family:monospace;">${escapeHtml(otpHighlight)}</div>
         <div style="font-size:11.5px;color:#475569;margin-top:6px;">Valid for 5 minutes • Never share this code with anyone</div>
       </div>`
    : '';

  const paragraphs = bodyLines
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
          ${paragraphs}
          ${otpCardHtml}
          ${
            highlights.length > 0
              ? `<table style="width:100%;border-collapse:collapse;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">${highlightRows}</table>`
              : ''
          }
          <div style="margin-top:20px;padding-top:14px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
            ${escapeHtml(footerNote || 'This is an automated clinical update from MedCo Healthcare. For medical emergencies dial 112 / 108.')}
          </div>
        </div>
      </div>
    </div>
  `;
}

async function sendSingleEmail({ to, subject, eventType, title, preheader, bodyLines = [], highlights = [], db, broadcastEvent }) {
  const cleanTo = String(to || '').trim().toLowerCase();
  if (!isValidEmail(cleanTo)) {
    return null;
  }

  const cfg = getSmtpConfig();
  const transporter = getTransporter();
  const html = buildEmailHtml({ title: title || subject, preheader, bodyLines, highlights });
  const text = `${title || subject}\n\n${bodyLines.join('\n')}\n\n${highlights.map((h) => `${h.label}: ${h.value}`).join('\n')}`;

  let status = 'outbox_logged';
  let messageId = `outbox-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  let errorDetail = null;

  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: cfg.from,
        to: cleanTo,
        subject,
        text,
        html
      });
      status = 'sent';
      messageId = info.messageId || messageId;
    } catch (err) {
      status = 'failed';
      errorDetail = err.message;
    }
  }

  const record = {
    id: `MAIL-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    to: cleanTo,
    subject,
    eventType: eventType || 'UPDATE',
    summary: bodyLines[0] || subject,
    highlights,
    status,
    messageId,
    provider: cfg.configured ? cfg.host : 'medco-outbox-log',
    error: errorDetail,
    timestamp: new Date().toISOString()
  };

  if (db && typeof db.addEmailLog === 'function') {
    await db.addEmailLog(record);
  }
  if (typeof broadcastEvent === 'function') {
    broadcastEvent('email_sent', record);
  }

  return record;
}

/**
 * Dispatches an update email to the user's address AND automatically copies the platform owner
 * (kumarishav1456@gmail.com) so every clinical, billing, and auth update reaches both addresses.
 */
async function dispatchEmail({
  to,
  subject,
  eventType,
  title,
  preheader,
  bodyLines = [],
  highlights = [],
  db,
  broadcastEvent,
  includeOwner = true
}) {
  const cleanTo = String(to || '').trim().toLowerCase();
  const primaryRecord = isValidEmail(cleanTo)
    ? await sendSingleEmail({ to: cleanTo, subject, eventType, title, preheader, bodyLines, highlights, db, broadcastEvent })
    : null;

  if (includeOwner && isValidEmail(OWNER_ADMIN_EMAIL) && cleanTo !== OWNER_ADMIN_EMAIL) {
    const ownerHighlights = [
      ...(isValidEmail(cleanTo) ? [{ label: 'User Email', value: cleanTo }] : []),
      ...highlights
    ];
    await sendSingleEmail({
      to: OWNER_ADMIN_EMAIL,
      subject: `[MedCo Update] ${subject}`,
      eventType: eventType || 'OWNER_UPDATE',
      title: title || subject,
      preheader: preheader ? `Owner Copy • ${preheader}` : `Owner Copy • ${eventType || 'Update'}`,
      bodyLines,
      highlights: ownerHighlights,
      db,
      broadcastEvent
    });
  }

  return primaryRecord;
}

module.exports = {
  OWNER_ADMIN_EMAIL,
  isValidEmail,
  getSmtpConfig,
  dispatchEmail
};
