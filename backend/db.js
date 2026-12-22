const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'medco-db.json');

// Mongoose Schemas (used when MONGO_URI is configured)
const userSchema = new mongoose.Schema({
  name: String,
  identifier: { type: String, unique: true, required: true },
  passwordHash: String,
  role: { type: String, enum: ['patient', 'doctor', 'admin'], default: 'patient' },
  regId: String,
  available: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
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
  source: String,
  deviceName: String,
  connected: Boolean,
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

const Models = {
  User: mongoose.models.User || mongoose.model('User', userSchema),
  Patient: mongoose.models.Patient || mongoose.model('Patient', patientSchema),
  Vitals: mongoose.models.Vitals || mongoose.model('Vitals', vitalsSchema),
  Prescription: mongoose.models.Prescription || mongoose.model('Prescription', prescriptionSchema),
  Refill: mongoose.models.Refill || mongoose.model('Refill', refillSchema),
  Appointment: mongoose.models.Appointment || mongoose.model('Appointment', appointmentSchema),
  Audit: mongoose.models.Audit || mongoose.model('Audit', auditSchema),
  Payment: mongoose.models.Payment || mongoose.model('Payment', paymentSchema),
  EmailLog: mongoose.models.EmailLog || mongoose.model('EmailLog', emailLogSchema)
};

function createDefaultSeed() {
  const doctorHash = bcrypt.hashSync('MedCo@2026', 10);
  const demoPatientHash = bcrypt.hashSync('Patient@2026', 10);
  const adminEmail = (process.env.ADMIN_EMAIL || 'kumarishav1456@gmail.com').trim().toLowerCase();
  const adminHash = bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'MedCoAdmin@2026', 10);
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
    this.mode = 'json';
    this.dbFile = DB_FILE;
    this.data = null;
  }

  async init(customFile) {
    if (customFile) {
      this.dbFile = customFile;
    }

    if (process.env.MONGO_URI && !customFile) {
      try {
        await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 3500 });
        this.mode = 'mongodb';
        await this.seedMongoIfEmpty();
        console.log('✅ Connected to MongoDB via Mongoose');
        return;
      } catch (err) {
        console.warn('⚠️  MongoDB unavailable, falling back to persistent JSON store:', err.message);
      }
    }

    this.mode = 'json';
    const dir = path.dirname(this.dbFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(this.dbFile)) {
      try {
        this.data = JSON.parse(fs.readFileSync(this.dbFile, 'utf8'));
      } catch (err) {
        this.data = createDefaultSeed();
        this.persistJson();
      }
    } else {
      this.data = createDefaultSeed();
      this.persistJson();
    }

    // Ensure new collections & owner admin seed exist in upgraded JSON files
    let changed = false;
    if (!Array.isArray(this.data.payments)) { this.data.payments = []; changed = true; }
    if (!Array.isArray(this.data.emailLogs)) { this.data.emailLogs = []; changed = true; }
    if (!Array.isArray(this.data.users)) { this.data.users = []; changed = true; }
    const adminEmail = (process.env.ADMIN_EMAIL || 'kumarishav1456@gmail.com').trim().toLowerCase();
    const existingAdmin = this.data.users.find((u) => u.identifier.toLowerCase() === adminEmail);
    if (!existingAdmin) {
      this.data.users.unshift({
        id: 'admin-owner',
        name: 'Rishav Kumar (Owner Admin)',
        identifier: adminEmail,
        passwordHash: bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'MedCoAdmin@2026', 10),
        role: 'admin',
        createdAt: new Date().toISOString()
      });
      changed = true;
    } else if (existingAdmin.role !== 'admin') {
      existingAdmin.role = 'admin';
      changed = true;
    }
    if (changed) this.persistJson();
  }

  async seedMongoIfEmpty() {
    const userCount = await Models.User.countDocuments();
    if (userCount === 0) {
      const seed = createDefaultSeed();
      await Models.User.insertMany(seed.users);
      await Models.Patient.insertMany(seed.patients);
      await Models.Prescription.insertMany(seed.prescriptions);
    }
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
    return this.data.users.find((u) => u.identifier.toLowerCase() === normalized) || null;
  }

  async createUser({ name, identifier, passwordHash, role = 'patient', regId }) {
    const normalized = String(identifier).trim().toLowerCase();
    const user = {
      id: 'usr-' + Date.now(),
      name: name || normalized,
      identifier: normalized,
      passwordHash,
      role,
      regId,
      createdAt: new Date().toISOString()
    };
    if (this.mode === 'mongodb') {
      return Models.User.create(user);
    }
    this.data.users.push(user);
    this.persistJson();
    return user;
  }

  async getPatients() {
    if (this.mode === 'mongodb') {
      return Models.Patient.find().lean();
    }
    return this.data.patients;
  }

  async upsertPatient(patientPayload) {
    if (this.mode === 'mongodb') {
      const id = patientPayload.id || Date.now();
      return Models.Patient.findOneAndUpdate(
        { id },
        { ...patientPayload, id, updatedAt: new Date() },
        { upsert: true, new: true }
      ).lean();
    }
    const idx = this.data.patients.findIndex((p) => p.id === patientPayload.id);
    if (idx !== -1) {
      this.data.patients[idx] = { ...this.data.patients[idx], ...patientPayload };
      this.persistJson();
      return this.data.patients[idx];
    }
    const created = { id: patientPayload.id || Date.now(), ...patientPayload };
    this.data.patients.push(created);
    this.persistJson();
    return created;
  }

  async saveVitals(snapshot) {
    if (this.mode === 'mongodb') {
      await Models.Vitals.create(snapshot);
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
    if (this.mode === 'mongodb') {
      const history = await Models.Vitals.find().sort({ timestamp: -1 }).limit(20).lean();
      return { latest: history[0] || createDefaultSeed().latestVitals, history: history.reverse() };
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
    return this.data.prescriptions;
  }

  async addPrescription(rx) {
    if (this.mode === 'mongodb') {
      return Models.Prescription.create(rx);
    }
    this.data.prescriptions.unshift(rx);
    this.persistJson();
    return rx;
  }

  async getRefillRequests() {
    if (this.mode === 'mongodb') {
      return Models.Refill.find().sort({ requestedAt: -1 }).lean();
    }
    return this.data.refillRequests;
  }

  async addRefillRequest(reqObj) {
    if (this.mode === 'mongodb') {
      return Models.Refill.create(reqObj);
    }
    this.data.refillRequests.unshift(reqObj);
    this.persistJson();
    return reqObj;
  }

  async updateRefillStatus(id, status) {
    if (this.mode === 'mongodb') {
      return Models.Refill.findOneAndUpdate({ id }, { status }, { new: true }).lean();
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
    return this.data.appointments;
  }

  async addAppointment(appt) {
    if (this.mode === 'mongodb') {
      return Models.Appointment.create(appt);
    }
    this.data.appointments.unshift(appt);
    this.persistJson();
    return appt;
  }

  async updateAppointment(id, patch) {
    if (this.mode === 'mongodb') {
      return Models.Appointment.findOneAndUpdate({ id }, patch, { new: true }).lean();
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
    if (!this.data) return null;
    if (!this.data.profiles) this.data.profiles = {};
    if (!this.data.profiles[key]) {
      this.data.profiles[key] = {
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
      this.persistJson();
    }
    return this.data.profiles[key];
  }

  async upsertProfile(ownerId, patch) {
    const existing = await this.getProfile(ownerId);
    const key = existing.ownerId;
    this.data.profiles[key] = {
      ...existing,
      ...patch,
      ownerId: key,
      allergies: Array.isArray(patch.allergies) ? patch.allergies : existing.allergies
    };
    this.persistJson();
    return this.data.profiles[key];
  }

  async findProfileByWebhookToken(token) {
    if (!this.data || !this.data.profiles || !token) return null;
    return Object.values(this.data.profiles).find((p) => p.webhookToken === token) || null;
  }

  async getAdherence(ownerId) {
    const key = String(ownerId || 'guest').trim().toLowerCase();
    if (!this.data) return {};
    if (!this.data.adherenceLogs) this.data.adherenceLogs = {};
    return this.data.adherenceLogs[key] || {};
  }

  async setAdherence(ownerId, doseKey, taken) {
    const key = String(ownerId || 'guest').trim().toLowerCase();
    if (!this.data.adherenceLogs) this.data.adherenceLogs = {};
    if (!this.data.adherenceLogs[key]) this.data.adherenceLogs[key] = {};
    this.data.adherenceLogs[key][doseKey] = Boolean(taken);
    this.persistJson();
    return this.data.adherenceLogs[key];
  }

  async getDoctorAvailable() {
    return this.data ? this.data.doctorAvailable : true;
  }

  async setDoctorAvailable(available) {
    if (this.data) {
      this.data.doctorAvailable = Boolean(available);
      this.persistJson();
    }
    return Boolean(available);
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
    return this.data.auditLogs.slice(0, 30);
  }

  async getAllUsers() {
    const raw = this.mode === 'mongodb' ? await Models.User.find().lean() : (this.data.users || []);
    return raw.map((u) => ({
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
    if (!Array.isArray(this.data.payments)) this.data.payments = [];
    this.data.payments.unshift(paymentObj);
    this.persistJson();
    return paymentObj;
  }

  async getPayments(ownerEmail = null) {
    const list = this.mode === 'mongodb'
      ? await Models.Payment.find().sort({ createdAt: -1 }).lean()
      : (this.data.payments || []);
    if (!ownerEmail) return list;
    const clean = String(ownerEmail).trim().toLowerCase();
    return list.filter((p) => String(p.email || '').trim().toLowerCase() === clean);
  }

  async addEmailLog(emailRecord) {
    if (this.mode === 'mongodb') {
      return Models.EmailLog.create(emailRecord);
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
    const list = this.mode === 'mongodb'
      ? await Models.EmailLog.find().sort({ timestamp: -1 }).limit(100).lean()
      : (this.data.emailLogs || []).slice(0, 100);
    if (!recipientEmail) return list;
    const clean = String(recipientEmail).trim().toLowerCase();
    return list.filter((e) => String(e.to || '').trim().toLowerCase() === clean);
  }
}

module.exports = { DatabaseStore };
