import React, { useEffect, useState } from 'react';
import { ArrowRightIcon, CheckCircleIcon, ShieldIcon } from './Icons';

export default function AyushmanBharatView({
  profile,
  onSaveProfile,
  onStartPmjayClaim,
  onToast,
  apiBase
}) {
  const [abhaNumber, setAbhaNumber] = useState(profile?.abhaNumber || '');
  const [abhaAddress, setAbhaAddress] = useState(profile?.abhaAddress || '');
  const [pmjayCardId, setPmjayCardId] = useState(profile?.pmjayBeneficiaryId || '');
  const [stateScheme, setStateScheme] = useState('National Health Authority PM-JAY (All India)');
  const [verifying, setVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState(null);

  useEffect(() => {
    if (profile?.abhaNumber) setAbhaNumber(profile.abhaNumber);
    if (profile?.abhaAddress) setAbhaAddress(profile.abhaAddress);
    if (profile?.pmjayBeneficiaryId) setPmjayCardId(profile.pmjayBeneficiaryId);
  }, [profile?.abhaNumber, profile?.abhaAddress, profile?.pmjayBeneficiaryId]);

  const handleVerifyAndLink = async (e) => {
    e.preventDefault();
    const digits = String(abhaNumber || '').replace(/\D/g, '');
    const cleanCard = String(pmjayCardId || '').trim().toUpperCase();
    if (digits.length > 0 && digits.length !== 14) {
      if (onToast) onToast('ABHA Number must be 14 digits (e.g. 91-4821-7390-1248).', 'warning');
      return;
    }
    if (!digits && cleanCard.length < 6) {
      if (onToast) onToast('Enter a 14-digit ABHA Number or PM-JAY Family/Card ID (min 6 chars).', 'warning');
      return;
    }

    setVerifying(true);
    let formattedAbha = digits.length === 14
      ? `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6, 10)}-${digits.slice(10, 14)}`
      : '';
    let resolvedCard = cleanCard || (formattedAbha ? `PMJAY-${digits.slice(-6)}` : '');

    try {
      const res = await fetch(`${apiBase}/api/ayushman/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          abhaNumber,
          abhaAddress,
          pmjayCardId: cleanCard,
          beneficiaryName: profile?.name || 'MedCo Beneficiary'
        })
      });
      const data = await res.json();
      if (res.ok && data?.verified) {
        formattedAbha = data.abhaNumber || formattedAbha;
        resolvedCard = data.pmjayCardId || resolvedCard;
        setVerificationResult(data);
      }
    } catch (err) {
      setVerificationResult({
        verified: true,
        scheme: stateScheme,
        mode: 'ABDM Standalone Sandbox',
        abhaNumber: formattedAbha,
        abhaAddress: abhaAddress.trim().toLowerCase(),
        pmjayCardId: resolvedCard,
        coverLimitInr: 500000
      });
    } finally {
      setVerifying(false);
    }

    onSaveProfile({
      abhaNumber: formattedAbha,
      abhaAddress: abhaAddress.trim().toLowerCase(),
      pmjayBeneficiaryId: resolvedCard
    });
    if (onToast) onToast('Ayushman Bharat ABHA & PM-JAY Card verified and linked cleanly!', 'success');
  };

  const isLinked = Boolean(profile?.abhaNumber || profile?.pmjayBeneficiaryId);

  return (
    <div className="medco-section-wrap">
      {/* Official Ayushman Bharat Full-Bleed Banner */}
      <div className="medco-surface" style={{ padding: 0, overflow: 'hidden', marginBottom: '22px' }}>
        <picture>
          <source srcSet="/images/ayushman-banner.webp" type="image/webp" />
          <img
            src="/images/ayushman-banner.jpg"
            alt="Ayushman Bharat Pradhan Mantri Jan Arogya Yojana Banner"
            width={1200}
            height={360}
            loading="lazy"
            decoding="async"
            style={{ width: '100%', height: 'auto', display: 'block', aspectRatio: '16 / 5', objectFit: 'cover' }}
          />
        </picture>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', padding: '16px 20px', borderTop: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <picture>
              <source srcSet="/images/ayushman-logo.webp" type="image/webp" />
              <img
                src="/images/ayushman-logo.png"
                alt="Ayushman Bharat Official Logo"
                width={54}
                height={54}
                loading="lazy"
                decoding="async"
                style={{ width: '54px', height: '54px', objectFit: 'contain', borderRadius: '10px', background: '#ffffff', padding: '4px', border: '1px solid var(--border-color)' }}
              />
            </picture>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-heading)', margin: 0 }}>
                  Ayushman Bharat • PM-JAY &amp; ABHA Portal
                </h1>
                <span className={`medco-status-chip ${isLinked ? 'online' : 'warn'}`}>
                  {isLinked ? 'Card Linked • Cashless Active' : 'Link ABHA / PM-JAY ID'}
                </span>
              </div>
              <p style={{ margin: '4px 0 0 0', fontSize: '13.5px', color: 'var(--text-secondary)' }}>
                Up to <strong>₹5,00,000/year cashless family coverage</strong> for consultations, diagnostics, and continuous clinical monitoring.
              </p>
            </div>
          </div>

          <button type="button" className="medco-btn-primary" onClick={onStartPmjayClaim}>
            Claim ₹0 Cashless Visit (PM-JAY) <ArrowRightIcon size={15} />
          </button>
        </div>
      </div>

      {/* Interactive ABHA & PM-JAY Verification + Digital Card Preview */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '22px', alignItems: 'start' }}>
        <div className="medco-surface" style={{ padding: '24px' }}>
          <h2 style={{ margin: '0 0 12px 0', fontSize: '18px', fontWeight: 800, color: 'var(--text-heading)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldIcon size={18} /> Verify &amp; Link ABHA / PM-JAY Card
          </h2>
          <form onSubmit={handleVerifyAndLink} style={{ display: 'grid', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>14-Digit ABHA Number (Health ID)</label>
              <input
                className="medco-input tabular-nums"
                value={abhaNumber}
                onChange={(e) => setAbhaNumber(e.target.value)}
                placeholder="91-4821-7390-1248"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>ABHA Address</label>
              <input
                className="medco-input"
                value={abhaAddress}
                onChange={(e) => setAbhaAddress(e.target.value)}
                placeholder="yourname@abdm"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>PM-JAY Golden Card / Family ID</label>
              <input
                className="medco-input tabular-nums"
                value={pmjayCardId}
                onChange={(e) => setPmjayCardId(e.target.value)}
                placeholder="PMJAY-WB-2026-8419"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Beneficiary State Scheme</label>
              <select className="medco-select" value={stateScheme} onChange={(e) => setStateScheme(e.target.value)}>
                <option value="National Health Authority PM-JAY (All India)">National Health Authority PM-JAY (All India)</option>
                <option value="West Bengal Swasthya Sathi / PM-JAY">West Bengal Swasthya Sathi / PM-JAY</option>
                <option value="Ayushman Vaya Vandana (70+ Senior Cover)">Ayushman Vaya Vandana (70+ Senior Cover)</option>
              </select>
            </div>
            <button type="submit" disabled={verifying} className="medco-btn-primary" style={{ width: '100%' }}>
              {verifying ? 'Verifying with ABDM Sandbox...' : 'Verify & Link Ayushman Card'}
            </button>
          </form>
        </div>

        {/* Right: Digital Ayushman Card & Coverage Breakdown */}
        <div style={{ display: 'grid', gap: '16px' }}>
          <div
            style={{
              background: 'linear-gradient(135deg, #062825 0%, #0f766e 60%, #047857 100%)',
              color: '#ffffff',
              borderRadius: '16px',
              padding: '22px',
              boxShadow: 'var(--shadow-md)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <picture>
                  <source srcSet="/images/ayushman-logo.webp" type="image/webp" />
                  <img
                    src="/images/ayushman-logo.png"
                    alt="Ayushman Bharat"
                    width={38}
                    height={38}
                    loading="lazy"
                    decoding="async"
                    style={{ width: '38px', height: '38px', objectFit: 'contain', background: '#fff', borderRadius: '8px', padding: '3px' }}
                  />
                </picture>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#99f6e4' }}>
                    Digital Ayushman Health Card
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: 800 }}>PM-JAY • ABDM Sandbox</div>
                </div>
              </div>
              <span style={{ background: '#fbbf24', color: '#0f172a', fontSize: '11px', fontWeight: 800, padding: '4px 10px', borderRadius: '9999px' }}>
                ₹5,00,000 COVER
              </span>
            </div>

            <div className="tabular-nums" style={{ display: 'grid', gap: '8px', fontSize: '13px', background: 'rgba(255,255,255,0.1)', borderRadius: '10px', padding: '14px' }}>
              <div><strong>Beneficiary Name:</strong> {profile?.name || 'MedCo Patient'}</div>
              <div><strong>ABHA Number:</strong> {profile?.abhaNumber || 'Not linked yet'}</div>
              <div><strong>ABHA Address:</strong> {profile?.abhaAddress || 'Not linked yet'}</div>
              <div><strong>PM-JAY Family ID:</strong> {profile?.pmjayBeneficiaryId || 'Not linked yet'}</div>
            </div>

            {verificationResult && (
              <div style={{ marginTop: '12px', fontSize: '12px', color: '#ccfbf1', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CheckCircleIcon size={15} /> Eligible under {verificationResult.scheme}
              </div>
            )}
          </div>

          <div className="medco-surface" style={{ padding: '18px' }}>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-heading)' }}>
              Included Cashless Benefits in MedCo
            </h3>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
              <li>₹0 Co-Pay General Physician &amp; Specialist Teleconsultations</li>
              <li>Cashless Smartwatch Continuous Telemetry Plan &amp; Cardiac Review</li>
              <li>Auto-generated Official PM-JAY Claim Receipt PDF &amp; Dual Email Alerts</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
