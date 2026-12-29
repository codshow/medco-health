import React, { useEffect } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  EyeIcon,
  EyeOffIcon,
  GoogleColorIcon,
  LockIcon,
  MailIcon,
  ShieldIcon,
  SparklesIcon,
  StethoscopeIcon,
  UserIcon
} from './Icons';

const ROLE_HIGHLIGHTS = {
  patient: {
    eyebrow: 'PATIENT HEALTH PORTAL',
    headline: 'Live smartwatch care, AI triage & instant doctor access.',
    points: [
      'BLE & Da Fit smartwatch sync for live BP, HR & Lead II ECG',
      'Bilingual AI Personal Nurse with Allergy Guard cross-checks',
      'Verified PDF prescriptions, refill alerts & WebRTC telehealth'
    ],
    badgeTitle: 'Private Clinical Vault',
    badgeSub: 'Protected by JWT sessions, HTTPS encryption & Allergy Guard'
  },
  doctor: {
    eyebrow: 'PRACTITIONER PORTAL',
    headline: 'Monitor live patient vitals & issue signed digital Rx.',
    points: [
      'Real-time abnormal vitals & 3-spike escalation alerts',
      'Configure custom BP / HR threshold limits per patient',
      'Publish verified prescriptions & manage duty availability'
    ],
    badgeTitle: 'JWT Role-Based Access Control',
    badgeSub: 'Credentialed clinician console • NMC Reg ID verified'
  },
  admin: {
    eyebrow: 'OWNER ADMIN GOVERNANCE',
    headline: 'Platform-wide billing, emails & security audit control.',
    points: [
      'Locked exclusively to kumarishav1456@gmail.com',
      'Inspect automated SMTP notifications & broadcast updates',
      'Monitor clinical revenue, registered accounts & audit logs'
    ],
    badgeTitle: 'Owner-Only Access Policy',
    badgeSub: 'Authenticated via kumarishav1456@gmail.com only'
  }
};

export default function AuthModal({
  open,
  onClose,
  selectedRole,
  setSelectedRole,
  authRolePicked,
  setAuthRolePicked,
  authMethod,
  setAuthMethod,
  authName,
  setAuthName,
  authEmail,
  setAuthEmail,
  authPhone,
  setAuthPhone,
  authPassword,
  setAuthPassword,
  practitionerCode,
  setPractitionerCode,
  showPwd,
  setShowPwd,
  otpSent,
  setOtpSent,
  otpIsNewUser,
  isFirstTimeNotice,
  setIsFirstTimeNotice,
  otpCode,
  setOtpCode,
  devOtpHint,
  authLoading,
  authError,
  setAuthError,
  onContinueEmail,
  onGoogleLogin,
  onSendOtp,
  onVerifyOtp,
  onPasswordSignIn,
  onRegister,
  onFillDemo,
  pendingFeatureLabel = null
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isRegisterView = authMethod === 'register';
  const showRoleChooser = !authRolePicked;
  const roleInfo = ROLE_HIGHLIGHTS[selectedRole] || ROLE_HIGHLIGHTS.patient;

  const switchTo = (method) => {
    setAuthError('');
    setIsFirstTimeNotice(false);
    if (method !== 'otp') {
      setOtpSent(false);
    }
    setAuthMethod(method);
  };

  return (
    <div
      className="medco-auth-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="MedCo Authentication"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="medco-auth-shell" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close login modal"
          className="medco-auth-close"
        >
          ✕
        </button>

        {/* Left Signature Editorial Panel */}
        <aside className="medco-auth-aside">
          <div className="medco-auth-aside-glow" aria-hidden="true" />
          <div className="medco-auth-aside-top">
            <div className="medco-auth-brand">
              <div className="medco-auth-brand-icon">
                <StethoscopeIcon size={20} />
              </div>
              <div>
                <div className="medco-auth-brand-name">MedCo</div>
                <div className="medco-auth-brand-sub">Smart Clinical Telemetry</div>
              </div>
            </div>

            <div className="medco-auth-editorial">
              <span className="medco-auth-eyebrow">{roleInfo.eyebrow}</span>
              <h2 className="medco-auth-aside-title">{roleInfo.headline}</h2>
              <ul className="medco-auth-points">
                {roleInfo.points.map((pt, idx) => (
                  <li key={idx}>
                    <span className="medco-auth-check">
                      <CheckCircleIcon size={15} />
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="medco-auth-security-box">
            <div className="medco-auth-security-icon">
              {selectedRole === 'doctor' ? <ShieldIcon size={16} /> : <SparklesIcon size={16} />}
            </div>
            <div>
              <div className="medco-auth-security-title">{roleInfo.badgeTitle}</div>
              <div className="medco-auth-security-sub">{roleInfo.badgeSub}</div>
            </div>
          </div>
        </aside>

        {/* Right Interactive Workspace */}
        <div className="medco-auth-main">
          <div className="medco-auth-main-body">
            {pendingFeatureLabel && (
              <div
                role="status"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  marginBottom: '12px',
                  borderRadius: '9999px',
                  background: '#ecfdf5',
                  border: '1px solid #99f6e4',
                  color: '#0f766e',
                  fontSize: '12px',
                  fontWeight: 700
                }}
              >
                <LockIcon size={13} /> Sign in required to access {pendingFeatureLabel}
              </div>
            )}
            <div className="medco-auth-header">
              <div className="medco-auth-step-label">
                {showRoleChooser
                  ? 'Step 1 • Select Account Type'
                  : isRegisterView
                  ? 'New Account Onboarding'
                  : 'Secure Member Access'}
              </div>
              <h3 className="medco-auth-heading">
                {showRoleChooser
                  ? isRegisterView
                    ? 'Join MedCo Healthcare'
                    : 'Sign in to MedCo'
                  : isRegisterView
                  ? selectedRole === 'doctor'
                    ? 'Create Practitioner Account'
                    : 'Create your free account'
                  : selectedRole === 'doctor'
                  ? 'Practitioner Portal Sign In'
                  : 'Sign in to MedCo'}
              </h3>
            </div>

            {showRoleChooser ? (
              <div className="medco-auth-role-wrap">
                <p className="medco-auth-muted">
                  Choose whether you are signing in as a <strong>Patient</strong> or a <strong>Verified Doctor</strong>:
                </p>
                <div className="medco-auth-role-grid">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('patient');
                      setAuthError('');
                      setAuthRolePicked(true);
                    }}
                    className="medco-auth-role-card patient"
                  >
                    <div className="medco-auth-role-icon patient">
                      <UserIcon size={20} />
                    </div>
                    <div className="medco-auth-role-title">
                      <span>Patient</span>
                      <ArrowRightIcon size={15} />
                    </div>
                    <p className="medco-auth-role-desc">
                      Stream smartwatch BP/HR, consult AI Personal Nurse, book specialists &amp; download Rx PDFs.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('doctor');
                      setAuthError('');
                      setAuthRolePicked(true);
                    }}
                    className="medco-auth-role-card doctor"
                  >
                    <div className="medco-auth-role-icon doctor">
                      <StethoscopeIcon size={20} />
                    </div>
                    <div className="medco-auth-role-title">
                      <span>Doctor</span>
                      <ArrowRightIcon size={15} />
                    </div>
                    <p className="medco-auth-role-desc">
                      Monitor patient telemetry, configure safety thresholds, approve refills &amp; issue prescriptions.
                    </p>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Role Pill Bar */}
                <div className="medco-auth-role-pill">
                  <div className="medco-auth-role-pill-left">
                    {selectedRole === 'doctor' ? <StethoscopeIcon size={15} /> : <UserIcon size={15} />}
                    <span>{selectedRole === 'doctor' ? 'Doctor Portal Account' : 'Patient Account'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setAuthRolePicked(false);
                    }}
                    className="medco-auth-link-btn"
                  >
                    <ArrowLeftIcon size={13} /> Change Role
                  </button>
                </div>

                {authError && <div className="medco-auth-error">{authError}</div>}

                {/* METHOD 1: EMAIL / PHONE CONTINUE + 2-COLUMN QUICK ACCESS */}
                {authMethod === 'email' ? (
                  <div className="medco-auth-section">
                    <form onSubmit={onContinueEmail} className="medco-auth-form">
                      <label className="medco-auth-label" htmlFor="medco-auth-identifier">
                        Email Address or 10-Digit Mobile
                      </label>
                      <div className="medco-auth-inline-row">
                        <input
                          id="medco-auth-identifier"
                          required
                          type="text"
                          value={authEmail}
                          onChange={(e) => {
                            setAuthEmail(e.target.value);
                            setAuthError('');
                          }}
                          placeholder="you@example.com or 9876543210"
                          className="medco-input medco-auth-input-lg"
                        />
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="medco-btn-primary medco-auth-continue-btn"
                        >
                          <span>{authLoading ? 'Checking...' : 'Continue'}</span>
                          <ArrowRightIcon size={15} />
                        </button>
                      </div>
                    </form>

                    <div className="medco-auth-divider">
                      <span />
                      <p>OR QUICK ACCESS WITH</p>
                      <span />
                    </div>

                    <div className="medco-auth-quick-grid">
                      <button
                        type="button"
                        disabled={authLoading}
                        onClick={onGoogleLogin}
                        className="medco-auth-quick-btn"
                      >
                        <GoogleColorIcon size={16} />
                        <span>Google Account</span>
                      </button>

                      <button
                        type="button"
                        disabled={authLoading}
                        onClick={() => {
                          if (authEmail.trim() && (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail.trim()) || /^[6-9]\d{9}$/.test(authEmail.trim()))) {
                            switchTo('otp');
                            onSendOtp();
                          } else {
                            switchTo('otp');
                          }
                        }}
                        className="medco-auth-quick-btn"
                      >
                        <MailIcon size={16} />
                        <span>6-Digit OTP</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => switchTo('password')}
                      className="medco-auth-subtle-btn"
                    >
                      <LockIcon size={14} />
                      <span>Sign in using Password</span>
                    </button>

                    {onFillDemo && (
                      <button
                        type="button"
                        disabled={authLoading}
                        onClick={onFillDemo}
                        className="medco-auth-demo-btn"
                      >
                        {selectedRole === 'doctor'
                          ? 'Fill Demo Doctor Credentials (doctor@medco.in)'
                          : 'Fill Demo Patient Credentials (patient@medco.in)'}
                      </button>
                    )}
                  </div>
                ) : authMethod === 'otp' ? (
                  <form onSubmit={onVerifyOtp} className="medco-auth-form">
                    <div className="medco-auth-label-row">
                      <label className="medco-auth-label" htmlFor="medco-otp-identifier">
                        Email Address or 10-Digit Mobile
                      </label>
                      <button type="button" onClick={() => switchTo('email')} className="medco-auth-link-btn">
                        &larr; All login options
                      </button>
                    </div>
                    <input
                      id="medco-otp-identifier"
                      required
                      type="text"
                      value={authEmail}
                      onChange={(e) => {
                        setAuthEmail(e.target.value);
                        if (otpSent) setOtpSent(false);
                      }}
                      placeholder="you@example.com or 9876543210"
                      className="medco-input medco-auth-input-lg"
                    />

                    {!otpSent ? (
                      <button
                        type="button"
                        onClick={onSendOtp}
                        disabled={authLoading}
                        className="medco-btn-primary medco-auth-submit-full"
                      >
                        {authLoading ? 'Sending OTP...' : 'Send 6-Digit OTP →'}
                      </button>
                    ) : (
                      <>
                        {otpIsNewUser && (
                          <div className="medco-auth-notice">
                            First time here! Complete your details below to create your MedCo account.
                          </div>
                        )}
                        {selectedRole === 'doctor' && (
                          <input
                            value={practitionerCode || ''}
                            onChange={(e) => setPractitionerCode && setPractitionerCode(e.target.value)}
                            placeholder="Clinic / NMC Invite Code (for new Doctor accounts)"
                            className="medco-input"
                          />
                        )}
                        <input
                          required={Boolean(otpIsNewUser)}
                          value={authName}
                          onChange={(e) => setAuthName(e.target.value)}
                          placeholder={otpIsNewUser ? 'Full Name (required to create account) *' : 'Full Name (optional)'}
                          className="medco-input"
                        />
                        <div className="medco-auth-inline-row">
                          <input
                            required
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            placeholder="6-Digit OTP"
                            className="medco-input medco-auth-otp-input"
                          />
                          <button
                            type="button"
                            onClick={onSendOtp}
                            disabled={authLoading}
                            className="medco-btn-secondary"
                          >
                            Resend
                          </button>
                        </div>
                        {devOtpHint && <div className="medco-auth-otp-hint">{devOtpHint}</div>}
                        <button
                          type="submit"
                          disabled={authLoading}
                          className={`medco-btn-primary medco-auth-submit-full ${otpIsNewUser ? 'accent-warm' : ''}`}
                        >
                          {authLoading ? 'Verifying...' : otpIsNewUser ? 'Verify OTP & Create Account →' : 'Verify & Sign In →'}
                        </button>
                      </>
                    )}

                    <button type="button" onClick={() => switchTo('password')} className="medco-auth-text-switch">
                      Use Password instead
                    </button>
                  </form>
                ) : authMethod === 'password' ? (
                  <form onSubmit={onPasswordSignIn} className="medco-auth-form">
                    <div className="medco-auth-label-row">
                      <label className="medco-auth-label" htmlFor="medco-pwd-identifier">
                        Email Address or Phone
                      </label>
                      <button type="button" onClick={() => switchTo('email')} className="medco-auth-link-btn">
                        &larr; All login options
                      </button>
                    </div>
                    <input
                      id="medco-pwd-identifier"
                      required
                      type="text"
                      value={authEmail}
                      onChange={(e) => {
                        setAuthEmail(e.target.value);
                        setAuthError('');
                      }}
                      placeholder="you@example.com or 9876543210"
                      className="medco-input medco-auth-input-lg"
                    />

                    <div>
                      <label className="medco-auth-label" htmlFor="medco-pwd-secret">
                        Password
                      </label>
                      <div className="medco-auth-pwd-wrap">
                        <input
                          id="medco-pwd-secret"
                          required
                          type={showPwd ? 'text' : 'password'}
                          value={authPassword}
                          onChange={(e) => {
                            setAuthPassword(e.target.value);
                            setAuthError('');
                          }}
                          placeholder="Password (min 6 chars)"
                          className="medco-input medco-auth-input-lg medco-auth-pwd-input"
                        />
                        <button
                          type="button"
                          aria-label={showPwd ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPwd((v) => !v)}
                          className="medco-auth-eye-btn"
                        >
                          {showPwd ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={authLoading}
                      className="medco-btn-primary medco-auth-submit-full"
                    >
                      {authLoading ? 'Signing in...' : 'Sign In →'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        switchTo('otp');
                        if (authEmail.trim() && (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail.trim()) || /^[6-9]\d{9}$/.test(authEmail.trim()))) {
                          onSendOtp();
                        }
                      }}
                      className="medco-btn-secondary medco-auth-submit-full"
                    >
                      Log in with 6-Digit OTP instead
                    </button>

                    {onFillDemo && (
                      <button
                        type="button"
                        disabled={authLoading}
                        onClick={onFillDemo}
                        className="medco-auth-demo-btn"
                      >
                        {selectedRole === 'doctor'
                          ? 'Fill Demo Doctor Credentials (doctor@medco.in)'
                          : 'Fill Demo Patient Credentials (patient@medco.in)'}
                      </button>
                    )}
                  </form>
                ) : (
                  <div className="medco-auth-section">
                    {isFirstTimeNotice && (
                      <div className="medco-auth-notice">
                        First time here! Create your free MedCo account to save clinical telemetry &amp; Rx records.
                      </div>
                    )}
                    <form onSubmit={onRegister} className="medco-auth-form">
                      <div className="medco-auth-reg-grid">
                        <div>
                          <label className="medco-auth-label" htmlFor="medco-reg-name">Full Name *</label>
                          <input
                            id="medco-reg-name"
                            required
                            value={authName}
                            onChange={(e) => setAuthName(e.target.value)}
                            placeholder="Full name"
                            className="medco-input"
                          />
                        </div>
                        <div>
                          <label className="medco-auth-label" htmlFor="medco-reg-phone">Mobile (optional)</label>
                          <input
                            id="medco-reg-phone"
                            type="tel"
                            value={authPhone}
                            onChange={(e) => setAuthPhone(e.target.value)}
                            placeholder="10-digit mobile"
                            className="medco-input"
                          />
                        </div>
                      </div>

                      <div className="medco-auth-reg-grid">
                        <div>
                          <label className="medco-auth-label" htmlFor="medco-reg-email">Email Address *</label>
                          <input
                            id="medco-reg-email"
                            required
                            type="email"
                            value={authEmail}
                            onChange={(e) => setAuthEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="medco-input"
                          />
                        </div>
                        <div>
                          <label className="medco-auth-label" htmlFor="medco-reg-pwd">Create Password *</label>
                          <div className="medco-auth-pwd-wrap">
                            <input
                              id="medco-reg-pwd"
                              required
                              type={showPwd ? 'text' : 'password'}
                              value={authPassword}
                              onChange={(e) => setAuthPassword(e.target.value)}
                              placeholder="Min 6 chars"
                              className="medco-input medco-auth-pwd-input"
                            />
                            <button
                              type="button"
                              aria-label={showPwd ? 'Hide password' : 'Show password'}
                              onClick={() => setShowPwd((v) => !v)}
                              className="medco-auth-eye-btn"
                            >
                              {showPwd ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
                            </button>
                          </div>
                        </div>
                      </div>

                      {selectedRole === 'doctor' && (
                        <div>
                          <label className="medco-auth-label" htmlFor="medco-reg-invite">Clinic / NMC Invite Code *</label>
                          <input
                            id="medco-reg-invite"
                            required
                            value={practitionerCode || ''}
                            onChange={(e) => setPractitionerCode && setPractitionerCode(e.target.value)}
                            placeholder="Enter verified clinic invite code"
                            className="medco-input"
                          />
                        </div>
                      )}

                      <div className="medco-auth-quick-grid">
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="medco-btn-primary medco-auth-submit-full accent-warm"
                        >
                          {authLoading ? 'Creating...' : 'Create Account →'}
                        </button>
                        <button
                          type="button"
                          disabled={authLoading}
                          onClick={onGoogleLogin}
                          className="medco-auth-quick-btn"
                        >
                          <GoogleColorIcon size={16} />
                          <span>Sign up with Google</span>
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Bottom Onboarding Toggle Pill */}
          <div className="medco-auth-footer-pill">
            {isRegisterView ? (
              <>
                <span>Already have a MedCo account?</span>
                <button
                  type="button"
                  onClick={() => switchTo('email')}
                  className="medco-auth-footer-btn secondary"
                >
                  Sign In Instead
                </button>
              </>
            ) : (
              <>
                <span>New here? Create your free MedCo account</span>
                <button
                  type="button"
                  onClick={() => {
                    if (!authRolePicked) setAuthRolePicked(true);
                    switchTo('register');
                  }}
                  className="medco-auth-footer-btn primary"
                >
                  Create Account
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
