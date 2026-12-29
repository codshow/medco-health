require('dotenv').config();
const os = require('os');
const express = require('express');
const cors = require('cors');
const Groq = require('groq-sdk');
const { DatabaseStore } = require('./db');
const { isValidEmail, getSmtpConfig, dispatchEmail } = require('./mailer');
const { hashPassword, verifyPassword, needsRehash, hasNativeArgon2 } = require('./passwordHasher');
const { sharedCache } = require('./redisCache');
const { logStructured } = require('./logger');
const { parseTraceParent, createSpan, endSpan, getTelemetrySummary } = require('./telemetry');
const { breakers, getAllBreakerStatuses } = require('./circuitBreaker');
const { brotliCompressionMiddleware } = require('./compressionMiddleware');
const { idempotencyMiddleware } = require('./idempotencyMiddleware');
const { jobQueue } = require('./jobQueue');
const { runAutomatedBackup, listBackups } = require('./backupService');
const {
  ADMIN_EMAIL,
  SESSION_IDLE_MINUTES,
  getCookieOptions,
  isCallerPrivileged,
  signToken,
  authenticateOptional,
  requireAuth,
  requireDoctor,
  requireAdmin,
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
  app.set('trust proxy', 1);
  const db = new DatabaseStore();
  await db.init(dbFile);

  const groq = process.env.GROQ_API_KEY ? new Groq({ apiKey: process.env.GROQ_API_KEY }) : null;
  const sseClients = new Set();

  function paginateArray(items = [], query = {}) {
    const safeItems = Array.isArray(items) ? items : [];
    const total = safeItems.length;
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    return {
      items: safeItems.slice(start, start + limit),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    };
  }

  // Schedule non-blocking daily SQLite/JSON automated backups
  if (process.env.MEDCO_DISABLE_AUTO_BACKUP !== '1') {
    const backupTimer = setInterval(() => {
      runAutomatedBackup(db);
    }, 24 * 60 * 60 * 1000);
    backupTimer.unref?.();
  }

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

  const envOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowedOrigins = Array.from(new Set([
    'https://medco-health.vercel.app',
    'https://medco-health-q2p1-woad.vercel.app',
    ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:3000', 'http://127.0.0.1:3000'] : []),
    ...envOrigins
  ]));

  app.use(securityHeadersMiddleware);
  app.use(brotliCompressionMiddleware);
  app.use(express.json({ limit: '5mb' }));
  app.use((req, res, next) => {
    const { traceId, parentSpanId } = parseTraceParent(req.headers.traceparent);
    const span = createSpan(`${req.method} ${req.path}`, {
      traceId,
      parentSpanId,
      attributes: { method: req.method, path: req.path }
    });
    res.setHeader('X-Trace-Id', span.traceId);
    res.setHeader('traceparent', `00-${span.traceId}-${span.spanId}-01`);

    const timeoutMs = Math.max(3000, Number(process.env.API_REQUEST_TIMEOUT_MS) || 15000);
    if (req.path !== '/api/events') {
      res.setTimeout(timeoutMs, () => {
        if (!res.headersSent) {
          res.status(504).json({ success: false, error: 'Request timed out.' });
        }
      });
    }

    res.on('finish', () => {
      const doneSpan = endSpan(span, { status: res.statusCode }, res.statusCode);
      if (process.env.NODE_ENV === 'production' || process.env.MEDCO_LOG_REQUESTS === '1') {
        logStructured('info', 'http_request', {
          traceId: doneSpan.traceId,
          spanId: doneSpan.spanId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: doneSpan.durationMs,
          userRole: req.user?.role || 'guest'
        });
      }
    });
    next();
  });
  app.use(cors({
    origin: (origin, callback) => {
      const isProd = process.env.NODE_ENV === 'production';
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true
  }));

  function resolveScopedOwner(req, requestedOwner) {
    const callerId = String(req.user?.identifier || '').trim().toLowerCase();
    if (isCallerPrivileged(req) && requestedOwner) {
      return String(requestedOwner).trim().toLowerCase();
    }
    return callerId || 'patient@medco.in';
  }

  function isValidPractitionerInvite(code) {
    const configured = String(process.env.DOCTOR_INVITE_CODE || (process.env.NODE_ENV !== 'production' ? 'MEDCO-NMC-2026' : '')).trim();
    if (!configured) return false;
    return String(code || '').trim() === configured;
  }

  const generalLimiter = createRateLimiter({ windowMs: 60000, max: 180, prefix: 'rl_general' });
  const authLimiter = createRateLimiter({ windowMs: 60000, max: 35, prefix: 'rl_auth' });

  app.use('/api', generalLimiter);
  app.use(authenticateOptional);
  app.use('/api', idempotencyMiddleware);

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
      sessionTimeoutMinutes: SESSION_IDLE_MINUTES,
      passwordHashAlgorithm: hasNativeArgon2() ? 'argon2id' : 'scrypt',
      compression: 'br/gzip',
      cache: sharedCache.getStats(),
      telemetry: getTelemetrySummary(),
      circuits: getAllBreakerStatuses(),
      jobQueue: jobQueue.getStats(),
      backups: listBackups(db).length,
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

  // Real-Time WebRTC Signaling & Active Rooms Registry (backed by Redis/sharedCache)
  app.get('/api/webrtc/rooms', async (req, res) => {
    const roomsObj = (await sharedCache.getJson('webrtc:rooms')) || {};
    const rooms = Object.values(roomsObj).filter((r) => r.status === 'active');
    res.json({ success: true, rooms });
  });

  app.post('/api/webrtc/signal', requireAuth, async (req, res) => {
    const { roomId, type, payload, sender, role, speciality, symptom } = req.body || {};
    if (!roomId || !type) {
      return res.status(400).json({ success: false, error: 'roomId and signal type are required.' });
    }

    if (type === 'room_joined' || type === 'room_ended') {
      const roomsObj = (await sharedCache.getJson('webrtc:rooms')) || {};
      if (type === 'room_joined') {
        roomsObj[roomId] = {
          roomId,
          patientName: sender || 'MedCo Patient',
          speciality: speciality || 'General Physician',
          symptom: symptom || 'Live Video Consultation',
          status: 'active',
          createdAt: new Date().toISOString()
        };
      } else {
        delete roomsObj[roomId];
      }
      await sharedCache.setJson('webrtc:rooms', roomsObj, 3600);
      broadcastEvent('webrtc_rooms_updated', { rooms: Object.values(roomsObj).filter((r) => r.status === 'active') });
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
    const { name, identifier, password, role: requestedRole, regId, practitionerCode } = req.body || {};
    if (!identifier || !password || String(password).length < 6) {
      return res.status(400).json({ success: false, error: 'Valid identifier and password (min 6 chars) required.' });
    }

    const existing = await db.findUserByIdentifier(identifier);
    if (existing) {
      return res.status(409).json({ success: false, error: 'Account already exists. Please log in.' });
    }

    const cleanIdentifier = String(identifier).trim().toLowerCase();
    if (requestedRole === 'doctor' && !isValidPractitionerInvite(practitionerCode)) {
      return res.status(403).json({
        success: false,
        error: 'Practitioner invite code required to register as a Doctor. Register as a Patient or ask Owner Admin to approve your account.'
      });
    }
    const resolvedRole = cleanIdentifier === ADMIN_EMAIL
      ? 'admin'
      : requestedRole === 'doctor'
      ? 'doctor'
      : 'patient';
    const resolvedRegId = resolvedRole === 'doctor' ? (regId || 'NMC-IND-48291') : null;
    const passwordHash = hashPassword(password);
    const user = await db.createUser({
      name: name || identifier,
      identifier: cleanIdentifier,
      passwordHash,
      role: resolvedRole,
      regId: resolvedRegId
    });
    const token = signToken({
      id: user.id,
      identifier: user.identifier,
      name: user.name,
      role: resolvedRole,
      ...(resolvedRegId ? { regId: resolvedRegId } : {})
    });

    res.cookie('medco_token', token, getCookieOptions(req));
    await db.logAudit({ actor: user.identifier, role: resolvedRole, action: 'USER_REGISTER', detail: `New ${resolvedRole} registered` });
    dispatchEmail({
      to: user.identifier,
      subject: 'Welcome to MedCo Healthcare — Account Verified',
      eventType: 'USER_REGISTER',
      title: 'Welcome to MedCo Smart Healthcare',
      preheader: `Registered as ${user.name}`,
      bodyLines: [
        `Hello ${user.name}, your MedCo clinical portal account is active.`,
        'You will automatically receive email alerts for sign-ins, appointment confirmations, payment receipts, prescriptions, and smartwatch safety alerts.'
      ],
      highlights: [
        { label: 'Account Email', value: user.identifier },
        { label: 'Portal Role', value: resolvedRole === 'doctor' ? 'Doctor / Practitioner' : 'Patient' },
        { label: 'Registered At', value: new Date().toLocaleString('en-IN') }
      ],
      db,
      broadcastEvent
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      is_new_user: true,
      role: resolvedRole,
      user: {
        id: user.id,
        name: user.name,
        identifier: user.identifier,
        role: resolvedRole,
        ...(resolvedRegId ? { regId: resolvedRegId } : {})
      },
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
      role: target === ADMIN_EMAIL ? 'admin' : (existing?.role || 'patient')
    });
  });

  app.post('/api/auth/otp/request', authLimiter, async (req, res) => {
    const clean = String(req.body?.identifier || req.body?.email || '').trim().toLowerCase();
    const isPhone = /^[6-9]\d{9}$/.test(clean);
    const isEmail = isValidEmail(clean);
    if (!isPhone && !isEmail) {
      return res.status(400).json({ success: false, error: 'Valid email address or 10-digit mobile number required.' });
    }
    const existing = await db.findUserByIdentifier(clean);
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    await sharedCache.setJson(`otp:${clean}`, { otp, expiresAt: Date.now() + 5 * 60 * 1000 }, 300);

    let otpMailRecord = null;
    if (isEmail) {
      otpMailRecord = await dispatchEmail({
        to: clean,
        subject: `MedCo Login Verification OTP: ${otp}`,
        eventType: 'OTP_REQUEST',
        title: 'Your 6-Digit MedCo Login Code',
        preheader: 'Valid for 5 minutes',
        otpCode: otp,
        bodyLines: [
          'Use the 6-digit one-time verification code below to sign in securely to your MedCo account.'
        ],
        highlights: [
          { label: 'One-Time Code', value: otp },
          { label: 'Account', value: clean },
          { label: 'Expires In', value: '5 minutes' }
        ],
        db,
        broadcastEvent
      }).catch(() => null);
    }

    const isProd = process.env.NODE_ENV === 'production';
    const emailDelivered = Boolean(isEmail && otpMailRecord?.status === 'sent');
    return res.json({
      success: true,
      is_new_user: !existing,
      emailDelivered,
      message: emailDelivered
        ? `6-digit verification code sent to ${clean}.`
        : `OTP generated for ${clean}.`,
      ...(isProd ? {} : { demoOtp: otp })
    });
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const { email, identifier, name, password, otp, method, provider, googleAccessToken, role: requestedRole, practitionerCode } = req.body || {};
    const isProd = process.env.NODE_ENV === 'production';
    const rawTarget = identifier || email || (provider ? `${String(provider).toLowerCase()}.user@medco.in` : '');
    let target = String(rawTarget).trim().toLowerCase();

    if (!target) {
      return res.status(400).json({ success: false, error: 'Identifier or provider is required.' });
    }

    if (requestedRole === 'admin' && target !== ADMIN_EMAIL) {
      return res.status(403).json({
        success: false,
        error: `Restricted: Admin Console access is locked strictly to ${ADMIN_EMAIL}.`
      });
    }

    let verifiedSocialName = name;
    if (provider === 'Google') {
      if (googleAccessToken) {
        try {
          const gProfile = await breakers.googleOAuth.exec(async () => {
            const gRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${googleAccessToken}` },
              signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined
            });
            const data = await gRes.json();
            if (!gRes.ok || !data?.email) {
              throw new Error('Invalid or expired Google OAuth access token.');
            }
            return data;
          });
          target = String(gProfile.email).trim().toLowerCase();
          verifiedSocialName = gProfile.name || verifiedSocialName || target.split('@')[0];
        } catch (err) {
          return res.status(401).json({ success: false, error: err?.message || 'Could not verify Google OAuth token with Google.' });
        }
      } else if (isProd) {
        return res.status(401).json({ success: false, error: 'Google OAuth verification token is required in production.' });
      }
    }

    let user = await db.findUserByIdentifier(target);
    const isNewUser = !user;
    const hasInviteCode = isValidPractitionerInvite(practitionerCode);
    const isVerifiedDoctorAccount = Boolean(user && user.role === 'doctor') || target === 'doctor@medco.in';
    if (requestedRole === 'doctor' && target !== ADMIN_EMAIL && !isVerifiedDoctorAccount && !hasInviteCode) {
      return res.status(403).json({
        success: false,
        error: 'Doctor Portal requires verified practitioner credentials, clinic invite code, or Owner Admin approval.'
      });
    }

    const resolvedSeedRole = target === ADMIN_EMAIL
      ? 'admin'
      : requestedRole === 'doctor' && (isVerifiedDoctorAccount || hasInviteCode)
      ? 'doctor'
      : 'patient';
    const resolvedRegId = resolvedSeedRole === 'doctor' ? 'NMC-IND-48291' : null;

    if (method === 'otp') {
      const record = await sharedCache.getJson(`otp:${target}`);
      const allowDemoOtp = !isProd && String(otp) === '123456';
      const validOtp = (record && record.otp === String(otp) && Date.now() <= record.expiresAt) || allowDemoOtp;
      if (!validOtp) {
        return res.status(401).json({ success: false, error: 'Invalid or expired OTP.' });
      }
      if (record) await sharedCache.del(`otp:${target}`);
      if (!user) {
        user = await db.createUser({ name: verifiedSocialName || target, identifier: target, passwordHash: null, role: resolvedSeedRole, regId: resolvedRegId });
      } else if (requestedRole === 'doctor' && target !== ADMIN_EMAIL && (hasInviteCode || target === 'doctor@medco.in') && user.role !== 'doctor') {
        user = (await db.updateUserRole(target, 'doctor', user.regId || 'NMC-IND-48291')) || user;
      }
    } else if (provider) {
      if (!user) {
        user = await db.createUser({ name: verifiedSocialName || `${provider} User`, identifier: target, passwordHash: null, role: resolvedSeedRole, regId: resolvedRegId });
      } else if (requestedRole === 'doctor' && target !== ADMIN_EMAIL && (hasInviteCode || target === 'doctor@medco.in') && user.role !== 'doctor') {
        user = (await db.updateUserRole(target, 'doctor', user.regId || 'NMC-IND-48291')) || user;
      }
    } else {
      if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ success: false, error: 'Invalid email/phone or password. Please check credentials or Sign up.' });
      }
      if (needsRehash(user.passwordHash)) {
        await db.updateUserPasswordHash(target, hashPassword(password));
      }
      if (requestedRole === 'doctor' && target !== ADMIN_EMAIL && hasInviteCode && user.role !== 'doctor') {
        user = (await db.updateUserRole(target, 'doctor', user.regId || 'NMC-IND-48291')) || user;
      }
    }

    const role = target === ADMIN_EMAIL ? 'admin' : (user?.role || 'patient');
    const token = signToken({
      id: user?.id || target,
      identifier: target,
      name: user?.name || name || target,
      role,
      ...(user?.regId ? { regId: user.regId } : {})
    });

    res.cookie('medco_token', token, getCookieOptions(req));
    await db.logAudit({ actor: target, role, action: 'USER_LOGIN', detail: `Authenticated via ${method || provider || 'password'}` });

    dispatchEmail({
      to: target,
      subject: `MedCo Login Alert — Signed in as ${user?.name || name || target}`,
      eventType: 'USER_LOGIN',
      title: 'Security Login Notification',
      preheader: `Role: ${role.toUpperCase()}`,
      bodyLines: [
        `Hello ${user?.name || name || target}, a new sign-in to your MedCo account just completed.`,
        'If this was you, no action is required. You will continue receiving clinical receipts and vitals notifications at this email.'
      ],
      highlights: [
        { label: 'Signed In Email', value: target },
        { label: 'Method', value: method || provider || 'Password' },
        { label: 'Role', value: role.toUpperCase() },
        { label: 'Timestamp', value: new Date().toLocaleString('en-IN') }
      ],
      db,
      broadcastEvent
    }).catch(() => {});

    return res.json({
      success: true,
      is_new_user: Boolean(isNewUser),
      role,
      user: { id: user?.id || target, name: user?.name || name || target, identifier: target, role, ...(user?.regId ? { regId: user.regId } : {}) },
      message: `Successfully authenticated ${target}`,
      token
    });
  });

  app.post('/api/admin/login', authLimiter, async (req, res) => {
    const cleanEmail = String(req.body?.email || req.body?.identifier || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (cleanEmail !== ADMIN_EMAIL) {
      return res.status(403).json({
        success: false,
        error: `Access denied. Owner Admin Portal is restricted solely to ${ADMIN_EMAIL}.`
      });
    }

    const user = await db.findUserByIdentifier(cleanEmail);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ success: false, error: 'Invalid Owner Admin password.' });
    }
    if (needsRehash(user.passwordHash)) {
      await db.updateUserPasswordHash(cleanEmail, hashPassword(password));
    }

    const token = signToken({
      id: user.id,
      identifier: cleanEmail,
      name: user.name || 'Owner Admin',
      role: 'admin'
    });

    res.cookie('medco_token', token, getCookieOptions(req));
    await db.logAudit({ actor: cleanEmail, role: 'admin', action: 'ADMIN_LOGIN', detail: 'Owner Admin Portal unlocked' });

    dispatchEmail({
      to: cleanEmail,
      subject: 'MedCo Owner Admin Portal Accessed',
      eventType: 'ADMIN_LOGIN',
      title: 'Owner Admin Console Signed In',
      preheader: 'Elevated Governance Access',
      bodyLines: ['Your Owner Admin console was unlocked on MedCo Healthcare.'],
      highlights: [
        { label: 'Admin Email', value: cleanEmail },
        { label: 'Time', value: new Date().toLocaleString('en-IN') }
      ],
      db,
      broadcastEvent
    }).catch(() => {});

    return res.json({
      success: true,
      role: 'admin',
      admin: { id: user.id, name: user.name, email: cleanEmail, role: 'admin' },
      token
    });
  });

  app.post('/api/doctor/login', authLimiter, async (req, res) => {
    const cleanEmail = String(req.body?.email || req.body?.identifier || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    let user = await db.findUserByIdentifier(cleanEmail);

    const demoDocPassword = process.env.DOCTOR_PASSWORD || 'MedCo@2026';
    if (cleanEmail === 'doctor@medco.in' && password === demoDocPassword) {
      if (!user) {
        user = await db.createUser({
          name: 'Dr. Sharma',
          identifier: 'doctor@medco.in',
          passwordHash: hashPassword(demoDocPassword),
          role: 'doctor',
          regId: 'NMC-IND-48291'
        });
      } else if (user.role !== 'doctor') {
        user = (await db.updateUserRole('doctor@medco.in', 'doctor', 'NMC-IND-48291')) || user;
      }
    } else if (!user || user.role !== 'doctor' || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ success: false, error: 'Invalid practitioner credentials.' });
    }
    if (user?.passwordHash && needsRehash(user.passwordHash)) {
      await db.updateUserPasswordHash(cleanEmail, hashPassword(password));
    }

    const token = signToken({
      id: user.id,
      identifier: user.identifier,
      name: user.name,
      role: 'doctor',
      regId: user.regId
    });

    res.cookie('medco_token', token, getCookieOptions(req));
    await db.logAudit({ actor: user.identifier, role: 'doctor', action: 'DOCTOR_LOGIN', detail: 'Doctor Portal unlocked' });

    dispatchEmail({
      to: user.identifier,
      subject: `MedCo Practitioner Sign-In (${user.name})`,
      eventType: 'DOCTOR_LOGIN',
      title: 'Practitioner Portal Unlocked',
      preheader: `Reg ID: ${user.regId || 'NMC Verified'}`,
      bodyLines: [`Hello ${user.name}, your Doctor Portal session is now active.`],
      highlights: [
        { label: 'Practitioner', value: user.name },
        { label: 'Email', value: user.identifier },
        { label: 'Signed In At', value: new Date().toLocaleString('en-IN') }
      ],
      db,
      broadcastEvent
    }).catch(() => {});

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
    return res.json({ success: true, user: req.user, sessionTimeoutMinutes: SESSION_IDLE_MINUTES });
  });

  app.post('/api/auth/refresh', requireAuth, (req, res) => {
    const token = signToken({
      id: req.user.id,
      identifier: req.user.identifier,
      name: req.user.name,
      role: req.user.role,
      ...(req.user.regId ? { regId: req.user.regId } : {})
    });
    res.cookie('medco_token', token, getCookieOptions(req));
    return res.json({ success: true, token, sessionTimeoutMinutes: SESSION_IDLE_MINUTES });
  });

  app.post('/api/auth/logout', (req, res) => {
    res.clearCookie('medco_token', { ...getCookieOptions(req), maxAge: 0 });
    return res.json({ success: true });
  });

  // Smartwatch Telemetry Sync Endpoints
  app.get('/api/vitals', requireAuth, async (req, res) => {
    const cached = await sharedCache.getJson('vitals:latest');
    if (cached) return res.json({ success: true, ...cached });
    const data = await db.getVitals();
    await sharedCache.setJson('vitals:latest', data, 10);
    return res.json({ success: true, ...data });
  });

  app.post('/api/vitals/sync', requireAuth, async (req, res) => {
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
    await sharedCache.del('vitals:latest');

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
      const recipient = req.user?.identifier || req.body?.email;
      if (isValidEmail(recipient)) {
        const lastSent = Number(await sharedCache.getJson(`vitals_mail:${recipient}`)) || 0;
        const now = Date.now();
        if (now - lastSent > 5 * 60 * 1000) {
          await sharedCache.setJson(`vitals_mail:${recipient}`, now, 300);
          dispatchEmail({
            to: recipient,
            subject: 'MedCo Smartwatch Alert: Abnormal Vitals Reading',
            eventType: 'VITALS_ALERT',
            title: 'Abnormal Smartwatch Telemetry Detected',
            preheader: snapshot.deviceName,
            bodyLines: [
              `Your watch recorded elevated telemetry: HR ${snapshot.heartRate} bpm, BP ${snapshot.systolic}/${snapshot.diastolic} mmHg, SpO2 ${snapshot.spo2}%. Rest and consult a physician if symptoms persist.`
            ],
            highlights: [
              { label: 'Heart Rate', value: `${snapshot.heartRate} bpm` },
              { label: 'Blood Pressure', value: `${snapshot.systolic}/${snapshot.diastolic} mmHg` },
              { label: 'SpO2', value: `${snapshot.spo2}%` }
            ],
            db,
            broadcastEvent
          }).catch(() => {});
        }
      }
    }

    res.json({ success: true, snapshot, alert });
  });

  // Patients & Doctor Portal Endpoints (Protected by requireDoctor on mutations)
  app.get('/api/patients', requireDoctor, async (req, res) => {
    const patients = await db.getPatients();
    const { items, pagination } = paginateArray(patients, req.query);
    res.json({ success: true, patients: items, pagination });
  });

  app.post('/api/patients', requireDoctor, async (req, res) => {
    const { name, age, issue } = req.body || {};
    if (!name || !age || !issue) {
      return res.status(400).json({ success: false, error: 'Patient name, age, and issue are required.' });
    }
    const saved = await db.upsertPatient(req.body);
    await db.logAudit({ actor: req.user.identifier, role: 'doctor', action: 'PATIENT_UPSERT', detail: `Updated record for ${name}` });
    dispatchEmail({
      to: req.body?.email || ADMIN_EMAIL,
      subject: `MedCo Patient Record Updated: ${name}`,
      eventType: 'PATIENT_UPSERT',
      title: `Patient Record Saved (${name})`,
      preheader: `Updated by ${req.user.name || req.user.identifier}`,
      bodyLines: [`Clinical record for ${name} (Age ${age}) was created/updated in Doctor Portal.`],
      highlights: [
        { label: 'Patient', value: name },
        { label: 'Primary Concern', value: issue }
      ],
      db,
      broadcastEvent
    }).catch(() => {});
    return res.json({ success: true, patient: saved });
  });

  app.get('/api/doctor/status', async (req, res) => {
    const cached = await sharedCache.getJson('doctor:status');
    if (cached) return res.json({ success: true, ...cached });
    const [available, refillRequests] = await Promise.all([db.getDoctorAvailable(), db.getRefillRequests()]);
    const payload = { available, refillRequests };
    await sharedCache.setJson('doctor:status', payload, 15);
    return res.json({ success: true, ...payload });
  });

  app.post('/api/doctor/status', requireDoctor, async (req, res) => {
    const { available } = req.body || {};
    const next = await db.setDoctorAvailable(available);
    await sharedCache.del('doctor:status');
    await db.logAudit({ actor: req.user.identifier, role: 'doctor', action: 'DUTY_STATUS', detail: `Set status to ${next ? 'Available' : 'Off-Duty'}` });
    broadcastEvent('doctor_status_changed', { available: next });
    dispatchEmail({
      to: req.user.identifier,
      subject: `MedCo Doctor Duty Status: ${next ? 'Available' : 'Off-Duty'}`,
      eventType: 'DUTY_STATUS',
      title: 'Practitioner Duty Status Updated',
      preheader: req.user.name || req.user.identifier,
      bodyLines: [`${req.user.name || req.user.identifier} updated practice duty availability to ${next ? 'Available' : 'Off-Duty'}.`],
      highlights: [{ label: 'Status', value: next ? 'Available' : 'Off-Duty' }],
      db,
      broadcastEvent
    }).catch(() => {});
    res.json({ success: true, available: next });
  });

  app.get('/api/doctor/audit', requireDoctor, async (req, res) => {
    const logs = await db.getAuditLogs();
    res.json({ success: true, logs });
  });

  // Prescriptions & Refill Endpoints
  app.get('/api/prescriptions', async (req, res) => {
    if (!req.user?.identifier) {
      return res.json({ success: true, prescriptions: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1, hasNext: false, hasPrev: false } });
    }
    let allRx = await sharedCache.getJson('rx:all');
    if (!allRx) {
      allRx = await db.getPrescriptions();
      await sharedCache.setJson('rx:all', allRx, 20);
    }
    const list = isCallerPrivileged(req)
      ? allRx
      : allRx.filter((rx) => {
          const callerEmail = String(req.user.identifier || '').trim().toLowerCase();
          const callerName = String(req.user.name || '').trim().toLowerCase();
          const rxEmail = String(rx.patientEmail || rx.email || '').trim().toLowerCase();
          const rxPatient = String(rx.patientName || '').trim().toLowerCase();
          return (rxEmail && rxEmail === callerEmail) || (!rxEmail && callerName && rxPatient === callerName);
        });
    const { items, pagination } = paginateArray(list, req.query);
    return res.json({ success: true, prescriptions: items, pagination });
  });

  app.post('/api/prescriptions', requireDoctor, async (req, res) => {
    const { rxId, patientName, medications } = req.body || {};
    if (!rxId || !patientName || !Array.isArray(medications) || medications.length === 0) {
      return res.status(400).json({ success: false, error: 'rxId, patientName, and medications are required.' });
    }
    const saved = await db.addPrescription(req.body);
    await sharedCache.del('rx:all');
    await db.logAudit({ actor: req.user.identifier, role: 'doctor', action: 'RX_ISSUED', detail: `Issued ${rxId} for ${patientName}` });
    broadcastEvent('prescription_issued', saved);
    const rxRecipient = req.body?.patientEmail || req.body?.email || (isValidEmail(patientName) ? patientName : 'patient@medco.in');
    dispatchEmail({
      to: rxRecipient,
      subject: `MedCo Digital Prescription Issued (${rxId})`,
      eventType: 'RX_ISSUED',
      title: `New Official Digital Prescription (${rxId})`,
      preheader: `Prescribed by ${req.body?.doctorName || 'MedCo Practitioner'}`,
      bodyLines: [
        `A verified digital prescription has been issued for ${patientName}. Download the signed PDF copy inside My Records & Rx.`
      ],
      highlights: [
        { label: 'Prescription ID', value: rxId },
        { label: 'Diagnosis', value: req.body?.diagnosis || 'Clinical Consultation' },
        { label: 'Medications', value: medications.map((m) => m.name).join(', ') }
      ],
      db,
      broadcastEvent
    }).catch(() => {});
    res.status(201).json({ success: true, prescription: saved });
  });

  app.post('/api/prescriptions/refill', requireAuth, async (req, res) => {
    const { rxId, patientName, medication, email } = req.body || {};
    const request = {
      id: 'REF-' + Date.now(),
      rxId: rxId || 'RX-1001',
      patientName: patientName || req.user?.name || 'MedCo Patient',
      email: isCallerPrivileged(req) ? (email || req.user?.identifier) : req.user.identifier,
      medication: medication || 'Prescribed Medication',
      status: 'Pending',
      requestedAt: new Date().toISOString()
    };
    await db.addRefillRequest(request);
    broadcastEvent('refill_requested', request);
    const refillTarget = isValidEmail(request.email) ? request.email : ADMIN_EMAIL;
    dispatchEmail({
      to: refillTarget,
      subject: `MedCo Refill Request Received (${request.rxId})`,
      eventType: 'REFILL_REQUESTED',
      title: 'Medication Refill Request Submitted',
      preheader: request.rxId,
      bodyLines: [`Refill request for ${request.medication} by ${request.patientName} has been routed to the Doctor Portal.`],
      highlights: [
        { label: 'Request ID', value: request.id },
        { label: 'Medication', value: request.medication },
        { label: 'Status', value: 'Pending Doctor Review' }
      ],
      db,
      broadcastEvent
    }).catch(() => {});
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
    const decisionTarget = isValidEmail(updated?.email) ? updated.email : ADMIN_EMAIL;
    dispatchEmail({
      to: decisionTarget,
      subject: `MedCo Refill Update: ${status} (${updated?.rxId || id})`,
      eventType: 'REFILL_UPDATED',
      title: `Prescription Refill ${status}`,
      preheader: updated?.rxId || id,
      bodyLines: [`Your practitioner marked refill request ${id} (${updated?.medication || 'Medication'}) as ${status}.`],
      highlights: [
        { label: 'Rx ID', value: updated?.rxId || id },
        { label: 'Decision', value: status }
      ],
      db,
      broadcastEvent
    }).catch(() => {});
    return res.json({ success: true, request: updated });
  });

  // Payment Portal Ledger, Order Creation & HMAC Signature Verification
  app.get('/api/payments', async (req, res) => {
    const isPrivileged = req.user?.role === 'doctor' || (req.user?.role === 'admin' && String(req.user?.identifier || '').toLowerCase() === ADMIN_EMAIL);
    if (!req.user?.identifier && !isPrivileged) {
      return res.json({ success: true, payments: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1, hasNext: false, hasPrev: false } });
    }
    const filterEmail = isPrivileged ? null : req.user.identifier;
    const payments = await db.getPayments(filterEmail);
    const { items, pagination } = paginateArray(payments, req.query);
    return res.json({ success: true, payments: items, pagination });
  });

  app.post('/api/payments/create-order', requireAuth, (req, res) => {
    const { amount, bookingMeta } = req.body || {};
    const isPmjay = Boolean(bookingMeta?.pmjayClaim) && Number(amount) === 0;
    if (!isPmjay && (!amount || Number(amount) <= 0)) {
      return res.status(400).json({ success: false, error: 'Valid positive amount is required.' });
    }
    const order = createPaymentOrder({ amountInr: isPmjay ? 0 : amount, bookingMeta });
    res.json({ success: true, order });
  });

  app.post('/api/ayushman/verify', requireAuth, async (req, res) => {
    const { abhaNumber = '', abhaAddress = '', pmjayCardId = '', beneficiaryName = 'MedCo Patient' } = req.body || {};
    const digits = String(abhaNumber || '').replace(/\D/g, '');
    const cleanCard = String(pmjayCardId || '').trim().toUpperCase();
    if (digits.length > 0 && digits.length !== 14) {
      return res.status(400).json({ success: false, error: 'ABHA Number must be 14 digits (XX-XXXX-XXXX-XXXX).' });
    }
    if (!digits && cleanCard.length < 6) {
      return res.status(400).json({ success: false, error: 'Enter a 14-digit ABHA Number or PM-JAY Family/Card ID (min 6 chars).' });
    }
    const formattedAbha = digits.length === 14
      ? `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6, 10)}-${digits.slice(10, 14)}`
      : '';
    const finalCardId = cleanCard || (formattedAbha ? `PMJAY-${digits.slice(-6)}` : '');
    const userTarget = isValidEmail(req.user?.identifier) ? req.user.identifier : ADMIN_EMAIL;
    dispatchEmail({
      to: userTarget,
      subject: `Ayushman Bharat ABHA Linked (${formattedAbha || finalCardId})`,
      eventType: 'AYUSHMAN_VERIFIED',
      title: 'Ayushman Bharat PM-JAY & ABHA Verified',
      preheader: '₹5,00,000 Annual Cashless Cover Ready',
      bodyLines: [`Beneficiary ${beneficiaryName} linked Ayushman Bharat credentials on MedCo.`],
      highlights: [
        ...(formattedAbha ? [{ label: 'ABHA Number', value: formattedAbha }] : []),
        ...(abhaAddress ? [{ label: 'ABHA Address', value: String(abhaAddress).trim().toLowerCase() }] : []),
        ...(finalCardId ? [{ label: 'PM-JAY Card ID', value: finalCardId }] : [])
      ],
      db,
      broadcastEvent
    }).catch(() => {});
    return res.json({
      success: true,
      verified: true,
      scheme: 'Ayushman Bharat PM-JAY (₹5,00,000 Annual Family Cover)',
      mode: 'ABDM Academic Sandbox',
      beneficiaryName,
      abhaNumber: formattedAbha,
      abhaAddress: String(abhaAddress || '').trim().toLowerCase(),
      pmjayCardId: finalCardId,
      eligible: true,
      coverLimitInr: 500000
    });
  });

  app.post('/api/payments/verify', requireAuth, async (req, res) => {
    const {
      orderId,
      paymentId,
      signature,
      sandboxAutoSign,
      amount,
      description,
      category,
      method,
      patientName,
      email,
      bookingId
    } = req.body || {};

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

    const payerEmail = String(email || req.user?.identifier || '').trim().toLowerCase();
    const isPmjay = String(method || '').toLowerCase() === 'pmjay';
    const numericAmount = isPmjay ? 0 : (Number(amount) || 399);
    const numericBase = Math.max(numericAmount, Number(req.body?.baseAmount) || numericAmount);
    const numericDiscount = Math.max(0, Number(req.body?.discountAmount) || (isPmjay ? numericBase : Math.max(0, numericBase - numericAmount)));
    const paymentRecord = {
      id: `PAYREC-${Date.now()}`,
      invoiceNo: `INV-MC-${Math.floor(100000 + Math.random() * 900000)}`,
      orderId,
      paymentId,
      signature: finalSig,
      patientName: patientName || req.user?.name || 'MedCo Patient',
      email: payerEmail || 'patient@medco.in',
      description: description || 'Clinical Consultation & Platform Checkout',
      category: category || 'Consultation',
      amount: numericAmount,
      baseAmount: numericBase,
      discountAmount: numericDiscount,
      promoCode: req.body?.promoCode || null,
      method: String(method || 'upi').toUpperCase(),
      paymentDetail: req.body?.paymentDetail || String(method || 'upi').toUpperCase(),
      pmjayCardId: req.body?.pmjayCardId || null,
      abhaNumber: req.body?.abhaNumber || null,
      serviceNotes: req.body?.serviceNotes || '',
      bookingDetails: req.body?.bookingDetails || null,
      status: isPmjay ? 'PM-JAY Cashless Approved' : 'Paid',
      bookingId: bookingId ? String(bookingId) : null,
      createdAt: new Date().toISOString()
    };

    await db.addPayment(paymentRecord);
    await db.logAudit({
      actor: payerEmail || 'guest',
      role: req.user?.role || 'patient',
      action: 'PAYMENT_VERIFIED',
      detail: `${paymentRecord.invoiceNo} • ₹${numericAmount} (${paymentRecord.method})`
    });
    broadcastEvent('payment_verified', paymentRecord);

    const targetEmail = isValidEmail(payerEmail) ? payerEmail : ADMIN_EMAIL;
    dispatchEmail({
      to: targetEmail,
      subject: isPmjay
        ? `Ayushman PM-JAY Cashless Approved (${orderId}) — ${paymentRecord.invoiceNo}`
        : `Order Confirmed (${orderId}) — MedCo Receipt ${paymentRecord.invoiceNo} (₹${numericAmount})`,
      eventType: 'PAYMENT_VERIFIED',
      title: isPmjay ? 'Ayushman Bharat PM-JAY Cashless Claim Approved' : 'Official Payment Receipt & Order Confirmed',
      preheader: `Invoice ${paymentRecord.invoiceNo} • ${orderId}`,
      bodyLines: [
        isPmjay
          ? `Hello ${paymentRecord.patientName}, your Ayushman Bharat PM-JAY cashless claim (${req.body?.pmjayCardId || 'Verified Card'}) for ${paymentRecord.description} was approved with ₹0 patient co-pay. Your official PDF receipt is attached.`
          : `Thank you ${paymentRecord.patientName}. Your HMAC-verified payment of ₹${numericAmount} is confirmed. Your official PDF receipt is attached.`
      ],
      highlights: [
        { label: 'Invoice Number', value: paymentRecord.invoiceNo },
        { label: 'Service', value: paymentRecord.description },
        { label: isPmjay ? 'Patient Co-Pay' : 'Amount Paid', value: isPmjay ? '₹0 (PM-JAY Cashless)' : `₹${numericAmount}` },
        { label: 'Payment Method', value: paymentRecord.paymentDetail || paymentRecord.method },
        ...(req.body?.pmjayCardId ? [{ label: 'PM-JAY / ABHA ID', value: String(req.body.pmjayCardId) }] : []),
        { label: 'Order / Txn ID', value: `${orderId} / ${paymentId}` }
      ],
      receiptData: paymentRecord,
      db,
      broadcastEvent
    }).catch(() => {});

    return res.json({
      success: true,
      verified: true,
      orderId,
      paymentId,
      signature: finalSig,
      emailedTo: [...new Set([targetEmail, ADMIN_EMAIL])],
      payment: paymentRecord
    });
  });

  // Appointments (per-user privacy isolation; full list for doctor/owner admin)
  app.get('/api/appointments', async (req, res) => {
    const all = await db.getAppointments();
    const isPrivileged = req.user?.role === 'doctor' || (req.user?.role === 'admin' && String(req.user?.identifier || '').toLowerCase() === ADMIN_EMAIL);
    if (isPrivileged) {
      const { items, pagination } = paginateArray(all, req.query);
      return res.json({ success: true, appointments: items, pagination });
    }
    if (!req.user?.identifier) {
      return res.json({ success: true, appointments: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1, hasNext: false, hasPrev: false } });
    }
    const callerId = String(req.user.identifier).trim().toLowerCase();
    const scoped = all.filter(
      (a) =>
        String(a.ownerEmail || '').trim().toLowerCase() === callerId ||
        String(a.contact || '').trim().toLowerCase() === callerId
    );
    const { items, pagination } = paginateArray(scoped, req.query);
    return res.json({ success: true, appointments: items, pagination });
  });

  app.post('/api/appointments', requireAuth, async (req, res) => {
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
    const explicitOwner = isValidEmail(req.body?.ownerEmail) ? String(req.body.ownerEmail).trim().toLowerCase() : null;
    const contactEmail = isValidEmail(req.body?.contact) ? String(req.body.contact).trim().toLowerCase() : null;
    const userEmail = isValidEmail(req.user?.identifier) ? String(req.user.identifier).trim().toLowerCase() : null;
    const resolvedOwnerEmail = isCallerPrivileged(req) ? (explicitOwner || contactEmail || userEmail || null) : (userEmail || contactEmail || null);

    const booking = {
      id: 'MC-' + Date.now(),
      ...req.body,
      ownerEmail: resolvedOwnerEmail,
      createdAt: new Date().toISOString()
    };
    await db.addAppointment(booking);
    broadcastEvent('appointment_created', booking);

    const notifyTo = resolvedOwnerEmail || ADMIN_EMAIL;
    dispatchEmail({
      to: notifyTo,
      subject: `MedCo Appointment Confirmed: ${booking.selectedDoctor || 'Specialist'} on ${booking.date || 'Upcoming'}`,
      eventType: 'APPOINTMENT_CREATED',
      title: 'Appointment Confirmed',
      preheader: `Ref #${booking.id}`,
      bodyLines: [
        `Hello ${booking.patientName}, your consultation with ${booking.selectedDoctor || 'a MedCo specialist'} is confirmed.`
      ],
      highlights: [
        { label: 'Booking Ref', value: `#${booking.id}` },
        { label: 'Doctor', value: `${booking.selectedDoctor || 'MedCo Specialist'} (${booking.speciality || 'General'})` },
        { label: 'Date & Slot', value: `${booking.date || 'Today'} | ${booking.timeSlot || 'Instant'}` },
        { label: 'Mode', value: booking.visitMode || booking.type || 'Telehealth' },
        ...(booking.contact ? [{ label: 'Contact', value: String(booking.contact) }] : [])
      ],
      db,
      broadcastEvent
    }).catch(() => {});

    res.json({ success: true, booking });
  });

  app.patch('/api/appointments/:id', requireAuth, async (req, res) => {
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
    if (!target) {
      return res.status(404).json({ success: false, error: 'Appointment not found.' });
    }
    const callerId = String(req.user?.identifier || '').trim().toLowerCase();
    const ownsAppt =
      String(target.ownerEmail || '').trim().toLowerCase() === callerId ||
      String(target.contact || '').trim().toLowerCase() === callerId;
    if (!isCallerPrivileged(req) && !ownsAppt) {
      return res.status(403).json({ success: false, error: 'Not authorized to modify this appointment.' });
    }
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

    const notifyTo = isValidEmail(updated.ownerEmail)
      ? updated.ownerEmail
      : (isValidEmail(updated.contact) ? updated.contact : (isValidEmail(req.user?.identifier) ? req.user.identifier : ADMIN_EMAIL));
    dispatchEmail({
      to: notifyTo,
      subject: `MedCo Appointment ${updated.status}: #${updated.id}`,
      eventType: 'APPOINTMENT_UPDATED',
      title: `Appointment ${updated.status}`,
      preheader: `${updated.selectedDoctor || 'MedCo Consultation'}`,
      bodyLines: [`Your appointment status has been updated to ${updated.status}.`],
      highlights: [
        { label: 'Booking Ref', value: `#${updated.id}` },
        { label: 'Schedule', value: `${updated.date || '-'} | ${updated.timeSlot || '-'}` },
        { label: 'Status', value: updated.status }
      ],
      db,
      broadcastEvent
    }).catch(() => {});

    return res.json({ success: true, booking: updated });
  });

  // User Notification Outbox & Admin Governance Endpoints
  app.get('/api/emails', requireAuth, async (req, res) => {
    const isAdmin = req.user?.role === 'admin' && String(req.user?.identifier || '').toLowerCase() === ADMIN_EMAIL;
    const filterTo = isAdmin ? null : req.user.identifier;
    const emails = await db.getEmailLogs(filterTo);
    const { items, pagination } = paginateArray(emails, req.query);
    const smtp = getSmtpConfig();
    res.json({
      success: true,
      smtpConfigured: smtp.configured,
      smtpHost: smtp.host || null,
      emails: items,
      pagination
    });
  });

  app.get('/api/admin/overview', requireAdmin, async (req, res) => {
    const [users, patients, appointments, payments, prescriptions, refillRequests, emailLogs, auditLogs] = await Promise.all([
      db.getAllUsers(),
      db.getPatients(),
      db.getAppointments(),
      db.getPayments(null),
      db.getPrescriptions(),
      db.getRefillRequests(),
      db.getEmailLogs(null),
      db.getAuditLogs()
    ]);
    const totalRevenueInr = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const smtp = getSmtpConfig();
    res.json({
      success: true,
      storageMode: db.mode,
      adminEmail: ADMIN_EMAIL,
      smtpConfigured: smtp.configured,
      smtpUser: smtp.user || null,
      telemetry: getTelemetrySummary(),
      cache: sharedCache.getStats(),
      circuits: getAllBreakerStatuses(),
      jobQueue: jobQueue.getStats(),
      backups: listBackups(db),
      stats: {
        totalUsers: users.length,
        totalPatients: patients.length,
        totalAppointments: appointments.length,
        totalPayments: payments.length,
        totalRevenueInr,
        totalEmails: emailLogs.length,
        pendingRefills: refillRequests.filter((r) => r.status === 'Pending').length
      },
      users,
      payments,
      appointments,
      prescriptions,
      refillRequests,
      emailLogs,
      auditLogs
    });
  });

  app.post('/api/admin/backup', requireAdmin, async (req, res) => {
    const result = runAutomatedBackup(db);
    await db.logAudit({
      actor: req.user.identifier,
      role: 'admin',
      action: 'DATABASE_BACKUP',
      detail: result.ok ? `Created ${result.fileName} (${result.sizeBytes} bytes)` : `Failed: ${result.error}`
    });
    if (!result.ok) {
      return res.status(500).json({ success: false, error: result.error });
    }
    return res.json({ success: true, backup: result, backups: listBackups(db) });
  });

  app.post('/api/admin/doctors/verify', requireAdmin, async (req, res) => {
    const { identifier, action = 'approve', regId = 'NMC-IND-48291' } = req.body || {};
    const cleanId = String(identifier || '').trim().toLowerCase();
    if (!cleanId || cleanId === ADMIN_EMAIL) {
      return res.status(400).json({ success: false, error: 'Provide a valid non-admin user identifier.' });
    }
    const existing = await db.findUserByIdentifier(cleanId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'User account not found.' });
    }
    const nextRole = action === 'revoke' ? 'patient' : 'doctor';
    const updated = await db.updateUserRole(cleanId, nextRole, nextRole === 'doctor' ? regId : null);
    await db.logAudit({
      actor: req.user.identifier,
      role: 'admin',
      action: nextRole === 'doctor' ? 'DOCTOR_VERIFIED' : 'DOCTOR_REVOKED',
      detail: `${cleanId} -> ${nextRole}${nextRole === 'doctor' ? ` (${regId})` : ''}`
    });
    return res.json({ success: true, user: updated });
  });

  app.post('/api/admin/email/broadcast', requireAdmin, async (req, res) => {
    const { recipient = 'all', subject, message } = req.body || {};
    if (!subject || !message) {
      return res.status(400).json({ success: false, error: 'subject and message are required.' });
    }

    let targets = [];
    if (String(recipient).trim().toLowerCase() === 'all') {
      const users = await db.getAllUsers();
      targets = [...new Set(users.map((u) => u.identifier).filter(isValidEmail))];
    } else if (isValidEmail(recipient)) {
      targets = [String(recipient).trim().toLowerCase()];
    } else {
      return res.status(400).json({ success: false, error: 'Provide a valid recipient email or "all".' });
    }

    const dispatched = [];
    for (const emailAddr of targets) {
      const rec = await dispatchEmail({
        to: emailAddr,
        subject: String(subject).trim(),
        eventType: 'ADMIN_UPDATE',
        title: String(subject).trim(),
        preheader: `Official Notice from MedCo Admin (${ADMIN_EMAIL})`,
        bodyLines: [String(message).trim()],
        highlights: [
          { label: 'Sent By', value: ADMIN_EMAIL },
          { label: 'Date', value: new Date().toLocaleString('en-IN') }
        ],
        db,
        broadcastEvent
      });
      if (rec) dispatched.push(rec);
    }

    await db.logAudit({
      actor: req.user.identifier,
      role: 'admin',
      action: 'ADMIN_EMAIL_BROADCAST',
      detail: `Dispatched "${subject}" to ${dispatched.length} recipient(s)`
    });

    return res.json({ success: true, sentCount: dispatched.length, emails: dispatched });
  });

  // Get in Touch / Support Contact Inquiry (dual email to user & admin)
  app.post('/api/contact', async (req, res) => {
    const { name, email, phone = '', topic = 'General Support', message } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanMessage = String(message || '').trim();
    if (!cleanName || !isValidEmail(cleanEmail) || !cleanMessage) {
      return res.status(400).json({ success: false, error: 'Name, valid email address, and message are required.' });
    }
    const ticketId = `INQ-${Date.now().toString().slice(-6)}`;
    await db.logAudit({
      actor: cleanEmail,
      role: req.user?.role || 'guest',
      action: 'CONTACT_INQUIRY',
      detail: `${ticketId} • ${topic} from ${cleanName}`
    });
    const record = await dispatchEmail({
      to: cleanEmail,
      subject: `MedCo Get in Touch (${ticketId}) — ${topic}`,
      eventType: 'GET_IN_TOUCH',
      title: `Support Inquiry Received (${ticketId})`,
      preheader: `${topic} • ${cleanName}`,
      bodyLines: [
        `Thank you ${cleanName} for contacting MedCo Healthcare. Our team has received your inquiry and sent a copy to the administrator.`,
        `Message: "${cleanMessage}"`
      ],
      highlights: [
        { label: 'Ticket ID', value: ticketId },
        { label: 'Topic', value: topic },
        { label: 'Name', value: cleanName },
        { label: 'Email', value: cleanEmail },
        ...(phone ? [{ label: 'Phone', value: String(phone) }] : [])
      ],
      db,
      broadcastEvent
    });
    return res.status(201).json({
      success: true,
      ticketId,
      emailedTo: [...new Set([cleanEmail, ADMIN_EMAIL])],
      email: record
    });
  });

  // Unified Dual-Email Update Trigger (sends to both user email and owner kumarishav1456@gmail.com)
  app.post('/api/notifications/update', requireAuth, async (req, res) => {
    const { userEmail, subject, eventType = 'CLINICAL_UPDATE', title, summary, highlights = [], receiptData = null } = req.body || {};
    const cleanUser = String(isCallerPrivileged(req) ? (userEmail || req.user?.identifier || '') : (req.user?.identifier || userEmail || '')).trim().toLowerCase();
    const cleanSubject = String(subject || '').trim();
    if (!cleanSubject) {
      return res.status(400).json({ success: false, error: 'subject is required.' });
    }
    const target = isValidEmail(cleanUser) ? cleanUser : ADMIN_EMAIL;
    const record = await dispatchEmail({
      to: target,
      subject: cleanSubject,
      eventType,
      title: title || cleanSubject,
      preheader: `Dual Notification • ${eventType}`,
      bodyLines: [summary || cleanSubject],
      highlights: Array.isArray(highlights) ? highlights : [],
      receiptData,
      db,
      broadcastEvent
    });
    return res.json({
      success: true,
      emailedTo: [...new Set([target, ADMIN_EMAIL])],
      email: record
    });
  });

  // Patient Profile, Allergies & Wearable Webhook Bridge
  app.get('/api/profile', requireAuth, async (req, res) => {
    const ownerId = resolveScopedOwner(req, req.query.ownerId);
    const profile = await db.getProfile(ownerId);
    res.json({ success: true, profile });
  });

  app.put('/api/profile', requireAuth, async (req, res) => {
    const ownerId = resolveScopedOwner(req, req.body?.ownerId);
    const profile = await db.upsertProfile(ownerId, req.body || {});
    dispatchEmail({
      to: isValidEmail(ownerId) ? ownerId : ADMIN_EMAIL,
      subject: `MedCo Clinical Profile Updated (${profile.name || ownerId})`,
      eventType: 'PROFILE_UPDATED',
      title: 'Patient Profile & Safety Allergies Updated',
      preheader: ownerId,
      bodyLines: [`Allergies & clinical preferences were updated for ${profile.name || ownerId}.`],
      highlights: [
        { label: 'Blood Group', value: profile.bloodGroup || 'O+' },
        { label: 'Allergies', value: Array.isArray(profile.allergies) && profile.allergies.length > 0 ? profile.allergies.join(', ') : 'None listed' }
      ],
      db,
      broadcastEvent
    }).catch(() => {});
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
    dispatchEmail({
      to: isValidEmail(ownerId) ? ownerId : ADMIN_EMAIL,
      subject: `MedCo Vitals Safety Limits Updated (${ownerId})`,
      eventType: 'THRESHOLDS_UPDATED',
      title: 'Clinical Telemetry Thresholds Updated',
      preheader: req.user.name || req.user.identifier,
      bodyLines: [`Practitioner updated alert limits to BP ${clean.sysHigh}/${clean.diaHigh} mmHg, HR ${clean.hrHigh} bpm, SpO2 < ${clean.spo2Low}%.`],
      highlights: [
        { label: 'Target Patient', value: ownerId },
        { label: 'BP Limit', value: `${clean.sysHigh}/${clean.diaHigh} mmHg` },
        { label: 'HR Limit', value: `${clean.hrHigh} bpm` }
      ],
      db,
      broadcastEvent
    }).catch(() => {});
    return res.json({ success: true, profile });
  });

  app.get('/api/prescriptions/adherence', requireAuth, async (req, res) => {
    const ownerId = resolveScopedOwner(req, req.query.ownerId);
    const adherence = await db.getAdherence(ownerId);
    res.json({ success: true, adherence });
  });

  app.post('/api/prescriptions/adherence', requireAuth, async (req, res) => {
    const ownerId = resolveScopedOwner(req, req.body?.ownerId);
    const { doseKey, taken } = req.body || {};
    if (!doseKey) {
      return res.status(400).json({ success: false, error: 'doseKey is required.' });
    }
    const adherence = await db.setAdherence(ownerId, doseKey, taken);
    res.json({ success: true, adherence });
  });

  // External Wearable Webhook Bridge (Apple Shortcuts / Health Connect / IoT)
  app.all('/api/integrations/wearable/webhook', async (req, res) => {
    const token = req.headers['x-medco-webhook-token'] || req.query.token || req.body?.token;
    const profile = await db.findProfileByWebhookToken(token);
    if (!profile) {
      return res.status(401).json({ success: false, error: 'Invalid wearable webhook token.' });
    }
    const input = { ...(req.query || {}), ...(req.body || {}) };
    const rawHr = input.heartRate ?? input.hr ?? input.bpm;
    const rawSys = input.systolic ?? input.sys;
    const rawDia = input.diastolic ?? input.dia;
    const rawSpo2 = input.spo2 ?? input.oxygen;
    const rawSteps = input.steps;
    const existing = await db.getVitals();
    const snapshot = {
      heartRate: rawHr !== undefined && rawHr !== '' ? Number(rawHr) : existing.latest.heartRate,
      systolic: rawSys !== undefined && rawSys !== '' ? Number(rawSys) : existing.latest.systolic,
      diastolic: rawDia !== undefined && rawDia !== '' ? Number(rawDia) : existing.latest.diastolic,
      spo2: rawSpo2 !== undefined && rawSpo2 !== '' ? Number(rawSpo2) : existing.latest.spo2,
      steps: rawSteps !== undefined && rawSteps !== '' ? Number(rawSteps) : existing.latest.steps,
      battery: input.battery !== undefined ? Number(input.battery) : 92,
      sleepHours: input.sleepHours !== undefined ? Number(input.sleepHours) : (existing.latest.sleepHours || 7.4),
      hrvMs: input.hrvMs !== undefined ? Number(input.hrvMs) : (existing.latest.hrvMs || 54),
      source: 'webhook',
      deviceName: input.deviceName || `${profile.name}'s Companion Watch`,
      connected: true,
      ownerId: profile.ownerId,
      timestamp: new Date().toISOString()
    };
    await db.saveVitals(snapshot);
    const isAbnormal = snapshot.heartRate > 110 || snapshot.systolic > 140 || snapshot.diastolic > 90 || snapshot.spo2 < 94;
    const alert = isAbnormal ? { level: 'warning', message: 'Wearable webhook flagged abnormal vitals.' } : null;
    broadcastEvent('vitals_update', { snapshot, alert });
    if (alert) {
      broadcastEvent('vitals_alert', { snapshot, alert });
      if (isValidEmail(profile.ownerId)) {
        dispatchEmail({
          to: profile.ownerId,
          subject: `MedCo Smartwatch Alert: Abnormal Vitals Detected`,
          eventType: 'VITALS_ALERT',
          title: 'Smartwatch Clinical Anomaly Alert',
          preheader: snapshot.deviceName,
          bodyLines: [
            `Your wearable telemetry crossed clinical safety thresholds (HR ${snapshot.heartRate} bpm, BP ${snapshot.systolic}/${snapshot.diastolic} mmHg, SpO2 ${snapshot.spo2}%). Please rest and consult a MedCo specialist.`
          ],
          highlights: [
            { label: 'Heart Rate', value: `${snapshot.heartRate} bpm` },
            { label: 'Blood Pressure', value: `${snapshot.systolic}/${snapshot.diastolic} mmHg` },
            { label: 'SpO2', value: `${snapshot.spo2}%` }
          ],
          db,
          broadcastEvent
        }).catch(() => {});
      }
    }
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

      const completion = await breakers.groqAI.exec(() =>
        groq.chat.completions.create({
          model: 'openai/gpt-oss-20b',
          temperature: 0.4,
          messages,
          response_format: {
            type: 'json_schema',
            json_schema: RESPONSE_SCHEMA
          }
        })
      );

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

  // Batch UI Translation Endpoint (Groq LLM JSON translator + Google fallback)
  app.post('/api/translate', async (req, res) => {
    const { language, texts } = req.body || {};
    if (!language || !Array.isArray(texts) || texts.length === 0) {
      return res.status(400).json({ success: false, error: 'language and texts array required.' });
    }
    const batch = texts.slice(0, 40).map((t) => String(t || ''));

    if (groq) {
      try {
        const completion = await breakers.groqAI.exec(() =>
          groq.chat.completions.create({
            model: 'openai/gpt-oss-20b',
            temperature: 0.1,
            messages: [
              {
                role: 'system',
                content: `Translate each UI string from English into language code "${language}". Return a JSON object {"translations": [...] } with the exact same number of strings in the exact same order. Keep clinical symbols (BLE, SpO2, BP, HR, Rx, ECG, SOS, MedCo, mmHg, bpm) intact.`
              },
              { role: 'user', content: JSON.stringify({ texts: batch }) }
            ],
            response_format: { type: 'json_object' }
          })
        );
        const parsed = JSON.parse(completion.choices[0].message.content || '{}');
        if (Array.isArray(parsed.translations) && parsed.translations.length === batch.length) {
          return res.json({ success: true, translations: parsed.translations });
        }
      } catch (err) {
        // Fall through to Google Translate single/batch fallback
      }
    }

    try {
      const joined = batch.join('\n||||\n');
      const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(language)}&dt=t&q=${encodeURIComponent(joined)}`;
      const gRes = await fetch(gUrl);
      if (gRes.ok) {
        const gData = await gRes.json();
        const combined = (Array.isArray(gData?.[0]) ? gData[0].map((seg) => seg[0]).join('') : '');
        const split = combined.split(/\s*\|\|\|\|\s*/);
        if (split.length === batch.length) {
          return res.json({ success: true, translations: split });
        }
      }
    } catch (err) {
      // Return originals gracefully
    }

    return res.json({ success: true, translations: batch });
  });

  // Cross-browser Voice Dictation Transcription (Groq Whisper fallback for Brave/Safari/Firefox)
  app.post('/api/transcribe', generalLimiter, async (req, res) => {
    const { audioBase64, mimeType = 'audio/webm' } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ success: false, error: 'Audio recording payload is required.' });
    }
    if (!groq) {
      return res.status(503).json({ success: false, error: 'Voice transcription service not configured (missing GROQ_API_KEY).' });
    }
    try {
      const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
      const audioBuffer = Buffer.from(cleanBase64, 'base64');
      if (!audioBuffer.length || audioBuffer.length < 200) {
        return res.status(400).json({ success: false, error: 'Recorded audio is empty. Please speak clearly into the mic.' });
      }
      const normalizedMime = String(mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
      const extMap = {
        'audio/mp4': 'mp4',
        'audio/m4a': 'm4a',
        'audio/ogg': 'ogg',
        'audio/wav': 'wav',
        'audio/mpeg': 'mp3',
        'audio/webm': 'webm'
      };
      const ext = extMap[normalizedMime] || 'webm';
      const uploadFile = await Groq.toFile(audioBuffer, `symptom-voice.${ext}`, { type: normalizedMime || 'audio/webm' });
      const transcription = await groq.audio.transcriptions.create({
        file: uploadFile,
        model: 'whisper-large-v3-turbo',
        prompt: 'Patient describing medical symptoms in English or Hinglish such as sar dard, pet mein dard, acidity, bukhar, headache, eye irritation.'
      });
      return res.json({ success: true, text: String(transcription?.text || '').trim() });
    } catch (err) {
      return res.status(500).json({ success: false, error: err?.message || 'Could not transcribe voice input.' });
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
      const shutdown = () => {
        clearInterval(keepAlive);
        server.close(() => process.exit(0));
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('❌ Failed to initialize MedCo server:', err);
      process.exit(1);
    });
}

module.exports = { createApp, analyzeLabReportText };
