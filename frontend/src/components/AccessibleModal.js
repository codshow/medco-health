import React, { useEffect } from 'react';

export default function AccessibleModal({ title, onClose, maxWidth = '460px', borderColor, children }) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const titleId = `modal-title-${String(title || 'dialog').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <div
      className="medco-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
    >
      <div className="medco-modal-box" style={{ maxWidth, borderColor }}>
        {title && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 id={titleId} style={{ margin: 0, fontSize: '19px', color: 'var(--text-heading)' }}>
              {title}
            </h2>
            {onClose && (
              <button
                type="button"
                aria-label="Close dialog"
                onClick={onClose}
                style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: 'var(--text-primary)' }}
              >
                ✕
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
