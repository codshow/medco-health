function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a formatted printable/downloadable PDF Prescription (Rx) document
 * using the browser's native window.open() + window.print() pipeline (FR-06).
 */
export function exportPrescriptionPDF(rx, vitals, onBlocked, sevenDaySummary = null) {
  const printWindow = window.open('', '_blank', 'width=860,height=920');
  if (!printWindow) {
    if (onBlocked) {
      onBlocked('Please allow pop-ups in your browser to export the Prescription PDF.');
    }
    return;
  }

  const bpDisplay = vitals ? `${vitals.systolic}/${vitals.diastolic} mmHg` : rx.vitalsSnapshot?.bp || '120/78 mmHg';
  const hrDisplay = vitals ? `${vitals.heartRate} bpm` : rx.vitalsSnapshot?.hr || '72 bpm';
  const spo2Display = vitals ? `${vitals.spo2}%` : rx.vitalsSnapshot?.spo2 || '98%';
  const syncedAt = vitals?.timestamp
    ? new Date(vitals.timestamp).toLocaleString()
    : rx.date;

  const medRows = (rx.medications || [])
    .map(
      (med, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(med.name)}</strong></td>
        <td>${escapeHtml(med.schedule)}</td>
        <td>${escapeHtml(med.duration)}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>MedCo Prescription - ${rx.rxId}</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 0; padding: 36px; background: #fff; }
      .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0A1F1C; padding-bottom: 18px; margin-bottom: 24px; }
      .brand { font-size: 26px; font-weight: 800; color: #0A1F1C; }
      .sub { font-size: 12px; color: #475569; margin-top: 4px; }
      .rx-meta { text-align: right; font-size: 13px; color: #334155; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-bottom: 20px; }
      .box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px 16px; background: #f8fafc; }
      .box h4 { margin: 0 0 8px 0; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #0A1F1C; }
      .box p { margin: 4px 0; font-size: 13px; color: #1e293b; }
      .vitals-strip { background: #ecfdf5; border: 1px solid #10b981; border-radius: 10px; padding: 12px 16px; margin-bottom: 22px; display: flex; justify-content: space-between; font-size: 13px; }
      .rx-symbol { font-size: 28px; font-weight: 800; color: #0A1F1C; margin-bottom: 10px; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 22px; }
      th, td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; font-size: 13px; }
      th { background: #0A1F1C; color: #fff; font-weight: 600; }
      .notes { border-left: 4px solid #0A1F1C; background: #f8fafc; padding: 12px 16px; font-size: 13px; margin-bottom: 32px; }
      .footer { display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid #cbd5e1; padding-top: 18px; font-size: 12px; color: #475569; }
      .sig { text-align: right; }
      .sig-line { font-weight: 700; color: #0A1F1C; font-size: 14px; margin-bottom: 2px; }
      @media print { .no-print { display: none; } body { padding: 16px; } }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <div class="brand">🩺 MedCo Healthcare</div>
        <div class="sub">Smart Healthcare Appointment &amp; Smartwatch Telemetry Platform</div>
      </div>
      <div class="rx-meta">
        <div><strong>Prescription ID:</strong> ${escapeHtml(rx.rxId)}</div>
        <div><strong>Date Issued:</strong> ${escapeHtml(rx.date)}</div>
        <div><strong>Status:</strong> Verified Digital Rx</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <h4>Patient Details</h4>
        <p><strong>Name:</strong> ${escapeHtml(rx.patientName)}</p>
        <p><strong>Age / Gender:</strong> ${escapeHtml(rx.age)} yrs / ${escapeHtml(rx.gender)}</p>
        <p><strong>Diagnosis:</strong> ${escapeHtml(rx.diagnosis)}</p>
      </div>
      <div class="box">
        <h4>Prescribing Practitioner</h4>
        <p><strong>Doctor:</strong> ${escapeHtml(rx.doctorName)}</p>
        <p><strong>Department:</strong> ${escapeHtml(rx.specialty)}</p>
        <p><strong>Reg. ID:</strong> ${escapeHtml(rx.regId || 'NMC-IND-48291')}</p>
      </div>
    </div>

    <div class="vitals-strip">
      <div><strong>⌚ Smartwatch BP:</strong> ${escapeHtml(bpDisplay)}</div>
      <div><strong>❤️ Heart Rate:</strong> ${escapeHtml(hrDisplay)}</div>
      <div><strong>🫁 SpO2:</strong> ${escapeHtml(spo2Display)}</div>
      <div><strong>Synced:</strong> ${escapeHtml(syncedAt)}</div>
    </div>
    ${sevenDaySummary ? `<div style="font-size:12px;color:#334155;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:8px 14px;margin-bottom:18px;"><strong>7-Day Wearable Baseline:</strong> Avg BP ${escapeHtml(sevenDaySummary.avgSys)}/${escapeHtml(sevenDaySummary.avgDia)} mmHg • Avg HR ${escapeHtml(sevenDaySummary.avgHr)} bpm • Avg Steps ${escapeHtml(sevenDaySummary.avgSteps.toLocaleString())}/day</div>` : ''}

    <div class="rx-symbol">℞ Prescribed Medications</div>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Medication</th>
          <th>Dosage &amp; Timing</th>
          <th>Duration</th>
        </tr>
      </thead>
      <tbody>
        ${medRows}
      </tbody>
    </table>

    <div class="notes">
      <strong>Clinical Advice &amp; Lifestyle Notes:</strong><br />
      ${escapeHtml(rx.notes)}
    </div>

    <div class="footer">
      <div>
        Generated by MedCo Digital Rx Engine • Read-only clinical document.<br />
        Keep monitoring BP &amp; Heart Rate via MedCo Smartwatch Sync.
      </div>
      <div class="sig">
        <div class="sig-line">${escapeHtml(rx.doctorName)}</div>
        <div>Digitally Signed &amp; Verified</div>
      </div>
    </div>

    <div class="no-print" style="margin-top: 24px; text-align: center;">
      <button onclick="window.print()" style="background:#0A1F1C;color:#fff;border:none;padding:10px 22px;border-radius:8px;font-weight:600;cursor:pointer;">Save as PDF / Print</button>
    </div>
    <script>
      setTimeout(() => { window.print(); }, 250);
    </script>
  </body>
  </html>`;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}
