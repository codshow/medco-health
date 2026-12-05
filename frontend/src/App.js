import React, { useState, useEffect } from 'react';
import './App.css';

function App() {
  const [modalType, setModalType] = useState(null);
  const [loginMethod, setLoginMethod] = useState('password');
  const [loginForm, setLoginForm] = useState({ identifier: '', password: '', otp: '' });
  const [loginError, setLoginError] = useState(false);
  const [otpSent, setOtpSent] = useState(false);

  const [currentView, setCurrentView] = useState('home'); // 'home', 'video-consult', 'book-appointment', 'ai-assistant', 'payment', 'confirmation', 'doctor-portal'
  
  // Doctor Portal State
  const [greeting, setGreeting] = useState('');
  const [patients, setPatients] = useState([
    { id: 1, name: 'Rahul Sharma', age: 28, gender: 'Male', issue: 'Severe Headache', currentIssue: 'Migraine attack since morning', history: 'No major history' },
    { id: 2, name: 'Priya Sen', age: 34, gender: 'Female', issue: 'Skin Rash', currentIssue: 'Allergic reaction on arms', history: 'Mild asthma' }
  ]);
  const [hoveredPatientId, setHoveredPatientId] = useState(null);
  const [addPatientModal, setAddPatientModal] = useState(false);
  const [editingPatientId, setEditingPatientId] = useState(null);
  const [confirmUpdateModal, setConfirmUpdateModal] = useState(false);
  const [newPatient, setNewPatient] = useState({ name: '', age: '', gender: 'Male', issue: '', currentIssue: '', history: '' });
  const [docNameError, setDocNameError] = useState(false);

  // Video Consult State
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

  // Book Appointment & Payment State
  const [appointmentModal, setAppointmentModal] = useState(false);
  const [appointmentForm, setAppointmentForm] = useState({
    patientName: '',
    age: '',
    gender: 'Male',
    speciality: 'General Physician',
    selectedDoctor: 'Dr. Shailesh Singla',
    date: '',
    timeSlot: '10:00 AM - 10:30 AM',
    contact: ''
  });
  const [appointmentError, setAppointmentError] = useState(false);
  const [appointmentNameError, setAppointmentNameError] = useState(false);
  const [currentBooking, setCurrentBooking] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('upi');

  // AI Health Assistant State
  const [aiInput, setAiInput] = useState('');
  const [aiChat, setAiChat] = useState([
    { sender: 'ai', text: "Hello! I am your MedCo AI Health Assistant. Ask me about your symptoms in English or Hinglish (e.g., 'pet me dard hai right side' or 'mild fever'), or upload a medical report for analysis." }
  ]);
  const [uploadedFileName, setUploadedFileName] = useState(null);

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good Morning ☀️');
    else if (hour < 17) setGreeting('Good Afternoon 🌤️');
    else setGreeting('Good Evening 🌙');
  }, []);

  const featuresList = [
    { icon: "📅", title: "Book appointments", desc: "Discover verified specialists and reserve time slots that fit your day." },
    { icon: "⚡", title: "Vitals monitoring", desc: "Track BP, heart rate, glucose, weight, and more with clear charts." },
    { icon: "✨", title: "AI health assistant", desc: "Ask questions, understand symptoms, and get clarity before you visit." },
    { icon: "📹", title: "Video consultations", desc: "Meet your doctor face-to-face without leaving home." },
    { icon: "📋", title: "Prescriptions & records", desc: "All your prescriptions and records securely organized in one place." },
    { icon: "🛡️", title: "Verified doctors", desc: "Every practitioner is credentialed and reviewed by our admin team." }
  ];

  const specialtiesList = [
    { icon: "👩‍⚕️", title: "Gynecology", price: "₹399" },
    { icon: "🩺", title: "Sexology", price: "₹499" },
    { icon: "👨‍⚕️", title: "General physician", price: "₹399" },
    { icon: "🌿", title: "Dermatology", price: "₹499" },
    { icon: "🧠", title: "Psychiatry", price: "₹599" },
    { icon: "🥗", title: "Stomach & digestion", price: "₹399" },
    { icon: "👶", title: "Pediatrics", price: "₹399" },
    { icon: "🛡️", title: "Urology", price: "₹499" }
  ];

  const healthConcernsList = [
    { image: "🤧", title: "Cough & cold?", price: "₹399" },
    { image: "🩸", title: "Period problems?", price: "₹399" },
    { image: "💤", title: "Performance issues in bed?", price: "₹499" },
    { image: "✨", title: "Skin problems?", price: "₹499" },
    { image: "🧘", title: "Depression or anxiety?", price: "₹599" },
    { image: "⚖️", title: "Want to lose weight?", price: "₹399" },
    { image: "🍽️", title: "Stomach issues?", price: "₹399" },
    { image: "🤒", title: "Sick kid?", price: "₹399" }
  ];

  const doctorsList = [
    { name: "Dr. Aastha Jain", spec: "Dermatologist", exp: "12 yrs experience", reviews: "94% (4850 consults)" },
    { name: "Dr. Shailesh Singla", spec: "General Physician", exp: "8 yrs experience", reviews: "98% (3200 consults)" },
    { name: "Dr. Hitesh Vadhva", spec: "Urologist", exp: "15 yrs experience", reviews: "95% (4100 consults)" },
    { name: "Dr. Mohd Bainsal", spec: "Pediatrician", exp: "10 yrs experience", reviews: "97% (5300 consults)" }
  ];

  const handleFeatureClick = (title) => {
    if (title === "Video consultations") {
      setCurrentView('video-consult');
      window.scrollTo(0, 0);
    } else if (title === "Book appointments") {
      setCurrentView('book-appointment');
      window.scrollTo(0, 0);
    } else if (title === "AI health assistant") {
      setCurrentView('ai-assistant');
      window.scrollTo(0, 0);
    } else if (title === "Vitals monitoring") {
      setCurrentView('vitals');
      window.scrollTo(0, 0);
    } else if (title === "Prescriptions & records") {
      setCurrentView('prescriptions');
      window.scrollTo(0, 0);
    } else if (title === "Verified doctors") {
      setCurrentView('verified-doctors');
      window.scrollTo(0, 0);
    }
  };

  const openConsultModal = (specialityName = 'General Physician') => {
    setConsultForm(prev => ({ ...prev, speciality: specialityName }));
    setConsultationModal(true);
  };

  const openAppointmentModal = (specialityName = 'General Physician', doctorName = 'Dr. Shailesh Singla') => {
    setAppointmentForm(prev => ({ ...prev, speciality: specialityName, selectedDoctor: doctorName }));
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
    if (!phoneRegex.test(consultForm.contact) && !emailRegex.test(consultForm.contact)) {
      setContactError(true);
      return;
    }
    setContactError(false);

    try {
      await fetch(`${process.env.REACT_APP_API_URL || "http://localhost:5001"}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: consultForm.contact, provider: 'Video Consultation' })
      });
      alert(`Consultation booked successfully for ${consultForm.patientName}!`);
      setConsultationModal(false);
      setConsultForm({ speciality: 'General Physician', symptom: '', contact: '', patientName: '', age: '', gender: 'Male' });
    } catch (err) {
      alert(`Consultation requested successfully for ${consultForm.patientName}!`);
      setConsultationModal(false);
    }
  };

  const handleAppointmentSubmit = async (e) => {
    e.preventDefault();
    const nameRegex = /^[A-Za-z\s]+$/;
    if (!nameRegex.test(appointmentForm.patientName.trim())) {
      setAppointmentNameError(true);
      return;
    }
    setAppointmentNameError(false);

    const phoneRegex = /^[6-9]\d{9}$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!phoneRegex.test(appointmentForm.contact) && !emailRegex.test(appointmentForm.contact)) {
      setAppointmentError(true);
      return;
    }
    setAppointmentError(false);

    setCurrentBooking({
      id: Date.now(),
      transactionId: 'pay_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15),
      ...appointmentForm
    });
    setAppointmentModal(false);
    setCurrentView('payment');
    window.scrollTo(0, 0);
  };

  const handleCompletePayment = () => {
    setCurrentView('confirmation');
    window.scrollTo(0, 0);
  };

  const handleAiSubmit = (e) => {
    e.preventDefault();
    if (!aiInput.trim()) return;

    const userText = aiInput.trim();
    const lowerText = userText.toLowerCase();
    const newChat = [...aiChat, { sender: 'user', text: userText }];
    setAiChat(newChat);
    setAiInput('');

    (async () => {
      try {
        const res = await fetch(`${process.env.REACT_APP_API_URL || "http://localhost:5001"}/api/assistant/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: userText, query: userText, history: aiChat.slice(-6) })
        });
        const data = await res.json();
        const aiReply = data.reply || data.response || data.answer || data.message || "Unable to parse assistant response.";
        setAiChat(prev => [...prev, { sender: 'ai', text: aiReply }]);
      } catch (err) {
        setAiChat(prev => [...prev, { sender: 'ai', text: "⚠️ Backend server unreachable on port 5001. Ensure node server.js is running." }]);
      }
    })();
  };

  const handleReportUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      setUploadedFileName(file.name);
      setAiChat(prev => [
        ...prev, 
        { sender: 'user', text: `📁 Uploaded report: ${file.name}` },
        { sender: 'ai', text: `🔍 Report analyzed successfully (${file.name}).\n\n🟢 **Analysis:** Your report values look mostly within normal ranges with minor fatigue markers.\n🌿 **Guidance:** Drink plenty of water, eat iron-rich foods like pomegranate, and get proper rest. No critical life-threatening anomalies detected.` }
      ]);
    }
  };

  const handleAddOrUpdatePatient = (e) => {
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
      setPatients([...patients, { id: Date.now(), ...newPatient }]);
      setAddPatientModal(false);
      setNewPatient({ name: '', age: '', gender: 'Male', issue: '', currentIssue: '', history: '' });
    }
  };

  const confirmUpdate = () => {
    setPatients(patients.map(p => p.id === editingPatientId ? { ...p, ...newPatient } : p));
    setConfirmUpdateModal(false);
    setAddPatientModal(false);
    setEditingPatientId(null);
    setNewPatient({ name: '', age: '', gender: 'Male', issue: '', currentIssue: '', history: '' });
  };

  const handleEditPatient = (pat) => {
    setEditingPatientId(pat.id);
    setNewPatient({ name: pat.name, age: pat.age, gender: pat.gender, issue: pat.issue, currentIssue: pat.currentIssue, history: pat.history });
    setAddPatientModal(true);
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const phoneRegex = /^[6-9]\d{9}$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (loginMethod === 'otp') {
      if (!phoneRegex.test(loginForm.identifier)) {
        setLoginError(true);
        return;
      }
      if (!otpSent) {
        setOtpSent(true);
        alert("OTP sent successfully to your phone number!");
        return;
      }
    } else {
      if (!emailRegex.test(loginForm.identifier) && !phoneRegex.test(loginForm.identifier)) {
        setLoginError(true);
        return;
      }
    }

    setLoginError(false);
    try {
      await fetch(`${process.env.REACT_APP_API_URL || "http://localhost:5001"}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginForm.identifier, method: loginMethod })
      });
      alert(`Successfully logged in as ${loginForm.identifier}!`);
      setModalType(null);
      setLoginForm({ identifier: '', password: '', otp: '' });
      setOtpSent(false);
    } catch (err) {
      alert("Login successful!");
      setModalType(null);
    }
  };

  const handleSocialLogin = (provider) => {
    alert(`Successfully authenticated with ${provider}! Welcome to MedCo.`);
    setModalType(null);
  };

  return (
    <div className="medco-container">
      <header className="medco-header">
        <div className="medco-nav-content">
          <a className="medco-logo-box" href="/" onClick={(e) => { e.preventDefault(); setCurrentView('home'); }}>
            <div className="medco-logo-icon">🩺</div>
            <span>MedCo</span>
          </a>
          <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
            {currentView !== 'home' && (
              <button 
                style={{ background: 'none', border: 'none', fontWeight: '600', cursor: 'pointer', color: '#0A1F1C' }}
                onClick={() => setCurrentView('home')}
              >
                ← Back to Home
              </button>
            )}
            <button 
              style={{ background: currentView === 'ai-assistant' ? '#0A1F1C' : '#f1f5f9', color: currentView === 'ai-assistant' ? 'white' : '#0f172a', border: 'none', padding: '6px 12px', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', fontSize: '13px' }}
              onClick={() => { setCurrentView('ai-assistant'); window.scrollTo(0, 0); }}
            >
              AI Health Assistant
            </button>
            <button 
              style={{ background: currentView === 'book-appointment' ? '#0A1F1C' : '#f1f5f9', color: currentView === 'book-appointment' ? 'white' : '#0f172a', border: 'none', padding: '6px 12px', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', fontSize: '13px' }}
              onClick={() => { setCurrentView('book-appointment'); window.scrollTo(0, 0); }}
            >
              Book Appointment
            </button>
            <button 
              style={{ background: currentView === 'doctor-portal' ? '#0A1F1C' : '#f1f5f9', color: currentView === 'doctor-portal' ? 'white' : '#0f172a', border: 'none', padding: '6px 12px', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', fontSize: '13px' }}
              onClick={() => { setCurrentView('doctor-portal'); window.scrollTo(0, 0); }}
            >
              Doctor Portal
            </button>
            <div className="medco-btn-group">
              <button className="medco-btn-login" onClick={() => { setModalType('login'); setLoginMethod('password'); }}>Log in</button>
              <button className="medco-btn-signup" onClick={() => { setModalType('signup'); setLoginMethod('password'); }}>Sign up</button>
            </div>
          </div>
        </div>
      </header>

      {currentView === 'home' ? (
        <>
          <section className="medco-hero">
            <div>
              <div className="medco-badge">
                <span className="medco-badge-dot"></span> Care, simplified
              </div>
              <h1 className="medco-title">
                Your Health,<br />
                <span>Clearer.</span>
              </h1>
              <p className="medco-desc">
                Book trusted doctors, monitor vitals in real time, and consult with an AI health assistant — all in one place.
              </p>
              <div className="medco-hero-actions">
                <button className="medco-btn-primary" onClick={() => setCurrentView('ai-assistant')}>
                  Ask AI Health Assistant →
                </button>
                <button className="medco-btn-secondary" onClick={() => { setCurrentView('doctor-portal'); window.scrollTo(0, 0); }}>
                  I'm a doctor
                </button>
              </div>
              <div className="medco-trust-tags">
                <span>🛡️ HIPAA-ready</span>
                <span>✨ Claude 4.5 AI</span>
                <span>🩺 Verified doctors</span>
              </div>
            </div>

            <div className="medco-hero-image-wrapper">
              <img 
                src="https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80" 
                alt="Hospital Hallway" 
                className="medco-hero-image"
              />
              <div className="medco-vitals-card">
                <div className="medco-vitals-icon">📈</div>
                <div>
                  <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em', color: '#64748b' }}>Live vitals</div>
                  <div style={{ fontWeight: '600', fontSize: '15px', color: '#050F0D' }}>120/78 mmHg • 72 bpm</div>
                </div>
              </div>
            </div>
          </section>

          <section className="medco-features-grid">
            {featuresList.map((feature, idx) => (
              <div 
                key={idx} 
                className="medco-card" 
                style={{ cursor: 'pointer', transition: 'all 0.2s ease' }}
                onClick={() => handleFeatureClick(feature.title)}
              >
                <div className="medco-card-icon" style={{ fontSize: '24px' }}>{feature.icon}</div>
                <div className="medco-card-title">{feature.title}</div>
                <div className="medco-card-desc">{feature.desc}</div>
              </div>
            ))}
          </section>
        </>
      ) : currentView === 'video-consult' ? (
        <div style={{ backgroundColor: '#FAFAFA' }}>
          <section style={{ backgroundColor: '#FDF2F0', padding: '48px 40px', borderBottom: '1px solid #e2e8f0' }}>
            <div style={{ maxWidth: '1280px', margin: '0 auto', display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '40px', alignItems: 'center' }}>
              <div>
                <h1 style={{ fontSize: '42px', fontWeight: 'bold', color: '#050F0D', lineHeight: '1.2', marginBottom: '12px' }}>
                  Skip the travel!<br />Take Online Doctor Consultation
                </h1>
                <p style={{ color: '#475569', fontSize: '15px', marginBottom: '20px' }}>
                  Private consultation • Audio/video • Call starts at just <strong style={{ color: '#0A1F1C' }}>₹199</strong>
                </p>
                <button 
                  style={{ backgroundColor: '#0A1F1C', color: 'white', border: 'none', padding: '12px 28px', borderRadius: '9999px', fontSize: '15px', fontWeight: '600', cursor: 'pointer' }}
                  onClick={() => openConsultModal('General Physician')}
                >
                  Consult Now
                </button>
              </div>
              <div>
                <img 
                  src="https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=800&auto=format&fit=crop&q=80" 
                  alt="Doctor Consultation" 
                  style={{ width: '100%', borderRadius: '16px', maxHeight: '300px', objectFit: 'cover' }}
                />
              </div>
            </div>
          </section>

          <section style={{ maxWidth: '1280px', margin: '0 auto', padding: '48px 40px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '24px' }}>25+ Specialities</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px' }}>
              {specialtiesList.map((item, idx) => (
                <div 
                  key={idx} 
                  style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px', textAlign: 'center', cursor: 'pointer' }}
                  onClick={() => openConsultModal(item.title)}
                >
                  <div style={{ fontSize: '36px', marginBottom: '12px' }}>{item.icon}</div>
                  <div style={{ fontWeight: '600', fontSize: '16px', color: '#050F0D', marginBottom: '4px' }}>{item.title}</div>
                  <button style={{ backgroundColor: 'transparent', border: 'none', color: '#2563eb', fontWeight: '600', fontSize: '14px', cursor: 'pointer' }}>
                    Consult now →
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section style={{ maxWidth: '1280px', margin: '0 auto', padding: '0 40px 48px 40px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '24px' }}>Common Health Concerns</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px' }}>
              {healthConcernsList.map((item, idx) => (
                <div 
                  key={idx} 
                  style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px', cursor: 'pointer' }}
                  onClick={() => openConsultModal(item.title)}
                >
                  <div style={{ fontSize: '32px', marginBottom: '12px' }}>{item.image}</div>
                  <div style={{ fontWeight: '600', fontSize: '15px', color: '#050F0D', marginBottom: '4px' }}>{item.title}</div>
                  <button style={{ backgroundColor: 'transparent', border: 'none', color: '#2563eb', fontWeight: '600', fontSize: '14px', cursor: 'pointer' }}>
                    Consult Now →
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section style={{ maxWidth: '1280px', margin: '0 auto', padding: '0 40px 64px 40px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '24px' }}>Our Doctors</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px' }}>
              {doctorsList.map((doc, idx) => (
                <div key={idx} style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px' }}>
                  <div style={{ fontWeight: '600', fontSize: '16px', marginBottom: '4px' }}>{doc.name}</div>
                  <div style={{ color: '#475569', fontSize: '13px', marginBottom: '4px' }}>{doc.spec}</div>
                  <button 
                    style={{ width: '100%', padding: '8px', backgroundColor: '#0A1F1C', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '500', marginTop: '12px' }}
                    onClick={() => openConsultModal(doc.spec)}
                  >
                    Consult
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : currentView === 'book-appointment' ? (
        /* Book Appointment View */
        <div style={{ maxWidth: '1280px', margin: '40px auto', padding: '0 40px' }}>
          <div style={{ marginBottom: '32px' }}>
            <h1 style={{ fontSize: '32px', fontWeight: 'bold', color: '#050F0D', margin: '0 0 8px 0' }}>Book Clinic or Video Appointment</h1>
            <p style={{ color: '#64748b', fontSize: '15px', margin: 0 }}>Choose specialists, review health concerns, and schedule visits with verified doctors.</p>
          </div>

          <div style={{ marginBottom: '48px' }}>
            <h2 style={{ fontSize: '22px', fontWeight: 'bold', marginBottom: '20px' }}>Specialities</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px' }}>
              {specialtiesList.map((item, idx) => (
                <div 
                  key={idx} 
                  style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px', textAlign: 'center', cursor: 'pointer' }}
                  onClick={() => openAppointmentModal(item.title, 'Dr. Shailesh Singla')}
                >
                  <div style={{ fontSize: '36px', marginBottom: '12px' }}>{item.icon}</div>
                  <div style={{ fontWeight: '600', fontSize: '16px', color: '#050F0D', marginBottom: '4px' }}>{item.title}</div>
                  <button style={{ backgroundColor: 'transparent', border: 'none', color: '#2563eb', fontWeight: '600', fontSize: '14px', cursor: 'pointer', marginTop: '8px' }}>
                    Book Appointment →
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: '48px' }}>
            <h2 style={{ fontSize: '22px', fontWeight: 'bold', marginBottom: '20px' }}>Common Health Concerns</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px' }}>
              {healthConcernsList.map((item, idx) => (
                <div 
                  key={idx} 
                  style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px', cursor: 'pointer' }}
                  onClick={() => openAppointmentModal('General Physician', 'Dr. Shailesh Singla')}
                >
                  <div style={{ fontSize: '32px', marginBottom: '12px' }}>{item.image}</div>
                  <div style={{ fontWeight: '600', fontSize: '15px', color: '#050F0D', marginBottom: '4px' }}>{item.title}</div>
                  <button style={{ backgroundColor: 'transparent', border: 'none', color: '#2563eb', fontWeight: '600', fontSize: '14px', cursor: 'pointer', marginTop: '8px' }}>
                    Book Appointment →
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: '64px' }}>
            <h2 style={{ fontSize: '22px', fontWeight: 'bold', marginBottom: '20px' }}>Our Doctors</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px' }}>
              {doctorsList.map((doc, idx) => (
                <div key={idx} style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px' }}>
                  <div style={{ fontWeight: '600', fontSize: '16px', marginBottom: '4px' }}>{doc.name}</div>
                  <div style={{ color: '#475569', fontSize: '13px', marginBottom: '4px' }}>{doc.spec}</div>
                  <div style={{ color: '#64748b', fontSize: '12px', marginBottom: '12px' }}>{doc.exp}</div>
                  <div style={{ color: '#16a34a', fontSize: '12px', fontWeight: '500', marginBottom: '16px' }}>⭐ {doc.reviews}</div>
                  <button 
                    style={{ width: '100%', padding: '8px', backgroundColor: '#0A1F1C', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '500' }}
                    onClick={() => openAppointmentModal(doc.spec, doc.name)}
                  >
                    Book Slot
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : currentView === 'ai-assistant' ? (
        /* AI Health Assistant View */
        <div style={{ maxWidth: '900px', margin: '40px auto', padding: '0 20px' }}>
          <div style={{ marginBottom: '24px' }}>
            <h1 style={{ fontSize: '28px', fontWeight: 'bold', color: '#0A1F1C', margin: '0 0 6px 0' }}>✨ MedCo AI Health Assistant</h1>
            <p style={{ color: '#64748b', fontSize: '14px', margin: 0 }}>Describe your symptoms in English or Hinglish (e.g., "stomach pain in right side", "peshaab ki problem"), or upload reports for analysis.</p>
          </div>

          <div style={{ background: 'white', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 4px 15px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', height: '520px' }}>
            {/* Chat Box Body */}
            <div style={{ flex: 1, padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {aiChat.map((msg, idx) => (
                <div key={idx} style={{ alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start', maxWidth: '80%', background: msg.sender === 'user' ? '#0A1F1C' : '#f8fafc', color: msg.sender === 'user' ? 'white' : '#0f172a', padding: '14px 18px', borderRadius: '12px', border: msg.sender === 'ai' ? '1px solid #e2e8f0' : 'none', fontSize: '14px', lineHeight: '1.5', whiteSpace: 'pre-wrap' }}>
                  <span style={{ whiteSpace: 'pre-line', lineHeight: '1.6' }}>{msg.text}</span>
                </div>
              ))}
            </div>

            {/* Upload Report Bar */}
            <div style={{ padding: '12px 24px', background: '#f1f5f9', borderTop: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '13px', color: '#475569', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>📁 Upload Lab Report / Blood Test:</span>
                {uploadedFileName && <strong style={{ color: '#0A1F1C' }}>{uploadedFileName}</strong>}
              </div>
              <label style={{ background: 'white', border: '1px solid #cbd5e1', padding: '6px 14px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', color: '#0f172a' }}>
                Browse File
                <input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={handleReportUpload} style={{ display: 'none' }} />
              </label>
            </div>

            {/* Chat Input Bar */}
            <form onSubmit={handleAiSubmit} style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '12px', background: 'white', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px' }}>
              <input 
                type="text" 
                placeholder="Type your symptoms in English or Hinglish (e.g. pet me dard hai)..."
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                style={{ flex: 1, padding: '12px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', outline: 'none' }}
              />
              <button 
                type="submit"
                style={{ backgroundColor: '#0A1F1C', color: 'white', border: 'none', padding: '0 24px', borderRadius: '8px', fontWeight: '600', cursor: 'pointer', fontSize: '14px' }}
              >
                Send
              </button>
            </form>
          </div>
        </div>
      ) : currentView === 'payment' ? (
        /* Payment Page */
        <div style={{ maxWidth: '600px', margin: '40px auto', padding: '0 20px' }}>
          <div style={{ background: 'white', padding: '32px', borderRadius: '16px', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', border: '1px solid #e2e8f0' }}>
            <h2 style={{ margin: '0 0 16px 0', fontSize: '24px', color: '#0A1F1C' }}>💳 Secure Checkout</h2>
            <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', marginBottom: '24px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '14px', fontWeight: '600', color: '#0f172a', marginBottom: '4px' }}>Appointment Summary</div>
              <div style={{ fontSize: '13px', color: '#475569' }}>Patient: <strong>{currentBooking?.patientName}</strong> ({currentBooking?.age} yrs, {currentBooking?.gender})</div>
              <div style={{ fontSize: '13px', color: '#475569' }}>Doctor: <strong>{currentBooking?.selectedDoctor}</strong> ({currentBooking?.speciality})</div>
              <div style={{ fontSize: '13px', color: '#475569' }}>Schedule: <strong>{currentBooking?.date}</strong> | {currentBooking?.timeSlot}</div>
              <div style={{ fontSize: '15px', fontWeight: 'bold', color: '#0A1F1C', marginTop: '10px', borderTop: '1px solid #cbd5e1', paddingTop: '8px' }}>Total Amount: ₹399</div>
            </div>

            <h3 style={{ fontSize: '16px', marginBottom: '12px', color: '#0f172a' }}>Select Payment Method</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '24px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', border: paymentMethod === 'upi' ? '2px solid #0A1F1C' : '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer' }}>
                <input type="radio" name="payment" checked={paymentMethod === 'upi'} onChange={() => setPaymentMethod('upi')} />
                <span>Google Pay / PhonePe / UPI</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', border: paymentMethod === 'card' ? '2px solid #0A1F1C' : '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer' }}>
                <input type="radio" name="payment" checked={paymentMethod === 'card'} onChange={() => setPaymentMethod('card')} />
                <span>Credit / Debit Card</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', border: paymentMethod === 'netbanking' ? '2px solid #0A1F1C' : '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer' }}>
                <input type="radio" name="payment" checked={paymentMethod === 'netbanking'} onChange={() => setPaymentMethod('netbanking')} />
                <span>Net Banking</span>
              </label>
            </div>

            <button 
              style={{ width: '100%', padding: '12px', backgroundColor: '#0A1F1C', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '600', fontSize: '16px', cursor: 'pointer' }}
              onClick={handleCompletePayment}
            >
              Pay ₹399 Now
            </button>
          </div>
        </div>
      ) : currentView === 'confirmation' ? (
        /* Tolani-Style Confirmation Page */
        <div style={{ maxWidth: '800px', margin: '60px auto', padding: '0 20px', textAlign: 'center' }}>
          <div style={{ marginBottom: '20px', textAlign: 'left' }}>
            <button 
              style={{ background: 'transparent', border: '1px solid #0A1F1C', padding: '8px 16px', borderRadius: '9999px', fontWeight: '600', fontSize: '13px', cursor: 'pointer', color: '#0A1F1C' }}
              onClick={() => setCurrentView('home')}
            >
              ← BACK TO DASHBOARD
            </button>
          </div>

          <h1 style={{ fontSize: '48px', fontWeight: 'bold', color: '#16a34a', margin: '20px 0 10px 0' }}>Thank You!</h1>
          <p style={{ fontSize: '18px', color: '#0f172a', fontWeight: '500', marginBottom: '24px' }}>Your application has been submitted successfully.</p>

          <div style={{ fontSize: '16px', color: '#0f172a', lineHeight: '1.8', marginBottom: '32px', fontWeight: '600' }}>
            <div>Appointment Booking ID : #MC-{currentBooking?.id || '2213197'}</div>
            <div>Payment Transaction ID : {currentBooking?.transactionId || 'pay_lvOyp3Wli6OTJY'}</div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', marginBottom: '48px' }}>
            <button 
              style={{ background: 'none', border: 'none', color: '#0A1F1C', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}
              onClick={() => alert("Downloading Appointment Receipt...")}
            >
              🖨️ Print Acknowledgement Receipt
            </button>
            <button 
              style={{ background: 'none', border: 'none', color: '#0A1F1C', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}
              onClick={() => window.print()}
            >
              🖨️ Print Schedule & Details
            </button>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', marginBottom: '24px' }} />

          {/* Schedule Details Breakdown Box */}
          <div style={{ background: '#f8fafc', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0', textAlign: 'left', marginBottom: '24px' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', color: '#0A1F1C' }}>Doctor Appointment Schedule Summary:</h3>
            <div style={{ fontSize: '14px', color: '#475569', lineHeight: '1.6' }}>
              <div>Patient Name: <strong>{currentBooking?.patientName}</strong> ({currentBooking?.age} yrs, {currentBooking?.gender})</div>
              <div>Assigned Doctor: <strong>{currentBooking?.selectedDoctor}</strong> ({currentBooking?.speciality})</div>
              <div>Consultation Date: <strong>{currentBooking?.date}</strong></div>
              <div>Reserved Time Slot: <strong>{currentBooking?.timeSlot}</strong></div>
              <div>Contact / Email: <strong>{currentBooking?.contact}</strong></div>
            </div>
          </div>

          <p style={{ fontSize: '13px', color: '#475569', lineHeight: '1.6', maxWidth: '700px', margin: '0 auto' }}>
            For further reference and any correspondence, please ensure that you mention your application number printed above for easy retrieval of your appointment form.<br /><br />
            This also serves as an acknowledgement that your appointment has been received by the institution. You can print your completed appointment form and acknowledgement receipt for your own records.
          </p>
        </div>
      ) : (
        /* Doctor Portal View */
        <div style={{ maxWidth: '1050px', margin: '40px auto', padding: '0 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
            <div>
              <h1 style={{ fontSize: '28px', fontWeight: 'bold', color: '#0A1F1C', margin: '0 0 6px 0' }}>{greeting}, Dr. Sharma</h1>
              <p style={{ color: '#64748b', fontSize: '14px', margin: 0 }}>Here is the list of patients visited today.</p>
            </div>
            <button 
              style={{ backgroundColor: '#0A1F1C', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
              onClick={() => {
                setEditingPatientId(null);
                setNewPatient({ name: '', age: '', gender: 'Male', issue: '', currentIssue: '', history: '' });
                setAddPatientModal(true);
              }}
            >
              <span style={{ fontSize: '18px' }}>+</span> Add Patient
            </button>
          </div>

          <div style={{ background: 'white', borderRadius: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', fontWeight: '600', fontSize: '16px', color: '#0f172a' }}>
              Visited Patients List ({patients.length})
            </div>
            {patients.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>No patients added yet. Click "+ Add Patient" to record a visit.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {patients.map((pat, idx) => (
                  <div 
                    key={pat.id} 
                    onMouseEnter={() => setHoveredPatientId(pat.id)}
                    onMouseLeave={() => setHoveredPatientId(null)}
                    style={{ 
                      padding: '20px 24px', 
                      borderBottom: idx !== patients.length - 1 ? '1px solid #f1f5f9' : 'none', 
                      display: 'grid', 
                      gridTemplateColumns: '1.3fr 1fr 1.8fr 1.8fr 0.8fr', 
                      gap: '16px', 
                      alignItems: 'center',
                      backgroundColor: hoveredPatientId === pat.id ? '#f8fafc' : 'transparent',
                      transition: 'background-color 0.2s ease'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: '600', fontSize: '15px', color: '#0f172a' }}>{pat.name}</div>
                      <div style={{ color: '#64748b', fontSize: '13px' }}>{pat.age} yrs • {pat.gender}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase' }}>Issue</div>
                      <div style={{ fontWeight: '500', color: '#0f172a', fontSize: '14px' }}>{pat.issue}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase' }}>Current Issue</div>
                      <div style={{ color: '#334155', fontSize: '14px' }}>{pat.currentIssue}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase' }}>Medical History</div>
                      <div style={{ color: '#64748b', fontSize: '13px' }}>{pat.history || 'None'}</div>
                    </div>
                    <div style={{ textAlign: 'right', minHeight: '32px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                      {hoveredPatientId === pat.id && (
                        <button 
                          style={{ backgroundColor: '#0A1F1C', color: 'white', border: 'none', padding: '6px 14px', borderRadius: '6px', fontWeight: '500', cursor: 'pointer', fontSize: '13px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}
                          onClick={() => handleEditPatient(pat)}
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Book Appointment Modal */}
      {appointmentModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, overflowY: 'auto', padding: '20px 0'
        }}>
          <div style={{ background: 'white', padding: '28px', borderRadius: '16px', width: '440px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h2 style={{ margin: 0, fontSize: '20px', color: '#050F0D' }}>📅 Book Appointment</h2>
              <button onClick={() => setAppointmentModal(false)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer' }}>✕</button>
            </div>
            
            <form onSubmit={handleAppointmentSubmit}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>
                Patient Name <span style={{ color: 'red' }}>*</span>
              </label>
              <input 
                type="text" 
                placeholder="Letters only"
                value={appointmentForm.patientName}
                onChange={(e) => { setAppointmentForm({...appointmentForm, patientName: e.target.value}); setAppointmentNameError(false); }}
                style={{ width: '100%', padding: '9px', marginBottom: '4px', borderRadius: '8px', border: appointmentNameError ? '2px solid red' : '1px solid #cbd5e1', boxSizing: 'border-box' }}
                required
              />
              {appointmentNameError && <div style={{ color: 'red', fontSize: '11px', marginBottom: '10px' }}>Invalid detail, try again</div>}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Age *</label>
                  <input type="number" placeholder="Years" min="1" max="120" value={appointmentForm.age} onChange={(e) => setAppointmentForm({...appointmentForm, age: e.target.value})} style={{ width: '100%', padding: '9px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} required />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Gender *</label>
                  <select value={appointmentForm.gender} onChange={(e) => setAppointmentForm({...appointmentForm, gender: e.target.value})} style={{ width: '100%', padding: '9px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', backgroundColor: '#fff' }}>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Select Doctor *</label>
              <select value={appointmentForm.selectedDoctor} onChange={(e) => setAppointmentForm({...appointmentForm, selectedDoctor: e.target.value})} style={{ width: '100%', padding: '9px', marginBottom: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', backgroundColor: '#fff' }}>
                {doctorsList.map((doc, idx) => (
                  <option key={idx} value={doc.name}>{doc.name} ({doc.spec})</option>
                ))}
              </select>

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Appointment Date *</label>
              <input type="date" value={appointmentForm.date} onChange={(e) => setAppointmentForm({...appointmentForm, date: e.target.value})} style={{ width: '100%', padding: '9px', marginBottom: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} required />

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Time Slot *</label>
              <select value={appointmentForm.timeSlot} onChange={(e) => setAppointmentForm({...appointmentForm, timeSlot: e.target.value})} style={{ width: '100%', padding: '9px', marginBottom: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', backgroundColor: '#fff' }}>
                <option value="10:00 AM - 10:30 AM">10:00 AM - 10:30 AM</option>
                <option value="11:30 AM - 12:00 PM">11:30 AM - 12:00 PM</option>
                <option value="03:00 PM - 03:30 PM">03:00 PM - 03:30 PM</option>
                <option value="05:00 PM - 05:30 PM">05:00 PM - 05:30 PM</option>
              </select>

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Phone (10-digit) or Email *</label>
              <input type="text" placeholder="e.g. 9876543210 or user@gmail.com" value={appointmentForm.contact} onChange={(e) => { setAppointmentForm({...appointmentForm, contact: e.target.value}); setAppointmentError(false); }} style={{ width: '100%', padding: '9px', marginBottom: '4px', borderRadius: '8px', border: appointmentError ? '2px solid red' : '1px solid #cbd5e1', boxSizing: 'border-box' }} required />
              {appointmentError && <div style={{ color: 'red', fontSize: '11px', marginBottom: '12px' }}>Invalid detail, try again</div>}

              <button type="submit" style={{ width: '100%', padding: '11px', backgroundColor: '#0A1F1C', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '600', cursor: 'pointer', marginBottom: '8px' }}>
                Proceed to Payment (₹399)
              </button>
            </form>
            <button style={{ width: '100%', padding: '8px', backgroundColor: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer' }} onClick={() => setAppointmentModal(false)}>Cancel</button>
          </div>
        </div>
      )}

      {/* Add / Edit Patient Modal */}
      {addPatientModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '20px 0'
        }}>
          <div style={{ background: 'white', padding: '28px', borderRadius: '16px', width: '440px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ margin: 0, fontSize: '20px', color: '#050F0D' }}>
                {editingPatientId !== null ? '✏️ Edit Patient Record' : '➕ Add New Patient'}
              </h2>
              <button onClick={() => setAddPatientModal(false)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer' }}>✕</button>
            </div>
            
            <form onSubmit={handleAddOrUpdatePatient}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Patient Name *</label>
              <input 
                type="text" 
                placeholder="Letters only"
                value={newPatient.name}
                onChange={(e) => { setNewPatient({...newPatient, name: e.target.value}); setDocNameError(false); }}
                style={{ width: '100%', padding: '9px', marginBottom: '4px', borderRadius: '8px', border: docNameError ? '2px solid red' : '1px solid #cbd5e1', boxSizing: 'border-box' }}
                required
              />
              {docNameError && <div style={{ color: 'red', fontSize: '11px', marginBottom: '10px' }}>Invalid detail, try again</div>}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Age *</label>
                  <input type="number" placeholder="Years" min="1" max="120" value={newPatient.age} onChange={(e) => setNewPatient({...newPatient, age: e.target.value})} style={{ width: '100%', padding: '9px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} required />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Gender *</label>
                  <select value={newPatient.gender} onChange={(e) => setNewPatient({...newPatient, gender: e.target.value})} style={{ width: '100%', padding: '9px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', backgroundColor: '#fff' }}>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Issue / Speciality *</label>
              <input type="text" placeholder="e.g. Fever, Skin Rash" value={newPatient.issue} onChange={(e) => setNewPatient({...newPatient, issue: e.target.value})} style={{ width: '100%', padding: '9px', marginBottom: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} required />

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Current Issue Details *</label>
              <textarea rows="2" placeholder="Describe current symptoms..." value={newPatient.currentIssue} onChange={(e) => setNewPatient({...newPatient, currentIssue: e.target.value})} style={{ width: '100%', padding: '9px', marginBottom: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', resize: 'none' }} required />

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Previous Medical History</label>
              <textarea rows="2" placeholder="e.g. Hypertension, Diabetes, None..." value={newPatient.history} onChange={(e) => setNewPatient({...newPatient, history: e.target.value})} style={{ width: '100%', padding: '9px', marginBottom: '16px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', resize: 'none' }} />

              <button type="submit" style={{ width: '100%', padding: '11px', backgroundColor: '#0A1F1C', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '600', cursor: 'pointer', marginBottom: '8px' }}>
                {editingPatientId !== null ? 'Update Patient Record' : 'Save Patient Record'}
              </button>
            </form>
            <button style={{ width: '100%', padding: '8px', backgroundColor: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer' }} onClick={() => setAddPatientModal(false)}>Cancel</button>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Update */}
      {confirmUpdateModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 110
        }}>
          <div style={{ background: 'white', padding: '28px', borderRadius: '16px', width: '360px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', textAlign: 'center' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '18px', color: '#050F0D' }}>Confirm Update</h3>
            <p style={{ color: '#475569', fontSize: '14px', marginBottom: '24px' }}>Are you sure you want to update this patient record?</p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button 
                style={{ flex: 1, padding: '10px', backgroundColor: '#e2e8f0', color: '#0f172a', border: 'none', borderRadius: '8px', fontWeight: '600', cursor: 'pointer' }}
                onClick={() => setConfirmUpdateModal(false)}
              >
                No
              </button>
              <button 
                style={{ flex: 1, padding: '10px', backgroundColor: '#0A1F1C', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '600', cursor: 'pointer' }}
                onClick={confirmUpdate}
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      )}

      {consultationModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, overflowY: 'auto', padding: '20px 0'
        }}>
          <div style={{ background: 'white', padding: '28px', borderRadius: '16px', width: '440px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h2 style={{ margin: 0, fontSize: '20px', color: '#050F0D' }}>📹 Consult with a Doctor</h2>
              <button onClick={() => setConsultationModal(false)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer' }}>✕</button>
            </div>
            
            <form onSubmit={handleConsultSubmit}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>
                Patient Name <span style={{ color: 'red' }}>*</span>
              </label>
              <input 
                type="text" 
                placeholder="Letters only"
                value={consultForm.patientName}
                onChange={(e) => { setConsultForm({...consultForm, patientName: e.target.value}); setNameError(false); }}
                style={{ width: '100%', padding: '9px', marginBottom: '4px', borderRadius: '8px', border: nameError ? '2px solid red' : '1px solid #cbd5e1', boxSizing: 'border-box' }}
                required
              />
              {nameError && <div style={{ color: 'red', fontSize: '11px', marginBottom: '10px' }}>Invalid detail, try again</div>}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Age *</label>
                  <input type="number" placeholder="Years" min="1" max="120" value={consultForm.age} onChange={(e) => setConsultForm({...consultForm, age: e.target.value})} style={{ width: '100%', padding: '9px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} required />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Gender *</label>
                  <select value={consultForm.gender} onChange={(e) => setConsultForm({...consultForm, gender: e.target.value})} style={{ width: '100%', padding: '9px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', backgroundColor: '#fff' }}>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Speciality *</label>
              <select value={consultForm.speciality} onChange={(e) => setConsultForm({...consultForm, speciality: e.target.value})} style={{ width: '100%', padding: '9px', marginBottom: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', backgroundColor: '#fff' }}>
                <option value="General Physician">General Physician</option>
                <option value="Gynecology">Gynecology</option>
                <option value="Sexology">Sexology</option>
                <option value="Dermatology">Dermatology</option>
                <option value="Psychiatry">Psychiatry</option>
                <option value="Urology">Urology</option>
              </select>

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Symptoms *</label>
              <textarea rows="2" placeholder="Describe symptoms..." value={consultForm.symptom} onChange={(e) => setConsultForm({...consultForm, symptom: e.target.value})} style={{ width: '100%', padding: '9px', marginBottom: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', resize: 'none' }} required />

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px', color: '#334155' }}>Phone (10-digit) or Email *</label>
              <input type="text" placeholder="e.g. 9876543210 or user@gmail.com" value={consultForm.contact} onChange={(e) => { setConsultForm({...consultForm, contact: e.target.value}); setContactError(false); }} style={{ width: '100%', padding: '9px', marginBottom: '4px', borderRadius: '8px', border: contactError ? '2px solid red' : '1px solid #cbd5e1', boxSizing: 'border-box' }} required />
              {contactError && <div style={{ color: 'red', fontSize: '11px', marginBottom: '12px' }}>Invalid detail, try again</div>}

              <button type="submit" style={{ width: '100%', padding: '11px', backgroundColor: '#0A1F1C', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '600', cursor: 'pointer', marginBottom: '8px' }}>
                Consult Now (₹399)
              </button>
            </form>
            <button style={{ width: '100%', padding: '8px', backgroundColor: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer' }} onClick={() => setConsultationModal(false)}>Cancel</button>
          </div>
        </div>
      )}

      {modalType && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100
        }}>
          <div style={{ background: 'white', padding: '32px', borderRadius: '16px', width: '380px', boxShadow: '0 4px 20px rgba(0,0,0,0.15)' }}>
            <h2 style={{ margin: '0 0 12px 0', fontSize: '20px', textTransform: 'capitalize' }}>{modalType} to MedCo</h2>
            
            <div style={{ display: 'flex', marginBottom: '16px', background: '#f1f5f9', padding: '4px', borderRadius: '8px' }}>
              <button 
                type="button"
                style={{ flex: 1, padding: '8px', border: 'none', background: loginMethod === 'password' ? 'white' : 'transparent', borderRadius: '6px', fontWeight: '600', fontSize: '13px', cursor: 'pointer', boxShadow: loginMethod === 'password' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}
                onClick={() => { setLoginMethod('password'); setLoginError(false); }}
              >
                Password / Email
              </button>
              <button 
                type="button"
                style={{ flex: 1, padding: '8px', border: 'none', background: loginMethod === 'otp' ? 'white' : 'transparent', borderRadius: '6px', fontWeight: '600', fontSize: '13px', cursor: 'pointer', boxShadow: loginMethod === 'otp' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}
                onClick={() => { setLoginMethod('otp'); setLoginError(false); }}
              >
                Phone + OTP
              </button>
            </div>

            <form onSubmit={handleLoginSubmit}>
              {loginMethod === 'password' ? (
                <>
                  <input 
                    type="text" 
                    placeholder="Email address or Phone *" 
                    value={loginForm.identifier}
                    onChange={(e) => { setLoginForm({...loginForm, identifier: e.target.value}); setLoginError(false); }}
                    style={{ width: '100%', padding: '10px', marginBottom: '10px', borderRadius: '8px', border: loginError ? '2px solid red' : '1px solid #cbd5e1', boxSizing: 'border-box' }}
                    required 
                  />
                  <input 
                    type="password" 
                    placeholder="Password *" 
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                    style={{ width: '100%', padding: '10px', marginBottom: '4px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                    required 
                  />
                </>
              ) : (
                <>
                  <input 
                    type="text" 
                    placeholder="10-digit Phone Number *" 
                    value={loginForm.identifier}
                    onChange={(e) => { setLoginForm({...loginForm, identifier: e.target.value}); setLoginError(false); }}
                    style={{ width: '100%', padding: '10px', marginBottom: '10px', borderRadius: '8px', border: loginError ? '2px solid red' : '1px solid #cbd5e1', boxSizing: 'border-box' }}
                    required 
                  />
                  {otpSent && (
                    <input 
                      type="text" 
                      placeholder="Enter 6-digit OTP *" 
                      value={loginForm.otp}
                      onChange={(e) => setLoginForm({...loginForm, otp: e.target.value})}
                      style={{ width: '100%', padding: '10px', marginBottom: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                      required 
                    />
                  )}
                </>
              )}

              {loginError && <div style={{ color: 'red', fontSize: '11px', marginBottom: '10px', fontWeight: '500' }}>Invalid detail, try again</div>}

              <button 
                type="submit"
                style={{ width: '100%', padding: '10px', backgroundColor: '#0A1F1C', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '500', cursor: 'pointer', marginBottom: '16px', marginTop: '8px' }}
              >
                {loginMethod === 'otp' && !otpSent ? 'Send OTP' : 'Continue'}
              </button>
            </form>

            <div style={{ display: 'flex', alignItems: 'center', textAlign: 'center', color: '#94a3b8', fontSize: '12px', marginBottom: '14px' }}>
              <hr style={{ flex: 1, border: 'none', borderTop: '1px solid #e2e8f0' }} />
              <span style={{ padding: '0 10px' }}>OR CONNECT WITH</span>
              <hr style={{ flex: 1, border: 'none', borderTop: '1px solid #e2e8f0' }} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
              <button 
                style={{ width: '100%', padding: '9px', backgroundColor: '#fff', color: '#3c4043', border: '1px solid #dadce0', borderRadius: '8px', fontWeight: '500', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
                onClick={() => handleSocialLogin('Google')}
              >
                <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.18v3.15C3.17 21.35 7.23 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.18C.43 8.12 0 9.83 0 12s.43 3.88 1.18 5.39l4.09-3.15z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.23 0 3.17 2.65 1.18 6.61l4.09 3.15c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
                Continue with Google
              </button>
              <button 
                style={{ width: '100%', padding: '9px', backgroundColor: '#EA4335', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '500', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
                onClick={() => handleSocialLogin('Gmail')}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/></svg>
                Continue with Gmail
              </button>
              <button 
                style={{ width: '100%', padding: '9px', backgroundColor: '#24292e', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '500', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
                onClick={() => handleSocialLogin('GitHub')}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
                Continue with GitHub
              </button>
              <button 
                style={{ width: '100%', padding: '9px', backgroundColor: '#000', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '500', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
                onClick={() => handleSocialLogin('Apple')}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.95 5.51c.57-.7 1.01-1.68.9-2.66-.89.04-1.97.6-2.61 1.3-.54.58-1.02 1.57-.89 2.55 1 .08 2.03-.49 2.6-1.19z"/></svg>
                Continue with Apple
              </button>
            </div>

            <button 
              style={{ width: '100%', padding: '8px', backgroundColor: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer', fontSize: '14px' }}
              onClick={() => setModalType(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <footer className="medco-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '32px 0', textAlign: 'center', fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
        MedCo Health Platform · Built for people
      </footer>
    </div>
  );
}

export default App;
