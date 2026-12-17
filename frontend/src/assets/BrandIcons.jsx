import React from 'react';

export function AurexaLogoMark({ className = 'w-7 h-7' }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#0b1f38" />
      <circle cx="18" cy="18" r="11" stroke="#b4f02e" strokeWidth="2.2" />
      <path
        d="M12.5 23L18 11.5L23.5 23M14.5 19.5H21.5"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
