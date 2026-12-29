const net = require('net');
const tls = require('tls');

function encodeRespCommand(args) {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const str = String(arg);
    out += `$${Buffer.byteLength(str, 'utf8')}\r\n${str}\r\n`;
  }
  return out;
}

function parseRespReply(buf) {
  const str = buf.toString('utf8');
  if (!str) return { done: false };
  const lineEnd = str.indexOf('\r\n');
  if (lineEnd === -1) return { done: false };
  const prefix = str[0];
  const line = str.slice(1, lineEnd);

  if (prefix === '+' || prefix === '-') {
    return { done: true, value: prefix === '-' ? new Error(line) : line };
  }
  if (prefix === ':') {
    return { done: true, value: Number(line) };
  }
  if (prefix === '$') {
    const len = Number(line);
    if (len === -1) return { done: true, value: null };
    const start = lineEnd + 2;
    if (buf.length < start + len + 2) return { done: false };
    return { done: true, value: buf.slice(start, start + len).toString('utf8') };
  }
  return { done: true, value: line };
}

class RedisCacheStore {
  constructor() {
    this.redisUrl = String(process.env.REDIS_URL || '').trim();
    this.memory = new Map();
    this.counters = new Map();
    this.stats = {
      mode: this.redisUrl ? 'redis' : 'memory-lru',
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      redisConnected: false,
      lastError: null
    };
  }

  async sendRedisCommand(args, timeoutMs = 1500) {
    if (!this.redisUrl) throw new Error('REDIS_URL not configured');
    const parsed = new URL(this.redisUrl);
    const useTls = parsed.protocol === 'rediss:';
    const port = Number(parsed.port) || 6379;
    const host = parsed.hostname || '127.0.0.1';
    const password = parsed.password ? decodeURIComponent(parsed.password) : '';
    const username = parsed.username ? decodeURIComponent(parsed.username) : '';

    return new Promise((resolve, reject) => {
      const socket = useTls
        ? tls.connect({ host, port, rejectUnauthorized: false })
        : net.createConnection({ host, port });

      let buffer = Buffer.alloc(0);
      let authed = !password;
      let timer = setTimeout(() => {
        socket.destroy();
        reject(new Error('Redis timeout'));
      }, timeoutMs);

      const finish = (err, val) => {
        clearTimeout(timer);
        socket.destroy();
        if (err) {
          this.stats.lastError = err.message;
          this.stats.redisConnected = false;
          reject(err);
        } else {
          this.stats.redisConnected = true;
          this.stats.lastError = null;
          resolve(val);
        }
      };

      socket.on('error', (err) => finish(err));
      socket.on('connect', () => {
        if (password) {
          const authArgs = username && username !== 'default' ? ['AUTH', username, password] : ['AUTH', password];
          socket.write(encodeRespCommand(authArgs));
        } else {
          socket.write(encodeRespCommand(args));
        }
      });

      socket.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        const res = parseRespReply(buffer);
        if (!res.done) return;
        if (!authed) {
          if (res.value instanceof Error) return finish(res.value);
          authed = true;
          buffer = Buffer.alloc(0);
          socket.write(encodeRespCommand(args));
          return;
        }
        if (res.value instanceof Error) return finish(res.value);
        return finish(null, res.value);
      });
    });
  }

  getMemory(key) {
    const entry = this.memory.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.memory.delete(key);
      return null;
    }
    // LRU touch
    this.memory.delete(key);
    this.memory.set(key, entry);
    return entry.value;
  }

  setMemory(key, value, ttlSeconds = 60) {
    if (this.memory.size >= 500) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey) this.memory.delete(oldestKey);
    }
    this.memory.set(key, {
      value,
      expiresAt: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null
    });
  }

  async getJson(key) {
    if (this.redisUrl) {
      try {
        const raw = await this.sendRedisCommand(['GET', key]);
        if (raw !== null) {
          this.stats.hits += 1;
          return JSON.parse(raw);
        }
      } catch (err) {
        // Fallback smoothly to local LRU
      }
    }
    const local = this.getMemory(key);
    if (local !== null) {
      this.stats.hits += 1;
      return local;
    }
    this.stats.misses += 1;
    return null;
  }

  async setJson(key, value, ttlSeconds = 60) {
    this.stats.sets += 1;
    this.setMemory(key, value, ttlSeconds);
    if (this.redisUrl) {
      try {
        await this.sendRedisCommand(['SET', key, JSON.stringify(value), 'EX', String(Math.max(1, ttlSeconds))]);
      } catch (err) {
        // Non-blocking cache error
      }
    }
  }

  async del(key) {
    this.stats.deletes += 1;
    this.memory.delete(key);
    if (this.redisUrl) {
      try {
        await this.sendRedisCommand(['DEL', key]);
      } catch (err) {
        // Ignore
      }
    }
  }

  async delByPrefix(prefix) {
    for (const k of Array.from(this.memory.keys())) {
      if (k.startsWith(prefix)) this.memory.delete(k);
    }
    this.stats.deletes += 1;
  }

  async incrWithWindow(key, windowSeconds = 60) {
    if (this.redisUrl) {
      try {
        const count = Number(await this.sendRedisCommand(['INCR', key]));
        if (count === 1) {
          await this.sendRedisCommand(['EXPIRE', key, String(windowSeconds)]);
        }
        return count;
      } catch (err) {
        // Fallback to local counter
      }
    }
    const now = Date.now();
    const rec = this.counters.get(key);
    if (!rec || now > rec.resetAt) {
      this.counters.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
      return 1;
    }
    rec.count += 1;
    return rec.count;
  }

  getStats() {
    const totalLookups = this.stats.hits + this.stats.misses;
    return {
      ...this.stats,
      cachedKeys: this.memory.size,
      hitRatePercent: totalLookups > 0 ? Number(((this.stats.hits / totalLookups) * 100).toFixed(1)) : 0
    };
  }
}

const sharedCache = new RedisCacheStore();

module.exports = {
  RedisCacheStore,
  sharedCache
};
