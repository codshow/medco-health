import React, { useEffect, useRef, useState } from 'react';
import AccessibleModal from './AccessibleModal';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:5001';

export default function TelehealthVideoModal({ session, vitals, onClose }) {
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [mediaState, setMediaState] = useState('initializing');
  const [peerConnected, setPeerConnected] = useState(false);
  const [roomId] = useState(() => session?.roomId || `MC-ROOM-${Math.floor(1000 + Math.random() * 9000)}`);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const streamRef = useRef(null);
  const pcRef = useRef(null);

  const role = session?.role || 'patient';

  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!session) return undefined;
    let cancelled = false;
    let evtSource = null;

    const sendSignal = (type, payload) =>
      fetch(`${API_BASE}/api/webrtc/signal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId,
          type,
          payload,
          sender: session.patientName || session.doctorName || 'User',
          role,
          speciality: session.speciality,
          symptom: session.symptom
        })
      }).catch(() => {});

    async function setupWebRTC() {
      // 1. Acquire local camera/mic if available
      if (typeof navigator !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
          setMediaState('live');
        } catch (err) {
          if (!cancelled) setMediaState('audio-standby');
        }
      } else {
        setMediaState('audio-standby');
      }

      // 2. Initialize RTCPeerConnection if browser supports it
      if (typeof window !== 'undefined' && typeof window.RTCPeerConnection === 'function') {
        const pc = new window.RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
        });
        pcRef.current = pc;

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => pc.addTrack(track, streamRef.current));
        }

        pc.ontrack = (event) => {
          if (remoteVideoRef.current && event.streams && event.streams[0]) {
            remoteVideoRef.current.srcObject = event.streams[0];
            setPeerConnected(true);
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            sendSignal('ice_candidate', event.candidate);
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setPeerConnected(true);
          }
        };
      }

      // 3. Subscribe to SSE signaling channel for this room
      if (typeof window !== 'undefined' && typeof window.EventSource === 'function') {
        evtSource = new window.EventSource(`${API_BASE}/api/events`);
        evtSource.addEventListener('webrtc_signal', async (e) => {
          if (cancelled) return;
          let msg;
          try {
            msg = JSON.parse(e.data);
          } catch (err) {
            return;
          }
          if (msg.roomId !== roomId || msg.role === role) return;
          const pc = pcRef.current;
          if (!pc) return;

          if (msg.type === 'peer_ready' && role === 'patient') {
            try {
              const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
              await pc.setLocalDescription(offer);
              sendSignal('offer', offer);
            } catch (err) {
              // Ignore negotiation error
            }
          } else if (msg.type === 'offer' && role === 'doctor' && msg.payload) {
            try {
              await pc.setRemoteDescription(new window.RTCSessionDescription(msg.payload));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendSignal('answer', answer);
              setPeerConnected(true);
            } catch (err) {
              // Ignore
            }
          } else if (msg.type === 'answer' && role === 'patient' && msg.payload) {
            try {
              await pc.setRemoteDescription(new window.RTCSessionDescription(msg.payload));
              setPeerConnected(true);
            } catch (err) {
              // Ignore
            }
          } else if (msg.type === 'ice_candidate' && msg.payload) {
            try {
              await pc.addIceCandidate(new window.RTCIceCandidate(msg.payload));
            } catch (err) {
              // Ignore
            }
          }
        });
      }

      // 4. Announce room presence
      if (role === 'patient') {
        await sendSignal('room_joined', { patientName: session.patientName });
      } else {
        await sendSignal('peer_ready', { doctorName: session.doctorName || 'Dr. Sharma' });
      }
    }

    setupWebRTC();

    return () => {
      cancelled = true;
      if (role === 'patient') {
        sendSignal('room_ended', {});
      }
      if (evtSource) evtSource.close();
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [session, roomId, role]);

  if (!session) return null;

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
  };

  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  return (
    <AccessibleModal title={`📹 WebRTC Telehealth (${role === 'doctor' ? 'Doctor View' : 'Patient View'})`} maxWidth="780px" onClose={onClose}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          Patient: <strong>{session.patientName}</strong> • {session.speciality} • Room: <strong>{roomId}</strong>
        </div>
        <span style={{ background: 'var(--bg-emerald-soft)', color: '#10b981', padding: '4px 10px', borderRadius: '9999px', fontSize: '12px', fontWeight: 700 }}>
          ● {peerConnected ? 'P2P Connected' : mediaState === 'live' ? 'Waiting for Peer' : 'Signaling Ready'} {mins}:{secs}
        </span>
      </div>

      <div className="medco-video-stage">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ background: 'rgba(15, 30, 27, 0.85)', border: '1px solid #1e3531', borderRadius: '12px', padding: '10px 14px', fontSize: '12px' }}>
            <div style={{ color: '#10b981', fontWeight: 700, marginBottom: '2px' }}>⌚ Smartwatch Telemetry HUD</div>
            <div>BP: <strong>{vitals.systolic}/{vitals.diastolic} mmHg</strong> • HR: <strong>{vitals.heartRate} bpm</strong> • SpO2: <strong>{vitals.spo2}%</strong></div>
          </div>

          {mediaState === 'live' && !camOff ? (
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              style={{ width: '150px', height: '100px', borderRadius: '10px', objectFit: 'cover', border: '2px solid #14b8a6', background: '#000' }}
            />
          ) : (
            <div style={{ background: 'rgba(15, 30, 27, 0.85)', border: '1px solid #1e3531', borderRadius: '10px', padding: '8px 12px', fontSize: '12px' }}>
              {camOff ? 'Camera Paused' : 'Local Camera Standby'}
            </div>
          )}
        </div>

        <div style={{ textAlign: 'center', padding: '16px 10px' }}>
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            style={{
              width: '100%',
              maxHeight: '210px',
              borderRadius: '12px',
              background: '#02080a',
              display: peerConnected ? 'block' : 'none'
            }}
          />
          {!peerConnected && (
            <>
              <div style={{ width: '68px', height: '68px', borderRadius: '50%', background: '#14b8a6', color: '#04120f', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px', marginBottom: '12px', fontWeight: 800 }}>
                🩺
              </div>
              <div style={{ fontSize: '17px', fontWeight: 700 }}>
                {role === 'doctor' ? `Connected to Room ${roomId} (${session.patientName})` : `MedCo ${session.speciality} Specialist`}
              </div>
              <div style={{ fontSize: '13px', color: '#94a3b8', marginTop: '4px' }}>
                {role === 'patient'
                  ? `Waiting for Doctor to join Room ${roomId} from Doctor Portal...`
                  : `Chief Complaint: "${session.symptom || 'General Consultation'}"`}
              </div>
            </>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button className="medco-btn-secondary" style={{ borderRadius: '9999px', padding: '10px 18px', fontSize: '13px' }} onClick={toggleMic}>
            {micMuted ? 'Unmute Mic' : 'Mute Mic'}
          </button>
          <button className="medco-btn-secondary" style={{ borderRadius: '9999px', padding: '10px 18px', fontSize: '13px' }} onClick={toggleCam}>
            {camOff ? 'Enable Video' : 'Pause Video'}
          </button>
          <button className="medco-btn-primary" style={{ background: '#dc2626', color: '#fff', borderRadius: '9999px', padding: '10px 22px', fontSize: '13px' }} onClick={onClose}>
            End Consultation
          </button>
        </div>
      </div>
    </AccessibleModal>
  );
}
