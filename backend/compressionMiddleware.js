const zlib = require('zlib');

function brotliCompressionMiddleware(req, res, next) {
  if (req.path === '/api/events' || req.method === 'HEAD') {
    return next();
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '').toLowerCase();
  const useBrotli = acceptEncoding.includes('br');
  const useGzip = !useBrotli && acceptEncoding.includes('gzip');

  if (!useBrotli && !useGzip) {
    return next();
  }

  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);

  function compressAndSend(payload, isJson = false) {
    if (res.headersSent || res.getHeader('Content-Encoding')) {
      return isJson ? originalJson(payload) : originalSend(payload);
    }

    let rawBuffer;
    if (Buffer.isBuffer(payload)) {
      rawBuffer = payload;
    } else if (isJson || (payload && typeof payload === 'object')) {
      rawBuffer = Buffer.from(JSON.stringify(payload), 'utf8');
      if (!res.getHeader('Content-Type')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
    } else {
      rawBuffer = Buffer.from(String(payload ?? ''), 'utf8');
    }

    if (rawBuffer.length < 256) {
      return isJson ? originalJson(payload) : originalSend(payload);
    }

    const existingVary = res.getHeader('Vary');
    if (!existingVary) res.setHeader('Vary', 'Accept-Encoding');

    if (useBrotli) {
      return zlib.brotliCompress(
        rawBuffer,
        { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
        (err, compressed) => {
          if (err || !compressed || res.headersSent) {
            return isJson ? originalJson(payload) : originalSend(payload);
          }
          res.setHeader('Content-Encoding', 'br');
          res.setHeader('Content-Length', compressed.length);
          return originalSend(compressed);
        }
      );
    }

    return zlib.gzip(rawBuffer, (err, compressed) => {
      if (err || !compressed || res.headersSent) {
        return isJson ? originalJson(payload) : originalSend(payload);
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', compressed.length);
      return originalSend(compressed);
    });
  }

  res.json = (body) => compressAndSend(body, true);
  res.send = (body) => {
    if (typeof body === 'string') {
      return compressAndSend(body, false);
    }
    return originalSend(body);
  };

  return next();
}

module.exports = { brotliCompressionMiddleware };
