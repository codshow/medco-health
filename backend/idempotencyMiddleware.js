const { sharedCache } = require('./redisCache');

function idempotencyMiddleware(req, res, next) {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) {
    return next();
  }
  const key = String(req.headers['idempotency-key'] || '').trim();
  if (!key) {
    return next();
  }

  const actor = String(req.user?.identifier || req.ip || 'anon').toLowerCase();
  const cacheKey = `idem:${actor}:${req.method}:${req.originalUrl}:${key}`;

  sharedCache
    .getJson(cacheKey)
    .then((cached) => {
      if (cached) {
        res.setHeader('X-Idempotency-Replayed', 'true');
        return res.status(cached.status || 200).json(cached.body);
      }

      const originalJson = res.json.bind(res);
      res.json = (body) => {
        if (res.statusCode >= 200 && res.statusCode < 500) {
          sharedCache.setJson(cacheKey, { status: res.statusCode, body }, 600).catch(() => {});
        }
        return originalJson(body);
      };
      return next();
    })
    .catch(() => next());
}

module.exports = { idempotencyMiddleware };
