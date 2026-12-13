import React, { useState } from 'react';
import { evaluateVitalsAlert } from '../utils/smartwatchTelemetry';
import AccessibleModal from './AccessibleModal';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:5001';

export default function DoctorPortalView({
  doctorAuth,
  onDoctorLogin,
  onDoctorLogout,
  doctorAvailable,
  onToggleAvailability,
  greeting,
  patients,
  appointments,
  activeCallRooms,
  patientAllergies,
  customThresholds,
  consecutiveAlerts = 0,
  vitals,
  watchStatus,
  refillRequests,
  onResolveRefill,
  onJoinVideoCall,
  onCompleteAppointment,
  onUpdateThresholds,
  onOpenAddPatient,
  onEditPatient,
  onIssuePrescription
}) {
  const [credForm, setCredForm] = useState({ email: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [patientQuery, setPatientQuery] = useState('');
  const [hoveredPatientId, setHoveredPatientId] = useState(null);
  const [rxModalPatient, setRxModalPatient] = useState(null);
  const [rxDiagnosis, setRxDiagnosis] = useState('');
  const [rxMedications, setRxMedications] = useState([
    { name: '', schedule: '1 tablet after meal (Twice daily)', duration: '5 Days' }
  ]);
  const [rxNotes, setRxNotes] = useState('Monitor smartwatch BP & HR twice daily and stay hydrated.');
  const [auditLogs, setAuditLogs] = useState([]);
  const [showAudit, setShowAudit] = useState(false);
  const [editingLimits, setEditingLimits] = useState(false);
  const [limitForm, setLimitForm] = useState({
    sysHigh: customThresholds?.sysHigh || 140,
    diaHigh: customThresholds?.diaHigh || 90,
    hrHigh: customThresholds?.hrHigh || 110,
    spo2Low: customThresholds?.spo2Low || 94
  });

  const livePatientAlert = evaluateVitalsAlert(vitals, customThresholds);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/doctor/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: credForm.email.trim(), password: credForm.password })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAuthError(data.error || 'Invalid practitioner credentials.');
        setAuthLoading(false);
        return;
      }
      onDoctorLogin({ ...data.doctor, token: data.token });
    } catch (err) {
      // Offline standalone mode fallback when backend is not running
      if (credForm.email.trim().toLowerCase() === 'doctor@medco.in' && credForm.password === 'MedCo@2026') {
        onDoctorLogin({ name: 'Dr. Sharma', email: credForm.email.trim(), regId: 'NMC-IND-48291', token: null });
      } else {
        setAuthError('Backend offline. Use doctor@medco.in / MedCo@2026 for standalone demo.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleToggleAudit = async () => {
    const next = !showAudit;
    setShowAudit(next);
    if (next && doctorAuth?.token) {
      try {
        const res = await fetch(`${API_BASE}/api/doctor/audit`, {
          headers: { Authorization: `Bearer ${doctorAuth.token}` },
          credentials: 'include'
        });
        const data = await res.json();
        if (data.success) setAuditLogs(data.logs || []);
      } catch (err) {
        // Ignore offline
      }
    }
  };

  const handleAddMedRow = () => {
    setRxMedications((prev) => [
      ...prev,
      { name: '', schedule: '1 tablet at bedtime', duration: '5 Days' }
    ]);
  };

  const handleMedChange = (idx, field, val) => {
    setRxMedications((prev) => prev.map((m, i) => (i === idx ? { ...m, [field]: val } : m)));
  };

  const handleRxSubmit = (e) => {
    e.preventDefault();
    if (!rxModalPatient) return;
    const validMeds = rxMedications.filter((m) => m.name.trim());
    if (validMeds.length === 0) return;

    onIssuePrescription({
      patient: rxModalPatient,
      diagnosis: rxDiagnosis || rxModalPatient.issue,
      medications: validMeds,
      notes: rxNotes
    });
    setRxModalPatient(null);
    setRxDiagnosis('');
    setRxMedications([{ name: '', schedule: '1 tablet after meal (Twice daily)', duration: '5 Days' }]);
    setRxNotes('Monitor smartwatch BP & HR twice daily and stay hydrated.');
  };

  if (!doctorAuth) {
    return (
      <div style={{ maxWidth: '440px', margin: '60px auto', padding: '0 20px', width: '100%', flex: 1 }}>
        <div className="medco-surface" style={{ padding: '30px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#10b981', marginBottom: '8px' }}>
            🛡️ JWT Role-Based Access Control
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 8px 0' }}>
            Doctor Portal Sign-In
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>
            Authenticated via bcrypt + JWT on <code>/api/doctor/login</code>. Clinical overrides, remote telemetry review, and Rx issuance require practitioner access.
          </p>

          <form onSubmit={handleLoginSubmit} style={{ display: 'grid', gap: '12px' }}>
            <div>
              <label htmlFor="doc-email" style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Practitioner Email</label>
              <input
                id="doc-email"
                type="email"
                className="medco-input"
                placeholder="doctor@medco.in"
                value={credForm.email}
                onChange={(e) => setCredForm({ ...credForm, email: e.target.value })}
                required
              />
            </div>
            <div>
              <label htmlFor="doc-pass" style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Password</label>
              <input
                id="doc-pass"
                type="password"
                className="medco-input"
                placeholder="••••••••"
                value={credForm.password}
                onChange={(e) => setCredForm({ ...credForm, password: e.target.value })}
                required
              />
            </div>
            {authError && <div style={{ color: '#ef4444', fontSize: '12px', fontWeight: 600 }}>{authError}</div>}
            <button type="submit" className="medco-btn-primary" style={{ width: '100%', borderRadius: '8px' }} disabled={authLoading}>
              {authLoading ? 'Verifying...' : 'Authenticate & Enter Doctor Portal'}
            </button>
            <button
              type="button"
              className="medco-btn-secondary"
              style={{ width: '100%', borderRadius: '8px', padding: '9px' }}
              onClick={() => setCredForm({ email: 'doctor@medco.in', password: 'MedCo@2026' })}
            >
              Fill Demo Credentials (Viva / Testing)
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filteredPatients = patients.filter((p) => {
    const q = patientQuery.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.issue.toLowerCase().includes(q);
  });

  return (
    <div className="medco-section-wrap">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '26px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 6px 0' }}>
            {greeting}, {doctorAuth.name}
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: 0 }}>
            Remote Smartwatch Telemetry Monitor, Refill Alerts &amp; Digital Rx Management ({doctorAuth.regId})
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={onToggleAvailability}
            style={{
              background: doctorAvailable ? 'var(--bg-emerald-soft)' : 'var(--bg-red-soft)',
              color: doctorAvailable ? '#10b981' : '#ef4444',
              border: `1px solid ${doctorAvailable ? '#10b981' : '#ef4444'}`,
              padding: '9px 16px',
              borderRadius: '10px',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer'
            }}
          >
            {doctorAvailable ? '🟢 Duty Status: Available' : '🔴 Duty Status: Off-Duty'}
          </button>

          <button className="medco-btn-secondary" style={{ padding: '9px 14px', borderRadius: '10px', fontSize: '13px' }} onClick={handleToggleAudit}>
            {showAudit ? 'Hide Audit Log' : '📜 Audit Log'}
          </button>
          <button className="medco-btn-primary" style={{ padding: '10px 18px', borderRadius: '10px' }} onClick={onOpenAddPatient}>
            + Add Patient
          </button>
          <button className="medco-btn-login" onClick={onDoctorLogout}>
            Lock Portal
          </button>
        </div>
      </div>

      {/* Audit Log Panel */}
      {showAudit && (
        <div className="medco-surface" style={{ padding: '18px 22px', marginBottom: '22px' }}>
          <div style={{ fontWeight: 700, fontSize: '15px', marginBottom: '10px', color: 'var(--text-heading)' }}>
            📜 Clinical Audit Trail
          </div>
          {auditLogs.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              No server audit events loaded yet (actions logged when connected to backend with JWT).
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '6px', fontSize: '12px' }}>
              {auditLogs.slice(0, 8).map((log, i) => (
                <div key={i} style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-subtle)', display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                  <span><strong>{log.action}</strong> — {log.detail} ({log.actor})</span>
                  <span style={{ color: 'var(--text-muted)' }}>{new Date(log.timestamp).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live Remote Smartwatch Stream Banner */}
      <div
        className="medco-surface"
        style={{
          padding: '18px 22px',
          marginBottom: '22px',
          borderColor: livePatientAlert.isAbnormal ? '#ef4444' : 'var(--border-color)',
          background: livePatientAlert.isAbnormal ? 'var(--bg-red-soft)' : 'var(--bg-card)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px'
        }}
      >
        <div>
          <div style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: livePatientAlert.isAbnormal ? '#ef4444' : '#10b981', marginBottom: '4px' }}>
            {consecutiveAlerts >= 3
              ? `🚨 ESCALATED REMOTE TELEMETRY ALERT (${consecutiveAlerts} consecutive spikes)`
              : livePatientAlert.isAbnormal
              ? `⚠️ Remote Smartwatch Threshold Alert (${consecutiveAlerts || 1}/3)`
              : '⌚ Remote Patient Smartwatch Feed'}
          </div>
          <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-heading)' }}>
            Active Patient Stream: BP {vitals.systolic}/{vitals.diastolic} mmHg • HR {vitals.heartRate} bpm • SpO2 {vitals.spo2}%
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            Device: {watchStatus.deviceName} • Limits: BP {customThresholds?.sysHigh || 140}/{customThresholds?.diaHigh || 90} • HR {customThresholds?.hrHigh || 110} bpm
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          {livePatientAlert.isAbnormal && (
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#ef4444' }}>
              {livePatientAlert.reasons.join(' | ')}
            </div>
          )}
          {onUpdateThresholds && (
            <button className="medco-btn-secondary" style={{ padding: '7px 12px', fontSize: '12px' }} onClick={() => setEditingLimits((v) => !v)}>
              {editingLimits ? 'Close Thresholds' : '⚙️ Set Custom BP/HR Limits'}
            </button>
          )}
        </div>
      </div>

      {editingLimits && onUpdateThresholds && (
        <form
          className="medco-surface"
          style={{ padding: '16px 20px', marginBottom: '22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', alignItems: 'end' }}
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateThresholds({
              sysHigh: Number(limitForm.sysHigh),
              diaHigh: Number(limitForm.diaHigh),
              hrHigh: Number(limitForm.hrHigh),
              hrLow: 50,
              spo2Low: Number(limitForm.spo2Low)
            });
            setEditingLimits(false);
          }}
        >
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, marginBottom: '4px' }}>Max Systolic (mmHg)</label>
            <input type="number" className="medco-input" value={limitForm.sysHigh} onChange={(e) => setLimitForm({ ...limitForm, sysHigh: e.target.value })} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, marginBottom: '4px' }}>Max Diastolic (mmHg)</label>
            <input type="number" className="medco-input" value={limitForm.diaHigh} onChange={(e) => setLimitForm({ ...limitForm, diaHigh: e.target.value })} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, marginBottom: '4px' }}>Max Heart Rate (bpm)</label>
            <input type="number" className="medco-input" value={limitForm.hrHigh} onChange={(e) => setLimitForm({ ...limitForm, hrHigh: e.target.value })} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, marginBottom: '4px' }}>Min SpO2 (%)</label>
            <input type="number" className="medco-input" value={limitForm.spo2Low} onChange={(e) => setLimitForm({ ...limitForm, spo2Low: e.target.value })} />
          </div>
          <button type="submit" className="medco-btn-primary" style={{ padding: '10px 14px', fontSize: '12px' }}>
            Save Patient Limits
          </button>
        </form>
      )}

      {/* Incoming WebRTC Telehealth Calls Queue */}
      {activeCallRooms && activeCallRooms.length > 0 && (
        <div className="medco-surface" style={{ padding: '18px 22px', marginBottom: '22px', borderColor: '#10b981', background: 'var(--bg-emerald-soft)' }}>
          <div style={{ fontWeight: 700, fontSize: '15px', marginBottom: '12px', color: 'var(--text-heading)' }}>
            📹 Incoming Live WebRTC Video Calls ({activeCallRooms.length})
          </div>
          <div style={{ display: 'grid', gap: '10px' }}>
            {activeCallRooms.map((room) => (
              <div key={room.roomId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', padding: '12px 16px', borderRadius: '10px', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '14px' }}>{room.patientName} — {room.speciality}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Room: {room.roomId} • Complaint: {room.symptom}</div>
                </div>
                <button className="medco-btn-primary" style={{ padding: '8px 14px', fontSize: '13px' }} onClick={() => onJoinVideoCall(room)}>
                  Join Video Call →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Refill Request Notifications */}
      {refillRequests.length > 0 && (
        <div className="medco-surface" style={{ padding: '18px 22px', marginBottom: '24px' }}>
          <div style={{ fontWeight: 700, fontSize: '15px', marginBottom: '12px', color: 'var(--text-heading)' }}>
            🔔 Medication Refill Alerts ({refillRequests.length})
          </div>
          <div style={{ display: 'grid', gap: '10px' }}>
            {refillRequests.map((req) => (
              <div
                key={req.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-color)'
                }}
              >
                <div style={{ fontSize: '13px' }}>
                  <strong>{req.patientName}</strong> requested refill for <strong>{req.medication}</strong> ({req.rxId}) • Status: <strong>{req.status}</strong>
                </div>
                {req.status === 'Pending' && (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button className="medco-btn-primary" style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '6px' }} onClick={() => onResolveRefill(req.id, 'Approved')}>
                      Approve Refill
                    </button>
                    <button className="medco-btn-login" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => onResolveRefill(req.id, 'Dismissed')}>
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scheduled Appointments Queue */}
      {appointments && appointments.length > 0 && (
        <div className="medco-surface" style={{ padding: '18px 22px', marginBottom: '24px' }}>
          <div style={{ fontWeight: 700, fontSize: '15px', marginBottom: '12px', color: 'var(--text-heading)' }}>
            📅 Scheduled Appointments Queue ({appointments.length})
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
            {appointments.slice(0, 6).map((appt) => (
              <div key={appt.id} style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                  <div style={{ fontWeight: 700, color: 'var(--text-heading)' }}>{appt.patientName} ({appt.age} yrs)</div>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: appt.status === 'Cancelled' ? '#ef4444' : '#10b981' }}>{appt.status || 'Confirmed'}</span>
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>{appt.selectedDoctor} • {appt.speciality}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '4px', marginBottom: '8px' }}>
                  {appt.date} | {appt.timeSlot} ({appt.visitMode})
                </div>
                {appt.status !== 'Completed' && appt.status !== 'Cancelled' && onCompleteAppointment && (
                  <button className="medco-btn-secondary" style={{ padding: '5px 10px', fontSize: '11px' }} onClick={() => onCompleteAppointment(appt.id)}>
                    Mark Completed
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search Patients */}
      <div style={{ marginBottom: '14px', maxWidth: '380px' }}>
        <input
          type="text"
          className="medco-input"
          placeholder="Search patients by name or issue..."
          value={patientQuery}
          onChange={(e) => setPatientQuery(e.target.value)}
        />
      </div>

      {/* Visited Patients & Remote Vitals List */}
      <div className="medco-surface" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--border-color)', fontWeight: 700, fontSize: '16px', color: 'var(--text-heading)' }}>
          Visited Patients &amp; Live Watch Telemetry ({filteredPatients.length})
        </div>
        {filteredPatients.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No matching patients found.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {filteredPatients.map((pat, idx) => {
              const patVitals = pat.id === 1 ? vitals : pat.vitals || { heartRate: 76, systolic: 118, diastolic: 76 };
              const patAlert = evaluateVitalsAlert(patVitals);
              return (
                <div
                  key={pat.id}
                  className="medco-doctor-row"
                  onMouseEnter={() => setHoveredPatientId(pat.id)}
                  onMouseLeave={() => setHoveredPatientId(null)}
                  style={{
                    padding: '18px 22px',
                    borderBottom: idx !== filteredPatients.length - 1 ? '1px solid var(--border-color)' : 'none',
                    display: 'grid',
                    gridTemplateColumns: '1.2fr 1.2fr 1.3fr 1.1fr 1.2fr',
                    gap: '14px',
                    alignItems: 'center',
                    backgroundColor: hoveredPatientId === pat.id ? 'var(--bg-subtle)' : 'transparent'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-heading)' }}>{pat.name}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>{pat.age} yrs • {pat.gender}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Issue</div>
                    <div style={{ fontWeight: 600, fontSize: '14px' }}>{pat.issue}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{pat.currentIssue}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Smartwatch Vitals</div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: patAlert.isAbnormal ? '#ef4444' : '#10b981' }}>
                      {patVitals.systolic}/{patVitals.diastolic} mmHg • {patVitals.heartRate} bpm
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Medical History</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>{pat.history || 'None'}</div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    <button
                      className="medco-btn-secondary"
                      style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '6px' }}
                      onClick={() => onEditPatient(pat)}
                    >
                      Edit
                    </button>
                    <button
                      className="medco-btn-primary"
                      style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '6px' }}
                      onClick={() => {
                        setRxModalPatient(pat);
                        setRxDiagnosis(pat.issue);
                      }}
                    >
                      ℞ Write Rx
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Multi-Medication Digital Rx Modal */}
      {rxModalPatient && (
        <AccessibleModal title={`℞ Issue Digital Rx — ${rxModalPatient.name}`} maxWidth="520px" onClose={() => setRxModalPatient(null)}>
          {patientAllergies && patientAllergies.length > 0 && (
            <div style={{ background: 'var(--bg-amber-soft)', border: '1px solid #f59e0b', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', fontWeight: 600, marginBottom: '12px' }}>
              ⚠️ Patient Allergy Alert: {patientAllergies.join(', ')} — verify before prescribing.
            </div>
          )}
          <form onSubmit={handleRxSubmit} style={{ display: 'grid', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Clinical Diagnosis *</label>
              <input className="medco-input" value={rxDiagnosis} onChange={(e) => setRxDiagnosis(e.target.value)} required />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600 }}>Medications *</label>
                <button type="button" className="medco-btn-login" style={{ padding: '3px 8px', fontSize: '11px' }} onClick={handleAddMedRow}>
                  + Add Medication
                </button>
              </div>
              <div style={{ display: 'grid', gap: '8px' }}>
                {rxMedications.map((med, idx) => (
                  <div key={idx} style={{ padding: '10px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', display: 'grid', gap: '8px' }}>
                    <input
                      className="medco-input"
                      placeholder="Medication name (e.g. Tab. Paracetamol)"
                      value={med.name}
                      onChange={(e) => handleMedChange(idx, 'name', e.target.value)}
                      required
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '8px' }}>
                      <input
                        className="medco-input"
                        placeholder="Dosage schedule"
                        value={med.schedule}
                        onChange={(e) => handleMedChange(idx, 'schedule', e.target.value)}
                        required
                      />
                      <input
                        className="medco-input"
                        placeholder="Duration"
                        value={med.duration}
                        onChange={(e) => handleMedChange(idx, 'duration', e.target.value)}
                        required
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Clinical Advice &amp; Watch Monitoring</label>
              <textarea rows="2" className="medco-textarea" value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} />
            </div>
            <button type="submit" className="medco-btn-primary" style={{ width: '100%', borderRadius: '8px' }}>
              Publish Official Rx to Patient Portal
            </button>
          </form>
        </AccessibleModal>
      )}
    </div>
  );
}
