import React from 'react';

export function VerifiedDoctorsView({ doctorsList, onBookSlot, onVideoConsult }) {
  return (
    <div className="medco-section-wrap">
      <div style={{ marginBottom: '26px' }}>
        <h1 style={{ fontSize: '30px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 6px 0' }}>
          🛡️ NMC-Verified Doctors Directory
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: 0 }}>
          Every practitioner is credentialed and synced with live duty availability status.
        </p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
        {doctorsList.map((doc, idx) => (
          <div key={idx} className="medco-surface" style={{ padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
              <span style={{ fontWeight: 700, fontSize: '16px', color: 'var(--text-heading)' }}>{doc.name}</span>
              <span style={{ fontSize: '11px', fontWeight: 700, color: doc.available ? '#10b981' : '#ef4444' }}>
                {doc.available ? '🟢 Available' : '🔴 Off-Duty'}
              </span>
            </div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '4px' }}>{doc.spec}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '12px', marginBottom: '8px' }}>{doc.exp} • Fee: ₹{doc.fee}</div>
            <div style={{ color: '#10b981', fontSize: '12px', fontWeight: 600, marginBottom: '16px' }}>⭐ {doc.reviews}</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                className="medco-btn-primary"
                style={{ flex: 1, padding: '8px', fontSize: '13px', borderRadius: '8px', opacity: doc.available ? 1 : 0.5, cursor: doc.available ? 'pointer' : 'not-allowed' }}
                disabled={!doc.available}
                onClick={() => onBookSlot(doc.spec, doc.name)}
              >
                {doc.available ? 'Book Slot' : 'Off-Duty'}
              </button>
              <button
                className="medco-btn-secondary"
                style={{ flex: 1, padding: '8px', fontSize: '13px', borderRadius: '8px', opacity: doc.available ? 1 : 0.5, cursor: doc.available ? 'pointer' : 'not-allowed' }}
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
      <section style={{ background: 'var(--bg-subtle)', padding: '44px 28px', borderBottom: '1px solid var(--border-color)' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '36px', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '38px', fontWeight: 800, color: 'var(--text-heading)', lineHeight: 1.2, marginBottom: '12px' }}>
              Skip the travel!<br />Take Online Doctor Consultation
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '15px', marginBottom: '20px' }}>
              Encrypted WebRTC video room • Smartwatch BP/HR HUD shared live • Starts at <strong>₹399</strong>
            </p>
            <button className="medco-btn-primary" style={{ borderRadius: '9999px' }} onClick={() => onConsult('General Physician')}>
              Start Video Consult Now
            </button>
          </div>
          <div>
            <img
              src="https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=800&auto=format&fit=crop&q=80"
              alt="Doctor Video Consultation"
              style={{ width: '100%', borderRadius: '16px', maxHeight: '290px', objectFit: 'cover' }}
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          </div>
        </div>
      </section>

      <div className="medco-section-wrap">
        <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '18px', color: 'var(--text-heading)' }}>Specialities</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '40px' }}>
          {specialtiesList.map((item, idx) => (
            <div key={idx} className="medco-surface" style={{ padding: '20px', textAlign: 'center', cursor: 'pointer' }} onClick={() => onConsult(item.title)}>
              <div style={{ fontSize: '32px', marginBottom: '10px' }}>{item.icon}</div>
              <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-heading)' }}>{item.title}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: '12px', margin: '4px 0 8px' }}>₹{item.price}</div>
              <span style={{ color: '#2563eb', fontWeight: 600, fontSize: '13px' }}>Consult now →</span>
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
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ fontSize: '30px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 8px 0' }}>
          Book Clinic or Telehealth Appointment
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '15px', margin: 0 }}>
          Choose verified specialists or common health concerns. Past dates and double-booked slots are automatically blocked.
        </p>
      </div>

      <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '16px', color: 'var(--text-heading)' }}>Specialities</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '40px' }}>
        {specialtiesList.map((item, idx) => (
          <div key={idx} className="medco-surface" style={{ padding: '20px', textAlign: 'center', cursor: 'pointer' }} onClick={() => onOpenBooking(item.title)}>
            <div style={{ fontSize: '34px', marginBottom: '10px' }}>{item.icon}</div>
            <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-heading)' }}>{item.title}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '4px 0 8px' }}>Fee: ₹{item.price}</div>
            <span style={{ color: '#2563eb', fontWeight: 600, fontSize: '13px' }}>Book Appointment →</span>
          </div>
        ))}
      </div>

      <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '16px', color: 'var(--text-heading)' }}>Common Health Concerns</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '40px' }}>
        {healthConcernsList.map((item, idx) => (
          <div key={idx} className="medco-surface" style={{ padding: '20px', cursor: 'pointer' }} onClick={() => onOpenBooking(item.dept)}>
            <div style={{ fontSize: '30px', marginBottom: '10px' }}>{item.image}</div>
            <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-heading)', marginBottom: '4px' }}>{item.title}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px' }}>Routes to {item.dept}</div>
            <span style={{ color: '#2563eb', fontWeight: 600, fontSize: '13px' }}>Book Appointment →</span>
          </div>
        ))}
      </div>

      <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '16px', color: 'var(--text-heading)' }}>Our Doctors</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '16px' }}>
        {doctorsList.map((doc, idx) => (
          <div key={idx} className="medco-surface" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-heading)' }}>{doc.name}</div>
              <span style={{ fontSize: '11px', color: doc.available ? '#10b981' : '#ef4444', fontWeight: 700 }}>
                {doc.available ? 'Available' : 'Off-Duty'}
              </span>
            </div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '4px' }}>{doc.spec}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '12px', marginBottom: '10px' }}>{doc.exp} • ₹{doc.fee}</div>
            <div style={{ color: '#10b981', fontSize: '12px', fontWeight: 600, marginBottom: '14px' }}>⭐ {doc.reviews}</div>
            <button
              className="medco-btn-primary"
              style={{ width: '100%', padding: '9px', borderRadius: '8px', fontSize: '13px', opacity: doc.available ? 1 : 0.5, cursor: doc.available ? 'pointer' : 'not-allowed' }}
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
    <div style={{ maxWidth: '580px', margin: '40px auto', padding: '0 20px', width: '100%', flex: 1 }}>
      <div className="medco-surface" style={{ padding: '28px' }}>
        <h2 style={{ margin: '0 0 16px 0', fontSize: '24px', color: 'var(--text-heading)' }}>💳 Secure Checkout (HMAC Verified)</h2>
        <div style={{ background: 'var(--bg-subtle)', padding: '16px', borderRadius: '12px', marginBottom: '22px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>Appointment Summary</div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Order ID: <strong>{currentBooking?.orderId}</strong></div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Patient: <strong>{currentBooking?.patientName}</strong> ({currentBooking?.age} yrs, {currentBooking?.gender})</div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Doctor: <strong>{currentBooking?.selectedDoctor}</strong> ({currentBooking?.speciality})</div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Mode: <strong>{currentBooking?.visitMode}</strong></div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Schedule: <strong>{currentBooking?.date}</strong> | {currentBooking?.timeSlot}</div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-heading)', marginTop: '10px', borderTop: '1px solid var(--border-color)', paddingTop: '8px' }}>
            Total Amount: ₹{currentBooking?.fee || 399}
          </div>
        </div>

        <h3 style={{ fontSize: '15px', marginBottom: '10px' }}>Select Payment Method</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '22px' }}>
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
                padding: '12px',
                border: paymentMethod === m.id ? '2px solid #10b981' : '1px solid var(--border-strong)',
                borderRadius: '8px',
                cursor: 'pointer'
              }}
            >
              <input type="radio" name="payment" checked={paymentMethod === m.id} onChange={() => onSelectMethod(m.id)} />
              <span>{m.label}</span>
            </label>
          ))}
        </div>

        <button className="medco-btn-primary" style={{ width: '100%', borderRadius: '8px' }} onClick={onPay} disabled={processing}>
          {processing ? 'Verifying Signature...' : `Pay ₹${currentBooking?.fee || 399} Now`}
        </button>
      </div>
    </div>
  );
}

export function ConfirmationView({ currentBooking, onNavigate }) {
  return (
    <div style={{ maxWidth: '780px', margin: '48px auto', padding: '0 20px', textAlign: 'center', width: '100%', flex: 1 }}>
      <div style={{ marginBottom: '20px', textAlign: 'left' }}>
        <button className="medco-btn-login" style={{ borderRadius: '9999px' }} onClick={() => onNavigate('home')}>
          ← BACK TO DASHBOARD
        </button>
      </div>

      <h1 style={{ fontSize: '44px', fontWeight: 800, color: '#10b981', margin: '16px 0 8px 0' }}>Thank You!</h1>
      <p style={{ fontSize: '18px', fontWeight: 500, marginBottom: '20px' }}>Your appointment has been verified and confirmed.</p>

      <div style={{ fontSize: '16px', lineHeight: 1.8, marginBottom: '24px', fontWeight: 700 }}>
        <div>Appointment Booking ID : #MC-{currentBooking?.id || '2213197'}</div>
        <div>Payment Order / Txn ID : {currentBooking?.orderId} / {currentBooking?.transactionId || 'pay_lvOyp3Wli6OTJY'}</div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', marginBottom: '32px', flexWrap: 'wrap' }}>
        <button className="medco-btn-secondary" onClick={() => window.print()}>
          🖨️ Print Schedule &amp; Receipt
        </button>
        <button className="medco-btn-primary" onClick={() => onNavigate('prescriptions')}>
          View in My Records &amp; Rx →
        </button>
      </div>

      <div className="medco-surface" style={{ padding: '22px', textAlign: 'left' }}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', color: 'var(--text-heading)' }}>Doctor Appointment Schedule Summary</h3>
        <div style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
          <div>Patient Name: <strong>{currentBooking?.patientName}</strong> ({currentBooking?.age} yrs, {currentBooking?.gender})</div>
          <div>Assigned Doctor: <strong>{currentBooking?.selectedDoctor}</strong> ({currentBooking?.speciality})</div>
          <div>Consultation Mode: <strong>{currentBooking?.visitMode}</strong></div>
          <div>Consultation Date: <strong>{currentBooking?.date}</strong></div>
          <div>Reserved Time Slot: <strong>{currentBooking?.timeSlot}</strong></div>
          <div>Contact / Email: <strong>{currentBooking?.contact}</strong></div>
        </div>
      </div>
    </div>
  );
}
