import React, { useState } from 'react';
import {
  CheckCircleIcon,
  CreditCardIcon,
  DownloadIcon,
  LockIcon,
  ShieldIcon,
  SparklesIcon
} from './Icons';

const CLINICAL_CARE_PACKAGES = [
  {
    id: 'pkg-gp',
    title: 'Instant General Physician Teleconsult Credit',
    category: 'Consultation',
    price: 399,
    desc: 'Priority 1-on-1 video consult credit + PDF digital prescription.'
  },
  {
    id: 'pkg-watch',
    title: 'Smartwatch Telemetry Continuous Care Plan',
    category: 'Telemetry Plan',
    price: 499,
    desc: 'Annual BLE/Da Fit BP, HR & Lead II ECG alert escalation monitoring.'
  },
  {
    id: 'pkg-cardio',
    title: 'Cardiology Heart & BP Specialist Review',
    category: 'Cardiology',
    price: 699,
    desc: 'Senior Cardiologist review of 7-day wearable analytics & threshold tuning.'
  },
  {
    id: 'pkg-labs',
    title: 'Comprehensive CBC, Lipid & Glycemic Lab Panel',
    category: 'Diagnostics',
    price: 899,
    desc: 'Preventive blood workup synced cleanly into MedCo AI Report Analyzer.'
  }
];

function printPaymentReceipt(rec) {
  const win = window.open('', '_blank', 'width=760,height=640');
  if (!win) return;
  const escape = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>MedCo Payment Receipt — ${escape(rec.invoiceNo)}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; padding: 36px; max-width: 720px; margin: 0 auto; }
          .top { display: flex; justify-content: space-between; border-bottom: 2px solid #0f766e; padding-bottom: 16px; margin-bottom: 22px; }
          .brand { font-size: 22px; font-weight: 800; color: #0f766e; }
          .sub { font-size: 12px; color: #475569; margin-top: 3px; }
          .box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px 16px; margin-bottom: 18px; font-size: 13px; line-height: 1.7; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 22px; }
          th, td { border: 1px solid #cbd5e1; padding: 10px 12px; font-size: 13px; text-align: left; }
          th { background: #0f766e; color: #ffffff; }
          .total { font-size: 18px; font-weight: 800; text-align: right; color: #0f172a; }
          .foot { border-top: 1px solid #cbd5e1; padding-top: 14px; font-size: 12px; color: #475569; }
        </style>
      </head>
      <body>
        <div class="top">
          <div>
            <div class="brand">MedCo Healthcare — Tax &amp; Clinical Receipt</div>
            <div class="sub">HMAC-SHA256 Verified Digital Billing</div>
          </div>
          <div style="text-align:right;font-size:12.5px;">
            <div><strong>Invoice:</strong> ${escape(rec.invoiceNo)}</div>
            <div><strong>Date:</strong> ${escape(new Date(rec.createdAt).toLocaleString('en-IN'))}</div>
            <div><strong>Status:</strong> ${escape(rec.status || 'Paid')}</div>
          </div>
        </div>
        <div class="box">
          <div><strong>Billed To:</strong> ${escape(rec.patientName)} (${escape(rec.email)})</div>
          <div><strong>Order ID:</strong> ${escape(rec.orderId)}</div>
          <div><strong>Transaction ID:</strong> ${escape(rec.paymentId)}</div>
          <div><strong>Payment Method:</strong> ${escape(rec.method)}</div>
        </div>
        <table>
          <thead><tr><th>Service Description</th><th>Category</th><th>Amount (INR)</th></tr></thead>
          <tbody>
            <tr><td>${escape(rec.description)}</td><td>${escape(rec.category || 'Healthcare')}</td><td>₹${escape(rec.amount)}</td></tr>
          </tbody>
        </table>
        <div class="total">Total Paid: ₹${escape(rec.amount)}</div>
        <div class="foot">Generated automatically by MedCo Payment Portal • Verified Signature: ${escape(String(rec.signature || '').slice(0, 20))}...</div>
        <script>window.print();</script>
      </body>
    </html>
  `);
  win.document.close();
}

export default function PaymentsPortalView({
  currentBooking,
  payments = [],
  paymentMethod,
  onSelectMethod,
  onCompleteBookingPayment,
  onDirectCheckout,
  processing,
  userSession,
  onToast
}) {
  const defaultEmail = typeof userSession === 'object' ? userSession?.identifier || '' : userSession || '';
  const defaultName = typeof userSession === 'object' ? userSession?.name || '' : '';

  const [selectedPkg, setSelectedPkg] = useState(CLINICAL_CARE_PACKAGES[0]);
  const [billingName, setBillingName] = useState(defaultName || 'Rahul Sharma');
  const [billingEmail, setBillingEmail] = useState(defaultEmail || 'patient@medco.in');
  const [upiId, setUpiId] = useState('patient@okaxis');
  const [cardLast4, setCardLast4] = useState('4242');
  const [bankName, setBankName] = useState('HDFC Bank');

  const activeMode = currentBooking ? 'booking' : 'package';
  const checkoutTitle = activeMode === 'booking'
    ? `${currentBooking.selectedDoctor} (${currentBooking.speciality})`
    : selectedPkg.title;
  const checkoutAmount = activeMode === 'booking' ? (currentBooking.fee || 399) : selectedPkg.price;

  const totalSpent = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const handlePaySubmit = (e) => {
    e.preventDefault();
    if (paymentMethod === 'upi' && !upiId.includes('@')) {
      if (onToast) onToast('Enter a valid UPI ID (e.g. name@okaxis).', 'error');
      return;
    }
    if (activeMode === 'booking') {
      onCompleteBookingPayment({
        email: billingEmail.trim(),
        patientName: currentBooking.patientName || billingName.trim()
      });
    } else {
      onDirectCheckout({
        pkg: selectedPkg,
        patientName: billingName.trim() || 'MedCo Patient',
        email: billingEmail.trim(),
        method: paymentMethod
      });
    }
  };

  return (
    <div className="medco-section-wrap">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '14px', marginBottom: '22px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CreditCardIcon size={22} /> MedCo Payment Portal &amp; Billing
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', margin: 0 }}>
            HMAC-SHA256 verified checkout, automated email invoices, clinical care plans, and downloadable receipts.
          </p>
        </div>
        <span className="medco-status-chip online">
          <LockIcon size={12} /> 256-Bit Encrypted &amp; HMAC Verified
        </span>
      </div>

      {/* Billing KPI Strip */}
      <div className="medco-features-grid tabular-nums" style={{ marginTop: 0, marginBottom: '24px' }}>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>Total Paid</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-heading)', marginTop: '4px' }}>₹{totalSpent.toLocaleString()}</div>
        </div>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>Verified Invoices</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--bg-accent)', marginTop: '4px' }}>{payments.length}</div>
        </div>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>Active Checkout</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-heading)', marginTop: '6px' }}>
            {activeMode === 'booking' ? `Appointment Due • ₹${checkoutAmount}` : `Care Package • ₹${checkoutAmount}`}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '22px', alignItems: 'start' }}>
        {/* Left: Checkout & Care Plans */}
        <div className="medco-surface" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--text-heading)' }}>
              {activeMode === 'booking' ? 'Complete Appointment Payment' : 'Pay for Clinical Service / Plan'}
            </h2>
            <ShieldIcon size={17} />
          </div>

          {activeMode !== 'booking' && (
            <div style={{ display: 'grid', gap: '8px', marginBottom: '18px' }}>
              {CLINICAL_CARE_PACKAGES.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedPkg(pkg)}
                  style={{
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: selectedPkg.id === pkg.id ? '1.5px solid var(--bg-accent)' : '1px solid var(--border-color)',
                    background: selectedPkg.id === pkg.id ? 'var(--bg-emerald-soft)' : 'var(--bg-subtle)',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                    <strong style={{ fontSize: '13.5px', color: 'var(--text-heading)' }}>{pkg.title}</strong>
                    <span className="tabular-nums" style={{ fontWeight: 800, color: 'var(--bg-accent)', fontSize: '14px' }}>₹{pkg.price}</span>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px' }}>{pkg.desc}</div>
                </button>
              ))}
            </div>
          )}

          {activeMode === 'booking' && (
            <div className="tabular-nums" style={{ background: 'var(--bg-subtle)', padding: '14px', borderRadius: '10px', marginBottom: '16px', border: '1px solid var(--border-color)', fontSize: '13px', lineHeight: 1.65 }}>
              <div><strong>Order ID:</strong> {currentBooking.orderId}</div>
              <div><strong>Doctor:</strong> {currentBooking.selectedDoctor} ({currentBooking.speciality})</div>
              <div><strong>Patient:</strong> {currentBooking.patientName}</div>
              <div><strong>Schedule:</strong> {currentBooking.date} | {currentBooking.timeSlot}</div>
            </div>
          )}

          <form onSubmit={handlePaySubmit} style={{ display: 'grid', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Patient / Payer Name</label>
                <input
                  required
                  className="medco-input"
                  value={billingName}
                  onChange={(e) => setBillingName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Receipt Email Address *</label>
                <input
                  required
                  type="email"
                  className="medco-input"
                  value={billingEmail}
                  onChange={(e) => setBillingEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </div>

            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-heading)' }}>Payment Method</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                {[
                  { id: 'upi', label: 'UPI / QR' },
                  { id: 'card', label: 'Card' },
                  { id: 'netbanking', label: 'Net Banking' }
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMethod(m.id)}
                    style={{
                      padding: '9px 8px',
                      borderRadius: '8px',
                      border: paymentMethod === m.id ? '1.5px solid var(--bg-accent)' : '1px solid var(--border-strong)',
                      background: paymentMethod === m.id ? 'var(--bg-emerald-soft)' : 'var(--bg-card)',
                      color: paymentMethod === m.id ? 'var(--bg-accent)' : 'var(--text-primary)',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer'
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {paymentMethod === 'upi' && (
              <div style={{ background: 'var(--bg-subtle)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>UPI ID (GPay / PhonePe / Paytm)</label>
                <input
                  className="medco-input"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@okicici"
                />
              </div>
            )}

            {paymentMethod === 'card' && (
              <div style={{ background: 'var(--bg-subtle)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', display: 'grid', gap: '8px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Card Ending Digits (Sandbox Preview)</label>
                  <input
                    className="medco-input tabular-nums"
                    maxLength={4}
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                    placeholder="4242"
                  />
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Card data is tokenized via Razorpay sandbox order &amp; never stored.</div>
              </div>
            )}

            {paymentMethod === 'netbanking' && (
              <div style={{ background: 'var(--bg-subtle)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Select Bank</label>
                <select className="medco-select" value={bankName} onChange={(e) => setBankName(e.target.value)}>
                  <option value="HDFC Bank">HDFC Bank</option>
                  <option value="ICICI Bank">ICICI Bank</option>
                  <option value="State Bank of India">State Bank of India</option>
                  <option value="Axis Bank">Axis Bank</option>
                </select>
              </div>
            )}

            <div className="tabular-nums" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px solid var(--border-color)', fontSize: '14px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>{checkoutTitle}</span>
              <strong style={{ fontSize: '18px', color: 'var(--text-heading)' }}>₹{checkoutAmount}</strong>
            </div>

            <button type="submit" disabled={processing} className="medco-btn-primary" style={{ width: '100%' }}>
              {processing ? 'Verifying Signature & Sending Receipt...' : `Pay ₹${checkoutAmount} Now`}
            </button>
          </form>
        </div>

        {/* Right: Verified Transaction History & Printable Receipts */}
        <div className="medco-surface" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--text-heading)' }}>
              Verified Invoices &amp; Receipts
            </h2>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>Auto-emailed on verification</span>
          </div>

          {payments.length === 0 ? (
            <div style={{ padding: '28px 16px', textAlign: 'center', background: 'var(--bg-subtle)', borderRadius: '10px', border: '1px dashed var(--border-strong)', color: 'var(--text-muted)', fontSize: '13px' }}>
              <SparklesIcon size={18} />
              <div style={{ marginTop: '8px', fontWeight: 600 }}>No payments completed yet.</div>
              <div style={{ marginTop: '4px', fontSize: '12px' }}>Complete a consultation payment or select a clinical plan to generate a verifiable invoice &amp; email receipt.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {payments.map((pay) => (
                <div
                  key={pay.id || pay.paymentId}
                  className="tabular-nums"
                  style={{ padding: '14px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '13.5px', color: 'var(--text-heading)' }}>{pay.invoiceNo}</div>
                      <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>{pay.description}</div>
                    </div>
                    <span className="medco-status-chip online">
                      <CheckCircleIcon size={12} /> ₹{pay.amount}
                    </span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '10px' }}>
                    {pay.method} • Txn: <code>{pay.paymentId}</code> • {new Date(pay.createdAt).toLocaleString('en-IN')}
                  </div>
                  <button
                    type="button"
                    className="medco-btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '12px' }}
                    onClick={() => printPaymentReceipt(pay)}
                  >
                    <DownloadIcon size={14} /> Download Receipt PDF
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
