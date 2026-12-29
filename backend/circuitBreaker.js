class CircuitBreaker {
  constructor(name, { failureThreshold = 3, resetTimeoutMs = 30000 } = {}) {
    this.name = name;
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
    this.state = 'CLOSED';
    this.failures = 0;
    this.lastFailureAt = null;
    this.openedAt = null;
    this.totalSuccess = 0;
    this.totalFailures = 0;
  }

  canExecute() {
    if (this.state === 'OPEN') {
      if (Date.now() - this.openedAt >= this.resetTimeoutMs) {
        this.state = 'HALF_OPEN';
        return true;
      }
      return false;
    }
    return true;
  }

  onSuccess() {
    this.failures = 0;
    this.state = 'CLOSED';
    this.totalSuccess += 1;
  }

  onFailure() {
    this.failures += 1;
    this.totalFailures += 1;
    this.lastFailureAt = new Date().toISOString();
    if (this.failures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.openedAt = Date.now();
    }
  }

  async exec(fn, fallbackFn = null) {
    if (!this.canExecute()) {
      if (typeof fallbackFn === 'function') {
        return fallbackFn(new Error(`Circuit breaker OPEN for ${this.name}`));
      }
      throw new Error(`Service temporarily unavailable (${this.name} circuit OPEN).`);
    }
    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      if (typeof fallbackFn === 'function') {
        return fallbackFn(err);
      }
      throw err;
    }
  }

  getStatus() {
    return {
      name: this.name,
      state: this.state,
      failures: this.failures,
      totalSuccess: this.totalSuccess,
      totalFailures: this.totalFailures,
      lastFailureAt: this.lastFailureAt
    };
  }
}

const breakers = {
  groqAI: new CircuitBreaker('groqAI', { failureThreshold: 3, resetTimeoutMs: 30000 }),
  smtpRelay: new CircuitBreaker('smtpRelay', { failureThreshold: 3, resetTimeoutMs: 25000 }),
  googleOAuth: new CircuitBreaker('googleOAuth', { failureThreshold: 3, resetTimeoutMs: 30000 })
};

function getAllBreakerStatuses() {
  return Object.fromEntries(Object.entries(breakers).map(([k, b]) => [k, b.getStatus()]));
}

module.exports = {
  CircuitBreaker,
  breakers,
  getAllBreakerStatuses
};
