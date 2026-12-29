const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { sharedCache } = require('./redisCache');

const isProdEnv = process.env.NODE_ENV === 'production';
const rawJwtSecret = String(process.env.JWT_SECRET || '').trim();
const isValidProdJwt = rawJwtSecret.length >= 16 && rawJwtSecret !== 'medco-dev-secret-change-in-production-2026';

function resolveJwtSecret() {
  if (isValidProdJwt || (!isProdEnv && rawJwtSecret)) {
    return rawJwtSecret;
  }
  if (isProdEnv) {
    const entropyParts = [
      process.env.MONGO_URI,
      process.env.SMTP_PASS,
      process.env.GROQ_API_KEY,
      process.env.ADMIN_PASSWORD,
      process.env.RENDER_SERVICE_ID
    ].filter(Boolean);
    console.warn('⚠️  JWT_SECRET env var missing in production; deriving runtime 256-bit key. Set JWT_SECRET in Render Environment for best security.');
    if (entropyParts.length > 0) {
      return crypto.createHmac('sha256', 'medco-prod-jwt-kdf-v1').update(entropyParts.join('|')).digest('hex');
    }
    return crypto.randomBytes(48).toString('hex');
  }
  return 'medco-dev-secret-change-in-production-2026';
}

const JWT_SECRET = resolveJwtSecret();
const PAYMENT_SECRET = String(process.env.RAZORPAY_KEY_SECRET || '').trim() || 'medco-sandbox-razorpay-secret-2026';
const SESSION_IDLE_MINUTES = Math.max(2, Number(process.env.SESSION_IDLE_MINUTES) || 15);

function getCookieOptions(req) {
  const isHttps = isProdEnv || Boolean(req?.secure) || String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase() === 'https';
  return {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: Boolean(isHttps),
    maxAge: 12 * 3600 * 1000
  };
}

function isCallerPrivileged(user) {
  if (!user) return false;
  const id = String(user.identifier || '').trim().toLowerCase();
  return user.role === 'doctor' || (user.role === 'admin' && id === ADMIN_EMAIL);
}

function signToken(payload, expiresIn = '12h') {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      cookies[k] = v;
    }
  });
  return cookies;
}

function extractToken(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies.medco_token || null;
}

function authenticateOptional(req, res, next) {
  const token = extractToken(req);
  if (token) {
    try {
      req.user = verifyToken(token);
    } catch (err) {
      req.user = null;
    }
  } else {
    req.user = null;
  }
  next();
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ success: false, error: 'Authentication token required.' });
  }
  try {
    req.user = verifyToken(token);
    return next();
  } catch (err) {
    return res.status(401).json({ success: false, error: 'Invalid or expired session token.' });
  }
}

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'kumarishav1456@gmail.com').trim().toLowerCase();

function requireDoctor(req, res, next) {
  return requireAuth(req, res, () => {
    if (!req.user || !['doctor', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Practitioner (doctor) privileges required.' });
    }
    return next();
  });
}

function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    const id = String(req.user?.identifier || '').trim().toLowerCase();
    if (!req.user || req.user.role !== 'admin' || id !== ADMIN_EMAIL) {
      return res.status(403).json({
        success: false,
        error: `Restricted: Admin Console access is allowed only for ${ADMIN_EMAIL}.`
      });
    }
    return next();
  });
}

function securityHeadersMiddleware(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(self), camera=(self), bluetooth=(self)');
  next();
}

function createRateLimiter({ windowMs = 60000, max = 120, prefix = 'rl' } = {}) {
  const windowSecs = Math.max(1, Math.ceil(windowMs / 1000));
  return async (req, res, next) => {
    const ip = req.ip || req.connection?.remoteAddress || 'local';
    const key = `${prefix}:${ip}`;
    try {
      const count = await sharedCache.incrWithWindow(key, windowSecs);
      res.setHeader('RateLimit-Limit', String(max));
      res.setHeader('RateLimit-Remaining', String(Math.max(0, max - count)));
      if (count > max) {
        res.setHeader('Retry-After', String(windowSecs));
        return res.status(429).json({
          success: false,
          error: 'Too many requests. Please slow down and try again shortly.'
        });
      }
      return next();
    } catch (err) {
      return next();
    }
  };
}

function createPaymentOrder({ amountInr, bookingMeta }) {
  const orderId = 'order_' + crypto.randomBytes(8).toString('hex');
  return {
    orderId,
    amount: Math.round(Number(amountInr) * 100),
    currency: 'INR',
    keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_medco_sandbox',
    bookingMeta,
    createdAt: new Date().toISOString()
  };
}

function generatePaymentSignature(orderId, paymentId) {
  return crypto
    .createHmac('sha256', PAYMENT_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

function verifyPaymentSignature(orderId, paymentId, signature) {
  if (!orderId || !paymentId || !signature) return false;
  const expected = generatePaymentSignature(orderId, paymentId);
  const sigBuf = Buffer.from(String(signature));
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

module.exports = {
  ADMIN_EMAIL,
  SESSION_IDLE_MINUTES,
  getCookieOptions,
  isCallerPrivileged,
  signToken,
  verifyToken,
  authenticateOptional,
  requireAuth,
  requireDoctor,
  requireAdmin,
  securityHeadersMiddleware,
  createRateLimiter,
  createPaymentOrder,
  generatePaymentSignature,
  verifyPaymentSignature
};
