import React from 'react';
import {
  ActivityIcon,
  CalendarIcon,
  CheckCircleIcon,
  CreditCardIcon,
  ShieldIcon,
  StethoscopeIcon,
  VideoIcon
} from './Icons';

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

export function ConfirmationView({ currentBooking, onNavigate }) {
  return (
    <div style={{ maxWidth: '720px', margin: '40px auto', padding: '0 20px', textAlign: 'center', width: '100%', flex: 1 }}>
      <div style={{ marginBottom: '20px', textAlign: 'left' }}>
        <button className="medco-btn-login" onClick={() => onNavigate('home')}>
          ← Back to Dashboard
        </button>
      </div>

      <div style={{ display: 'inline-flex', padding: '12px', borderRadius: '9999px', background: 'var(--bg-emerald-soft)', color: 'var(--bg-accent)', marginBottom: '12px' }}>
        <CheckCircleIcon size={28} />
      </div>
      <h1 style={{ fontSize: '34px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 8px 0' }}>Appointment Confirmed</h1>
      <p style={{ fontSize: '15px', color: 'var(--text-secondary)', marginBottom: '20px' }}>Your payment signature has been verified and your clinical slot is reserved.</p>

      <div className="tabular-nums" style={{ fontSize: '14px', lineHeight: 1.8, marginBottom: '24px', fontWeight: 600 }}>
        <div>Booking Reference: #MC-{currentBooking?.id || '2213197'}</div>
        <div>Order / Transaction ID: {currentBooking?.orderId} / {currentBooking?.transactionId || 'pay_lvOyp3Wli6OTJY'}</div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginBottom: '28px', flexWrap: 'wrap' }}>
        <button className="medco-btn-secondary" onClick={() => window.print()}>
          Print Schedule &amp; Receipt
        </button>
        <button className="medco-btn-primary" onClick={() => onNavigate('prescriptions')}>
          View in My Records &amp; Rx →
        </button>
      </div>

      <div className="medco-surface tabular-nums" style={{ padding: '20px', textAlign: 'left' }}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: '15px', color: 'var(--text-heading)' }}>Appointment Schedule Summary</h3>
        <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
          <div>Patient Name: <strong>{currentBooking?.patientName}</strong> ({currentBooking?.age} yrs, {currentBooking?.gender})</div>
          <div>Assigned Doctor: <strong>{currentBooking?.selectedDoctor}</strong> ({currentBooking?.speciality})</div>
          <div>Consultation Mode: <strong>{currentBooking?.visitMode}</strong></div>
          <div>Consultation Date: <strong>{currentBooking?.date}</strong></div>
          <div>Reserved Time Slot: <strong>{currentBooking?.timeSlot}</strong></div>
          <div>Contact: <strong>{currentBooking?.contact}</strong></div>
        </div>
      </div>
    </div>
  );
}
