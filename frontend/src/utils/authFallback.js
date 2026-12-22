/**
 * Client-side standalone account vault used strictly when no MedCo backend server
 * is reachable (e.g. static frontend preview on Vercel without REACT_APP_API_URL).
 */

const VAULT_KEY = 'medco_standalone_accounts';
const OTP_KEY = 'medco_standalone_otps';

const SEEDED_ACCOUNTS = {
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
};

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

export function registerStandalone({ name, identifier, password, role = 'patient' }) {
  const clean = String(identifier || '').trim().toLowerCase();
  const accounts = readAccounts();
  if (accounts[clean]) {
    return { ok: false, error: 'Account already exists. Please log in.' };
  }
  const user = {
    id: `local-${Date.now()}`,
    name: String(name || clean).trim(),
    identifier: clean,
    password: String(password),
    role,
    ...(role === 'doctor' ? { regId: 'NMC-IND-48291' } : {})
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

export function verifyOtpStandalone({ identifier, otp, name, role = 'patient' }) {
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
  if (!acc) {
    acc = {
      id: `local-${Date.now()}`,
      name: String(name || clean.split('@')[0] || 'MedCo User').trim(),
      identifier: clean,
      password: null,
      role,
      ...(role === 'doctor' ? { regId: 'NMC-IND-48291' } : {})
    };
    accounts[clean] = acc;
    writeAccounts(accounts);
  }
  return { ok: true, isNew, user: { id: acc.id, name: acc.name, identifier: acc.identifier, role: acc.role, regId: acc.regId } };
}

export function socialLoginStandalone({ provider = 'Google', identifier, name, role = 'patient' }) {
  const clean = String(identifier || `${provider.toLowerCase()}.user@medco.in`).trim().toLowerCase();
  const accounts = readAccounts();
  let acc = accounts[clean];
  if (!acc) {
    acc = {
      id: `local-${Date.now()}`,
      name: String(name || `${provider} User`).trim(),
      identifier: clean,
      password: null,
      role
    };
    accounts[clean] = acc;
    writeAccounts(accounts);
  }
  return { ok: true, user: { id: acc.id, name: acc.name, identifier: acc.identifier, role: acc.role } };
}
