import React, { useState, useEffect, useRef, useCallback } from 'react';
import './App.css';
import VitalsDashboard from './components/VitalsDashboard';
import PersonalNurseView from './components/PersonalNurseView';
import RecordsRxView from './components/RecordsRxView';
import DoctorPortalView from './components/DoctorPortalView';
import PaymentsPortalView from './components/PaymentsPortalView';
import AyushmanBharatView from './components/AyushmanBharatView';
import AdminPortalView, { OWNER_ADMIN_EMAIL } from './components/AdminPortalView';
import TelehealthVideoModal from './components/TelehealthVideoModal';
import AccessibleModal from './components/AccessibleModal';
import AuthModal from './components/AuthModal';
import {
  ActivityIcon,
  AlertIcon,
  BellIcon,
  CalendarIcon,
  ChevronDownIcon,
  CreditCardIcon,
  FileRxIcon,
  GlobeIcon,
  HeartPulseIcon,
  LockIcon,
  MenuIcon,
  MoonIcon,
  PhoneCallIcon,
  ShieldIcon,
  SparklesIcon,
  StethoscopeIcon,
  SunIcon,
  UserIcon,
  VideoIcon,
  WatchIcon
} from './components/Icons';
import {
  VerifiedDoctorsView,
  VideoConsultView,
  BookAppointmentView,
  ConfirmationView
} from './components/BookingViews';
import {
  computeWearableInsights,
  connectSmartwatchBLE,
  evaluateVitalsAlert,
  generateSimulatedTelemetry,
  pingSmartwatchBLE,
  playClinicalAlertChime
} from './utils/smartwatchTelemetry';
import {
  analyzeSymptomsLocally,
  FOLLOW_UP_QUICK_REPLIES,
  getFollowUpQuestion,
  normalizeDepartment
} from './utils/symptomTriage';
import { getViewFromLocation, pushViewHistory } from './utils/router';
import {
  checkIdentifierStandalone,
  listStandaloneEmails,
  listStandaloneUsers,
  logStandaloneEmail,
  loginPasswordStandalone,
  registerStandalone,
  requestOtpStandalone,
  socialLoginStandalone,
  verifyOtpStandalone
} from './utils/authFallback';
import { MEDCO_LANGUAGES, useDomAutoTranslate } from './utils/autoTranslate';
import { createIdempotencyKey } from './utils/useDebounce';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:5001';
const GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID || '1002923845129-o38ndtr4ftabi2m5j1s6tajubho2vh3b.apps.googleusercontent.com';

const PROTECTED_FEATURE_LABELS = {
  vitals: '3D Vitals & Smartwatch Sync',
  'ai-assistant': 'Personal Nurse AI',
  'book-appointment': 'Appointment Booking',
  payments: 'Billing & Payment Portal',
  payment: 'Payment Checkout',
  confirmation: 'Booking Confirmation',
  prescriptions: 'My Records & Prescriptions',
  ayushman: 'Ayushman Bharat PM-JAY Portal',
  'video-consult': 'WebRTC Video Consultations',
  'verified-doctors': 'Verified Doctors Directory'
};

const SESSION_TIMEOUT_OPTIONS_MIN = [2, 15, 30];
const SESSION_WARNING_SECONDS = 60;
const LAST_ACTIVITY_STORAGE_KEY = 'medco_last_activity_at';
const MAX_TELEMETRY_LOGS = 60; // 1 log per second for 1 minute (60 logs)

function formatSessionCountdown(totalSecs) {
  const safe = Math.max(0, Math.floor(Number(totalSecs) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function usePersistedState(key, defaultValue) {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved !== null ? JSON.parse(saved) : defaultValue;
    } catch (err) {
      return defaultValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch (err) {
      // Ignore storage quota errors
    }
  }, [key, state]);

  return [state, setState];
}

const DEFAULT_AI_GREETING = {
  sender: 'ai',
  text: "Hello! I am your MedCo AI Personal Nurse. Describe your symptoms in English or Hinglish (e.g., 'headache', 'pet me jalan hai', 'eye irritation', or 'knee pain') — I will ask a quick follow-up question, check your allergies & live smartwatch BP/HR, and route you to the right specialist."
};

function App() {
  const [theme, setTheme] = usePersistedState('medco_theme', 'light');
  const [lang, setLang] = usePersistedState('medco_lang', 'en');
  const [currentView, setCurrentView] = useState(() => getViewFromLocation());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRef = useRef(null);
  const [legalModal, setLegalModal] = useState(null);
  const [consentAccepted, setConsentAccepted] = usePersistedState('medco_privacy_consent', false);
  const [userSession, setUserSession] = usePersistedState('medco_user_session', null);
  const [backendOnline, setBackendOnline] = useState(false);
  const [lanIp, setLanIp] = useState('127.0.0.1');

  // Patient Clinical Profile, Allergies & Medication Adherence
  const [profile, setProfile] = usePersistedState('medco_profile', {
    ownerId: 'patient@medco.in',
    name: 'Rahul Sharma',
    bloodGroup: 'O+',
    allergies: ['Sulfa'],
    emergencyContact: '9876543210',
    webhookToken: 'medco_wk_demo_rahul_2026',
    thresholds: { hrHigh: 110, hrLow: 50, sysHigh: 140, diaHigh: 90, spo2Low: 94 }
  });
  const [adherenceMap, setAdherenceMap] = usePersistedState('medco_adherence', {});

  // Toast Notification Queue
  const [toasts, setToasts] = useState([]);
  const addToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Auth Modal State (Split Two-Column Onboarding Flow)
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState('patient');
  const [authRolePicked, setAuthRolePicked] = useState(false);
  const [authMethod, setAuthMethod] = useState('email'); // 'email' | 'otp' | 'password' | 'register'
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [practitionerCode, setPractitionerCode] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpIsNewUser, setOtpIsNewUser] = useState(false);
  const [isFirstTimeNotice, setIsFirstTimeNotice] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [loginError, setLoginError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const sessionIdentifier = typeof userSession === 'string' ? userSession : userSession?.identifier || null;
  const sessionToken = typeof userSession === 'object' && userSession ? userSession.token : null;
  const sessionDisplayName = typeof userSession === 'object' && userSession ? (userSession.name || userSession.identifier) : userSession;

  const patientHeaders = useCallback(() => ({
    'Content-Type': 'application/json',
    ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {})
  }), [sessionToken]);

  // Emergency SOS, WebRTC Video Room & Active Rooms
  const [sosModal, setSosModal] = useState(false);
  const [activeVideoSession, setActiveVideoSession] = useState(null);
  const [activeCallRooms, setActiveCallRooms] = useState([]);

  // Smartwatch Telemetry State (Offline by default until BLE paired, webhook received, or Demo Sync started)
  const [vitals, setVitals] = useState({
    heartRate: 72,
    systolic: 120,
    diastolic: 78,
    spo2: 98,
    steps: 0,
    battery: null,
    source: 'offline',
    timestamp: null
  });
  const [vitalsHistory, setVitalsHistory] = useState([]);
  const [watchStatus, setWatchStatus] = useState({
    connected: false,
    syncing: false,
    simulating: false,
    source: 'offline',
    deviceName: 'No Smartwatch Paired',
    disconnectedNotice: false,
    packetCount: 0,
    subscribedSensors: [],
    discoveredServices: [],
    error: null
  });
  const bleStartSyncRef = useRef(null);
  const lastLogMsRef = useRef(0);
  const simTickRef = useRef(0);
  const [spikeMode, setSpikeMode] = useState(false);
  const [walkingSim, setWalkingSim] = useState(false);
  const [consecutiveAlerts, setConsecutiveAlerts] = useState(0);
  const [watchBridgeModal, setWatchBridgeModal] = useState(false);
  const [bridgeScanState, setBridgeScanState] = useState('scanning'); // 'scanning' | 'found'
  const [showManualWatchForm, setShowManualWatchForm] = useState(false);
  const [watchHandshake, setWatchHandshake] = useState(null);
  const triggerWatchHandshakeVisual = useCallback((deviceName = 'Smartwatch', detail = 'Requesting live HR, BP & SpO2 telemetry...') => {
    setWatchHandshake({ deviceName, detail });
    try {
      if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
        new window.Notification('MedCo • Smartwatch Telemetry Request', {
          body: `${deviceName}: ${detail}`
        });
      }
    } catch (e) {
      // Ignore notification restrictions
    }
    setTimeout(() => {
      setWatchHandshake((curr) => (curr && curr.deviceName === deviceName ? null : curr));
    }, 3600);
  }, []);
  const lastWebhookTsRef = useRef(null);
  const [watchBridgeForm, setWatchBridgeForm] = useState({
    deviceName: 'Crossbeats CB-STELLR (Da Fit)',
    heartRate: '76',
    systolic: '120',
    diastolic: '78',
    spo2: '98',
    steps: '4500'
  });
  useEffect(() => {
    if (!watchBridgeModal || bridgeScanState !== 'scanning') return undefined;
    const t = setTimeout(() => setBridgeScanState('found'), 750);
    return () => clearTimeout(t);
  }, [watchBridgeModal, bridgeScanState]);
  const bleDeviceRef = useRef(null);

  // Doctor Portal & Clinical Records State
  const [greeting, setGreeting] = useState('');
  const [doctorAuth, setDoctorAuth] = usePersistedState('medco_doctor_auth', null);
  const [adminAuth, setAdminAuth] = usePersistedState('medco_admin_auth', null);
  const isAuthenticated = Boolean(userSession || doctorAuth || adminAuth);
  const [pendingAuthTarget, setPendingAuthTarget] = useState(() => {
    try {
      const saved = sessionStorage.getItem('medco_pending_auth_target');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });
  const setAndPersistPendingTarget = useCallback((target) => {
    setPendingAuthTarget(target || null);
    try {
      if (target) sessionStorage.setItem('medco_pending_auth_target', JSON.stringify(target));
      else sessionStorage.removeItem('medco_pending_auth_target');
    } catch (e) {
      // Ignore storage errors
    }
  }, []);
  const [sessionTimeoutMin, setSessionTimeoutMin] = usePersistedState('medco_session_timeout_min', 15);
  const effectiveTimeoutMin = SESSION_TIMEOUT_OPTIONS_MIN.includes(Number(sessionTimeoutMin)) ? Number(sessionTimeoutMin) : 15;
  const [sessionWarningSecsLeft, setSessionWarningSecsLeft] = useState(null);
  const [sessionRemainingSecs, setSessionRemainingSecs] = useState(effectiveTimeoutMin * 60);
  const sessionWarningActiveRef = useRef(false);
  const lastActivityRef = useRef(Date.now());
  const recordUserActivity = useCallback((force = false) => {
    const now = Date.now();
    if (!force && now - lastActivityRef.current < 1000) return;
    lastActivityRef.current = now;
    try {
      localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now));
    } catch (e) {
      // Ignore storage quota errors
    }
  }, []);
  const [adminOverview, setAdminOverview] = useState(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [payments, setPayments] = usePersistedState('medco_payments', []);
  const [doctorAvailable, setDoctorAvailable] = usePersistedState('medco_doctor_available', true);
  const [patients, setPatients] = usePersistedState('medco_patients', [
    {
      id: 1,
      name: 'Rahul Sharma',
      age: 28,
      gender: 'Male',
      issue: 'Severe Headache',
      currentIssue: 'Migraine attack since morning',
      history: 'No major history',
      vitals: { heartRate: 78, systolic: 124, diastolic: 82, spo2: 98 }
    },
    {
      id: 2,
      name: 'Priya Sen',
      age: 34,
      gender: 'Female',
      issue: 'Skin Rash',
      currentIssue: 'Allergic reaction on arms',
      history: 'Mild asthma',
      vitals: { heartRate: 74, systolic: 116, diastolic: 74, spo2: 99 }
    }
  ]);
  const [addPatientModal, setAddPatientModal] = useState(false);
  const [editingPatientId, setEditingPatientId] = useState(null);
  const [confirmUpdateModal, setConfirmUpdateModal] = useState(false);
  const [newPatient, setNewPatient] = useState({ name: '', age: '', gender: 'Male', issue: '', currentIssue: '', history: '' });
  const [docNameError, setDocNameError] = useState(false);

  // Prescriptions, Refills, Appointments & Timeline
  const [prescriptions, setPrescriptions] = usePersistedState('medco_prescriptions', [
    {
      rxId: 'RX-2026-1042',
      date: new Date().toLocaleDateString('en-IN'),
      patientName: 'Rahul Sharma',
      age: 28,
      gender: 'Male',
      doctorName: 'Dr. Shailesh Singla',
      specialty: 'General Physician',
      regId: 'NMC-IND-48291',
      diagnosis: 'Acute Tension Headache & Mild Fatigue',
      medications: [
        { name: 'Tab. Paracetamol (Plain OTC)', schedule: '1 tablet SOS after meal', duration: '3 Days' },
        { name: 'Electrolyte Hydration Sachet', schedule: '1 sachet in 1L water daily', duration: '5 Days' }
      ],
      notes: 'Rest in a dark room, limit screen glare, and keep monitoring smartwatch BP & HR.',
      vitalsSnapshot: { bp: '120/78 mmHg', hr: '72 bpm', spo2: '98%' }
    }
  ]);
  const [refillRequests, setRefillRequests] = usePersistedState('medco_refills', []);
  const [appointments, setAppointments] = usePersistedState('medco_appointments', []);
  const [visitTimeline, setVisitTimeline] = usePersistedState('medco_timeline', [
    {
      id: 1,
      date: new Date().toLocaleDateString('en-IN'),
      doctor: 'Dr. Shailesh Singla',
      department: 'General Physician',
      mode: 'Video Telehealth',
      summary: 'Headache evaluation + Smartwatch BP baseline reviewed',
      status: 'Completed'
    }
  ]);

  // Video Consult & Appointment Booking State
  const [consultationModal, setConsultationModal] = useState(false);
  const [consultForm, setConsultForm] = useState({
    speciality: 'General Physician',
    symptom: '',
    contact: '',
    patientName: '',
    age: '',
    gender: 'Male'
  });
  const [contactError, setContactError] = useState(false);
  const [nameError, setNameError] = useState(false);

  const [appointmentModal, setAppointmentModal] = useState(false);
  const [appointmentForm, setAppointmentForm] = useState({
    patientName: '',
    age: '',
    gender: 'Male',
    speciality: 'General Physician',
    selectedDoctor: 'Dr. Shailesh Singla',
    visitMode: 'Video Telehealth',
    date: '',
    timeSlot: '10:00 AM - 10:30 AM',
    contact: ''
  });
  const [appointmentError, setAppointmentError] = useState(false);
  const [appointmentDateError, setAppointmentDateError] = useState(false);
  const [appointmentSlotError, setAppointmentSlotError] = useState(false);
  const [appointmentNameError, setAppointmentNameError] = useState(false);
  const [currentBooking, setCurrentBooking] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [latestConfirmedOrder, setLatestConfirmedOrder] = useState(null);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [contactSending, setContactSending] = useState(false);
  const [contactTicket, setContactTicket] = useState(null);
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    topic: 'General Support & Consultation',
    message: ''
  });

  const sendDualUpdateEmail = useCallback(({ userEmail, subject, eventType = 'CLINICAL_UPDATE', title, summary, highlights = [], receiptData = null }) => {
    const cleanUser = String(userEmail || sessionIdentifier || '').trim().toLowerCase();
    const target = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanUser) ? cleanUser : OWNER_ADMIN_EMAIL;
    const payload = { userEmail: target, subject, eventType, title, summary, highlights, receiptData };

    logStandaloneEmail({
      to: target,
      subject,
      eventType,
      summary
    });

    fetch(`${API_BASE}/api/notifications/update`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {})
      },
      credentials: 'include',
      body: JSON.stringify(payload)
    })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok || d?.email?.status !== 'sent') {
          throw new Error('Backend did not verify live SMTP delivery');
        }
      })
      .catch(() => {
        // Fallback to Vercel Serverless /api/notify when local Express backend is unreachable or SMTP timed out
        fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).catch(() => {});
      });
  }, [sessionIdentifier, sessionToken]);

  // AI Personal Nurse Multi-Turn State
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiChat, setAiChat] = useState([DEFAULT_AI_GREETING]);
  const [pendingSymptom, setPendingSymptom] = useState(null);
  const [uploadedFileName, setUploadedFileName] = useState(null);

  const todayDateString = new Date().toISOString().split('T')[0];

  // Browser Back/Forward URL Routing Sync
  useEffect(() => {
    const onPopState = () => {
      setCurrentView(getViewFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Handle Google OAuth 2.0 Implicit Redirect Callback (#access_token=... in URL hash)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash) return undefined;
    const rawHash = window.location.hash.slice(1);
    if (!rawHash.includes('access_token=') && !rawHash.includes('error=')) return undefined;

    const params = new URLSearchParams(rawHash);
    const accessToken = params.get('access_token');
    const oauthError = params.get('error');
    const stateParam = params.get('state') || '';

    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);

    if (oauthError) {
      addToast(`Google Sign-In cancelled (${oauthError}).`, 'warning');
      return undefined;
    }

    if (!accessToken) return undefined;

    let active = true;
    const roleHint = stateParam.split(':')[0] || (() => {
      try { return sessionStorage.getItem('medco_google_pending_role') || 'patient'; } catch (e) { return 'patient'; }
    })();

    fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` }
    })
      .then((r) => r.json())
      .then(async (profileInfo) => {
        if (!active || !profileInfo?.email) return;
        const email = profileInfo.email.toLowerCase();
        const name = profileInfo.name || email.split('@')[0];
        try {
          const res = await fetch(`${API_BASE}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ provider: 'Google', identifier: email, name, googleAccessToken: accessToken, role: roleHint })
          });
          const data = await res.json();
          if (res.ok && data?.success && active) {
            const authObj = {
              id: data.user?.id || email,
              name: data.user?.name || name,
              identifier: data.user?.identifier || email,
              role: data.role || roleHint,
              isReturning: typeof data.is_new_user === 'boolean' ? !data.is_new_user : true,
              provider: 'Google',
              token: data.token || null
            };
            setUserSession(authObj);
            if (authObj.role === 'doctor') {
              setDoctorAuth({ name: authObj.name, email: authObj.identifier, regId: data.user?.regId || 'NMC-IND-48291', token: data.token });
              setCurrentView('doctor-portal');
              pushViewHistory('doctor-portal');
            }
            if (email === OWNER_ADMIN_EMAIL || authObj.role === 'admin') {
              setAdminAuth({ id: authObj.id, name: authObj.name, email, role: 'admin', token: data.token });
            }
            addToast(`Signed in with Google as ${authObj.name}.`, 'success');
            return;
          }
        } catch (err) {
          // Static Vercel / offline fallback
        }
        if (active) {
          const localSocial = socialLoginStandalone({ provider: 'Google', identifier: email, name, role: roleHint });
          setUserSession({ ...localSocial.user, isReturning: !localSocial.isNew, provider: 'Google', token: null });
          if (localSocial.user.role === 'doctor') {
            setDoctorAuth({ name: localSocial.user.name, email, regId: localSocial.user.regId || 'NMC-IND-48291', token: null });
            setCurrentView('doctor-portal');
            pushViewHistory('doctor-portal');
          }
          if (email === OWNER_ADMIN_EMAIL || localSocial.user.role === 'admin') {
            setAdminAuth({ id: localSocial.user.id, name: localSocial.user.name, email, role: 'admin', token: null });
          }
          sendDualUpdateEmail({
            userEmail: email,
            subject: `MedCo Google Sign-In Alert (${localSocial.user.name})`,
            eventType: 'USER_LOGIN',
            title: 'Google Account Signed In',
            summary: `${localSocial.user.name} (${email}) signed in to MedCo via Google.`
          });
          addToast(`Signed in with Google as ${localSocial.user.name}.`, 'success');
        }
      })
      .catch(() => {
        if (active) addToast('Could not complete Google Sign-In profile lookup.', 'error');
      });

    return () => {
      active = false;
    };
  }, [addToast, sendDualUpdateEmail, setAdminAuth, setDoctorAuth, setUserSession]);

  // Greeting, Backend Health & Initial Sync
  useEffect(() => {
    let active = true;
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good Morning');
    else if (hour < 17) setGreeting('Good Afternoon');
    else setGreeting('Good Evening');

    fetch(`${API_BASE}/api/health`)
      .then((res) => res.json().then((d) => ({ ok: res.ok, d })))
      .then(({ ok, d }) => {
        if (active) {
          setBackendOnline(Boolean(ok));
          if (d?.lanIp) setLanIp(d.lanIp);
        }
      })
      .catch(() => { if (active) setBackendOnline(false); });

    fetch(`${API_BASE}/api/prescriptions`, {
      headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
      credentials: 'include'
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.success && Array.isArray(d.prescriptions) && d.prescriptions.length > 0) {
          setPrescriptions(d.prescriptions);
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/doctor/status`)
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.success) {
          setDoctorAvailable(Boolean(d.available));
          if (Array.isArray(d.refillRequests)) setRefillRequests(d.refillRequests);
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/webrtc/rooms`)
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.success && Array.isArray(d.rooms)) setActiveCallRooms(d.rooms);
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/auth/me`, {
      headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
      credentials: 'include'
    })
      .then((res) => res.json().then((d) => ({ status: res.status, ok: res.ok, d })))
      .then(({ status, ok, d }) => {
        if (!active) return;
        if (ok && d?.success && d.user) {
          if (d.user.role === 'doctor') {
            setDoctorAuth((prev) => prev || {
              name: d.user.name,
              email: d.user.identifier,
              regId: d.user.regId || 'NMC-IND-48291',
              token: sessionToken
            });
          } else {
            setUserSession((prev) => ({
              id: d.user.id,
              name: d.user.name || d.user.identifier,
              identifier: d.user.identifier,
              role: d.user.role || 'patient',
              token: (typeof prev === 'object' && prev?.token) || sessionToken || null
            }));
          }
        } else if (status === 401 && sessionToken) {
          setUserSession(null);
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/appointments`, { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.success && Array.isArray(d.appointments) && d.appointments.length > 0) {
          setAppointments(d.appointments);
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/profile?ownerId=${encodeURIComponent(sessionIdentifier || 'patient@medco.in')}`, {
      headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
      credentials: 'include'
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.success && d.profile) setProfile(d.profile);
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/prescriptions/adherence?ownerId=${encodeURIComponent(sessionIdentifier || 'patient@medco.in')}`, {
      headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
      credentials: 'include'
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.success && d.adherence) setAdherenceMap(d.adherence);
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/payments`, {
      headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
      credentials: 'include'
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.success && Array.isArray(d.payments) && d.payments.length > 0) {
          setPayments(d.payments);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [sessionIdentifier, sessionToken, setUserSession, setDoctorAuth, setAppointments, setPrescriptions, setDoctorAvailable, setRefillRequests, setProfile, setAdherenceMap, setPayments]);

  // Sync verified Doctor Portal patient roster when authenticated as Doctor
  useEffect(() => {
    if (!doctorAuth?.token) return undefined;
    let active = true;
    fetch(`${API_BASE}/api/patients`, {
      headers: { Authorization: `Bearer ${doctorAuth.token}` },
      credentials: 'include'
    })
      .then((r) => r.json().then((d) => ({ status: r.status, ok: r.ok, d })))
      .then(({ status, ok, d }) => {
        if (!active) return;
        if (status === 401 || status === 403) {
          setDoctorAuth(null);
        } else if (ok && d?.success && Array.isArray(d.patients) && d.patients.length > 0) {
          setPatients(d.patients);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [doctorAuth?.token, setDoctorAuth, setPatients]);

  // Real-Time Server-Sent Events (SSE) Push Subscription
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.EventSource === 'undefined') return undefined;

    const evtSource = new EventSource(`${API_BASE}/api/events`);
    evtSource.addEventListener('connected', () => setBackendOnline(true));
    evtSource.addEventListener('vitals_update', (e) => {
      try {
        const { snapshot } = JSON.parse(e.data);
        if (snapshot && snapshot.source === 'webhook') {
          setVitals(snapshot);
          setVitalsHistory((hist) => [...hist.slice(-29), snapshot]);
          setWatchStatus({
            connected: true,
            simulating: false,
            source: 'webhook',
            deviceName: snapshot.deviceName || 'Wearable Webhook Bridge',
            disconnectedNotice: false,
            error: null
          });
        }
      } catch (err) {
        // Ignore
      }
    });
    evtSource.addEventListener('doctor_status_changed', (e) => {
      try {
        const data = JSON.parse(e.data);
        setDoctorAvailable(Boolean(data.available));
      } catch (err) {
        // Ignore
      }
    });
    evtSource.addEventListener('refill_requested', (e) => {
      try {
        const req = JSON.parse(e.data);
        setRefillRequests((prev) => (prev.some((x) => x.id === req.id) ? prev : [req, ...prev]));
      } catch (err) {
        // Ignore
      }
    });
    evtSource.addEventListener('prescription_issued', (e) => {
      try {
        const rx = JSON.parse(e.data);
        setPrescriptions((prev) => (prev.some((x) => x.rxId === rx.rxId) ? prev : [rx, ...prev]));
      } catch (err) {
        // Ignore
      }
    });
    evtSource.addEventListener('webrtc_rooms_updated', (e) => {
      try {
        const { rooms } = JSON.parse(e.data);
        if (Array.isArray(rooms)) setActiveCallRooms(rooms);
      } catch (err) {
        // Ignore
      }
    });
    evtSource.addEventListener('thresholds_updated', (e) => {
      try {
        const { thresholds } = JSON.parse(e.data);
        if (thresholds) setProfile((prev) => ({ ...prev, thresholds }));
      } catch (err) {
        // Ignore
      }
    });

    return () => {
      evtSource.close();
    };
  }, [setDoctorAvailable, setRefillRequests, setPrescriptions, setProfile]);

  // Real-Time Webhook Sync Poll (fetches real watch data pushed from Phone Shortcut / Health Connect)
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const shouldPoll = currentView === 'vitals' || watchBridgeModal || watchStatus.source === 'webhook';
    if (!shouldPoll) return undefined;

    let active = true;
    const syncRemoteWatchWebhook = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/vitals`, {
          headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
          credentials: 'include'
        });
        if (!res.ok) return;
        const data = await res.json();
        const latest = data?.latest;
        if (!active || !latest || latest.source !== 'webhook' || !latest.connected || !latest.timestamp) return;

        if (lastWebhookTsRef.current !== latest.timestamp) {
          const isBrandNew = Boolean(lastWebhookTsRef.current);
          lastWebhookTsRef.current = latest.timestamp;
          setVitals(latest);
          setVitalsHistory((hist) => [...hist.slice(-(MAX_TELEMETRY_LOGS - 1)), latest]);
          lastLogMsRef.current = Date.now();
          setWatchStatus((prev) => ({
            connected: true,
            simulating: false,
            source: 'webhook',
            deviceName: latest.deviceName || 'Wearable Webhook Bridge',
            disconnectedNotice: false,
            packetCount: (prev.packetCount || 0) + 1,
            subscribedSensors: ['Phone Webhook Bridge'],
            discoveredServices: [],
            error: null
          }));
          if (watchBridgeModal) {
            setWatchBridgeModal(false);
          }
          if (isBrandNew) {
            triggerWatchHandshakeVisual(latest.deviceName || 'Wearable Watch', `Live reading received: HR ${latest.heartRate ?? '--'} bpm`);
            addToast(`Received live watch sync from ${latest.deviceName || 'Phone Bridge'}.`, 'success');
          }
        }
      } catch (err) {
        // Ignore offline polling errors
      }
    };

    syncRemoteWatchWebhook();
    const pollId = setInterval(syncRemoteWatchWebhook, 3500);
    return () => {
      active = false;
      clearInterval(pollId);
    };
  }, [isAuthenticated, currentView, watchBridgeModal, watchStatus.source, sessionToken, triggerWatchHandshakeVisual, addToast]);

  // Consecutive Anomaly Escalation Watchdog (3+ consecutive spikes -> escalate + chime)
  useEffect(() => {
    if (!watchStatus.connected) return;
    const check = evaluateVitalsAlert(vitals, profile?.thresholds);
    if (check.isAbnormal) {
      setConsecutiveAlerts((prev) => {
        const nextCount = prev + 1;
        if (nextCount === 3) {
          playClinicalAlertChime();
          addToast('ESCALATED: 3 consecutive abnormal smartwatch readings detected!', 'error');
        }
        return nextCount;
      });
    } else {
      setConsecutiveAlerts(0);
    }
  }, [vitals, watchStatus.connected, profile?.thresholds, addToast]);

  // Live 1-Hz (1 log/second for 1 minute = 60 logs) Smartwatch Telemetry Stream
  useEffect(() => {
    if (!watchStatus.simulating || watchStatus.source === 'ble') return undefined;

    setWatchStatus((prev) => ({ ...prev, connected: true, disconnectedNotice: false }));
    const interval = setInterval(() => {
      simTickRef.current += 1;
      const shouldSyncBackend = simTickRef.current % 5 === 0;
      setVitals((prev) => {
        const next = generateSimulatedTelemetry(prev, spikeMode, walkingSim);
        lastLogMsRef.current = Date.now();
        setVitalsHistory((hist) => [...hist.slice(-(MAX_TELEMETRY_LOGS - 1)), next]);
        if (shouldSyncBackend) {
          fetch(`${API_BASE}/api/vitals/sync`, {
            method: 'POST',
            headers: patientHeaders(),
            credentials: 'include',
            body: JSON.stringify({ ...next, connected: true, deviceName: watchStatus.deviceName })
          })
            .then((r) => {
              if (r.ok) setBackendOnline(true);
            })
            .catch(() => {});
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [watchStatus.simulating, watchStatus.source, watchStatus.deviceName, spikeMode, walkingSim, patientHeaders]);

  // 1-Hz Rolling 60-Second Logger for Live BLE / Webhook Watch Streams (1 log/sec for 1 min)
  useEffect(() => {
    if (!watchStatus.connected || watchStatus.simulating) return undefined;
    if (watchStatus.source !== 'ble' && watchStatus.source !== 'webhook') return undefined;
    if (watchStatus.source === 'ble' && !watchStatus.syncing) return undefined;

    const logInterval = setInterval(() => {
      setVitals((curr) => {
        const hasAnyReading = curr && (curr.heartRate !== null || curr.systolic !== null || curr.spo2 !== null);
        if (!hasAnyReading) return curr;
        const now = Date.now();
        if (now - lastLogMsRef.current < 900) return curr;
        lastLogMsRef.current = now;
        const entry = { ...curr, timestamp: new Date(now).toISOString() };
        setVitalsHistory((hist) => [...hist.slice(-(MAX_TELEMETRY_LOGS - 1)), entry]);
        return curr;
      });
    }, 1000);

    return () => clearInterval(logInterval);
  }, [watchStatus.connected, watchStatus.simulating, watchStatus.source, watchStatus.syncing]);

  const featuresList = [
    { icon: <WatchIcon size={22} />, title: 'Vitals monitoring', image: '/images/feature-vitals.jpg', imagePos: 'center center', desc: 'Pair BLE smartwatches (0x180D / 0x1810) or push live health webhooks to 3D pods and Lead II ECG.' },
    { icon: <SparklesIcon size={22} />, title: 'AI health assistant', image: '/images/feature-ai-nurse.jpg', imagePos: 'center center', desc: 'Step-by-step bilingual Personal Nurse with allergy safety checks, smartwatch cross-check, and specialist routing.' },
    { icon: <CalendarIcon size={22} />, title: 'Book appointments', image: '/images/feature-appointments.jpg', imagePos: 'center 22%', desc: 'Reserve clinic or telehealth slots with real conflict prevention, reschedule/cancel, and .ics calendar export.' },
    { icon: <VideoIcon size={22} />, title: 'Video consultations', image: '/images/feature-video-consult.jpg', imagePos: 'center 25%', desc: 'Two-way WebRTC video consultation room with live smartwatch telemetry HUD shared to the doctor.' },
    { icon: <FileRxIcon size={22} />, title: 'Prescriptions & records', image: '/images/feature-prescriptions.jpg', imagePos: 'center center', desc: 'Read-only official Rx with smartwatch snapshot, medication adherence tracking, refill alerts, and PDF export.' },
    { icon: <ShieldIcon size={22} />, title: 'Verified doctors', image: '/images/feature-doctors.jpg', imagePos: 'center 18%', desc: 'Credentialed practitioners with JWT role-based portal and live Available / Off-Duty status.' }
  ];

  const specialtiesList = [
    { code: 'GP', title: 'General Physician', price: 399 },
    { code: 'CA', title: 'Cardiology', price: 699 },
    { code: 'OP', title: 'Ophthalmology', price: 499 },
    { code: 'DE', title: 'Dermatology', price: 499 },
    { code: 'OR', title: 'Orthopedics', price: 599 },
    { code: 'GI', title: 'Stomach & digestion', price: 399 },
    { code: 'GY', title: 'Gynecology', price: 399 },
    { code: 'PS', title: 'Psychiatry', price: 599 },
    { code: 'PE', title: 'Pediatrics', price: 399 },
    { code: 'UR', title: 'Urology', price: 499 }
  ];

  const healthConcernsList = [
    { code: 'RESP', title: 'Cough & cold?', dept: 'General Physician', price: 399 },
    { code: 'NEUR', title: 'Headache / Migraine?', dept: 'General Physician', price: 399 },
    { code: 'OPHT', title: 'Eye irritation?', dept: 'Ophthalmology', price: 499 },
    { code: 'DERM', title: 'Skin rash & itching?', dept: 'Dermatology', price: 499 },
    { code: 'ORTH', title: 'Knee or Back Pain?', dept: 'Orthopedics', price: 599 },
    { code: 'CARD', title: 'High BP / Heart Rate?', dept: 'Cardiology', price: 699 },
    { code: 'GAST', title: 'Acidity / Stomach issues?', dept: 'Stomach & digestion', price: 399 },
    { code: 'PEDI', title: 'Sick child?', dept: 'Pediatrics', price: 399 }
  ];

  const doctorsList = [
    { name: 'Dr. Shailesh Singla', spec: 'General Physician', exp: '8 yrs experience', reviews: '98% (3200 consults)', fee: 399, available: doctorAvailable },
    { name: 'Dr. Arvind Mehta', spec: 'Cardiology', exp: '16 yrs experience', reviews: '99% (6120 consults)', fee: 699, available: true },
    { name: 'Dr. Neha Kapoor', spec: 'Ophthalmology', exp: '11 yrs experience', reviews: '96% (2940 consults)', fee: 499, available: true },
    { name: 'Dr. Aastha Jain', spec: 'Dermatology', exp: '12 yrs experience', reviews: '94% (4850 consults)', fee: 499, available: true },
    { name: 'Dr. Rakesh Verma', spec: 'Orthopedics', exp: '14 yrs experience', reviews: '96% (3720 consults)', fee: 599, available: true },
    { name: 'Dr. Vikram Rao', spec: 'Stomach & digestion', exp: '14 yrs experience', reviews: '97% (3890 consults)', fee: 399, available: true },
    { name: 'Dr. Mohd Bainsal', spec: 'Pediatrics', exp: '10 yrs experience', reviews: '97% (5300 consults)', fee: 399, available: true }
  ];

  const getFeeForSpecialty = (specName) => {
    const found = specialtiesList.find((s) => s.title.toLowerCase() === (specName || '').toLowerCase());
    return found ? found.price : 399;
  };

  const openAuthModal = useCallback((initialMethod = 'email', rolePreset = null) => {
    setLoginError('');
    setIsFirstTimeNotice(false);
    setOtpSent(false);
    setOtpCode('');
    setDevOtpHint('');
    setAuthPassword('');
    setAuthMethod(initialMethod);
    if (rolePreset) {
      setSelectedRole(rolePreset);
      setAuthRolePicked(true);
    } else {
      setSelectedRole('patient');
      setAuthRolePicked(false);
    }
    setAuthModalOpen(true);
  }, []);

  const navigateTo = (view, { bypassAuthCheck = false } = {}) => {
    if (!bypassAuthCheck && !isAuthenticated && PROTECTED_FEATURE_LABELS[view]) {
      setMobileNavOpen(false);
      setAndPersistPendingTarget({ view });
      addToast(`Please sign in first to access ${PROTECTED_FEATURE_LABELS[view]}.`, 'warning');
      openAuthModal('email');
      return;
    }
    setCurrentView(view);
    setMobileNavOpen(false);
    pushViewHistory(view);
    if (typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
  };

  const handleFeatureClick = (title) => {
    if (title === 'Video consultations') navigateTo('video-consult');
    else if (title === 'Book appointments') navigateTo('book-appointment');
    else if (title === 'AI health assistant') navigateTo('ai-assistant');
    else if (title === 'Vitals monitoring') navigateTo('vitals');
    else if (title === 'Prescriptions & records') navigateTo('prescriptions');
    else if (title === 'Verified doctors') navigateTo('verified-doctors');
  };

  // Smartwatch Actions
  const handleConnectBLE = async (scanAllDevices = false) => {
    setWatchStatus((prev) => ({ ...prev, error: null }));
    try {
      const result = await connectSmartwatchBLE({
        scanAllDevices,
        onVitalsUpdate: (partial) => {
          setVitals((prev) => {
            const nowMs = Date.now();
            const next = {
              ...prev,
              ...partial,
              timestamp: new Date(nowMs).toISOString()
            };
            if (nowMs - lastLogMsRef.current >= 900) {
              lastLogMsRef.current = nowMs;
              setVitalsHistory((hist) => [...hist.slice(-(MAX_TELEMETRY_LOGS - 1)), next]);
            }
            return next;
          });
          setWatchStatus((prev) => ({ ...prev, packetCount: (prev.packetCount || 0) + 1 }));
        },
        onDisconnect: (devName) => {
          setWatchStatus((prev) => ({
            ...prev,
            connected: false,
            simulating: false,
            disconnectedNotice: true,
            error: `${devName} disconnected. Last known telemetry snapshot retained.`
          }));
          addToast(`${devName} disconnected. Last known snapshot retained.`, 'warning');
        }
      });
      bleDeviceRef.current = result.device;
      bleStartSyncRef.current = result.startSync;
      // Clear mock defaults so only genuine BLE telemetry populates each sensor metric
      setVitals({
        heartRate: null,
        systolic: null,
        diastolic: null,
        spo2: null,
        steps: 0,
        battery: result.battery ?? null,
        source: 'ble',
        timestamp: new Date().toISOString()
      });
      setWatchStatus({
        connected: true,
        syncing: false,
        simulating: false,
        source: 'ble',
        deviceName: result.deviceName,
        disconnectedNotice: false,
        packetCount: 0,
        subscribedSensors: [],
        discoveredServices: result.discoveredServices || [],
        error: null
      });
      triggerWatchHandshakeVisual(
        result.deviceName,
        'Device paired! Tap "Start Syncing →" to begin reading live watch sensors.'
      );
      sendDualUpdateEmail({
        userEmail: sessionIdentifier,
        subject: `MedCo Smartwatch Paired: ${result.deviceName}`,
        eventType: 'WATCH_PAIRED',
        title: 'Smartwatch Paired — Ready to Sync',
        summary: `${result.deviceName} paired cleanly via Web Bluetooth (${(result.discoveredServices || []).length} GATT services found).`,
        highlights: [
          { label: 'Wearable Device', value: result.deviceName },
          { label: 'Sync Source', value: 'BLE GATT' }
        ]
      });
      addToast(`Connected to ${result.deviceName}! Click "Start Syncing →" to fetch live vitals.`, 'success');
    } catch (err) {
      const rawErr = err?.message || (typeof err === 'string' ? err : '') || err?.name || '';
      const msg = rawErr || 'BLE pairing cancelled or unavailable.';
      setWatchStatus((prev) => ({ ...prev, error: msg }));
      if (err?.code === 'BLE_UNSUPPORTED') {
        setBridgeScanState('scanning');
        setShowManualWatchForm(false);
        setWatchBridgeModal(true);
        addToast('This browser blocks Bluetooth device search. See compatible browsers.', 'warning');
      } else {
        addToast(rawErr || 'BLE smartwatch not connected.', 'warning');
      }
    }
  };

  const handleStartBLESync = async () => {
    if (typeof bleStartSyncRef.current !== 'function') {
      addToast('Connect your Bluetooth smartwatch first.', 'warning');
      return;
    }
    try {
      const { subscribedSensors, subscribedAny } = await bleStartSyncRef.current();
      pingSmartwatchBLE(bleDeviceRef.current)
        .then(() => addToast(`Wrist alert sent to ${watchStatus.deviceName}!`, 'success'))
        .catch(() => {});
      setWatchStatus((prev) => ({
        ...prev,
        syncing: true,
        subscribedSensors: subscribedSensors || [],
        error: subscribedAny
          ? null
          : `Connected to ${prev.deviceName} (${(prev.discoveredServices || []).length} services), but standard HR (0x180D) / BP (0x1810) services are locked by watch firmware.`
      }));
      triggerWatchHandshakeVisual(
        watchStatus.deviceName,
        subscribedSensors?.length
          ? `Syncing: ${subscribedSensors.join(', ')}`
          : 'Listening for GATT packets...'
      );
      addToast(
        subscribedAny
          ? `Syncing live data from ${watchStatus.deviceName} (${subscribedSensors.join(', ')})`
          : `Synced listeners active on ${watchStatus.deviceName}.`,
        'success'
      );
    } catch (err) {
      addToast(err?.message || 'Could not start telemetry stream on this watch.', 'warning');
    }
  };

  const handleToggleSimulation = () => {
    setWatchStatus((prev) => {
      const nextSim = !prev.simulating;
      if (nextSim) {
        setVitals((v) => {
          const initSnap = {
            ...v,
            heartRate: v.heartRate ?? 72,
            systolic: v.systolic ?? 120,
            diastolic: v.diastolic ?? 78,
            spo2: v.spo2 ?? 98,
            steps: v.steps || 4280,
            battery: v.battery || 86,
            source: 'simulation',
            timestamp: new Date().toISOString()
          };
          lastLogMsRef.current = Date.now();
          setVitalsHistory((hist) => [...hist.slice(-(MAX_TELEMETRY_LOGS - 1)), initSnap]);
          return initSnap;
        });
        triggerWatchHandshakeVisual('MedCo Demo Watch', 'Streaming live HR, BP, SpO2 & ECG');
        sendDualUpdateEmail({
          userEmail: sessionIdentifier,
          subject: 'MedCo Smartwatch Live Telemetry Sync Started',
          eventType: 'WATCH_SYNC_STARTED',
          title: 'Smartwatch Monitoring Active',
          summary: 'Live smartwatch physiological telemetry streaming started on your MedCo dashboard.',
          highlights: [
            { label: 'Heart Rate', value: `${vitals.heartRate || 72} bpm` },
            { label: 'Blood Pressure', value: `${vitals.systolic || 120}/${vitals.diastolic || 78} mmHg` }
          ]
        });
      }
      addToast(nextSim ? 'Demo Watch Sync started.' : 'Demo Watch Sync paused.', nextSim ? 'success' : 'warning');
      return {
        ...prev,
        simulating: nextSim,
        connected: nextSim,
        source: nextSim ? 'simulation' : 'offline',
        deviceName: nextSim ? 'MedCo Demo Simulator' : 'No Smartwatch Paired',
        disconnectedNotice: !nextSim,
        error: null
      };
    });
  };

  const handleDisconnectWatch = () => {
    if (bleDeviceRef.current && bleDeviceRef.current.gatt && bleDeviceRef.current.gatt.connected) {
      bleDeviceRef.current.gatt.disconnect();
    }
    setWatchStatus((prev) => ({
      ...prev,
      connected: false,
      simulating: false,
      disconnectedNotice: true,
      error: null
    }));
    addToast('Smartwatch disconnected. Last valid vitals retained.', 'warning');
  };

  const handlePingWatch = async () => {
    try {
      await pingSmartwatchBLE(bleDeviceRef.current);
      addToast(`Vibration alert sent to ${watchStatus.deviceName}.`, 'success');
    } catch (err) {
      addToast(
        watchStatus.source === 'ble'
          ? 'This BLE watch did not expose Immediate Alert (0x1802); use Da Fit Find Device on your phone.'
          : 'Pair a physical watch via BLE to send hardware vibration pings.',
        'warning'
      );
    }
  };

  const handleSaveClinicalSnapshot = () => {
    const entry = {
      id: Date.now(),
      date: new Date().toLocaleString('en-IN'),
      doctor: 'Smartwatch Telemetry Log',
      department: 'Cardiology / Vitals',
      mode: watchStatus.deviceName,
      summary: `Saved Snapshot — BP ${vitals.systolic}/${vitals.diastolic} mmHg, HR ${vitals.heartRate} bpm, SpO2 ${vitals.spo2}%, ${vitals.steps.toLocaleString()} steps`,
      status: evaluateVitalsAlert(vitals).isAbnormal ? 'Flagged' : 'Recorded'
    };
    setVisitTimeline((prev) => [entry, ...prev]);
    fetch(`${API_BASE}/api/vitals/sync`, {
      method: 'POST',
      headers: patientHeaders(),
      credentials: 'include',
      body: JSON.stringify({ ...vitals, connected: watchStatus.connected, deviceName: watchStatus.deviceName })
    }).catch(() => {});
    sendDualUpdateEmail({
      subject: `MedCo Smartwatch Snapshot Saved (${vitals.systolic}/${vitals.diastolic} mmHg, ${vitals.heartRate} bpm)`,
      eventType: 'VITALS_SNAPSHOT',
      summary: entry.summary
    });
    addToast('Smartwatch snapshot saved & dual update logged.', 'success');
  };

  const handleSyncWatchReading = async (customReading) => {
    const token = profile?.webhookToken || 'medco_wk_demo_rahul_2026';
    const sample = {
      heartRate: Number(customReading?.heartRate ?? watchBridgeForm.heartRate) || 76,
      systolic: Number(customReading?.systolic ?? watchBridgeForm.systolic) || 120,
      diastolic: Number(customReading?.diastolic ?? watchBridgeForm.diastolic) || 78,
      spo2: Number(customReading?.spo2 ?? watchBridgeForm.spo2) || 98,
      steps: Number(customReading?.steps ?? watchBridgeForm.steps) || vitals.steps || 4500,
      battery: 90,
      deviceName: (customReading?.deviceName || watchBridgeForm.deviceName || 'Crossbeats CB-STELLR (Da Fit)').trim(),
      source: 'webhook',
      connected: true,
      timestamp: new Date().toISOString()
    };
    let finalSnapshot = sample;
    try {
      const res = await fetch(`${API_BASE}/api/integrations/wearable/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-medco-webhook-token': token
        },
        body: JSON.stringify(sample)
      });
      const data = await res.json();
      if (data?.success && data.snapshot) {
        finalSnapshot = data.snapshot;
      }
    } catch (err) {
      // Offline / local standalone sync
    }
    setVitals(finalSnapshot);
    setVitalsHistory((hist) => [...hist.slice(-(MAX_TELEMETRY_LOGS - 1)), finalSnapshot]);
    lastLogMsRef.current = Date.now();
    lastWebhookTsRef.current = finalSnapshot.timestamp;
    setWatchStatus((prev) => ({
      connected: true,
      simulating: false,
      source: 'webhook',
      deviceName: finalSnapshot.deviceName,
      disconnectedNotice: false,
      packetCount: (prev.packetCount || 0) + 1,
      subscribedSensors: ['Webhook / Phone Bridge'],
      discoveredServices: [],
      error: null
    }));
    setWatchBridgeModal(false);
    triggerWatchHandshakeVisual(finalSnapshot.deviceName, `Synced HR ${finalSnapshot.heartRate} bpm • BP ${finalSnapshot.systolic}/${finalSnapshot.diastolic} mmHg`);
    sendDualUpdateEmail({
      userEmail: sessionIdentifier,
      subject: `MedCo Smartwatch Connected: ${finalSnapshot.deviceName}`,
      eventType: 'WATCH_PAIRED',
      title: 'Smartwatch Telemetry Synced',
      summary: `Synced ${finalSnapshot.deviceName}: HR ${finalSnapshot.heartRate} bpm, BP ${finalSnapshot.systolic}/${finalSnapshot.diastolic} mmHg, SpO2 ${finalSnapshot.spo2}%, ${finalSnapshot.steps} steps.`,
      highlights: [
        { label: 'Watch', value: finalSnapshot.deviceName },
        { label: 'Heart Rate', value: `${finalSnapshot.heartRate} bpm` },
        { label: 'Blood Pressure', value: `${finalSnapshot.systolic}/${finalSnapshot.diastolic} mmHg` },
        { label: 'SpO2', value: `${finalSnapshot.spo2}%` }
      ]
    });
    addToast(`Connected & synced ${finalSnapshot.deviceName}.`, 'success');
  };

  const handleTestWebhookPush = async () => {
    await handleSyncWatchReading({
      heartRate: 88,
      systolic: 126,
      diastolic: 82,
      spo2: 98,
      steps: (vitals.steps || 4280) + 120,
      deviceName: 'Apple Watch / Da Fit Bridge'
    });
  };

  // Booking & Appointment Lifecycle Actions
  const openConsultModal = (specialityName = 'General Physician') => {
    if (!isAuthenticated) {
      setAndPersistPendingTarget({ view: 'video-consult' });
      addToast('Please sign in first to launch a video consultation.', 'warning');
      openAuthModal('email');
      return;
    }
    setConsultForm((prev) => ({
      ...prev,
      speciality: normalizeDepartment(specialityName),
      patientName: prev.patientName || (typeof userSession === 'object' && userSession?.name ? userSession.name : ''),
      contact: prev.contact || sessionIdentifier || ''
    }));
    setConsultationModal(true);
  };

  const openAppointmentModal = (specialityName = 'General Physician', doctorName = null) => {
    if (!isAuthenticated) {
      setAndPersistPendingTarget({ view: 'book-appointment' });
      addToast('Please sign in first to book an appointment.', 'warning');
      openAuthModal('email');
      return;
    }
    const normalized = normalizeDepartment(specialityName);
    const availableInDept = doctorsList.find((d) => d.spec === normalized && d.available);
    const fallbackAvailable = doctorsList.find((d) => d.available) || doctorsList[0];
    const chosenDoc = doctorName || (availableInDept ? availableInDept.name : fallbackAvailable.name);

    setAppointmentForm((prev) => ({
      ...prev,
      speciality: normalized,
      selectedDoctor: chosenDoc,
      patientName: prev.patientName || (typeof userSession === 'object' && userSession?.name ? userSession.name : ''),
      contact: prev.contact || sessionIdentifier || '',
      date: prev.date >= todayDateString ? prev.date : todayDateString
    }));
    setAppointmentDateError(false);
    setAppointmentSlotError(false);
    setAppointmentModal(true);
  };

  const handleConsultSubmit = async (e) => {
    e.preventDefault();
    const nameRegex = /^[A-Za-z\s]+$/;
    if (!nameRegex.test(consultForm.patientName.trim())) {
      setNameError(true);
      return;
    }
    setNameError(false);

    const phoneRegex = /^[6-9]\d{9}$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!phoneRegex.test(consultForm.contact.trim()) && !emailRegex.test(consultForm.contact.trim())) {
      setContactError(true);
      return;
    }
    setContactError(false);

    const roomId = `MC-ROOM-${Math.floor(1000 + Math.random() * 9000)}`;
    const ownerEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(consultForm.contact.trim()) ? consultForm.contact.trim().toLowerCase() : sessionIdentifier;
    const sessionPayload = { ...consultForm, ownerEmail, roomId, role: 'patient', type: 'Instant Video Consult' };
    try {
      const res = await fetch(`${API_BASE}/api/appointments`, {
        method: 'POST',
        headers: patientHeaders(),
        credentials: 'include',
        body: JSON.stringify(sessionPayload)
      });
      if (!res.ok) throw new Error('Backend offline');
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: ownerEmail,
        subject: `MedCo Instant Video Consult Confirmed (${roomId})`,
        eventType: 'APPOINTMENT_CREATED',
        title: 'Instant Video Consultation Room Active',
        summary: `Patient ${consultForm.patientName} started a ${consultForm.speciality} video consultation (Room ${roomId}).`,
        highlights: [
          { label: 'Room ID', value: roomId },
          { label: 'Speciality', value: consultForm.speciality },
          { label: 'Contact', value: consultForm.contact }
        ]
      });
    }
    setConsultationModal(false);
    setActiveVideoSession(sessionPayload);
    addToast(`WebRTC room ${roomId} active — Doctor can join from Doctor Portal.`, 'success');
    setConsultForm({ speciality: 'General Physician', symptom: '', contact: '', patientName: '', age: '', gender: 'Male' });
  };

  const handleAppointmentSubmit = async (e) => {
    e.preventDefault();
    const nameRegex = /^[A-Za-z\s]+$/;
    if (!nameRegex.test(appointmentForm.patientName.trim())) {
      setAppointmentNameError(true);
      return;
    }
    setAppointmentNameError(false);

    if (!appointmentForm.date || appointmentForm.date < todayDateString) {
      setAppointmentDateError(true);
      return;
    }
    setAppointmentDateError(false);

    const isSlotTaken = appointments.some(
      (a) =>
        a.status !== 'Cancelled' &&
        a.selectedDoctor === appointmentForm.selectedDoctor &&
        a.date === appointmentForm.date &&
        a.timeSlot === appointmentForm.timeSlot
    );
    if (isSlotTaken) {
      setAppointmentSlotError(true);
      return;
    }
    setAppointmentSlotError(false);

    const phoneRegex = /^[6-9]\d{9}$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!phoneRegex.test(appointmentForm.contact.trim()) && !emailRegex.test(appointmentForm.contact.trim())) {
      setAppointmentError(true);
      return;
    }
    setAppointmentError(false);

    const fee = getFeeForSpecialty(appointmentForm.speciality);
    let orderId = 'order_' + Math.random().toString(36).substring(2, 10);
    try {
      const orderRes = await fetch(`${API_BASE}/api/payments/create-order`, {
        method: 'POST',
        headers: {
          ...patientHeaders(),
          'Idempotency-Key': createIdempotencyKey('ord')
        },
        credentials: 'include',
        body: JSON.stringify({ amount: fee, bookingMeta: { doctor: appointmentForm.selectedDoctor, date: appointmentForm.date } })
      });
      const orderData = await orderRes.json();
      if (orderData?.order?.orderId) {
        orderId = orderData.order.orderId;
      }
    } catch (err) {
      // Offline order fallback
    }

    const bookingObj = {
      id: Date.now(),
      orderId,
      transactionId: 'pay_' + Math.random().toString(36).substring(2, 12),
      fee,
      status: 'Confirmed',
      ownerEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(appointmentForm.contact.trim()) ? appointmentForm.contact.trim().toLowerCase() : sessionIdentifier,
      ...appointmentForm
    };
    setCurrentBooking(bookingObj);
    sendDualUpdateEmail({
      userEmail: bookingObj.ownerEmail,
      subject: `MedCo Slot Reserved: ${appointmentForm.selectedDoctor} on ${appointmentForm.date}`,
      eventType: 'APPOINTMENT_CREATED',
      title: 'Appointment Slot Reserved — Complete Checkout',
      summary: `${appointmentForm.patientName} selected ${appointmentForm.selectedDoctor} (${appointmentForm.speciality}) on ${appointmentForm.date} at ${appointmentForm.timeSlot}.`,
      highlights: [
        { label: 'Doctor', value: appointmentForm.selectedDoctor },
        { label: 'Date & Slot', value: `${appointmentForm.date} | ${appointmentForm.timeSlot}` },
        { label: 'Mode', value: appointmentForm.visitMode }
      ]
    });
    setAppointmentModal(false);
    navigateTo('payment');
  };

  const handleCompletePayment = async (billingMeta = {}) => {
    if (!currentBooking) return;
    setPaymentProcessing(true);
    let verified = true;
    let recordedPayment = null;

    const payerEmail = billingMeta.email || currentBooking.contact || sessionIdentifier || 'patient@medco.in';
    const payerName = billingMeta.patientName || currentBooking.patientName;
    const isPmjay = billingMeta.finalAmount === 0 || Boolean(billingMeta.pmjayCardId);
    const finalAmount = isPmjay ? 0 : (Number(billingMeta.finalAmount) || currentBooking.fee || 399);
    const baseAmount = Math.max(finalAmount, Number(billingMeta.baseAmount) || Number(currentBooking.fee) || finalAmount);
    const discountAmount = Math.max(0, Number(billingMeta.discountAmount) || (isPmjay ? baseAmount : Math.max(0, baseAmount - finalAmount)));
    const effectiveMethod = isPmjay ? 'pmjay' : paymentMethod;
    const bookingDetails = {
      id: currentBooking.id,
      selectedDoctor: currentBooking.selectedDoctor,
      speciality: currentBooking.speciality,
      visitMode: currentBooking.visitMode,
      date: currentBooking.date,
      timeSlot: currentBooking.timeSlot,
      age: currentBooking.age,
      gender: currentBooking.gender,
      fee: currentBooking.fee
    };
    const fallbackInvoiceNo = `INV-MC-${Math.floor(100000 + Math.random() * 900000)}`;

    try {
      const verifyRes = await fetch(`${API_BASE}/api/payments/verify`, {
        method: 'POST',
        headers: {
          ...patientHeaders(),
          'Idempotency-Key': createIdempotencyKey(`ver-${currentBooking.orderId}`)
        },
        credentials: 'include',
        body: JSON.stringify({
          orderId: currentBooking.orderId,
          paymentId: currentBooking.transactionId,
          sandboxAutoSign: true,
          amount: finalAmount,
          baseAmount,
          discountAmount,
          promoCode: billingMeta.promoCode || null,
          paymentDetail: billingMeta.paymentDetail || String(effectiveMethod).toUpperCase(),
          serviceNotes: billingMeta.serviceNotes || `${currentBooking.visitMode || 'Telehealth'} specialist consultation & digital Rx access.`,
          bookingDetails,
          description: `${currentBooking.selectedDoctor} (${currentBooking.speciality})${billingMeta.promoCode ? ` • ${billingMeta.promoCode}` : ''}`,
          category: 'Consultation',
          method: effectiveMethod,
          pmjayCardId: billingMeta.pmjayCardId || null,
          abhaNumber: billingMeta.abhaNumber || null,
          patientName: payerName,
          email: payerEmail,
          bookingId: currentBooking.id
        })
      });
      const verifyData = await verifyRes.json();
      verified = Boolean(verifyData?.verified);
      recordedPayment = verifyData?.payment || null;
    } catch (err) {
      const offlineReceipt = {
        id: `PAYREC-${Date.now()}`,
        invoiceNo: fallbackInvoiceNo,
        bookingId: currentBooking.id,
        bookingRef: `#MC-${currentBooking.id}`,
        orderId: currentBooking.orderId,
        paymentId: currentBooking.transactionId,
        signature: 'hmac_sandbox_verified',
        patientName: payerName,
        patientId: userSession?.id || payerEmail,
        email: payerEmail,
        description: `${currentBooking.selectedDoctor} (${currentBooking.speciality})`,
        category: 'Consultation',
        amount: finalAmount,
        baseAmount,
        discountAmount,
        promoCode: billingMeta.promoCode || null,
        method: String(effectiveMethod).toUpperCase(),
        paymentDetail: billingMeta.paymentDetail || String(effectiveMethod).toUpperCase(),
        pmjayCardId: billingMeta.pmjayCardId || null,
        abhaNumber: billingMeta.abhaNumber || null,
        serviceNotes: billingMeta.serviceNotes || `${currentBooking.visitMode || 'Telehealth'} specialist consultation & digital Rx access.`,
        bookingDetails,
        status: isPmjay ? 'PM-JAY Cashless Approved' : 'Paid & Verified',
        createdAt: new Date().toISOString()
      };
      sendDualUpdateEmail({
        userEmail: payerEmail,
        subject: isPmjay
          ? `Ayushman PM-JAY Cashless Approved (${currentBooking.orderId}) — ${fallbackInvoiceNo}`
          : `Order Confirmed (${currentBooking.orderId}) — MedCo Receipt ${fallbackInvoiceNo} (₹${finalAmount})`,
        eventType: 'PAYMENT_VERIFIED',
        title: isPmjay ? 'Ayushman PM-JAY Cashless Claim Approved' : 'Official Payment Receipt & Order Confirmed',
        summary: isPmjay
          ? `PM-JAY cashless consultation (${billingMeta.pmjayCardId || 'Verified Card'}) confirmed for ${currentBooking.selectedDoctor}.`
          : `Paid ₹${finalAmount} via ${String(effectiveMethod).toUpperCase()} for ${currentBooking.selectedDoctor} on ${currentBooking.date} (${currentBooking.timeSlot}).`,
        receiptData: offlineReceipt
      });
    }

    if (!verified) {
      setPaymentProcessing(false);
      addToast('Payment HMAC signature verification failed.', 'error');
      return;
    }

    const fallbackPay = {
      ...(recordedPayment || {
        id: `PAYREC-${Date.now()}`,
        invoiceNo: fallbackInvoiceNo,
        orderId: currentBooking.orderId,
        paymentId: currentBooking.transactionId,
        signature: 'hmac_sandbox_verified',
        patientName: payerName,
        email: payerEmail,
        description: `${currentBooking.selectedDoctor} (${currentBooking.speciality})`,
        category: 'Consultation',
        amount: finalAmount,
        method: String(effectiveMethod).toUpperCase(),
        status: isPmjay ? 'PM-JAY Cashless Approved' : 'Paid',
        createdAt: new Date().toISOString()
      }),
      bookingId: currentBooking.id,
      bookingRef: `#MC-${currentBooking.id}`,
      bookingDetails,
      baseAmount,
      discountAmount,
      promoCode: billingMeta.promoCode || null,
      paymentDetail: billingMeta.paymentDetail || String(effectiveMethod).toUpperCase(),
      pmjayCardId: billingMeta.pmjayCardId || null,
      abhaNumber: billingMeta.abhaNumber || null,
      serviceNotes: billingMeta.serviceNotes || `${currentBooking.visitMode || 'Telehealth'} specialist consultation & digital Rx access.`,
      patientId: userSession?.id || payerEmail
    };
    setPayments((prev) => [fallbackPay, ...prev]);
    setLatestConfirmedOrder(fallbackPay);

    setAppointments((prev) => [currentBooking, ...prev]);
    setVisitTimeline((prev) => [
      {
        id: currentBooking.id,
        date: currentBooking.date,
        doctor: currentBooking.selectedDoctor,
        department: currentBooking.speciality,
        mode: currentBooking.visitMode,
        summary: `Scheduled slot ${currentBooking.timeSlot} (${currentBooking.patientName})`,
        status: 'Confirmed'
      },
      ...prev
    ]);
    try {
      const apptRes = await fetch(`${API_BASE}/api/appointments`, {
        method: 'POST',
        headers: {
          ...patientHeaders(),
          'Idempotency-Key': createIdempotencyKey(`appt-${currentBooking.orderId}`)
        },
        credentials: 'include',
        body: JSON.stringify({ ...currentBooking, ownerEmail: payerEmail })
      });
      if (!apptRes.ok) throw new Error('Backend offline');
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: payerEmail,
        subject: `MedCo Appointment Confirmed: ${currentBooking.selectedDoctor} on ${currentBooking.date}`,
        eventType: 'APPOINTMENT_CREATED',
        title: 'Appointment Confirmed',
        summary: `Consultation with ${currentBooking.selectedDoctor} (${currentBooking.speciality}) on ${currentBooking.date} (${currentBooking.timeSlot}) is confirmed.`
      });
    }
    setPaymentProcessing(false);
    addToast(`Order Confirmed (${fallbackPay.orderId}) • Receipt emailed to ${payerEmail} & ${OWNER_ADMIN_EMAIL}.`, 'success');
    navigateTo('confirmation');
  };

  const handleDirectCheckout = async ({ pkg, patientName, email, method, promoCode, discountAmount = 0, paymentDetail, pmjayCardId = null, abhaNumber = null }) => {
    setPaymentProcessing(true);
    let orderId = `MC-ORD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const paymentId = `pay_${Math.random().toString(36).slice(2, 12)}`;
    const isPmjay = String(method || '').toLowerCase() === 'pmjay';

    try {
      const orderRes = await fetch(`${API_BASE}/api/payments/create-order`, {
        method: 'POST',
        headers: {
          ...patientHeaders(),
          'Idempotency-Key': createIdempotencyKey(`pkgord-${pkg.id}`)
        },
        credentials: 'include',
        body: JSON.stringify({ amount: pkg.price, bookingMeta: { packageId: pkg.id, title: pkg.title, promoCode, pmjayClaim: isPmjay } })
      });
      const orderData = await orderRes.json();
      if (orderData?.order?.orderId) orderId = orderData.order.orderId;

      const verifyRes = await fetch(`${API_BASE}/api/payments/verify`, {
        method: 'POST',
        headers: {
          ...patientHeaders(),
          'Idempotency-Key': createIdempotencyKey(`pkgver-${orderId}`)
        },
        credentials: 'include',
        body: JSON.stringify({
          orderId,
          paymentId,
          sandboxAutoSign: true,
          amount: pkg.price,
          baseAmount: Number(pkg.basePrice) || Number(pkg.price),
          discountAmount: Number(discountAmount) || 0,
          promoCode: promoCode || null,
          paymentDetail: paymentDetail || String(method || 'upi').toUpperCase(),
          serviceNotes: pkg.desc || '',
          description: `${pkg.title}${promoCode ? ` (${promoCode})` : ''}`,
          category: pkg.category,
          method,
          pmjayCardId,
          abhaNumber,
          patientName,
          email
        })
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || !verifyData?.verified) {
        setPaymentProcessing(false);
        addToast(verifyData?.error || 'Payment verification failed.', 'error');
        return;
      }
      if (verifyData.payment) {
        const enrichedPay = {
          ...verifyData.payment,
          baseAmount: Number(pkg.basePrice) || Number(pkg.price),
          discountAmount: Number(discountAmount) || 0,
          promoCode: promoCode || null,
          paymentDetail: paymentDetail || verifyData.payment.method,
          pmjayCardId,
          abhaNumber,
          serviceNotes: pkg.desc || '',
          patientId: userSession?.id || email
        };
        setPayments((prev) => [enrichedPay, ...prev]);
        setLatestConfirmedOrder(enrichedPay);
        addToast(`Order Confirmed (${enrichedPay.orderId}) • Receipt emailed to ${email} & ${OWNER_ADMIN_EMAIL}.`, 'success');
      }
    } catch (err) {
      const localPay = {
        id: `PAYREC-${Date.now()}`,
        invoiceNo: `INV-MC-${Math.floor(100000 + Math.random() * 900000)}`,
        orderId,
        paymentId,
        signature: 'hmac_sandbox_verified',
        patientName,
        email,
        description: `${pkg.title}${promoCode ? ` (${promoCode})` : ''}`,
        category: pkg.category,
        amount: pkg.price,
        baseAmount: Number(pkg.basePrice) || Number(pkg.price),
        discountAmount: Number(discountAmount) || 0,
        promoCode: promoCode || null,
        method: String(method || 'upi').toUpperCase(),
        paymentDetail: paymentDetail || String(method || 'upi').toUpperCase(),
        pmjayCardId,
        abhaNumber,
        serviceNotes: pkg.desc || '',
        patientId: userSession?.id || email,
        status: isPmjay ? 'PM-JAY Cashless Approved' : 'Paid',
        createdAt: new Date().toISOString()
      };
      setPayments((prev) => [localPay, ...prev]);
      setLatestConfirmedOrder(localPay);
      sendDualUpdateEmail({
        userEmail: email,
        subject: `Order Confirmed (${orderId}) — MedCo Receipt ${localPay.invoiceNo} (₹${pkg.price})`,
        eventType: 'PAYMENT_VERIFIED',
        title: isPmjay ? 'Ayushman PM-JAY Cashless Approved' : 'Official Payment Receipt & Order Confirmed',
        summary: `Paid ₹${pkg.price} for ${pkg.title} via ${String(method || 'upi').toUpperCase()}. Official PDF receipt attached.`,
        highlights: [
          { label: 'Order ID', value: orderId },
          { label: 'Invoice No', value: localPay.invoiceNo },
          { label: 'Amount', value: `₹${pkg.price}` }
        ],
        receiptData: localPay
      });
      addToast(`Order Confirmed (${orderId}) • Receipt logged for ${email} & ${OWNER_ADMIN_EMAIL}.`, 'success');
    } finally {
      setPaymentProcessing(false);
    }
  };

  const handleCancelAppointment = async (id) => {
    const previousSnapshot = appointments;
    const targetAppt = appointments.find((a) => String(a.id) === String(id));
    setAppointments((prev) => prev.map((a) => (String(a.id) === String(id) ? { ...a, status: 'Cancelled' } : a)));
    try {
      const res = await fetch(`${API_BASE}/api/appointments/${id}`, {
        method: 'PATCH',
        headers: patientHeaders(),
        credentials: 'include',
        body: JSON.stringify({ status: 'Cancelled' })
      });
      if (!res.ok) {
        if (res.status >= 400 && res.status < 500) {
          setAppointments(previousSnapshot);
          const errData = await res.json().catch(() => ({}));
          addToast(errData.error || 'Unable to cancel appointment — reverted.', 'error');
          return;
        }
        throw new Error('Backend offline');
      }
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: targetAppt?.ownerEmail || sessionIdentifier,
        subject: `MedCo Appointment Cancelled (#${id})`,
        eventType: 'APPOINTMENT_UPDATED',
        title: 'Appointment Cancelled',
        summary: `Appointment with ${targetAppt?.selectedDoctor || 'Doctor'} on ${targetAppt?.date || ''} has been cancelled.`
      });
    }
    addToast('Appointment cancelled and time slot released.', 'warning');
  };

  const handleRescheduleAppointment = async (id, date, timeSlot) => {
    const previousSnapshot = appointments;
    const targetAppt = appointments.find((a) => String(a.id) === String(id));
    setAppointments((prev) => prev.map((a) => (String(a.id) === String(id) ? { ...a, date, timeSlot, status: 'Rescheduled' } : a)));
    try {
      const res = await fetch(`${API_BASE}/api/appointments/${id}`, {
        method: 'PATCH',
        headers: patientHeaders(),
        credentials: 'include',
        body: JSON.stringify({ date, timeSlot, status: 'Rescheduled' })
      });
      if (!res.ok) {
        if (res.status >= 400 && res.status < 500) {
          setAppointments(previousSnapshot);
          const errData = await res.json().catch(() => ({}));
          addToast(errData.error || 'Slot conflict or unauthorized — schedule reverted.', 'error');
          return;
        }
        throw new Error('Backend offline');
      }
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: targetAppt?.ownerEmail || sessionIdentifier,
        subject: `MedCo Appointment Rescheduled to ${date}`,
        eventType: 'APPOINTMENT_UPDATED',
        title: 'Appointment Rescheduled',
        summary: `Rescheduled ${targetAppt?.selectedDoctor || 'consultation'} to ${date} (${timeSlot}).`
      });
    }
    addToast(`Appointment rescheduled to ${date} (${timeSlot}).`, 'success');
  };

  const handleCompleteAppointment = async (id) => {
    const targetAppt = appointments.find((a) => String(a.id) === String(id));
    setAppointments((prev) => prev.map((a) => (String(a.id) === String(id) ? { ...a, status: 'Completed' } : a)));
    try {
      const res = await fetch(`${API_BASE}/api/appointments/${id}`, {
        method: 'PATCH',
        headers: docHeaders(),
        credentials: 'include',
        body: JSON.stringify({ status: 'Completed' })
      });
      if (!res.ok) throw new Error('Backend offline');
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: targetAppt?.ownerEmail || sessionIdentifier,
        subject: `MedCo Consultation Completed (#${id})`,
        eventType: 'APPOINTMENT_UPDATED',
        title: 'Consultation Completed',
        summary: `Consultation with ${targetAppt?.selectedDoctor || 'Practitioner'} marked completed.`
      });
    }
    addToast('Consultation marked completed.', 'success');
  };

  const handleSaveProfile = async (patch) => {
    const updated = { ...profile, ...patch, ownerId: sessionIdentifier || profile?.ownerId || 'patient@medco.in' };
    setProfile(updated);
    try {
      const res = await fetch(`${API_BASE}/api/profile`, {
        method: 'PUT',
        headers: patientHeaders(),
        credentials: 'include',
        body: JSON.stringify(updated)
      });
      if (!res.ok) throw new Error('Backend offline');
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: updated.ownerId,
        subject: `MedCo Profile & Clinical Details Updated (${updated.name || updated.ownerId})`,
        eventType: 'PROFILE_UPDATED',
        title: 'Clinical Profile Updated',
        summary: `Updated allergies (${(updated.allergies || []).join(', ') || 'None'}), ABHA (${updated.abhaNumber || 'Not linked'}), and PM-JAY (${updated.pmjayBeneficiaryId || 'Not linked'}).`
      });
    }
    addToast('Clinical profile & allergies saved.', 'success');
  };

  const handleUpdateThresholds = async (newThresholds) => {
    setProfile((prev) => ({ ...prev, thresholds: newThresholds }));
    try {
      const res = await fetch(`${API_BASE}/api/doctor/thresholds`, {
        method: 'PUT',
        headers: docHeaders(),
        credentials: 'include',
        body: JSON.stringify({ ownerId: profile?.ownerId || 'patient@medco.in', thresholds: newThresholds })
      });
      if (!res.ok) throw new Error('Backend offline');
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: profile?.ownerId,
        subject: `MedCo Vitals Safety Limits Updated`,
        eventType: 'THRESHOLDS_UPDATED',
        title: 'Clinical Thresholds Updated',
        summary: `Updated BP limit ${newThresholds.sysHigh}/${newThresholds.diaHigh} mmHg & HR ${newThresholds.hrHigh} bpm.`
      });
    }
    addToast(`Personalized thresholds updated (BP ${newThresholds.sysHigh}/${newThresholds.diaHigh} mmHg, HR ${newThresholds.hrHigh} bpm).`, 'success');
  };

  const handleToggleDose = async (doseKey, taken) => {
    const prevSnapshot = adherenceMap;
    setAdherenceMap((prev) => ({ ...prev, [doseKey]: taken }));
    try {
      const res = await fetch(`${API_BASE}/api/prescriptions/adherence`, {
        method: 'POST',
        headers: patientHeaders(),
        credentials: 'include',
        body: JSON.stringify({ ownerId: sessionIdentifier || 'patient@medco.in', doseKey, taken })
      });
      if (!res.ok && res.status >= 400 && res.status < 500) {
        setAdherenceMap(prevSnapshot);
      }
    } catch (err) {
      // Local saved
    }
  };

  // Multi-Turn Step-by-Step AI Personal Nurse Submit
  const sendAiMessage = async (textToSend) => {
    const userText = (textToSend ?? aiInput).trim();
    if (!userText) return;

    setAiChat((prev) => [...prev, { sender: 'user', text: userText }]);
    if (!textToSend) setAiInput('');

    if (!pendingSymptom) {
      const followUpQuestion = getFollowUpQuestion(userText, vitals);
      if (followUpQuestion) {
        setPendingSymptom(userText);
        setAiChat((prev) => [
          ...prev,
          {
            sender: 'ai',
            text: followUpQuestion,
            followUpChips: FOLLOW_UP_QUICK_REPLIES
          }
        ]);
        return;
      }
    }

    const combinedQuery = pendingSymptom ? `${pendingSymptom} — Follow-up details: ${userText}` : userText;
    setPendingSymptom(null);
    setAiLoading(true);

    const hasTelemetry = watchStatus.connected || watchStatus.disconnectedNotice || watchStatus.source === 'webhook';
    const localAnalysis = analyzeSymptomsLocally(combinedQuery, hasTelemetry ? vitals : null, profile?.allergies || []);

    try {
      const res = await fetch(`${API_BASE}/api/assistant/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: combinedQuery,
          history: aiChat.slice(-6),
          vitals: hasTelemetry ? vitals : null
        })
      });
      const data = await res.json();
      const backendDept = data?.metadata?.recommended_specialty
        ? normalizeDepartment(data.metadata.recommended_specialty)
        : localAnalysis.department;

      const replyText = data.reply || data.response || 'Personal Nurse Assessment:';
      const showStructured = data.success && !data?.metadata?.fallback_triggered;

      setAiChat((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: replyText,
          structured: showStructured ? localAnalysis.structured : null,
          vitalsNote: localAnalysis.vitalsNote,
          department: data?.metadata?.fallback_reason === 'out_of_scope' ? null : backendDept,
          isEmergency: Boolean(data?.metadata?.is_emergency || localAnalysis.isEmergency)
        }
      ]);
      sendDualUpdateEmail({
        userEmail: sessionIdentifier,
        subject: `MedCo Personal Nurse Triage Summary — ${backendDept || 'Clinical Guidance'}`,
        eventType: 'AI_TRIAGE_SUMMARY',
        title: 'AI Personal Nurse Consultation Summary',
        summary: `Symptoms reviewed: "${combinedQuery}". Recommended department: ${backendDept || 'General Physician'}.`,
        highlights: [
          { label: 'Recommended Specialist', value: backendDept || 'General Physician' },
          { label: 'Allergies Checked', value: (profile?.allergies || []).join(', ') || 'None' }
        ]
      });
    } catch (err) {
      setAiChat((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: localAnalysis.isEmergency
            ? 'Urgent symptoms detected. Please seek immediate medical attention or call 112 / 108.'
            : 'Personal Nurse Clinical Triage (Smartwatch & Allergy-Aware Assessment):',
          structured: localAnalysis.structured,
          vitalsNote: localAnalysis.vitalsNote,
          department: localAnalysis.department,
          isEmergency: localAnalysis.isEmergency
        }
      ]);
      sendDualUpdateEmail({
        userEmail: sessionIdentifier,
        subject: `MedCo Personal Nurse Triage Summary — ${localAnalysis.department}`,
        eventType: 'AI_TRIAGE_SUMMARY',
        title: 'AI Personal Nurse Consultation Summary',
        summary: `Symptoms reviewed: "${combinedQuery}". Recommended department: ${localAnalysis.department}.`,
        highlights: [
          { label: 'Recommended Specialist', value: localAnalysis.department },
          { label: 'Allergies Checked', value: (profile?.allergies || []).join(', ') || 'None' }
        ]
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiSubmit = (e) => {
    e.preventDefault();
    sendAiMessage();
  };

  const handleReportUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadedFileName(file.name);

    let textContent = '';
    let base64Data = '';

    if (file.type.startsWith('text/') || file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
      try {
        textContent = await file.text();
      } catch (err) {
        textContent = '';
      }
    } else if (typeof FileReader !== 'undefined') {
      base64Data = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
    }

    let summary = 'Report bytes scanned cleanly. Share this report during your specialist visit.';
    let biomarkers = [];
    let dept = 'General Physician';
    try {
      const res = await fetch(`${API_BASE}/api/reports/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, textContent: textContent.slice(0, 6000), base64Data: base64Data.slice(0, 120000) })
      });
      const data = await res.json();
      if (data?.success && data.analysis) {
        summary = data.analysis.summary;
        biomarkers = data.analysis.biomarkers || [];
        dept = normalizeDepartment(data.analysis.recommended_specialty);
      }
    } catch (err) {
      // Fallback summary
    }

    const markerLines = biomarkers.length > 0
      ? `\n\nExtracted Markers:\n${biomarkers.map((b) => `• ${b.name}: ${b.value} (${b.status})`).join('\n')}`
      : '';

    const hasTelemetry = watchStatus.connected || watchStatus.disconnectedNotice || watchStatus.source === 'webhook';
    setAiChat((prev) => [
      ...prev,
      { sender: 'user', text: `Uploaded lab report: ${file.name}` },
      {
        sender: 'ai',
        text: `Lab Report Analysis (${file.name}):\n\n${summary}${markerLines}`,
        vitalsNote: hasTelemetry ? `Smartwatch Cross-Check: BP ${vitals.systolic}/${vitals.diastolic} mmHg • HR ${vitals.heartRate} bpm` : null,
        department: dept
      }
    ]);
    sendDualUpdateEmail({
      userEmail: sessionIdentifier,
      subject: `MedCo Lab Report Analyzed: ${file.name}`,
      eventType: 'LAB_REPORT_ANALYZED',
      title: `Lab Report Summary (${file.name})`,
      summary,
      highlights: [
        { label: 'Report File', value: file.name },
        { label: 'Recommended Specialist', value: dept },
        { label: 'Markers Found', value: String(biomarkers.length) }
      ]
    });
    addToast(`Analyzed uploaded report: ${file.name}`, 'success');
  };

  // Doctor Portal Actions (JWT authenticated)
  const docHeaders = () => ({
    'Content-Type': 'application/json',
    ...(doctorAuth?.token ? { Authorization: `Bearer ${doctorAuth.token}` } : {})
  });

  const handleToggleDoctorAvailability = async () => {
    const next = !doctorAvailable;
    setDoctorAvailable(next);
    try {
      await fetch(`${API_BASE}/api/doctor/status`, {
        method: 'POST',
        headers: docHeaders(),
        credentials: 'include',
        body: JSON.stringify({ available: next })
      });
    } catch (err) {
      // Local state updated
    }
    addToast(`Doctor duty status set to ${next ? 'Available' : 'Off-Duty'}.`, 'success');
  };

  const handleRequestRefill = async (rx) => {
    const medNames = rx.medications.map((m) => m.name).join(', ');
    const newReq = {
      id: 'REF-' + Date.now(),
      rxId: rx.rxId,
      patientName: rx.patientName,
      medication: medNames,
      status: 'Pending',
      requestedAt: new Date().toISOString()
    };
    setRefillRequests((prev) => [newReq, ...prev]);
    try {
      const res = await fetch(`${API_BASE}/api/prescriptions/refill`, {
        method: 'POST',
        headers: patientHeaders(),
        credentials: 'include',
        body: JSON.stringify({ rxId: rx.rxId, patientName: rx.patientName, medication: medNames, email: sessionIdentifier })
      });
      if (!res.ok) throw new Error('Backend offline');
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: sessionIdentifier,
        subject: `MedCo Refill Request Received (${rx.rxId})`,
        eventType: 'REFILL_REQUESTED',
        title: 'Medication Refill Request Submitted',
        summary: `Refill requested for ${medNames} (${rx.rxId}).`
      });
    }
    addToast(`Refill alert sent to Doctor Portal & emailed to ${sessionIdentifier || OWNER_ADMIN_EMAIL}.`, 'success');
  };

  const handleResolveRefill = async (reqId, nextStatus) => {
    const targetReq = refillRequests.find((r) => r.id === reqId);
    setRefillRequests((prev) => prev.map((r) => (r.id === reqId ? { ...r, status: nextStatus } : r)));
    try {
      const res = await fetch(`${API_BASE}/api/prescriptions/refill/${reqId}`, {
        method: 'PATCH',
        headers: docHeaders(),
        credentials: 'include',
        body: JSON.stringify({ status: nextStatus })
      });
      if (!res.ok) throw new Error('Backend offline');
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: targetReq?.email || sessionIdentifier,
        subject: `MedCo Refill Update: ${nextStatus} (${targetReq?.rxId || reqId})`,
        eventType: 'REFILL_UPDATED',
        title: `Prescription Refill ${nextStatus}`,
        summary: `Refill request ${reqId} (${targetReq?.medication || 'Medication'}) marked as ${nextStatus}.`
      });
    }
    addToast(`Refill request ${nextStatus.toLowerCase()}.`, nextStatus === 'Approved' ? 'success' : 'warning');
  };

  const handleIssuePrescription = async ({ patient, diagnosis, medications, notes }) => {
    const newRx = {
      rxId: 'RX-2026-' + Math.floor(1000 + Math.random() * 9000),
      date: new Date().toLocaleDateString('en-IN'),
      patientName: patient.name,
      age: patient.age,
      gender: patient.gender,
      doctorName: doctorAuth?.name || 'Dr. Sharma',
      specialty: 'General Physician',
      regId: doctorAuth?.regId || 'NMC-IND-48291',
      diagnosis,
      medications,
      notes,
      vitalsSnapshot: {
        bp: `${vitals.systolic}/${vitals.diastolic} mmHg`,
        hr: `${vitals.heartRate} bpm`,
        spo2: `${vitals.spo2}%`
      }
    };
    setPrescriptions((prev) => [newRx, ...prev]);
    try {
      const res = await fetch(`${API_BASE}/api/prescriptions`, {
        method: 'POST',
        headers: docHeaders(),
        credentials: 'include',
        body: JSON.stringify(newRx)
      });
      if (!res.ok) throw new Error('Backend offline');
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: sessionIdentifier,
        subject: `MedCo Digital Prescription Issued (${newRx.rxId})`,
        eventType: 'RX_ISSUED',
        title: `New Official Digital Prescription (${newRx.rxId})`,
        summary: `Issued for ${patient.name} — Diagnosis: ${diagnosis}. Medications: ${medications.map((m) => m.name).join(', ')}.`
      });
    }
    addToast(`Official Digital Rx (${newRx.rxId}) published to Patient Records!`, 'success');
  };

  const handleAddOrUpdatePatient = async (e) => {
    e.preventDefault();
    const nameRegex = /^[A-Za-z\s]+$/;
    if (!nameRegex.test(newPatient.name.trim())) {
      setDocNameError(true);
      return;
    }
    setDocNameError(false);

    if (editingPatientId !== null) {
      setConfirmUpdateModal(true);
    } else {
      const created = { id: Date.now(), ...newPatient, vitals: { ...vitals } };
      setPatients([...patients, created]);
      try {
        await fetch(`${API_BASE}/api/patients`, {
          method: 'POST',
          headers: docHeaders(),
          credentials: 'include',
          body: JSON.stringify(created)
        });
      } catch (err) {
        // Offline fallback
      }
      setAddPatientModal(false);
      setNewPatient({ name: '', age: '', gender: 'Male', issue: '', currentIssue: '', history: '' });
      addToast('New patient visit recorded.', 'success');
    }
  };

  const confirmUpdate = async () => {
    const updatedList = patients.map((p) => (p.id === editingPatientId ? { ...p, ...newPatient } : p));
    setPatients(updatedList);
    const updatedItem = updatedList.find((p) => p.id === editingPatientId);
    if (updatedItem) {
      try {
        await fetch(`${API_BASE}/api/patients`, {
          method: 'POST',
          headers: docHeaders(),
          credentials: 'include',
          body: JSON.stringify(updatedItem)
        });
      } catch (err) {
        // Offline fallback
      }
    }
    setConfirmUpdateModal(false);
    setAddPatientModal(false);
    setEditingPatientId(null);
    setNewPatient({ name: '', age: '', gender: 'Male', issue: '', currentIssue: '', history: '' });
    addToast('Patient clinical record updated.', 'success');
  };

  const handleEditPatient = (pat) => {
    setEditingPatientId(pat.id);
    setNewPatient({ name: pat.name, age: pat.age, gender: pat.gender, issue: pat.issue, currentIssue: pat.currentIssue, history: pat.history });
    setAddPatientModal(true);
  };

  const applyAuthenticatedUser = (userObj, token, welcomeMsg, isNewUser = false) => {
    const cleanEmail = String(userObj?.identifier || '').trim().toLowerCase();
    const isOwner = cleanEmail === OWNER_ADMIN_EMAIL;
    const resolvedRole = isOwner ? 'admin' : (userObj?.role === 'admin' ? 'patient' : (userObj?.role || selectedRole || 'patient'));

    const authenticatedUser = {
      id: userObj?.id || cleanEmail,
      name: userObj?.name || cleanEmail,
      identifier: cleanEmail,
      role: resolvedRole,
      isReturning: !isNewUser,
      provider: userObj?.provider || null,
      token: token || null
    };
    const queuedTarget = pendingAuthTarget;
    setAndPersistPendingTarget(null);
    recordUserActivity(true);
    setSessionWarningSecsLeft(null);
    setSessionRemainingSecs(effectiveTimeoutMin * 60);
    setUserSession(authenticatedUser);
    if (resolvedRole === 'doctor') {
      setDoctorAuth({
        name: authenticatedUser.name,
        email: cleanEmail,
        regId: userObj?.regId || 'NMC-IND-48291',
        token: token || null
      });
      navigateTo('doctor-portal', { bypassAuthCheck: true });
    } else if (isOwner) {
      setAdminAuth({
        id: authenticatedUser.id,
        name: authenticatedUser.name,
        email: cleanEmail,
        role: 'admin',
        token: token || null
      });
      navigateTo('admin', { bypassAuthCheck: true });
    } else if (queuedTarget?.view) {
      if (queuedTarget.paymentMethod) {
        setPaymentMethod(queuedTarget.paymentMethod);
      }
      navigateTo(queuedTarget.view, { bypassAuthCheck: true });
    }
    addToast(welcomeMsg || `Signed in as ${authenticatedUser.name}.`, 'success');
    setAuthModalOpen(false);
    setAuthPassword('');
    setOtpCode('');
    setOtpSent(false);
    setDevOtpHint('');
  };

  const isValidIdentifier = (val) => {
    const clean = String(val || '').trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || /^[6-9]\d{9}$/.test(clean);
  };

  const handleCheckEmailContinue = async (e) => {
    e?.preventDefault?.();
    setLoginError('');
    setIsFirstTimeNotice(false);
    const clean = authEmail.trim().toLowerCase();
    if (!isValidIdentifier(clean)) {
      setLoginError('Enter a valid email address or 10-digit mobile number.');
      return;
    }

    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/check-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean, identifier: clean })
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data?.error || 'Could not check account status.');
        return;
      }
      if (!data.exists) {
        setIsFirstTimeNotice(true);
        setAuthMethod('register');
        return;
      }
      if (data.has_password) {
        setAuthMethod('password');
        return;
      }
      await handleSendAuthOtp();
    } catch (err) {
      const check = checkIdentifierStandalone(clean);
      if (!check.exists) {
        setIsFirstTimeNotice(true);
        setAuthMethod('register');
      } else if (check.has_password) {
        setAuthMethod('password');
      } else {
        await handleSendAuthOtp();
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendAuthOtp = async () => {
    setLoginError('');
    const clean = authEmail.trim().toLowerCase();
    if (!isValidIdentifier(clean)) {
      setLoginError('Enter a valid email address or 10-digit mobile number.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: clean, email: clean })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setLoginError(data?.error || 'Could not dispatch OTP.');
        return;
      }
      setOtpIsNewUser(Boolean(data.is_new_user));
      setOtpSent(true);
      setAuthMethod('otp');
      if (data.emailDelivered) {
        setDevOtpHint(`6-digit OTP sent to ${clean}. Check your inbox (and Spam/Promotions).`);
      } else {
        setDevOtpHint(data.demoOtp ? `Fallback OTP (configure SMTP in .env for inbox delivery): ${data.demoOtp}` : `6-digit OTP sent to ${clean}.`);
      }
    } catch (err) {
      const localOtp = requestOtpStandalone(clean);
      setOtpIsNewUser(localOtp.is_new_user);
      setOtpSent(true);
      setAuthMethod('otp');

      const isEmailTarget = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
      let vercelSent = false;
      if (isEmailTarget) {
        logStandaloneEmail({
          to: clean,
          subject: `MedCo Login Verification OTP: ${localOtp.otp}`,
          eventType: 'OTP_REQUEST',
          summary: `Verification code dispatched to ${clean}`
        });
        try {
          const vRes = await fetch('/api/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userEmail: clean,
              subject: `MedCo Login Verification OTP: ${localOtp.otp}`,
              eventType: 'OTP_REQUEST',
              title: 'Your 6-Digit MedCo Verification Code',
              summary: 'Use the 6-digit one-time verification code below to sign in securely to your MedCo account.',
              otpCode: localOtp.otp,
              highlights: [
                { label: 'One-Time Code', value: localOtp.otp },
                { label: 'Account', value: clean },
                { label: 'Expires In', value: '5 minutes' }
              ]
            })
          });
          const vData = await vRes.json();
          vercelSent = Boolean(vRes.ok && vData?.smtpConfigured && Array.isArray(vData?.sent) && vData.sent.some((s) => s.status === 'sent'));
        } catch (e) {
          vercelSent = false;
        }
      }

      if (vercelSent) {
        setDevOtpHint(`6-digit OTP sent to ${clean}. Check your inbox (and Spam/Promotions).`);
      } else {
        setDevOtpHint(`SMTP not set on Vercel yet — Demo OTP: ${localOtp.otp} (set SMTP_USER & SMTP_PASS in Vercel Env Vars for live Gmail OTPs).`);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyAuthOtp = async (e) => {
    e.preventDefault();
    setLoginError('');
    const clean = authEmail.trim().toLowerCase();
    if (otpIsNewUser && !authName.trim()) {
      setLoginError('Please enter your full name to create your account.');
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setLoginError('Please enter the 6-digit OTP.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: authName.trim() || clean,
          identifier: clean,
          otp: otpCode.trim(),
          method: 'otp',
          role: selectedRole,
          ...(selectedRole === 'doctor' && practitionerCode.trim() ? { practitionerCode: practitionerCode.trim() } : {})
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setLoginError(data?.error || 'Invalid or expired OTP.');
        return;
      }
      applyAuthenticatedUser(
        { ...data.user, role: data.role || data.user?.role || selectedRole },
        data.token,
        `Signed in via OTP as ${data.user?.name || clean}.`,
        typeof data.is_new_user === 'boolean' ? data.is_new_user : otpIsNewUser
      );
    } catch (err) {
      const verified = verifyOtpStandalone({ identifier: clean, otp: otpCode.trim(), name: authName.trim(), role: selectedRole, practitionerCode: practitionerCode.trim() });
      if (!verified.ok) {
        setLoginError(verified.error);
        return;
      }
      applyAuthenticatedUser(verified.user, null, `Signed in as ${verified.user.name}.`, Boolean(verified.isNew));
      sendDualUpdateEmail({
        userEmail: clean,
        subject: `MedCo OTP Sign-In Alert (${verified.user.name})`,
        eventType: 'USER_LOGIN',
        title: 'Security Login Notification',
        summary: `${verified.user.name} (${clean}) signed in via OTP.`
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasswordAuthSignIn = async (e) => {
    e.preventDefault();
    setLoginError('');
    const clean = authEmail.trim().toLowerCase();
    if (!isValidIdentifier(clean)) {
      setLoginError('Enter a valid email address or 10-digit phone number.');
      return;
    }
    if (String(authPassword || '').length < 6) {
      setLoginError('Password must be at least 6 characters.');
      return;
    }

    setAuthLoading(true);
    const isDoctorLogin = selectedRole === 'doctor' || clean === 'doctor@medco.in';
    const endpoint = isDoctorLogin ? '/api/doctor/login' : '/api/auth/login';
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 7000) : null;
    try {
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        ...(controller ? { signal: controller.signal } : {}),
        body: JSON.stringify(
          isDoctorLogin
            ? { email: clean, password: authPassword }
            : { identifier: clean, password: authPassword, method: 'password', role: selectedRole }
        )
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        if (isDoctorLogin && clean === 'doctor@medco.in' && authPassword === 'MedCo@2026') {
          applyAuthenticatedUser(
            { id: 'doc-sharma', name: 'Dr. Sharma', identifier: 'doctor@medco.in', regId: 'NMC-IND-48291', role: 'doctor' },
            null,
            'Signed in as Dr. Sharma.',
            false
          );
          return;
        }
        setLoginError(data?.error || 'Invalid email/phone or password.');
        return;
      }
      const userObj = isDoctorLogin
        ? { id: data.doctor.id || data.doctor.email || 'doc-sharma', name: data.doctor.name, identifier: data.doctor.email, regId: data.doctor.regId, role: 'doctor' }
        : { ...data.user, role: data.role || data.user?.role || selectedRole || 'patient' };
      applyAuthenticatedUser(userObj, data.token, `Signed in as ${userObj.name}.`, false);
    } catch (err) {
      const localRes = loginPasswordStandalone({ identifier: clean, password: authPassword });
      if (!localRes.ok) {
        if (localRes.notFound && !isDoctorLogin) {
          setIsFirstTimeNotice(true);
          setAuthMethod('register');
        } else {
          setLoginError(localRes.error);
        }
        return;
      }
      const resolvedUser = isDoctorLogin ? { ...localRes.user, role: localRes.user.identifier === OWNER_ADMIN_EMAIL ? 'admin' : 'doctor', regId: localRes.user.regId || 'NMC-IND-48291' } : localRes.user;
      applyAuthenticatedUser(resolvedUser, null, `Signed in as ${resolvedUser.name}.`, false);
      sendDualUpdateEmail({
        userEmail: clean,
        subject: `MedCo Login Alert — Signed in as ${resolvedUser.name}`,
        eventType: 'USER_LOGIN',
        title: 'Security Login Notification',
        summary: `${resolvedUser.name} (${clean}) signed in cleanly.`
      });
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      setAuthLoading(false);
    }
  };

  const handleRegisterAuthAccount = async (e) => {
    e.preventDefault();
    setLoginError('');
    const cleanName = authName.trim();
    const cleanEmail = authEmail.trim().toLowerCase();
    if (!cleanName || !isValidIdentifier(cleanEmail) || String(authPassword || '').length < 6) {
      setLoginError('Fill in full name, valid email/phone, and password (min 6 chars).');
      return;
    }

    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: cleanName,
          identifier: cleanEmail,
          phone: authPhone.trim(),
          password: authPassword,
          role: selectedRole,
          ...(selectedRole === 'doctor' ? { practitionerCode: practitionerCode.trim() } : {})
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setLoginError(data?.error || 'Could not create account.');
        return;
      }
      applyAuthenticatedUser(
        { ...data.user, role: data.role || 'patient' },
        data.token,
        `Welcome ${cleanName}! Account created & signed in.`,
        true
      );
    } catch (err) {
      const localReg = registerStandalone({ name: cleanName, identifier: cleanEmail, password: authPassword, role: selectedRole, practitionerCode: practitionerCode.trim() });
      if (!localReg.ok) {
        setLoginError(localReg.error);
        return;
      }
      applyAuthenticatedUser(localReg.user, null, `Welcome ${cleanName}! Account created & signed in.`, true);
      sendDualUpdateEmail({
        userEmail: cleanEmail,
        subject: `Welcome to MedCo Healthcare, ${cleanName}!`,
        eventType: 'USER_REGISTER',
        title: 'Account Created Successfully',
        summary: `New MedCo account created for ${cleanName} (${cleanEmail}).`
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleAuthLogin = async () => {
    setLoginError('');
    const completeGoogleSignIn = async (name, email, googleAccessToken = null) => {
      setAuthLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            provider: 'Google',
            identifier: email,
            name,
            ...(googleAccessToken ? { googleAccessToken } : {}),
            role: selectedRole
          })
        });
        const data = await res.json();
        if (!res.ok || !data?.success) {
          setLoginError(data?.error || 'Google sign-in failed.');
          return;
        }
        applyAuthenticatedUser(
          { ...data.user, role: data.role || data.user?.role || selectedRole, provider: 'Google' },
          data.token,
          `Authenticated with Google as ${data.user?.name || name}.`,
          Boolean(data.is_new_user)
        );
      } catch (err) {
        const localSocial = socialLoginStandalone({ provider: 'Google', identifier: email, name, role: selectedRole });
        applyAuthenticatedUser(
          { ...localSocial.user, provider: 'Google' },
          null,
          `Authenticated with Google as ${localSocial.user.name}.`,
          Boolean(localSocial.isNew)
        );
        sendDualUpdateEmail({
          userEmail: email,
          subject: `MedCo Google Sign-In Alert (${localSocial.user.name})`,
          eventType: 'USER_LOGIN',
          title: 'Google Sign-In Notification',
          summary: `${localSocial.user.name} (${email}) authenticated via Google.`
        });
      } finally {
        setAuthLoading(false);
      }
    };

    const redirectToGoogleOAuthPage = () => {
      try {
        sessionStorage.setItem('medco_google_pending_role', selectedRole);
      } catch (e) {
        // Ignore storage errors
      }
      const nonce = Math.random().toString(36).slice(2);
      const redirectUri = window.location.origin;
      const authUrl =
        `https://accounts.google.com/o/oauth2/v2/auth` +
        `?client_id=${encodeURIComponent(GOOGLE_CLIENT_ID)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&response_type=token` +
        `&scope=${encodeURIComponent('openid email profile')}` +
        `&prompt=select_account` +
        `&state=${encodeURIComponent(`${selectedRole}:${nonce}`)}`;
      window.location.assign(authUrl);
    };

    if (GOOGLE_CLIENT_ID && typeof window !== 'undefined' && window.google?.accounts?.oauth2) {
      try {
        const client = window.google.accounts.oauth2.initTokenClient({
          client_id: GOOGLE_CLIENT_ID,
          scope: 'openid email profile',
          callback: async (tokenResp) => {
            if (tokenResp?.error || !tokenResp?.access_token) {
              setLoginError(tokenResp?.error_description || 'Google authorization was cancelled.');
              return;
            }
            try {
              const uRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${tokenResp.access_token}` }
              });
              const u = await uRes.json();
              if (!u?.email) throw new Error('Email permission not granted');
              await completeGoogleSignIn(u.name || u.email.split('@')[0], u.email, tokenResp.access_token);
            } catch (e) {
              setLoginError(`Could not retrieve Google profile: ${e?.message || 'network error'}`);
            }
          },
          error_callback: () => {
            // Popup blocked or Brave Shields restricted GSI script -> redirect cleanly to Google's sign-in page
            redirectToGoogleOAuthPage();
          }
        });
        client.requestAccessToken({ prompt: 'select_account' });
        return;
      } catch (err) {
        redirectToGoogleOAuthPage();
        return;
      }
    }

    redirectToGoogleOAuthPage();
  };

  const handleFillDemoAuth = () => {
    setLoginError('');
    if (selectedRole === 'doctor') {
      setAuthName('Dr. Sharma');
      setAuthEmail('doctor@medco.in');
      setAuthPassword('MedCo@2026');
    } else {
      setAuthName('Rahul Sharma');
      setAuthEmail('patient@medco.in');
      setAuthPassword('Patient@2026');
    }
    setAuthMethod('password');
  };

  const isOwnerAdmin = Boolean(
    (adminAuth?.email && adminAuth.email.toLowerCase() === OWNER_ADMIN_EMAIL) ||
    (sessionIdentifier && sessionIdentifier.toLowerCase() === OWNER_ADMIN_EMAIL)
  );

  // Guard protected clinical views & /admin route for unauthenticated / non-owner sessions
  useEffect(() => {
    if (!isAuthenticated && PROTECTED_FEATURE_LABELS[currentView]) {
      const blockedView = currentView;
      setAndPersistPendingTarget({ view: blockedView });
      setCurrentView('home');
      pushViewHistory('home');
      addToast(`Please sign in first to access ${PROTECTED_FEATURE_LABELS[blockedView]}.`, 'warning');
      openAuthModal('email');
    }
    if (adminAuth?.email && adminAuth.email.toLowerCase() !== OWNER_ADMIN_EMAIL) {
      setAdminAuth(null);
    }
    if (currentView === 'admin' && !isOwnerAdmin) {
      setCurrentView('home');
      pushViewHistory('home');
    }
  }, [currentView, isAuthenticated, isOwnerAdmin, adminAuth?.email, setAdminAuth, setAndPersistPendingTarget, addToast, openAuthModal]);

  // Hidden #admin-portal hash or Ctrl/Cmd+Shift+A shortcut for Owner Admin sign-in
  useEffect(() => {
    const checkHash = () => {
      const h = (window.location.hash || '').toLowerCase();
      if (h === '#admin-portal' || h === '#admin-login') {
        if (isOwnerAdmin) navigateTo('admin');
        else openAuthModal('email', 'admin');
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key || '').toLowerCase() === 'a') {
        e.preventDefault();
        if (isOwnerAdmin) navigateTo('admin');
        else openAuthModal('email', 'admin');
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', checkHash);
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  useDomAutoTranslate(lang, currentView, API_BASE);

  useEffect(() => {
    if (!profileMenuOpen && !notificationsOpen) return undefined;
    const handleOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(e.target)) {
        setNotificationsOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [profileMenuOpen, notificationsOpen]);

  // Owner Admin Actions (Locked to kumarishav1456@gmail.com only)
  const effectiveAdminToken = adminAuth?.token || (sessionIdentifier?.toLowerCase() === OWNER_ADMIN_EMAIL ? sessionToken : null);

  const loadAdminOverview = useCallback(async () => {
    setAdminLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/admin/overview`, {
        headers: effectiveAdminToken ? { Authorization: `Bearer ${effectiveAdminToken}` } : {},
        credentials: 'include'
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        setAdminOverview(data);
        return;
      }
    } catch (err) {
      // Standalone / static preview fallback
    } finally {
      setAdminLoading(false);
    }

    const standaloneEmails = listStandaloneEmails();
    const standaloneUsers = listStandaloneUsers();
    setAdminOverview({
      adminEmail: OWNER_ADMIN_EMAIL,
      smtpConfigured: false,
      stats: {
        totalUsers: standaloneUsers.length,
        totalPatients: patients.length,
        totalAppointments: appointments.length,
        totalPayments: payments.length,
        totalRevenueInr: payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
        totalEmails: standaloneEmails.length,
        pendingRefills: refillRequests.filter((r) => r.status === 'Pending').length
      },
      users: standaloneUsers,
      payments,
      appointments,
      prescriptions,
      refillRequests,
      emailLogs: standaloneEmails,
      auditLogs: []
    });
  }, [effectiveAdminToken, patients.length, appointments, payments, prescriptions, refillRequests]);

  useEffect(() => {
    const unlocked = adminAuth?.email?.toLowerCase() === OWNER_ADMIN_EMAIL || sessionIdentifier?.toLowerCase() === OWNER_ADMIN_EMAIL;
    if (currentView === 'admin' && unlocked) {
      loadAdminOverview();
    }
  }, [currentView, adminAuth?.email, sessionIdentifier, loadAdminOverview]);

  const handleAdminPasswordLogin = async (email, password) => {
    const clean = String(email || '').trim().toLowerCase();
    if (clean !== OWNER_ADMIN_EMAIL) {
      return `Restricted: Owner Admin Portal is locked to ${OWNER_ADMIN_EMAIL} only.`;
    }
    try {
      const res = await fetch(`${API_BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: clean, password })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        return data?.error || 'Invalid Owner Admin password.';
      }
      setAdminAuth({ ...data.admin, token: data.token });
      setUserSession({ id: data.admin.id, name: data.admin.name, identifier: clean, role: 'admin', token: data.token });
      addToast(`Owner Admin unlocked for ${clean}.`, 'success');
      return null;
    } catch (err) {
      const localRes = loginPasswordStandalone({ identifier: clean, password });
      if (!localRes.ok) return localRes.error;
      setAdminAuth({ id: localRes.user.id, name: localRes.user.name, email: clean, role: 'admin', token: null });
      setUserSession({ ...localRes.user, token: null });
      logStandaloneEmail({ to: clean, subject: 'MedCo Owner Admin Portal Accessed', eventType: 'ADMIN_LOGIN' });
      addToast(`Owner Admin unlocked (standalone) for ${clean}.`, 'success');
      return null;
    }
  };

  const handleSendAdminEmailBroadcast = async ({ recipient, subject, message }) => {
    try {
      const res = await fetch(`${API_BASE}/api/admin/email/broadcast`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveAdminToken ? { Authorization: `Bearer ${effectiveAdminToken}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify({ recipient, subject, message })
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        addToast(`Dispatched email update to ${data.sentCount} recipient(s).`, 'success');
        await loadAdminOverview();
        return;
      }
      addToast(data?.error || 'Could not send broadcast.', 'error');
    } catch (err) {
      logStandaloneEmail({ to: recipient === 'all' ? OWNER_ADMIN_EMAIL : recipient, subject, eventType: 'ADMIN_UPDATE' });
      addToast('Email logged in Outbox (connect SMTP_PASS on backend for live Gmail delivery).', 'warning');
      await loadAdminOverview();
    }
  };

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    const cleanName = String(contactForm.name || '').trim();
    const cleanEmail = String(contactForm.email || '').trim().toLowerCase();
    const cleanMessage = String(contactForm.message || '').trim();
    if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !cleanMessage) {
      addToast('Please fill in your name, valid email address, and message.', 'error');
      return;
    }
    setContactSending(true);
    let ticketId = `INQ-${Date.now().toString().slice(-6)}`;
    try {
      const res = await fetch(`${API_BASE}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: contactForm.phone.trim(),
          topic: contactForm.topic,
          message: cleanMessage
        })
      });
      const data = await res.json();
      if (res.ok && data?.ticketId) {
        ticketId = data.ticketId;
      } else {
        throw new Error('Backend offline');
      }
    } catch (err) {
      sendDualUpdateEmail({
        userEmail: cleanEmail,
        subject: `MedCo Get in Touch (${ticketId}) — ${contactForm.topic}`,
        eventType: 'GET_IN_TOUCH',
        title: `Support Inquiry Received (${ticketId})`,
        summary: `Message from ${cleanName} (${cleanEmail}${contactForm.phone ? `, ${contactForm.phone}` : ''}): "${cleanMessage}"`,
        highlights: [
          { label: 'Ticket ID', value: ticketId },
          { label: 'Topic', value: contactForm.topic },
          { label: 'Name', value: cleanName },
          { label: 'Email', value: cleanEmail }
        ]
      });
    } finally {
      setContactSending(false);
    }
    setContactTicket({ ticketId, email: cleanEmail, topic: contactForm.topic });
    setContactForm({ name: '', email: '', phone: '', topic: 'General Support & Consultation', message: '' });
    addToast(`Message sent (${ticketId}) • Confirmation emailed to you & ${OWNER_ADMIN_EMAIL}.`, 'success');
  };

  const handleLogout = useCallback((toastMsg = 'Logged out cleanly.') => {
    fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include'
    }).catch(() => {});
    try {
      localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
    } catch (err) {
      // Ignore storage errors
    }
    const previousUser = sessionIdentifier;
    const isTimeout = String(toastMsg || '').toLowerCase().includes('timed out');
    if (previousUser) {
      sendDualUpdateEmail({
        userEmail: previousUser,
        subject: isTimeout ? 'MedCo Security Notice — Session Timed Out' : 'MedCo Security Notice — Signed Out',
        eventType: isTimeout ? 'SESSION_TIMEOUT' : 'USER_LOGOUT',
        title: isTimeout ? 'Automatic Inactivity Session Lock' : 'Signed Out of MedCo',
        summary: isTimeout
          ? `Your MedCo session for ${previousUser} was automatically locked after inactivity for clinical privacy.`
          : `You signed out cleanly from ${previousUser}.`,
        highlights: [
          { label: 'Account', value: previousUser },
          { label: 'Time', value: new Date().toLocaleString('en-IN') }
        ]
      });
    }
    sessionWarningActiveRef.current = false;
    setSessionWarningSecsLeft(null);
    if (doctorAuth?.email && sessionIdentifier && doctorAuth.email.toLowerCase() === sessionIdentifier.toLowerCase()) {
      setDoctorAuth(null);
    }
    setAdminAuth(null);
    setUserSession(null);
    setAndPersistPendingTarget(null);
    setCurrentView('home');
    pushViewHistory('home');
    addToast(toastMsg, 'warning');
  }, [doctorAuth?.email, sessionIdentifier, setDoctorAuth, setAdminAuth, setUserSession, setAndPersistPendingTarget, addToast, sendDualUpdateEmail]);

  const handleStaySignedIn = useCallback(async () => {
    recordUserActivity(true);
    sessionWarningActiveRef.current = false;
    setSessionWarningSecsLeft(null);
    setSessionRemainingSecs(effectiveTimeoutMin * 60);
    const activeToken = sessionToken || doctorAuth?.token || adminAuth?.token;
    if (activeToken) {
      try {
        const res = await fetch(`${API_BASE}/api/auth/refresh`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeToken}` },
          credentials: 'include'
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.token) {
            setUserSession((prev) => (prev && typeof prev === 'object' ? { ...prev, token: data.token } : prev));
          }
        }
      } catch (err) {
        // Offline / standalone refresh succeeds locally
      }
    }
    addToast(`Session extended (${effectiveTimeoutMin} min auto-lock reset).`, 'success');
  }, [recordUserActivity, effectiveTimeoutMin, sessionToken, doctorAuth?.token, adminAuth?.token, setUserSession, addToast]);

  // Clinical Inactivity Session Timeout Watchdog
  useEffect(() => {
    sessionWarningActiveRef.current = sessionWarningSecsLeft !== null;
  }, [sessionWarningSecsLeft]);

  useEffect(() => {
    if (!isAuthenticated) {
      sessionWarningActiveRef.current = false;
      setSessionWarningSecsLeft(null);
      return undefined;
    }

    const totalMs = effectiveTimeoutMin * 60 * 1000;
    try {
      const savedTs = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY));
      if (savedTs && Number.isFinite(savedTs)) {
        lastActivityRef.current = savedTs;
      } else {
        recordUserActivity(true);
      }
    } catch (e) {
      recordUserActivity(true);
    }

    let timer = null;
    const evaluateSessionTimeout = () => {
      if (activeVideoSession) {
        recordUserActivity(true);
        setSessionWarningSecsLeft(null);
        setSessionRemainingSecs(effectiveTimeoutMin * 60);
        return;
      }
      const elapsed = Date.now() - lastActivityRef.current;
      const secsLeft = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
      setSessionRemainingSecs(secsLeft);

      if (secsLeft <= 0) {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        handleLogout('Session timed out due to inactivity. Please sign in again.');
      } else if (secsLeft <= SESSION_WARNING_SECONDS) {
        sessionWarningActiveRef.current = true;
        setSessionWarningSecsLeft(secsLeft);
      } else if (sessionWarningActiveRef.current) {
        sessionWarningActiveRef.current = false;
        setSessionWarningSecsLeft(null);
      }
    };

    const onActivity = () => {
      if (!sessionWarningActiveRef.current) {
        recordUserActivity(false);
      }
    };

    const onVisibilityOrStorage = (e) => {
      if (e?.type === 'storage' && e.key === LAST_ACTIVITY_STORAGE_KEY && e.newValue) {
        const syncedTs = Number(e.newValue);
        if (Number.isFinite(syncedTs)) {
          lastActivityRef.current = syncedTs;
        }
      }
      evaluateSessionTimeout();
    };

    evaluateSessionTimeout();
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    events.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true }));
    window.addEventListener('storage', onVisibilityOrStorage);
    document.addEventListener('visibilitychange', onVisibilityOrStorage);
    timer = setInterval(evaluateSessionTimeout, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, onActivity));
      window.removeEventListener('storage', onVisibilityOrStorage);
      document.removeEventListener('visibilitychange', onVisibilityOrStorage);
      if (timer) clearInterval(timer);
    };
  }, [isAuthenticated, effectiveTimeoutMin, activeVideoSession, recordUserActivity, handleLogout]);

  const hasHeroTelemetry = watchStatus.connected || watchStatus.disconnectedNotice || watchStatus.source === 'webhook';
  const heroAlert = hasHeroTelemetry ? evaluateVitalsAlert(vitals, profile?.thresholds) : { isAbnormal: false, reasons: [], severity: 'normal', recommendedDept: null };
  const heroInsights = computeWearableInsights(vitals);
  const pendingAlertsCount =
    refillRequests.filter((r) => r.status === 'Pending').length +
    activeCallRooms.length +
    (heroAlert.isAbnormal ? 1 : 0);

  return (
    <div className="medco-container" data-theme={theme}>
      <header className="medco-header">
        <div className="medco-nav-content">
          <a className="medco-logo-box" href="/" onClick={(e) => { e.preventDefault(); navigateTo('home'); }}>
            <div className="medco-logo-icon">
              <StethoscopeIcon size={19} />
            </div>
            <span>MedCo</span>
          </a>

          <button
            type="button"
            className="medco-mobile-menu-btn"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((o) => !o)}
          >
            <MenuIcon size={16} />
            <span>{mobileNavOpen ? 'Close' : 'Menu'}</span>
          </button>

          <nav className={`medco-nav-links ${mobileNavOpen ? 'open' : ''}`} aria-label="Main navigation">
            <button className={`medco-nav-pill ${currentView === 'home' ? 'active' : ''}`} onClick={() => navigateTo('home')}>
              Home
            </button>
            <button className={`medco-nav-pill ${currentView === 'vitals' ? 'active' : ''}`} onClick={() => navigateTo('vitals')}>
              <WatchIcon size={14} /> Vitals &amp; Watch
            </button>
            <button className={`medco-nav-pill ${currentView === 'ai-assistant' ? 'active' : ''}`} onClick={() => navigateTo('ai-assistant')}>
              <SparklesIcon size={14} /> Personal Nurse AI
            </button>
            <button className={`medco-nav-pill ${currentView === 'book-appointment' ? 'active' : ''}`} onClick={() => navigateTo('book-appointment')}>
              <CalendarIcon size={14} /> Book Appointment
            </button>
            <button className={`medco-nav-pill ${currentView === 'payments' || currentView === 'payment' ? 'active' : ''}`} onClick={() => navigateTo('payments')}>
              <CreditCardIcon size={14} /> Billing &amp; Pay
            </button>
            <button className={`medco-nav-pill ${currentView === 'prescriptions' ? 'active' : ''}`} onClick={() => navigateTo('prescriptions')}>
              <FileRxIcon size={14} /> My Records &amp; Rx
            </button>
            <button className={`medco-nav-pill ${currentView === 'ayushman' ? 'active' : ''}`} onClick={() => navigateTo('ayushman')}>
              <picture>
                <source srcSet="/images/ayushman-logo.webp" type="image/webp" />
                <img src="/images/ayushman-logo.png" alt="" width={14} height={14} loading="lazy" decoding="async" style={{ width: '14px', height: '14px', objectFit: 'contain', borderRadius: '2px' }} />
              </picture>{' '}Ayushman Bharat
            </button>
            {doctorAuth && (
              <button className={`medco-nav-pill ${currentView === 'doctor-portal' ? 'active' : ''}`} onClick={() => navigateTo('doctor-portal')}>
                <ShieldIcon size={14} /> Doctor Portal
              </button>
            )}
            {isOwnerAdmin && (
              <button className={`medco-nav-pill ${currentView === 'admin' ? 'active' : ''}`} onClick={() => navigateTo('admin')}>
                <LockIcon size={14} /> Admin
              </button>
            )}
          </nav>

          <div className="medco-btn-group">
            <div className="medco-user-menu-wrap" ref={notificationsRef}>
              <button
                type="button"
                className="medco-theme-btn"
                title="Clinical Notifications & Updates"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((o) => !o)}
              >
                <BellIcon size={15} />
                {pendingAlertsCount > 0 && (
                  <span style={{ background: '#ef4444', color: '#fff', borderRadius: '9999px', padding: '1px 6px', fontSize: '10px', fontWeight: 700 }}>
                    {pendingAlertsCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="medco-notif-popover" role="region" aria-label="Notification Center">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)', marginBottom: '6px' }}>
                    <strong style={{ fontSize: '13px', color: 'var(--text-heading)' }}>Clinical Notification Center</strong>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>{pendingAlertsCount} active</span>
                  </div>
                  <div style={{ display: 'grid', gap: '6px', maxHeight: '260px', overflowY: 'auto' }}>
                    {heroAlert.isAbnormal && (
                      <button
                        type="button"
                        className="medco-user-menu-item"
                        style={{ background: 'var(--bg-red-soft)' }}
                        onClick={() => { setNotificationsOpen(false); navigateTo('vitals'); }}
                      >
                        <AlertIcon size={14} /> Smartwatch Alert: Check Live BP/HR
                      </button>
                    )}
                    {refillRequests.filter((r) => r.status === 'Pending').map((req) => (
                      <button
                        key={req.id}
                        type="button"
                        className="medco-user-menu-item"
                        onClick={() => { setNotificationsOpen(false); navigateTo(doctorAuth ? 'doctor-portal' : 'prescriptions'); }}
                      >
                        <FileRxIcon size={14} /> Pending Refill: {req.rxId} ({req.medication})
                      </button>
                    ))}
                    {payments.slice(0, 2).map((pay) => (
                      <button
                        key={pay.id || pay.paymentId}
                        type="button"
                        className="medco-user-menu-item"
                        onClick={() => { setNotificationsOpen(false); navigateTo('payments'); }}
                      >
                        <CreditCardIcon size={14} /> Receipt {pay.invoiceNo} • ₹{pay.amount} ({pay.method})
                      </button>
                    ))}
                    <button
                      type="button"
                      className="medco-user-menu-item"
                      onClick={() => { setNotificationsOpen(false); navigateTo('ayushman'); }}
                    >
                      <ShieldIcon size={14} /> Ayushman PM-JAY ₹5L Cashless Ready
                    </button>
                  </div>
                </div>
              )}
            </div>

            <label className="medco-lang-pill" title="View Website in Other Languages">
              <GlobeIcon size={14} />
              <select
                aria-label="Select Language"
                data-no-translate="true"
                className="medco-lang-select"
                value={lang}
                onChange={(e) => setLang(e.target.value)}
              >
                {MEDCO_LANGUAGES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.native}
                  </option>
                ))}
              </select>
            </label>

            <button
              className="medco-theme-btn"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              title={`Toggle Light / Dark Mode (${backendOnline ? 'Cloud Live' : 'Standalone'})`}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <MoonIcon size={14} /> : <SunIcon size={14} />}
              <span className="medco-theme-label">{theme === 'light' ? 'Dark' : 'Light'}</span>
            </button>

            {userSession ? (
              <>
                <div className="medco-user-menu-wrap" ref={profileMenuRef}>
                  <button
                    type="button"
                    className="medco-user-pill-btn"
                    aria-haspopup="menu"
                    aria-expanded={profileMenuOpen}
                    title={sessionIdentifier || sessionDisplayName}
                    onClick={() => setProfileMenuOpen((o) => !o)}
                  >
                    <UserIcon size={14} />
                    <span>{sessionDisplayName}</span>
                    <ChevronDownIcon size={13} />
                  </button>

                  {profileMenuOpen && (
                    <div className="medco-user-menu" role="menu">
                      <div className="medco-user-menu-head">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 800, fontSize: '13px', color: 'var(--text-heading)' }}>{sessionDisplayName}</span>
                          <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 7px', borderRadius: '9999px', background: backendOnline ? 'var(--bg-emerald-soft)' : 'var(--bg-subtle)', color: backendOnline ? 'var(--bg-accent)' : 'var(--text-muted)' }}>
                            {backendOnline ? 'Cloud Live' : 'Standalone'}
                          </span>
                        </div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', wordBreak: 'break-all', marginTop: '2px' }}>{sessionIdentifier}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed var(--border-color)' }}>
                          <span className="tabular-nums" style={{ fontSize: '11px', color: sessionRemainingSecs <= 60 ? '#dc2626' : 'var(--text-muted)', fontWeight: 700 }}>
                            Auto-lock: {formatSessionCountdown(sessionRemainingSecs)}
                          </span>
                          <select
                            aria-label="Session timeout"
                            value={effectiveTimeoutMin}
                            onChange={(e) => {
                              const nextMins = Number(e.target.value);
                              setSessionTimeoutMin(nextMins);
                              recordUserActivity(true);
                              setSessionRemainingSecs(nextMins * 60);
                              setSessionWarningSecsLeft(null);
                              addToast(`Session auto-lock set to ${nextMins} minutes.`, 'success');
                            }}
                            style={{
                              fontSize: '11px',
                              padding: '2px 6px',
                              borderRadius: '6px',
                              border: '1px solid var(--border-color)',
                              background: 'var(--bg-card)',
                              color: 'var(--text-primary)',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            <option value={2}>2 min (Strict)</option>
                            <option value={15}>15 min (Default)</option>
                            <option value={30}>30 min (Extended)</option>
                          </select>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        className="medco-user-menu-item"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigateTo('doctor-portal');
                        }}
                      >
                        <StethoscopeIcon size={14} /> {doctorAuth ? 'Doctor Portal' : 'Doctor Login'}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="medco-user-menu-item"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigateTo('payments');
                        }}
                      >
                        <CreditCardIcon size={14} /> Billing &amp; Pay
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="medco-user-menu-item"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigateTo('prescriptions');
                        }}
                      >
                        <FileRxIcon size={14} /> My Records &amp; Rx
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="medco-user-menu-item"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setContactForm((f) => ({
                            ...f,
                            name: f.name || sessionDisplayName || '',
                            email: f.email || (sessionIdentifier && sessionIdentifier.includes('@') ? sessionIdentifier : '')
                          }));
                          setContactModalOpen(true);
                        }}
                      >
                        <PhoneCallIcon size={14} /> Get in Touch / Support
                      </button>
                      {isOwnerAdmin && (
                        <button
                          type="button"
                          role="menuitem"
                          className="medco-user-menu-item"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            navigateTo('admin');
                          }}
                        >
                          <LockIcon size={14} /> Owner Admin Console
                        </button>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        className="medco-user-menu-item danger"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          handleLogout();
                        }}
                      >
                        Log out
                      </button>
                    </div>
                  )}
                </div>

                <button className="medco-btn-login" onClick={() => handleLogout()}>Log out</button>
              </>
            ) : (
              <>
                <button className="medco-btn-login" onClick={() => openAuthModal('email')}>Log in</button>
                <button className="medco-btn-signup" onClick={() => openAuthModal('register')}>Sign up</button>
              </>
            )}
          </div>
        </div>
      </header>

      <main key={currentView} className="medco-view-stage" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      {(currentView === 'home' || (!isAuthenticated && PROTECTED_FEATURE_LABELS[currentView])) && (
        <>
          {/* Slim Native Ayushman Bharat Top Announcement Ribbon (keeps Hero 100% above fold) */}
          <div className="medco-scheme-ribbon">
            <div className="medco-scheme-ribbon-inner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <picture>
                  <source srcSet="/images/ayushman-logo.webp" type="image/webp" />
                  <img
                    src="/images/ayushman-logo.png"
                    alt=""
                    width={20}
                    height={20}
                    loading="lazy"
                    decoding="async"
                    style={{ width: '20px', height: '20px', objectFit: 'contain', borderRadius: '4px', background: '#fff', padding: '1px' }}
                  />
                </picture>
                <span className="medco-scheme-pill">PM-JAY LIVE</span>
                <span>
                  <strong>Ayushman Bharat Cashless Care</strong> — Link your 14-digit ABHA ID for up to <strong>₹5,00,000</strong> annual family cover
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button type="button" className="medco-ribbon-link" onClick={() => navigateTo('ayushman')}>
                  Link ABHA Card →
                </button>
                <button
                  type="button"
                  className="medco-ribbon-cta"
                  onClick={() => {
                    setPaymentMethod('pmjay');
                    if (!isAuthenticated) {
                      setAndPersistPendingTarget({ view: 'payments', paymentMethod: 'pmjay' });
                      addToast('Please sign in first to claim ₹0 cashless via Ayushman Bharat.', 'warning');
                      openAuthModal('email');
                      return;
                    }
                    navigateTo('payments');
                  }}
                >
                  Claim ₹0 Cashless
                </button>
              </div>
            </div>
          </div>

          <section className="medco-hero">
            <div>
              {userSession && sessionDisplayName && (
                <div className="medco-hero-greeting" role="status" aria-label="User greeting">
                  <span>{userSession?.isReturning === false ? (greeting || 'Welcome') : 'Welcome back'},</span>
                  <strong>{sessionDisplayName}</strong>
                </div>
              )}
              <div className="medco-eyebrow">
                <span className={`medco-pulse-dot ${heroAlert.isAbnormal ? 'alert' : ''}`} />
                {watchStatus.connected ? `Smartwatch Connected • ${watchStatus.deviceName}` : 'Wearable BLE & Clinical Telemetry'}
              </div>
              <h1 className="medco-title">
                Connected Care,<br />
                <span>Clinical Clarity.</span>
              </h1>
              <p className="medco-desc">
                Stream live smartwatch Blood Pressure, Heart Rate &amp; ECG telemetry, consult our step-by-step bilingual AI Personal Nurse, book verified doctors, and export signed PDF prescriptions.
              </p>
              <div className="medco-hero-actions">
                <button className="medco-btn-primary" onClick={() => navigateTo('vitals')}>
                  <WatchIcon size={17} /> Connect Smartwatch (Live BP &amp; HR Sync)
                </button>
                <button className="medco-btn-secondary" onClick={() => navigateTo('ai-assistant')}>
                  <SparklesIcon size={16} /> Ask Personal Nurse AI →
                </button>
              </div>
              <div className="medco-trust-strip">
                <div className="medco-trust-item"><WatchIcon size={15} /> BLE GATT 0x180D / 0x1810</div>
                <div className="medco-trust-item"><ShieldIcon size={15} /> JWT &amp; HMAC Verified</div>
                <div className="medco-trust-item"><VideoIcon size={15} /> 2-Way WebRTC Telehealth</div>
              </div>
            </div>

            {/* Modern Live Clinical Telemetry Console */}
            <div className="medco-telemetry-console" onClick={() => navigateTo('vitals')} style={{ cursor: 'pointer' }} title="Open 3D Live Vitals Dashboard">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 700, color: watchStatus.connected ? '#14b8a6' : '#94a3b8', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                  <span className={`medco-pulse-dot ${heroAlert.isAbnormal ? 'alert' : ''}`} style={{ opacity: watchStatus.connected ? 1 : 0.35, animation: watchStatus.connected ? undefined : 'none' }} />
                  {watchStatus.connected ? 'Live Telemetry Stream' : 'Standby • No Watch Paired'}
                </div>
                <span className="tabular-nums" style={{ fontSize: '11px', color: '#94a3b8' }}>
                  {hasHeroTelemetry ? `${vitals.battery ? `Battery ${vitals.battery}% • ` : ''}${watchStatus.source.toUpperCase()}` : 'Offline'}
                </span>
              </div>

              <svg viewBox="0 0 360 58" style={{ width: '100%', height: '58px', marginBottom: '6px' }}>
                <polyline
                  fill="none"
                  stroke={!watchStatus.connected ? '#475569' : heroAlert.isAbnormal ? '#ef4444' : '#14b8a6'}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={watchStatus.connected
                    ? '0,32 32,32 42,24 50,32 62,32 68,42 76,6 84,48 92,32 110,32 124,20 138,32 180,32 192,24 202,32 214,32 220,42 228,6 236,48 244,32 262,32 276,20 290,32 360,32'
                    : '0,32 360,32'}
                />
              </svg>

              <div className="medco-console-grid">
                <div className="medco-console-metric">
                  <div style={{ fontSize: '11px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <HeartPulseIcon size={13} /> Heart Rate
                  </div>
                  <div className="tabular-nums" style={{ fontSize: '28px', fontWeight: 800, marginTop: '4px', color: !hasHeroTelemetry || vitals.heartRate === null ? '#94a3b8' : heroAlert.isAbnormal ? '#f87171' : '#f8fafc' }}>
                    {hasHeroTelemetry && vitals.heartRate !== null ? vitals.heartRate : '--'} <span style={{ fontSize: '13px', fontWeight: 500, color: '#94a3b8' }}>bpm</span>
                  </div>
                </div>
                <div className="medco-console-metric">
                  <div style={{ fontSize: '11px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <ActivityIcon size={13} /> Blood Pressure
                  </div>
                  <div className="tabular-nums" style={{ fontSize: '26px', fontWeight: 800, marginTop: '4px', color: !hasHeroTelemetry || vitals.systolic === null ? '#94a3b8' : heroAlert.isAbnormal ? '#f87171' : '#f8fafc' }}>
                    {hasHeroTelemetry && vitals.systolic !== null && vitals.diastolic !== null ? `${vitals.systolic}/${vitals.diastolic}` : '--/--'} <span style={{ fontSize: '12px', fontWeight: 500, color: '#94a3b8' }}>mmHg</span>
                  </div>
                </div>
                <div className="medco-console-metric">
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>Oxygen Saturation</div>
                  <div className="tabular-nums" style={{ fontSize: '22px', fontWeight: 700, marginTop: '4px', color: hasHeroTelemetry && vitals.spo2 !== null ? '#f8fafc' : '#94a3b8' }}>
                    {hasHeroTelemetry && vitals.spo2 !== null ? `${vitals.spo2}%` : '--%'} SpO2
                  </div>
                </div>
                <div className="medco-console-metric">
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>Readiness &amp; Activity</div>
                  <div className="tabular-nums" style={{ fontSize: '20px', fontWeight: 700, marginTop: '4px', color: hasHeroTelemetry ? '#f8fafc' : '#94a3b8' }}>
                    {hasHeroTelemetry ? `${heroInsights.recoveryScore}/100 • ${(vitals.steps || 0).toLocaleString()} steps` : 'Pair watch to sync'}
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: '#cbd5e1' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  {!watchStatus.connected
                    ? 'Awaiting smartwatch connection'
                    : heroAlert.isAbnormal
                    ? <><AlertIcon size={14} /> Elevated threshold flagged</>
                    : 'Normal Sinus Baseline'}
                </span>
                <span style={{ color: '#14b8a6', fontWeight: 700 }}>Open 3D Vitals &amp; ECG →</span>
              </div>
            </div>
          </section>

          <section className="medco-features-grid">
            {featuresList.map((feature, idx) => (
              <div
                key={idx}
                className="medco-card"
                style={{ cursor: 'pointer' }}
                onClick={() => handleFeatureClick(feature.title)}
              >
                {feature.image && (
                  <picture>
                    <source srcSet={feature.image.replace(/\.(jpg|jpeg|png)$/i, '.webp')} type="image/webp" />
                    <img
                      src={feature.image}
                      alt=""
                      aria-hidden="true"
                      width={400}
                      height={220}
                      loading="lazy"
                      decoding="async"
                      className="medco-card-bg"
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        objectPosition: feature.imagePos || 'center center'
                      }}
                    />
                  </picture>
                )}
                <div className="medco-card-overlay" aria-hidden="true" />
                <div className="medco-card-content">
                  <div className="medco-card-icon">{feature.icon}</div>
                  <div className="medco-card-title">{feature.title}</div>
                  <div className="medco-card-desc">{feature.desc}</div>
                </div>
              </div>
            ))}
          </section>

          {/* Native Two-Column Ayushman Bharat × MedCo Integration Showcase */}
          <section className="medco-ayushman-section">
            <div className="medco-ayushman-spotlight">
              <button
                type="button"
                onClick={() => navigateTo('ayushman')}
                aria-label="Open Ayushman Bharat PM-JAY Portal"
                className="medco-ayushman-banner-btn"
              >
                <picture>
                  <source srcSet="/images/ayushman-banner.webp" type="image/webp" />
                  <img
                    src="/images/ayushman-banner.jpg"
                    alt="Ayushman Bharat Pradhan Mantri Jan Arogya Yojana (PM-JAY) Banner"
                    width={960}
                    height={300}
                    loading="lazy"
                    decoding="async"
                    style={{ width: '100%', height: 'auto', display: 'block', aspectRatio: '16 / 5', objectFit: 'cover' }}
                  />
                </picture>
              </button>

              <div className="medco-ayushman-info">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                  <picture>
                    <source srcSet="/images/ayushman-logo.webp" type="image/webp" />
                    <img
                      src="/images/ayushman-logo.png"
                      alt="Ayushman Bharat PM-JAY Logo"
                      width={46}
                      height={46}
                      loading="lazy"
                      decoding="async"
                      style={{ width: '46px', height: '46px', objectFit: 'contain', borderRadius: '10px', background: '#ffffff', padding: '4px', border: '1px solid var(--border-color)', flexShrink: 0 }}
                    />
                  </picture>
                  <div>
                    <span className="medco-status-chip online" style={{ marginBottom: '4px' }}>National Health Scheme</span>
                    <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--text-heading)', lineHeight: 1.25 }}>
                      Ayushman Bharat (PM-JAY &amp; ABHA Cashless Portal)
                    </h2>
                  </div>
                </div>

                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 14px 0' }}>
                  Seamlessly link your 14-digit <strong>ABHA Health ID</strong> or PM-JAY Family Card for verified <strong>₹0 cashless consultations</strong>, diagnostics, and continuous wearable monitoring.
                </p>

                <ul className="medco-ayushman-perks">
                  <li>Up to ₹5,00,000/year family cashless coverage</li>
                  <li>14-digit ABHA digital locker &amp; Rx PDF tagging</li>
                  <li>Instant PM-JAY Cashless claim invoice &amp; email receipt</li>
                </ul>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '16px' }}>
                  <button
                    type="button"
                    className="medco-btn-primary"
                    onClick={() => {
                      setPaymentMethod('pmjay');
                      if (!isAuthenticated) {
                        setAndPersistPendingTarget({ view: 'payments', paymentMethod: 'pmjay' });
                        addToast('Please sign in first to claim ₹0 cashless via Ayushman Bharat.', 'warning');
                        openAuthModal('email');
                        return;
                      }
                      navigateTo('payments');
                    }}
                  >
                    Claim ₹0 Cashless (PM-JAY) →
                  </button>
                  <button
                    type="button"
                    className="medco-btn-secondary"
                    onClick={() => navigateTo('ayushman')}
                  >
                    Open Ayushman Portal →
                  </button>
                </div>
              </div>
            </div>
          </section>
          {/* Get in Touch Section on Home */}
          <section className="medco-ayushman-section" style={{ marginTop: '14px' }}>
            <div className="medco-surface" style={{ padding: '24px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '24px', alignItems: 'start' }}>
                <div>
                  <span className="medco-status-chip online" style={{ marginBottom: '8px' }}>24/7 Clinical &amp; Technical Desk</span>
                  <h2 style={{ margin: '0 0 8px 0', fontSize: '22px', fontWeight: 800, color: 'var(--text-heading)' }}>
                    Get in Touch with MedCo
                  </h2>
                  <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.65, margin: '0 0 14px 0' }}>
                    Need help booking a specialist, pairing your smartwatch, verifying Ayushman Bharat PM-JAY cashless coverage, or checking billing receipts? Reach out directly—both you and the MedCo administrator receive instant email confirmation.
                  </p>
                  <div style={{ display: 'grid', gap: '8px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                    <div><strong>Support Email:</strong> {OWNER_ADMIN_EMAIL}</div>
                    <div><strong>24/7 Helpline:</strong> +91-1800-108-MEDCO (Emergency: 112 / 108)</div>
                    <div><strong>Campus Desk:</strong> Haldia Health-Tech Campus, West Bengal 721657</div>
                  </div>
                </div>

                <form onSubmit={handleContactSubmit} style={{ display: 'grid', gap: '10px' }}>
                  {contactTicket && (
                    <div style={{ background: 'var(--bg-emerald-soft)', border: '1px solid var(--bg-accent)', borderRadius: '10px', padding: '10px 12px', fontSize: '12.5px', fontWeight: 700, color: 'var(--text-heading)' }}>
                      Inquiry Sent ({contactTicket.ticketId}) • Confirmation mailed to {contactTicket.email} &amp; {OWNER_ADMIN_EMAIL}.
                    </div>
                  )}
                  <div className="medco-form-2col">
                    <input
                      required
                      className="medco-input"
                      placeholder="Your Full Name *"
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                    />
                    <input
                      required
                      type="email"
                      className="medco-input"
                      placeholder="Your Email Address *"
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                    />
                  </div>
                  <div className="medco-form-2col">
                    <input
                      type="tel"
                      className="medco-input"
                      placeholder="Phone Number (optional)"
                      value={contactForm.phone}
                      onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                    />
                    <select
                      className="medco-select"
                      value={contactForm.topic}
                      onChange={(e) => setContactForm({ ...contactForm, topic: e.target.value })}
                    >
                      <option value="General Support & Consultation">General Support &amp; Consultation</option>
                      <option value="Appointment & Telehealth Help">Appointment &amp; Telehealth Help</option>
                      <option value="Smartwatch BLE Pairing">Smartwatch BLE Pairing</option>
                      <option value="Ayushman Bharat PM-JAY Query">Ayushman Bharat PM-JAY Query</option>
                      <option value="Billing & Payment Receipt">Billing &amp; Payment Receipt</option>
                    </select>
                  </div>
                  <textarea
                    required
                    rows={3}
                    className="medco-textarea"
                    placeholder="Write your question or update request..."
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                  />
                  <button type="submit" disabled={contactSending} className="medco-btn-primary" style={{ width: '100%' }}>
                    {contactSending ? 'Sending & Mailing Confirmation...' : 'Send Message (Get in Touch) →'}
                  </button>
                </form>
              </div>
            </div>
          </section>
        </>
      )}

      {currentView === 'vitals' && isAuthenticated && (
        <VitalsDashboard
          vitals={vitals}
          vitalsHistory={vitalsHistory}
          watchStatus={watchStatus}
          spikeMode={spikeMode}
          walkingSim={walkingSim}
          consecutiveAlerts={consecutiveAlerts}
          customThresholds={profile?.thresholds}
          prescriptions={prescriptions}
          adherenceMap={adherenceMap}
          webhookToken={profile?.webhookToken}
          lanIp={lanIp}
          apiBase={API_BASE}
          onConnectBLE={() => handleConnectBLE(false)}
          onScanAllBLE={() => handleConnectBLE(true)}
          onStartBLESync={handleStartBLESync}
          onOpenWatchBridge={() => {
            setBridgeScanState('scanning');
            setShowManualWatchForm(false);
            setWatchBridgeModal(true);
          }}
          onToggleSimulation={handleToggleSimulation}
          onToggleWalking={() => setWalkingSim((w) => !w)}
          onToggleSpike={() => setSpikeMode((prev) => !prev)}
          onDisconnectWatch={handleDisconnectWatch}
          onDismissWatchError={() => setWatchStatus((prev) => ({ ...prev, error: null }))}
          onPingWatch={handlePingWatch}
          onSaveClinicalSnapshot={handleSaveClinicalSnapshot}
          onClearHistory={() => {
            setVitalsHistory([]);
            addToast('Telemetry Snapshot Log cleared.', 'info');
          }}
          onToggleDose={(doseKey, taken) => {
            handleToggleDose(doseKey, taken);
            addToast('Medication dose logged from Watch dashboard.', 'success');
          }}
          onTestWebhook={handleTestWebhookPush}
          onNavigate={navigateTo}
          onBookDepartment={(dept) => openAppointmentModal(dept)}
          onTriggerSOS={() => setSosModal(true)}
          onToast={addToast}
        />
      )}

      {currentView === 'ai-assistant' && isAuthenticated && (
        <PersonalNurseView
          vitals={vitals}
          watchStatus={watchStatus}
          aiChat={aiChat}
          aiInput={aiInput}
          aiLoading={aiLoading}
          uploadedFileName={uploadedFileName}
          onInputChange={setAiInput}
          onSubmit={handleAiSubmit}
          onQuickPrompt={(text) => sendAiMessage(text)}
          onClearChat={() => {
            setAiChat([DEFAULT_AI_GREETING]);
            setPendingSymptom(null);
            setUploadedFileName(null);
            addToast('Started a fresh consultation.', 'success');
          }}
          onReportUpload={handleReportUpload}
          onBookDepartment={(dept) => openAppointmentModal(dept)}
          onToast={addToast}
          apiBase={API_BASE}
        />
      )}

      {currentView === 'prescriptions' && isAuthenticated && (
        <RecordsRxView
          prescriptions={prescriptions}
          appointments={appointments}
          visitTimeline={visitTimeline}
          vitals={vitals}
          vitalsHistory={vitalsHistory}
          profile={profile}
          adherenceMap={adherenceMap}
          refillRequests={refillRequests}
          onRequestRefill={handleRequestRefill}
          onToggleDose={handleToggleDose}
          onSaveProfile={handleSaveProfile}
          onCancelAppointment={handleCancelAppointment}
          onRescheduleAppointment={handleRescheduleAppointment}
          onToast={addToast}
        />
      )}

      {currentView === 'verified-doctors' && isAuthenticated && (
        <VerifiedDoctorsView
          doctorsList={doctorsList}
          onBookSlot={openAppointmentModal}
          onVideoConsult={openConsultModal}
        />
      )}

      {currentView === 'video-consult' && isAuthenticated && (
        <VideoConsultView
          specialtiesList={specialtiesList}
          onConsult={openConsultModal}
        />
      )}

      {currentView === 'book-appointment' && isAuthenticated && (
        <BookAppointmentView
          specialtiesList={specialtiesList}
          healthConcernsList={healthConcernsList}
          doctorsList={doctorsList}
          onOpenBooking={openAppointmentModal}
        />
      )}

      {currentView === 'ayushman' && isAuthenticated && (
        <AyushmanBharatView
          profile={profile}
          onSaveProfile={handleSaveProfile}
          onStartPmjayClaim={() => {
            setPaymentMethod('pmjay');
            navigateTo('payments');
          }}
          onToast={addToast}
          apiBase={API_BASE}
        />
      )}

      {(currentView === 'payment' || currentView === 'payments') && isAuthenticated && (
        <PaymentsPortalView
          currentBooking={currentView === 'payment' ? currentBooking : null}
          payments={payments}
          paymentMethod={paymentMethod}
          onSelectMethod={setPaymentMethod}
          onCompleteBookingPayment={handleCompletePayment}
          onDirectCheckout={handleDirectCheckout}
          latestConfirmedOrder={latestConfirmedOrder}
          onResendReceipt={(pay) => {
            sendDualUpdateEmail({
              userEmail: pay.email,
              subject: `Order Confirmed (${pay.orderId}) — MedCo Receipt ${pay.invoiceNo} (₹${pay.amount})`,
              eventType: 'PAYMENT_RECEIPT_RESENT',
              title: 'Official Payment Invoice & Receipt',
              summary: `Re-dispatched verified receipt ${pay.invoiceNo} for ${pay.description} (₹${pay.amount}) with attached PDF.`,
              highlights: [
                { label: 'Order ID', value: pay.orderId },
                { label: 'Invoice', value: pay.invoiceNo },
                { label: 'Amount Paid', value: `₹${pay.amount}` },
                { label: 'Method', value: pay.method }
              ],
              receiptData: pay
            });
            addToast(`Official PDF receipt emailed to ${pay.email} & ${OWNER_ADMIN_EMAIL}.`, 'success');
          }}
          processing={paymentProcessing}
          userSession={userSession}
          profile={profile}
          onToast={addToast}
        />
      )}

      {currentView === 'admin' && isOwnerAdmin && (
        <AdminPortalView
          adminAuth={adminAuth}
          userSession={userSession}
          onAdminPasswordLogin={handleAdminPasswordLogin}
          onAdminGoogleLogin={() => {
            setSelectedRole('admin');
            handleGoogleAuthLogin();
          }}
          onRefreshOverview={loadAdminOverview}
          onSendBroadcastEmail={handleSendAdminEmailBroadcast}
          onLogoutAdmin={() => {
            setAdminAuth(null);
            if (sessionIdentifier?.toLowerCase() === OWNER_ADMIN_EMAIL) {
              handleLogout();
            } else {
              addToast('Owner Admin console locked.', 'warning');
            }
          }}
          overview={adminOverview}
          loadingOverview={adminLoading}
          onTriggerBackup={async () => {
            const effectiveAdminToken = adminAuth?.token || sessionToken;
            try {
              const res = await fetch(`${API_BASE}/api/admin/backup`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(effectiveAdminToken ? { Authorization: `Bearer ${effectiveAdminToken}` } : {})
                },
                credentials: 'include'
              });
              const data = await res.json();
              if (!res.ok || !data?.success) {
                addToast(data?.error || 'Could not create backup.', 'error');
                return;
              }
              addToast(`Database backup saved: ${data.backup?.fileName}`, 'success');
              loadAdminOverview();
            } catch (err) {
              addToast('Admin server unreachable for backup.', 'error');
            }
          }}
          onToggleDoctorRole={async (identifier, action) => {
            const effectiveAdminToken = adminAuth?.token || sessionToken;
            try {
              const res = await fetch(`${API_BASE}/api/admin/doctors/verify`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(effectiveAdminToken ? { Authorization: `Bearer ${effectiveAdminToken}` } : {})
                },
                credentials: 'include',
                body: JSON.stringify({ identifier, action })
              });
              const data = await res.json();
              if (!res.ok || !data?.success) {
                addToast(data?.error || 'Could not update practitioner status.', 'error');
                return;
              }
              addToast(`${identifier} ${action === 'revoke' ? 'revoked to Patient' : 'verified as Doctor'}.`, 'success');
              loadAdminOverview();
            } catch (err) {
              addToast('Admin server unreachable.', 'error');
            }
          }}
        />
      )}

      {currentView === 'confirmation' && isAuthenticated && (
        <ConfirmationView
          currentBooking={currentBooking}
          latestConfirmedOrder={
            latestConfirmedOrder?.orderId === currentBooking?.orderId
              ? latestConfirmedOrder
              : payments.find((p) => p.orderId === currentBooking?.orderId) || latestConfirmedOrder
          }
          onResendReceipt={(receipt) => {
            sendDualUpdateEmail({
              userEmail: receipt.email,
              subject: `Order Confirmed (${receipt.orderId}) — MedCo Receipt ${receipt.invoiceNo} (₹${receipt.amount})`,
              eventType: 'PAYMENT_RECEIPT_RESENT',
              title: 'Official Payment Invoice & Receipt',
              summary: `Official MedCo receipt ${receipt.invoiceNo} for ${receipt.description} (₹${receipt.amount}) dispatched with attached PDF.`,
              highlights: [
                { label: 'Order ID', value: receipt.orderId },
                { label: 'Invoice', value: receipt.invoiceNo },
                { label: 'Amount Paid', value: `₹${receipt.amount}` },
                { label: 'Method', value: receipt.paymentDetail || receipt.method }
              ],
              receiptData: receipt
            });
            addToast(`Official PDF receipt emailed to ${receipt.email} & ${OWNER_ADMIN_EMAIL}.`, 'success');
          }}
          onToast={addToast}
          onNavigate={navigateTo}
        />
      )}

      {currentView === 'doctor-portal' && (
        <DoctorPortalView
          doctorAuth={doctorAuth}
          onDoctorLogin={(auth) => { setDoctorAuth(auth); addToast(`Signed in to Doctor Portal as ${auth.name}.`, 'success'); }}
          onDoctorLogout={() => {
            setDoctorAuth(null);
            fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {});
            addToast('Doctor Portal locked.', 'warning');
          }}
          doctorAvailable={doctorAvailable}
          onToggleAvailability={handleToggleDoctorAvailability}
          greeting={greeting}
          patients={patients}
          appointments={appointments}
          activeCallRooms={activeCallRooms}
          patientAllergies={profile?.allergies}
          customThresholds={profile?.thresholds}
          consecutiveAlerts={consecutiveAlerts}
          vitals={vitals}
          watchStatus={watchStatus}
          refillRequests={refillRequests}
          onResolveRefill={handleResolveRefill}
          onJoinVideoCall={(room) => setActiveVideoSession({ ...room, role: 'doctor', doctorName: doctorAuth?.name || 'Dr. Sharma' })}
          onCompleteAppointment={handleCompleteAppointment}
          onUpdateThresholds={handleUpdateThresholds}
          onOpenAddPatient={() => {
            setEditingPatientId(null);
            setNewPatient({ name: '', age: '', gender: 'Male', issue: '', currentIssue: '', history: '' });
            setAddPatientModal(true);
          }}
          onEditPatient={handleEditPatient}
          onIssuePrescription={handleIssuePrescription}
          onOpenDoctorAuth={() => openAuthModal('email', 'doctor')}
        />
      )}
      </main>

      {/* Browser Bluetooth Limitation & Genuine Setup Guide (iOS Safari/Chrome or Brave without BLE flag) */}
      {watchBridgeModal && (
        <AccessibleModal
          title="Bluetooth Search Unavailable in This Browser"
          onClose={() => setWatchBridgeModal(false)}
        >
          <div style={{ display: 'grid', gap: '12px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <div style={{ background: 'var(--bg-red-soft)', border: '1px solid #ef4444', borderRadius: '10px', padding: '12px', color: 'var(--text-primary)' }}>
              <strong>Why devices didn&apos;t search here:</strong> Apple iOS blocks Web Bluetooth (`navigator.bluetooth`) inside <strong>iPhone Safari &amp; Chrome iOS</strong>, so no website can open a Bluetooth scanner in those browsers.
            </div>

            <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px', display: 'grid', gap: '8px' }}>
              <strong style={{ color: 'var(--text-heading)' }}>How to Open Real Bluetooth Search → Pair Watch → Start Syncing:</strong>
              <div><strong>1. On iPhone:</strong> Install the free <strong>Bluefy – Web BLE Browser</strong> app from the App Store and open <code>medco-health.vercel.app</code> inside Bluefy → tap <strong>Connect Smartwatch (BLE)</strong> to search and connect your watch!</div>
              <div><strong>2. On Laptop (Mac/Windows) or Android:</strong> Open <code>medco-health.vercel.app</code> in <strong>Google Chrome</strong> (disconnect watch from iPhone Bluetooth first), tap <strong>Connect Smartwatch (BLE)</strong> → select your device → tap <strong>Start Syncing</strong>!</div>
            </div>

            <div style={{ display: 'grid', gap: '8px' }}>
              <button
                type="button"
                className="medco-btn-primary"
                style={{ width: '100%' }}
                onClick={() => {
                  setWatchBridgeModal(false);
                  if (!watchStatus.simulating) handleToggleSimulation();
                }}
              >
                Preview Demo Dashboard (Simulated Data)
              </button>
              <button
                type="button"
                className="medco-btn-login"
                style={{ width: '100%', fontSize: '12px' }}
                onClick={() => {
                  const isLocal = /localhost|127\.0\.0\.1/.test(API_BASE);
                  const hookUrl = `${(isLocal ? `http://${lanIp || '127.0.0.1'}:5001` : API_BASE).replace(/\/$/, '')}/api/integrations/wearable/webhook?token=${profile?.webhookToken || 'medco_wk_demo_rahul_2026'}`;
                  navigator.clipboard?.writeText?.(hookUrl);
                  addToast('Copied Apple Shortcut Webhook URL to clipboard.', 'success');
                }}
              >
                Copy iPhone Apple Health Webhook URL
              </button>
              <button
                type="button"
                className="medco-btn-login"
                style={{ width: '100%', fontSize: '12px' }}
                onClick={() => setShowManualWatchForm((v) => !v)}
              >
                {showManualWatchForm ? 'Hide Wrist Snapshot Entry' : 'Log Wrist Snapshot Manually'}
              </button>
            </div>

            {showManualWatchForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSyncWatchReading();
                }}
                style={{ display: 'grid', gap: '10px', background: 'var(--bg-subtle)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)' }}
              >
                <div className="medco-form-2col">
                  <input type="number" className="medco-input" placeholder="HR (bpm)" value={watchBridgeForm.heartRate} onChange={(e) => setWatchBridgeForm((f) => ({ ...f, heartRate: e.target.value }))} />
                  <input type="number" className="medco-input" placeholder="SpO2 (%)" value={watchBridgeForm.spo2} onChange={(e) => setWatchBridgeForm((f) => ({ ...f, spo2: e.target.value }))} />
                  <input type="number" className="medco-input" placeholder="Systolic (mmHg)" value={watchBridgeForm.systolic} onChange={(e) => setWatchBridgeForm((f) => ({ ...f, systolic: e.target.value }))} />
                  <input type="number" className="medco-input" placeholder="Diastolic (mmHg)" value={watchBridgeForm.diastolic} onChange={(e) => setWatchBridgeForm((f) => ({ ...f, diastolic: e.target.value }))} />
                </div>
                <button type="submit" className="medco-btn-primary" style={{ width: '100%' }}>
                  Save Wrist Reading →
                </button>
              </form>
            )}
          </div>
        </AccessibleModal>
      )}

      {/* Emergency SOS Modal */}
      {sosModal && (
        <AccessibleModal title="Emergency Medical SOS" borderColor="#ef4444" onClose={() => setSosModal(false)}>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            If you are experiencing chest pain, severe shortness of breath, dizziness, or fainting, call emergency services immediately:
          </p>
          <div style={{ background: 'var(--bg-red-soft)', border: '1px solid #ef4444', borderRadius: '10px', padding: '14px', marginBottom: '16px', fontSize: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <PhoneCallIcon size={15} />
              <strong>National Emergency / Ambulance:</strong> 112 / 108
            </div>
            <div className="tabular-nums" style={{ marginTop: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, marginBottom: '4px' }}>
                <WatchIcon size={15} /> Live Telemetry Snapshot for Paramedics
              </div>
              {hasHeroTelemetry ? (
                <>BP: <strong>{vitals.systolic}/{vitals.diastolic} mmHg</strong> • HR: <strong>{vitals.heartRate} bpm</strong> • SpO2: <strong>{vitals.spo2}%</strong></>
              ) : (
                <span>No smartwatch telemetry synced yet</span>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              className="medco-btn-primary"
              style={{ flex: 1, background: '#dc2626', color: '#fff', borderRadius: '8px' }}
              onClick={() => { setSosModal(false); openAppointmentModal('Cardiology'); }}
            >
              Priority Cardiology Consult
            </button>
            <button className="medco-btn-secondary" style={{ borderRadius: '8px' }} onClick={() => setSosModal(false)}>
              Close
            </button>
          </div>
        </AccessibleModal>
      )}

      {/* Telehealth Live WebRTC Video Room Modal */}
      <TelehealthVideoModal
        session={activeVideoSession}
        vitals={vitals}
        authToken={sessionToken || doctorAuth?.token}
        onClose={() => { setActiveVideoSession(null); addToast('Video consultation ended.', 'success'); }}
      />

      {/* Book Appointment Modal (FR-09 validation + past-date + double-booking block) */}
      {appointmentModal && (
        <AccessibleModal title="Book Appointment" onClose={() => setAppointmentModal(false)}>
          <form onSubmit={handleAppointmentSubmit}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
              Patient Name <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="text"
              className="medco-input"
              placeholder="Letters only"
              value={appointmentForm.patientName}
              onChange={(e) => { setAppointmentForm({ ...appointmentForm, patientName: e.target.value }); setAppointmentNameError(false); }}
              style={{ marginBottom: '6px', borderColor: appointmentNameError ? '#ef4444' : undefined }}
              required
            />
            {appointmentNameError && <div style={{ color: '#ef4444', fontSize: '11px', marginBottom: '8px' }}>Invalid detail, letters only</div>}

            <div className="medco-form-2col" style={{ margin: '8px 0 12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Age *</label>
                <input type="number" className="medco-input" placeholder="Years" min="1" max="120" value={appointmentForm.age} onChange={(e) => setAppointmentForm({ ...appointmentForm, age: e.target.value })} required />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Gender *</label>
                <select className="medco-select" value={appointmentForm.gender} onChange={(e) => setAppointmentForm({ ...appointmentForm, gender: e.target.value })}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Visit Type *</label>
            <select className="medco-select" style={{ marginBottom: '12px' }} value={appointmentForm.visitMode} onChange={(e) => setAppointmentForm({ ...appointmentForm, visitMode: e.target.value })}>
              <option value="Video Telehealth">Video Telehealth</option>
              <option value="In-Clinic Visit">In-Clinic Visit</option>
            </select>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Select Doctor *</label>
            <select
              className="medco-select"
              style={{ marginBottom: '12px' }}
              value={appointmentForm.selectedDoctor}
              onChange={(e) => {
                const doc = doctorsList.find((d) => d.name === e.target.value);
                setAppointmentForm({
                  ...appointmentForm,
                  selectedDoctor: e.target.value,
                  speciality: doc ? doc.spec : appointmentForm.speciality
                });
                setAppointmentSlotError(false);
              }}
            >
              {doctorsList.filter((d) => d.available).map((doc, idx) => (
                <option key={idx} value={doc.name}>{doc.name} ({doc.spec}) — ₹{doc.fee}</option>
              ))}
            </select>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Appointment Date *</label>
            <input
              type="date"
              className="medco-input"
              min={todayDateString}
              value={appointmentForm.date}
              onChange={(e) => { setAppointmentForm({ ...appointmentForm, date: e.target.value }); setAppointmentDateError(false); setAppointmentSlotError(false); }}
              style={{ marginBottom: '8px', borderColor: appointmentDateError ? '#ef4444' : undefined }}
              required
            />
            {appointmentDateError && <div style={{ color: '#ef4444', fontSize: '11px', marginBottom: '8px' }}>Please select today or a future date</div>}

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Time Slot *</label>
            <select
              className="medco-select"
              style={{ marginBottom: '6px', borderColor: appointmentSlotError ? '#ef4444' : undefined }}
              value={appointmentForm.timeSlot}
              onChange={(e) => { setAppointmentForm({ ...appointmentForm, timeSlot: e.target.value }); setAppointmentSlotError(false); }}
            >
              <option value="10:00 AM - 10:30 AM">10:00 AM - 10:30 AM</option>
              <option value="11:30 AM - 12:00 PM">11:30 AM - 12:00 PM</option>
              <option value="03:00 PM - 03:30 PM">03:00 PM - 03:30 PM</option>
              <option value="05:00 PM - 05:30 PM">05:00 PM - 05:30 PM</option>
            </select>
            {appointmentSlotError && <div style={{ color: '#ef4444', fontSize: '11px', marginBottom: '8px' }}>This slot is already reserved for {appointmentForm.selectedDoctor}. Please pick another slot.</div>}

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px', marginTop: '6px' }}>Phone (10-digit) or Email *</label>
            <input
              type="text"
              className="medco-input"
              placeholder="e.g. 9876543210 or user@gmail.com"
              value={appointmentForm.contact}
              onChange={(e) => { setAppointmentForm({ ...appointmentForm, contact: e.target.value }); setAppointmentError(false); }}
              style={{ marginBottom: '6px', borderColor: appointmentError ? '#ef4444' : undefined }}
              required
            />
            {appointmentError && <div style={{ color: '#ef4444', fontSize: '11px', marginBottom: '10px' }}>Invalid 10-digit phone or email</div>}

            <button type="submit" className="medco-btn-primary" style={{ width: '100%', borderRadius: '8px', marginTop: '8px', marginBottom: '8px' }}>
              Proceed to Payment (₹{getFeeForSpecialty(appointmentForm.speciality)})
            </button>
          </form>
          <button className="medco-btn-login" style={{ width: '100%', border: 'none' }} onClick={() => setAppointmentModal(false)}>Cancel</button>
        </AccessibleModal>
      )}

      {/* Add / Edit Patient Modal */}
      {addPatientModal && (
        <AccessibleModal
          title={editingPatientId !== null ? 'Edit Patient Record' : 'Add New Patient'}
          onClose={() => setAddPatientModal(false)}
        >
          <form onSubmit={handleAddOrUpdatePatient}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Patient Name *</label>
            <input
              type="text"
              className="medco-input"
              placeholder="Letters only"
              value={newPatient.name}
              onChange={(e) => { setNewPatient({ ...newPatient, name: e.target.value }); setDocNameError(false); }}
              style={{ marginBottom: '6px', borderColor: docNameError ? '#ef4444' : undefined }}
              required
            />
            {docNameError && <div style={{ color: '#ef4444', fontSize: '11px', marginBottom: '8px' }}>Invalid detail, letters only</div>}

            <div className="medco-form-2col" style={{ margin: '8px 0 12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Age *</label>
                <input type="number" className="medco-input" placeholder="Years" min="1" max="120" value={newPatient.age} onChange={(e) => setNewPatient({ ...newPatient, age: e.target.value })} required />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Gender *</label>
                <select className="medco-select" value={newPatient.gender} onChange={(e) => setNewPatient({ ...newPatient, gender: e.target.value })}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Issue / Speciality *</label>
            <input type="text" className="medco-input" placeholder="e.g. Fever, Skin Rash" value={newPatient.issue} onChange={(e) => setNewPatient({ ...newPatient, issue: e.target.value })} style={{ marginBottom: '12px' }} required />

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Current Issue Details *</label>
            <textarea rows="2" className="medco-textarea" placeholder="Describe current symptoms..." value={newPatient.currentIssue} onChange={(e) => setNewPatient({ ...newPatient, currentIssue: e.target.value })} style={{ marginBottom: '12px' }} required />

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Previous Medical History</label>
            <textarea rows="2" className="medco-textarea" placeholder="e.g. Hypertension, Diabetes, None..." value={newPatient.history} onChange={(e) => setNewPatient({ ...newPatient, history: e.target.value })} style={{ marginBottom: '16px' }} />

            <button type="submit" className="medco-btn-primary" style={{ width: '100%', borderRadius: '8px', marginBottom: '8px' }}>
              {editingPatientId !== null ? 'Update Patient Record' : 'Save Patient Record'}
            </button>
          </form>
          <button className="medco-btn-login" style={{ width: '100%', border: 'none' }} onClick={() => setAddPatientModal(false)}>Cancel</button>
        </AccessibleModal>
      )}

      {confirmUpdateModal && (
        <AccessibleModal title="Confirm Update" maxWidth="360px" onClose={() => setConfirmUpdateModal(false)}>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '22px' }}>Are you sure you want to update this patient record?</p>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button className="medco-btn-secondary" style={{ flex: 1, padding: '10px', borderRadius: '8px' }} onClick={() => setConfirmUpdateModal(false)}>No</button>
            <button className="medco-btn-primary" style={{ flex: 1, padding: '10px', borderRadius: '8px' }} onClick={confirmUpdate}>Yes</button>
          </div>
        </AccessibleModal>
      )}

      {consultationModal && (
        <AccessibleModal title="Video Consultation" onClose={() => setConsultationModal(false)}>
          <form onSubmit={handleConsultSubmit}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Patient Name *</label>
            <input
              type="text"
              className="medco-input"
              placeholder="Letters only"
              value={consultForm.patientName}
              onChange={(e) => { setConsultForm({ ...consultForm, patientName: e.target.value }); setNameError(false); }}
              style={{ marginBottom: '6px', borderColor: nameError ? '#ef4444' : undefined }}
              required
            />
            {nameError && <div style={{ color: '#ef4444', fontSize: '11px', marginBottom: '8px' }}>Invalid detail, letters only</div>}

            <div className="medco-form-2col" style={{ margin: '8px 0 12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Age *</label>
                <input type="number" className="medco-input" placeholder="Years" min="1" max="120" value={consultForm.age} onChange={(e) => setConsultForm({ ...consultForm, age: e.target.value })} required />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Gender *</label>
                <select className="medco-select" value={consultForm.gender} onChange={(e) => setConsultForm({ ...consultForm, gender: e.target.value })}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Speciality *</label>
            <select className="medco-select" style={{ marginBottom: '12px' }} value={consultForm.speciality} onChange={(e) => setConsultForm({ ...consultForm, speciality: e.target.value })}>
              {specialtiesList.map((s) => (
                <option key={s.title} value={s.title}>{s.title}</option>
              ))}
            </select>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Symptoms *</label>
            <textarea rows="2" className="medco-textarea" placeholder="Describe symptoms..." value={consultForm.symptom} onChange={(e) => setConsultForm({ ...consultForm, symptom: e.target.value })} style={{ marginBottom: '12px' }} required />

            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Phone (10-digit) or Email *</label>
            <input
              type="text"
              className="medco-input"
              placeholder="e.g. 9876543210 or user@gmail.com"
              value={consultForm.contact}
              onChange={(e) => { setConsultForm({ ...consultForm, contact: e.target.value }); setContactError(false); }}
              style={{ marginBottom: '6px', borderColor: contactError ? '#ef4444' : undefined }}
              required
            />
            {contactError && <div style={{ color: '#ef4444', fontSize: '11px', marginBottom: '10px' }}>Invalid 10-digit phone or email</div>}

            <button type="submit" className="medco-btn-primary" style={{ width: '100%', borderRadius: '8px', marginTop: '8px', marginBottom: '8px' }}>
              Launch WebRTC Video Room (₹{getFeeForSpecialty(consultForm.speciality)})
            </button>
          </form>
          <button className="medco-btn-login" style={{ width: '100%', border: 'none' }} onClick={() => setConsultationModal(false)}>Cancel</button>
        </AccessibleModal>
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAndPersistPendingTarget(null);
        }}
        pendingFeatureLabel={pendingAuthTarget?.view ? PROTECTED_FEATURE_LABELS[pendingAuthTarget.view] : null}
        selectedRole={selectedRole}
        setSelectedRole={setSelectedRole}
        authRolePicked={authRolePicked}
        setAuthRolePicked={setAuthRolePicked}
        authMethod={authMethod}
        setAuthMethod={setAuthMethod}
        authName={authName}
        setAuthName={setAuthName}
        authEmail={authEmail}
        setAuthEmail={setAuthEmail}
        authPhone={authPhone}
        setAuthPhone={setAuthPhone}
        authPassword={authPassword}
        setAuthPassword={setAuthPassword}
        practitionerCode={practitionerCode}
        setPractitionerCode={setPractitionerCode}
        showPwd={showPwd}
        setShowPwd={setShowPwd}
        otpSent={otpSent}
        setOtpSent={setOtpSent}
        otpIsNewUser={otpIsNewUser}
        isFirstTimeNotice={isFirstTimeNotice}
        setIsFirstTimeNotice={setIsFirstTimeNotice}
        otpCode={otpCode}
        setOtpCode={setOtpCode}
        devOtpHint={devOtpHint}
        authLoading={authLoading}
        authError={loginError}
        setAuthError={setLoginError}
        onContinueEmail={handleCheckEmailContinue}
        onGoogleLogin={handleGoogleAuthLogin}
        onSendOtp={handleSendAuthOtp}
        onVerifyOtp={handleVerifyAuthOtp}
        onPasswordSignIn={handlePasswordAuthSignIn}
        onRegister={handleRegisterAuthAccount}
        onFillDemo={handleFillDemoAuth}
      />

      {/* Session Inactivity Timeout Warning Modal */}
      {sessionWarningSecsLeft !== null && isAuthenticated && (
        <AccessibleModal
          title="Session Timeout Warning"
          borderColor="#f59e0b"
          onClose={handleStaySignedIn}
        >
          <div style={{ display: 'grid', gap: '12px' }}>
            <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              For clinical data privacy, your MedCo session will automatically lock due to inactivity.
            </p>
            <div
              className="tabular-nums"
              style={{
                background: 'var(--bg-amber-soft, #fffbeb)',
                border: '1px solid #f59e0b',
                borderRadius: '10px',
                padding: '14px',
                textAlign: 'center',
                fontSize: '18px',
                fontWeight: 800,
                color: '#b45309'
              }}
            >
              Auto sign-out in {sessionWarningSecsLeft}s
            </div>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" className="medco-btn-login" onClick={() => handleLogout()}>
                Log Out Now
              </button>
              <button type="button" className="medco-btn-primary" onClick={handleStaySignedIn}>
                Stay Signed In
              </button>
            </div>
          </div>
        </AccessibleModal>
      )}

      {/* MedCo <-> Smartwatch Sync Handshake Overlay */}
      {watchHandshake && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: '76px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1200,
            background: '#062825',
            color: '#f8fafc',
            border: '1px solid #14b8a6',
            borderRadius: '14px',
            padding: '12px 18px',
            boxShadow: '0 16px 36px rgba(2, 6, 23, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            maxWidth: '92vw'
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <div className="medco-logo-icon" style={{ width: '32px', height: '32px', borderRadius: '8px' }}>
              <StethoscopeIcon size={16} />
            </div>
            <span className="medco-pulse-dot" />
            <WatchIcon size={18} />
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#99f6e4' }}>
              MedCo ↔ {watchHandshake.deviceName}
            </div>
            <div style={{ fontSize: '12px', color: '#e2e8f0' }}>{watchHandshake.detail}</div>
          </div>
        </div>
      )}

      {/* Toast Notification Stack */}
      {toasts.length > 0 && (
        <div className="medco-toast-stack" role="status" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`medco-toast ${toast.type}`}>
              <span>{toast.message}</span>
              <button
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontWeight: 700 }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {/* HIPAA / DPDP Clinical Telemetry Consent Notice */}
      {!consentAccepted && (
        <div className="medco-consent-banner" role="region" aria-label="Privacy and clinical telemetry consent">
          <div>
            <strong>Privacy &amp; Clinical Telemetry Notice:</strong> MedCo encrypts smartwatch BLE telemetry and AI triage sessions over HTTPS/JWT. For emergencies, always dial <strong>112 / 108</strong>.
          </div>
          <button className="medco-btn-primary" style={{ padding: '7px 14px', fontSize: '12px', borderRadius: '8px' }} onClick={() => setConsentAccepted(true)}>
            Acknowledge &amp; Continue
          </button>
        </div>
      )}

      {legalModal && (
        <AccessibleModal
          open={Boolean(legalModal)}
          onClose={() => setLegalModal(null)}
          title={
            legalModal === 'privacy'
              ? 'MedCo Privacy & DPDP Telemetry Policy'
              : legalModal === 'terms'
              ? 'Terms of Service & Clinical Disclaimer'
              : legalModal === 'telemedicine'
              ? 'Telemedicine Informed Consent'
              : 'Ayushman Bharat PM-JAY & Payment Refund Policy'
          }
        >
          <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: '16px' }}>
            {legalModal === 'privacy' && (
              <>
                <p><strong>Data Encryption &amp; Minimal Collection:</strong> Smartwatch BLE heart rate, blood pressure, and SpO2 streams are processed solely for clinical triage, trend analytics, and practitioner consultation.</p>
                <p><strong>Role-Based Isolation:</strong> Patient appointments and billing invoices are scoped exclusively to the authenticated patient, treating practitioners, and verified platform audit logs.</p>
              </>
            )}
            {legalModal === 'terms' && (
              <>
                <p><strong>Preliminary AI Guidance:</strong> The MedCo Personal Nurse AI suggests conservative OTC relief and department routing for mild symptoms. It does not replace physical physician examination or emergency hospital care.</p>
                <p><strong>Emergency Protocol:</strong> In case of chest pain, severe dyspnea, or critical vital spikes, immediately contact Indian emergency services at <strong>112 / 108</strong>.</p>
              </>
            )}
            {legalModal === 'telemedicine' && (
              <>
                <p><strong>2-Way WebRTC Video Consults:</strong> Live video/audio streams operate peer-to-peer with optional smartwatch vitals sharing, aligned with Telemedicine Practice Guidelines (India).</p>
                <p>Verified medical practitioners (NMC registered) retain sole authority to issue or modify digital prescriptions (Rx).</p>
              </>
            )}
            {legalModal === 'refund' && (
              <>
                <p><strong>Appointments &amp; Consultations:</strong> Cancelled appointments immediately release clinic slots. Verified online payments are logged with HMAC-SHA256 transaction signatures and official PDF tax receipts.</p>
                <p><strong>Ayushman Bharat (PM-JAY):</strong> Eligible ABHA / PM-JAY beneficiaries receive ₹0 cashless consultations inside Academic Sandbox Mode.</p>
              </>
            )}
          </div>
          <button type="button" className="medco-btn-primary" style={{ width: '100%' }} onClick={() => setLegalModal(null)}>
            Close
          </button>
        </AccessibleModal>
      )}

      {contactModalOpen && (
        <AccessibleModal
          open={contactModalOpen}
          onClose={() => setContactModalOpen(false)}
          title="Get in Touch with MedCo"
        >
          <form onSubmit={handleContactSubmit} style={{ display: 'grid', gap: '10px' }}>
            {contactTicket && (
              <div style={{ background: 'var(--bg-emerald-soft)', border: '1px solid var(--bg-accent)', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', fontWeight: 700 }}>
                Ticket {contactTicket.ticketId} sent! Emails dispatched to {contactTicket.email} &amp; {OWNER_ADMIN_EMAIL}.
              </div>
            )}
            <input
              required
              className="medco-input"
              placeholder="Your Full Name *"
              value={contactForm.name}
              onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
            />
            <input
              required
              type="email"
              className="medco-input"
              placeholder="Your Email Address *"
              value={contactForm.email}
              onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
            />
            <div className="medco-form-2col">
              <input
                type="tel"
                className="medco-input"
                placeholder="Phone (optional)"
                value={contactForm.phone}
                onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
              />
              <select
                className="medco-select"
                value={contactForm.topic}
                onChange={(e) => setContactForm({ ...contactForm, topic: e.target.value })}
              >
                <option value="General Support & Consultation">General Support</option>
                <option value="Appointment & Telehealth Help">Appointment Help</option>
                <option value="Smartwatch BLE Pairing">Smartwatch Help</option>
                <option value="Ayushman Bharat PM-JAY Query">Ayushman PM-JAY</option>
                <option value="Billing & Payment Receipt">Billing &amp; Invoices</option>
              </select>
            </div>
            <textarea
              required
              rows={3}
              className="medco-textarea"
              placeholder="Write your message..."
              value={contactForm.message}
              onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
            />
            <button type="submit" disabled={contactSending} className="medco-btn-primary" style={{ width: '100%' }}>
              {contactSending ? 'Sending...' : 'Send Message →'}
            </button>
          </form>
        </AccessibleModal>
      )}

      <footer className="medco-footer">
        <div className="medco-footer-inner">
          <div>
            <strong style={{ color: 'var(--text-heading)' }}>MedCo Smart Healthcare &amp; Telemetry Platform</strong> • Clinical Edition 2.0
            <span style={{ marginLeft: '10px', color: 'var(--text-muted)' }}>Emergency Helpline: 112 / 108</span>
          </div>
          <div className="medco-footer-links">
            <button type="button" className="medco-footer-link" onClick={() => setContactModalOpen(true)}>Get in Touch</button>
            <button type="button" className="medco-footer-link" onClick={() => setLegalModal('privacy')}>Privacy Policy</button>
            <button type="button" className="medco-footer-link" onClick={() => setLegalModal('terms')}>Terms &amp; Disclaimer</button>
            <button type="button" className="medco-footer-link" onClick={() => setLegalModal('telemedicine')}>Telemedicine Consent</button>
            <button type="button" className="medco-footer-link" onClick={() => setLegalModal('refund')}>PM-JAY &amp; Refund Policy</button>
            <button type="button" className="medco-footer-link" onClick={() => navigateTo('ayushman')}>Ayushman Portal</button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
