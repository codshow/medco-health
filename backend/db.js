const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { hashPassword } = require('./passwordHasher');

let DatabaseSync = null;
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch (err) {
  DatabaseSync = null;
}

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'medco.db');
const LEGACY_JSON_FILE = path.join(DATA_DIR, 'medco-db.json');

// Mongoose Schemas (used when MONGO_URI is configured)
const userSchema = new mongoose.Schema({
  id: String,
  name: String,
  identifier: { type: String, unique: true, required: true },
  passwordHash: String,
  role: { type: String, enum: ['patient', 'doctor', 'admin'], default: 'patient' },
  regId: String,
  available: { type: Boolean, default: true },
  createdAt: { type: String, default: () => new Date().toISOString() }
});

const patientSchema = new mongoose.Schema({
  id: Number,
  name: String,
  age: Number,
  gender: String,
  issue: String,
  currentIssue: String,
  history: String,
  vitals: Object,
  updatedAt: { type: Date, default: Date.now }
});

const vitalsSchema = new mongoose.Schema({
  heartRate: Number,
  systolic: Number,
  diastolic: Number,
  spo2: Number,
  steps: Number,
  battery: Number,
  sleepHours: Number,
  hrvMs: Number,
  source: String,
  deviceName: String,
  connected: Boolean,
  ownerId: String,
  timestamp: String
});

const prescriptionSchema = new mongoose.Schema({
  rxId: { type: String, unique: true },
  date: String,
  patientName: String,
  age: Number,
  gender: String,
  doctorName: String,
  specialty: String,
  regId: String,
  diagnosis: String,
  medications: Array,
  notes: String,
  vitalsSnapshot: Object,
  createdAt: { type: Date, default: Date.now }
});

const refillSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  rxId: String,
  patientName: String,
  email: String,
  medication: String,
  status: { type: String, default: 'Pending' },
  requestedAt: String
});

const appointmentSchema = new mongoose.Schema({
  id: String,
  patientName: String,
  age: String,
  gender: String,
  speciality: String,
  selectedDoctor: String,
  visitMode: String,
  date: String,
  timeSlot: String,
  contact: String,
  fee: Number,
  paymentId: String,
  orderId: String,
  status: String,
  ownerEmail: String,
  createdAt: String
});

const auditSchema = new mongoose.Schema({
  actor: String,
  role: String,
  action: String,
  detail: String,
  timestamp: { type: String, default: () => new Date().toISOString() }
});

const paymentSchema = new mongoose.Schema({
  id: String,
  invoiceNo: String,
  orderId: String,
  paymentId: String,
  signature: String,
  patientName: String,
  email: String,
  description: String,
  category: String,
  amount: Number,
  method: String,
  status: { type: String, default: 'Paid' },
  bookingId: String,
  createdAt: String
});

const emailLogSchema = new mongoose.Schema({
  id: String,
  to: String,
  subject: String,
  eventType: String,
  summary: String,
  highlights: Array,
  status: String,
  messageId: String,
  provider: String,
  error: String,
  timestamp: String
});

const profileSchema = new mongoose.Schema({
  ownerId: { type: String, unique: true, required: true },
  name: String,
  age: Number,
  gender: String,
  bloodGroup: String,
  allergies: Array,
  emergencyContact: String,
  webhookToken: String,
  thresholds: Object
});

const adherenceSchema = new mongoose.Schema({
  ownerId: { type: String, unique: true, required: true },
  logs: { type: Object, default: {} }
});

const settingSchema = new mongoose.Schema({
  key: { type: String, unique: true, required: true },
  value: mongoose.Schema.Types.Mixed
});

const Models = {
  User: mongoose.models.User || mongoose.model('User', userSchema),
  Patient: mongoose.models.Patient || mongoose.model('Patient', patientSchema),
  Vitals: mongoose.models.Vitals || mongoose.model('Vitals', vitalsSchema),
  Prescription: mongoose.models.Prescription || mongoose.model('Prescription', prescriptionSchema),
  Refill: mongoose.models.Refill || mongoose.model('Refill', refillSchema),
  Appointment: mongoose.models.Appointment || mongoose.model('Appointment', appointmentSchema),
  Audit: mongoose.models.Audit || mongoose.model('Audit', auditSchema),
  Payment: mongoose.models.Payment || mongoose.model('Payment', paymentSchema),
  EmailLog: mongoose.models.EmailLog || mongoose.model('EmailLog', emailLogSchema),
  Profile: mongoose.models.Profile || mongoose.model('Profile', profileSchema),
  Adherence: mongoose.models.Adherence || mongoose.model('Adherence', adherenceSchema),
  Setting: mongoose.models.Setting || mongoose.model('Setting', settingSchema)
};

function safeJsonParse(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch (err) {
    return fallback;
  }
}

function createDefaultSeed() {
  const doctorHash = hashPassword(process.env.DOCTOR_PASSWORD || 'MedCo@2026');
  const demoPatientHash = hashPassword('Patient@2026');
  const adminEmail = (process.env.ADMIN_EMAIL || 'kumarishav1456@gmail.com').trim().toLowerCase();
  const adminHash = hashPassword(process.env.ADMIN_PASSWORD || 'MedCoAdmin@2026');
  return {
    doctorAvailable: true,
    users: [
      {
        id: 'admin-owner',
        name: 'Rishav Kumar (Owner Admin)',
        identifier: adminEmail,
        passwordHash: adminHash,
        role: 'admin',
        createdAt: new Date().toISOString()
      },
      {
        id: 'doc-sharma',
        name: 'Dr. Sharma',
        identifier: 'doctor@medco.in',
        passwordHash: doctorHash,
        role: 'doctor',
        regId: 'NMC-IND-48291',
        createdAt: new Date().toISOString()
      },
      {
        id: 'pat-rahul',
        name: 'Rahul Sharma',
        identifier: 'patient@medco.in',
        passwordHash: demoPatientHash,
        role: 'patient',
        createdAt: new Date().toISOString()
      }
    ],
    patients: [
      {
        id: 1,
        name: 'Rahul Sharma',
        age: 28,
        gender: 'Male',
        issue: 'Severe Headache',
        currentIssue: 'Migraine attack since morning',
        history: 'No major history',
        vitals: { heartRate: 78, systolic: 124, diastolic: 82, spo2: 98 }
      },
      {
        id: 2,
        name: 'Priya Sen',
        age: 34,
        gender: 'Female',
        issue: 'Skin Rash',
        currentIssue: 'Allergic reaction on arms',
        history: 'Mild asthma',
        vitals: { heartRate: 74, systolic: 116, diastolic: 74, spo2: 99 }
      }
    ],
    latestVitals: {
      heartRate: 72,
      systolic: 120,
      diastolic: 78,
      spo2: 98,
      steps: 4280,
      battery: 86,
      source: 'simulation',
      connected: false,
      deviceName: 'MedCo Watch Sync',
      timestamp: new Date().toISOString()
    },
    vitalsHistory: [],
    prescriptions: [
      {
        rxId: 'RX-2026-1042',
        date: new Date().toLocaleDateString('en-IN'),
        patientName: 'Rahul Sharma',
        age: 28,
        gender: 'Male',
        doctorName: 'Dr. Shailesh Singla',
        specialty: 'General Physician',
        regId: 'NMC-IND-48291',
        diagnosis: 'Acute Tension Headache & Mild Fatigue',
        medications: [
          { name: 'Tab. Paracetamol (Plain OTC)', schedule: '1 tablet SOS after meal', duration: '3 Days' },
          { name: 'Electrolyte Hydration Sachet', schedule: '1 sachet in 1L water daily', duration: '5 Days' }
        ],
        notes: 'Rest in a dark room, limit screen glare, and keep monitoring smartwatch BP & HR.',
        vitalsSnapshot: { bp: '120/78 mmHg', hr: '72 bpm', spo2: '98%' }
      }
    ],
    refillRequests: [],
    appointments: [],
    payments: [],
    emailLogs: [],
    auditLogs: [],
    profiles: {
      'patient@medco.in': {
        ownerId: 'patient@medco.in',
        name: 'Rahul Sharma',
        age: 28,
        gender: 'Male',
        bloodGroup: 'O+',
        allergies: ['Sulfa'],
        emergencyContact: '9876543210',
        webhookToken: 'medco_wk_demo_rahul_2026',
        thresholds: {
          hrHigh: 110,
          hrLow: 50,
          sysHigh: 140,
          diaHigh: 90,
          spo2Low: 94
        }
      }
    },
    adherenceLogs: {}
  };
}

class DatabaseStore {
  constructor() {
    this.mode = 'sqlite';
    this.dbFile = DB_FILE;
    this.sqlite = null;
    this.data = null;
  }

  async init(customFile) {
    if (process.env.MONGO_URI && !customFile) {
      try {
        await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 3500 });
        this.mode = 'mongodb';
        await this.seedMongoIfEmpty();
        console.log('✅ Connected to MongoDB via Mongoose');
        return;
      } catch (err) {
        console.warn('⚠️  MongoDB unavailable, falling back to SQLite database:', err.message);
      }
    }

    if (customFile) {
      this.dbFile = String(customFile).endsWith('.json')
        ? String(customFile).replace(/\.json$/i, '.db')
        : String(customFile);
    }

    if (DatabaseSync) {
      this.mode = 'sqlite';
      const dir = path.dirname(this.dbFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      this.sqlite = new DatabaseSync(this.dbFile);
      this.sqlite.exec('PRAGMA journal_mode = WAL;');
      this.createSqliteTables();
      this.seedOrMigrateSqlite(!customFile);
      return;
    }

    // Legacy JSON fallback only if node:sqlite is unavailable
    this.mode = 'json';
    const jsonPath = customFile || LEGACY_JSON_FILE;
    const dir = path.dirname(jsonPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.dbFile = jsonPath;
    if (fs.existsSync(jsonPath)) {
      try {
        this.data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      } catch (err) {
        this.data = createDefaultSeed();
        this.persistJson();
      }
    } else {
      this.data = createDefaultSeed();
      this.persistJson();
    }
  }

  createSqliteTables() {
    this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT,
        identifier TEXT UNIQUE NOT NULL,
        password_hash TEXT,
        role TEXT NOT NULL DEFAULT 'patient',
        reg_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS patients (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        age INTEGER,
        gender TEXT,
        issue TEXT,
        current_issue TEXT,
        history TEXT,
        vitals_json TEXT,
        updated_at TEXT
      );

      CREATE TABLE IF NOT EXISTS vitals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        heart_rate REAL,
        systolic REAL,
        diastolic REAL,
        spo2 REAL,
        steps INTEGER,
        battery INTEGER,
        sleep_hours REAL,
        hrv_ms REAL,
        source TEXT,
        device_name TEXT,
        connected INTEGER DEFAULT 0,
        owner_id TEXT,
        timestamp TEXT
      );

      CREATE TABLE IF NOT EXISTS prescriptions (
        rx_id TEXT PRIMARY KEY,
        date TEXT,
        patient_name TEXT,
        age INTEGER,
        gender TEXT,
        doctor_name TEXT,
        specialty TEXT,
        reg_id TEXT,
        diagnosis TEXT,
        medications_json TEXT,
        notes TEXT,
        vitals_snapshot_json TEXT,
        created_at TEXT
      );

      CREATE TABLE IF NOT EXISTS refill_requests (
        id TEXT PRIMARY KEY,
        rx_id TEXT,
        patient_name TEXT,
        email TEXT,
        medication TEXT,
        status TEXT DEFAULT 'Pending',
        requested_at TEXT
      );

      CREATE TABLE IF NOT EXISTS appointments (
        id TEXT PRIMARY KEY,
        patient_name TEXT,
        age TEXT,
        gender TEXT,
        speciality TEXT,
        selected_doctor TEXT,
        visit_mode TEXT,
        date TEXT,
        time_slot TEXT,
        contact TEXT,
        fee REAL,
        payment_id TEXT,
        order_id TEXT,
        status TEXT,
        owner_email TEXT,
        payload_json TEXT,
        created_at TEXT
      );

      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        invoice_no TEXT,
        order_id TEXT,
        payment_id TEXT,
        signature TEXT,
        patient_name TEXT,
        email TEXT,
        description TEXT,
        category TEXT,
        amount REAL,
        method TEXT,
        status TEXT DEFAULT 'Paid',
        booking_id TEXT,
        created_at TEXT
      );

      CREATE TABLE IF NOT EXISTS email_logs (
        id TEXT PRIMARY KEY,
        to_email TEXT,
        subject TEXT,
        event_type TEXT,
        summary TEXT,
        highlights_json TEXT,
        status TEXT,
        message_id TEXT,
        provider TEXT,
        error TEXT,
        timestamp TEXT
      );

      CREATE TABLE IF NOT EXISTS profiles (
        owner_id TEXT PRIMARY KEY,
        name TEXT,
        age INTEGER,
        gender TEXT,
        blood_group TEXT,
        allergies_json TEXT,
        emergency_contact TEXT,
        webhook_token TEXT,
        thresholds_json TEXT,
        updated_at TEXT
      );

      CREATE TABLE IF NOT EXISTS adherence_logs (
        owner_id TEXT NOT NULL,
        dose_key TEXT NOT NULL,
        taken INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT,
        PRIMARY KEY (owner_id, dose_key)
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor TEXT,
        role TEXT,
        action TEXT,
        detail TEXT,
        timestamp TEXT
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_appointments_owner_email ON appointments(owner_email);
      CREATE INDEX IF NOT EXISTS idx_payments_email ON payments(email);
      CREATE INDEX IF NOT EXISTS idx_email_logs_to ON email_logs(to_email);
      CREATE INDEX IF NOT EXISTS idx_vitals_ts ON vitals(timestamp);
    `);
  }

  seedOrMigrateSqlite(allowLegacyJsonImport) {
    const countRow = this.sqlite.prepare('SELECT COUNT(*) AS cnt FROM users').get();
    let seed = createDefaultSeed();

    if (countRow.cnt === 0) {
      if (allowLegacyJsonImport && fs.existsSync(LEGACY_JSON_FILE)) {
        try {
          const legacy = JSON.parse(fs.readFileSync(LEGACY_JSON_FILE, 'utf8'));
          seed = { ...seed, ...legacy };
        } catch (err) {
          // Use clean seed
        }
      }

      const insUser = this.sqlite.prepare(
        'INSERT OR IGNORE INTO users (id, name, identifier, password_hash, role, reg_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      for (const u of seed.users || []) {
        insUser.run(
          u.id || `usr-${Date.now()}`,
          u.name || u.identifier,
          String(u.identifier).toLowerCase(),
          u.passwordHash || null,
          u.role || 'patient',
          u.regId || null,
          u.createdAt || new Date().toISOString()
        );
      }

      const insPat = this.sqlite.prepare(
        'INSERT OR IGNORE INTO patients (id, name, age, gender, issue, current_issue, history, vitals_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const p of seed.patients || []) {
        insPat.run(
          Number(p.id) || Date.now(),
          p.name || 'Patient',
          Number(p.age) || 30,
          p.gender || 'Male',
          p.issue || '',
          p.currentIssue || '',
          p.history || '',
          JSON.stringify(p.vitals || {}),
          new Date().toISOString()
        );
      }

      const insRx = this.sqlite.prepare(
        'INSERT OR IGNORE INTO prescriptions (rx_id, date, patient_name, age, gender, doctor_name, specialty, reg_id, diagnosis, medications_json, notes, vitals_snapshot_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const rx of seed.prescriptions || []) {
        insRx.run(
          rx.rxId,
          rx.date || new Date().toLocaleDateString('en-IN'),
          rx.patientName || '',
          Number(rx.age) || 28,
          rx.gender || 'Male',
          rx.doctorName || '',
          rx.specialty || 'General Physician',
          rx.regId || 'NMC-IND-48291',
          rx.diagnosis || '',
          JSON.stringify(rx.medications || []),
          rx.notes || '',
          JSON.stringify(rx.vitalsSnapshot || {}),
          rx.createdAt || new Date().toISOString()
        );
      }

      const insProfile = this.sqlite.prepare(
        'INSERT OR IGNORE INTO profiles (owner_id, name, age, gender, blood_group, allergies_json, emergency_contact, webhook_token, thresholds_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const prof of Object.values(seed.profiles || {})) {
        insProfile.run(
          String(prof.ownerId).toLowerCase(),
          prof.name || '',
          Number(prof.age) || 28,
          prof.gender || 'Male',
          prof.bloodGroup || 'O+',
          JSON.stringify(prof.allergies || []),
          prof.emergencyContact || '',
          prof.webhookToken || `medco_wk_${Date.now().toString(36)}`,
          JSON.stringify(prof.thresholds || {}),
          new Date().toISOString()
        );
      }

      const insAppt = this.sqlite.prepare(
        'INSERT OR IGNORE INTO appointments (id, patient_name, age, gender, speciality, selected_doctor, visit_mode, date, time_slot, contact, fee, payment_id, order_id, status, owner_email, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const a of seed.appointments || []) {
        insAppt.run(
          String(a.id),
          a.patientName || '',
          String(a.age || ''),
          a.gender || 'Male',
          a.speciality || 'General Physician',
          a.selectedDoctor || '',
          a.visitMode || 'Video Telehealth',
          a.date || '',
          a.timeSlot || '',
          a.contact || '',
          Number(a.fee) || 399,
          a.paymentId || '',
          a.orderId || '',
          a.status || 'Confirmed',
          a.ownerEmail || null,
          JSON.stringify(a),
          a.createdAt || new Date().toISOString()
        );
      }

      const insPay = this.sqlite.prepare(
        'INSERT OR IGNORE INTO payments (id, invoice_no, order_id, payment_id, signature, patient_name, email, description, category, amount, method, status, booking_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const pay of seed.payments || []) {
        insPay.run(
          pay.id,
          pay.invoiceNo,
          pay.orderId,
          pay.paymentId,
          pay.signature,
          pay.patientName,
          pay.email,
          pay.description,
          pay.category,
          Number(pay.amount) || 0,
          pay.method,
          pay.status || 'Paid',
          pay.bookingId || null,
          pay.createdAt || new Date().toISOString()
        );
      }

      const insRefill = this.sqlite.prepare(
        'INSERT OR IGNORE INTO refill_requests (id, rx_id, patient_name, email, medication, status, requested_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      for (const r of seed.refillRequests || []) {
        insRefill.run(r.id, r.rxId, r.patientName, r.email || null, r.medication, r.status || 'Pending', r.requestedAt || new Date().toISOString());
      }

      const insMail = this.sqlite.prepare(
        'INSERT OR IGNORE INTO email_logs (id, to_email, subject, event_type, summary, highlights_json, status, message_id, provider, error, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const m of seed.emailLogs || []) {
        insMail.run(
          m.id,
          m.to,
          m.subject,
          m.eventType,
          m.summary || '',
          JSON.stringify(m.highlights || []),
          m.status || 'outbox_logged',
          m.messageId || '',
          m.provider || 'medco-outbox-log',
          m.error || null,
          m.timestamp || new Date().toISOString()
        );
      }

      this.sqlite.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').run(
        'doctor_available',
        seed.doctorAvailable === false ? 'false' : 'true'
      );
    }

    // Ensure Owner Admin and Seeded Demo Doctor always exist even on upgraded databases
    const adminEmail = (process.env.ADMIN_EMAIL || 'kumarishav1456@gmail.com').trim().toLowerCase();
    const adminRow = this.sqlite.prepare('SELECT id, role FROM users WHERE identifier = ?').get(adminEmail);
    if (!adminRow) {
      this.sqlite.prepare(
        'INSERT INTO users (id, name, identifier, password_hash, role, reg_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(
        'admin-owner',
        'Rishav Kumar (Owner Admin)',
        adminEmail,
        hashPassword(process.env.ADMIN_PASSWORD || 'MedCoAdmin@2026'),
        'admin',
        null,
        new Date().toISOString()
      );
    } else if (adminRow.role !== 'admin') {
      this.sqlite.prepare('UPDATE users SET role = ? WHERE identifier = ?').run('admin', adminEmail);
    }

    const docEmail = 'doctor@medco.in';
    const docRow = this.sqlite.prepare('SELECT id, role, password_hash FROM users WHERE identifier = ?').get(docEmail);
    if (!docRow) {
      this.sqlite.prepare(
        'INSERT INTO users (id, name, identifier, password_hash, role, reg_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(
        'doc-sharma',
        'Dr. Sharma',
        docEmail,
        hashPassword(process.env.DOCTOR_PASSWORD || 'MedCo@2026'),
        'doctor',
        'NMC-IND-48291',
        new Date().toISOString()
      );
    } else if (docRow.role !== 'doctor' || !docRow.password_hash) {
      this.sqlite.prepare('UPDATE users SET role = ?, reg_id = COALESCE(reg_id, ?) WHERE identifier = ?').run('doctor', 'NMC-IND-48291', docEmail);
    }
  }

  async seedMongoIfEmpty() {
    const seed = createDefaultSeed();
    const userOps = (seed.users || []).map((u) => ({
      updateOne: {
        filter: { identifier: String(u.identifier).toLowerCase() },
        update: { $setOnInsert: u },
        upsert: true
      }
    }));
    const adminEmail = (process.env.ADMIN_EMAIL || 'kumarishav1456@gmail.com').trim().toLowerCase();
    userOps.push(
      { updateOne: { filter: { identifier: adminEmail }, update: { $set: { role: 'admin' } } } },
      { updateOne: { filter: { identifier: 'doctor@medco.in' }, update: { $set: { role: 'doctor', regId: 'NMC-IND-48291' } } } }
    );

    const profileOps = Object.values(seed.profiles).map((prof) => ({
      updateOne: {
        filter: { ownerId: prof.ownerId },
        update: { $setOnInsert: prof },
        upsert: true
      }
    }));

    const [patCount, rxCount] = await Promise.all([
      Models.Patient.countDocuments(),
      Models.Prescription.countDocuments(),
      userOps.length ? Models.User.bulkWrite(userOps) : Promise.resolve(),
      profileOps.length ? Models.Profile.bulkWrite(profileOps) : Promise.resolve(),
      Models.Setting.updateOne({ key: 'doctor_available' }, { $setOnInsert: { key: 'doctor_available', value: true } }, { upsert: true })
    ]);

    await Promise.all([
      patCount === 0 ? Models.Patient.insertMany(seed.patients) : Promise.resolve(),
      rxCount === 0 ? Models.Prescription.insertMany(seed.prescriptions) : Promise.resolve()
    ]);
  }

  persistJson() {
    if (this.mode !== 'json') return;
    fs.writeFileSync(this.dbFile, JSON.stringify(this.data, null, 2), 'utf8');
  }

  async findUserByIdentifier(identifier) {
    const normalized = String(identifier || '').trim().toLowerCase();
    if (this.mode === 'mongodb') {
      return Models.User.findOne({ identifier: normalized }).lean();
    }
    if (this.mode === 'sqlite') {
      const row = this.sqlite.prepare('SELECT * FROM users WHERE identifier = ?').get(normalized);
      if (!row) return null;
      return {
        id: row.id,
        name: row.name,
        identifier: row.identifier,
        passwordHash: row.password_hash,
        role: row.role,
        regId: row.reg_id,
        createdAt: row.created_at
      };
    }
    return this.data.users.find((u) => u.identifier.toLowerCase() === normalized) || null;
  }

  async createUser({ name, identifier, passwordHash, role = 'patient', regId }) {
    const normalized = String(identifier).trim().toLowerCase();
    const user = {
      id: 'usr-' + Date.now(),
      name: name || normalized,
      identifier: normalized,
      passwordHash: passwordHash || null,
      role,
      regId: regId || null,
      createdAt: new Date().toISOString()
    };
    if (this.mode === 'mongodb') {
      return Models.User.create(user);
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(
        'INSERT INTO users (id, name, identifier, password_hash, role, reg_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(user.id, user.name, user.identifier, user.passwordHash, user.role, user.regId, user.createdAt);
      return user;
    }
    this.data.users.push(user);
    this.persistJson();
    return user;
  }

  async updateUserRole(identifier, role, regId = null) {
    const normalized = String(identifier || '').trim().toLowerCase();
    if (!normalized) return null;
    if (this.mode === 'mongodb') {
      await Models.User.updateOne(
        { identifier: normalized },
        { $set: { role, ...(regId ? { regId } : {}) } }
      );
      return this.findUserByIdentifier(normalized);
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(
        'UPDATE users SET role = ?, reg_id = COALESCE(reg_id, ?) WHERE identifier = ?'
      ).run(role, regId, normalized);
      return this.findUserByIdentifier(normalized);
    }
    const target = this.data.users.find((u) => u.identifier.toLowerCase() === normalized);
    if (target) {
      target.role = role;
      if (regId && !target.regId) target.regId = regId;
      this.persistJson();
    }
    return target || null;
  }

  async updateUserPasswordHash(identifier, passwordHash) {
    const normalized = String(identifier || '').trim().toLowerCase();
    if (!normalized || !passwordHash) return;
    if (this.mode === 'mongodb') {
      await Models.User.updateOne({ identifier: normalized }, { $set: { passwordHash } });
      return;
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare('UPDATE users SET password_hash = ? WHERE identifier = ?').run(passwordHash, normalized);
      return;
    }
    const target = this.data.users.find((u) => u.identifier.toLowerCase() === normalized);
    if (target) {
      target.passwordHash = passwordHash;
      this.persistJson();
    }
  }

  async getPatients() {
    if (this.mode === 'mongodb') {
      return Models.Patient.find().lean();
    }
    if (this.mode === 'sqlite') {
      const rows = this.sqlite.prepare('SELECT * FROM patients ORDER BY id ASC').all();
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        age: r.age,
        gender: r.gender,
        issue: r.issue,
        currentIssue: r.current_issue,
        history: r.history,
        vitals: safeJsonParse(r.vitals_json, {})
      }));
    }
    return this.data.patients;
  }

  async upsertPatient(patientPayload) {
    const id = Number(patientPayload.id) || Date.now();
    if (this.mode === 'mongodb') {
      return Models.Patient.findOneAndUpdate(
        { id },
        { ...patientPayload, id, updatedAt: new Date() },
        { upsert: true, new: true }
      ).lean();
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(`
        INSERT INTO patients (id, name, age, gender, issue, current_issue, history, vitals_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,
          age=excluded.age,
          gender=excluded.gender,
          issue=excluded.issue,
          current_issue=excluded.current_issue,
          history=excluded.history,
          vitals_json=excluded.vitals_json,
          updated_at=excluded.updated_at
      `).run(
        id,
        patientPayload.name,
        Number(patientPayload.age) || 30,
        patientPayload.gender || 'Male',
        patientPayload.issue || '',
        patientPayload.currentIssue || '',
        patientPayload.history || '',
        JSON.stringify(patientPayload.vitals || {}),
        new Date().toISOString()
      );
      return { ...patientPayload, id };
    }
    const idx = this.data.patients.findIndex((p) => p.id === id);
    if (idx !== -1) {
      this.data.patients[idx] = { ...this.data.patients[idx], ...patientPayload };
      this.persistJson();
      return this.data.patients[idx];
    }
    const created = { id, ...patientPayload };
    this.data.patients.push(created);
    this.persistJson();
    return created;
  }

  async saveVitals(snapshot) {
    if (this.mode === 'mongodb') {
      await Models.Vitals.create(snapshot);
      return snapshot;
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(`
        INSERT INTO vitals (heart_rate, systolic, diastolic, spo2, steps, battery, sleep_hours, hrv_ms, source, device_name, connected, owner_id, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        snapshot.heartRate,
        snapshot.systolic,
        snapshot.diastolic,
        snapshot.spo2,
        snapshot.steps || 0,
        snapshot.battery || null,
        snapshot.sleepHours || null,
        snapshot.hrvMs || null,
        snapshot.source || 'simulation',
        snapshot.deviceName || 'MedCo Smartwatch',
        snapshot.connected ? 1 : 0,
        snapshot.ownerId || null,
        snapshot.timestamp || new Date().toISOString()
      );
      return snapshot;
    }
    this.data.latestVitals = snapshot;
    this.data.vitalsHistory.push(snapshot);
    if (this.data.vitalsHistory.length > 60) {
      this.data.vitalsHistory.shift();
    }
    this.persistJson();
    return snapshot;
  }

  async getVitals() {
    const defaultLatest = createDefaultSeed().latestVitals;
    if (this.mode === 'mongodb') {
      const history = await Models.Vitals.find().sort({ timestamp: -1 }).limit(20).lean();
      return { latest: history[0] || defaultLatest, history: history.reverse() };
    }
    if (this.mode === 'sqlite') {
      const rows = this.sqlite.prepare('SELECT * FROM vitals ORDER BY id DESC LIMIT 20').all();
      const history = rows
        .map((r) => ({
          heartRate: r.heart_rate,
          systolic: r.systolic,
          diastolic: r.diastolic,
          spo2: r.spo2,
          steps: r.steps,
          battery: r.battery,
          sleepHours: r.sleep_hours,
          hrvMs: r.hrv_ms,
          source: r.source,
          deviceName: r.device_name,
          connected: Boolean(r.connected),
          ownerId: r.owner_id,
          timestamp: r.timestamp
        }))
        .reverse();
      return {
        latest: history[history.length - 1] || defaultLatest,
        history
      };
    }
    return {
      latest: this.data.latestVitals,
      history: this.data.vitalsHistory.slice(-20)
    };
  }

  async getPrescriptions() {
    if (this.mode === 'mongodb') {
      return Models.Prescription.find().sort({ createdAt: -1 }).lean();
    }
    if (this.mode === 'sqlite') {
      const rows = this.sqlite.prepare('SELECT * FROM prescriptions ORDER BY created_at DESC').all();
      return rows.map((r) => ({
        rxId: r.rx_id,
        date: r.date,
        patientName: r.patient_name,
        age: r.age,
        gender: r.gender,
        doctorName: r.doctor_name,
        specialty: r.specialty,
        regId: r.reg_id,
        diagnosis: r.diagnosis,
        medications: safeJsonParse(r.medications_json, []),
        notes: r.notes,
        vitalsSnapshot: safeJsonParse(r.vitals_snapshot_json, {})
      }));
    }
    return this.data.prescriptions;
  }

  async addPrescription(rx) {
    if (this.mode === 'mongodb') {
      return Models.Prescription.create(rx);
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(`
        INSERT OR REPLACE INTO prescriptions (rx_id, date, patient_name, age, gender, doctor_name, specialty, reg_id, diagnosis, medications_json, notes, vitals_snapshot_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        rx.rxId,
        rx.date || new Date().toLocaleDateString('en-IN'),
        rx.patientName,
        Number(rx.age) || 28,
        rx.gender || 'Male',
        rx.doctorName || 'MedCo Practitioner',
        rx.specialty || 'General Physician',
        rx.regId || 'NMC-IND-48291',
        rx.diagnosis || '',
        JSON.stringify(rx.medications || []),
        rx.notes || '',
        JSON.stringify(rx.vitalsSnapshot || {}),
        new Date().toISOString()
      );
      return rx;
    }
    this.data.prescriptions.unshift(rx);
    this.persistJson();
    return rx;
  }

  async getRefillRequests() {
    if (this.mode === 'mongodb') {
      return Models.Refill.find().sort({ requestedAt: -1 }).lean();
    }
    if (this.mode === 'sqlite') {
      const rows = this.sqlite.prepare('SELECT * FROM refill_requests ORDER BY requested_at DESC').all();
      return rows.map((r) => ({
        id: r.id,
        rxId: r.rx_id,
        patientName: r.patient_name,
        email: r.email,
        medication: r.medication,
        status: r.status,
        requestedAt: r.requested_at
      }));
    }
    return this.data.refillRequests;
  }

  async addRefillRequest(reqObj) {
    if (this.mode === 'mongodb') {
      return Models.Refill.create(reqObj);
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(
        'INSERT INTO refill_requests (id, rx_id, patient_name, email, medication, status, requested_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(
        reqObj.id,
        reqObj.rxId,
        reqObj.patientName,
        reqObj.email || null,
        reqObj.medication,
        reqObj.status || 'Pending',
        reqObj.requestedAt || new Date().toISOString()
      );
      return reqObj;
    }
    this.data.refillRequests.unshift(reqObj);
    this.persistJson();
    return reqObj;
  }

  async updateRefillStatus(id, status) {
    if (this.mode === 'mongodb') {
      return Models.Refill.findOneAndUpdate({ id }, { status }, { new: true }).lean();
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare('UPDATE refill_requests SET status = ? WHERE id = ?').run(status, id);
      const row = this.sqlite.prepare('SELECT * FROM refill_requests WHERE id = ?').get(id);
      if (!row) return null;
      return {
        id: row.id,
        rxId: row.rx_id,
        patientName: row.patient_name,
        email: row.email,
        medication: row.medication,
        status: row.status,
        requestedAt: row.requested_at
      };
    }
    const idx = this.data.refillRequests.findIndex((r) => r.id === id);
    if (idx !== -1) {
      this.data.refillRequests[idx].status = status;
      this.persistJson();
      return this.data.refillRequests[idx];
    }
    return null;
  }

  async getAppointments() {
    if (this.mode === 'mongodb') {
      return Models.Appointment.find().sort({ createdAt: -1 }).lean();
    }
    if (this.mode === 'sqlite') {
      const rows = this.sqlite.prepare('SELECT * FROM appointments ORDER BY created_at DESC').all();
      return rows.map((r) => {
        const base = safeJsonParse(r.payload_json, {});
        return {
          ...base,
          id: r.id,
          patientName: r.patient_name,
          age: r.age,
          gender: r.gender,
          speciality: r.speciality,
          selectedDoctor: r.selected_doctor,
          visitMode: r.visit_mode,
          date: r.date,
          timeSlot: r.time_slot,
          contact: r.contact,
          fee: r.fee,
          paymentId: r.payment_id,
          orderId: r.order_id,
          status: r.status,
          ownerEmail: r.owner_email,
          createdAt: r.created_at
        };
      });
    }
    return this.data.appointments;
  }

  async addAppointment(appt) {
    if (this.mode === 'mongodb') {
      return Models.Appointment.create(appt);
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(`
        INSERT INTO appointments (id, patient_name, age, gender, speciality, selected_doctor, visit_mode, date, time_slot, contact, fee, payment_id, order_id, status, owner_email, payload_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        String(appt.id),
        appt.patientName || '',
        String(appt.age || ''),
        appt.gender || 'Male',
        appt.speciality || 'General Physician',
        appt.selectedDoctor || '',
        appt.visitMode || appt.type || 'Video Telehealth',
        appt.date || '',
        appt.timeSlot || '',
        appt.contact || '',
        Number(appt.fee) || 399,
        appt.paymentId || appt.transactionId || '',
        appt.orderId || '',
        appt.status || 'Confirmed',
        appt.ownerEmail || null,
        JSON.stringify(appt),
        appt.createdAt || new Date().toISOString()
      );
      return appt;
    }
    this.data.appointments.unshift(appt);
    this.persistJson();
    return appt;
  }

  async updateAppointment(id, patch) {
    if (this.mode === 'mongodb') {
      return Models.Appointment.findOneAndUpdate({ id }, patch, { new: true }).lean();
    }
    if (this.mode === 'sqlite') {
      const existing = this.sqlite.prepare('SELECT * FROM appointments WHERE id = ?').get(String(id));
      if (!existing) return null;
      const merged = {
        ...safeJsonParse(existing.payload_json, {}),
        id: existing.id,
        patientName: existing.patient_name,
        selectedDoctor: existing.selected_doctor,
        date: patch.date || existing.date,
        timeSlot: patch.timeSlot || existing.time_slot,
        status: patch.status || existing.status,
        contact: existing.contact,
        ownerEmail: existing.owner_email
      };
      this.sqlite.prepare(
        'UPDATE appointments SET date = ?, time_slot = ?, status = ?, payload_json = ? WHERE id = ?'
      ).run(merged.date, merged.timeSlot, merged.status, JSON.stringify(merged), String(id));
      return merged;
    }
    const idx = this.data.appointments.findIndex((a) => String(a.id) === String(id));
    if (idx !== -1) {
      this.data.appointments[idx] = { ...this.data.appointments[idx], ...patch };
      this.persistJson();
      return this.data.appointments[idx];
    }
    return null;
  }

  async getProfile(ownerId) {
    const key = String(ownerId || 'patient@medco.in').trim().toLowerCase();
    const defaultProfile = {
      ownerId: key,
      name: key.split('@')[0],
      age: 28,
      gender: 'Male',
      bloodGroup: 'O+',
      allergies: [],
      emergencyContact: '',
      webhookToken: `medco_wk_${Date.now().toString(36)}`,
      thresholds: { hrHigh: 110, hrLow: 50, sysHigh: 140, diaHigh: 90, spo2Low: 94 }
    };

    if (this.mode === 'mongodb') {
      let doc = await Models.Profile.findOne({ ownerId: key }).lean();
      if (!doc) {
        doc = (await Models.Profile.create(defaultProfile)).toObject();
      }
      return doc;
    }

    if (this.mode === 'sqlite') {
      let row = this.sqlite.prepare('SELECT * FROM profiles WHERE owner_id = ?').get(key);
      if (!row) {
        this.sqlite.prepare(
          'INSERT INTO profiles (owner_id, name, age, gender, blood_group, allergies_json, emergency_contact, webhook_token, thresholds_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          key,
          defaultProfile.name,
          defaultProfile.age,
          defaultProfile.gender,
          defaultProfile.bloodGroup,
          JSON.stringify(defaultProfile.allergies),
          defaultProfile.emergencyContact,
          defaultProfile.webhookToken,
          JSON.stringify(defaultProfile.thresholds),
          new Date().toISOString()
        );
        return defaultProfile;
      }
      return {
        ownerId: row.owner_id,
        name: row.name,
        age: row.age,
        gender: row.gender,
        bloodGroup: row.blood_group,
        allergies: safeJsonParse(row.allergies_json, []),
        emergencyContact: row.emergency_contact,
        webhookToken: row.webhook_token,
        thresholds: safeJsonParse(row.thresholds_json, defaultProfile.thresholds)
      };
    }

    if (!this.data) return null;
    if (!this.data.profiles) this.data.profiles = {};
    if (!this.data.profiles[key]) {
      this.data.profiles[key] = defaultProfile;
      this.persistJson();
    }
    return this.data.profiles[key];
  }

  async upsertProfile(ownerId, patch) {
    const existing = await this.getProfile(ownerId);
    const key = existing.ownerId;
    const merged = {
      ...existing,
      ...patch,
      ownerId: key,
      allergies: Array.isArray(patch.allergies) ? patch.allergies : existing.allergies
    };
    if (this.mode === 'mongodb') {
      return Models.Profile.findOneAndUpdate({ ownerId: key }, merged, { upsert: true, new: true }).lean();
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(`
        UPDATE profiles
        SET name = ?, age = ?, gender = ?, blood_group = ?, allergies_json = ?, emergency_contact = ?, webhook_token = ?, thresholds_json = ?, updated_at = ?
        WHERE owner_id = ?
      `).run(
        merged.name || '',
        Number(merged.age) || 28,
        merged.gender || 'Male',
        merged.bloodGroup || 'O+',
        JSON.stringify(merged.allergies || []),
        merged.emergencyContact || '',
        merged.webhookToken || existing.webhookToken,
        JSON.stringify(merged.thresholds || {}),
        new Date().toISOString(),
        key
      );
      return merged;
    }
    this.data.profiles[key] = merged;
    this.persistJson();
    return merged;
  }

  async findProfileByWebhookToken(token) {
    if (!token) return null;
    if (this.mode === 'mongodb') {
      return Models.Profile.findOne({ webhookToken: token }).lean();
    }
    if (this.mode === 'sqlite') {
      const row = this.sqlite.prepare('SELECT * FROM profiles WHERE webhook_token = ?').get(token);
      if (!row) return null;
      return {
        ownerId: row.owner_id,
        name: row.name,
        age: row.age,
        gender: row.gender,
        bloodGroup: row.blood_group,
        allergies: safeJsonParse(row.allergies_json, []),
        emergencyContact: row.emergency_contact,
        webhookToken: row.webhook_token,
        thresholds: safeJsonParse(row.thresholds_json, {})
      };
    }
    if (!this.data || !this.data.profiles) return null;
    return Object.values(this.data.profiles).find((p) => p.webhookToken === token) || null;
  }

  async getAdherence(ownerId) {
    const key = String(ownerId || 'guest').trim().toLowerCase();
    if (this.mode === 'mongodb') {
      const doc = await Models.Adherence.findOne({ ownerId: key }).lean();
      return doc?.logs || {};
    }
    if (this.mode === 'sqlite') {
      const rows = this.sqlite.prepare('SELECT dose_key, taken FROM adherence_logs WHERE owner_id = ?').all(key);
      const map = {};
      for (const r of rows) map[r.dose_key] = Boolean(r.taken);
      return map;
    }
    if (!this.data) return {};
    if (!this.data.adherenceLogs) this.data.adherenceLogs = {};
    return this.data.adherenceLogs[key] || {};
  }

  async setAdherence(ownerId, doseKey, taken) {
    const key = String(ownerId || 'guest').trim().toLowerCase();
    if (this.mode === 'mongodb') {
      const doc = await Models.Adherence.findOneAndUpdate(
        { ownerId: key },
        { $set: { [`logs.${doseKey}`]: Boolean(taken) } },
        { upsert: true, new: true }
      ).lean();
      return doc?.logs || {};
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(`
        INSERT INTO adherence_logs (owner_id, dose_key, taken, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(owner_id, dose_key) DO UPDATE SET taken = excluded.taken, updated_at = excluded.updated_at
      `).run(key, doseKey, taken ? 1 : 0, new Date().toISOString());
      return this.getAdherence(key);
    }
    if (!this.data.adherenceLogs) this.data.adherenceLogs = {};
    if (!this.data.adherenceLogs[key]) this.data.adherenceLogs[key] = {};
    this.data.adherenceLogs[key][doseKey] = Boolean(taken);
    this.persistJson();
    return this.data.adherenceLogs[key];
  }

  async getDoctorAvailable() {
    if (this.mode === 'mongodb') {
      const doc = await Models.Setting.findOne({ key: 'doctor_available' }).lean();
      return doc ? Boolean(doc.value) : true;
    }
    if (this.mode === 'sqlite') {
      const row = this.sqlite.prepare('SELECT value FROM settings WHERE key = ?').get('doctor_available');
      return row ? row.value !== 'false' : true;
    }
    return this.data ? this.data.doctorAvailable : true;
  }

  async setDoctorAvailable(available) {
    const val = Boolean(available);
    if (this.mode === 'mongodb') {
      await Models.Setting.findOneAndUpdate({ key: 'doctor_available' }, { key: 'doctor_available', value: val }, { upsert: true });
      return val;
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      ).run('doctor_available', val ? 'true' : 'false');
      return val;
    }
    if (this.data) {
      this.data.doctorAvailable = val;
      this.persistJson();
    }
    return val;
  }

  async logAudit({ actor, role, action, detail }) {
    const entry = {
      actor: actor || 'anonymous',
      role: role || 'guest',
      action,
      detail,
      timestamp: new Date().toISOString()
    };
    if (this.mode === 'mongodb') {
      await Models.Audit.create(entry);
      return entry;
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare('INSERT INTO audit_logs (actor, role, action, detail, timestamp) VALUES (?, ?, ?, ?, ?)').run(
        entry.actor,
        entry.role,
        entry.action,
        entry.detail,
        entry.timestamp
      );
      return entry;
    }
    this.data.auditLogs.unshift(entry);
    if (this.data.auditLogs.length > 100) {
      this.data.auditLogs.pop();
    }
    this.persistJson();
    return entry;
  }

  async getAuditLogs() {
    if (this.mode === 'mongodb') {
      return Models.Audit.find().sort({ timestamp: -1 }).limit(30).lean();
    }
    if (this.mode === 'sqlite') {
      return this.sqlite.prepare('SELECT actor, role, action, detail, timestamp FROM audit_logs ORDER BY id DESC LIMIT 30').all();
    }
    return this.data.auditLogs.slice(0, 30);
  }

  async getAllUsers() {
    if (this.mode === 'mongodb') {
      const raw = await Models.User.find().lean();
      return raw.map((u) => ({ id: u.id, name: u.name, identifier: u.identifier, role: u.role, regId: u.regId, createdAt: u.createdAt }));
    }
    if (this.mode === 'sqlite') {
      return this.sqlite
        .prepare('SELECT id, name, identifier, role, reg_id AS regId, created_at AS createdAt FROM users ORDER BY created_at DESC')
        .all();
    }
    return (this.data.users || []).map((u) => ({
      id: u.id,
      name: u.name,
      identifier: u.identifier,
      role: u.role,
      regId: u.regId,
      createdAt: u.createdAt
    }));
  }

  async addPayment(paymentObj) {
    if (this.mode === 'mongodb') {
      return Models.Payment.create(paymentObj);
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(`
        INSERT INTO payments (id, invoice_no, order_id, payment_id, signature, patient_name, email, description, category, amount, method, status, booking_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        paymentObj.id,
        paymentObj.invoiceNo,
        paymentObj.orderId,
        paymentObj.paymentId,
        paymentObj.signature,
        paymentObj.patientName,
        paymentObj.email,
        paymentObj.description,
        paymentObj.category,
        Number(paymentObj.amount) || 0,
        paymentObj.method,
        paymentObj.status || 'Paid',
        paymentObj.bookingId || null,
        paymentObj.createdAt || new Date().toISOString()
      );
      return paymentObj;
    }
    if (!Array.isArray(this.data.payments)) this.data.payments = [];
    this.data.payments.unshift(paymentObj);
    this.persistJson();
    return paymentObj;
  }

  async getPayments(ownerEmail = null) {
    if (this.mode === 'mongodb') {
      const q = ownerEmail ? { email: String(ownerEmail).trim().toLowerCase() } : {};
      return Models.Payment.find(q).sort({ createdAt: -1 }).lean();
    }
    if (this.mode === 'sqlite') {
      const rows = ownerEmail
        ? this.sqlite.prepare('SELECT * FROM payments WHERE LOWER(email) = ? ORDER BY created_at DESC').all(String(ownerEmail).trim().toLowerCase())
        : this.sqlite.prepare('SELECT * FROM payments ORDER BY created_at DESC').all();
      return rows.map((r) => ({
        id: r.id,
        invoiceNo: r.invoice_no,
        orderId: r.order_id,
        paymentId: r.payment_id,
        signature: r.signature,
        patientName: r.patient_name,
        email: r.email,
        description: r.description,
        category: r.category,
        amount: r.amount,
        method: r.method,
        status: r.status,
        bookingId: r.booking_id,
        createdAt: r.created_at
      }));
    }
    const list = this.data.payments || [];
    if (!ownerEmail) return list;
    const clean = String(ownerEmail).trim().toLowerCase();
    return list.filter((p) => String(p.email || '').trim().toLowerCase() === clean);
  }

  async addEmailLog(emailRecord) {
    if (this.mode === 'mongodb') {
      return Models.EmailLog.create(emailRecord);
    }
    if (this.mode === 'sqlite') {
      this.sqlite.prepare(`
        INSERT INTO email_logs (id, to_email, subject, event_type, summary, highlights_json, status, message_id, provider, error, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        emailRecord.id,
        emailRecord.to,
        emailRecord.subject,
        emailRecord.eventType,
        emailRecord.summary || '',
        JSON.stringify(emailRecord.highlights || []),
        emailRecord.status,
        emailRecord.messageId || '',
        emailRecord.provider || 'medco-outbox-log',
        emailRecord.error || null,
        emailRecord.timestamp || new Date().toISOString()
      );
      return emailRecord;
    }
    if (!Array.isArray(this.data.emailLogs)) this.data.emailLogs = [];
    this.data.emailLogs.unshift(emailRecord);
    if (this.data.emailLogs.length > 200) {
      this.data.emailLogs.pop();
    }
    this.persistJson();
    return emailRecord;
  }

  async getEmailLogs(recipientEmail = null) {
    if (this.mode === 'mongodb') {
      const q = recipientEmail ? { to: String(recipientEmail).trim().toLowerCase() } : {};
      return Models.EmailLog.find(q).sort({ timestamp: -1 }).limit(100).lean();
    }
    if (this.mode === 'sqlite') {
      const rows = recipientEmail
        ? this.sqlite.prepare('SELECT * FROM email_logs WHERE LOWER(to_email) = ? ORDER BY timestamp DESC LIMIT 100').all(String(recipientEmail).trim().toLowerCase())
        : this.sqlite.prepare('SELECT * FROM email_logs ORDER BY timestamp DESC LIMIT 100').all();
      return rows.map((r) => ({
        id: r.id,
        to: r.to_email,
        subject: r.subject,
        eventType: r.event_type,
        summary: r.summary,
        highlights: safeJsonParse(r.highlights_json, []),
        status: r.status,
        messageId: r.message_id,
        provider: r.provider,
        error: r.error,
        timestamp: r.timestamp
      }));
    }
    const list = (this.data.emailLogs || []).slice(0, 100);
    if (!recipientEmail) return list;
    const clean = String(recipientEmail).trim().toLowerCase();
    return list.filter((e) => String(e.to || '').trim().toLowerCase() === clean);
  }
}

module.exports = { DatabaseStore };
