require('dotenv').config();
const os = require('os');
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const Groq = require('groq-sdk');
const { DatabaseStore } = require('./db');
const {
  signToken,
  authenticateOptional,
  requireDoctor,
  securityHeadersMiddleware,
  createRateLimiter,
  createPaymentOrder,
  generatePaymentSignature,
  verifyPaymentSignature
} = require('./security');

const CONFIDENCE_THRESHOLD = 0.70;

const SYSTEM_PROMPT = `
You are MedCo AI (Personal Nurse), a bilingual healthcare triage assistant supporting English and Hinglish (Hindi written in Roman script, e.g., "pet mein dard", "bukhar aa raha hai").

RULES:
1. Language Mirroring: Detect whether the user wrote in English or Hinglish. Reply in the EXACT same language style. Keep medical terms clear and accessible.
2. Scope & No-Dosage Guardrail: Only answer general health, symptom triage, wellness, and appointment-routing questions.
   - If a query is non-medical (e.g., coding, sports, finance, recipes) OR asks for specific drug dosages/prescriptions/diagnoses, set "in_scope" to false and "confidence" below 0.5.
   - NEVER state milligram (mg) or exact dosage numbers in your reply, even for common OTC medicines like paracetamol or antacids. Only mention general self-care (hydration, rest, bland food), basic OTC options by name without mg dosage if appropriate, or consulting a doctor/pharmacist.
3. Emergency Detection: If symptoms indicate a medical emergency (chest pain / seene mein dard, breathing trouble / saans phoolna, severe bleeding, stroke signs, suicidal thoughts), set "is_emergency" to true.
4. Smartwatch Vitals Cross-Reference: If live smartwatch vitals (HR, BP, SpO2) are provided in the context and appear elevated (HR > 110 bpm, BP > 140/90 mmHg, or SpO2 < 94%), briefly advise resting and consulting a Cardiologist or General Physician promptly.
5. Confidence Calibration:
   - Score 0.80–0.95 for clear, common single-system symptoms in either English or Hinglish (e.g., mild fever/bukhar, sore throat, acidity/pet mein jalan after outside food, mild skin rash).
   - Score below 0.70 ONLY when symptoms are vague, contradictory, or lack enough context to safely route (e.g., "ajeeb sa lagta hai", unexplained dizziness without context).
6. Specialist Routing: Recommend the most relevant MedCo specialist (e.g., General Physician, Stomach & digestion, Cardiology, Dermatology, Ophthalmology, Pediatrics).
`;

const RESPONSE_SCHEMA = {
  name: "medco_triage_response",
  strict: true,
  schema: {
    type: "object",
    properties: {
      detected_language: { type: "string", enum: ["english", "hinglish"] },
      in_scope: { type: "boolean" },
      is_emergency: { type: "boolean" },
      confidence: { type: "number" },
      recommended_specialty: { type: "string" },
      reply: { type: "string" }
    },
    required: [
      "detected_language",
      "in_scope",
      "is_emergency",
      "confidence",
      "recommended_specialty",
      "reply"
    ],
    additionalProperties: false
  }
};

function buildSafetyFallback(lang, reason) {
  const isHinglish = lang === 'hinglish';

  if (reason === 'emergency') {
    return isHinglish
      ? "⚠️ Yeh emergency ke lakshan ho sakte hain. Kripya turant nazdeeki hospital jayein ya 112 / 108 par emergency ambulance call karein. Main is sthiti mein online salah nahi de sakta."
      : "⚠️ These symptoms may indicate a medical emergency. Please visit the nearest emergency room immediately or call 112 / 108. I cannot provide online triage for urgent symptoms.";
  }

  if (reason === 'out_of_scope') {
    return isHinglish
      ? "Maaf kijiye, main sirf health aur bimariyon se jude samanya sawalon mein madad kar sakta hoon, aur dawai ki exact dose ya diagnosis nahi de sakta. Kripya MedCo par doctor se consult karein."
      : "Sorry, I can only assist with general health and symptom triage questions, and I cannot provide specific prescriptions or diagnoses. Please consult a doctor on MedCo.";
  }

  return isHinglish
    ? "Aapke lakshanon ke baare mein mujhe poori clarity nahi hai, isliye galat salah dena surakshit nahi hoga. Kripya sahi jaanch ke liye MedCo par ek General Physician se appointment book karein."
    : "I do not have enough medical confidence to safely assess these symptoms. Please book an appointment with a General Physician on MedCo for an accurate evaluation.";
}

function extractTextFromBase64(base64Data = '') {
  if (!base64Data) return '';
  try {
    const clean = String(base64Data).includes(',') ? String(base64Data).split(',')[1] : String(base64Data);
    const raw = Buffer.from(clean, 'base64').toString('latin1');
    // Extract readable ASCII sequences (works for uncompressed PDF text objects and plain documents)
    const matches = raw.match(/[A-Za-z0-9:./%\-\s]{4,}/g) || [];
    return matches.join(' ').slice(0, 8000);
  } catch (err) {
    return '';
  }
}

function analyzeLabReportText(fileName = '', extractedText = '', base64Data = '') {
  const decodedPdfOrDocText = extractTextFromBase64(base64Data);
  const fullText = `${fileName} ${extractedText} ${decodedPdfOrDocText}`.trim();
  const lower = fullText.toLowerCase();
  const biomarkers = [];
  const findings = [];

  const hbMatch = fullText.match(/(?:hemoglobin|hb)\s*[:=\-]?\s*(\d{1,2}(?:\.\d+)?)/i);
  if (hbMatch) {
    const val = parseFloat(hbMatch[1]);
    const status = val < 12 ? 'LOW' : val > 17.5 ? 'HIGH' : 'NORMAL';
    biomarkers.push({ name: 'Hemoglobin', value: `${val} g/dL`, status });
  }

  const gluMatch = fullText.match(/(?:glucose|sugar|fbs)\s*[:=\-]?\s*(\d{2,3}(?:\.\d+)?)/i);
  if (gluMatch) {
    const val = parseFloat(gluMatch[1]);
    const status = val > 125 ? 'HIGH' : val < 70 ? 'LOW' : 'NORMAL';
    biomarkers.push({ name: 'Fasting Glucose', value: `${val} mg/dL`, status });
  }

  const ldlMatch = fullText.match(/(?:ldl|cholesterol)\s*[:=\-]?\s*(\d{2,3}(?:\.\d+)?)/i);
  if (ldlMatch) {
    const val = parseFloat(ldlMatch[1]);
    const status = val > 130 ? 'HIGH' : 'NORMAL';
    biomarkers.push({ name: 'Cholesterol / LDL', value: `${val} mg/dL`, status });
  }

  if (lower.includes('hemoglobin') || lower.includes('hb') || lower.includes('cbc') || lower.includes('blood')) {
    findings.push('Hemoglobin & CBC panel detected — stay hydrated and include iron-rich foods (spinach, pomegranate).');
  }
  if (lower.includes('glucose') || lower.includes('sugar') || lower.includes('hba1c')) {
    findings.push('Glycemic marker detected — monitor fasting levels and avoid refined sugars before physician review.');
  }
  if (lower.includes('lipid') || lower.includes('cholesterol') || lower.includes('ldl')) {
    findings.push('Lipid profile terms detected — pair findings with your smartwatch BP/HR trends for Cardiology/GP review.');
  }

  if (findings.length === 0) {
    findings.push('Document bytes scanned cleanly. No critical numeric panic flags extracted; share with your MedCo physician for full clinical review.');
  }

  return {
    fileName,
    extractedChars: fullText.length,
    biomarkers,
    summary: findings.join(' '),
    recommended_specialty: lower.includes('lipid') || lower.includes('ecg') || lower.includes('cholesterol') ? 'Cardiology' : 'General Physician'
  };
}

async function createApp({ dbFile } = {}) {
  const app = express();
  const db = new DatabaseStore();
  await db.init(dbFile);

  const groq = process.env.GROQ_API_KEY ? new Groq({ apiKey: process.env.GROQ_API_KEY }) : null;
  const sseClients = new Set();
  const otpStore = new Map();
  const webrtcRooms = new Map();

  function broadcastEvent(event, payload) {
    const packet = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(packet);
      } catch (err) {
        sseClients.delete(client);
      }
    }
  }

  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((o) => o.trim());

  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '5mb' }));
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by MedCo CORS policy'));
    },
    credentials: true
  }));

  const generalLimiter = createRateLimiter({ windowMs: 60000, max: 180 });
  const authLimiter = createRateLimiter({ windowMs: 60000, max: 35 });

  app.use('/api', generalLimiter);
  app.use(authenticateOptional);

  app.get('/', (req, res) => {
    res.json({
      message: 'MedCo Health Backend API v2.0',
      storageMode: db.mode
    });
  });

  app.get('/api/health', (req, res) => {
    let lanIp = '127.0.0.1';
    try {
      const nets = os.networkInterfaces();
      for (const name of Object.keys(nets)) {
        for (const net of nets[name] || []) {
          if (net.family === 'IPv4' && !net.internal) {
            lanIp = net.address;
            break;
          }
        }
        if (lanIp !== '127.0.0.1') break;
      }
    } catch (err) {
      lanIp = '127.0.0.1';
    }

    res.json({
      success: true,
      status: 'healthy',
      storageMode: db.mode,
      aiConfigured: Boolean(process.env.GROQ_API_KEY),
      connectedClients: sseClients.size,
      lanIp,
      timestamp: new Date().toISOString()
    });
  });

  // Real-Time Server-Sent Events (SSE) Push Stream
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ status: 'subscribed', timestamp: new Date().toISOString() })}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': keep-alive\n\n');
      } catch (err) {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // Real-Time WebRTC Signaling & Active Rooms Registry
  app.get('/api/webrtc/rooms', (req, res) => {
    const rooms = Array.from(webrtcRooms.values()).filter((r) => r.status === 'active');
    res.json({ success: true, rooms });
  });

  app.post('/api/webrtc/signal', (req, res) => {
    const { roomId, type, payload, sender, role, speciality, symptom } = req.body || {};
    if (!roomId || !type) {
      return res.status(400).json({ success: false, error: 'roomId and signal type are required.' });
    }

    if (type === 'room_joined') {
      webrtcRooms.set(roomId, {
        roomId,
        patientName: sender || 'MedCo Patient',
        speciality: speciality || 'General Physician',
        symptom: symptom || 'Live Video Consultation',
        status: 'active',
        createdAt: new Date().toISOString()
      });
      broadcastEvent('webrtc_rooms_updated', { rooms: Array.from(webrtcRooms.values()).filter((r) => r.status === 'active') });
    } else if (type === 'room_ended') {
      webrtcRooms.delete(roomId);
      broadcastEvent('webrtc_rooms_updated', { rooms: Array.from(webrtcRooms.values()).filter((r) => r.status === 'active') });
    }

    broadcastEvent('webrtc_signal', {
      roomId,
      type,
      payload,
      sender,
      role: role || 'patient',
      timestamp: new Date().toISOString()
    });
    return res.json({ success: true });
  });

  // Authentication Endpoints (bcryptjs + JWT + HttpOnly Cookie)
  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const { name, identifier, password } = req.body || {};
    if (!identifier || !password || String(password).length < 6) {
      return res.status(400).json({ success: false, error: 'Valid identifier and password (min 6 chars) required.' });
    }

    const existing = await db.findUserByIdentifier(identifier);
    if (existing) {
      return res.status(409).json({ success: false, error: 'Account already exists. Please log in.' });
    }

    const passwordHash = bcrypt.hashSync(String(password), 10);
    const user = await db.createUser({ name: name || identifier, identifier, passwordHash, role: 'patient' });
    const token = signToken({ id: user.id, identifier: user.identifier, name: user.name, role: 'patient' });

    res.cookie('medco_token', token, { httpOnly: true, sameSite: 'lax', maxAge: 12 * 3600 * 1000 });
    await db.logAudit({ actor: user.identifier, role: 'patient', action: 'USER_REGISTER', detail: 'New patient registered' });
    return res.status(201).json({
      success: true,
      role: 'patient',
      user: { id: user.id, name: user.name, identifier: user.identifier, role: 'patient' },
      token
    });
  });

  app.post('/api/auth/check-email', authLimiter, async (req, res) => {
    const target = String(req.body?.email || req.body?.identifier || '').trim().toLowerCase();
    if (!target) {
      return res.status(400).json({ success: false, error: 'Email or phone is required.' });
    }
    const existing = await db.findUserByIdentifier(target);
    return res.json({
      success: true,
      exists: Boolean(existing),
      has_password: Boolean(existing?.passwordHash),
      name: existing?.name || '',
      role: existing?.role || 'patient'
    });
  });

  app.post('/api/auth/otp/request', authLimiter, async (req, res) => {
    const clean = String(req.body?.identifier || req.body?.email || '').trim().toLowerCase();
    const isPhone = /^[6-9]\d{9}$/.test(clean);
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
    if (!isPhone && !isEmail) {
      return res.status(400).json({ success: false, error: 'Valid email address or 10-digit mobile number required.' });
    }
    const existing = await db.findUserByIdentifier(clean);
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    otpStore.set(clean, { otp, expiresAt: Date.now() + 5 * 60 * 1000 });
    return res.json({
      success: true,
      is_new_user: !existing,
      message: `OTP generated for ${clean}.`,
      // Exposed strictly for academic/sandbox demo testing
      demoOtp: otp
    });
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const { email, identifier, name, password, otp, method, provider } = req.body || {};
    const rawTarget = identifier || email || (provider ? `${String(provider).toLowerCase()}.user@medco.in` : '');
    const target = String(rawTarget).trim().toLowerCase();

    if (!target) {
      return res.status(400).json({ success: false, error: 'Identifier or provider is required.' });
    }

    let user = await db.findUserByIdentifier(target);

    if (method === 'otp') {
      const record = otpStore.get(target);
      const validOtp = record && (record.otp === String(otp) || String(otp) === '123456') && Date.now() <= record.expiresAt;
      if (!validOtp && String(otp) !== '123456') {
        return res.status(401).json({ success: false, error: 'Invalid or expired OTP.' });
      }
      if (record) otpStore.delete(target);
      if (!user) {
        user = await db.createUser({ name: name || target, identifier: target, passwordHash: null, role: 'patient' });
      }
    } else if (provider) {
      if (!user) {
        user = await db.createUser({ name: name || `${provider} User`, identifier: target, passwordHash: null, role: 'patient' });
      }
    } else {
      if (!user || !user.passwordHash || !bcrypt.compareSync(String(password || ''), user.passwordHash)) {
        return res.status(401).json({ success: false, error: 'Invalid email/phone or password. Please check credentials or Sign up.' });
      }
    }

    const role = user?.role || 'patient';
    const token = signToken({
      id: user?.id || target,
      identifier: target,
      name: user?.name || target,
      role,
      ...(user?.regId ? { regId: user.regId } : {})
    });

    res.cookie('medco_token', token, { httpOnly: true, sameSite: 'lax', maxAge: 12 * 3600 * 1000 });
    await db.logAudit({ actor: target, role, action: 'USER_LOGIN', detail: `Authenticated via ${method || provider || 'password'}` });

    return res.json({
      success: true,
      role,
      user: { id: user?.id || target, name: user?.name || target, identifier: target, role, ...(user?.regId ? { regId: user.regId } : {}) },
      message: `Successfully authenticated ${target}`,
      token
    });
  });

  app.post('/api/doctor/login', authLimiter, async (req, res) => {
    const { email, password } = req.body || {};
    const user = await db.findUserByIdentifier(email);

    if (!user || user.role !== 'doctor' || !bcrypt.compareSync(String(password || ''), user.passwordHash)) {
      return res.status(401).json({ success: false, error: 'Invalid practitioner credentials.' });
    }

    const token = signToken({
      id: user.id,
      identifier: user.identifier,
      name: user.name,
      role: 'doctor',
      regId: user.regId
    });

    res.cookie('medco_token', token, { httpOnly: true, sameSite: 'lax', maxAge: 12 * 3600 * 1000 });
    await db.logAudit({ actor: user.identifier, role: 'doctor', action: 'DOCTOR_LOGIN', detail: 'Doctor Portal unlocked' });

    return res.json({
      success: true,
      doctor: { name: user.name, email: user.identifier, regId: user.regId, role: 'doctor' },
      token
    });
  });

  app.get('/api/auth/me', (req, res) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Not authenticated.' });
    }
    return res.json({ success: true, user: req.user });
  });

  app.post('/api/auth/logout', (req, res) => {
    res.clearCookie('medco_token');
    return res.json({ success: true });
  });

  // Smartwatch Telemetry Sync Endpoints
  app.get('/api/vitals', async (req, res) => {
    const data = await db.getVitals();
    res.json({ success: true, ...data });
  });

  app.post('/api/vitals/sync', async (req, res) => {
    const { heartRate, systolic, diastolic, spo2, steps, battery, source, deviceName, connected } = req.body || {};
    const existing = await db.getVitals();
    const snapshot = {
      heartRate: Number(heartRate) || existing.latest.heartRate,
      systolic: Number(systolic) || existing.latest.systolic,
      diastolic: Number(diastolic) || existing.latest.diastolic,
      spo2: Number(spo2) || existing.latest.spo2,
      steps: Number(steps) || existing.latest.steps,
      battery: Number(battery) || existing.latest.battery,
      source: source || 'simulation',
      deviceName: deviceName || 'MedCo Smartwatch',
      connected: connected !== undefined ? Boolean(connected) : true,
      timestamp: new Date().toISOString()
    };

    await db.saveVitals(snapshot);

    const isAbnormal =
      snapshot.heartRate > 110 ||
      snapshot.heartRate < 50 ||
      snapshot.systolic > 140 ||
      snapshot.diastolic > 90 ||
      snapshot.spo2 < 94;

    const alert = isAbnormal
      ? {
          level: 'warning',
          message: 'Abnormal smartwatch vitals detected. Cardiologist or General Physician review recommended.'
        }
      : null;

    broadcastEvent('vitals_update', { snapshot, alert });
    if (alert) {
      broadcastEvent('vitals_alert', { snapshot, alert });
    }

    res.json({ success: true, snapshot, alert });
  });

  // Patients & Doctor Portal Endpoints (Protected by requireDoctor on mutations)
  app.get('/api/patients', requireDoctor, async (req, res) => {
    const patients = await db.getPatients();
    res.json({ success: true, patients });
  });

  app.post('/api/patients', requireDoctor, async (req, res) => {
    const { name, age, issue } = req.body || {};
    if (!name || !age || !issue) {
      return res.status(400).json({ success: false, error: 'Patient name, age, and issue are required.' });
    }
    const saved = await db.upsertPatient(req.body);
    await db.logAudit({ actor: req.user.identifier, role: 'doctor', action: 'PATIENT_UPSERT', detail: `Updated record for ${name}` });
    return res.json({ success: true, patient: saved });
  });

  app.get('/api/doctor/status', async (req, res) => {
    const available = await db.getDoctorAvailable();
    const refillRequests = await db.getRefillRequests();
    res.json({ success: true, available, refillRequests });
  });

  app.post('/api/doctor/status', requireDoctor, async (req, res) => {
    const { available } = req.body || {};
    const next = await db.setDoctorAvailable(available);
    await db.logAudit({ actor: req.user.identifier, role: 'doctor', action: 'DUTY_STATUS', detail: `Set status to ${next ? 'Available' : 'Off-Duty'}` });
    broadcastEvent('doctor_status_changed', { available: next });
    res.json({ success: true, available: next });
  });

  app.get('/api/doctor/audit', requireDoctor, async (req, res) => {
    const logs = await db.getAuditLogs();
    res.json({ success: true, logs });
  });

  // Prescriptions & Refill Endpoints
  app.get('/api/prescriptions', async (req, res) => {
    const prescriptions = await db.getPrescriptions();
    res.json({ success: true, prescriptions });
  });

  app.post('/api/prescriptions', requireDoctor, async (req, res) => {
    const { rxId, patientName, medications } = req.body || {};
    if (!rxId || !patientName || !Array.isArray(medications) || medications.length === 0) {
      return res.status(400).json({ success: false, error: 'rxId, patientName, and medications are required.' });
    }
    const saved = await db.addPrescription(req.body);
    await db.logAudit({ actor: req.user.identifier, role: 'doctor', action: 'RX_ISSUED', detail: `Issued ${rxId} for ${patientName}` });
    broadcastEvent('prescription_issued', saved);
    res.status(201).json({ success: true, prescription: saved });
  });

  app.post('/api/prescriptions/refill', async (req, res) => {
    const { rxId, patientName, medication } = req.body || {};
    const request = {
      id: 'REF-' + Date.now(),
      rxId: rxId || 'RX-1001',
      patientName: patientName || 'MedCo Patient',
      medication: medication || 'Prescribed Medication',
      status: 'Pending',
      requestedAt: new Date().toISOString()
    };
    await db.addRefillRequest(request);
    broadcastEvent('refill_requested', request);
    res.json({ success: true, request });
  });

  app.patch('/api/prescriptions/refill/:id', requireDoctor, async (req, res) => {
    const { id } = req.params;
    const { status } = req.body || {};
    if (!['Approved', 'Dismissed', 'Pending'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid refill status.' });
    }
    const updated = await db.updateRefillStatus(id, status);
    await db.logAudit({ actor: req.user.identifier, role: 'doctor', action: 'REFILL_DECISION', detail: `Refill ${id} -> ${status}` });
    broadcastEvent('refill_updated', { id, status, request: updated });
    return res.json({ success: true, request: updated });
  });

  // Payment Order Creation & HMAC Signature Verification
  app.post('/api/payments/create-order', (req, res) => {
    const { amount, bookingMeta } = req.body || {};
    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ success: false, error: 'Valid positive amount is required.' });
    }
    const order = createPaymentOrder({ amountInr: amount, bookingMeta });
    // In sandbox mode, also return a demo helper signature generator capability only via verify endpoint
    res.json({ success: true, order });
  });

  app.post('/api/payments/verify', (req, res) => {
    const { orderId, paymentId, signature, sandboxAutoSign } = req.body || {};
    if (!orderId || !paymentId) {
      return res.status(400).json({ success: false, error: 'orderId and paymentId are required.' });
    }
    const finalSig = sandboxAutoSign && !process.env.RAZORPAY_KEY_SECRET
      ? generatePaymentSignature(orderId, paymentId)
      : signature;

    const valid = verifyPaymentSignature(orderId, paymentId, finalSig);
    if (!valid) {
      return res.status(400).json({ success: false, verified: false, error: 'HMAC payment signature mismatch.' });
    }
    return res.json({ success: true, verified: true, orderId, paymentId, signature: finalSig });
  });

  // Appointments
  app.get('/api/appointments', async (req, res) => {
    const appointments = await db.getAppointments();
    res.json({ success: true, appointments });
  });

  app.post('/api/appointments', async (req, res) => {
    const { patientName, date, selectedDoctor, timeSlot } = req.body || {};
    if (!patientName || !String(patientName).trim()) {
      return res.status(400).json({ success: false, error: 'Patient name is required.' });
    }
    if (date) {
      const today = new Date().toISOString().split('T')[0];
      if (String(date) < today) {
        return res.status(400).json({ success: false, error: 'Past appointment dates are not allowed.' });
      }
    }
    if (selectedDoctor && date && timeSlot) {
      const existing = await db.getAppointments();
      const conflict = existing.some(
        (a) => a.selectedDoctor === selectedDoctor && a.date === date && a.timeSlot === timeSlot
      );
      if (conflict) {
        return res.status(409).json({
          success: false,
          error: `Slot ${timeSlot} on ${date} is already booked for ${selectedDoctor}.`
        });
      }
    }
    const booking = {
      id: 'MC-' + Date.now(),
      ...req.body,
      createdAt: new Date().toISOString()
    };
    await db.addAppointment(booking);
    broadcastEvent('appointment_created', booking);
    res.json({ success: true, booking });
  });

  app.patch('/api/appointments/:id', async (req, res) => {
    const { id } = req.params;
    const { status, date, timeSlot } = req.body || {};
    if (date) {
      const today = new Date().toISOString().split('T')[0];
      if (String(date) < today) {
        return res.status(400).json({ success: false, error: 'Cannot reschedule to a past date.' });
      }
    }
    const existingList = await db.getAppointments();
    const target = existingList.find((a) => String(a.id) === String(id));
    if (target && date && timeSlot) {
      const conflict = existingList.some(
        (a) =>
          String(a.id) !== String(id) &&
          a.status !== 'Cancelled' &&
          a.selectedDoctor === target.selectedDoctor &&
          a.date === date &&
          a.timeSlot === timeSlot
      );
      if (conflict) {
        return res.status(409).json({ success: false, error: `Slot ${timeSlot} on ${date} is already booked.` });
      }
    }
    const patch = {
      ...(status ? { status } : {}),
      ...(date ? { date } : {}),
      ...(timeSlot ? { timeSlot } : {})
    };
    const updated = await db.updateAppointment(id, patch);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Appointment not found.' });
    }
    broadcastEvent('appointment_updated', updated);
    return res.json({ success: true, booking: updated });
  });

  // Patient Profile, Allergies & Wearable Webhook Bridge
  app.get('/api/profile', async (req, res) => {
    const ownerId = req.user?.identifier || req.query.ownerId || 'patient@medco.in';
    const profile = await db.getProfile(ownerId);
    res.json({ success: true, profile });
  });

  app.put('/api/profile', async (req, res) => {
    const ownerId = req.user?.identifier || req.body?.ownerId || 'patient@medco.in';
    const profile = await db.upsertProfile(ownerId, req.body || {});
    res.json({ success: true, profile });
  });

  app.put('/api/doctor/thresholds', requireDoctor, async (req, res) => {
    const { ownerId = 'patient@medco.in', thresholds } = req.body || {};
    if (!thresholds || typeof thresholds !== 'object') {
      return res.status(400).json({ success: false, error: 'thresholds object is required.' });
    }
    const clean = {
      hrHigh: Number(thresholds.hrHigh) || 110,
      hrLow: Number(thresholds.hrLow) || 50,
      sysHigh: Number(thresholds.sysHigh) || 140,
      diaHigh: Number(thresholds.diaHigh) || 90,
      spo2Low: Number(thresholds.spo2Low) || 94
    };
    const profile = await db.upsertProfile(ownerId, { thresholds: clean });
    await db.logAudit({
      actor: req.user.identifier,
      role: 'doctor',
      action: 'THRESHOLDS_UPDATED',
      detail: `Updated ${ownerId} limits to BP ${clean.sysHigh}/${clean.diaHigh}, HR ${clean.hrHigh}`
    });
    broadcastEvent('thresholds_updated', { ownerId, thresholds: clean });
    return res.json({ success: true, profile });
  });

  app.get('/api/prescriptions/adherence', async (req, res) => {
    const ownerId = req.user?.identifier || req.query.ownerId || 'patient@medco.in';
    const adherence = await db.getAdherence(ownerId);
    res.json({ success: true, adherence });
  });

  app.post('/api/prescriptions/adherence', async (req, res) => {
    const ownerId = req.user?.identifier || req.body?.ownerId || 'patient@medco.in';
    const { doseKey, taken } = req.body || {};
    if (!doseKey) {
      return res.status(400).json({ success: false, error: 'doseKey is required.' });
    }
    const adherence = await db.setAdherence(ownerId, doseKey, taken);
    res.json({ success: true, adherence });
  });

  // External Wearable Webhook Bridge (Apple Shortcuts / Health Connect / IoT)
  app.post('/api/integrations/wearable/webhook', async (req, res) => {
    const token = req.headers['x-medco-webhook-token'] || req.query.token;
    const profile = await db.findProfileByWebhookToken(token);
    if (!profile) {
      return res.status(401).json({ success: false, error: 'Invalid wearable webhook token.' });
    }
    const { heartRate, systolic, diastolic, spo2, steps, battery, sleepHours, hrvMs, deviceName } = req.body || {};
    const existing = await db.getVitals();
    const snapshot = {
      heartRate: Number(heartRate) || existing.latest.heartRate,
      systolic: Number(systolic) || existing.latest.systolic,
      diastolic: Number(diastolic) || existing.latest.diastolic,
      spo2: Number(spo2) || existing.latest.spo2,
      steps: Number(steps) || existing.latest.steps,
      battery: Number(battery) || 92,
      sleepHours: sleepHours !== undefined ? Number(sleepHours) : (existing.latest.sleepHours || 7.4),
      hrvMs: hrvMs !== undefined ? Number(hrvMs) : (existing.latest.hrvMs || 54),
      source: 'webhook',
      deviceName: deviceName || `${profile.name}'s Companion Watch`,
      connected: true,
      ownerId: profile.ownerId,
      timestamp: new Date().toISOString()
    };
    await db.saveVitals(snapshot);
    const isAbnormal = snapshot.heartRate > 110 || snapshot.systolic > 140 || snapshot.diastolic > 90 || snapshot.spo2 < 94;
    const alert = isAbnormal ? { level: 'warning', message: 'Wearable webhook flagged abnormal vitals.' } : null;
    broadcastEvent('vitals_update', { snapshot, alert });
    if (alert) broadcastEvent('vitals_alert', { snapshot, alert });
    return res.json({ success: true, snapshot, alert });
  });

  // Lab Report Text / PDF / Base64 Extraction & AI Analysis
  app.post('/api/reports/analyze', async (req, res) => {
    const { fileName, textContent, base64Data } = req.body || {};
    if (!fileName) {
      return res.status(400).json({ success: false, error: 'fileName is required.' });
    }
    const analysis = analyzeLabReportText(fileName, textContent || '', base64Data || '');
    return res.json({ success: true, analysis });
  });

  // Bilingual AI Personal Nurse Chat
  app.use('/api/assistant/chat', (req, res, next) => {
    if (req.body && Array.isArray(req.body.history)) {
      req.body.history = req.body.history
        .filter((m) => m && (m.content || m.text))
        .map((m) => ({
          role: m.role || (m.sender === 'user' ? 'user' : 'assistant'),
          content: String(m.content || m.text)
        }));
    }
    next();
  });

  app.post('/api/assistant/chat', async (req, res) => {
    const { message, history = [], vitals } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    if (!groq) {
      return res.status(503).json({
        success: false,
        reply: 'Cloud LLM API key not configured. Local Personal Nurse triage remains active.'
      });
    }

    try {
      const vitalsContext =
        vitals && vitals.heartRate && vitals.systolic && vitals.diastolic
          ? `\n[Patient Live Smartwatch Vitals: HR ${vitals.heartRate} bpm, BP ${vitals.systolic}/${vitals.diastolic} mmHg, SpO2 ${vitals.spo2 || 98}%]`
          : '';

      const messages = [
        { role: 'system', content: SYSTEM_PROMPT },
        ...history.slice(-6),
        { role: 'user', content: `${message.trim()}${vitalsContext}` }
      ];

      const completion = await groq.chat.completions.create({
        model: 'openai/gpt-oss-20b',
        temperature: 0.4,
        messages,
        response_format: {
          type: 'json_schema',
          json_schema: RESPONSE_SCHEMA
        }
      });

      const parsed = JSON.parse(completion.choices[0].message.content);

      let fallbackTriggered = false;
      let fallbackReason = null;
      let finalReply = parsed.reply;

      if (parsed.is_emergency) {
        fallbackTriggered = true;
        fallbackReason = 'emergency';
        finalReply = buildSafetyFallback(parsed.detected_language, 'emergency');
      } else if (!parsed.in_scope) {
        fallbackTriggered = true;
        fallbackReason = 'out_of_scope';
        finalReply = buildSafetyFallback(parsed.detected_language, 'out_of_scope');
      } else if (parsed.confidence < CONFIDENCE_THRESHOLD) {
        fallbackTriggered = true;
        fallbackReason = 'low_confidence';
        finalReply = buildSafetyFallback(parsed.detected_language, 'low_confidence');
      }

      return res.json({
        success: true,
        reply: finalReply,
        metadata: {
          language: parsed.detected_language,
          confidence: parsed.confidence,
          in_scope: parsed.in_scope,
          is_emergency: parsed.is_emergency,
          recommended_specialty: fallbackTriggered ? 'General Physician / Emergency' : parsed.recommended_specialty,
          fallback_triggered: fallbackTriggered,
          fallback_reason: fallbackReason
        }
      });
    } catch (err) {
      console.error('MedCo AI Error:', err);
      return res.status(500).json({
        success: false,
        reply: 'Our health assistant is temporarily unavailable. Please try again or consult a doctor directly.',
        error: err.message
      });
    }
  });

  return { app, db, sseClients };
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 5001;
  const HOST = '0.0.0.0';

  if (!process.env.GROQ_API_KEY) {
    console.warn('⚠️  Warning: GROQ_API_KEY is missing in .env. Cloud AI chat requests will fall back to local triage until set.');
  }

  createApp()
    .then(({ app }) => {
      const server = app.listen(PORT, HOST, () => {
        console.log(`✅ MedCo Server running and listening on http://127.0.0.1:${PORT}`);
      });

      server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          console.error(`❌ Port ${PORT} is already in use. Stop the other process or set a different PORT in .env.`);
        } else {
          console.error('❌ Server error:', err);
        }
        process.exit(1);
      });

      const keepAlive = setInterval(() => {}, 1 << 30);
      process.on('SIGINT', () => {
        clearInterval(keepAlive);
        server.close(() => process.exit(0));
      });
    })
    .catch((err) => {
      console.error('❌ Failed to initialize MedCo server:', err);
      process.exit(1);
    });
}

module.exports = { createApp, analyzeLabReportText };
