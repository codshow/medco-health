import React, { useEffect, useRef, useState } from 'react';
import { evaluateVitalsAlert } from '../utils/smartwatchTelemetry';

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
  const vitalsAlert = evaluateVitalsAlert(vitals);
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
    <div style={{ maxWidth: '940px', margin: '36px auto', padding: '0 20px', width: '100%', flex: 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 6px 0' }}>
            ✨ MedCo AI Personal Nurse
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: 0 }}>
            Describe your symptoms in English or Hinglish. MedCo cross-references your live smartwatch BP &amp; HR and routes you directly to the right specialist.
          </p>
        </div>
        <button type="button" className="medco-btn-login" onClick={onClearChat}>
          🗑️ New Chat
        </button>
      </div>

      {/* Live Smartwatch Telemetry Context Strip */}
      <div
        style={{
          background: vitalsAlert.isAbnormal ? 'var(--bg-red-soft)' : 'var(--bg-emerald-soft)',
          border: `1px solid ${vitalsAlert.isAbnormal ? '#ef4444' : '#10b981'}`,
          borderRadius: '12px',
          padding: '10px 16px',
          fontSize: '13px',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '14px'
        }}
      >
        <div>
          <strong>⌚ Live Watch Context ({watchStatus.connected ? 'Syncing' : 'Baseline'}):</strong>{' '}
          BP <strong>{vitals.systolic}/{vitals.diastolic} mmHg</strong> • HR <strong>{vitals.heartRate} bpm</strong> • SpO2 <strong>{vitals.spo2}%</strong>
        </div>
        {vitalsAlert.isAbnormal && (
          <button
            onClick={() => onBookDepartment(vitalsAlert.recommendedDept)}
            style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: '6px', padding: '4px 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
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
              background: 'var(--bg-muted)',
              color: 'var(--text-primary)',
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
        <div style={{ flex: 1, padding: '22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {aiChat.map((msg, idx) => (
            <div
              key={idx}
              style={{
                alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '84%',
                background: msg.sender === 'user' ? 'var(--bg-accent)' : 'var(--bg-subtle)',
                color: msg.sender === 'user' ? 'var(--text-on-accent)' : 'var(--text-primary)',
                padding: '14px 18px',
                borderRadius: '14px',
                border: msg.sender === 'ai' ? '1px solid var(--border-color)' : 'none',
                fontSize: '14px',
                lineHeight: 1.55
              }}
            >
              <div style={{ whiteSpace: 'pre-line' }}>{msg.text}</div>

              {msg.structured && (
                <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-color)', fontSize: '13px', display: 'grid', gap: '6px' }}>
                  <div><strong>🩺 Possible Causes:</strong> {msg.structured.possibleCauses}</div>
                  <div><strong>🌿 Home Relief:</strong> {msg.structured.homeRelief}</div>
                  <div><strong>🚫 Restrictions:</strong> {msg.structured.restrictions}</div>
                  <div><strong>💊 Basic OTC Guidance:</strong> {msg.structured.basicOtc}</div>
                </div>
              )}

              {msg.vitalsNote && (
                <div style={{ marginTop: '10px', padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {msg.vitalsNote}
                </div>
              )}

              {msg.followUpChips && msg.followUpChips.length > 0 && (
                <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {msg.followUpChips.map((chip, cIdx) => (
                    <button
                      key={cIdx}
                      type="button"
                      onClick={() => onQuickPrompt(chip)}
                      style={{
                        background: 'var(--bg-card)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-strong)',
                        padding: '6px 12px',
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
                      fontSize: '13px',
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
            <div style={{ alignSelf: 'flex-start', padding: '10px 16px', borderRadius: '12px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', fontSize: '13px', color: 'var(--text-muted)' }}>
              Analyzing symptoms &amp; smartwatch telemetry...
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div style={{ padding: '10px 20px', background: 'var(--bg-muted)', borderTop: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>📁 Upload Lab Report / Blood Test:</span>
            {uploadedFileName && <strong style={{ color: 'var(--text-heading)' }}>{uploadedFileName}</strong>}
          </div>
          <label style={{ background: 'var(--bg-card)', border: '1px solid var(--border-strong)', padding: '6px 14px', borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', color: 'var(--text-primary)' }}>
            Browse File
            <input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={onReportUpload} style={{ display: 'none' }} />
          </label>
        </div>

        <form onSubmit={onSubmit} style={{ padding: '14px 20px', borderTop: '1px solid var(--border-color)', display: 'flex', gap: '10px', background: 'var(--bg-card)' }}>
          <button
            type="button"
            className="medco-btn-secondary"
            style={{ padding: '0 14px', borderRadius: '8px', fontSize: '13px' }}
            onClick={handleVoiceInput}
            title="Dictate symptoms by voice"
          >
            {listening ? '🔴 Listening...' : '🎙️ Speak'}
          </button>
          <input
            type="text"
            className="medco-input"
            placeholder="Describe symptoms in English or Hinglish (e.g., sar mein dard hai, eye irritation)..."
            value={aiInput}
            onChange={(e) => onInputChange(e.target.value)}
          />
          <button type="submit" className="medco-btn-primary" style={{ padding: '0 22px', borderRadius: '8px' }} disabled={aiLoading}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
