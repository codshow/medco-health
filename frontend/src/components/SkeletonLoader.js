import React from 'react';

export function SkeletonCard({ lines = 3, height = '16px' }) {
  return (
    <div className="medco-surface medco-skeleton-card" aria-hidden="true">
      <div className="medco-skeleton-line" style={{ width: '42%', height: '14px', marginBottom: '12px' }} />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="medco-skeleton-line"
          style={{
            width: idx === lines - 1 ? '68%' : '96%',
            height,
            marginBottom: idx === lines - 1 ? 0 : '10px'
          }}
        />
      ))}
    </div>
  );
}

export function EmptyStateCard({ icon = null, title, description, actionLabel = null, onAction = null }) {
  return (
    <div className="medco-empty-state" role="status">
      {icon && <div className="medco-empty-icon">{icon}</div>}
      <div className="medco-empty-title">{title}</div>
      {description && <div className="medco-empty-desc">{description}</div>}
      {actionLabel && typeof onAction === 'function' && (
        <button type="button" className="medco-btn-primary" style={{ marginTop: '12px' }} onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
