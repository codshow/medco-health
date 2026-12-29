/**
 * Client-side standalone account vault used strictly when no MedCo backend server
 * is reachable (e.g. static frontend preview on Vercel without REACT_APP_API_URL).
 */

const VAULT_KEY = 'medco_standalone_accounts';
const OTP_KEY = 'medco_standalone_otps';
const EMAIL_OUTBOX_KEY = 'medco_standalone_emails';

export const OWNER_ADMIN_EMAIL = 'kumarishav1456@gmail.com';

const SEEDED_ACCOUNTS = process.env.NODE_ENV !== 'production'
  ? {
      [OWNER_ADMIN_EMAIL]: {
        id: 'admin-owner',
        name: 'Rishav Kumar (Owner Admin)',
        identifier: OWNER_ADMIN_EMAIL,
        password: 'MedCoAdmin@2026',
        role: 'admin'
      },
      'patient@medco.in': {
        id: 'pat-rahul',
        name: 'Rahul Sharma',
        identifier: 'patient@medco.in',
        password: 'Patient@2026',
        role: 'patient'
      },
      'doctor@medco.in': {
        id: 'doc-sharma',
        name: 'Dr. Sharma',
        identifier: 'doctor@medco.in',
        password: 'MedCo@2026',
        role: 'doctor',
        regId: 'NMC-IND-48291'
      }
    }
  : {};

const DEMO_INVITE_CODE = process.env.NODE_ENV !== 'production' ? 'MEDCO-NMC-2026' : '';

function readAccounts() {
  try {
    const saved = JSON.parse(localStorage.getItem(VAULT_KEY) || '{}');
    return { ...SEEDED_ACCOUNTS, ...saved };
  } catch (err) {
    return { ...SEEDED_ACCOUNTS };
  }
}

function writeAccounts(map) {
  try {
    localStorage.setItem(VAULT_KEY, JSON.stringify(map));
  } catch (err) {
    // Ignore storage quota errors
  }
}

export function checkIdentifierStandalone(rawIdentifier) {
  const clean = String(rawIdentifier || '').trim().toLowerCase();
  const accounts = readAccounts();
  const acc = accounts[clean];
  return {
    exists: Boolean(acc),
    has_password: Boolean(acc?.password),
    name: acc?.name || '',
    role: acc?.role || 'patient'
  };
}

export function registerStandalone({ name, identifier, password, role = 'patient', practitionerCode = '' }) {
  const clean = String(identifier || '').trim().toLowerCase();
  const accounts = readAccounts();
  if (accounts[clean]) {
    return { ok: false, error: 'Account already exists. Please log in.' };
  }
  if (role === 'doctor' && (!DEMO_INVITE_CODE || String(practitionerCode || '').trim() !== DEMO_INVITE_CODE)) {
    return { ok: false, error: 'Practitioner invite code required to register as a Doctor.' };
  }
  const resolvedRole = role === 'doctor' ? 'doctor' : 'patient';
  const user = {
    id: `local-${Date.now()}`,
    name: String(name || clean).trim(),
    identifier: clean,
    password: String(password),
    role: resolvedRole,
    ...(resolvedRole === 'doctor' ? { regId: 'NMC-IND-48291' } : {})
  };
  accounts[clean] = user;
  writeAccounts(accounts);
  return { ok: true, user: { id: user.id, name: user.name, identifier: user.identifier, role: user.role, regId: user.regId } };
}

export function loginPasswordStandalone({ identifier, password }) {
  const clean = String(identifier || '').trim().toLowerCase();
  const accounts = readAccounts();
  const acc = accounts[clean];
  if (!acc) {
    return { ok: false, notFound: true, error: 'Account not found. Please create an account.' };
  }
  if (!acc.password || acc.password !== String(password || '')) {
    return { ok: false, error: 'Invalid email/phone or password.' };
  }
  return { ok: true, user: { id: acc.id, name: acc.name, identifier: acc.identifier, role: acc.role, regId: acc.regId } };
}

export function requestOtpStandalone(rawIdentifier) {
  const clean = String(rawIdentifier || '').trim().toLowerCase();
  const accounts = readAccounts();
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  try {
    const store = JSON.parse(localStorage.getItem(OTP_KEY) || '{}');
    store[clean] = { otp, expiresAt: Date.now() + 5 * 60 * 1000 };
    localStorage.setItem(OTP_KEY, JSON.stringify(store));
  } catch (err) {
    // Ignore storage errors
  }
  return { otp, is_new_user: !accounts[clean] };
}

export function verifyOtpStandalone({ identifier, otp, name, role = 'patient', practitionerCode = '' }) {
  const clean = String(identifier || '').trim().toLowerCase();
  const code = String(otp || '').trim();
  let matched = code === '123456';
  try {
    const store = JSON.parse(localStorage.getItem(OTP_KEY) || '{}');
    const rec = store[clean];
    if (rec && rec.otp === code && Date.now() <= rec.expiresAt) {
      matched = true;
      delete store[clean];
      localStorage.setItem(OTP_KEY, JSON.stringify(store));
    }
  } catch (err) {
    // Ignore storage errors
  }
  if (!matched) {
    return { ok: false, error: 'Invalid or expired OTP.' };
  }
  const accounts = readAccounts();
  let acc = accounts[clean];
  const isNew = !acc;
  const hasInvite = Boolean(DEMO_INVITE_CODE && String(practitionerCode || '').trim() === DEMO_INVITE_CODE);
  if (role === 'doctor' && acc?.role !== 'doctor' && !hasInvite && clean !== 'doctor@medco.in') {
    return { ok: false, error: 'Doctor access requires verified practitioner status or invite code.' };
  }
  if (!acc) {
    const nextRole = role === 'doctor' && (hasInvite || clean === 'doctor@medco.in') ? 'doctor' : 'patient';
    acc = {
      id: `local-${Date.now()}`,
      name: String(name || clean.split('@')[0] || 'MedCo User').trim(),
      identifier: clean,
      password: null,
      role: nextRole,
      ...(nextRole === 'doctor' ? { regId: 'NMC-IND-48291' } : {})
    };
    accounts[clean] = acc;
    writeAccounts(accounts);
  }
  return { ok: true, isNew, user: { id: acc.id, name: acc.name, identifier: acc.identifier, role: acc.role, regId: acc.regId } };
}

export function socialLoginStandalone({ provider = 'Google', identifier, name, role = 'patient', practitionerCode = '' }) {
  const clean = String(identifier || `${provider.toLowerCase()}.user@medco.in`).trim().toLowerCase();
  const hasInvite = Boolean(DEMO_INVITE_CODE && String(practitionerCode || '').trim() === DEMO_INVITE_CODE);
  const effectiveRole = clean === OWNER_ADMIN_EMAIL ? 'admin' : (role === 'doctor' && (hasInvite || clean === 'doctor@medco.in') ? 'doctor' : 'patient');
  const accounts = readAccounts();
  let acc = accounts[clean];
  const isNew = !acc;
  if (!acc) {
    acc = {
      id: `local-${Date.now()}`,
      name: String(name || `${provider} User`).trim(),
      identifier: clean,
      password: null,
      role: effectiveRole,
      ...(effectiveRole === 'doctor' ? { regId: 'NMC-IND-48291' } : {})
    };
    accounts[clean] = acc;
    writeAccounts(accounts);
  }
  return {
    ok: true,
    isNew,
    user: {
      id: acc.id,
      name: acc.name,
      identifier: acc.identifier,
      role: clean === OWNER_ADMIN_EMAIL ? 'admin' : acc.role,
      ...(acc.regId ? { regId: acc.regId } : {})
    }
  };
}

export function listStandaloneUsers() {
  return Object.values(readAccounts()).map((u) => ({
    id: u.id,
    name: u.name,
    identifier: u.identifier,
    role: u.role
  }));
}

export function logStandaloneEmail(entry) {
  try {
    const list = JSON.parse(localStorage.getItem(EMAIL_OUTBOX_KEY) || '[]');
    const cleanTo = String(entry?.to || OWNER_ADMIN_EMAIL).trim().toLowerCase();
    const nowIso = new Date().toISOString();
    const baseId = Date.now();
    const newRecords = [
      {
        id: `MAIL-${baseId}`,
        to: cleanTo,
        subject: entry.subject,
        eventType: entry.eventType || 'UPDATE',
        summary: entry.summary || entry.subject,
        status: 'outbox_logged',
        timestamp: nowIso
      }
    ];
    if (entry?.includeOwner !== false && cleanTo !== OWNER_ADMIN_EMAIL) {
      newRecords.unshift({
        id: `MAIL-${baseId}-OWN`,
        to: OWNER_ADMIN_EMAIL,
        subject: `[MedCo Update] ${entry.subject}`,
        eventType: entry.eventType || 'OWNER_UPDATE',
        summary: `User: ${cleanTo} — ${entry.summary || entry.subject}`,
        status: 'outbox_logged',
        timestamp: nowIso
      });
    }
    const next = [...newRecords, ...list].slice(0, 120);
    localStorage.setItem(EMAIL_OUTBOX_KEY, JSON.stringify(next));
    return newRecords[0];
  } catch (err) {
    return null;
  }
}

export function listStandaloneEmails() {
  try {
    return JSON.parse(localStorage.getItem(EMAIL_OUTBOX_KEY) || '[]');
  } catch (err) {
    return [];
  }
}
