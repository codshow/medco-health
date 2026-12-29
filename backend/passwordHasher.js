const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const ARGON2_PARAMS = {
  memory: 19456, // 19 MiB OWASP recommendation
  passes: 2,
  parallelism: 1,
  tagLength: 32
};

function hasNativeArgon2() {
  return typeof crypto.argon2Sync === 'function';
}

function hashPassword(plainPassword) {
  const secret = String(plainPassword ?? '');
  const salt = crypto.randomBytes(16);

  if (hasNativeArgon2()) {
    const derived = crypto.argon2Sync('argon2id', {
      message: secret,
      nonce: salt,
      parallelism: ARGON2_PARAMS.parallelism,
      tagLength: ARGON2_PARAMS.tagLength,
      memory: ARGON2_PARAMS.memory,
      passes: ARGON2_PARAMS.passes
    });
    return `$argon2id$v=19$m=${ARGON2_PARAMS.memory},t=${ARGON2_PARAMS.passes},p=${ARGON2_PARAMS.parallelism}$${salt.toString('base64')}$${derived.toString('base64')}`;
  }

  const scryptDerived = crypto.scryptSync(secret, salt, 32);
  return `$scrypt$n=16384,r=8,p=1$${salt.toString('base64')}$${scryptDerived.toString('base64')}`;
}

function verifyPassword(plainPassword, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const secret = String(plainPassword ?? '');

  if (storedHash.startsWith('$argon2id$') && hasNativeArgon2()) {
    const parts = storedHash.split('$');
    if (parts.length !== 6) return false;
    const paramPairs = Object.fromEntries(
      parts[3].split(',').map((kv) => {
        const [k, v] = kv.split('=');
        return [k, Number(v)];
      })
    );
    const salt = Buffer.from(parts[4], 'base64');
    const expected = Buffer.from(parts[5], 'base64');
    const derived = crypto.argon2Sync('argon2id', {
      message: secret,
      nonce: salt,
      parallelism: paramPairs.p || 1,
      tagLength: expected.length || 32,
      memory: paramPairs.m || ARGON2_PARAMS.memory,
      passes: paramPairs.t || ARGON2_PARAMS.passes
    });
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  }

  if (storedHash.startsWith('$scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 5) return false;
    const salt = Buffer.from(parts[3], 'base64');
    const expected = Buffer.from(parts[4], 'base64');
    const derived = crypto.scryptSync(secret, salt, expected.length || 32);
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  }

  if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$') || storedHash.startsWith('$2y$')) {
    try {
      return bcrypt.compareSync(secret, storedHash);
    } catch (err) {
      return false;
    }
  }

  return false;
}

function needsRehash(storedHash) {
  return Boolean(storedHash) && hasNativeArgon2() && !String(storedHash).startsWith('$argon2id$');
}

module.exports = {
  hashPassword,
  verifyPassword,
  needsRehash,
  hasNativeArgon2
};
