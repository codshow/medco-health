import React from 'react';
import { StethoscopeIcon } from './Icons';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected UI error' };
  }

  componentDidCatch(error, info) {
    console.error('MedCo ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', fontFamily: 'sans-serif', background: '#f8fafc', color: '#0f172a' }}>
          <div style={{ maxWidth: '460px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '28px', textAlign: 'center', boxShadow: '0 10px 25px rgba(0,0,0,0.08)' }}>
            <div style={{ width: '48px', height: '48px', margin: '0 auto 14px', borderRadius: '10px', background: '#0f766e', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <StethoscopeIcon size={24} />
            </div>
            <h1 style={{ fontSize: '20px', margin: '0 0 8px 0' }}>MedCo Recovery Mode</h1>
            <p style={{ fontSize: '14px', color: '#475569', marginBottom: '20px' }}>
              Something unexpected occurred ({this.state.errorMessage}). Your clinical data remains safely saved.
            </p>
            <button
              onClick={() => window.location.assign('/')}
              style={{ background: '#0A1F1C', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
            >
              Return to MedCo Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
