import React, { useState } from 'react';
import {
  CheckCircleIcon,
  CreditCardIcon,
  GoogleColorIcon,
  LockIcon,
  MailIcon,
  ShieldIcon,
  UserIcon
} from './Icons';
import { SkeletonCard } from './SkeletonLoader';

export const OWNER_ADMIN_EMAIL = 'kumarishav1456@gmail.com';

export default function AdminPortalView({
  adminAuth,
  userSession,
  onAdminPasswordLogin,
  onAdminGoogleLogin,
  onRefreshOverview,
  onSendBroadcastEmail,
  onLogoutAdmin,
  overview,
  loadingOverview,
  onToggleDoctorRole,
  onTriggerBackup
}) {
  const [password, setPassword] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState('emails');
  const [mailForm, setMailForm] = useState({
    recipient: 'all',
    subject: 'MedCo Platform Health & Telemetry Update',
    message: 'Your MedCo clinical records, smartwatch telemetry, and digital prescriptions are synced and ready.'
  });
  const [sendingMail, setSendingMail] = useState(false);

  const sessionEmail = String(
    (typeof userSession === 'object' ? userSession?.identifier : userSession) || ''
  ).trim().toLowerCase();
  const isSessionOwner = sessionEmail === OWNER_ADMIN_EMAIL && (typeof userSession !== 'object' || userSession?.role === 'admin' || userSession?.provider === 'Google');
  const isAdminUnlocked = Boolean(adminAuth?.email?.toLowerCase() === OWNER_ADMIN_EMAIL || isSessionOwner);

  const handleAdminFormSubmit = async (e) => {
    e.preventDefault();
    setAuthErr('');
    if (!password || password.length < 6) {
      setAuthErr('Enter your Owner Admin password (min 6 chars).');
      return;
    }
    setSubmitting(true);
    try {
      const err = await onAdminPasswordLogin(OWNER_ADMIN_EMAIL, password);
      if (err) setAuthErr(err);
      else setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBroadcastSubmit = async (e) => {
    e.preventDefault();
    if (!mailForm.subject.trim() || !mailForm.message.trim()) return;
    setSendingMail(true);
    try {
      await onSendBroadcastEmail(mailForm);
    } finally {
      setSendingMail(false);
    }
  };

  if (!isAdminUnlocked) {
    return (
      <div style={{ maxWidth: '470px', margin: '48px auto', padding: '0 20px', width: '100%', flex: 1 }}>
        <div className="medco-surface" style={{ padding: '28px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--bg-accent)', marginBottom: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <ShieldIcon size={14} /> Owner-Only Governance Console
          </div>
          <h1 style={{ fontSize: '23px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 8px 0' }}>
            Admin Portal Sign-In
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '18px', lineHeight: 1.55 }}>
            Access is strictly locked to the owner account <strong>{OWNER_ADMIN_EMAIL}</strong>. All other email addresses receive <code>403 Forbidden</code>.
          </p>

          {sessionEmail && sessionEmail !== OWNER_ADMIN_EMAIL && (
            <div style={{ background: 'var(--bg-amber-soft)', border: '1px solid #f59e0b', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', marginBottom: '16px', fontWeight: 600 }}>
              Currently signed in as <strong>{sessionEmail}</strong>. Sign in with <strong>{OWNER_ADMIN_EMAIL}</strong> to unlock Owner Admin controls.
            </div>
          )}

          <button
            type="button"
            onClick={onAdminGoogleLogin}
            className="medco-btn-secondary"
            style={{ width: '100%', marginBottom: '14px', padding: '10px 14px' }}
          >
            <GoogleColorIcon size={16} />
            <span>Continue with Google ({OWNER_ADMIN_EMAIL})</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px', fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>
            <span style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
            OR OWNER PASSWORD
            <span style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
          </div>

          <form onSubmit={handleAdminFormSubmit} style={{ display: 'grid', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Locked Owner Email</label>
              <input
                type="email"
                className="medco-input"
                value={OWNER_ADMIN_EMAIL}
                readOnly
                style={{ opacity: 0.85, cursor: 'not-allowed' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Admin Password</label>
              <input
                type="password"
                className="medco-input"
                placeholder="Enter Owner Admin password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); setAuthErr(''); }}
                required
              />
            </div>
            {authErr && <div style={{ color: '#ef4444', fontSize: '12px', fontWeight: 700 }}>{authErr}</div>}

            <button type="submit" disabled={submitting} className="medco-btn-primary" style={{ width: '100%' }}>
              <LockIcon size={14} /> {submitting ? 'Verifying Owner...' : 'Unlock Owner Admin Portal'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const stats = overview?.stats || {};
  const emails = overview?.emailLogs || [];
  const payments = overview?.payments || [];
  const users = overview?.users || [];
  const audits = overview?.auditLogs || [];

  return (
    <div className="medco-section-wrap">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '22px' }}>
        <div>
          <div style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="medco-status-chip online">
              <ShieldIcon size={12} /> Verified Owner: {OWNER_ADMIN_EMAIL}
            </span>
            <span className="medco-status-chip online">
              DB: {overview?.storageMode === 'mongodb' ? 'MongoDB Atlas' : overview?.storageMode === 'sqlite' ? 'SQLite (medco.db)' : 'Local Storage'}
            </span>
            <span className={`medco-status-chip ${overview?.smtpConfigured ? 'online' : 'warn'}`}>
              <MailIcon size={12} /> {overview?.smtpConfigured ? `Live SMTP (${overview.smtpUser})` : 'Outbox Mode (Add SMTP_PASS in backend/.env for Gmail delivery)'}
            </span>
            <span className="medco-status-chip online">
              <CheckCircleIcon size={12} /> Dual Updates → User + {OWNER_ADMIN_EMAIL}
            </span>
          </div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 4px 0' }}>
            MedCo Owner Admin Console
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', margin: 0 }}>
            Platform-wide email automation monitor, user directory, billing revenue ledger, and security audit logs.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {onTriggerBackup && (
            <button type="button" className="medco-btn-primary" onClick={onTriggerBackup}>
              Run DB Backup
            </button>
          )}
          <button type="button" className="medco-btn-secondary" onClick={onRefreshOverview} disabled={loadingOverview}>
            {loadingOverview ? 'Refreshing...' : 'Refresh Telemetry'}
          </button>
          <button type="button" className="medco-btn-login" onClick={onLogoutAdmin}>
            Lock Admin
          </button>
        </div>
      </div>

      {loadingOverview && !overview && (
        <div className="medco-features-grid" style={{ marginTop: 0, marginBottom: '22px' }}>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      )}

      {/* Admin KPI Strip */}
      <div className="medco-features-grid tabular-nums" style={{ marginTop: 0, marginBottom: '22px' }}>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Registered Accounts</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-heading)', marginTop: '4px' }}>{stats.totalUsers ?? users.length}</div>
        </div>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Total Billing Revenue</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--bg-accent)', marginTop: '4px' }}>₹{(stats.totalRevenueInr || 0).toLocaleString()}</div>
        </div>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>p95 API Latency &amp; Cache</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-heading)', marginTop: '4px' }}>
            {overview?.telemetry?.p95Ms ?? 0}ms{' '}
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--bg-accent)' }}>
              ({overview?.cache?.hitRatePercent ?? 0}% cache hit)
            </span>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Cache: {overview?.cache?.mode || 'memory-lru'} • Backups: {Array.isArray(overview?.backups) ? overview.backups.length : 0} • Jobs done: {overview?.jobQueue?.completed ?? 0}
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '18px' }}>
        {[
          { id: 'emails', label: `Email Automation & Outbox (${emails.length})` },
          { id: 'payments', label: `Payments & Revenue (${payments.length})` },
          { id: 'users', label: `Users & Roles (${users.length})` },
          { id: 'audit', label: `Security Audit Log (${audits.length})` }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? 'medco-btn-primary' : 'medco-btn-secondary'}
            style={{ padding: '8px 14px', fontSize: '12.5px' }}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'emails' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '20px', alignItems: 'start' }}>
          <div className="medco-surface" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 12px 0', color: 'var(--text-heading)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MailIcon size={17} /> Send Update Email to Users
            </h2>
            <form onSubmit={handleBroadcastSubmit} style={{ display: 'grid', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Recipient (`all` or specific email)</label>
                <input
                  className="medco-input"
                  value={mailForm.recipient}
                  onChange={(e) => setMailForm({ ...mailForm, recipient: e.target.value })}
                  placeholder="all or patient@medco.in"
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Email Subject</label>
                <input
                  className="medco-input"
                  value={mailForm.subject}
                  onChange={(e) => setMailForm({ ...mailForm, subject: e.target.value })}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Message Body</label>
                <textarea
                  rows={4}
                  className="medco-textarea"
                  value={mailForm.message}
                  onChange={(e) => setMailForm({ ...mailForm, message: e.target.value })}
                  required
                />
              </div>
              <button type="submit" disabled={sendingMail} className="medco-btn-primary">
                {sendingMail ? 'Dispatching Emails...' : 'Send Email Update Now'}
              </button>
            </form>
          </div>

          <div className="medco-surface" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 12px 0', color: 'var(--text-heading)' }}>
              Automated Notification Log
            </h2>
            {emails.length === 0 ? (
              <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No emails dispatched yet. Login alerts, OTP codes, booking updates, and payment receipts will appear here live.</div>
            ) : (
              <div style={{ display: 'grid', gap: '8px', maxHeight: '420px', overflowY: 'auto' }}>
                {emails.map((em) => (
                  <div key={em.id} className="tabular-nums" style={{ padding: '11px 12px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', fontSize: '12.5px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <strong style={{ color: 'var(--text-heading)' }}>{em.to}</strong>
                      <span className={`medco-status-chip ${em.status === 'sent' ? 'online' : em.status === 'failed' ? 'danger' : 'warn'}`}>
                        {em.eventType} • {em.status}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>{em.subject}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>{new Date(em.timestamp).toLocaleString('en-IN')}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="medco-surface tabular-nums" style={{ padding: '20px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 14px 0', color: 'var(--text-heading)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CreditCardIcon size={17} /> All Verified Payments
          </h2>
          {payments.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No transactions recorded yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="medco-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Patient</th>
                    <th>Email</th>
                    <th>Service</th>
                    <th>Method</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id || p.paymentId}>
                      <td><strong>{p.invoiceNo}</strong></td>
                      <td>{p.patientName}</td>
                      <td>{p.email}</td>
                      <td>{p.description}</td>
                      <td>{p.method}</td>
                      <td><strong style={{ color: 'var(--bg-accent)' }}>₹{p.amount}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="medco-surface" style={{ padding: '20px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 14px 0', color: 'var(--text-heading)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <UserIcon size={17} /> Registered Users ({users.length})
          </h2>
          <div style={{ overflowX: 'auto' }}>
            <table className="medco-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Identifier / Email</th>
                  <th>Role</th>
                  <th>Created</th>
                  <th>Practitioner Access</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id || u.identifier}>
                    <td><strong>{u.name}</strong></td>
                    <td>{u.identifier}</td>
                    <td>
                      <span className={`medco-status-chip ${u.role === 'admin' ? 'online' : u.role === 'doctor' ? 'warn' : 'offline'}`}>
                        <CheckCircleIcon size={11} /> {u.role}
                      </span>
                    </td>
                    <td className="tabular-nums">{u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : '-'}</td>
                    <td>
                      {u.role !== 'admin' && onToggleDoctorRole ? (
                        <button
                          type="button"
                          className="medco-btn-secondary"
                          style={{ padding: '4px 10px', fontSize: '11.5px' }}
                          onClick={() => onToggleDoctorRole(u.identifier, u.role === 'doctor' ? 'revoke' : 'approve')}
                        >
                          {u.role === 'doctor' ? 'Revoke Doctor' : 'Verify as Doctor'}
                        </button>
                      ) : (
                        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="medco-surface" style={{ padding: '20px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 14px 0', color: 'var(--text-heading)' }}>
            Security &amp; Clinical Audit Trail
          </h2>
          {audits.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No audit entries recorded yet.</div>
          ) : (
            <div style={{ display: 'grid', gap: '8px' }}>
              {audits.map((a, idx) => (
                <div key={idx} className="tabular-nums" style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', fontSize: '12.5px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <strong>{a.action}</strong> • <span style={{ color: 'var(--text-secondary)' }}>{a.actor} ({a.role})</span> — {a.detail}
                  </div>
                  <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>{new Date(a.timestamp).toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
