const { logStructured } = require('./logger');

class BackgroundJobQueue {
  constructor() {
    this.queue = [];
    this.completed = 0;
    this.failed = 0;
    this.processing = 0;
    this.recentJobs = [];
  }

  enqueue(type, payload, handler, { maxAttempts = 3, syncInTest = false } = {}) {
    const job = {
      id: `JOB-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      type,
      payloadSummary: payload?.subject || payload?.label || type,
      attempts: 0,
      maxAttempts,
      status: 'queued',
      createdAt: new Date().toISOString()
    };
    this.recentJobs.unshift(job);
    if (this.recentJobs.length > 40) this.recentJobs.pop();

    const runAttempt = async () => {
      this.processing += 1;
      job.attempts += 1;
      job.status = 'running';
      try {
        await handler(payload);
        job.status = 'completed';
        job.finishedAt = new Date().toISOString();
        this.completed += 1;
      } catch (err) {
        if (job.attempts < job.maxAttempts) {
          job.status = 'retrying';
          const delayMs = 200 * Math.pow(2, job.attempts);
          setTimeout(runAttempt, delayMs).unref?.();
        } else {
          job.status = 'failed';
          job.error = err?.message || 'Job failed';
          this.failed += 1;
          logStructured('error', 'job_failed', { jobId: job.id, type, error: job.error });
        }
      } finally {
        this.processing = Math.max(0, this.processing - 1);
      }
    };

    if (syncInTest || process.env.MEDCO_SYNC_JOBS === '1') {
      return runAttempt().then(() => job);
    }

    setImmediate(() => {
      runAttempt().catch(() => {});
    });
    return Promise.resolve(job);
  }

  getStats() {
    return {
      queued: this.recentJobs.filter((j) => j.status === 'queued' || j.status === 'retrying').length,
      processing: this.processing,
      completed: this.completed,
      failed: this.failed,
      recentJobs: this.recentJobs.slice(0, 10)
    };
  }
}

const jobQueue = new BackgroundJobQueue();

module.exports = {
  BackgroundJobQueue,
  jobQueue
};
