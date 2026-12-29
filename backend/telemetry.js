const crypto = require('crypto');

const MAX_SAMPLES = 500;
const latencySamples = [];
const routeLatencies = new Map();
const recentSpans = [];

function parseTraceParent(headerVal) {
  const parts = String(headerVal || '').trim().split('-');
  if (parts.length === 4 && /^[0-9a-f]{32}$/i.test(parts[1])) {
    return { traceId: parts[1].toLowerCase(), parentSpanId: parts[2].toLowerCase() };
  }
  return {
    traceId: crypto.randomBytes(16).toString('hex'),
    parentSpanId: null
  };
}

function createSpan(name, { traceId, parentSpanId = null, attributes = {} } = {}) {
  return {
    name,
    traceId: traceId || crypto.randomBytes(16).toString('hex'),
    spanId: crypto.randomBytes(8).toString('hex'),
    parentSpanId,
    startNs: process.hrtime.bigint(),
    startTimeUnixNano: String(BigInt(Date.now()) * 1000000n),
    attributes
  };
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function endSpan(span, extraAttrs = {}, statusCode = 200) {
  const endNs = process.hrtime.bigint();
  const durationMs = Number(endNs - span.startNs) / 1e6;

  latencySamples.push({ durationMs, statusCode, timestamp: Date.now() });
  if (latencySamples.length > MAX_SAMPLES) latencySamples.shift();

  const routeKey = span.name;
  const list = routeLatencies.get(routeKey) || [];
  list.push(durationMs);
  if (list.length > 100) list.shift();
  routeLatencies.set(routeKey, list);

  const finalized = {
    name: span.name,
    traceId: span.traceId,
    spanId: span.spanId,
    parentSpanId: span.parentSpanId,
    durationMs: Number(durationMs.toFixed(2)),
    statusCode,
    attributes: { ...span.attributes, ...extraAttrs }
  };

  recentSpans.unshift(finalized);
  if (recentSpans.length > 50) recentSpans.pop();

  const otlpEndpoint = String(process.env.OTEL_EXPORTER_OTLP_ENDPOINT || '').trim();
  if (otlpEndpoint && typeof fetch === 'function') {
    const otlpBody = {
      resourceSpans: [
        {
          resource: {
            attributes: [{ key: 'service.name', value: { stringValue: 'medco-backend' } }]
          },
          scopeSpans: [
            {
              scope: { name: 'medco-otel-tracer', version: '1.0.0' },
              spans: [
                {
                  traceId: finalized.traceId,
                  spanId: finalized.spanId,
                  name: finalized.name,
                  kind: 2,
                  startTimeUnixNano: span.startTimeUnixNano,
                  endTimeUnixNano: String(BigInt(Date.now()) * 1000000n),
                  attributes: Object.entries(finalized.attributes).map(([k, v]) => ({
                    key: k,
                    value: { stringValue: String(v) }
                  }))
                }
              ]
            }
          ]
        }
      ]
    };
    fetch(otlpEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(2500) : undefined,
      body: JSON.stringify(otlpBody)
    }).catch(() => {});
  }

  return finalized;
}

function getTelemetrySummary() {
  const durations = latencySamples.map((s) => s.durationMs).sort((a, b) => a - b);
  const errors = latencySamples.filter((s) => s.statusCode >= 500).length;
  const avgMs = durations.length ? Number((durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(2)) : 0;

  const topRoutes = Array.from(routeLatencies.entries())
    .map(([route, vals]) => {
      const sorted = [...vals].sort((a, b) => a - b);
      return {
        route,
        count: vals.length,
        p95Ms: percentile(sorted, 95)
      };
    })
    .sort((a, b) => b.p95Ms - a.p95Ms)
    .slice(0, 6);

  return {
    otelEnabled: true,
    otlpExporterConfigured: Boolean(process.env.OTEL_EXPORTER_OTLP_ENDPOINT),
    sampleCount: durations.length,
    p50Ms: percentile(durations, 50),
    p95Ms: percentile(durations, 95),
    p99Ms: percentile(durations, 99),
    avgMs,
    errorRatePercent: durations.length ? Number(((errors / durations.length) * 100).toFixed(2)) : 0,
    topRoutes,
    recentTraces: recentSpans.slice(0, 8)
  };
}

module.exports = {
  parseTraceParent,
  createSpan,
  endSpan,
  getTelemetrySummary
};
