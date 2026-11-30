import React from 'react';

interface BrandMarkProps {
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'w-7 h-7' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="32" height="32" rx="8" fill="#090D16" />
    <rect
      x="0.75"
      y="0.75"
      width="30.5"
      height="30.5"
      rx="7.25"
      stroke="#39FF14"
      strokeOpacity="0.65"
      strokeWidth="1.5"
    />
    {/* Crisp uppercase A */}
    <path
      d="M7.5 24.5L14.5 7.5H17.5L24.5 24.5"
      stroke="#FFFFFF"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Checkmark tick forming the crossbar and sweeping up-right */}
    <path
      d="M9.5 18.2L14.2 22.2L24.8 10.2"
      stroke="#39FF14"
      strokeWidth="2.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
