export const VIEW_TO_PATH = {
  home: '/',
  vitals: '/vitals',
  'ai-assistant': '/nurse',
  'book-appointment': '/appointments',
  prescriptions: '/records',
  'verified-doctors': '/verified-doctors',
  'video-consult': '/video-consult',
  'doctor-portal': '/doctor-portal',
  payments: '/billing',
  ayushman: '/ayushman',
  admin: '/admin',
  payment: '/payment',
  confirmation: '/confirmation'
};

export const PATH_TO_VIEW = Object.entries(VIEW_TO_PATH).reduce((acc, [view, path]) => {
  acc[path] = view;
  return acc;
}, {});

export function getViewFromLocation() {
  if (typeof window === 'undefined') return 'home';
  const path = window.location.pathname || '/';
  return PATH_TO_VIEW[path] || 'home';
}

export function pushViewHistory(view) {
  if (typeof window === 'undefined' || !window.history || !window.history.pushState) return;
  const targetPath = VIEW_TO_PATH[view] || '/';
  if (window.location.pathname !== targetPath) {
    window.history.pushState({ view }, '', targetPath);
  }
}
