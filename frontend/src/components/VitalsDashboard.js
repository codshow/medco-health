import React, { useEffect, useRef } from 'react';
import {
  computeSevenDaySummary,
  computeWearableInsights,
  evaluateVitalsAlert,
  exportVitalsCSV
} from '../utils/smartwatchTelemetry';
import {
  ActivityIcon,
  AlertIcon,
  DownloadIcon,
  DropletIcon,
  HeartPulseIcon,
  LinkIcon,
  LockIcon,
  SearchIcon,
  WatchIcon
} from './Icons';

function EcgWaveformCanvas({ heartRate, isAbnormal, isLive }) {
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
      if (phase >= 0.1 && phase < 0.18) return -Math.sin(((phase - 0.1) / 0.08) * Math.PI) * 8;
      if (phase >= 0.24 && phase < 0.27) return 10;
      if (phase >= 0.27 && phase < 0.31) return -42;
      if (phase >= 0.31 && phase < 0.35) return 16;
      if (phase >= 0.45 && phase < 0.62) return -Math.sin(((phase - 0.45) / 0.17) * Math.PI) * 13;
      return 0;
    };

    const drawGrid = () => {
      ctx.fillStyle = '#0b1117';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(20, 184, 166, 0.1)';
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

    if (!isLive) {
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();
      return undefined;
    }

    let lastY = midY;
    const startTime = performance.now();

    const renderFrame = (now) => {
      const elapsedSec = (now - startTime) / 1000;
      const beatsPerSec = Math.max(40, Math.min(180, heartRate || 72)) / 60;
      const phase = (elapsedSec * beatsPerSec) % 1;
      const y = midY + getPQRST(phase);

      ctx.fillStyle = '#0b1117';
      ctx.fillRect(x, 0, 14, height);
      ctx.strokeStyle = 'rgba(20, 184, 166, 0.1)';
      ctx.lineWidth = 1;
      for (let gy = 0; gy < height; gy += 24) {
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x + 14, gy);
        ctx.stroke();
      }

      ctx.strokeStyle = isAbnormal ? '#ef4444' : '#14b8a6';
      ctx.lineWidth = 2;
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
  }, [heartRate, isAbnormal, isLive]);

  return (
    <div className="medco-ecg-box">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, letterSpacing: '0.02em' }}>
          <span className={`medco-pulse-dot ${isAbnormal ? 'alert' : ''}`} style={{ opacity: isLive ? 1 : 0.35, animation: isLive ? undefined : 'none' }} />
          <span>Lead II Live ECG Telemetry ({isLive ? `Synced @ ${heartRate} BPM` : 'Standby — Pair Watch'})</span>
        </div>
        <span style={{ fontSize: '11px', color: '#94a3b8', letterSpacing: '0.06em', fontVariantNumeric: 'tabular-nums' }}>25 mm/s • 10 mm/mV</span>
      </div>
      <canvas ref={canvasRef} width={760} height={112} style={{ width: '100%', height: '112px', borderRadius: '8px', display: 'block' }} />
    </div>
  );
}

function TrendSparkline({ history, field, color, label, unit }) {
  const points = history.slice(-16);
  if (points.length < 2) {
    return (
      <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '16px 0' }}>
        Awaiting smartwatch packets for {label}...
      </div>
    );
  }

  const values = points.map((p) => Number(p[field]) || 0);
  const min = Math.min(...values) - 4;
  const max = Math.max(...values) + 4;
  const span = Math.max(1, max - min);
  const width = 320;
  const height = 70;

  const polyline = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - ((v - min) / span) * (height - 12) - 6;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '8px' }}>
        <span style={{ fontWeight: 700, color: 'var(--text-heading)' }}>{label}</span>
        <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
          Latest: <strong style={{ color: 'var(--text-heading)' }}>{values[values.length - 1]} {unit}</strong>
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: '70px', overflow: 'visible' }}>
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2.4"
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
  apiBase = '',
  onConnectBLE,
  onScanAllBLE,
  onStartBLESync,
  onOpenWatchBridge,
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
  const hrVal = typeof vitals?.heartRate === 'number' && Number.isFinite(vitals.heartRate) ? vitals.heartRate : null;
  const sysVal = typeof vitals?.systolic === 'number' && Number.isFinite(vitals.systolic) ? vitals.systolic : null;
  const diaVal = typeof vitals?.diastolic === 'number' && Number.isFinite(vitals.diastolic) ? vitals.diastolic : null;
  const spo2Val = typeof vitals?.spo2 === 'number' && Number.isFinite(vitals.spo2) ? vitals.spo2 : null;
  const stepsVal = typeof vitals?.steps === 'number' && Number.isFinite(vitals.steps) ? vitals.steps : 0;

  const hasTelemetry = watchStatus.connected || watchStatus.disconnectedNotice || watchStatus.source === 'webhook';
  const alertInfo = hasTelemetry ? evaluateVitalsAlert(vitals, customThresholds) : { isAbnormal: false, reasons: [], severity: 'normal', recommendedDept: null };
  const insights = computeWearableInsights({ ...vitals, heartRate: hrVal ?? 72, systolic: sysVal ?? 120, diastolic: diaVal ?? 78, spo2: spo2Val ?? 98, steps: stepsVal });
  const sevenDay = computeSevenDaySummary(vitalsHistory, { ...vitals, heartRate: hrVal ?? 72, systolic: sysVal ?? 120, diastolic: diaVal ?? 78, steps: stepsVal });
  const lastSyncStr = hasTelemetry && vitals?.timestamp ? new Date(vitals.timestamp).toLocaleTimeString() : 'Not synced';
  const escalated = consecutiveAlerts >= 3;
  const isLocalApi = !apiBase || /localhost|127\.0\.0\.1/.test(apiBase);
  const webhookEndpoint = isLocalApi
    ? `http://${lanIp || '127.0.0.1'}:5001/api/integrations/wearable/webhook`
    : `${apiBase.replace(/\/$/, '')}/api/integrations/wearable/webhook`;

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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' }}>
        <div>
          <div style={{ marginBottom: '10px' }}>
            <span className={`medco-status-chip ${alertInfo.isAbnormal ? 'danger' : watchStatus.connected ? 'online' : 'offline'}`}>
              <span className={`medco-pulse-dot ${alertInfo.isAbnormal ? 'alert' : ''}`} style={{ opacity: watchStatus.connected ? 1 : 0.35 }} />
              {watchStatus.connected
                ? `Connected • ${watchStatus.deviceName}`
                : watchStatus.disconnectedNotice
                ? 'Disconnected • Snapshot Retained'
                : 'No Wearable Paired'}
            </span>
          </div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 4px 0' }}>
            3D Live Smartwatch Vitals Dashboard
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', margin: 0 }}>
            Real-time BLE GATT (<code>0x180D</code> / <code>0x1810</code>) &amp; Wearable Telemetry Workstation
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="medco-btn-primary" onClick={onConnectBLE}>
            <WatchIcon size={15} /> Connect Smartwatch (BLE)
          </button>
          {watchStatus.connected && watchStatus.source === 'ble' && !watchStatus.syncing && onStartBLESync && (
            <button
              className="medco-btn-primary"
              style={{ background: '#059669' }}
              onClick={onStartBLESync}
            >
              Start Syncing →
            </button>
          )}
          {onScanAllBLE && (
            <button className="medco-btn-secondary" onClick={onScanAllBLE}>
              <SearchIcon size={15} /> Pair CB-STELLR / Any BLE
            </button>
          )}
          {onOpenWatchBridge && (
            <button className="medco-btn-secondary" onClick={onOpenWatchBridge}>
              <LinkIcon size={15} /> iPhone / Da Fit Sync
            </button>
          )}
          <button className="medco-btn-secondary" onClick={onToggleSimulation}>
            {watchStatus.simulating ? 'Pause Demo Sync' : 'Start Demo Sync'}
          </button>
          {watchStatus.simulating && watchStatus.source === 'simulation' && onToggleWalking && (
            <button className="medco-btn-secondary" onClick={onToggleWalking}>
              {walkingSim ? 'Mode: Walking' : 'Mode: Resting'}
            </button>
          )}
          {watchStatus.connected && (
            <button
              className="medco-btn-secondary"
              style={{ borderColor: spikeMode ? '#ef4444' : undefined, color: spikeMode ? '#dc2626' : undefined }}
              onClick={onToggleSpike}
            >
              {spikeMode ? 'Restore Baseline' : 'Simulate Spike'}
            </button>
          )}
          <button className="medco-btn-secondary" onClick={handleExportCSV}>
            <DownloadIcon size={15} /> Export CSV
          </button>
          <button
            className="medco-btn-primary"
            style={{ background: '#dc2626', color: '#fff' }}
            onClick={onTriggerSOS}
          >
            <AlertIcon size={15} /> Emergency SOS
          </button>
          {watchStatus.connected && (
            <button className="medco-btn-login" onClick={onDisconnectWatch}>
              Disconnect
            </button>
          )}
        </div>
      </div>

      {/* Hardware Status Strip */}
      <div className="medco-surface tabular-nums" style={{ padding: '12px 18px', marginBottom: '18px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', fontSize: '12.5px' }}>
        <div>
          <span style={{ color: 'var(--text-muted)' }}>Source:</span>{' '}
          <strong>
            {watchStatus.source === 'ble'
              ? 'Web Bluetooth GATT'
              : watchStatus.source === 'webhook'
              ? 'Wearable Webhook Bridge'
              : watchStatus.simulating
              ? 'Demo Simulation Engine'
              : 'No Watch Connected'}
          </strong>
        </div>
        <div><span style={{ color: 'var(--text-muted)' }}>Battery:</span> <strong>{hasTelemetry && vitals.battery ? `${vitals.battery}%` : '--'}</strong></div>
        <div><span style={{ color: 'var(--text-muted)' }}>Packets:</span> <strong>{watchStatus.packetCount || 0}</strong></div>
        {watchStatus.subscribedSensors?.length > 0 && (
          <div><span style={{ color: 'var(--text-muted)' }}>GATT:</span> <strong>{watchStatus.subscribedSensors.join(', ')}</strong></div>
        )}
        <div><span style={{ color: 'var(--text-muted)' }}>Last Synced:</span> <strong>{lastSyncStr}</strong></div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--bg-accent)', fontWeight: 700 }}>
          <LockIcon size={13} /> Read-Only Clinical Telemetry
        </div>
      </div>

      {watchStatus.error && (
        <div style={{ background: 'var(--bg-amber-soft)', border: '1px solid #f59e0b', padding: '12px 16px', borderRadius: '10px', marginBottom: '18px', fontSize: '13px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <span>{watchStatus.error}</span>
          {onDismissWatchError && (
            <button
              type="button"
              onClick={onDismissWatchError}
              aria-label="Dismiss Bluetooth notice"
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, color: 'var(--text-primary)' }}
            >
              Close
            </button>
          )}
        </div>
      )}

      {/* Abnormal Vitals & Consecutive Escalation Guard */}
      {alertInfo.isAbnormal && (
        <div style={{ background: 'var(--bg-red-soft)', border: `1.5px solid ${escalated ? '#b91c1c' : '#ef4444'}`, borderRadius: '12px', padding: '16px 20px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: '14.5px', color: '#dc2626', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <AlertIcon size={16} />
              {escalated
                ? `ESCALATED CLINICAL ALERT (${consecutiveAlerts} Consecutive Readings)`
                : `Watchdog Threshold Alert (${consecutiveAlerts || 1}/3)`}
            </div>
            <div style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
              {alertInfo.reasons.join(' • ')}. {escalated ? `Immediate ${alertInfo.recommendedDept} evaluation recommended.` : `Active limits: ${customThresholds?.sysHigh || 140}/${customThresholds?.diaHigh || 90} mmHg, ${customThresholds?.hrHigh || 110} bpm.`}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button className="medco-btn-primary" style={{ background: '#dc2626', color: '#fff' }} onClick={() => onBookDepartment(alertInfo.recommendedDept)}>
              Contact {alertInfo.recommendedDept}
            </button>
            <button className="medco-btn-secondary" onClick={() => onNavigate('ai-assistant')}>
              Ask Personal Nurse
            </button>
          </div>
        </div>
      )}

      {/* Watch-Synced Medication Reminder Strip */}
      {watchStatus.connected && pendingDoses.length > 0 && (
        <div className="medco-surface" style={{ padding: '14px 18px', marginBottom: '18px', background: 'var(--bg-amber-soft)', borderColor: 'rgba(245, 158, 11, 0.45)' }}>
          <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-heading)', marginBottom: '8px' }}>
            Scheduled Medication Reminder ({pendingDoses.length} pending today)
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {pendingDoses.slice(0, 3).map((d) => (
              <div key={d.doseKey} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '7px 11px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12.5px' }}>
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

      {/* Paired Watch Clinical Toolbar */}
      {watchStatus.connected && (
        <div className="medco-surface tabular-nums" style={{ padding: '13px 18px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--text-heading)' }}>Cardiovascular Summary:</strong>{' '}
            Zone <strong style={{ color: insights.hrZone.color }}>{insights.hrZone.label}</strong> • MAP <strong>{insights.mapMmHg} mmHg</strong> • Pulse Pressure <strong>{insights.pulsePressure} mmHg</strong>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {onSaveClinicalSnapshot && (
              <button className="medco-btn-primary" style={{ padding: '7px 13px', fontSize: '12px' }} onClick={onSaveClinicalSnapshot}>
                Save Snapshot to Records
              </button>
            )}
            {onPingWatch && (
              <button className="medco-btn-secondary" style={{ padding: '7px 13px', fontSize: '12px' }} onClick={onPingWatch}>
                Find / Ping Watch
              </button>
            )}
          </div>
        </div>
      )}

      {/* Telemetry Pods */}
      <div className="vitals-3d-scene tabular-nums">
        <div className={`vitals-3d-pod ${hasTelemetry && hrVal !== null && (hrVal > (customThresholds?.hrHigh || 110) || hrVal < (customThresholds?.hrLow || 50)) ? 'pod-alert' : ''}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <HeartPulseIcon size={15} /> Heart Rate (0x180D)
            </span>
            <span className={`medco-pulse-dot ${hasTelemetry && hrVal !== null && hrVal > (customThresholds?.hrHigh || 110) ? 'alert' : ''}`} style={{ opacity: watchStatus.connected && hrVal !== null ? 1 : 0.3, animation: watchStatus.connected && hrVal !== null ? undefined : 'none' }} />
          </div>
          <div style={{ fontSize: '38px', fontWeight: 800, color: hasTelemetry && hrVal !== null ? 'var(--text-heading)' : 'var(--text-muted)', lineHeight: 1.1 }}>
            {hasTelemetry && hrVal !== null ? hrVal : '--'} <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-muted)' }}>bpm</span>
          </div>
          <div style={{ marginTop: '12px', fontSize: '12.5px', fontWeight: 600, color: hasTelemetry && hrVal !== null ? insights.hrZone.color : 'var(--text-muted)' }}>
            {!hasTelemetry ? 'Awaiting smartwatch pairing' : hrVal === null ? 'Waiting for HR BLE packet...' : hrVal > (customThresholds?.hrHigh || 110) ? 'Threshold exceeded' : `Zone: ${insights.hrZone.label}`}
          </div>
        </div>

        <div className={`vitals-3d-pod ${hasTelemetry && ((sysVal !== null && sysVal > (customThresholds?.sysHigh || 140)) || (diaVal !== null && diaVal > (customThresholds?.diaHigh || 90))) ? 'pod-alert' : ''}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <DropletIcon size={15} /> Blood Pressure (0x1810)
            </span>
          </div>
          <div style={{ fontSize: '38px', fontWeight: 800, color: hasTelemetry && sysVal !== null && diaVal !== null ? 'var(--text-heading)' : 'var(--text-muted)', lineHeight: 1.1 }}>
            {hasTelemetry && sysVal !== null && diaVal !== null ? `${sysVal}/${diaVal}` : '--/--'} <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-muted)' }}>mmHg</span>
          </div>
          <div style={{ marginTop: '12px', fontSize: '12.5px', fontWeight: 600, color: !hasTelemetry || sysVal === null ? 'var(--text-muted)' : ((sysVal > (customThresholds?.sysHigh || 140) || diaVal > (customThresholds?.diaHigh || 90)) ? '#dc2626' : 'var(--bg-accent)') }}>
            {!hasTelemetry ? 'Awaiting smartwatch pairing' : sysVal === null ? 'Not exposed by BLE watch (use Webhook / Da Fit)' : ((sysVal > (customThresholds?.sysHigh || 140) || diaVal > (customThresholds?.diaHigh || 90)) ? 'Elevated arterial pressure' : `MAP ${insights.mapMmHg} mmHg • PP ${insights.pulsePressure}`)}
          </div>
        </div>

        <div className={`vitals-3d-pod ${hasTelemetry && spo2Val !== null && spo2Val < (customThresholds?.spo2Low || 94) ? 'pod-alert' : ''}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <ActivityIcon size={15} /> SpO2 &amp; Daily Activity
            </span>
          </div>
          <div style={{ fontSize: '38px', fontWeight: 800, color: hasTelemetry && spo2Val !== null ? 'var(--text-heading)' : 'var(--text-muted)', lineHeight: 1.1 }}>
            {hasTelemetry && spo2Val !== null ? `${spo2Val}%` : '--%'} <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-muted)' }}>SpO2</span>
          </div>
          <div style={{ marginTop: '10px', fontSize: '12.5px', color: hasTelemetry ? 'var(--text-secondary)' : 'var(--text-muted)', fontWeight: 600 }}>
            {hasTelemetry ? `${stepsVal.toLocaleString()} steps (${insights.distanceKm} km • ${insights.caloriesKcal} kcal)` : '0 steps synced today'}
          </div>
          <div style={{ marginTop: '8px', height: '5px', borderRadius: '9999px', background: 'var(--bg-subtle)', overflow: 'hidden' }} title={`Goal: ${insights.stepGoal.toLocaleString()} steps`}>
            <div style={{ width: `${hasTelemetry ? insights.stepGoalPct : 0}%`, height: '100%', background: 'var(--bg-accent)' }} />
          </div>
        </div>
      </div>

      {/* Live PQRST ECG Waveform */}
      <EcgWaveformCanvas heartRate={hrVal || 72} isAbnormal={alertInfo.isAbnormal} isLive={watchStatus.connected && hrVal !== null} />

      {/* Sparklines & Sleep/HRV Recovery Score */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '18px', marginBottom: '20px' }}>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <TrendSparkline history={vitalsHistory} field="heartRate" color="#ef4444" label="Heart Rate Trend" unit="bpm" />
        </div>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <TrendSparkline history={vitalsHistory} field="systolic" color="#0f766e" label="Systolic BP Trend" unit="mmHg" />
        </div>
        <div className="medco-surface tabular-nums" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
            Sleep &amp; HRV Recovery Score
          </div>
          {hasTelemetry ? (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
                <span style={{ fontSize: '32px', fontWeight: 800, color: 'var(--bg-accent)' }}>{insights.recoveryScore}/100</span>
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-heading)' }}>{insights.recoveryLabel}</span>
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '8px' }}>
                Sleep: <strong>{insights.sleepHours} hrs</strong> • HRV: <strong>{insights.hrvMs} ms</strong>
              </div>
            </>
          ) : (
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', padding: '14px 0' }}>
              Awaiting smartwatch sleep &amp; HRV packets...
            </div>
          )}
        </div>
      </div>

      {/* 7-Day Comparative Trend Analytics */}
      <div className="medco-surface tabular-nums" style={{ padding: '20px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-heading)' }}>
            7-Day Comparative Wearable Analytics
          </div>
          {hasTelemetry && (
            <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
              7-Day Avg: <strong>{sevenDay.avgSys}/{sevenDay.avgDia} mmHg</strong> • <strong>{sevenDay.avgHr} bpm</strong> • <strong>{sevenDay.avgSteps.toLocaleString()} steps/day</strong>
            </div>
          )}
        </div>
        {hasTelemetry ? (
          <div className="medco-7day-grid">
            {sevenDay.series.map((d) => {
              const pct = Math.min(100, Math.round((d.systolic / 170) * 100));
              return (
                <div key={d.day} style={{ textAlign: 'center', fontSize: '11px' }}>
                  <div style={{ fontWeight: 700, color: 'var(--text-heading)', marginBottom: '4px' }}>{d.systolic}/{d.diastolic}</div>
                  <div style={{ height: '60px', background: 'var(--bg-subtle)', borderRadius: '6px', display: 'flex', alignItems: 'flex-end', overflow: 'hidden', padding: '2px' }}>
                    <div style={{ width: '100%', height: `${pct}%`, background: d.systolic > (customThresholds?.sysHigh || 140) ? '#ef4444' : 'var(--bg-accent)', borderRadius: '4px' }} />
                  </div>
                  <div style={{ marginTop: '6px', color: 'var(--text-muted)', fontWeight: 600 }}>{d.day}</div>
                  <div style={{ color: 'var(--text-secondary)' }}>{d.heartRate} bpm</div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', padding: '12px 0' }}>
            No wearable telemetry recorded yet. Pair your smartwatch via BLE, send health samples via the Webhook Bridge, or click <strong>Start Demo Sync</strong> to preview 7-day analytics.
          </div>
        )}
      </div>

      {/* Crossbeats CB-STELLR / Da Fit Bridge */}
      <div className="medco-surface" style={{ padding: '20px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '12px' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-heading)', marginBottom: '4px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <LinkIcon size={15} /> Crossbeats CB-STELLR / Da Fit Companion Bridge
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', wordBreak: 'break-all' }}>
              Webhook: <code>{webhookEndpoint}</code> • Token: <code>{webhookToken || 'medco_wk_demo_rahul_2026'}</code>
            </div>
          </div>
          <button className="medco-btn-secondary" style={{ padding: '8px 14px', fontSize: '12.5px' }} onClick={onTestWebhook}>
            Send Test Webhook
          </button>
        </div>
        <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px 14px', fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
          <strong>Option 1 — 4-Step iPhone Shortcut (Also shows &quot;MedCo&quot; alert on CB-STELLR wrist screen!):</strong>
          <ol style={{ margin: '6px 0 8px 18px', padding: 0 }}>
            <li>In <strong>Da Fit → Profile → Apple Health</strong> turn Sync ON; in <strong>Da Fit → Notifications</strong> enable <strong>Shortcuts / Mail</strong> so alerts buzz on your watch.</li>
            <li>Open iPhone <strong>Shortcuts → New Shortcut</strong> → add <strong>Find Health Samples</strong> (Heart Rate, Blood Pressure, Oxygen Saturation).</li>
            <li>Add <strong>Get Contents of URL</strong> (Method: <code>POST</code>, Header <code>x-medco-webhook-token: {webhookToken || 'medco_wk_demo_rahul_2026'}</code>) pointing to <code>{webhookEndpoint}</code>.</li>
            <li>Add <strong>Show Notification</strong>: <code>&quot;MedCo • Syncing live BP &amp; HR to dashboard&quot;</code> — your watch vibrates and shows this MedCo banner on every sync!</li>
          </ol>
          <strong>Option 2 (Direct BLE on Chrome / Bluefy):</strong> Unpair <code>CB-STELLR</code> from phone Bluetooth, open in Chrome (or <strong>Bluefy</strong> on iPhone), and click <strong>Connect Smartwatch (BLE)</strong> — MedCo automatically sends an Immediate Alert wrist vibration pulse on connect.
        </div>
      </div>

      {/* Historical Telemetry Log */}
      <div className="medco-surface tabular-nums" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '15px 20px', borderBottom: '1px solid var(--border-color)', fontWeight: 700, fontSize: '14.5px' }}>
          Telemetry Snapshot Log ({vitalsHistory.length} records)
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--bg-subtle)', textAlign: 'left', color: 'var(--text-muted)', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <th style={{ padding: '11px 18px' }}>Timestamp</th>
                <th style={{ padding: '11px 18px' }}>Heart Rate</th>
                <th style={{ padding: '11px 18px' }}>Blood Pressure</th>
                <th style={{ padding: '11px 18px' }}>SpO2</th>
                <th style={{ padding: '11px 18px' }}>Source</th>
                <th style={{ padding: '11px 18px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {vitalsHistory.slice(-8).reverse().map((row, idx) => {
                const rowAlert = evaluateVitalsAlert(row, customThresholds);
                return (
                  <tr key={idx} style={{ borderTop: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '10px 18px' }}>{new Date(row.timestamp).toLocaleTimeString()}</td>
                    <td style={{ padding: '10px 18px', fontWeight: 600 }}>{row.heartRate} bpm</td>
                    <td style={{ padding: '10px 18px', fontWeight: 600 }}>{row.systolic}/{row.diastolic} mmHg</td>
                    <td style={{ padding: '10px 18px' }}>{row.spo2}%</td>
                    <td style={{ padding: '10px 18px', textTransform: 'uppercase', fontSize: '11px', color: 'var(--text-muted)' }}>{row.source}</td>
                    <td style={{ padding: '10px 18px' }}>
                      <span className={`medco-status-chip ${rowAlert.isAbnormal ? 'danger' : 'online'}`}>
                        {rowAlert.isAbnormal ? 'Flagged' : 'Normal'}
                      </span>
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
