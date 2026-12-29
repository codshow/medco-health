const test = require('node:test');
process.env.MEDCO_DISABLE_LIVE_MAIL = '1';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const zlib = require('zlib');
const { PassThrough } = require('node:stream');
const { createApp } = require('../server');
const { generatePaymentSignature } = require('../security');
const { buildReceiptPdfBuffer, buildReceiptEmailHtml } = require('../receiptService');
const { hashPassword, verifyPassword, hasNativeArgon2 } = require('../passwordHasher');
const { CircuitBreaker } = require('../circuitBreaker');

function requestApp(app, method, urlPath, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = urlPath;

    const payload = body !== undefined ? JSON.stringify(body) : null;
    req.headers = {
      host: '127.0.0.1:5001',
      ...(payload ? { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(payload)) } : {}),
      ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
    };

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, ...args) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return origWrite(chunk, ...args);
    };

    res.end = (chunk, ...args) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const raw = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = raw ? JSON.parse(raw) : null;
      } catch (err) {
        json = null;
      }
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        buffer: Buffer.concat(chunks),
        text: raw,
        json
      });
      return origEnd(chunk, ...args);
    };

    res.on('error', reject);
    app(req, res);

    if (payload) {
      req.push(payload);
    }
    req.push(null);
  });
}

test('MedCo Backend API integration suite (auth, RBAC, DB persistence, HMAC payments, vitals)', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medco-test-'));
  const dbFile = path.join(tmpDir, 'test-db.json');

  const { app } = await createApp({ dbFile });

  try {
    // 1. Health check & security headers
    const healthRes = await requestApp(app, 'GET', '/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers['x-content-type-options'], 'nosniff');
    assert.equal(healthRes.headers['x-frame-options'], 'DENY');
    assert.equal(healthRes.json.status, 'healthy');
    assert.equal(healthRes.json.storageMode, 'sqlite');

    // 2. Patient registration & duplicate prevention
    const regRes = await requestApp(app, 'POST', '/api/auth/register', {
      body: { name: 'Test Patient', identifier: 'testpatient@medco.in', password: 'SecretPassword1' }
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.json.role, 'patient');
    assert.ok(regRes.json.token);
    const patientToken = regRes.json.token;

    const dupRes = await requestApp(app, 'POST', '/api/auth/register', {
      body: { name: 'Test Patient', identifier: 'testpatient@medco.in', password: 'SecretPassword1' }
    });
    assert.equal(dupRes.status, 409);

    const badPassRes = await requestApp(app, 'POST', '/api/auth/login', {
      body: { identifier: 'testpatient@medco.in', password: 'WrongPassword!' }
    });
    assert.equal(badPassRes.status, 401);

    const meRes = await requestApp(app, 'GET', '/api/auth/me', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.user.identifier, 'testpatient@medco.in');

    const checkRes = await requestApp(app, 'POST', '/api/auth/check-email', {
      body: { email: 'testpatient@medco.in' }
    });
    assert.equal(checkRes.status, 200);
    assert.equal(checkRes.json.exists, true);
    assert.equal(checkRes.json.has_password, true);

    const emailOtpRes = await requestApp(app, 'POST', '/api/auth/otp/request', {
      body: { email: 'newuser@medco.in' }
    });
    assert.equal(emailOtpRes.status, 200);
    assert.equal(emailOtpRes.json.is_new_user, true);
    assert.ok(emailOtpRes.json.demoOtp);

    const socialRes = await requestApp(app, 'POST', '/api/auth/login', {
      body: { provider: 'Google', name: 'Google User' }
    });
    assert.equal(socialRes.status, 200);
    assert.equal(socialRes.json.user.identifier, 'google.user@medco.in');
    assert.ok(socialRes.json.token);

    // 3. RBAC enforcement on Doctor routes (401 unauthenticated, 403 patient role)
    const unauthDoc = await requestApp(app, 'POST', '/api/doctor/status', {
      body: { available: false }
    });
    assert.equal(unauthDoc.status, 401);

    const forbiddenDoc = await requestApp(app, 'POST', '/api/doctor/status', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { available: false }
    });
    assert.equal(forbiddenDoc.status, 403);

    // 4. Doctor login & privilege escalation protection
    const docLoginRes = await requestApp(app, 'POST', '/api/doctor/login', {
      body: { email: 'doctor@medco.in', password: 'MedCo@2026' }
    });
    assert.equal(docLoginRes.status, 200);
    assert.equal(docLoginRes.json.doctor.role, 'doctor');
    const doctorToken = docLoginRes.json.token;

    // Self-service doctor signup without clinic invite code MUST be blocked (403)
    const blockedDocReg = await requestApp(app, 'POST', '/api/auth/register', {
      body: { name: 'Fake Doctor', identifier: 'fake@medco.in', password: 'Password123', role: 'doctor' }
    });
    assert.equal(blockedDocReg.status, 403);

    const customDocReg = await requestApp(app, 'POST', '/api/auth/register', {
      body: { name: 'Dr. Mehta', identifier: 'drmehta@medco.in', password: 'Password123', role: 'doctor', practitionerCode: 'MEDCO-NMC-2026' }
    });
    assert.equal(customDocReg.status, 201);
    assert.equal(customDocReg.json.role, 'doctor');

    const customDocLogin = await requestApp(app, 'POST', '/api/doctor/login', {
      body: { email: 'drmehta@medco.in', password: 'Password123' }
    });
    assert.equal(customDocLogin.status, 200);
    assert.equal(customDocLogin.json.doctor.role, 'doctor');

    const otpDocLogin = await requestApp(app, 'POST', '/api/auth/login', {
      body: { identifier: 'dr.otp@medco.in', name: 'Dr. OTP', otp: '123456', method: 'otp', role: 'doctor', practitionerCode: 'MEDCO-NMC-2026' }
    });
    assert.equal(otpDocLogin.status, 200);
    assert.equal(otpDocLogin.json.role, 'doctor');

    const statusUpdateRes = await requestApp(app, 'POST', '/api/doctor/status', {
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: { available: false }
    });
    assert.equal(statusUpdateRes.status, 200);
    assert.equal(statusUpdateRes.json.available, false);

    // 5. Smartwatch vitals sync & anomaly alert (requires auth)
    const unauthVitals = await requestApp(app, 'POST', '/api/vitals/sync', {
      body: { heartRate: 80 }
    });
    assert.equal(unauthVitals.status, 401);

    const vitalsRes = await requestApp(app, 'POST', '/api/vitals/sync', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { heartRate: 124, systolic: 152, diastolic: 96, spo2: 96, source: 'ble' }
    });
    assert.equal(vitalsRes.status, 200);
    assert.equal(vitalsRes.json.alert.level, 'warning');

    // 6. Appointment past-date guard & double-booking conflict guard
    const pastApptRes = await requestApp(app, 'POST', '/api/appointments', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { patientName: 'Test Patient', date: '2020-01-01' }
    });
    assert.equal(pastApptRes.status, 400);

    const futureDate = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const appt1 = await requestApp(app, 'POST', '/api/appointments', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { patientName: 'Test Patient', selectedDoctor: 'Dr. Shailesh Singla', date: futureDate, timeSlot: '10:00 AM - 10:30 AM' }
    });
    assert.equal(appt1.status, 200);

    const apptConflict = await requestApp(app, 'POST', '/api/appointments', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { patientName: 'Other Patient', selectedDoctor: 'Dr. Shailesh Singla', date: futureDate, timeSlot: '10:00 AM - 10:30 AM' }
    });
    assert.equal(apptConflict.status, 409);

    // 7. Payment order & HMAC signature verification (requires auth)
    const orderRes = await requestApp(app, 'POST', '/api/payments/create-order', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { amount: 499 }
    });
    assert.equal(orderRes.status, 200);
    const { order } = orderRes.json;
    const paymentId = 'pay_test_999';

    const badVerify = await requestApp(app, 'POST', '/api/payments/verify', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { orderId: order.orderId, paymentId, signature: 'tampered_sig' }
    });
    assert.equal(badVerify.status, 400);

    const validSig = generatePaymentSignature(order.orderId, paymentId);
    const goodVerify = await requestApp(app, 'POST', '/api/payments/verify', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { orderId: order.orderId, paymentId, signature: validSig }
    });
    assert.equal(goodVerify.status, 200);
    assert.equal(goodVerify.json.verified, true);

    // 8. Report analysis with base64 biomarker extraction
    const b64Pdf = Buffer.from('CBC Lab Report Hemoglobin: 10.8 g/dL').toString('base64');
    const reportRes = await requestApp(app, 'POST', '/api/reports/analyze', {
      body: { fileName: 'cbc_report.pdf', base64Data: b64Pdf }
    });
    assert.equal(reportRes.status, 200);
    assert.equal(reportRes.json.analysis.biomarkers[0].name, 'Hemoglobin');
    assert.equal(reportRes.json.analysis.biomarkers[0].status, 'LOW');

    // 9. Wearable webhook bridge
    const badHook = await requestApp(app, 'POST', '/api/integrations/wearable/webhook', {
      headers: { 'x-medco-webhook-token': 'invalid_token' },
      body: { heartRate: 90 }
    });
    assert.equal(badHook.status, 401);

    const goodHook = await requestApp(app, 'POST', '/api/integrations/wearable/webhook', {
      headers: { 'x-medco-webhook-token': 'medco_wk_demo_rahul_2026' },
      body: { heartRate: 92, systolic: 128, diastolic: 82 }
    });
    assert.equal(goodHook.status, 200);
    assert.equal(goodHook.json.snapshot.source, 'webhook');

    // 10. WebRTC signaling rooms & appointment cancel/reschedule
    await requestApp(app, 'POST', '/api/webrtc/signal', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { roomId: 'MC-ROOM-7777', type: 'room_joined', sender: 'Rahul', speciality: 'Cardiology' }
    });
    const roomsRes = await requestApp(app, 'GET', '/api/webrtc/rooms');
    assert.equal(roomsRes.json.rooms.length, 1);
    assert.equal(roomsRes.json.rooms[0].roomId, 'MC-ROOM-7777');

    const cancelRes = await requestApp(app, 'PATCH', `/api/appointments/${appt1.json.booking.id}`, {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { status: 'Cancelled' }
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.booking.status, 'Cancelled');

    // 11. Patient profile allergies & medication adherence (owner-scoped)
    const profRes = await requestApp(app, 'PUT', '/api/profile', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { ownerId: 'testpatient@medco.in', allergies: ['Aspirin', 'Sulfa'] }
    });
    assert.equal(profRes.status, 200);
    assert.deepEqual(profRes.json.profile.allergies, ['Aspirin', 'Sulfa']);

    const adhRes = await requestApp(app, 'POST', '/api/prescriptions/adherence', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { ownerId: 'testpatient@medco.in', doseKey: 'RX-2026-1042-0', taken: true }
    });
    assert.equal(adhRes.status, 200);
    assert.equal(adhRes.json.adherence['RX-2026-1042-0'], true);

    const threshRes = await requestApp(app, 'PUT', '/api/doctor/thresholds', {
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: { ownerId: 'patient@medco.in', thresholds: { sysHigh: 130, diaHigh: 85, hrHigh: 105, spo2Low: 95 } }
    });
    assert.equal(threshRes.status, 200);
    assert.equal(threshRes.json.profile.thresholds.sysHigh, 130);

    // 12. Verify Owner-only Admin enforcement (kumarishav1456@gmail.com only), Payment Ledger, & Automated Emails
    const deniedAdminLogin = await requestApp(app, 'POST', '/api/admin/login', {
      body: { email: 'intruder@medco.in', password: 'MedCoAdmin@2026' }
    });
    assert.equal(deniedAdminLogin.status, 403);

    const deniedOverview = await requestApp(app, 'GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert.equal(deniedOverview.status, 403);

    const ownerLoginRes = await requestApp(app, 'POST', '/api/admin/login', {
      body: { email: 'kumarishav1456@gmail.com', password: 'MedCoAdmin@2026' }
    });
    assert.equal(ownerLoginRes.status, 200);
    assert.equal(ownerLoginRes.json.role, 'admin');
    const adminToken = ownerLoginRes.json.token;

    const verifyWithReceipt = await requestApp(app, 'POST', '/api/payments/verify', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: {
        orderId: order.orderId,
        paymentId: 'pay_receipt_001',
        signature: generatePaymentSignature(order.orderId, 'pay_receipt_001'),
        amount: 699,
        description: 'Cardiology Telemetry Checkup',
        method: 'upi',
        email: 'testpatient@medco.in'
      }
    });
    assert.equal(verifyWithReceipt.status, 200);
    assert.ok(verifyWithReceipt.json.payment.invoiceNo.startsWith('INV-MC-'));

    const broadcastRes = await requestApp(app, 'POST', '/api/admin/email/broadcast', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { recipient: 'all', subject: 'MedCo Maintenance Update', message: 'All systems nominal.' }
    });
    assert.equal(broadcastRes.status, 200);
    assert.ok(broadcastRes.json.sentCount >= 3);

    const dualNotifyRes = await requestApp(app, 'POST', '/api/notifications/update', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: {
        userEmail: 'testpatient@medco.in',
        subject: 'Smartwatch Clinical Summary',
        eventType: 'VITALS_SUMMARY',
        summary: 'Resting BP 118/76 mmHg'
      }
    });
    assert.equal(dualNotifyRes.status, 200);
    assert.deepEqual(dualNotifyRes.json.emailedTo, ['testpatient@medco.in', 'kumarishav1456@gmail.com']);

    const abhaVerifyRes = await requestApp(app, 'POST', '/api/ayushman/verify', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { abhaNumber: '91482173901248', abhaAddress: 'rahul@abdm', pmjayCardId: 'PMJAY-WB-2026-8419' }
    });
    assert.equal(abhaVerifyRes.status, 200);
    assert.equal(abhaVerifyRes.json.eligible, true);
    assert.equal(abhaVerifyRes.json.abhaNumber, '91-4821-7390-1248');

    const pmjayOrderRes = await requestApp(app, 'POST', '/api/payments/create-order', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { amount: 0, bookingMeta: { pmjayClaim: true } }
    });
    assert.equal(pmjayOrderRes.status, 200);
    const pmjayPayId = 'pay_pmjay_001';
    const pmjayVerifyRes = await requestApp(app, 'POST', '/api/payments/verify', {
      headers: { Authorization: `Bearer ${patientToken}` },
      body: {
        orderId: pmjayOrderRes.json.order.orderId,
        paymentId: pmjayPayId,
        signature: generatePaymentSignature(pmjayOrderRes.json.order.orderId, pmjayPayId),
        amount: 0,
        method: 'pmjay',
        pmjayCardId: 'PMJAY-WB-2026-8419',
        email: 'testpatient@medco.in'
      }
    });
    assert.equal(pmjayVerifyRes.status, 200);
    assert.equal(pmjayVerifyRes.json.payment.amount, 0);
    assert.equal(pmjayVerifyRes.json.payment.status, 'PM-JAY Cashless Approved');

    // Per-user privacy scoping on appointments, prescriptions & payments
    const unauthAppts = await requestApp(app, 'GET', '/api/appointments');
    assert.equal(unauthAppts.status, 200);
    assert.equal(unauthAppts.json.appointments.length, 0);

    const unauthRx = await requestApp(app, 'GET', '/api/prescriptions');
    assert.equal(unauthRx.status, 200);
    assert.equal(unauthRx.json.prescriptions.length, 0);

    const adminApproveDoc = await requestApp(app, 'POST', '/api/admin/doctors/verify', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { identifier: 'testpatient@medco.in', action: 'approve', regId: 'NMC-IND-99100' }
    });
    assert.equal(adminApproveDoc.status, 200);
    assert.equal(adminApproveDoc.json.user.role, 'doctor');

    const adminRevokeDoc = await requestApp(app, 'POST', '/api/admin/doctors/verify', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { identifier: 'testpatient@medco.in', action: 'revoke' }
    });
    assert.equal(adminRevokeDoc.status, 200);
    assert.equal(adminRevokeDoc.json.user.role, 'patient');

    const unauthPay = await requestApp(app, 'GET', '/api/payments');
    assert.equal(unauthPay.status, 200);
    assert.equal(unauthPay.json.payments.length, 0);

    const scopedPay = await requestApp(app, 'GET', '/api/payments', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert.equal(scopedPay.status, 200);
    assert.ok(scopedPay.json.payments.every((p) => p.email === 'testpatient@medco.in'));

    const contactRes = await requestApp(app, 'POST', '/api/contact', {
      body: {
        name: 'Shivam Yadav',
        email: 'shivam@example.com',
        phone: '9876543210',
        topic: 'Smartwatch BLE Pairing',
        message: 'Need help pairing my watch'
      }
    });
    assert.equal(contactRes.status, 201);
    assert.ok(contactRes.json.ticketId.startsWith('INQ-'));
    assert.deepEqual(contactRes.json.emailedTo, ['shivam@example.com', 'kumarishav1456@gmail.com']);

    const overviewRes = await requestApp(app, 'GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(overviewRes.status, 200);
    assert.ok(overviewRes.json.stats.totalPayments >= 2);
    assert.ok(overviewRes.json.emailLogs.some((m) => m.eventType === 'USER_REGISTER' && m.to === 'testpatient@medco.in'));
    assert.ok(overviewRes.json.emailLogs.some((m) => m.eventType === 'USER_REGISTER' && m.to === 'kumarishav1456@gmail.com'));
    assert.ok(overviewRes.json.emailLogs.some((m) => m.eventType === 'PAYMENT_VERIFIED' && m.to === 'kumarishav1456@gmail.com'));
    assert.ok(overviewRes.json.emailLogs.some((m) => m.eventType === 'APPOINTMENT_CREATED' && m.to === 'kumarishav1456@gmail.com'));
    assert.ok(overviewRes.json.emailLogs.some((m) => m.eventType === 'GET_IN_TOUCH' && m.to === 'shivam@example.com'));
    assert.ok(overviewRes.json.emailLogs.some((m) => m.eventType === 'GET_IN_TOUCH' && m.to === 'kumarishav1456@gmail.com'));
    assert.ok(overviewRes.json.emailLogs.some((m) => m.eventType === 'ADMIN_UPDATE'));

    // Verify official PDF & HTML receipt generation
    const pdfBuf = buildReceiptPdfBuffer(verifyWithReceipt.json.payment);
    const pdfStr = pdfBuf.toString('utf8');
    assert.ok(pdfStr.startsWith('%PDF-1.4'));
    assert.ok(pdfStr.includes('%%EOF'));
    assert.ok(pdfStr.includes(verifyWithReceipt.json.payment.invoiceNo));
    assert.ok(pdfStr.includes('kumarishav1456@gmail.com'));
    const receiptHtml = buildReceiptEmailHtml(verifyWithReceipt.json.payment);
    assert.ok(receiptHtml.includes('Official Payment Receipt'));
    assert.ok(receiptHtml.includes('MedCo-Receipt-'));

    // 14. Verify Production Hardening Suite (Argon2id, Brotli, Pagination, Idempotency, OTel/p95, Circuit Breaker, Backup)
    if (hasNativeArgon2()) {
      const aHash = hashPassword('SuperSecure#2026');
      assert.ok(aHash.startsWith('$argon2id$'));
      assert.equal(verifyPassword('SuperSecure#2026', aHash), true);
      assert.equal(verifyPassword('WrongPass', aHash), false);
    }

    const brHealth = await requestApp(app, 'GET', '/api/health', {
      headers: { 'accept-encoding': 'br' }
    });
    assert.equal(brHealth.status, 200);
    assert.equal(brHealth.headers['content-encoding'], 'br');
    assert.ok(brHealth.headers['x-trace-id']);
    assert.ok(brHealth.headers.traceparent);
    const decompressedHealth = JSON.parse(zlib.brotliDecompressSync(brHealth.buffer).toString('utf8'));
    assert.equal(decompressedHealth.status, 'healthy');
    assert.ok(typeof decompressedHealth.telemetry.p95Ms === 'number');
    assert.ok(decompressedHealth.circuits.groqAI);
    assert.ok(decompressedHealth.cache);

    const idemKey = `test-idem-${Date.now()}`;
    const idem1 = await requestApp(app, 'POST', '/api/payments/create-order', {
      headers: { Authorization: `Bearer ${patientToken}`, 'idempotency-key': idemKey },
      body: { amount: 499 }
    });
    const idem2 = await requestApp(app, 'POST', '/api/payments/create-order', {
      headers: { Authorization: `Bearer ${patientToken}`, 'idempotency-key': idemKey },
      body: { amount: 499 }
    });
    assert.equal(idem1.json.order.orderId, idem2.json.order.orderId);
    assert.equal(idem2.headers['x-idempotency-replayed'], 'true');

    const pagedPay = await requestApp(app, 'GET', '/api/payments?page=1&limit=1', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert.equal(pagedPay.json.payments.length, 1);
    assert.equal(pagedPay.json.pagination.limit, 1);
    assert.ok(pagedPay.json.pagination.total >= 2);

    const breaker = new CircuitBreaker('test-ext', { failureThreshold: 2, resetTimeoutMs: 5000 });
    await breaker.exec(async () => { throw new Error('fail 1'); }, () => 'fallback');
    await breaker.exec(async () => { throw new Error('fail 2'); }, () => 'fallback');
    assert.equal(breaker.getStatus().state, 'OPEN');

    const backupRes = await requestApp(app, 'POST', '/api/admin/backup', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(backupRes.status, 200);
    assert.equal(backupRes.json.backup.ok, true);
    assert.ok(backupRes.json.backups.length >= 1);

    // 13. Verify persistence across fresh server boot
    const { app: appReloaded } = await createApp({ dbFile });
    const statusRes = await requestApp(appReloaded, 'GET', '/api/doctor/status');
    assert.equal(statusRes.json.available, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
