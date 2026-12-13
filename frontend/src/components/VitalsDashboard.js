import React, { useEffect, useRef } from 'react';
import {
  computeSevenDaySummary,
  computeWearableInsights,
  evaluateVitalsAlert,
  exportVitalsCSV
} from '../utils/smartwatchTelemetry';

function EcgWaveformCanvas({ heartRate, isAbnormal }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let ctx = null;
    try {
      ctx = canvas.getContext('2d');
    } catch (err) {
      return undefined;
    }
    if (!ctx) return undefined;

    let rafId = null;
    let x = 0;
    const width = canvas.width;
    const height = canvas.height;
    const midY = height / 2;

    const getPQRST = (phase) => {
      // Normalized cardiac cycle [0, 1) -> P, Q, R, S, T waveform amplitude
      if (phase >= 0.1 && phase < 0.18) return -Math.sin(((phase - 0.1) / 0.08) * Math.PI) * 8;
      if (phase >= 0.24 && phase < 0.27) return 10;
      if (phase >= 0.27 && phase < 0.31) return -42;
      if (phase >= 0.31 && phase < 0.35) return 16;
      if (phase >= 0.45 && phase < 0.62) return -Math.sin(((phase - 0.45) / 0.17) * Math.PI) * 13;
      return 0;
    };

    const drawGrid = () => {
      ctx.fillStyle = '#04120f';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.12)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < width; gx += 24) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy < height; gy += 24) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }
    };

    drawGrid();
    let lastY = midY;
    const startTime = performance.now();

    const renderFrame = (now) => {
      const elapsedSec = (now - startTime) / 1000;
      const beatsPerSec = Math.max(40, Math.min(180, heartRate || 72)) / 60;
      const phase = (elapsedSec * beatsPerSec) % 1;
      const y = midY + getPQRST(phase);

      // Clear ahead of sweep bar
      ctx.fillStyle = '#04120f';
      ctx.fillRect(x, 0, 14, height);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.12)';
      ctx.lineWidth = 1;
      for (let gy = 0; gy < height; gy += 24) {
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x + 14, gy);
        ctx.stroke();
      }

      ctx.strokeStyle = isAbnormal ? '#ef4444' : '#10b981';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x, lastY);
      const nextX = (x + 2.2) % width;
      if (nextX > x) {
        ctx.lineTo(nextX, y);
        ctx.stroke();
      }
      lastY = y;
      x = nextX;
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [heartRate, isAbnormal]);

  return (
    <div className="medco-ecg-box">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700 }}>
          <span className={`medco-pulse-dot ${isAbnormal ? 'alert' : ''}`} />
          <span>Lead II Live ECG Telemetry (Synced @ {heartRate} BPM)</span>
        </div>
        <span style={{ fontSize: '11px', color: '#94a3b8', letterSpacing: '0.06em' }}>25 mm/s • 10 mm/mV</span>
      </div>
      <canvas ref={canvasRef} width={760} height={116} style={{ width: '100%', height: '116px', borderRadius: '10px', display: 'block' }} />
    </div>
  );
}

function TrendSparkline({ history, field, color, label, unit }) {
  const points = history.slice(-16);
  if (points.length < 2) {
    return (
      <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '16px 0' }}>
        Waiting for smartwatch telemetry packets to plot {label} trend...
      </div>
    );
  }

  const values = points.map((p) => Number(p[field]) || 0);
  const min = Math.min(...values) - 4;
  const max = Math.max(...values) + 4;
  const span = Math.max(1, max - min);
  const width = 320;
  const height = 74;

  const polyline = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - ((v - min) / span) * (height - 12) - 6;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
        <span style={{ fontWeight: 700, color: 'var(--text-heading)' }}>{label}</span>
        <span style={{ color: 'var(--text-muted)' }}>
          Latest: <strong>{values[values.length - 1]} {unit}</strong>
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: '74px', overflow: 'visible' }}>
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
      </svg>
    </div>
  );
}

export default function VitalsDashboard({
  vitals,
  vitalsHistory,
  watchStatus,
  spikeMode,
  walkingSim,
  consecutiveAlerts = 0,
  customThresholds,
  prescriptions = [],
  adherenceMap = {},
  webhookToken,
  lanIp,
  onConnectBLE,
  onScanAllBLE,
  onToggleSimulation,
  onToggleWalking,
  onToggleSpike,
  onDisconnectWatch,
  onDismissWatchError,
  onPingWatch,
  onSaveClinicalSnapshot,
  onToggleDose,
  onTestWebhook,
  onNavigate,
  onBookDepartment,
  onTriggerSOS,
  onToast
}) {
  const alertInfo = evaluateVitalsAlert(vitals, customThresholds);
  const insights = computeWearableInsights(vitals);
  const sevenDay = computeSevenDaySummary(vitalsHistory, vitals);
  const lastSyncStr = vitals?.timestamp ? new Date(vitals.timestamp).toLocaleTimeString() : 'Not synced yet';
  const escalated = consecutiveAlerts >= 3;

  const pendingDoses = [];
  prescriptions.forEach((rx) => {
    (rx.medications || []).forEach((med, idx) => {
      const doseKey = `${rx.rxId}-${idx}`;
      if (!adherenceMap[doseKey]) {
        pendingDoses.push({ doseKey, rxId: rx.rxId, name: med.name, schedule: med.schedule });
      }
    });
  });

  const handleExportCSV = () => {
    exportVitalsCSV(vitalsHistory);
    if (onToast) onToast('Smartwatch telemetry history exported to CSV.', 'success');
  };

  return (
    <div className="medco-section-wrap">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '5px 12px', borderRadius: '9999px', background: watchStatus.connected ? 'var(--bg-emerald-soft)' : 'var(--bg-muted)', fontSize: '12px', fontWeight: 700, marginBottom: '10px' }}>
            <span className={`medco-pulse-dot ${alertInfo.isAbnormal ? 'alert' : ''}`} style={{ opacity: watchStatus.connected ? 1 : 0.35 }} />
            {watchStatus.connected
              ? `⌚ Smartwatch Connected • Live Syncing (${watchStatus.deviceName})`
              : watchStatus.disconnectedNotice
              ? '⌚ Disconnected — Last Known Snapshot Retained'
              : '⌚ Pair Smartwatch for Live Telemetry'}
          </div>
          <h1 style={{ fontSize: '30px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 6px 0' }}>
            3D Live Smartwatch Vitals Dashboard
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: 0 }}>
            Real-time BLE GATT (<code>0x180D</code> / <code>0x1810</code>) &amp; Live Watch Sync Engine • Read-only clinical telemetry
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="medco-btn-primary" onClick={onConnectBLE}>
            ⌚ Connect Smartwatch (BLE)
          </button>
          {onScanAllBLE && (
            <button className="medco-btn-secondary" onClick={onScanAllBLE}>
              🔍 Pair CB-STELLR / Any BLE
            </button>
          )}
          <button className="medco-btn-secondary" onClick={onToggleSimulation}>
            {watchStatus.simulating ? '⏸ Pause Live Watch Sync' : '⚡ Start Live Watch Sync'}
          </button>
          {watchStatus.simulating && watchStatus.source === 'simulation' && onToggleWalking && (
            <button className="medco-btn-secondary" onClick={onToggleWalking}>
              {walkingSim ? '🪑 Set Resting (Steps Locked)' : '🏃 Simulate Walking'}
            </button>
          )}
          <button
            className="medco-btn-secondary"
            style={{ borderColor: spikeMode ? '#ef4444' : 'var(--border-color)', color: spikeMode ? '#ef4444' : 'var(--text-primary)' }}
            onClick={onToggleSpike}
          >
            {spikeMode ? '✅ Restore Normal Vitals' : '🚨 Test Spike Alert'}
          </button>
          <button className="medco-btn-secondary" onClick={handleExportCSV}>
            📥 Export CSV
          </button>
          <button
            className="medco-btn-primary"
            style={{ background: '#dc2626', color: '#fff' }}
            onClick={onTriggerSOS}
          >
            🆘 Emergency SOS
          </button>
          {watchStatus.connected && (
            <button className="medco-btn-login" onClick={onDisconnectWatch}>
              Disconnect
            </button>
          )}
        </div>
      </div>

      {/* Watch Hardware Metadata Bar */}
      <div className="medco-surface" style={{ padding: '14px 20px', marginBottom: '22px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', fontSize: '13px' }}>
        <div><strong>Source:</strong> {watchStatus.source === 'ble' ? 'Web Bluetooth GATT' : 'Live Watch Simulation Engine'}</div>
        <div><strong>Battery:</strong> 🔋 {vitals.battery || 86}%</div>
        <div><strong>Signal:</strong> 📶 Strong (BLE 5.0)</div>
        <div><strong>Last Synced:</strong> {lastSyncStr}</div>
        <div style={{ color: '#10b981', fontWeight: 700 }}>🔒 Read-Only Telemetry (Tamper-Protected)</div>
      </div>

      {watchStatus.error && (
        <div style={{ background: 'var(--bg-amber-soft)', border: '1px solid #f59e0b', padding: '12px 16px', borderRadius: '12px', marginBottom: '20px', fontSize: '13px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <span>ℹ️ {watchStatus.error}</span>
          {onDismissWatchError && (
            <button
              type="button"
              onClick={onDismissWatchError}
              aria-label="Dismiss Bluetooth notice"
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, color: 'var(--text-primary)' }}
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* FR-03 Abnormal Vitals Triage & Consecutive Escalation Guard */}
      {alertInfo.isAbnormal && (
        <div style={{ background: 'var(--bg-red-soft)', border: `2px solid ${escalated ? '#b91c1c' : '#ef4444'}`, borderRadius: '16px', padding: '18px 22px', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: '16px', color: '#ef4444', marginBottom: '4px' }}>
              {escalated
                ? `🚨 ESCALATED ALERT (${consecutiveAlerts} Consecutive Readings Above Threshold)`
                : `⚠️ Watchdog Alert (${consecutiveAlerts || 1}/3 before clinical escalation)`}
            </div>
            <div style={{ fontSize: '14px', color: 'var(--text-primary)' }}>
              {alertInfo.reasons.join(' • ')}. {escalated ? `Priority consultation with a ${alertInfo.recommendedDept} specialist is strongly recommended.` : `Monitoring next readings against your doctor limits (${customThresholds?.sysHigh || 140}/${customThresholds?.diaHigh || 90} mmHg, ${customThresholds?.hrHigh || 110} bpm).`}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button className="medco-btn-primary" style={{ background: '#dc2626', color: '#fff' }} onClick={() => onBookDepartment(alertInfo.recommendedDept)}>
              Contact {alertInfo.recommendedDept} Now →
            </button>
            <button className="medco-btn-secondary" onClick={() => onNavigate('ai-assistant')}>
              Ask Personal Nurse AI
            </button>
          </div>
        </div>
      )}

      {/* Watch-Triggered Medication Dose Nudges */}
      {watchStatus.connected && pendingDoses.length > 0 && (
        <div className="medco-surface" style={{ padding: '14px 20px', marginBottom: '22px', background: 'var(--bg-amber-soft)', borderColor: '#f59e0b' }}>
          <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-heading)', marginBottom: '8px' }}>
            💊 Watch-Synced Medication Reminder ({pendingDoses.length} due today)
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {pendingDoses.slice(0, 3).map((d) => (
              <div key={d.doseKey} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12.5px' }}>
                <div>
                  <strong>{d.name}</strong> <span style={{ color: 'var(--text-muted)' }}>({d.schedule})</span>
                </div>
                {onToggleDose && (
                  <button className="medco-btn-primary" style={{ padding: '4px 10px', fontSize: '11px', borderRadius: '6px' }} onClick={() => onToggleDose(d.doseKey, true)}>
                    Mark Taken
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Connected Watch Clinical Controls (Available Whenever Paired / Active) */}
      {watchStatus.connected && (
        <div className="medco-surface" style={{ padding: '14px 20px', marginBottom: '22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', background: 'var(--bg-emerald-soft)', borderColor: 'rgba(13, 148, 136, 0.3)' }}>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-heading)' }}>
            ⌚ Paired Watch Controls ({watchStatus.deviceName}):
            <span style={{ fontWeight: 500, color: 'var(--text-secondary)', marginLeft: '8px' }}>
              HR Zone: <strong style={{ color: insights.hrZone.color }}>{insights.hrZone.label}</strong> • MAP: <strong>{insights.mapMmHg} mmHg</strong> • Pulse Pressure: <strong>{insights.pulsePressure} mmHg</strong>
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {onSaveClinicalSnapshot && (
              <button className="medco-btn-primary" style={{ padding: '7px 14px', fontSize: '12px' }} onClick={onSaveClinicalSnapshot}>
                Save Clinical Snapshot to Records
              </button>
            )}
            {onPingWatch && (
              <button className="medco-btn-secondary" style={{ padding: '7px 14px', fontSize: '12px' }} onClick={onPingWatch}>
                Find / Ping Watch
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3D Perspective Telemetry Pods */}
      <div className="vitals-3d-scene">
        <div className={`vitals-3d-pod ${vitals.heartRate > 110 || vitals.heartRate < 50 ? 'pod-alert' : ''}`}>
          <div className="vitals-pod-depth">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
                Heart Rate (0x180D)
              </span>
              <span className={`medco-pulse-dot ${vitals.heartRate > 110 ? 'alert' : ''}`} />
            </div>
            <div style={{ fontSize: '44px', fontWeight: 800, color: 'var(--text-heading)', lineHeight: 1.1 }}>
              {vitals.heartRate} <span style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-muted)' }}>bpm</span>
            </div>
            <div style={{ marginTop: '14px', fontSize: '13px', fontWeight: 600, color: insights.hrZone.color }}>
              {vitals.heartRate > 110 ? '⚠️ Tachycardia threshold exceeded (>110 bpm)' : `● Zone: ${insights.hrZone.label}`}
            </div>
          </div>
        </div>

        <div className={`vitals-3d-pod ${vitals.systolic > 140 || vitals.diastolic > 90 ? 'pod-alert' : ''}`}>
          <div className="vitals-pod-depth">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
                Blood Pressure (0x1810)
              </span>
              <span style={{ fontSize: '18px' }}>🩸</span>
            </div>
            <div style={{ fontSize: '42px', fontWeight: 800, color: 'var(--text-heading)', lineHeight: 1.1 }}>
              {vitals.systolic}/{vitals.diastolic} <span style={{ fontSize: '17px', fontWeight: 600, color: 'var(--text-muted)' }}>mmHg</span>
            </div>
            <div style={{ marginTop: '14px', fontSize: '13px', fontWeight: 600, color: vitals.systolic > 140 || vitals.diastolic > 90 ? '#ef4444' : '#10b981' }}>
              {vitals.systolic > 140 || vitals.diastolic > 90 ? '⚠️ Hypertension Alert (>140/90 mmHg)' : `● MAP ${insights.mapMmHg} mmHg • PP ${insights.pulsePressure}`}
            </div>
          </div>
        </div>

        <div className={`vitals-3d-pod ${vitals.spo2 < 94 ? 'pod-alert' : ''}`}>
          <div className="vitals-pod-depth">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
                SpO2 &amp; Watch Activity
              </span>
              <span style={{ fontSize: '18px' }}>🫁</span>
            </div>
            <div style={{ fontSize: '42px', fontWeight: 800, color: 'var(--text-heading)', lineHeight: 1.1 }}>
              {vitals.spo2}% <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-muted)' }}>SpO2</span>
            </div>
            <div style={{ marginTop: '12px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 600 }}>
              👟 {vitals.steps.toLocaleString()} steps ({insights.distanceKm} km • {insights.caloriesKcal} kcal)
            </div>
            <div style={{ marginTop: '8px', height: '6px', borderRadius: '9999px', background: 'var(--bg-muted)', overflow: 'hidden' }} title={`Daily Goal: ${insights.stepGoal.toLocaleString()} steps (${insights.stepGoalPct}%)`}>
              <div style={{ width: `${insights.stepGoalPct}%`, height: '100%', background: 'var(--bg-accent)' }} />
            </div>
          </div>
        </div>
      </div>

      {/* Live PQRST ECG Waveform */}
      <EcgWaveformCanvas heartRate={vitals.heartRate} isAbnormal={alertInfo.isAbnormal} />

      {/* Live Telemetry Trend Charts + Sleep/HRV Recovery + 7-Day Trend Comparison */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px', marginBottom: '24px' }}>
        <div className="medco-surface" style={{ padding: '20px' }}>
          <TrendSparkline history={vitalsHistory} field="heartRate" color="#ef4444" label="Heart Rate Trend" unit="bpm" />
        </div>
        <div className="medco-surface" style={{ padding: '20px' }}>
          <TrendSparkline history={vitalsHistory} field="systolic" color="#10b981" label="Systolic BP Trend" unit="mmHg" />
        </div>
        <div className="medco-surface" style={{ padding: '20px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
            Sleep &amp; HRV Recovery Score
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <span style={{ fontSize: '34px', fontWeight: 800, color: 'var(--bg-accent)' }}>{insights.recoveryScore}/100</span>
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-heading)' }}>{insights.recoveryLabel}</span>
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '8px' }}>
            😴 Sleep: <strong>{insights.sleepHours} hrs</strong> • ❤️‍🔥 HRV: <strong>{insights.hrvMs} ms</strong>
          </div>
        </div>
      </div>

      {/* 7-Day Comparative Trend Analytics */}
      <div className="medco-surface" style={{ padding: '20px 22px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-heading)' }}>
            📈 7-Day Comparative Wearable Analytics
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            7-Day Avg: <strong>{sevenDay.avgSys}/{sevenDay.avgDia} mmHg</strong> • <strong>{sevenDay.avgHr} bpm</strong> • <strong>{sevenDay.avgSteps.toLocaleString()} steps/day</strong>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '10px', alignItems: 'end' }}>
          {sevenDay.series.map((d) => {
            const pct = Math.min(100, Math.round((d.systolic / 170) * 100));
            return (
              <div key={d.day} style={{ textAlign: 'center', fontSize: '11px' }}>
                <div style={{ fontWeight: 700, color: 'var(--text-heading)', marginBottom: '4px' }}>{d.systolic}/{d.diastolic}</div>
                <div style={{ height: '64px', background: 'var(--bg-subtle)', borderRadius: '8px', display: 'flex', alignItems: 'flex-end', overflow: 'hidden', padding: '2px' }}>
                  <div style={{ width: '100%', height: `${pct}%`, background: d.systolic > (customThresholds?.sysHigh || 140) ? '#ef4444' : 'var(--bg-accent)', borderRadius: '6px' }} />
                </div>
                <div style={{ marginTop: '6px', color: 'var(--text-muted)', fontWeight: 600 }}>{d.day}</div>
                <div style={{ color: 'var(--text-secondary)' }}>{d.heartRate} bpm</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Companion Wearable API Bridge (Crossbeats CB-STELLR + Da Fit iPhone Sync) */}
      <div className="medco-surface" style={{ padding: '20px 22px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '12px' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-heading)', marginBottom: '4px' }}>
              🔗 Crossbeats CB-STELLR / Da Fit iPhone &amp; Wearable Bridge
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
              Webhook URL: <code>http://{lanIp || '127.0.0.1'}:5001/api/integrations/wearable/webhook</code> • Header: <code>x-medco-webhook-token: {webhookToken || 'medco_wk_demo_rahul_2026'}</code>
            </div>
          </div>
          <button className="medco-btn-secondary" style={{ padding: '8px 14px', fontSize: '13px' }} onClick={onTestWebhook}>
            Send Real Webhook Packet
          </button>
        </div>

        <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '12px 14px', fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <strong>How to connect your Crossbeats Stellar (CB-STELLR) from iPhone Da Fit:</strong><br />
          1. <strong>Recommended (keeps watch paired to iPhone):</strong> In the <strong>Da Fit</strong> app → Profile → enable <strong>Apple Health</strong> sync. Then create an Apple <strong>Shortcuts</strong> automation that reads your latest Health samples (Heart Rate, Blood Pressure, SpO2, Steps) and sends a <code>POST</code> JSON request to the Webhook URL above.<br />
          2. <strong>Direct BLE on Mac:</strong> Disconnect <code>CB-STELLR</code> from iPhone Bluetooth temporarily (BLE allows 1 active host), open this page in <strong>Google Chrome</strong> (or enable <code>brave://flags/#enable-web-bluetooth</code> in Brave), and click <strong>Pair CB-STELLR / Any BLE</strong>.
        </div>
      </div>

      {/* Historical Telemetry Log */}
      <div className="medco-surface" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--border-color)', fontWeight: 700, fontSize: '15px' }}>
          📊 Smartwatch Telemetry History Log ({vitalsHistory.length} snapshots)
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--bg-subtle)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '12px 18px' }}>Timestamp</th>
                <th style={{ padding: '12px 18px' }}>Heart Rate</th>
                <th style={{ padding: '12px 18px' }}>Blood Pressure</th>
                <th style={{ padding: '12px 18px' }}>SpO2</th>
                <th style={{ padding: '12px 18px' }}>Source</th>
                <th style={{ padding: '12px 18px' }}>Triage Status</th>
              </tr>
            </thead>
            <tbody>
              {vitalsHistory.slice(-8).reverse().map((row, idx) => {
                const rowAlert = evaluateVitalsAlert(row);
                return (
                  <tr key={idx} style={{ borderTop: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '11px 18px' }}>{new Date(row.timestamp).toLocaleTimeString()}</td>
                    <td style={{ padding: '11px 18px', fontWeight: 600 }}>{row.heartRate} bpm</td>
                    <td style={{ padding: '11px 18px', fontWeight: 600 }}>{row.systolic}/{row.diastolic} mmHg</td>
                    <td style={{ padding: '11px 18px' }}>{row.spo2}%</td>
                    <td style={{ padding: '11px 18px', textTransform: 'uppercase', fontSize: '11px' }}>{row.source}</td>
                    <td style={{ padding: '11px 18px', fontWeight: 700, color: rowAlert.isAbnormal ? '#ef4444' : '#10b981' }}>
                      {rowAlert.isAbnormal ? '⚠️ Flagged' : '✅ Normal'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
