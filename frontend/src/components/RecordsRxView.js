import React, { useState } from 'react';
import { exportPrescriptionPDF } from '../utils/pdfPrescription';
import { downloadAppointmentICS } from '../utils/calendarExport';
import { computeSevenDaySummary } from '../utils/smartwatchTelemetry';
import { useDebounce } from '../utils/useDebounce';
import { DownloadIcon, FileRxIcon, LockIcon } from './Icons';
import { EmptyStateCard } from './SkeletonLoader';

export default function RecordsRxView({
  prescriptions,
  appointments,
  visitTimeline,
  vitals,
  vitalsHistory,
  profile,
  adherenceMap,
  refillRequests,
  onRequestRefill,
  onToggleDose,
  onSaveProfile,
  onCancelAppointment,
  onRescheduleAppointment,
  onToast
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingAyushman, setEditingAyushman] = useState(false);
  const [profileForm, setProfileForm] = useState({
    bloodGroup: profile?.bloodGroup || 'O+',
    allergiesText: (profile?.allergies || []).join(', '),
    emergencyContact: profile?.emergencyContact || ''
  });
  const [ayushmanForm, setAyushmanForm] = useState({
    abhaNumber: profile?.abhaNumber || '',
    abhaAddress: profile?.abhaAddress || '',
    pmjayBeneficiaryId: profile?.pmjayBeneficiaryId || ''
  });
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlot, setRescheduleSlot] = useState('10:00 AM - 10:30 AM');

  const todayStr = new Date().toISOString().split('T')[0];
  const sevenDay = computeSevenDaySummary(vitalsHistory, vitals);
  const hasPendingRefill = (rxId) => refillRequests.some((req) => req.rxId === rxId);

  const debouncedSearch = useDebounce(searchTerm, 250);
  const filteredRx = prescriptions.filter((rx) => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      rx.rxId.toLowerCase().includes(q) ||
      rx.doctorName.toLowerCase().includes(q) ||
      rx.diagnosis.toLowerCase().includes(q) ||
      rx.medications.some((m) => m.name.toLowerCase().includes(q))
    );
  });

  const handleProfileSubmit = (e) => {
    e.preventDefault();
    const allergies = profileForm.allergiesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onSaveProfile({
      bloodGroup: profileForm.bloodGroup,
      allergies,
      emergencyContact: profileForm.emergencyContact
    });
    setEditingProfile(false);
  };

  const handleAyushmanSubmit = (e) => {
    e.preventDefault();
    const digits = String(ayushmanForm.abhaNumber || '').replace(/\D/g, '');
    if (digits.length > 0 && digits.length !== 14) {
      if (onToast) onToast('ABHA Number must be 14 digits (XX-XXXX-XXXX-XXXX).', 'warning');
      return;
    }
    const formattedAbha = digits.length === 14
      ? `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6, 10)}-${digits.slice(10, 14)}`
      : '';
    onSaveProfile({
      abhaNumber: formattedAbha,
      abhaAddress: ayushmanForm.abhaAddress.trim().toLowerCase(),
      pmjayBeneficiaryId: ayushmanForm.pmjayBeneficiaryId.trim().toUpperCase()
    });
    setEditingAyushman(false);
  };

  const handleRescheduleSubmit = (e) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleDate || rescheduleDate < todayStr) return;
    onRescheduleAppointment(rescheduleTarget.id, rescheduleDate, rescheduleSlot);
    setRescheduleTarget(null);
  };

  return (
    <div className="medco-section-wrap">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px', marginBottom: '22px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileRxIcon size={22} /> My Medical Records, Appointments &amp; Rx
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', margin: 0 }}>
            Clinical profile &amp; allergies, appointment management, medication adherence, and verified PDF prescriptions.
          </p>
        </div>
        <div className="medco-surface tabular-nums" style={{ padding: '10px 14px', fontSize: '12.5px', fontWeight: 600 }}>
          Live Baseline: <strong>{vitals.systolic}/{vitals.diastolic} mmHg</strong> • <strong>{vitals.heartRate} bpm</strong> • 7-Day Avg: <strong>{sevenDay.avgSys}/{sevenDay.avgDia}</strong>
        </div>
      </div>

      {/* Clinical Profile & Allergy Guard Card */}
      <div className="medco-surface" style={{ padding: '18px 20px', marginBottom: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: editingProfile ? '14px' : 0 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-heading)' }}>
              Clinical Profile &amp; Allergy Contraindication Guard
            </div>
            <div className="tabular-nums" style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Blood Group: <strong>{profile?.bloodGroup || 'O+'}</strong> • Known Allergies:{' '}
              <strong>{(profile?.allergies || []).length > 0 ? profile.allergies.join(', ') : 'None recorded'}</strong> • Emergency Contact:{' '}
              <strong>{profile?.emergencyContact || 'Not set'}</strong>
            </div>
          </div>
          <button className="medco-btn-secondary" style={{ padding: '7px 14px', fontSize: '12px' }} onClick={() => setEditingProfile((v) => !v)}>
            {editingProfile ? 'Cancel' : 'Edit Allergies & Profile'}
          </button>
        </div>

        {editingProfile && (
          <form onSubmit={handleProfileSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', paddingTop: '12px', borderTop: '1px solid var(--border-color)' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Blood Group</label>
              <select className="medco-select" value={profileForm.bloodGroup} onChange={(e) => setProfileForm({ ...profileForm, bloodGroup: e.target.value })}>
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Allergies (comma-separated, e.g. Aspirin, Sulfa)</label>
              <input className="medco-input" value={profileForm.allergiesText} onChange={(e) => setProfileForm({ ...profileForm, allergiesText: e.target.value })} placeholder="e.g. Aspirin, Penicillin" />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Emergency Contact</label>
              <input className="medco-input" value={profileForm.emergencyContact} onChange={(e) => setProfileForm({ ...profileForm, emergencyContact: e.target.value })} placeholder="10-digit mobile" />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button type="submit" className="medco-btn-primary" style={{ width: '100%' }}>Save Clinical Profile</button>
            </div>
          </form>
        )}
      </div>

      {/* Ayushman Bharat (ABHA & PM-JAY Cashless) Card */}
      <div className="medco-surface" style={{ padding: '18px 20px', marginBottom: '22px', borderLeft: '4px solid #f59e0b' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: editingAyushman ? '14px' : 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <picture>
              <source srcSet="/images/ayushman-logo.webp" type="image/webp" />
              <img
                src="/images/ayushman-logo.png"
                alt="Ayushman Bharat Logo"
                width={44}
                height={44}
                loading="lazy"
                decoding="async"
                style={{ width: '44px', height: '44px', objectFit: 'contain', borderRadius: '8px', background: '#ffffff', padding: '3px', border: '1px solid var(--border-color)' }}
              />
            </picture>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 800, fontSize: '14.5px', color: 'var(--text-heading)' }}>
                  Ayushman Bharat (ABHA Health ID &amp; PM-JAY Cover)
                </span>
                <span className={`medco-status-chip ${profile?.abhaNumber || profile?.pmjayBeneficiaryId ? 'online' : 'warn'}`}>
                  {profile?.abhaNumber || profile?.pmjayBeneficiaryId ? 'Linked • Cashless Ready' : 'Not Linked'}
                </span>
              </div>
              <div className="tabular-nums" style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                ABHA No: <strong>{profile?.abhaNumber || 'Not linked'}</strong> • ABHA Address:{' '}
                <strong>{profile?.abhaAddress || 'Not set'}</strong> • PM-JAY Family ID:{' '}
                <strong>{profile?.pmjayBeneficiaryId || 'Add card for ₹0 cashless billing'}</strong>
              </div>
            </div>
          </div>
          <button type="button" className="medco-btn-secondary" style={{ padding: '7px 14px', fontSize: '12px' }} onClick={() => setEditingAyushman((v) => !v)}>
            {editingAyushman ? 'Cancel' : 'Link ABHA / PM-JAY ID'}
          </button>
        </div>

        {editingAyushman && (
          <form onSubmit={handleAyushmanSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', paddingTop: '12px', borderTop: '1px solid var(--border-color)' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>14-Digit ABHA Number</label>
              <input
                className="medco-input tabular-nums"
                value={ayushmanForm.abhaNumber}
                onChange={(e) => setAyushmanForm({ ...ayushmanForm, abhaNumber: e.target.value })}
                placeholder="91-4821-7390-1248"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>ABHA Address</label>
              <input
                className="medco-input"
                value={ayushmanForm.abhaAddress}
                onChange={(e) => setAyushmanForm({ ...ayushmanForm, abhaAddress: e.target.value })}
                placeholder="yourname@abdm"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>PM-JAY Card / Ration ID</label>
              <input
                className="medco-input tabular-nums"
                value={ayushmanForm.pmjayBeneficiaryId}
                onChange={(e) => setAyushmanForm({ ...ayushmanForm, pmjayBeneficiaryId: e.target.value })}
                placeholder="PMJAY-WB-2026-8419"
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button type="submit" className="medco-btn-primary" style={{ width: '100%' }}>Verify &amp; Save Ayushman ID</button>
            </div>
          </form>
        )}
      </div>

      {/* Scheduled Appointments (Cancel / Reschedule / .ics Calendar) */}
      {appointments && appointments.length > 0 && (
        <div style={{ marginBottom: '26px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-heading)', marginBottom: '12px' }}>
            My Booked Appointments ({appointments.length})
          </h2>
          <div style={{ display: 'grid', gap: '10px' }}>
            {appointments.map((appt) => (
              <div key={appt.id} className="medco-surface tabular-nums" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-heading)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span>{appt.selectedDoctor} ({appt.speciality})</span>
                    <span className={`medco-status-chip ${appt.status === 'Cancelled' ? 'danger' : 'online'}`}>{appt.status || 'Confirmed'}</span>
                  </div>
                  <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                    {appt.date} • {appt.timeSlot} • {appt.visitMode} • Patient: {appt.patientName}
                  </div>
                </div>
                {appt.status !== 'Cancelled' && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button className="medco-btn-secondary" style={{ padding: '6px 11px', fontSize: '12px' }} onClick={() => { downloadAppointmentICS(appt); if (onToast) onToast('Calendar invite (.ics) downloaded.', 'success'); }}>
                      Add to Calendar (.ics)
                    </button>
                    <button
                      className="medco-btn-secondary"
                      style={{ padding: '6px 11px', fontSize: '12px' }}
                      onClick={() => {
                        setRescheduleTarget(appt);
                        setRescheduleDate(appt.date >= todayStr ? appt.date : todayStr);
                        setRescheduleSlot(appt.timeSlot);
                      }}
                    >
                      Reschedule
                    </button>
                    <button
                      className="medco-btn-login"
                      style={{ padding: '6px 11px', fontSize: '12px', color: '#dc2626', borderColor: '#ef4444' }}
                      onClick={() => onCancelAppointment(appt.id)}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {rescheduleTarget && (
        <div className="medco-surface" style={{ padding: '16px 20px', marginBottom: '22px', borderColor: 'var(--bg-accent)' }}>
          <form onSubmit={handleRescheduleSubmit} style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>New Date ({rescheduleTarget.selectedDoctor})</label>
              <input type="date" className="medco-input" min={todayStr} value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} required />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>New Slot</label>
              <select className="medco-select" value={rescheduleSlot} onChange={(e) => setRescheduleSlot(e.target.value)}>
                <option value="10:00 AM - 10:30 AM">10:00 AM - 10:30 AM</option>
                <option value="11:30 AM - 12:00 PM">11:30 AM - 12:00 PM</option>
                <option value="03:00 PM - 03:30 PM">03:00 PM - 03:30 PM</option>
                <option value="05:00 PM - 05:30 PM">05:00 PM - 05:30 PM</option>
              </select>
            </div>
            <button type="submit" className="medco-btn-primary">Confirm Reschedule</button>
            <button type="button" className="medco-btn-login" onClick={() => setRescheduleTarget(null)}>Cancel</button>
          </form>
        </div>
      )}

      {/* Search Prescriptions */}
      <div style={{ marginBottom: '16px', maxWidth: '420px' }}>
        <input
          type="text"
          className="medco-input"
          placeholder="Search Rx by ID, doctor, diagnosis, or medication..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Official Read-Only Prescriptions */}
      <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-heading)', marginBottom: '12px' }}>
        Official Prescriptions ({filteredRx.length})
      </h2>
      <div style={{ display: 'grid', gap: '16px', marginBottom: '32px' }}>
        {filteredRx.length === 0 ? (
          <EmptyStateCard
            icon={<FileRxIcon size={20} />}
            title="No prescriptions found"
            description={searchTerm ? `No prescriptions matched "${searchTerm}".` : 'Verified prescriptions issued by your MedCo doctor appear here automatically.'}
            actionLabel={searchTerm ? 'Clear Search' : null}
            onAction={searchTerm ? () => setSearchTerm('') : null}
          />
        ) : (
          filteredRx.map((rx) => {
            const requested = hasPendingRefill(rx.rxId);
            return (
              <div key={rx.rxId} className="medco-surface" style={{ padding: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px', marginBottom: '14px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <span className="tabular-nums" style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-heading)' }}>Rx {rx.rxId}</span>
                      <span className="medco-status-chip online">
                        <LockIcon size={11} /> Read-Only Verified Rx
                      </span>
                    </div>
                    <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      <strong>{rx.doctorName}</strong> ({rx.specialty}) • Issued {rx.date}
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Patient: {rx.patientName} ({rx.age} yrs, {rx.gender}) • Diagnosis: <strong>{rx.diagnosis}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button className="medco-btn-primary" style={{ padding: '8px 14px', fontSize: '12.5px' }} onClick={() => exportPrescriptionPDF(rx, vitals, (msg) => onToast && onToast(msg, 'warning'), sevenDay)}>
                      <DownloadIcon size={14} /> Download PDF Rx
                    </button>
                    <button
                      className="medco-btn-secondary"
                      style={{ padding: '8px 14px', fontSize: '12.5px', opacity: requested ? 0.65 : 1 }}
                      disabled={requested}
                      onClick={() => onRequestRefill(rx)}
                    >
                      {requested ? 'Refill Requested' : 'Request Refill'}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', marginBottom: '14px' }}>
                  {rx.medications.map((med, idx) => {
                    const doseKey = `${rx.rxId}-${idx}`;
                    const taken = Boolean(adherenceMap?.[doseKey]);
                    return (
                      <div key={idx} style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <div style={{ fontWeight: 700, fontSize: '13.5px', color: 'var(--text-heading)' }}>{med.name}</div>
                          <label style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', color: taken ? 'var(--bg-accent)' : 'var(--text-muted)', fontWeight: 700 }}>
                            <input type="checkbox" checked={taken} onChange={() => onToggleDose(doseKey, !taken)} />
                            {taken ? 'Taken' : 'Log Dose'}
                          </label>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>{med.schedule}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Duration: {med.duration}</div>
                      </div>
                    );
                  })}
                </div>

                <div className="tabular-nums" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', fontSize: '12.5px', color: 'var(--text-secondary)', background: 'var(--bg-subtle)', padding: '10px 14px', borderRadius: '8px' }}>
                  <div><strong>Clinical Notes:</strong> {rx.notes}</div>
                  <div><strong>Watch Snapshot:</strong> BP {vitals.systolic}/{vitals.diastolic} mmHg • HR {vitals.heartRate} bpm</div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Chronological Visit Timeline */}
      <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-heading)', marginBottom: '12px' }}>
        Chronological Visit Timeline ({visitTimeline.length})
      </h2>
      <div className="medco-surface" style={{ padding: '18px 20px' }}>
        {visitTimeline.map((visit, idx) => (
          <div
            key={visit.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              padding: '12px 0',
              borderBottom: idx !== visitTimeline.length - 1 ? '1px solid var(--border-color)' : 'none'
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-heading)' }}>
                {visit.doctor} — {visit.department}
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                {visit.date} • {visit.mode} • {visit.summary}
              </div>
            </div>
            <span className="medco-status-chip online">{visit.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
