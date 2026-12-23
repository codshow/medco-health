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
  onToast,
  apiBase = 'http://localhost:5001'
}) {
  const hasTelemetry = watchStatus.connected || watchStatus.disconnectedNotice || watchStatus.source === 'webhook';
  const vitalsAlert = hasTelemetry ? evaluateVitalsAlert(vitals) : { isAbnormal: false, reasons: [], severity: 'normal', recommendedDept: null };
  const chatEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const autoStopTimerRef = useRef(null);
  const [listeningMode, setListeningMode] = useState('idle'); // 'idle' | 'speech' | 'recording' | 'transcribing'

  useEffect(() => {
    if (chatEndRef.current && typeof chatEndRef.current.scrollIntoView === 'function') {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [aiChat, aiLoading]);

  const cleanupMediaCapture = () => {
    if (autoStopTimerRef.current) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch (e) { /* ignore */ }
      });
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => () => {
    try { recognitionRef.current?.abort?.(); } catch (e) { /* ignore */ }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch (e) { /* ignore */ }
    cleanupMediaCapture();
  }, []);

  const startMediaRecorderCapture = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      if (onToast) onToast('Voice recording is not supported in this browser. Please type your symptoms.', 'warning');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenType = preferredTypes.find((t) => window.MediaRecorder.isTypeSupported?.(t)) || '';
      const recorder = chosenType ? new window.MediaRecorder(stream, { mimeType: chosenType }) : new window.MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current;
        const mime = recorder.mimeType || chosenType || 'audio/webm';
        cleanupMediaCapture();
        if (!chunks.length) {
          setListeningMode('idle');
          if (onToast) onToast('No audio captured. Please try speaking again.', 'warning');
          return;
        }
        setListeningMode('transcribing');
        try {
          const blob = new Blob(chunks, { type: mime });
          const base64Data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Could not read recorded audio'));
            reader.readAsDataURL(blob);
          });
          const res = await fetch(`${apiBase}/api/transcribe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64Data, mimeType: mime })
          });
          const data = await res.json();
          if (res.ok && data?.success && data.text) {
            onInputChange(data.text);
            if (onToast) onToast('Voice transcribed cleanly!', 'success');
          } else {
            if (onToast) onToast(data?.error || 'Could not recognize speech. Speak clearly and retry.', 'warning');
          }
        } catch (err) {
          if (onToast) onToast('Voice server unreachable right now. Please type your symptoms.', 'warning');
        } finally {
          setListeningMode('idle');
        }
      };

      recorder.start();
      setListeningMode('recording');
      if (onToast) onToast('Recording mic... Click "Stop & Transcribe" when finished.', 'info');
      autoStopTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 15000);
    } catch (err) {
      cleanupMediaCapture();
      setListeningMode('idle');
      const errName = String(err?.name || '');
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        if (onToast) onToast('Microphone permission denied. Allow mic access in browser settings or lock icon.', 'warning');
      } else if (errName === 'NotFoundError') {
        if (onToast) onToast('No microphone found on this device.', 'warning');
      } else {
        if (onToast) onToast('Could not start microphone capture. Please type your symptoms.', 'warning');
      }
    }
  };

  const handleVoiceInput = async () => {
    if (listeningMode === 'transcribing') return;
    if (listeningMode === 'recording') {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      return;
    }
    if (listeningMode === 'speech') {
      try { recognitionRef.current?.stop?.(); } catch (e) { /* ignore */ }
      setListeningMode('idle');
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    let isBrave = false;
    try {
      isBrave = Boolean(navigator.brave && (await navigator.brave.isBrave()));
    } catch (e) {
      isBrave = false;
    }

    // Brave blocks Google's cloud SpeechRecognition server ('network' error) — go straight to MediaRecorder + Whisper
    if (!SpeechRec || isBrave) {
      await startMediaRecorderCapture();
      return;
    }

    const recognition = new SpeechRec();
    recognitionRef.current = recognition;
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    setListeningMode('speech');

    let fellBack = false;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) onInputChange(transcript);
      setListeningMode('idle');
    };
    recognition.onerror = (event) => {
      const code = String(event?.error || '');
      if (code === 'network' || code === 'service-not-allowed' || code === 'language-not-supported') {
        fellBack = true;
        setListeningMode('idle');
        startMediaRecorderCapture();
        return;
      }
      setListeningMode('idle');
      if (code === 'not-allowed') {
        if (onToast) onToast('Microphone permission denied. Click the mic icon in your address bar to allow access.', 'warning');
      } else if (code === 'no-speech') {
        if (onToast) onToast('No speech detected. Speak clearly closer to the mic and try again.', 'warning');
      } else {
        if (onToast) onToast('Could not capture voice input. Please type your symptoms.', 'warning');
      }
    };
    recognition.onend = () => {
      if (!fellBack) setListeningMode('idle');
    };
    try {
      recognition.start();
    } catch (e) {
      setListeningMode('idle');
      await startMediaRecorderCapture();
    }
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
            style={{
              padding: '8px 12px',
              fontSize: '12.5px',
              ...(listeningMode === 'recording' || listeningMode === 'speech'
                ? { background: '#fef2f2', color: '#dc2626', borderColor: '#ef4444' }
                : {})
            }}
            onClick={handleVoiceInput}
            disabled={listeningMode === 'transcribing'}
            title="Dictate symptoms by voice (works in Brave, Chrome, Safari & Edge)"
          >
            <MicIcon size={15} />{' '}
            {listeningMode === 'recording'
              ? 'Stop & Transcribe'
              : listeningMode === 'transcribing'
              ? 'Transcribing...'
              : listeningMode === 'speech'
              ? 'Listening...'
              : 'Speak'}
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
