import React from 'react';
import {
  ActivityIcon,
  CalendarIcon,
  CheckCircleIcon,
  CreditCardIcon,
  DownloadIcon,
  MailIcon,
  ShieldIcon,
  StethoscopeIcon,
  VideoIcon
} from './Icons';
import { downloadReceiptPDF, normalizeReceiptRecord, printOfficialReceipt } from '../utils/receiptGenerator';

function getInitials(name = '') {
  return name
    .replace(/^Dr\.\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function VerifiedDoctorsView({ doctorsList, onBookSlot, onVideoConsult }) {
  return (
    <div className="medco-section-wrap">
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShieldIcon size={22} /> NMC-Verified Doctors Directory
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', margin: 0 }}>
          Credentialed specialists synced with real-time clinical duty availability.
        </p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '18px' }}>
        {doctorsList.map((doc, idx) => (
          <div key={idx} className="medco-surface" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="medco-avatar">{getInitials(doc.name)}</div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-heading)' }}>{doc.name}</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '12.5px' }}>{doc.spec}</div>
                </div>
              </div>
              <span className={`medco-status-chip ${doc.available ? 'online' : 'danger'}`}>
                {doc.available ? 'Available' : 'Off-Duty'}
              </span>
            </div>
            <div className="tabular-nums" style={{ color: 'var(--text-muted)', fontSize: '12.5px', marginBottom: '6px' }}>
              {doc.exp} • Consultation Fee: <strong style={{ color: 'var(--text-heading)' }}>₹{doc.fee}</strong>
            </div>
            <div style={{ color: 'var(--bg-accent)', fontSize: '12px', fontWeight: 600, marginBottom: '16px' }}>
              Patient Rating: {doc.reviews}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                className="medco-btn-primary"
                style={{ flex: 1, padding: '8px', fontSize: '12.5px', opacity: doc.available ? 1 : 0.5, cursor: doc.available ? 'pointer' : 'not-allowed' }}
                disabled={!doc.available}
                onClick={() => onBookSlot(doc.spec, doc.name)}
              >
                {doc.available ? 'Book Slot' : 'Off-Duty'}
              </button>
              <button
                className="medco-btn-secondary"
                style={{ flex: 1, padding: '8px', fontSize: '12.5px', opacity: doc.available ? 1 : 0.5, cursor: doc.available ? 'pointer' : 'not-allowed' }}
                disabled={!doc.available}
                onClick={() => onVideoConsult(doc.spec)}
              >
                Video Consult
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function VideoConsultView({ specialtiesList, onConsult }) {
  return (
    <div style={{ flex: 1 }}>
      <section style={{ background: 'var(--bg-card)', padding: '44px 24px', borderBottom: '1px solid var(--border-color)' }}>
        <div style={{ maxWidth: '1240px', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '36px', alignItems: 'center' }}>
          <div>
            <div className="medco-eyebrow">
              <VideoIcon size={14} /> Encrypted P2P WebRTC Telehealth
            </div>
            <h1 style={{ fontSize: '34px', fontWeight: 800, color: 'var(--text-heading)', lineHeight: 1.15, margin: '0 0 12px 0' }}>
              Remote Specialist Consultations with Live Telemetry
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '15px', marginBottom: '22px', lineHeight: 1.6 }}>
              Launch an encrypted video consultation room where your live smartwatch BP, Heart Rate, and SpO2 HUD are streamed directly to the attending specialist.
            </p>
            <button className="medco-btn-primary" onClick={() => onConsult('General Physician')}>
              <VideoIcon size={16} /> Start Video Consult Now
            </button>
          </div>

          <div className="medco-surface" style={{ padding: '24px', background: 'var(--bg-subtle)' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: '12px' }}>
              Clinical Telehealth Workflow
            </div>
            <div style={{ display: 'grid', gap: '10px', fontSize: '13.5px' }}>
              <div className="medco-surface" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <CheckCircleIcon size={16} />
                <span>Select department &amp; describe chief symptoms</span>
              </div>
              <div className="medco-surface" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <VideoIcon size={16} />
                <span>Connect via browser WebRTC peer-to-peer room</span>
              </div>
              <div className="medco-surface" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <ActivityIcon size={16} />
                <span>Live smartwatch vitals overlaid in doctor portal</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="medco-section-wrap">
        <h2 style={{ fontSize: '19px', fontWeight: 700, marginBottom: '16px', color: 'var(--text-heading)' }}>Clinical Specialities</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '32px' }}>
          {specialtiesList.map((item, idx) => (
            <div key={idx} className="medco-card" style={{ cursor: 'pointer', padding: '20px' }} onClick={() => onConsult(item.title)}>
              <div className="medco-card-icon"><StethoscopeIcon size={18} /></div>
              <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-heading)' }}>{item.title}</div>
              <div className="tabular-nums" style={{ color: 'var(--text-muted)', fontSize: '12.5px', margin: '4px 0 10px' }}>Consultation: ₹{item.price}</div>
              <span style={{ color: 'var(--bg-accent)', fontWeight: 600, fontSize: '12.5px' }}>Consult now →</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BookAppointmentView({ specialtiesList, healthConcernsList, doctorsList, onOpenBooking }) {
  return (
    <div className="medco-section-wrap">
      <div style={{ marginBottom: '26px' }}>
        <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CalendarIcon size={22} /> Book Clinic or Telehealth Appointment
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', margin: 0 }}>
          Schedule verified specialists with automated past-date blocking and conflict-free slot reservation.
        </p>
      </div>

      <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '14px', color: 'var(--text-heading)' }}>Specialities</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '36px' }}>
        {specialtiesList.map((item, idx) => (
          <div key={idx} className="medco-card" style={{ padding: '18px', cursor: 'pointer' }} onClick={() => onOpenBooking(item.title)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span className="medco-avatar" style={{ width: '34px', height: '34px', fontSize: '11px' }}>{item.code || item.title.slice(0, 2).toUpperCase()}</span>
              <span className="tabular-nums" style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-heading)' }}>₹{item.price}</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-heading)', marginBottom: '4px' }}>{item.title}</div>
            <span style={{ color: 'var(--bg-accent)', fontWeight: 600, fontSize: '12.5px' }}>Book slot →</span>
          </div>
        ))}
      </div>

      <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '14px', color: 'var(--text-heading)' }}>Common Clinical Concerns</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '14px', marginBottom: '36px' }}>
        {healthConcernsList.map((item, idx) => (
          <div key={idx} className="medco-card" style={{ padding: '18px', cursor: 'pointer' }} onClick={() => onOpenBooking(item.dept)}>
            <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-heading)', marginBottom: '4px' }}>{item.title}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '10px' }}>Routes to {item.dept}</div>
            <span style={{ color: 'var(--bg-accent)', fontWeight: 600, fontSize: '12.5px' }}>Schedule visit →</span>
          </div>
        ))}
      </div>

      <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '14px', color: 'var(--text-heading)' }}>Available Practitioners</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(245px, 1fr))', gap: '14px' }}>
        {doctorsList.map((doc, idx) => (
          <div key={idx} className="medco-surface" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div className="medco-avatar">{getInitials(doc.name)}</div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text-heading)' }}>{doc.name}</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '12.5px' }}>{doc.spec}</div>
                </div>
              </div>
              <span className={`medco-status-chip ${doc.available ? 'online' : 'danger'}`}>
                {doc.available ? 'Available' : 'Off-Duty'}
              </span>
            </div>
            <div className="tabular-nums" style={{ color: 'var(--text-muted)', fontSize: '12px', marginBottom: '6px' }}>{doc.exp} • ₹{doc.fee}</div>
            <div style={{ color: 'var(--bg-accent)', fontSize: '12px', fontWeight: 600, marginBottom: '14px' }}>{doc.reviews}</div>
            <button
              className="medco-btn-primary"
              style={{ width: '100%', padding: '8px', fontSize: '12.5px', opacity: doc.available ? 1 : 0.5, cursor: doc.available ? 'pointer' : 'not-allowed' }}
              disabled={!doc.available}
              onClick={() => onOpenBooking(doc.spec, doc.name)}
            >
              {doc.available ? 'Book Slot' : 'Currently Off-Duty'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PaymentView({ currentBooking, paymentMethod, onSelectMethod, onPay, processing }) {
  return (
    <div style={{ maxWidth: '560px', margin: '36px auto', padding: '0 20px', width: '100%', flex: 1 }}>
      <div className="medco-surface" style={{ padding: '26px' }}>
        <h2 style={{ margin: '0 0 16px 0', fontSize: '21px', color: 'var(--text-heading)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CreditCardIcon size={20} /> Secure Checkout (HMAC Verified)
        </h2>
        <div className="tabular-nums" style={{ background: 'var(--bg-subtle)', padding: '16px', borderRadius: '10px', marginBottom: '20px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '6px' }}>Appointment Summary</div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Order ID: <strong>{currentBooking?.orderId}</strong></div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Patient: <strong>{currentBooking?.patientName}</strong> ({currentBooking?.age} yrs, {currentBooking?.gender})</div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Doctor: <strong>{currentBooking?.selectedDoctor}</strong> ({currentBooking?.speciality})</div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Mode: <strong>{currentBooking?.visitMode}</strong></div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Schedule: <strong>{currentBooking?.date}</strong> | {currentBooking?.timeSlot}</div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-heading)', marginTop: '10px', borderTop: '1px solid var(--border-color)', paddingTop: '8px' }}>
            Total Amount: ₹{currentBooking?.fee || 399}
          </div>
        </div>

        <h3 style={{ fontSize: '14px', marginBottom: '10px' }}>Select Payment Method</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
          {[
            { id: 'upi', label: 'Google Pay / PhonePe / UPI' },
            { id: 'card', label: 'Credit / Debit Card' },
            { id: 'netbanking', label: 'Net Banking' }
          ].map((m) => (
            <label
              key={m.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '11px 12px',
                border: paymentMethod === m.id ? '1.5px solid var(--bg-accent)' : '1px solid var(--border-strong)',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '13.5px'
              }}
            >
              <input type="radio" name="payment" checked={paymentMethod === m.id} onChange={() => onSelectMethod(m.id)} />
              <span>{m.label}</span>
            </label>
          ))}
        </div>

        <button className="medco-btn-primary" style={{ width: '100%' }} onClick={onPay} disabled={processing}>
          {processing ? 'Verifying HMAC Signature...' : `Pay ₹${currentBooking?.fee || 399} Now`}
        </button>
      </div>
    </div>
  );
}

export function ConfirmationView({ currentBooking, latestConfirmedOrder, onResendReceipt, onToast, onNavigate }) {
  const receipt = normalizeReceiptRecord(latestConfirmedOrder, currentBooking);

  return (
    <div style={{ maxWidth: '840px', margin: '32px auto', padding: '0 18px', textAlign: 'center', width: '100%', flex: 1 }}>
      <div className="no-print" style={{ marginBottom: '18px', textAlign: 'left' }}>
        <button className="medco-btn-login" onClick={() => onNavigate('home')}>
          ← Back to Dashboard
        </button>
      </div>

      <div className="no-print" style={{ display: 'inline-flex', padding: '12px', borderRadius: '9999px', background: 'var(--bg-emerald-soft)', color: 'var(--bg-accent)', marginBottom: '10px' }}>
        <CheckCircleIcon size={28} />
      </div>
      <h1 className="no-print" style={{ fontSize: '30px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 6px 0' }}>Appointment &amp; Payment Confirmed</h1>
      <p className="no-print" style={{ fontSize: '14.5px', color: 'var(--text-secondary)', marginBottom: '20px' }}>
        Official PDF receipt dispatched to <strong>{receipt.email}</strong> &amp; <strong>{receipt.ownerEmail}</strong>.
      </p>

      <div className="no-print" style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="medco-btn-primary"
          onClick={() => downloadReceiptPDF(receipt, currentBooking, onToast)}
        >
          <DownloadIcon size={16} /> Download Receipt (PDF)
        </button>
        <button
          type="button"
          className="medco-btn-secondary"
          onClick={() => printOfficialReceipt(receipt, currentBooking, onToast)}
        >
          Print Official Receipt
        </button>
        {onResendReceipt && (
          <button
            type="button"
            className="medco-btn-login"
            onClick={() => onResendReceipt(receipt)}
          >
            <MailIcon size={15} /> Email Receipt to Both
          </button>
        )}
        <button type="button" className="medco-btn-login" onClick={() => onNavigate('prescriptions')}>
          View in My Records &amp; Rx →
        </button>
      </div>

      {/* Inline Official MedCo Tax & Clinical Receipt Card */}
      <div className="medco-receipt-sheet tabular-nums" style={{ textAlign: 'left' }}>
        <div className="medco-receipt-header">
          <div>
            <div style={{ fontSize: '18px', fontWeight: 800, letterSpacing: '-0.01em' }}>MedCo Smart Healthcare &amp; Telemetry</div>
            <div style={{ fontSize: '11.5px', color: '#ccfbf1', marginTop: '4px', lineHeight: 1.5 }}>
              Clinical Telehealth, BLE Watch Monitoring &amp; Digital Rx Platform<br />
              Haldia Health-Tech Campus, WB 721657 • Reg: WB-MED-2026-8419 • SAC: {receipt.sacCode}
            </div>
          </div>
          <div style={{ textAlign: 'right', fontSize: '12px', lineHeight: 1.6 }}>
            <div className="medco-receipt-badge">{receipt.status}</div>
            <div style={{ fontSize: '14px', fontWeight: 800, marginTop: '4px' }}>TAX &amp; CLINICAL INVOICE</div>
            <div><strong>Invoice No:</strong> {receipt.invoiceNo}</div>
            <div><strong>Issued:</strong> {receipt.formattedDate} at {receipt.formattedTime}</div>
            {receipt.bookingRef && <div><strong>Booking Ref:</strong> {receipt.bookingRef}</div>}
          </div>
        </div>

        <div className="medco-receipt-body">
          <div className="medco-receipt-parties">
            <div className="medco-receipt-box">
              <div className="medco-receipt-box-title">Billed From (Provider)</div>
              <div><strong>MedCo Healthcare Systems</strong></div>
              <div>Patient Billing &amp; Telehealth Controller</div>
              <div>Helpline: +91-1800-108-MEDCO</div>
              <div>Admin Copy: {receipt.ownerEmail}</div>
            </div>
            <div className="medco-receipt-box">
              <div className="medco-receipt-box-title">Billed To (Patient / Payer)</div>
              <div><strong>{receipt.patientName}</strong>{receipt.age ? ` (${receipt.age} yrs, ${receipt.gender || ''})` : ''}</div>
              <div>Email Receipt: {receipt.email}</div>
              <div>Account Ref: {receipt.patientId}</div>
              {receipt.pmjayCardId && <div>PM-JAY ID: <strong>{receipt.pmjayCardId}</strong></div>}
            </div>
          </div>

          {(receipt.doctorName || receipt.date || receipt.timeSlot) && (
            <div className="medco-receipt-schedule">
              <div className="medco-receipt-box-title" style={{ marginBottom: '4px' }}>Clinical Appointment Schedule</div>
              <div>
                <strong>Doctor:</strong> {receipt.doctorName || 'MedCo Specialist'} {receipt.speciality ? `(${receipt.speciality})` : ''} •{' '}
                <strong>Mode:</strong> {receipt.visitMode || 'Video Telehealth'}
              </div>
              <div>
                <strong>Date:</strong> {receipt.date || receipt.formattedDate} • <strong>Time Slot:</strong> {receipt.timeSlot || 'Priority Slot'}
              </div>
            </div>
          )}

          <div className="medco-receipt-txn-grid">
            <div className="medco-receipt-txn-cell">
              <div className="medco-receipt-txn-lbl">Order ID</div>
              <div className="medco-receipt-txn-val">{receipt.orderId}</div>
            </div>
            <div className="medco-receipt-txn-cell">
              <div className="medco-receipt-txn-lbl">Transaction ID</div>
              <div className="medco-receipt-txn-val">{receipt.paymentId}</div>
            </div>
            <div className="medco-receipt-txn-cell">
              <div className="medco-receipt-txn-lbl">Payment Method</div>
              <div className="medco-receipt-txn-val">{receipt.paymentDetail}</div>
            </div>
            <div className="medco-receipt-txn-cell">
              <div className="medco-receipt-txn-lbl">Verification</div>
              <div className="medco-receipt-txn-val" style={{ color: '#059669' }}>HMAC-SHA256 Verified</div>
            </div>
          </div>

          <div style={{ overflowX: 'auto', marginBottom: '16px' }}>
            <table className="medco-receipt-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Clinical Service &amp; Scope</th>
                  <th>SAC</th>
                  <th style={{ textAlign: 'right' }}>Base Rate</th>
                  <th style={{ textAlign: 'right' }}>Discount</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>01</td>
                  <td>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{receipt.description}</div>
                    <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>{receipt.serviceNotes}</div>
                  </td>
                  <td>{receipt.sacCode}</td>
                  <td style={{ textAlign: 'right' }}>₹{receipt.baseAmount.toFixed(2)}</td>
                  <td style={{ textAlign: 'right', color: '#0f766e' }}>{receipt.discountAmount > 0 ? `-₹${receipt.discountAmount.toFixed(2)}` : '₹0.00'}</td>
                  <td style={{ textAlign: 'right', fontWeight: 800 }}>₹{receipt.amount.toFixed(2)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="medco-receipt-summary-grid">
            <div>
              <div className="medco-receipt-mail-log">
                <strong>Dual Email &amp; PDF Confirmation Sent</strong><br />
                • Patient Copy: <strong>{receipt.email}</strong><br />
                • Owner Admin Copy: <strong>{receipt.ownerEmail}</strong><br />
                • Signature Hash: <code style={{ fontSize: '10.5px' }}>{receipt.signature}</code>
              </div>
              <div style={{ fontSize: '11.5px', color: '#334155', fontWeight: 700, marginTop: '8px' }}>
                Amount in Words: {receipt.amountInWords}
              </div>
            </div>
            <div className="medco-receipt-totals">
              <div className="medco-receipt-tot-row"><span>Service Subtotal</span><span>₹{receipt.baseAmount.toFixed(2)}</span></div>
              <div className="medco-receipt-tot-row"><span>Promo / Benefit{receipt.promoCode ? ` (${receipt.promoCode})` : ''}</span><span>{receipt.discountAmount > 0 ? `-₹${receipt.discountAmount.toFixed(2)}` : '₹0.00'}</span></div>
              <div className="medco-receipt-tot-row"><span>Gateway &amp; Platform Fee</span><span>₹0.00 (Waived)</span></div>
              <div className="medco-receipt-tot-row"><span>CGST / SGST (Medical Exempt)</span><span>₹0.00 (0%)</span></div>
              <div className="medco-receipt-tot-grand"><span>Total Paid</span><span>₹{receipt.amount.toFixed(2)}</span></div>
            </div>
          </div>

          <div className="medco-receipt-footer">
            <div>
              <strong>MedCo Clinical Compliance:</strong> GST Exempt Healthcare Services (Notification 12/2017) • Digitally Verified Receipt.
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: '14px', color: '#0f766e', fontWeight: 700 }}>MedCo Digital Seal</div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a' }}>Authorized Billing Controller</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
