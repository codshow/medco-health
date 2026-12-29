function logStructured(level, event, fields = {}) {
  const payload = {
    timestamp: new Date().toISOString(),
    level: String(level || 'info').toUpperCase(),
    service: 'medco-backend',
    event,
    ...fields
  };
  if (process.env.MEDCO_QUIET_LOGS === '1') return payload;
  const line = JSON.stringify(payload);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
  return payload;
}

module.exports = { logStructured };
