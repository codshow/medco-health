import React, { useEffect, useRef, useState } from 'react';
import { evaluateVitalsAlert } from '../utils/smartwatchTelemetry';
import { MicIcon, SparklesIcon, UploadIcon, WatchIcon } from './Icons';

const QUICK_SYMPTOMS = [
  'Headache since morning',
  'Eye irritation & redness',
  'Bahar ka khana khane ke baad acidity',
  'Itchy skin rash on arms',
  'Knee & back pain',
  'Mild fever aur sar dard',
  'Loose motion & weakness'
];

export default function PersonalNurseView({
  vitals,
  watchStatus,
  aiChat,
  aiInput,
  aiLoading,
  uploadedFileName,
  onInputChange,
  onSubmit,
  onQuickPrompt,
  onClearChat,
  onReportUpload,
  onBookDepartment,
  onToast
}) {
  const hasTelemetry = watchStatus.connected || watchStatus.disconnectedNotice || watchStatus.source === 'webhook';
  const vitalsAlert = hasTelemetry ? evaluateVitalsAlert(vitals) : { isAbnormal: false, reasons: [], severity: 'normal', recommendedDept: null };
  const chatEndRef = useRef(null);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    if (chatEndRef.current && typeof chatEndRef.current.scrollIntoView === 'function') {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [aiChat, aiLoading]);

  const handleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (onToast) onToast('Voice dictation requires Chrome/Edge Speech Recognition API.', 'warning');
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      onInputChange(transcript);
      setListening(false);
    };
    recognition.onerror = () => {
      setListening(false);
      if (onToast) onToast('Could not capture voice input. Please type your symptoms.', 'warning');
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <div style={{ maxWidth: '940px', margin: '0 auto', padding: '32px 20px 48px', width: '100%', flex: 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <SparklesIcon size={22} /> MedCo AI Personal Nurse
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', margin: 0 }}>
            Bilingual (English &amp; Hinglish) step-by-step clinical triage with allergy checks and live smartwatch correlation.
          </p>
        </div>
        <button type="button" className="medco-btn-login" onClick={onClearChat}>
          New Consultation
        </button>
      </div>

      {/* Live Smartwatch Telemetry Context Strip */}
      <div
        className="tabular-nums"
        style={{
          background: vitalsAlert.isAbnormal ? 'var(--bg-red-soft)' : 'var(--bg-emerald-soft)',
          border: `1px solid ${vitalsAlert.isAbnormal ? '#ef4444' : 'rgba(15, 118, 110, 0.25)'}`,
          borderRadius: '10px',
          padding: '10px 14px',
          fontSize: '13px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '14px'
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <WatchIcon size={15} />
          {hasTelemetry ? (
            <span>
              <strong>Live Watch Context ({watchStatus.connected ? 'Active' : 'Last Synced'}):</strong>{' '}
              BP <strong>{vitals.systolic}/{vitals.diastolic} mmHg</strong> • HR <strong>{vitals.heartRate} bpm</strong> • SpO2 <strong>{vitals.spo2}%</strong>
            </span>
          ) : (
            <span>
              <strong>Smartwatch Context:</strong> No watch connected (pair in Vitals &amp; Watch for live biometric correlation)
            </span>
          )}
        </div>
        {vitalsAlert.isAbnormal && (
          <button
            onClick={() => onBookDepartment(vitalsAlert.recommendedDept)}
            style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: '6px', padding: '5px 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
          >
            Contact {vitalsAlert.recommendedDept} Now →
          </button>
        )}
      </div>

      {/* Quick Symptom Chips */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        {QUICK_SYMPTOMS.map((symptom, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onQuickPrompt(symptom)}
            style={{
              background: 'var(--bg-card)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
              padding: '6px 12px',
              borderRadius: '9999px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            {symptom}
          </button>
        ))}
      </div>

      <div className="medco-surface" style={{ display: 'flex', flexDirection: 'column', height: '540px', overflow: 'hidden' }}>
        <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {aiChat.map((msg, idx) => (
            <div
              key={idx}
              style={{
                alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '82%',
                background: msg.sender === 'user' ? 'var(--bg-accent)' : 'var(--bg-subtle)',
                color: msg.sender === 'user' ? 'var(--text-on-accent)' : 'var(--text-primary)',
                padding: '13px 16px',
                borderRadius: '12px',
                border: msg.sender === 'ai' ? '1px solid var(--border-color)' : 'none',
                fontSize: '13.5px',
                lineHeight: 1.55
              }}
            >
              <div style={{ whiteSpace: 'pre-line' }}>{msg.text}</div>

              {msg.structured && (
                <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-color)', fontSize: '13px', display: 'grid', gap: '6px' }}>
                  <div><strong>Possible Causes:</strong> {msg.structured.possibleCauses}</div>
                  <div><strong>Home Relief:</strong> {msg.structured.homeRelief}</div>
                  <div><strong>Restrictions:</strong> {msg.structured.restrictions}</div>
                  <div><strong>Basic OTC Guidance:</strong> {msg.structured.basicOtc}</div>
                </div>
              )}

              {msg.vitalsNote && (
                <div style={{ marginTop: '10px', padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {msg.vitalsNote}
                </div>
              )}

              {msg.followUpChips && msg.followUpChips.length > 0 && (
                <div style={{ marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {msg.followUpChips.map((chip, cIdx) => (
                    <button
                      key={cIdx}
                      type="button"
                      onClick={() => onQuickPrompt(chip)}
                      style={{
                        background: 'var(--bg-card)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-strong)',
                        padding: '5px 11px',
                        borderRadius: '9999px',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              {msg.department && (
                <div style={{ marginTop: '12px' }}>
                  <button
                    type="button"
                    onClick={() => onBookDepartment(msg.department)}
                    style={{
                      background: msg.isEmergency ? '#dc2626' : 'var(--bg-accent)',
                      color: msg.isEmergency ? '#fff' : 'var(--text-on-accent)',
                      border: 'none',
                      padding: '8px 14px',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Contact {msg.department} Department Now →
                  </button>
                </div>
              )}
            </div>
          ))}
          {aiLoading && (
            <div style={{ alignSelf: 'flex-start', padding: '10px 14px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', fontSize: '13px', color: 'var(--text-muted)' }}>
              Analyzing symptoms and smartwatch telemetry...
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div style={{ padding: '10px 18px', background: 'var(--bg-subtle)', borderTop: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <UploadIcon size={15} />
            <span>Upload Lab Report (PDF, CSV, Text, or Image):</span>
            {uploadedFileName && <strong style={{ color: 'var(--text-heading)' }}>{uploadedFileName}</strong>}
          </div>
          <label style={{ background: 'var(--bg-card)', border: '1px solid var(--border-strong)', padding: '5px 12px', borderRadius: '6px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', color: 'var(--text-primary)' }}>
            Browse File
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.csv" onChange={onReportUpload} style={{ display: 'none' }} />
          </label>
        </div>

        <form onSubmit={onSubmit} style={{ padding: '12px 14px', borderTop: '1px solid var(--border-color)', display: 'flex', flexWrap: 'wrap', gap: '8px', background: 'var(--bg-card)' }}>
          <button
            type="button"
            className="medco-btn-secondary"
            style={{ padding: '8px 12px', fontSize: '12.5px' }}
            onClick={handleVoiceInput}
            title="Dictate symptoms by voice"
          >
            <MicIcon size={15} /> {listening ? 'Listening...' : 'Speak'}
          </button>
          <input
            type="text"
            className="medco-input"
            style={{ flex: '1 1 180px', minWidth: 0 }}
            placeholder="Describe symptoms in English or Hinglish (e.g., sar mein dard hai, eye irritation)..."
            value={aiInput}
            onChange={(e) => onInputChange(e.target.value)}
          />
          <button type="submit" className="medco-btn-primary" style={{ padding: '9px 18px' }} disabled={aiLoading}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
