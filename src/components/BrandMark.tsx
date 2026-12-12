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
    <rect width="32" height="32" rx="8" fill="#131720" />
    <rect
      x="0.5"
      y="0.5"
      width="31"
      height="31"
      rx="7.5"
      stroke="#F1F4F9"
      strokeOpacity="0.14"
    />
    {/* Uppercase A in cool paper white */}
    <path
      d="M8.5 23.5L14.8 8.5H17.2L23.5 23.5"
      stroke="#F6F8FC"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Electric cobalt checkmark crossbar */}
    <path
      d="M10.2 18L14.5 21.6L23.8 10.8"
      stroke="#4F77FF"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
