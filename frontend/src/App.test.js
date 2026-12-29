import { render, screen, fireEvent, act } from '@testing-library/react';
import App from './App';
import {
  buildVitalsCSV,
  computeSevenDaySummary,
  computeWearableInsights,
  evaluateVitalsAlert,
  generateSimulatedTelemetry,
  parseHeartRatePacket,
  parseBloodPressurePacket
} from './utils/smartwatchTelemetry';
import { analyzeSymptomsLocally } from './utils/symptomTriage';
import { buildReceiptPdfBytes, downloadReceiptPDF } from './utils/receiptGenerator';
import { ConfirmationView } from './components/BookingViews';
import { EmptyStateCard, SkeletonCard } from './components/SkeletonLoader';

beforeAll(() => {
  window.scrollTo = jest.fn();
  HTMLCanvasElement.prototype.getContext = jest.fn(() => null);
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.pushState({}, '', '/');
  global.fetch = jest.fn((url) => {
    if (String(url).includes('/api/doctor/login')) {
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          doctor: { name: 'Dr. Sharma', email: 'doctor@medco.in', regId: 'NMC-IND-48291', role: 'doctor' },
          token: 'test-jwt-token'
        })
      });
    }
    return Promise.reject(new Error('offline'));
  });
});

test('renders MedCo home hero, navigation views, language switcher, and toggles dark theme', () => {
  render(<App />);
  expect(screen.getByRole('link', { name: /MedCo/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Vitals & Watch/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Personal Nurse AI' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /My Records & Rx/i })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Doctor Portal/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Doctor Login/i })).not.toBeInTheDocument();

  const langSelect = screen.getByLabelText(/Select Language/i);
  fireEvent.change(langSelect, { target: { value: 'hi' } });
  expect(langSelect.value).toBe('hi');
  fireEvent.change(langSelect, { target: { value: 'en' } });

  const themeBtn = screen.getByRole('button', { name: /Dark/i });
  fireEvent.click(themeBtn);
  expect(screen.getByRole('button', { name: /Light/i })).toBeInTheDocument();
});

function completeDemoPatientLoginViaModal() {
  fireEvent.click(screen.getByRole('button', { name: /^Patient/i }));
  fireEvent.click(screen.getByRole('button', { name: /Fill Demo Patient Credentials/i }));
  fireEvent.click(screen.getByRole('button', { name: /Sign In →/i }));
}

test('requires login before opening any feature and redirects straight into Vitals & Watch after sign-in', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /Vitals & Watch/i }));
  expect(screen.getByText(/Sign in required to access 3D Vitals & Smartwatch Sync/i)).toBeInTheDocument();
  expect(screen.queryByText(/3D Live Smartwatch Vitals Dashboard/i)).not.toBeInTheDocument();

  completeDemoPatientLoginViaModal();
  expect(await screen.findByText(/3D Live Smartwatch Vitals Dashboard/i)).toBeInTheDocument();
  expect(screen.getByText(/Lead II Live ECG Telemetry/i)).toBeInTheDocument();
  expect(screen.getByText(/No Wearable Paired/i)).toBeInTheDocument();
  expect(screen.getByText(/No Watch Connected/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Start Demo Sync/i })).toBeInTheDocument();
  expect(window.location.pathname).toBe('/vitals');

  fireEvent.click(screen.getByRole('button', { name: /Emergency SOS/i }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();

  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
  expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
  expect(screen.queryByText(/3D Live Smartwatch Vitals Dashboard/i)).not.toBeInTheDocument();
  expect(window.location.pathname).toBe('/');
});

test('gates Doctor Portal behind credentials and authenticates demo practitioner via unified Login role chooser', async () => {
  render(<App />);
  expect(screen.queryByRole('button', { name: /Doctor Login/i })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
  fireEvent.click(screen.getByRole('button', { name: /^Doctor/i }));
  expect(screen.getByText(/Practitioner Portal Sign In/i)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Sign in using Password/i }));
  fireEvent.click(screen.getByRole('button', { name: /Fill Demo Doctor Credentials/i }));
  fireEvent.click(screen.getByRole('button', { name: /Sign In →/i }));
  expect(await screen.findByText(/Duty Status: Available/i)).toBeInTheDocument();
});

test('parses BLE Heart Rate and Blood Pressure packets and builds CSV', () => {
  const hrBuffer = new ArrayBuffer(2);
  const hrView = new DataView(hrBuffer);
  hrView.setUint8(0, 0x00);
  hrView.setUint8(1, 84);
  expect(parseHeartRatePacket(hrView)).toBe(84);

  const bpBuffer = new ArrayBuffer(7);
  const bpView = new DataView(bpBuffer);
  bpView.setUint8(0, 0x00);
  bpView.setUint16(1, 132, true);
  bpView.setUint16(3, 86, true);
  bpView.setUint16(5, 101, true);
  expect(parseBloodPressurePacket(bpView)).toEqual({ systolic: 132, diastolic: 86 });

  const csv = buildVitalsCSV([
    { timestamp: '2026-12-14T00:00:00Z', heartRate: 74, systolic: 120, diastolic: 78, spo2: 98, steps: 1000, source: 'ble' }
  ]);
  expect(csv).toContain('HeartRate_BPM');
  expect(csv).toContain('74,120,78,98,1000,ble,NORMAL');
});

test('triggers abnormal vitals alert when HR > 110 or BP > 140/90', () => {
  const normal = evaluateVitalsAlert({ heartRate: 74, systolic: 120, diastolic: 78, spo2: 98 });
  expect(normal.isAbnormal).toBe(false);

  const elevated = evaluateVitalsAlert({ heartRate: 118, systolic: 150, diastolic: 95, spo2: 97 });
  expect(elevated.isAbnormal).toBe(true);
  expect(elevated.recommendedDept).toBe('Cardiology');
});

test('routes symptoms to appropriate clinical departments including Orthopedics', () => {
  const eyeResult = analyzeSymptomsLocally('I have eye irritation and redness', {
    heartRate: 72,
    systolic: 120,
    diastolic: 78,
    spo2: 98
  });
  expect(eyeResult.department).toBe('Ophthalmology');

  const orthoResult = analyzeSymptomsLocally('Severe knee pain after running', {
    heartRate: 72,
    systolic: 120,
    diastolic: 78,
    spo2: 98
  });
  expect(orthoResult.department).toBe('Orthopedics');
});

test('Personal Nurse asks follow-up question first, then renders structured guidance and booking CTA after sign-in', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Personal Nurse AI' }));
  expect(screen.getByText(/Sign in required to access Personal Nurse AI/i)).toBeInTheDocument();
  completeDemoPatientLoginViaModal();

  const headacheBtn = await screen.findByRole('button', { name: /Headache since morning/i });
  fireEvent.click(headacheBtn);
  expect(await screen.findByText(/How long have you had this headache/i)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /2–3 days \(Moderate\)/i }));
  expect(await screen.findByText(/Desprin or Paracetamol/i)).toBeInTheDocument();

  const ctaBtn = await screen.findByRole('button', { name: /Contact General Physician Department Now/i });
  fireEvent.click(ctaBtn);
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByText(/Proceed to Payment/i)).toBeInTheDocument();
});

test('Allergy Guard blocks Desprin when patient has Aspirin allergy', () => {
  const result = analyzeSymptomsLocally(
    'Severe headache since morning',
    { heartRate: 74, systolic: 120, diastolic: 78, spo2: 98 },
    ['Aspirin']
  );
  expect(result.structured.basicOtc).toContain('ALLERGY GUARD');
  expect(result.structured.basicOtc).toContain('Avoid Desprin/Aspirin');
});

test('keeps steps locked at rest in simulation and computes wearable clinical insights', () => {
  const base = { heartRate: 74, systolic: 120, diastolic: 78, spo2: 98, steps: 4280 };
  const restingNext = generateSimulatedTelemetry(base, false, false);
  expect(restingNext.steps).toBe(4280);

  const walkingNext = generateSimulatedTelemetry(base, false, true);
  expect(walkingNext.steps).toBeGreaterThan(4280);

  const insights = computeWearableInsights({ heartRate: 74, systolic: 120, diastolic: 78, steps: 4000, sleepHours: 8, hrvMs: 65 });
  expect(insights.mapMmHg).toBe(92);
  expect(insights.pulsePressure).toBe(42);
  expect(insights.caloriesKcal).toBe(160);
  expect(insights.distanceKm).toBe(3);
  expect(insights.stepGoalPct).toBe(50);
  expect(insights.recoveryScore).toBe(100);

  const customAlert = evaluateVitalsAlert({ heartRate: 106, systolic: 134, diastolic: 86, spo2: 97 }, { sysHigh: 130, diaHigh: 85, hrHigh: 105 });
  expect(customAlert.isAbnormal).toBe(true);

  const sevenDay = computeSevenDaySummary([], { heartRate: 72, systolic: 120, diastolic: 78, steps: 5000 });
  expect(sevenDay.series).toHaveLength(7);
  expect(sevenDay.avgSys).toBeGreaterThan(100);
});

test('connects split two-column patient authentication with role chooser, JWT session, Google fallback, and logout', async () => {
  global.fetch = jest.fn((url) => {
    const u = String(url);
    if (u.includes('/api/auth/check-email')) {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ success: true, exists: true, has_password: true, name: 'Rahul Sharma', role: 'patient' })
      });
    }
    if (u.includes('/api/auth/login')) {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          role: 'patient',
          user: { id: 'pat-rahul', name: 'Rahul Sharma', identifier: 'patient@medco.in', role: 'patient' },
          token: 'patient-jwt-token'
        })
      });
    }
    if (u.includes('/api/auth/logout')) {
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ success: true }) });
    }
    return Promise.reject(new Error('offline'));
  });

  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
  expect(screen.getByText(/Step 1 • Select Account Type/i)).toBeInTheDocument();

  // Select Patient role card
  fireEvent.click(screen.getByRole('button', { name: /^Patient/i }));
  expect(screen.getByText(/Patient Account/i)).toBeInTheDocument();

  // Fill Demo Patient Credentials & Sign In
  fireEvent.click(screen.getByRole('button', { name: /Fill Demo Patient Credentials/i }));
  fireEvent.click(screen.getByRole('button', { name: /Sign In →/i }));

  const userMentions = await screen.findAllByText(/Rahul Sharma/i);
  expect(userMentions.length).toBeGreaterThanOrEqual(2);
  expect(screen.getByRole('status', { name: /User greeting/i })).toHaveTextContent(/Welcome back,\s*Rahul Sharma/i);
  expect(JSON.parse(localStorage.getItem('medco_user_session')).token).toBe('patient-jwt-token');
  expect(screen.queryByRole('button', { name: /^Doctor Portal$/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Doctor Login/i })).not.toBeInTheDocument();

  // Clicking user name opens dropdown with Doctor Login option
  fireEvent.click(screen.getByRole('button', { name: /Rahul Sharma/i }));
  expect(screen.getByRole('menuitem', { name: /Doctor Login/i })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
  expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();

  // Newly registered user gets Good Morning/Afternoon/Evening greeting
  fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
  fireEvent.click(screen.getByRole('button', { name: /^Patient/i }));
  fireEvent.change(screen.getByLabelText(/Full Name \*/i), { target: { value: 'Anita Verma' } });
  fireEvent.change(screen.getByLabelText(/Email Address \*/i), { target: { value: 'anita.new@medco.in' } });
  fireEvent.change(screen.getByLabelText(/Create Password \*/i), { target: { value: 'StrongPass@123' } });
  fireEvent.click(screen.getByRole('button', { name: /Create Account →/i }));

  const newMentions = await screen.findAllByText(/Anita Verma/i);
  expect(newMentions.length).toBeGreaterThanOrEqual(2);
  expect(screen.getByRole('status', { name: /User greeting/i })).toHaveTextContent(/(Good Morning|Good Afternoon|Good Evening|Welcome),\s*Anita Verma/i);
});

test('opens Payment Portal and hides Admin tab from non-admin users until owner email logs in', async () => {
  global.fetch = jest.fn((url, options) => {
    const u = String(url);
    if (u.includes('/api/auth/login')) {
      const bodyStr = String(options?.body || '');
      const isOwner = bodyStr.includes('kumarishav1456@gmail.com');
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => (
          isOwner
            ? {
                success: true,
                role: 'admin',
                user: { id: 'admin-owner', name: 'Rishav Kumar (Owner Admin)', identifier: 'kumarishav1456@gmail.com', role: 'admin' },
                token: 'owner-admin-jwt'
              }
            : {
                success: true,
                role: 'patient',
                user: { id: 'pat-rahul', name: 'Rahul Sharma', identifier: 'patient@medco.in', role: 'patient' },
                token: 'patient-jwt-token'
              }
        )
      });
    }
    return Promise.reject(new Error('offline'));
  });

  render(<App />);
  // Public/guest users must NOT see the Admin tab
  expect(screen.queryByRole('button', { name: /^Admin$/i })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Billing & Pay/i }));
  expect(screen.getByText(/Sign in required to access Billing & Payment Portal/i)).toBeInTheDocument();
  completeDemoPatientLoginViaModal();
  expect(await screen.findByText(/MedCo Payment Portal & Billing/i)).toBeInTheDocument();
  expect(screen.getByText(/Verified Invoices & Receipts/i)).toBeInTheDocument();

  // Promo code + interactive checkout gateway + dual email confirmation
  fireEvent.change(screen.getByPlaceholderText(/Promo code/i), { target: { value: 'MEDCO20' } });
  fireEvent.click(screen.getByRole('button', { name: /^Apply$/i }));
  fireEvent.click(screen.getByRole('button', { name: /Proceed to Pay ₹319/i }));
  expect(screen.getByRole('dialog', { name: /MedCo Secure Payment Gateway/i })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Pay ₹319 Now/i }));

  const confirmedMatches = await screen.findAllByText(/Order Confirmed \(MC-ORD-/i);
  expect(confirmedMatches.length).toBeGreaterThanOrEqual(1);

  const writtenChunks = [];
  const origOpen = window.open;
  window.open = jest.fn(() => ({
    document: {
      write: (html) => writtenChunks.push(html),
      close: jest.fn()
    }
  }));
  fireEvent.click(screen.getByRole('button', { name: /Download Receipt PDF/i }));
  const invoiceHtml = writtenChunks.join('');
  expect(invoiceHtml).toContain('TAX &amp; CLINICAL INVOICE');
  expect(invoiceHtml).toContain('Rupees Three Hundred Nineteen Only');
  expect(invoiceHtml).toContain('MedCo Healthcare Systems');
  expect(invoiceHtml).toContain('kumarishav1456@gmail.com');
  window.open = origOpen;

  const standaloneOutbox = JSON.parse(localStorage.getItem('medco_standalone_emails') || '[]');
  expect(standaloneOutbox.some((m) => m.to === 'patient@medco.in')).toBe(true);
  expect(standaloneOutbox.some((m) => m.to === 'kumarishav1456@gmail.com')).toBe(true);

  // Log out patient session, then sign in with owner email to reveal & open Admin Console
  fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Log in' }));
  fireEvent.click(screen.getByRole('button', { name: /^Patient/i }));
  fireEvent.click(screen.getByRole('button', { name: /Sign in using Password/i }));
  fireEvent.change(screen.getByLabelText(/Email Address or Phone/i), { target: { value: 'kumarishav1456@gmail.com' } });
  fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'MedCoAdmin@2026' } });
  fireEvent.click(screen.getByRole('button', { name: /Sign In →/i }));

  expect(await screen.findByRole('button', { name: /^Admin$/i })).toBeInTheDocument();
  expect(await screen.findByText(/MedCo Owner Admin Console/i)).toBeInTheDocument();
});

test('supports Ayushman Bharat ABHA ID linking and PM-JAY ₹0 cashless payment option without disturbing existing flows', async () => {
  global.fetch = jest.fn(() => Promise.reject(new Error('offline')));
  render(<App />);

  // Home page displays Ayushman Bharat PM-JAY top banner, official logo & navbar tab
  expect(screen.getByText(/Ayushman Bharat \(PM-JAY & ABHA Cashless Portal\)/i)).toBeInTheDocument();
  expect(screen.getByAltText(/Ayushman Bharat Pradhan Mantri Jan Arogya Yojana/i)).toHaveAttribute('src', '/images/ayushman-banner.jpg');
  expect(screen.getByAltText(/Ayushman Bharat PM-JAY Logo/i)).toHaveAttribute('src', '/images/ayushman-logo.png');

  // Dedicated Ayushman Bharat navbar option requires sign-in, then opens Ayushman Portal & links ABHA ID
  fireEvent.click(screen.getByRole('button', { name: /^Ayushman Bharat$/i }));
  expect(screen.getByText(/Sign in required to access Ayushman Bharat PM-JAY Portal/i)).toBeInTheDocument();
  completeDemoPatientLoginViaModal();
  expect(await screen.findByText(/Ayushman Bharat • PM-JAY & ABHA Portal/i)).toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText(/91-4821-7390-1248/i), { target: { value: '91482173901248' } });
  fireEvent.change(screen.getByPlaceholderText(/yourname@abdm/i), { target: { value: 'rahul@abdm' } });
  fireEvent.change(screen.getByPlaceholderText(/PMJAY-WB-2026-8419/i), { target: { value: 'PMJAY-WB-2026-8419' } });
  fireEvent.click(screen.getByRole('button', { name: /Verify & Link Ayushman Card/i }));
  expect(await screen.findByText(/91-4821-7390-1248/i)).toBeInTheDocument();

  // Claim ₹0 Cashless Cover (PM-JAY) in Billing & Pay
  fireEvent.click(screen.getByRole('button', { name: /Claim ₹0 Cashless Visit \(PM-JAY\)/i }));
  fireEvent.click(screen.getByRole('button', { name: /Proceed to Pay ₹399/i }));
  fireEvent.click(screen.getByRole('button', { name: /^PM-JAY$/i }));
  expect(screen.getAllByText(/Ayushman Bharat PM-JAY Cashless/i).length).toBeGreaterThanOrEqual(1);
  fireEvent.click(screen.getByRole('button', { name: /Claim ₹0 Cashless Cover \(PM-JAY\)/i }));

  const cashlessBadges = await screen.findAllByText(/₹0/i);
  expect(cashlessBadges.length).toBeGreaterThanOrEqual(1);
});

test('opens Notification Center popover and Legal compliance modals from footer', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /Notifications/i }));
  expect(screen.getByRole('region', { name: /Notification Center/i })).toBeInTheDocument();
  expect(screen.getByText(/Clinical Notification Center/i)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Privacy Policy/i }));
  expect(screen.getByText(/MedCo Privacy & DPDP Telemetry Policy/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));
  expect(screen.queryByText(/MedCo Privacy & DPDP Telemetry Policy/i)).not.toBeInTheDocument();
});

test('submits Get in Touch inquiry and logs dual email updates for user and admin', async () => {
  global.fetch = jest.fn(() => Promise.reject(new Error('offline')));
  render(<App />);

  expect(screen.getByText(/Get in Touch with MedCo/i)).toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText(/Your Full Name \*/i), { target: { value: 'Shivam Yadav' } });
  fireEvent.change(screen.getByPlaceholderText(/Your Email Address \*/i), { target: { value: 'shivam@example.com' } });
  fireEvent.change(screen.getByPlaceholderText(/Write your question or update request.../i), { target: { value: 'Need appointment confirmation mail' } });
  fireEvent.click(screen.getByRole('button', { name: /Send Message \(Get in Touch\)/i }));

  expect(await screen.findByText(/Inquiry Sent \(INQ-/i)).toBeInTheDocument();
  const outbox = JSON.parse(localStorage.getItem('medco_standalone_emails') || '[]');
  expect(outbox.some((m) => m.to === 'shivam@example.com' && m.eventType === 'GET_IN_TOUCH')).toBe(true);
  expect(outbox.some((m) => m.to === 'kumarishav1456@gmail.com' && m.eventType === 'GET_IN_TOUCH')).toBe(true);
});

test('shows Session Timeout Warning after inactivity, allows Stay Signed In, and auto-logs out on expiry', async () => {
  jest.useFakeTimers();
  try {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    completeDemoPatientLoginViaModal();

    const userMenuBtn = await screen.findByRole('button', { name: /Rahul Sharma/i });
    fireEvent.click(userMenuBtn);

    const timeoutSelect = screen.getByLabelText(/Session timeout/i);
    fireEvent.change(timeoutSelect, { target: { value: '2' } });
    expect(timeoutSelect.value).toBe('2');

    // Advance 65 seconds -> enters final 60s warning window
    act(() => {
      jest.advanceTimersByTime(65000);
    });
    expect(screen.getByText(/Session Timeout Warning/i)).toBeInTheDocument();
    expect(screen.getByText(/Auto sign-out in/i)).toBeInTheDocument();

    // Clicking Stay Signed In clears warning and resets idle clock
    fireEvent.click(screen.getByRole('button', { name: /Stay Signed In/i }));
    expect(screen.queryByText(/Session Timeout Warning/i)).not.toBeInTheDocument();

    // Advance to 2-minute inactivity limit (120s -> triggers auto-logout & displays toast)
    act(() => {
      jest.advanceTimersByTime(121000);
    });
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByText(/Session timed out due to inactivity/i)).toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

test('shows honest Bluetooth Browser Guide when Web Bluetooth is unavailable and pairs BLE with Start Syncing when available', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /Vitals & Watch/i }));
  completeDemoPatientLoginViaModal();

  const bleBtn = await screen.findByRole('button', { name: /Connect Smartwatch \(BLE\)/i });
  fireEvent.click(bleBtn);

  expect(await screen.findByText(/Bluetooth Search Unavailable in This Browser/i)).toBeInTheDocument();
  expect(screen.getByText(/Bluefy – Web BLE Browser/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Log Wrist Snapshot Manually/i }));
  fireEvent.click(screen.getByRole('button', { name: /Save Wrist Reading/i }));

  expect(await screen.findByText(/Connected • Crossbeats CB-STELLR \(Da Fit\)/i)).toBeInTheDocument();
  expect(screen.getByText(/Lead II Live ECG Telemetry \(Synced @ 76 BPM\)/i)).toBeInTheDocument();
});

test('records Telemetry Snapshot Log at 1 log per second up to 60 logs for 1 minute', async () => {
  jest.useFakeTimers();
  try {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Vitals & Watch/i }));
    completeDemoPatientLoginViaModal();

    const demoBtn = await screen.findByRole('button', { name: /Start Demo Sync/i });
    fireEvent.click(demoBtn);
    expect(screen.getByText(/Telemetry Snapshot Log \(1\/60 records\)/i)).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(65000);
    });
    expect(screen.getByText(/Telemetry Snapshot Log \(60\/60 records\)/i)).toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

test('renders full Official Tax & Clinical Receipt on Confirmation screen and downloads real PDF binary', () => {
  const booking = {
    id: '1798084704475',
    orderId: 'order_911a0922734ed82f',
    transactionId: 'pay_8jpcpejutr',
    patientName: 'Rishav Kumar',
    age: 24,
    gender: 'Male',
    selectedDoctor: 'Dr. Shailesh Singla',
    speciality: 'General Physician',
    visitMode: 'Video Telehealth',
    date: '2026-12-24',
    timeSlot: '10:00 AM - 10:30 AM',
    contact: 'kumarishav14562@gmail.com',
    fee: 399
  };

  const pdfBytes = buildReceiptPdfBytes({ invoiceNo: 'INV-MC-911888', amount: 399, email: 'kumarishav14562@gmail.com' }, booking);
  const pdfText = Buffer.from(pdfBytes).toString('utf8');
  expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
  expect(pdfText).toContain('%%EOF');
  expect(pdfText).toContain('INV-MC-911888');
  expect(pdfText).toContain('Dr. Shailesh Singla');
  expect(pdfText).toContain('kumarishav1456@gmail.com');

  const onResend = jest.fn();
  const onToast = jest.fn();
  render(
    <ConfirmationView
      currentBooking={booking}
      latestConfirmedOrder={{
        invoiceNo: 'INV-MC-911888',
        orderId: booking.orderId,
        paymentId: booking.transactionId,
        amount: 399,
        baseAmount: 399,
        method: 'UPI',
        email: booking.contact,
        patientName: booking.patientName
      }}
      onResendReceipt={onResend}
      onToast={onToast}
      onNavigate={jest.fn()}
    />
  );

  expect(screen.getByText(/TAX & CLINICAL INVOICE/i)).toBeInTheDocument();
  expect(screen.getByText(/INV-MC-911888/i)).toBeInTheDocument();
  expect(screen.getAllByText(/Dr\. Shailesh Singla/i).length).toBeGreaterThanOrEqual(2);
  expect(screen.getByText(/Rupees Three Hundred Ninety Nine Only/i)).toBeInTheDocument();

  const origCreateObj = URL.createObjectURL;
  const origRevokeObj = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => 'blob:medco-receipt');
  URL.revokeObjectURL = jest.fn();
  try {
    fireEvent.click(screen.getByRole('button', { name: /Download Receipt \(PDF\)/i }));
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(onToast).toHaveBeenCalledWith(expect.stringContaining('INV-MC-911888.pdf'), 'success');
    expect(downloadReceiptPDF({ invoiceNo: 'INV-MC-911888' }, booking)).toBe(true);
  } finally {
    URL.createObjectURL = origCreateObj;
    URL.revokeObjectURL = origRevokeObj;
  }

  fireEvent.click(screen.getByRole('button', { name: /Email Receipt to Both/i }));
  expect(onResend).toHaveBeenCalledTimes(1);
});

test('supports Doctor Login directly from user dropdown -> Doctor Portal form & Google/OTP role flows', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
  fireEvent.click(screen.getByRole('button', { name: /^Patient/i }));
  fireEvent.click(screen.getByRole('button', { name: /Sign in using Password/i }));
  fireEvent.click(screen.getByRole('button', { name: /Fill Demo Patient Credentials/i }));
  fireEvent.click(screen.getByRole('button', { name: /Sign In →/i }));
  const profileBtn = await screen.findByRole('button', { name: /Rahul Sharma/i });
  // Open Doctor Login from profile dropdown
  fireEvent.click(profileBtn);
  fireEvent.click(screen.getByRole('menuitem', { name: /Doctor Login/i }));
  expect(await screen.findByText(/Doctor Portal Sign-In/i)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Fill Demo Credentials/i }));
  fireEvent.click(screen.getByRole('button', { name: /Authenticate & Enter Doctor Portal/i }));
  expect(await screen.findByText(/Duty Status: Available/i)).toBeInTheDocument();

  // Verify debounced patient search + structured empty state
  jest.useFakeTimers();
  try {
    fireEvent.change(screen.getByPlaceholderText(/Search patients by name/i), { target: { value: 'NoSuchPatientXYZ' } });
    act(() => { jest.advanceTimersByTime(300); });
    expect(screen.getByText(/No matching patients found/i)).toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

test('renders WebP lazy images on Home and SkeletonLoader / EmptyStateCard cleanly', () => {
  const { container } = render(
    <div>
      <App />
      <SkeletonCard lines={2} />
      <EmptyStateCard title="Nothing Here" description="Empty check" actionLabel="Retry" onAction={jest.fn()} />
    </div>
  );
  const sources = container.querySelectorAll('picture source[type="image/webp"]');
  expect(sources.length).toBeGreaterThanOrEqual(4);
  const lazyImgs = container.querySelectorAll('img[loading="lazy"]');
  expect(lazyImgs.length).toBeGreaterThanOrEqual(4);
  expect(container.querySelectorAll('.medco-skeleton-line').length).toBeGreaterThanOrEqual(3);
  expect(screen.getByText('Nothing Here')).toBeInTheDocument();
});
