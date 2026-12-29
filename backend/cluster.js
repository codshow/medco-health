const cluster = require('cluster');
const os = require('os');
const { createApp } = require('./server');
const { logStructured } = require('./logger');

const WORKERS = Math.max(1, Number(process.env.CLUSTER_WORKERS) || Math.min(4, os.cpus().length));
const PORT = Number(process.env.PORT) || 5001;
const HOST = '0.0.0.0';

if (cluster.isPrimary && WORKERS > 1) {
  logStructured('info', 'cluster_primary_started', { pid: process.pid, workers: WORKERS });
  for (let i = 0; i < WORKERS; i += 1) {
    cluster.fork();
  }
  cluster.on('exit', (worker, code) => {
    logStructured('warn', 'cluster_worker_exited', { pid: worker.process.pid, code });
    cluster.fork();
  });
} else {
  createApp()
    .then(({ app }) => {
      const server = app.listen(PORT, HOST, () => {
        logStructured('info', 'server_listening', { pid: process.pid, port: PORT, workerId: cluster.worker?.id || 'primary' });
      });
      const shutdown = () => server.close(() => process.exit(0));
      process.on('SIGTERM', shutdown);
      process.on('SIGINT', shutdown);
    })
    .catch((err) => {
      logStructured('error', 'server_boot_failed', { error: err.message });
      process.exit(1);
    });
}
